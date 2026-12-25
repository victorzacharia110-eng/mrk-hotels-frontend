<!--
  HousekeepingPage.vue
  Housekeeping task board: one row per room cleaning task with pax, house
  status, assignee, room status, arrival/departure and workflow status.
  Features: status/house-status/room-status/room filters, create/edit task
  modal, assign modal, full lifecycle actions (accept → start → complete →
  confirm/verify, reopen), and a read-only detail modal. Management actions
  gated by module 40 permissions. Authenticated back-office route.
-->

<template>
  <div class="dashboard-page container">
    <!-- Page header: refresh plus permission-gated "new task" button -->
    <div class="page-head">
      <div>
        <h1>{{ $t('housekeeping.title') }}</h1>
        <p class="muted">{{ $t('housekeeping.subtitle') }}</p>
      </div>
      <div class="head-actions">
        <!-- Universal calendar: defaults to the hotel's business date so the
             board always shows the rooms to clean for the current day. -->
        <div class="hsk-calendar">
          <button
            type="button"
            class="hsk-cal-step"
            :aria-label="$t('housekeeping.prevDay')"
            :title="$t('housekeeping.prevDay')"
            @click="stepDate(-1)"
          >
            <i class="fas fa-chevron-left" aria-hidden="true"></i>
          </button>
          <i class="fas fa-calendar-day" aria-hidden="true"></i>
          <input
            v-model="selectedDate"
            type="date"
            class="input"
            :aria-label="$t('housekeeping.calendar')"
            :title="$t('housekeeping.calendarHint')"
          />
          <button
            type="button"
            class="hsk-cal-step"
            :aria-label="$t('housekeeping.nextDay')"
            :title="$t('housekeeping.nextDay')"
            @click="stepDate(1)"
          >
            <i class="fas fa-chevron-right" aria-hidden="true"></i>
          </button>
          <!-- One click back to the business date after stepping away with the
               chevrons, so the board never gets stuck on another day. -->
          <button
            v-if="!isBusinessDate"
            type="button"
            class="hsk-cal-today"
            @click="jumpToBusinessDate"
          >
            <i class="fas fa-rotate-left" aria-hidden="true"></i>
            {{ $t('housekeeping.backToBusinessDate') }}
          </button>
        </div>
        <button class="btn btn-secondary" @click="load">
          <i class="fas fa-rotate"></i> {{ $t('housekeeping.refresh') }}
        </button>
        <button v-if="canManage" class="btn btn-primary" @click="openCreate">
          <i class="fas fa-plus"></i> {{ $t('housekeeping.newTask') }}
        </button>
        <TableExportButton filename="housekeeping" :load-all="loadAllTasks" :columns="exportColumns" />
      </div>
    </div>

    <!-- Housekeeping dashboard: always-visible KPI strip + operational board -->
    <section class="hk-dash" :class="{ 'is-loading': dashLoading }">
      <div class="summary-kpis hk-kpis">
        <div class="summary-kpi kpi-to-clean">
          <span class="sk-label"><i class="fas fa-hand-sparkles" aria-hidden="true"></i> {{ $t('housekeeping.dashToClean') }}</span>
          <strong>{{ dash?.tasks?.dirty ?? 0 }}</strong>
          <span class="sk-sub">{{ $t('housekeeping.dashHouseDirty', { n: dash?.tasks?.house_dirty ?? 0 }) }}</span>
        </div>
        <div class="summary-kpi kpi-in-progress">
          <span class="sk-label"><i class="fas fa-spinner" aria-hidden="true"></i> {{ $t('housekeeping.dashInProgress') }}</span>
          <strong>{{ dash?.tasks?.in_progress ?? 0 }}</strong>
          <span class="sk-sub">{{ $t('housekeeping.dashUnassigned', { n: dash?.tasks?.unassigned ?? 0 }) }}</span>
        </div>
        <div class="summary-kpi kpi-clean">
          <span class="sk-label"><i class="fas fa-user-check" aria-hidden="true"></i> {{ $t('housekeeping.dashCleanVerified') }}</span>
          <strong>{{ dash?.tasks?.verified ?? 0 }}</strong>
          <span class="sk-sub">{{ $t('housekeeping.dashConfirmed', { n: dash?.tasks?.confirmed ?? 0 }) }}</span>
        </div>
        <div class="summary-kpi kpi-arrivals">
          <span class="sk-label"><i class="fas fa-user-plus" aria-hidden="true"></i> {{ $t('housekeeping.dashArrivalsToday') }}</span>
          <strong>{{ dash?.arrivals_today ?? 0 }}</strong>
          <span class="sk-sub" :class="{ 'kpi-warn': (dash?.tasks?.arriving_not_clean ?? 0) > 0 }">
            {{ $t('housekeeping.dashNotYetClean', { n: dash?.tasks?.arriving_not_clean ?? 0 }) }}
          </span>
        </div>
        <div class="summary-kpi kpi-unassigned">
          <span class="sk-label"><i class="fas fa-user-clock" aria-hidden="true"></i> {{ $t('housekeeping.dashUnassignedTitle') }}</span>
          <strong>{{ dash?.tasks?.unassigned ?? 0 }}</strong>
          <span class="sk-sub">{{ $t('housekeeping.dashDeparturesToday') }}: {{ dash?.departures_today ?? 0 }}</span>
        </div>
        <div class="summary-kpi kpi-completed">
          <span class="sk-label"><i class="fas fa-check-double" aria-hidden="true"></i> {{ $t('housekeeping.dashCompletedToday') }}</span>
          <strong>{{ dash?.tasks?.completed_today ?? 0 }}</strong>
          <span class="sk-sub">{{ $t('housekeeping.dashOutput') }}</span>
        </div>
      </div>

      <div class="dash-grid">
        <section class="dash-card">
          <header class="dash-card-head">
            <strong><i class="fas fa-list-check" aria-hidden="true"></i> {{ $t('housekeeping.dashProgressTitle') }}</strong>
          </header>
          <ul class="dash-bars">
            <li v-for="row in progressRows" :key="row.key" class="dash-bar">
              <span class="db-label">{{ row.label }}</span>
              <div class="db-track"><i :class="`db-fill ${row.css}`" :style="{ width: row.pct + '%' }"></i></div>
              <span class="db-count">{{ row.value }}</span>
            </li>
          </ul>
        </section>
        <section class="dash-card">
          <header class="dash-card-head">
            <strong><i class="fas fa-bed" aria-hidden="true"></i> {{ $t('housekeeping.dashRoomsTitle') }}</strong>
            <span class="dash-head-note">{{ $t('housekeeping.dashOccupancy', { rate: dash?.rooms?.occupancy_rate ?? 0 }) }}</span>
          </header>
          <ul class="dash-bars">
            <li v-for="row in roomRows" :key="row.key" class="dash-bar">
              <span class="db-label">{{ row.label }}</span>
              <div class="db-track"><i :class="`db-fill ${row.css}`" :style="{ width: row.pct + '%' }"></i></div>
              <span class="db-count">{{ row.value }}</span>
            </li>
          </ul>
        </section>
        <section class="dash-card dash-card--wide">
          <header class="dash-card-head">
            <strong><i class="fas fa-chart-simple" aria-hidden="true"></i> {{ $t('housekeeping.dashOutputTitle') }}</strong>
          </header>
          <p v-if="!(dash?.completions || []).length" class="cat-empty">{{ $t('housekeeping.dashOutputEmpty') }}</p>
          <div v-else class="table-scroll">
            <table class="lines-table dash-table">
              <thead>
                <tr>
                  <th>{{ $t('housekeeping.dashDate') }}</th>
                  <th class="col-qty">{{ $t('housekeeping.dashTasksDone') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in dash.completions" :key="row.date">
                  <td>{{ row.date }}</td>
                  <td class="col-qty">{{ row.count }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </section>

    <!-- Filter bar: narrows the task list by status, house/room status and room -->
    <div class="card filter-bar">
      <div class="filter-grid">
        <div class="form-group">
          <label>{{ $t('housekeeping.status') }}</label>
          <SearchableSelect
            v-model="filters.status"
            :options="statusOptions"
            :empty-label="$t('common.all')"
            @change="load"
          />
        </div>
        <div class="form-group">
          <label>{{ $t('housekeeping.houseStatus') }}</label>
          <SearchableSelect
            v-model="filters.house_status"
            :options="houseStatusOptions"
            :empty-label="$t('common.all')"
            @change="load"
          />
        </div>
        <div class="form-group">
          <label>{{ $t('housekeeping.roomStatus') }}</label>
          <SearchableSelect
            v-model="filters.room_status"
            :options="roomStatusOptions"
            :empty-label="$t('common.all')"
            @change="load"
          />
        </div>
        <div class="form-group">
          <label>{{ $t('housekeeping.room') }}</label>
          <SearchableSelect
            v-model="filters.room_id"
            :options="roomFilterOptions"
            :empty-label="$t('housekeeping.allRooms')"
            @change="load"
          />
        </div>
        <div class="filter-actions">
          <button class="btn btn-secondary btn-sm" @click="clearFilters">
            <i class="fas fa-filter-circle-xmark"></i> {{ $t('common.clear') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Loading indicator shown while the list request is in flight -->
    <div v-if="loading" class="alert alert-info">{{ $t('housekeeping.loading') }}</div>

    <!-- Task table: one row per housekeeping task with status/room badges and workflow actions -->
    <div v-else class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th scope="col">{{ $t('housekeeping.room') }}</th>
            <th scope="col">{{ $t('housekeeping.pax') }}</th>
            <th scope="col">{{ $t('housekeeping.houseStatus') }}</th>
            <th scope="col">{{ $t('housekeeping.assignedTo') }}</th>
            <th scope="col">{{ $t('housekeeping.roomStatus') }}</th>
            <th scope="col">{{ $t('housekeeping.arrival') }}</th>
            <th scope="col">
              {{ $t('housekeeping.departure') }} · {{ $t('housekeeping.nights') }}
            </th>
            <th scope="col">{{ $t('housekeeping.status') }}</th>
            <th scope="col">{{ $t('common.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="task in tasks" :key="task.task_id">
            <td v-if="task.room">
              <strong>{{ $t('housekeeping.room') }} {{ task.room.room_number }}</strong>
              <!-- Icon indication that an occupied room still needs cleaning. -->
              <i
                v-if="task.room_status === 'in_house'"
                class="fas fa-broom hk-occupied-flag"
                :title="$t('housekeeping.occupiedNeedsClean')"
              ></i>
              <div class="muted capitalize">{{ humanizeValue(task.room.room_type) }}</div>
              <div v-if="task.remarks" class="muted">{{ task.remarks }}</div>
            </td>
            <td v-else>-</td>
            <td>{{ task.pax }}</td>
            <td>
              <span
                class="badge"
                :class="task.house_status === 'dirty' ? 'badge-red' : 'badge-green'"
              >
                {{
                  task.house_status === 'dirty'
                    ? $t('housekeeping.houseDirty')
                    : $t('housekeeping.houseClean')
                }}
              </span>
              <div v-if="task.consumables?.length" class="muted supplies-summary">
                <i class="fas fa-boxes-stacked"></i>
                {{
                  task.consumables
                    .map((l) => `${l.item_name} x${l.quantity}`)
                    .join(', ')
                }}
              </div>
            </td>
            <td>{{ task.assigned_user?.full_name || $t('housekeeping.unassigned') }}</td>
            <td class="capitalize">{{ roomStatusLabel(task.room_status) }}</td>
            <td>{{ formatArrival(task.arrival_at) }}</td>
            <td>{{ formatDeparture(task.departure_at) }} · {{ task.nights }}</td>
            <td>
              <span class="badge" :class="statusBadge(task.status)">{{
                statusLabel(task.status)
              }}</span>
            </td>
            <td>
              <div class="actions">
                <!-- Assign (labelled SELECT USER per the review). Assigning
                     moves the task straight to in-progress; there is no
                     separate START step. -->
                <button
                  v-if="canManage && ['dirty', 'confirmed'].includes(task.status)"
                  class="btn btn-sm btn-secondary"
                  @click="openAssign(task)"
                >
                  <i class="fas fa-user-plus"></i> {{ $t('housekeeping.selectUser') }}
                </button>
                <!-- Once assigned the only next step is COMPLETE, which also
                     performs the verification and confirmation. -->
                <button
                  v-if="task.status === 'in_progress'"
                  class="btn btn-sm btn-success"
                  @click="complete(task)"
                >
                  <i class="fas fa-check"></i> {{ $t('housekeeping.complete') }}
                </button>
                <button
                  v-if="canManage && ['dirty', 'in_progress', 'confirmed'].includes(task.status)"
                  class="btn btn-sm btn-secondary"
                  @click="openEdit(task)"
                >
                  <i class="fas fa-pen"></i>
                </button>
                <button v-if="canManage" class="btn btn-sm btn-danger" @click="remove(task)">
                  <i class="fas fa-trash"></i>
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="!tasks.length && !loading">
            <td colspan="9" class="muted">{{ $t('housekeeping.empty') }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Pagination controls (shown when there is more than one page of tasks) -->
    <div v-if="meta.total > meta.per_page" class="pagination">
      <button
        class="btn btn-sm btn-secondary"
        :disabled="!meta.prev_page_url"
        @click="goPage(meta.current_page - 1)"
      >
        {{ $t('common.previous') }}
      </button>
      <span class="muted">{{
        $t('common.pageXOfY', { current: meta.current_page, total: meta.last_page })
      }}</span>
      <button
        class="btn btn-sm btn-secondary"
        :disabled="!meta.next_page_url"
        @click="goPage(meta.current_page + 1)"
      >
        {{ $t('common.next') }}
      </button>
    </div>

    <!-- Create/edit task modal -->
    <div v-if="showModal" class="modal-overlay" @click.self="closeModal">
      <div class="modal">
        <div class="modal-head">
          <h2>
            <i class="fas fa-broom"></i>
            {{ editing ? $t('housekeeping.editTask') : $t('housekeeping.newTask') }}
          </h2>
          <button class="modal-close" @click="closeModal"><i class="fas fa-xmark"></i></button>
        </div>

        <div v-if="modalError" class="alert alert-error">{{ modalError }}</div>

        <form @submit.prevent="save">
          <div class="form-grid">
            <div class="form-group">
              <label>{{ $t('housekeeping.room') }} *</label>
              <SearchableSelect
                v-model="form.room_id"
                :options="roomOptions"
                :empty-label="$t('housekeeping.selectRoom')"
                required
              />
            </div>
            <div class="form-group">
              <label>{{ $t('housekeeping.pax') }} *</label>
              <input v-model.number="form.pax" type="number" min="1" class="input" required />
            </div>
            <div class="form-group">
              <label>{{ $t('housekeeping.houseStatus') }} *</label>
              <SearchableSelect
                v-model="form.house_status"
                :options="houseStatusOptions"
                required
              />
            </div>
            <!-- Room category is derived from the guest's stay; the review
                 removed the room-status dropdown. -->
            <div class="form-group">
              <label>{{ $t('housekeeping.roomStatus') }}</label>
              <input :value="roomStatusLabel(form.room_status)" class="input" disabled />
            </div>
            <div class="form-group">
              <label>{{ $t('housekeeping.arrival') }}</label>
              <input
                v-model="form.arrival_at"
                type="datetime-local"
                class="input"
                :disabled="form.room_status === 'vacant'"
              />
            </div>
            <div class="form-group">
              <label>{{ $t('housekeeping.departure') }}</label>
              <input
                v-model="form.departure_at"
                type="date"
                class="input"
                :disabled="form.room_status === 'vacant'"
              />
            </div>
            <div class="form-group">
              <label>{{ $t('housekeeping.nights') }}</label>
              <input
                v-model.number="form.nights"
                type="number"
                min="1"
                class="input"
                :disabled="form.room_status === 'vacant'"
              />
            </div>
            <div class="form-group">
              <label>{{ $t('housekeeping.selectUser') }}</label>
              <SearchableSelect
                v-model="form.assigned_to"
                :options="userOptions"
                :empty-label="$t('housekeeping.unassigned')"
              />
            </div>
            <div class="form-group form-full">
              <label>{{ $t('housekeeping.remarks') }}</label>
              <textarea v-model="form.remarks" rows="2" class="textarea"></textarea>
            </div>
<div class="form-group form-full">
              <label>{{ $t('housekeeping.notes') }}</label>
              <textarea v-model="form.notes" rows="2" class="textarea"></textarea>
            </div>

            <!-- Supplies: the registered stock issued for this cleaning -->
            <div class="items-head form-full">
              <h3>{{ $t('housekeeping.supplies') }}</h3>
              <button
                v-if="!suppliesLocked"
                type="button"
                class="btn btn-sm btn-secondary"
                @click="addSupply"
              >
                <i class="fas fa-plus"></i> {{ $t('housekeeping.addSupply') }}
              </button>
            </div>
            <p v-if="suppliesLocked && !form.consumables.length" class="form-full muted">
              {{ $t('housekeeping.noSupplies') }}
            </p>
            <div
              v-for="(line, idx) in form.consumables"
              :key="`sup-${idx}`"
              class="item-row form-full"
            >
              <div class="item-grid">
                <div class="form-group">
                  <label>{{ $t('housekeeping.stockItem') }}</label>
                  <SearchableSelect
                    v-model="line.item_id"
                    :options="stockItemOptions"
                    :empty-label="$t('housekeeping.selectStockItem')"
                    :disabled="suppliesLocked"
                  />
                  <div v-if="stockHint(line.item_id)" class="muted">
                    {{ stockHint(line.item_id) }}
                  </div>
                </div>
                <div class="form-group">
                  <label>{{ $t('orders.quantity') }}</label>
                  <input
                    v-model.number="line.quantity"
                    type="number"
                    min="0.01"
                    step="0.01"
                    class="input"
                    :disabled="suppliesLocked"
                  />
                </div>
                <div v-if="!suppliesLocked" class="form-group item-remove">
                  <button type="button" class="btn btn-sm btn-danger" @click="removeSupply(idx)">
                    <i class="fas fa-trash"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" @click="closeModal">
              {{ $t('common.cancel') }}
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              <i class="fas fa-check"></i>
              {{ saving ? $t('common.saving') : $t('housekeeping.saveTask') }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Assign task modal -->
    <div v-if="showAssign" class="modal-overlay" @click.self="showAssign = false">
      <div class="modal modal-sm">
        <div class="modal-head">
          <h2><i class="fas fa-user-plus"></i> {{ $t('housekeeping.assignTo') }}</h2>
          <button class="modal-close" @click="showAssign = false">
            <i class="fas fa-xmark"></i>
          </button>
        </div>
        <div v-if="modalError" class="alert alert-error">{{ modalError }}</div>
        <form @submit.prevent="assignTask">
          <div class="form-group">
            <label>{{ $t('housekeeping.selectUser') }} *</label>
            <SearchableSelect
              v-model="assignUserId"
              :options="userOptions"
              :empty-label="$t('housekeeping.selectUser')"
              required
            />
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" @click="showAssign = false">
              {{ $t('common.cancel') }}
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              <i class="fas fa-check"></i>
              {{ saving ? $t('common.saving') : $t('housekeeping.assign') }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed, watch } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useBusinessDateStore } from '@/stores/businessDate'
import { housekeepingApi, inventoryApi, roomApi, userApi } from '@/api'
import { collectAllRows } from '@/utils/export'
import { toast } from '@/utils/toast'
import SearchableSelect from '@/components/SearchableSelect.vue'
import TableExportButton from '@/components/TableExportButton.vue'

const { t } = useI18n()
const authStore = useAuthStore()
const businessDateStore = useBusinessDateStore()
// Permission flags: task management requires module 40 access plus the ability to operate.
const canManage = computed(() => authStore.can(40) && authStore.canOperate)

// List/table state: task rows, lookups for rooms and users, pagination and filter criteria.
const tasks = ref([])
const rooms = ref([])
const users = ref([])
const stockItems = ref([])
// Stays in the visible business-date window, used to classify rooms and to
// auto-fill the New Task form from the guest's booking.
const stays = ref([])
// The universal calendar's chosen day, defaulting to the hotel's business date.
const selectedDate = ref('')
// True while the board still points at the hotel's business date, so the
// "back to business date" shortcut only shows once the user has stepped away.
const isBusinessDate = computed(() => selectedDate.value === businessDateStore.current)

/** Formats a Date as a local YYYY-MM-DD (avoids the UTC shift of toISOString). */
function toISODate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Moves the calendar a day forward or back; the board reloads via the watch. */
function stepDate(days) {
  const base = selectedDate.value ? new Date(`${selectedDate.value}T00:00:00`) : new Date()
  base.setDate(base.getDate() + days)
  selectedDate.value = toISODate(base)
}

/** Snaps the calendar straight back to the hotel's business date. */
function jumpToBusinessDate() {
  selectedDate.value = businessDateStore.current
}
const page = ref(1)
const meta = ref({
  total: 0,
  per_page: 15,
  current_page: 1,
  last_page: 1,
  prev_page_url: null,
  next_page_url: null,
})
const filters = reactive({ status: '', house_status: '', room_status: '', room_id: '' })
const loading = ref(false)

/* Housekeeping dashboard — the always-visible KPI strip above the task board. */
const dash = ref(null)
const dashLoading = ref(false)

// Create/edit modal state.
const showModal = ref(false)
const editing = ref(false)
const editingId = ref(null)
const saving = ref(false)
const modalError = ref('')
// Supplies lock once the room has been cleaned (task verified or closed).
const suppliesLocked = computed(() => ['verified', 'completed'].includes(form.status))

// Assign-to modal state.
const showAssign = ref(false)
const assignTaskId = ref(null)
const assignUserId = ref('')

// Form model bound to the create/edit modal fields.
const form = reactive({
  room_id: '',
  pax: 1,
  house_status: 'dirty',
  room_status: 'vacant',
  arrival_at: '',
  departure_at: '',
  nights: 1,
  assigned_to: '',
  remarks: '',
  notes: '',
  consumables: [],
})

// The review trimmed the status column: DIRTY is already shown by the house
// status, and the separate confirm / verify sign-offs were folded into a single
// Complete action. Only "in progress" (assigned, awaiting completion) and
// COMPLETED read as statuses now.
const statusOptions = [
  { value: 'in_progress', label: t('housekeeping.statusInProgress') },
  { value: 'completed', label: t('housekeeping.statusCompleted') },
]

const houseStatusOptions = [
  { value: 'dirty', label: t('housekeeping.houseDirty') },
  { value: 'clean', label: t('housekeeping.houseClean') },
]

// Room statuses the review asks for: a vacant room is the default for an
// unoccupied room; a checked-out guest's room reads as checked out/departure.
const roomStatusOptions = [
  { value: 'vacant', label: t('housekeeping.roomStatusVacant') },
  { value: 'checked_out', label: t('housekeeping.roomStatusCheckedOut') },
  { value: 'arriving_today', label: t('housekeeping.roomStatusArrivingToday') },
  { value: 'departure', label: t('housekeeping.roomStatusDeparture') },
  { value: 'in_house', label: t('housekeeping.roomStatusInHouse') },
  { value: 'maintenance', label: t('housekeeping.roomStatusMaintenance') },
]

const roomFilterOptions = computed(() =>
  rooms.value.map((room) => ({ value: room.room_id, label: room.room_number })),
)

/** Current stay for a room within the visible window, if any. */
function stayForRoom(roomId) {
  return stays.value.find((stay) => String(stay.room_id) === String(roomId)) || null
}

/**
 * The front-office category of a room, used to label the New Task picker:
 * VACANT, UPCOMING ARRIVAL, DEPARTURE, IN HOUSE or MAINTENANCE.
 */
function roomCategory(room) {
  if (room.status === 'maintenance') return t('housekeeping.roomStatusMaintenance')
  const stay = stayForRoom(room.room_id)
  if (!stay) return t('housekeeping.roomStatusVacant')
  if (stay.status === 'checked_in') {
    return sameDay(stay.check_out_date, selectedDate.value)
      ? t('housekeeping.roomStatusDeparture')
      : t('housekeeping.roomStatusInHouse')
  }
  return t('housekeeping.roomStatusArrivingToday')
}

/** Compares two dates by their calendar day only. */
function sameDay(a, b) {
  if (!a || !b) return false
  return String(a).slice(0, 10) === String(b).slice(0, 10)
}

const roomOptions = computed(() =>
  rooms.value.map((room) => ({
    value: room.room_id,
    label: `${t('housekeeping.room')} ${room.room_number} · ${roomCategory(room)}`,
  })),
)

// Only housekeeping staff can be assigned cleaning work (review: "only users
// whose role is house keeping staff appear on the ASSIGN TO").
const userOptions = computed(() =>
  users.value.map((user) => ({ value: user.user_id, label: user.full_name })),
)

/** Available registered stock items for the supplies picker. */
const stockItemOptions = computed(() =>
  stockItems.value.map((item) => ({
    value: item.item_id,
    label: `${item.item_name} (${item.unit})`,
    unit: item.unit,
    quantity_in_stock: Number(item.quantity_in_stock),
  })),
)

/**
 * Maps a task status key to its translated display label. The review dropped
 * DIRTY (it is the HOUSE STATUS column's job), VERIFIED and CONFIRMED, so an
 * unassigned task simply carries no status badge of its own.
 */
function statusLabel(status) {
  const map = {
    in_progress: t('housekeeping.statusInProgress'),
    completed: t('housekeeping.statusCompleted'),
  }
  return map[status] || ''
}

/** Returns the CSS badge class appropriate for the given task status. */
function statusBadge(status) {
  const map = {
    dirty: 'badge-gray',
    in_progress: 'badge-blue',
    verified: 'badge-blue',
    confirmed: 'badge-yellow',
    completed: 'badge-green',
  }
  return map[status] || 'badge-gray'
}

/** Maps a room-status key to its translated display label. */
function roomStatusLabel(status) {
  const map = {
    checked_out: t('housekeeping.roomStatusCheckedOut'),
    arriving_today: t('housekeeping.roomStatusArrivingToday'),
    departure: t('housekeeping.roomStatusDeparture'),
    in_house: t('housekeeping.roomStatusInHouse'),
    vacant: t('housekeeping.roomStatusVacant'),
    maintenance: t('housekeeping.roomStatusMaintenance'),
  }
  return map[status] || status
}

/** Formats an ISO datetime string for display, or '-' when absent. */
function formatArrival(date) {
  return date ? String(date).slice(0, 16).replace('T', ' ') : '-'
}

/** Returns the departure date as-is, or '-' when absent. */
function formatDeparture(date) {
  return date || '-'
}

/**
 * Fetches the paginated task list using the current filters and page, storing rows and pagination meta.
 * Shows a translated error message when the request fails.
 */
async function load() {
  loading.value = true
  try {
    const res = await housekeepingApi.index({
      status: filters.status,
      house_status: filters.house_status,
      room_status: filters.room_status,
      room_id: filters.room_id,
      date: selectedDate.value || undefined,
      page: page.value,
      per_page: 15,
    })
    tasks.value = res.data.data || []
    meta.value = res.data
  } catch (err) {
    toast(err.response?.data?.message || t('housekeeping.loadError'), 'error')
  } finally {
    loading.value = false
  }
  loadDashboard()
}

/**
 * Loads the rooms-and-stays tape for the selected day so the New Task picker
 * can classify each room (vacant / upcoming arrival / departure / in house /
 * maintenance) and auto-fill dates, nights and guests from the booking.
 */
async function loadBoard() {
  if (!selectedDate.value) return
  try {
    const { data } = await housekeepingApi.board({
      window_start: selectedDate.value,
      window_end: selectedDate.value,
    })
    stays.value = data.stays || []
  } catch {
    stays.value = []
  }
}

/** Loads the housekeeping board statistics that drive the KPI strip. */
async function loadDashboard() {
  dashLoading.value = true
  try {
    // The KPI strip follows the same business date as the board, so the
    // arrivals/departures and completed-today figures move with the calendar.
    const day = selectedDate.value || undefined
    const { data } = await housekeepingApi.dashboard({ from: day, to: day })
    dash.value = data
  } catch {
    dash.value = null
  } finally {
    dashLoading.value = false
  }
}

function capKey(key) {
  return key.replace(/_([a-z])/g, (_, c) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase())
}

/** Task progress bars from the open-work buckets. */
const progressRows = computed(() => {
  const tasks = dash.value?.tasks ?? {}
  const total = (tasks.dirty ?? 0) + (tasks.in_progress ?? 0) + (tasks.confirmed ?? 0) + (tasks.verified ?? 0)
  const defs = [
    { key: 'dirty', css: 'bar-red' },
    { key: 'in_progress', css: 'bar-amber' },
    { key: 'confirmed', css: 'bar-blue' },
    { key: 'verified', css: 'bar-green' },
  ]
  return defs.map((def) => ({
    ...def,
    value: tasks[def.key] ?? 0,
    pct: total ? Math.round(((tasks[def.key] ?? 0) / total) * 100) : 0,
    label: t(`housekeeping.status${capKey(def.key)}`),
  }))
})

/** Room status bars from the room buckets. */
const roomRows = computed(() => {
  const rooms = dash.value?.rooms ?? {}
  const total = Math.max(rooms.total ?? 0, 1)
  const defs = [
    { key: 'occupied', css: 'bar-indigo' },
    { key: 'available', css: 'bar-green' },
    { key: 'cleaning', css: 'bar-blue' },
    { key: 'dirty', css: 'bar-red' },
    { key: 'maintenance', css: 'bar-amber' },
  ]
  return defs.map((def) => ({
    ...def,
    value: rooms[def.key] ?? 0,
    pct: Math.round(((rooms[def.key] ?? 0) / total) * 100),
    label: t(`housekeeping.dashRoom${capKey(def.key)}`),
  }))
})

/** Fetches every housekeeping task page for export, honouring the active filters. */
const loadAllTasks = () =>
  collectAllRows((page, perPage) =>
    housekeepingApi.index({
      status: filters.status,
      house_status: filters.house_status,
      room_status: filters.room_status,
      room_id: filters.room_id,
      date: selectedDate.value || undefined,
      page,
      per_page: perPage,
    }),
  ).then((rows) =>
    rows.map((task) => ({
      room: task.room?.room_number ?? '',
      room_type: task.room?.room_type ?? '',
      pax: task.pax ?? '',
      house_status: task.house_status ?? '',
      assigned_to: task.assigned_user?.full_name ?? '',
      room_status: task.room_status ?? '',
      arrival: task.arrival_at ? String(task.arrival_at).slice(0, 10) : '',
      departure: task.departure_at ? String(task.departure_at).slice(0, 10) : '',
      nights: task.nights ?? '',
      status: task.status ?? '',
      supplies: (task.consumables || [])
        .map((line) => `${line.item_name} x${line.quantity}`)
        .join('; '),
    })),
  )

/** Readable column map for the Excel/CSV/PDF exports (flat, presentable rows). */
const exportColumns = [
  { key: 'room', label: 'Room' },
  { key: 'room_type', label: 'Room Type' },
  { key: 'pax', label: 'Pax' },
  { key: 'house_status', label: 'House Status' },
  { key: 'assigned_to', label: 'Assigned To' },
  { key: 'room_status', label: 'Room Status' },
  { key: 'arrival', label: 'Arrival' },
  { key: 'departure', label: 'Departure' },
  { key: 'nights', label: 'Nights' },
  { key: 'status', label: 'Status' },
  { key: 'supplies', label: 'Supplies Used' },
]

/** Loads room and user option lists for the filter and form selects; failures are silently ignored. */
async function loadOptions() {
  try {
    rooms.value = (await roomApi.index({ per_page: 100 })).data.data || []
  } catch {
    // ignore
  }
  try {
    // Only housekeeping staff are offered as assignees.
    users.value = (await userApi.index({ role: 'housekeeping', per_page: 100 })).data.data || []
  } catch {
    // ignore
  }
  try {
    // Supplies are the items registered to the HOUSEKEEPING shelf; the
    // requisition-items endpoint resolves that shelf for the caller.
    const res = await inventoryApi.requisitionItems({ per_page: 100 })
    const rows = res.data.data?.data || res.data.data || []
    stockItems.value = rows
  } catch {
    // Fall back to the whole store when the shelf list is unavailable.
    try {
      const res = await inventoryApi.index({ per_page: 100 })
      stockItems.value = res.data.data?.data || res.data.data || []
    } catch {
      // ignore
    }
  }
}

/** Sets the page number and reloads the task list. */
function goPage(p) {
  page.value = p
  load()
}

/** Resets all filter criteria and reloads the list from page 1. */
function clearFilters() {
  page.value = 1
  filters.status = ''
  filters.house_status = ''
  filters.room_status = ''
  filters.room_id = ''
  load()
}

/** Restores the create/edit form to its default empty state. */
function resetForm() {
  form.room_id = ''
  form.pax = 1
  form.house_status = 'dirty'
  form.room_status = 'vacant'
  form.arrival_at = ''
  form.departure_at = ''
  form.nights = 1
  form.assigned_to = ''
  form.remarks = ''
  form.notes = ''
  form.consumables = []
}

/** Creates a blank consumable supply line for the supplies list. */
function emptyConsumable() {
  return { item_id: '', quantity: 1 }
}

/** Appends a blank consumable supply line to the form. */
function addSupply() {
  form.consumables.push(emptyConsumable())
}

/** Removes the consumable line at the given index from the form. */
function removeSupply(idx) {
  form.consumables.splice(idx, 1)
}

/** Readable stock of a supply item (e.g. "12 litres in stock"). */
function stockHint(itemId) {
  const item = stockItems.value.find((i) => i.item_id === itemId)
  return item ? `${Number(item.quantity_in_stock)} ${item.unit} ${t('housekeeping.inStock')}` : ''
}

/** The housekeeping category implied by a guest's stay. */
function roomStatusFromStay(stay) {
  if (stay.status === 'checked_in') {
    return sameDay(stay.check_out_date, selectedDate.value) ? 'departure' : 'in_house'
  }
  if (stay.status === 'checked_out') return 'checked_out'
  return 'arriving_today'
}

/** Nights between two dates, at least one. */
function nightsBetween(a, b) {
  if (!a || !b) return 1
  const ms = new Date(b) - new Date(a)
  return Math.max(1, Math.round(ms / 86400000))
}

/**
 * Guests on a booking: couple = 2, single = 1, family / group = 3+, otherwise
 * the booked adults plus children (the review's rule).
 */
function guestsForStay(stay) {
  const booked = (Number(stay.num_adults) || 0) + (Number(stay.num_children) || 0)
  if (booked > 0) return booked
  if (stay.booking_type === 'single') return 1
  if (stay.booking_type === 'couple') return 2
  if (['family', 'group'].includes(stay.booking_type)) return 3
  return 1
}

/**
 * Seeds the New Task form from the chosen room:
 *  - VACANT   → no date/time needed.
 *  - IN HOUSE / DEPARTURE / UPCOMING ARRIVAL → check-in and departure dates,
 *    nights and guests filled from the guest's booking.
 *  - MAINTENANCE → just the category.
 */
function applyRoomSelection(roomId) {
  const room = rooms.value.find((r) => r.room_id === roomId)
  if (!room) return

  if (room.status === 'maintenance') {
    form.room_status = 'maintenance'
    return
  }

  const stay = stayForRoom(roomId)
  if (!stay) {
    form.room_status = 'vacant'
    form.arrival_at = ''
    form.departure_at = ''
    form.nights = 1
    form.pax = 1
    return
  }

  form.room_status = roomStatusFromStay(stay)
  form.arrival_at = stay.check_in_date ? `${String(stay.check_in_date).slice(0, 10)}T14:00` : ''
  form.departure_at = stay.check_out_date ? String(stay.check_out_date).slice(0, 10) : ''
  form.nights = Math.max(1, Number(stay.num_days) || nightsBetween(stay.check_in_date, stay.check_out_date))
  form.pax = guestsForStay(stay)
}

// Picking a room in a fresh task seeds the form from the booking. Edit mode
// keeps the values already stored on the task.
watch(
  () => form.room_id,
  (roomId) => {
    if (!showModal.value || editing.value || !roomId) return
    applyRoomSelection(roomId)
  },
)

/** Prepares the modal for creating a brand-new task. */
function openCreate() {
  resetForm()
  modalError.value = ''
  editing.value = false
  editingId.value = null
  showModal.value = true
}

/** Fills the form with an existing task's data and opens the modal in edit mode. */
function openEdit(task) {
  resetForm()
  modalError.value = ''
  editing.value = true
  editingId.value = task.task_id
  form.room_id = task.room_id
  form.pax = task.pax
  form.house_status = task.house_status
  form.room_status = task.room_status
  form.arrival_at = task.arrival_at ? String(task.arrival_at).slice(0, 16) : ''
  form.departure_at = task.departure_at || ''
  form.nights = task.nights
  form.assigned_to = task.assigned_to || ''
  form.remarks = task.remarks || ''
  form.notes = task.notes || ''
  form.consumables = (task.consumables || []).map((line) => ({
    item_id: line.item_id,
    quantity: Number(line.quantity),
  }))
  showModal.value = true
}

/** Hides the create/edit modal. */
function closeModal() {
  showModal.value = false
}

/** Creates or updates the task via the API and refreshes the list on success. */
async function save() {
  modalError.value = ''
  saving.value = true
  try {
    const payload = { ...form }
    if (form.room_status === 'vacant') {
      // A vacant room has no stay behind it: no dates are required.
      payload.arrival_at = null
      payload.departure_at = null
      payload.nights = 1
    } else {
      payload.departure_at = form.departure_at || form.arrival_at?.slice(0, 10)
    }
    payload.consumables = form.consumables
      .filter((line) => line.item_id)
      .map((line) => ({ item_id: line.item_id, quantity: line.quantity }))
    if (editing.value) {
      await housekeepingApi.update(editingId.value, payload)
      toast(t('housekeeping.updateSuccess'))
    } else {
      await housekeepingApi.store(payload)
      toast(t('housekeeping.createSuccess'))
    }
    showModal.value = false
    await load()
  } catch (err) {
    modalError.value = flattenError(err)
  } finally {
    saving.value = false
  }
}

/** Opens the assign modal for the given task, clearing any previous selection. */
function openAssign(task) {
  modalError.value = ''
  assignTaskId.value = task.task_id
  assignUserId.value = ''
  showAssign.value = true
}

/** Assigns the selected user to the task and refreshes the list on success. */
async function assignTask() {
  modalError.value = ''
  saving.value = true
  try {
    const res = await housekeepingApi.assign(assignTaskId.value, {
      assigned_to: assignUserId.value,
    })
    toast(res.data.message || t('housekeeping.assigned'))
    showAssign.value = false
    await load()
  } catch (err) {
    modalError.value = flattenError(err)
  } finally {
    saving.value = false
  }
}

/** Runs a housekeeping action (e.g. start/confirm/verify) and reloads the list, surfacing API errors. */
async function runAction(task, fn, message) {
  try {
    const res = await fn(task.task_id)
    toast(res.data.message || message)
    await load()
  } catch (err) {
    toast(flattenError(err), 'error')
  }
}

// One-liner wrappers that bind the housekeeping workflow actions to the shared
// runAction helper. Assigning starts the work; COMPLETE is the single final
// step (verification and confirmation folded in — see the review).
const complete = (task) => runAction(task, housekeepingApi.complete, t('housekeeping.completed'))
const remove = (task) => runAction(task, housekeepingApi.destroy, t('housekeeping.deleteSuccess'))

/**
 * Flattens a validation/API error into a single readable message string.
 * @param {Error} err - The thrown request error.
 * @returns {string} A space-joined error message or the generic failure text.
 */
function flattenError(err) {
  const messages = err.response?.data?.errors
  return messages
    ? Object.values(messages).flat().join(' ')
    : err.response?.data?.message || t('common.actionFailed')
}

// The universal calendar follows the hotel's business date (night-audit rule):
// changing the day reloads both the task board and the stays behind the picker.
watch(selectedDate, () => {
  page.value = 1
  loadBoard()
  load()
})

onMounted(async () => {
  await businessDateStore.ensureLoaded()
  selectedDate.value = businessDateStore.current
  loadBoard()
  load()
  loadOptions()
})
</script>

<style scoped>
.dashboard-page {
  padding: 32px 20px;
}

/* ---- Always-visible housekeeping dashboard (KPI strip + board cards) ---- */
.hk-dash { margin-bottom: 18px; transition: opacity 0.15s; }
.hk-dash.is-loading { opacity: 0.55; pointer-events: none; }
.summary-kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px;
}
.hk-kpis { margin-bottom: 14px; }
.summary-kpi {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-left: 4px solid #94a3b8;
  border-radius: 10px;
  padding: 12px 14px;
}
.summary-kpi strong {
  display: block;
  font-size: 26px;
  line-height: 1.1;
  margin: 2px 0 4px;
  font-variant-numeric: tabular-nums;
}
.sk-label { font-size: 12px; color: #64748b; }
.sk-sub { font-size: 12px; color: #94a3b8; }
.kpi-warn { color: #b91c1c; font-weight: 700; }
.kpi-to-clean { border-left-color: #ef4444; }
.kpi-in-progress { border-left-color: #f59e0b; }
.kpi-clean { border-left-color: #22c55e; }
.kpi-arrivals { border-left-color: #6366f1; }
.kpi-unassigned { border-left-color: #3b82f6; }
.kpi-completed { border-left-color: #64748b; }

.dash-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 14px;
}
.dash-card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 14px;
}
.dash-card--wide { grid-column: 1 / -1; }
.dash-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 13px;
  color: #334155;
}
.dash-head-note { font-size: 12px; color: #64748b; }
.dash-bars { display: flex; flex-direction: column; gap: 9px; }
.dash-bar {
  display: grid;
  grid-template-columns: 110px 1fr 44px;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: #475569;
}
.db-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.db-track { height: 8px; background: #dbe2ea; border-radius: 999px; overflow: hidden; }
.db-fill { display: block; height: 100%; border-radius: 999px; }
.db-count { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
.bar-red { background: #ef4444; }
.bar-amber { background: #f59e0b; }
.bar-blue { background: #3b82f6; }
.bar-green { background: #22c55e; }
.bar-indigo { background: #6366f1; }

.cat-empty { color: #64748b; font-size: 13px; padding: 6px 0; margin: 0; }
.lines-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.lines-table th {
  text-align: left;
  padding: 6px 8px;
  color: #64748b;
  font-size: 12px;
  border-bottom: 1px solid #e2e8f0;
}
.lines-table td { padding: 6px 8px; border-bottom: 1px solid #f1f5f9; }
.col-qty { text-align: right; font-variant-numeric: tabular-nums; }
.table-scroll { overflow-x: auto; }

.page-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
}

.page-head h1 {
  font-size: 28px;
  font-weight: 800;
}

.hk-occupied-flag {
  margin-left: 6px;
  color: #d97706;
}

.head-actions {
  display: flex;
  gap: 10px;
}

/* Universal calendar: business-date picker in the page header. */
.hsk-calendar {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
  color: #005eb8;
}

.hsk-calendar .input {
  border: none;
  padding: 0;
  width: auto;
  min-width: 130px;
  background: transparent;
}

.hsk-cal-step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 6px;
  background: var(--mrk-blue-light, #e8f1fa);
  color: #005eb8;
  cursor: pointer;
}
.hsk-cal-step:hover { background: #d6e6f7; }

.hsk-cal-today {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 4px;
  padding: 4px 10px;
  border: none;
  border-radius: 6px;
  background: #005eb8;
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.hsk-cal-today:hover { background: #00468c; }

.filter-bar {
  margin-bottom: 16px;
  padding: 16px 20px;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr) auto;
  gap: 12px;
  align-items: end;
}

.filter-actions {
  display: flex;
  gap: 8px;
  padding-bottom: 1px;
}

.muted {
  color: #757575;
  font-size: 12px;
  margin-top: 2px;
}

.capitalize {
  text-transform: capitalize;
}

.actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin-top: 20px;
}

.table-wrap {
  overflow-x: auto;
}

.table-wrap .table {
  min-width: 1100px;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 20px;
}

.modal {
  background: #fff;
  border-radius: 8px;
  width: 100%;
  max-width: 640px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 28px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);
}

.modal-sm {
  max-width: 420px;
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.modal-head h2 {
  font-size: 20px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 8px;
}

.modal-head h2 i {
  color: #005eb8;
}

.modal-close {
  background: none;
  border: none;
  font-size: 18px;
  color: #757575;
  cursor: pointer;
  padding: 4px;
}

.modal-close:hover {
  color: #333;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 16px;
}

.form-full {
  grid-column: 1 / -1;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

.items-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 18px 0 12px;
}

.items-head h3 {
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #005eb8;
}

.item-row {
  border: 1px solid #f1f1f1;
  border-radius: 8px;
  padding: 12px;
  margin-bottom: 10px;
}

.item-grid {
  display: grid;
  grid-template-columns: 3fr 1fr auto;
  gap: 10px;
  align-items: end;
}

.item-remove {
  padding-bottom: 1px;
}

.supplies-summary {
  margin-top: 4px;
  font-size: 11px;
  line-height: 1.4;
}

.supplies-summary i {
  margin-right: 4px;
  color: #005eb8;
}

/* Tablets: 768px is the classic iPad portrait width, so the phone
   treatment below starts at 767px. Without this band a tablet drops
   straight from the full form to a single column. */
@media (min-width: 768px) and (max-width: 1024px) {
  .filter-grid,
  .form-grid {
    grid-template-columns: 1fr 1fr;
  }

  .page-head {
    flex-direction: row;
  }
}

@media (max-width: 767px) {
  .dashboard-page {
    padding: 20px 16px;
  }

  .page-head {
    flex-direction: column;
    align-items: flex-start;
  }

  .filter-grid {
    grid-template-columns: 1fr;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .form-full {
    grid-column: auto;
  }
}
</style>
