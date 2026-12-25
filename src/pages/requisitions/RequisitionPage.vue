<!--
  RequisitionPage.vue — the universal staff requisition (indent) screen.
  Every staff member requests registered store items on their own department
  (management and the store keeper may use any department), saves drafts,
  edits/recalls, sends, and accepts the store's answer. The store keeper's
  "Indent received" tab answers pending requisitions by filling the quantity
  available and supplied, then forwarding them back for acceptance.
-->
<template>
  <div class="rq-page">
    <!-- Success / error banners -->
    <div v-if="notice" class="rq-banner ok">{{ notice }}</div>
    <div v-if="err" class="rq-banner bad">{{ err }}</div>

    <!-- Page header -->
    <div class="rq-head">
      <div>
        <h1>{{ $t('requisitionPanel.title') }}</h1>
        <p class="rq-sub">{{ $t('requisitionPanel.subtitle') }}</p>
      </div>
      <div class="rq-head-actions">
        <button class="rq-btn ghost" @click="load"><i class="fas fa-rotate"></i> {{ $t('requisitionPanel.refresh') }}</button>
        <button v-if="!isStoreManager" class="rq-btn primary" @click="openCreate">
          <i class="fas fa-plus"></i> {{ $t('requisitionPanel.new') }}
        </button>
      </div>
    </div>

    <!-- Tabs -->
    <div v-if="tabs.length" class="rq-tabs">
      <button v-for="tb in tabs" :key="tb.key" :class="['rq-tab', { on: tab === tb.key }]" @click="switchTab(tb.key)">
        {{ tb.label }}
      </button>
    </div>

    <!-- Toolbar: one business date, outlet and status filter -->
    <div class="rq-toolbar">
      <CalendarInput v-model="businessDate" :clearable="false" @change="reload" />
      <select v-model="outletFilter" class="rq-select" @change="reload">
        <option value="">{{ $t('requisitionPanel.allOutlets') }}</option>
        <option v-for="outlet in outlets" :key="outlet.outlet_id" :value="outlet.outlet_id">
          {{ outlet.name }}
        </option>
      </select>
      <select v-model="statusFilter" class="rq-select" @change="setStatusFilter(statusFilter)">
        <option value="all">{{ $t('common.all') }}</option>
        <option value="draft">{{ $t('requisitionPanel.statusDraft') }}</option>
        <option value="pending">{{ $t('requisitionPanel.statusPending') }}</option>
        <option value="complete">{{ $t('requisitionPanel.statusComplete') }}</option>
      </select>
      <span v-if="restricted" class="rq-dept-badge"><i class="fas fa-building"></i> {{ deptName }}</span>
    </div>

    <p v-if="!loading" class="rq-count">
      <i class="fas fa-list" aria-hidden="true"></i>
      {{ $t('requisitionPanel.countForDate', { count: totalCount, date: businessDateLabel }) }}
    </p>

    <!-- List -->
    <section class="rq-card">
      <div v-if="loading" class="rq-loading"><i class="fas fa-circle-notch"></i> {{ $t('common.loading') }}</div>
      <p v-else-if="!indents.length" class="rq-empty">{{ emptyText }}</p>
      <div v-else class="rq-table-scroll">
        <table class="rq-table">
          <thead>
            <tr>
              <th>{{ $t('requisitionPanel.sn') }}</th>
              <th>{{ $t('requisitionPanel.department') }}</th>
              <th>{{ $t('requisitionPanel.outlet') }}</th>
              <th>{{ $t('requisitionPanel.costValue') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="indent in indents" :key="indent.indent_id" class="rq-row" @click="openDetail(indent)">
              <td>
                <button class="rq-ref" @click.stop="openDetail(indent)">{{ indent.indent_number }}</button>
              </td>
              <td>{{ humanizeValue(indent.department_name || indent.department || '—') }}</td>
              <td>{{ indent.outlet_name || '—' }}</td>
              <td><strong>{{ money(costValue(indent)) }}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="lastPage > 1" class="rq-pagination">
        <button class="rq-btn sm ghost" :disabled="page <= 1" @click="goToPage(page - 1)">
          <i class="fas fa-chevron-left"></i>
        </button>
        <span>{{ page }} / {{ lastPage }}</span>
        <button class="rq-btn sm ghost" :disabled="page >= lastPage" @click="goToPage(page + 1)">
          <i class="fas fa-chevron-right"></i>
        </button>
      </div>
    </section>

    <!-- Create / edit modal -->
    <div v-if="modal === 'create' || modal === 'edit'" class="rq-overlay" @click.self="modal = null">
      <div class="rq-modal wide">
        <div class="rq-modal-head">
          <h3><i class="fas fa-file-signature"></i> {{ modal === 'edit' ? $t('requisitionPanel.edit') : $t('requisitionPanel.new') }}</h3>
          <button class="rq-x" @click="modal = null">×</button>
        </div>
        <div class="rq-modal-body">
          <div v-if="err" class="rq-banner bad">{{ err }}</div>
          <label v-if="!restricted" class="rq-fld">
            <span>{{ $t('requisitionPanel.department') }}</span>
            <SearchableSelect v-model="form.department_id" :options="departmentOptions" :force-search="true" />
          </label>
          <label v-if="supplyStoreOptions.length" class="rq-fld">
            <span>{{ $t('requisitionPanel.requestFromStore') }}</span>
            <select v-model="form.source_department_id" class="rq-input">
              <option v-for="option in supplyStoreOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
          </label>
          <p v-if="supplyStoreName" class="rq-hint">{{ $t('requisitionPanel.storeStockHint', { store: supplyStoreName }) }}</p>
          <div class="rq-fld">
            <span>{{ $t('requisitionPanel.items') }}</span>
            <p v-if="restricted && !availableItems.length" class="rq-hint">{{ itemEmptyLabel }}</p>
            <div class="rq-line rq-line-head">
              <span aria-hidden="true"></span>
              <span>{{ $t('requisitionPanel.requested') }}</span>
              <span>{{ $t('requisitionPanel.siUnit') }}</span>
              <span></span>
            </div>
            <div v-for="(line, idx) in form.lines" :key="idx" class="rq-line">
              <SearchableSelect
                v-model="line.item_id"
                :options="itemOptions"
                :force-search="true"
                :placeholder="$t('requisitionPanel.selectItem')"
                :empty-label="itemEmptyLabel"
                :searching="itemsLoading"
                empty-as-hint
              >
                <template #option="{ option }">
                  <span class="rq-item-option">
                    <span>{{ option.name }} — {{ $t('requisitionPanel.inStock') }}: {{ option.quantity }} {{ option.unit }}</span>
                    <span v-if="option.status === 'out_of_stock'" class="badge badge-red">
                      {{ option.outOfStockSince ? $t('requisitionPanel.outOfStockSince', { date: option.outOfStockSince }) : $t('inventory.statusOutOfStock') }}
                    </span>
                    <span v-else-if="option.status === 'low_stock'" class="badge badge-yellow">{{ $t('inventory.statusLowStock') }}</span>
                  </span>
                </template>
              </SearchableSelect>
              <input v-model.number="line.quantity" type="number" min="0.01" step="any" class="rq-input slim" />
              <span class="rq-si-unit">{{ unitOf(line.item_id) }}</span>
              <button class="rq-x" @click="form.lines.splice(idx, 1)">×</button>
            </div>
            <button class="rq-btn sm ghost" @click="form.lines.push({ item_id: null, quantity: 1 })">
              <i class="fas fa-plus"></i> {{ $t('requisitionPanel.addLine') }}
            </button>
          </div>
          <label class="rq-fld"><span>{{ $t('requisitionPanel.notes') }}</span><input v-model="form.notes" class="rq-input" /></label>
        </div>
        <div class="rq-modal-foot">
          <button class="rq-btn ghost" @click="modal = null">{{ $t('common.cancel') }}</button>
          <button class="rq-btn ghost" :disabled="saving" @click="save('draft')">{{ $t('requisitionPanel.saveDraft') }}</button>
          <button class="rq-btn primary" :disabled="saving" @click="save(modal === 'edit' ? null : 'pending')">
            <i class="fas fa-paper-plane"></i> {{ saving ? $t('common.saving') : (modal === 'edit' ? $t('requisitionPanel.update') : $t('requisitionPanel.sendNow')) }}
          </button>
        </div>
      </div>
    </div>

    <!-- Supply modal (store keeper answers) -->
    <div v-if="modal === 'supply'" class="rq-overlay" @click.self="modal = null">
      <div class="rq-modal wide">
        <div class="rq-modal-head">
          <h3><i class="fas fa-truck-ramp-box"></i> {{ $t('requisitionPanel.supply') }} — {{ editing?.indent_number }}</h3>
          <button class="rq-x" @click="modal = null">×</button>
        </div>
        <div class="rq-modal-body">
          <p class="rq-hint">{{ $t('requisitionPanel.answerHint') }}</p>
          <div v-if="err" class="rq-banner bad">{{ err }}</div>
          <label class="rq-fld">
            <span>{{ $t('requisitionPanel.sourceShelf') }}</span>
            <select v-model="supplySourceDepartmentId" class="rq-input">
              <option value="">{{ $t('requisitionPanel.autoSourceShelf') }}</option>
              <option v-for="d in sourceDepartmentOptions" :key="d.department_id" :value="d.department_id">{{ d.name }}</option>
            </select>
          </label>
          <div class="rq-table-scroll">
            <table class="rq-table">
              <thead>
                <tr>
                  <th>{{ $t('requisitionPanel.items') }}</th>
                  <th>{{ $t('requisitionPanel.requested') }}</th>
                  <th>{{ $t('requisitionPanel.inStock') }}</th>
                  <th>{{ $t('requisitionPanel.available') }}</th>
                  <th>{{ $t('requisitionPanel.supplied') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="line in supplyLines" :key="line.indent_item_id">
                  <td><strong>{{ line.item_name }}</strong></td>
                  <td>{{ line.requested }}</td>
                  <td><strong :class="{ 'rq-low': Number(line.stock) <= 0 }">{{ line.stock }}</strong></td>
                  <td><input v-model.number="line.available" type="number" min="0" step="any" class="rq-input slim" /></td>
                  <td><input v-model.number="line.supplied" type="number" min="0" step="any" class="rq-input slim" /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="rq-modal-foot">
          <button class="rq-btn ghost" @click="modal = null">{{ $t('common.cancel') }}</button>
          <button class="rq-btn primary warn-fill" :disabled="saving" @click="submitSupply">
            <i class="fas fa-paper-plane"></i> {{ saving ? $t('common.saving') : $t('requisitionPanel.sendBack') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Out-of-stock warning: the request is already submitted, but the
         department is now waiting for the store to replenish these lines. -->
    <div v-if="outOfStockNotice" class="rq-overlay top" @click.self="dismissOutOfStock">
      <div class="rq-modal">
        <div class="rq-modal-head">
          <h3><i class="fas fa-triangle-exclamation"></i> {{ $t('requisitionPanel.outOfStockTitle') }}</h3>
          <button class="rq-x" @click="dismissOutOfStock">×</button>
        </div>
        <div class="rq-modal-body">
          <p class="rq-hint">{{ $t('requisitionPanel.outOfStockBody') }}</p>
          <ul class="rq-warning-list">
            <li v-for="item in outOfStockNotice.items" :key="item.item_id">
              <strong>{{ item.item_name }}</strong>
              <span>{{ $t('requisitionPanel.requested') }}: {{ item.quantity }} {{ item.unit }}</span>
            </li>
          </ul>
          <p class="rq-hint">{{ $t('requisitionPanel.outOfStockHint') }}</p>
        </div>
        <div class="rq-modal-foot">
          <button class="rq-btn primary" @click="dismissOutOfStock">
            {{ $t('requisitionPanel.outOfStockContinue') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Notify modal (send the requisition by e-mail and/or SMS) -->
    <div v-if="showNotify" class="rq-overlay top" @click.self="showNotify = false">
      <div class="rq-modal">
        <div class="rq-modal-head">
          <h3><i class="fas fa-paper-plane"></i> {{ $t('requisitionPanel.notifyTitle') }} — {{ notifyIndent?.indent_number }}</h3>
          <button class="rq-x" @click="showNotify = false">×</button>
        </div>
        <div class="rq-modal-body">
          <div v-if="notifyErr" class="rq-banner bad">{{ notifyErr }}</div>
          <p class="rq-hint">{{ $t('requisitionPanel.notifyHint') }}</p>
          <div class="rq-channels">
            <label v-for="ch in channels" :key="ch.key" class="rq-channel" :class="{ on: notifyChannel === ch.key }">
              <input type="radio" name="rq-channel" :value="ch.key" v-model="notifyChannel" />
              <i :class="ch.icon"></i> {{ $t(ch.label) }}
            </label>
          </div>
          <label v-if="notifyChannel !== 'both'" class="rq-fld">
            <span>{{ notifyChannel === 'sms' ? $t('requisitionPanel.phone') : $t('common.email') }}</span>
            <input
              v-model="notifyTo"
              class="rq-input"
              :type="notifyChannel === 'sms' ? 'tel' : 'email'"
              :placeholder="$t('requisitionPanel.recipientPlaceholder')"
            />
          </label>
          <p v-else class="rq-hint">{{ $t('requisitionPanel.bothHint') }}</p>
        </div>
        <div class="rq-modal-foot">
          <button class="rq-btn ghost" @click="showNotify = false">{{ $t('common.cancel') }}</button>
          <button class="rq-btn primary" :disabled="notifySending" @click="submitNotify">
            <i class="fas fa-paper-plane"></i> {{ notifySending ? $t('common.saving') : $t('requisitionPanel.send') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Reason modal (void / reject) -->
    <div v-if="modal === 'reason'" class="rq-overlay" @click.self="modal = null">
      <div class="rq-modal">
        <div class="rq-modal-head">
          <h3><i class="fas fa-circle-exclamation"></i> {{ $t('requisitionPanel.reasonTitle') }}</h3>
          <button class="rq-x" @click="modal = null">×</button>
        </div>
        <div class="rq-modal-body">
          <div v-if="err" class="rq-banner bad">{{ err }}</div>
          <label class="rq-fld"><span>{{ $t('requisitionPanel.reasonTitle') }}</span><textarea v-model="reasonText" rows="3" class="rq-input area" :placeholder="$t('requisitionPanel.reasonPlaceholder')"></textarea></label>
        </div>
        <div class="rq-modal-foot">
          <button class="rq-btn ghost" @click="modal = null">{{ $t('common.cancel') }}</button>
          <button class="rq-btn danger" :disabled="saving" @click="confirmReason">{{ saving ? $t('common.saving') : $t('common.save') }}</button>
        </div>
      </div>
    </div>

    <!-- Accept confirmation modal -->
    <div v-if="modal === 'acceptConfirm'" class="rq-overlay" @click.self="modal = null">
      <div class="rq-modal">
        <div class="rq-modal-head">
          <h3><i class="fas fa-hand-holding"></i> {{ $t('requisitionPanel.accept') }}</h3>
          <button class="rq-x" @click="modal = null">×</button>
        </div>
        <div class="rq-modal-body">
          <div v-if="err" class="rq-banner bad">{{ err }}</div>
          <p class="rq-result-text">{{ $t('requisitionPanel.confirmAccept', { ref: editing?.indent_number }) }}</p>
        </div>
        <div class="rq-modal-foot">
          <button class="rq-btn ghost" @click="modal = null">{{ $t('common.cancel') }}</button>
          <button class="rq-btn primary" :disabled="saving" @click="confirmAccept">
            <i class="fas fa-hand-holding"></i> {{ saving ? $t('common.saving') : $t('requisitionPanel.accept') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Acceptance / rejection result modal -->
    <div v-if="resultModal" class="rq-overlay top" @click.self="resultModal = null">
      <div class="rq-modal rq-result">
        <div class="rq-result-icon" :class="resultModal.kind">
          <i :class="resultModal.kind === 'accept' ? 'fas fa-circle-check' : 'fas fa-circle-xmark'"></i>
        </div>
        <h3>{{ resultModal.title }}</h3>
        <p class="rq-result-text">{{ resultModal.message }}</p>
        <p v-if="resultModal.ref" class="rq-result-ref">{{ resultModal.ref }}</p>
        <div class="rq-modal-foot center">
          <button class="rq-btn primary" @click="resultModal = null">{{ $t('common.modal.ok') }}</button>
        </div>
      </div>
    </div>

    <!-- Detail modal (read-only + print) -->
    <div v-if="modal === 'detail'" class="rq-overlay" @click.self="modal = null">
      <div class="rq-modal wide" id="rq-print">
        <div class="rq-modal-head">
          <h3><i class="fas fa-file-signature"></i> {{ editing?.indent_number }}</h3>
          <button class="rq-x" @click="modal = null">×</button>
        </div>
        <div class="rq-modal-body">
          <div class="rq-letterhead">
            <div class="rq-letterhead-main">
              <h2>{{ hotelName }}</h2>
              <p v-if="hotelAddressLine">{{ hotelAddressLine }}</p>
              <p v-if="hotelContactLine">{{ hotelContactLine }}</p>
              <p v-if="hotelTaxLine" class="rq-letterhead-tax">{{ hotelTaxLine }}</p>
            </div>
            <div class="rq-letterhead-doc">
              <strong>{{ $t('requisitionPanel.title') }}</strong>
              <span>{{ editing?.indent_number }}</span>
            </div>
          </div>
          <div class="rq-meta">
            <span><strong>{{ $t('requisitionPanel.businessDate') }}:</strong> {{ businessDateOf(editing) }}</span>
            <span><strong>{{ $t('requisitionPanel.department') }}:</strong> {{ editing?.department_name || '—' }}</span>
            <span><strong>{{ $t('requisitionPanel.outlet') }}:</strong> {{ editing?.outlet_name || '—' }}</span>
            <span><strong>{{ $t('requisitionPanel.requestedBy') }}:</strong> {{ editing?.requester_name || '—' }}</span>
            <span><strong>{{ $t('requisitionPanel.costValue') }}:</strong> {{ money(costValue(editing)) }}</span>
            <span><strong>{{ $t('common.status') }}:</strong> {{ statusLabel(editing?.status) }}</span>
            <span v-if="editing?.notes"><strong>{{ $t('requisitionPanel.notes') }}:</strong> {{ editing.notes }}</span>
            <span v-if="editing?.void_reason"><strong>{{ $t('requisitionPanel.reasonTitle') }}:</strong> {{ editing.void_reason }}</span>
          </div>
          <div v-if="editing" class="rq-detail-actions no-print">
            <template v-if="canEdit(editing)">
              <button class="rq-btn sm ghost" @click="openEdit(editing)"><i class="fas fa-pen"></i> {{ $t('requisitionPanel.edit') }}</button>
              <button class="rq-btn sm ok" @click="send(editing)"><i class="fas fa-paper-plane"></i> {{ $t('requisitionPanel.send') }}</button>
            </template>
            <button v-if="canRecall(editing)" class="rq-btn sm ghost" @click="recall(editing)">
              <i class="fas fa-rotate-left"></i> {{ $t('requisitionPanel.recall') }}
            </button>
            <button v-if="canSupply(editing)" class="rq-btn sm warning" @click="openSupply(editing)">
              <i class="fas fa-truck-ramp-box"></i> {{ $t('requisitionPanel.answerForward') }}
            </button>
            <button v-if="canAccept(editing)" class="rq-btn sm primary" @click="accept(editing)">
              <i class="fas fa-hand-holding"></i> {{ $t('requisitionPanel.accept') }}
            </button>
            <button v-if="canRejectAnswer(editing)" class="rq-btn sm ghost danger-text" @click="askReason(reject, editing)">
              <i class="fas fa-xmark"></i> {{ $t('requisitionPanel.reject') }}
            </button>
            <button v-if="canVoid(editing)" class="rq-btn sm ghost danger-text" @click="askReason(voidRequisition, editing)">
              <i class="fas fa-ban"></i> {{ $t('requisitionPanel.void') }}
            </button>
            <button v-if="canCancel(editing)" class="rq-btn sm ghost danger-text" @click="askReason(cancelRequisition, editing)">
              <i class="fas fa-xmark"></i> {{ $t('requisitionPanel.cancel') }}
            </button>
          </div>
          <div class="rq-table-scroll">
            <table class="rq-table">
              <thead>
                <tr>
                  <th>{{ $t('requisitionPanel.items') }}</th>
                  <th>{{ $t('requisitionPanel.requested') }}</th>
                  <th>{{ $t('requisitionPanel.available') }}</th>
                  <th>{{ $t('requisitionPanel.supplied') }}</th>
                  <th>{{ $t('requisitionPanel.received') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="l in editing?.items || []" :key="l.indent_item_id">
                  <td><strong>{{ l.item_name }}</strong></td>
                  <td>{{ l.quantity }}</td>
                  <td>{{ l.quantity_available }}</td>
                  <td>{{ l.quantity_supplied }}</td>
                  <td>{{ l.quantity_received }}</td>
                </tr>
                <tr v-if="!(editing?.items || []).length">
                  <td colspan="5" class="rq-empty-inline">{{ $t('requisitionPanel.emptyMine') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="rq-modal-foot no-print">
          <button class="rq-btn ghost" @click="modal = null">{{ $t('common.cancel') }}</button>
          <button class="rq-btn ghost" @click="emailDetail"><i class="fas fa-paper-plane"></i> {{ $t('requisitionPanel.notify') }}</button>
          <button class="rq-btn primary" @click="printDetail"><i class="fas fa-print"></i> {{ $t('requisitionPanel.print') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { inventoryOpsApi } from '@/api'
import SearchableSelect from '@/components/SearchableSelect.vue'
import CalendarInput from '@/components/CalendarInput.vue'
import { useWorkingDateStore } from '@/stores/workingDate'
import { usePrintSettingsStore } from '@/stores/printSettings'
import { printElementSilently } from '@/utils/reportPrint'
import { getOfficialHeader } from '@/utils/officialHeader'
import { selectedOutlet, selectedStore, storeOutlets, mainStore, outlets, useOutletContext } from '@/composables/useOutletContext'
import { formatMoney } from '@/utils/currency'

const { t } = useI18n()
const auth = useAuthStore()
const workingDateStore = useWorkingDateStore()
const printStore = usePrintSettingsStore()
const { loadOutlets } = useOutletContext()

const KEEPER_ROLES = ['store_manager', 'hotel_admin', 'manager', 'owner', 'superadmin']

const role = computed(() => auth.user?.user_role)
// Every panel except the waiter carries the full requisition page exactly as
// management sees it (tabs, inbox, supply/approve, any department).
const isKeeper = computed(() => role.value !== 'waiter')
const isStoreManager = computed(() => role.value === 'store_manager')
const isManagement = computed(() => KEEPER_ROLES.includes(role.value))
// Per the panel review, an item registered to another department is neither
// visible nor selectable: every mapped staff member is scoped to their own
// shelf, back office panels included. The store keeper works the whole store,
// so they (and the superadmin) are never scoped. Staff with no department on
// file have no shelf to scope to and keep the full catalogue. The backend
// enforces the same rule when it stamps department_id on the requisition.
const UNSCOPED_ROLES = ['store_manager', 'superadmin', 'hotel_admin', 'manager']
const restricted = computed(() => !UNSCOPED_ROLES.includes(role.value) && !!myDepartmentId.value)
const deptName = computed(() => auth.user?.department || '')

// The store manager owns everything, so it never asks itself for items: its
// page shows incoming requisitions to answer and the indents already answered
// and forwarded. Other keepers/managers keep their own + the shared inbox.
const tabs = computed(() => {
  if (isStoreManager.value) {
    return [
      { key: 'received', label: t('requisitionPanel.receivedIndents') },
      { key: 'forward', label: t('requisitionPanel.inbox') },
    ]
  }
  if (isKeeper.value) {
    return [
      { key: 'mine', label: t('requisitionPanel.myRequisitions') },
      { key: 'inbox', label: t('requisitionPanel.inbox') },
    ]
  }
  return []
})

/** One business date, synced to day close, drives both lists. */
const businessDate = ref(workingDateStore.workingDate)
const businessDateLabel = computed(() => {
  const value = businessDate.value
  if (!value) return ''
  const date = String(value).length === 10 ? new Date(`${value}T00:00:00`) : new Date(value)
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
})
const outletFilter = ref('')
const statusFilter = ref('pending')
const page = ref(1)
const lastPage = ref(1)
const totalCount = ref(0)
const PER_PAGE = 15

const tab = ref(isStoreManager.value ? 'received' : 'mine')
const indents = ref([])
const loading = ref(false)
const saving = ref(false)
const notice = ref('')
const err = ref('')

const modal = ref(null)
const editing = ref(null)
const editingAction = ref(null)
const reasonText = ref('')
const resultModal = ref(null)

// Notify (send by e-mail / SMS / both) — a requisition can be pushed to a
// recipient on demand. `notifyIndent` is the requisition being sent, and
// `notifyChannel` picks the transport.
const showNotify = ref(false)
const hotelHeader = ref({})
const notifyIndent = ref(null)
const notifyChannel = ref('email')
const notifyTo = ref('')
const notifySending = ref(false)
const notifyErr = ref('')
// The requisition is submitted before this warning is shown, so the dialog is
// purely informational: it lists the empty shelf lines the department is now
// waiting on. `notifyAfterWarning` continues the normal notify prompt.
const outOfStockNotice = ref(null)
const notifyAfterWarning = ref(null)

const hotelName = computed(() => hotelHeader.value.name || auth.user?.tenant?.hotel_name || 'MRK Hotels')
const hotelAddressLine = computed(() =>
  [hotelHeader.value.address, hotelHeader.value.city, hotelHeader.value.country].filter(Boolean).join(', '),
)
const hotelContactLine = computed(() =>
  [
    hotelHeader.value.phone ? `Tel: ${hotelHeader.value.phone}` : '',
    hotelHeader.value.email ? `Email: ${hotelHeader.value.email}` : '',
  ].filter(Boolean).join(' · '),
)
const hotelTaxLine = computed(() =>
  [
    hotelHeader.value.tin ? `TIN: ${hotelHeader.value.tin}` : '',
    hotelHeader.value.vrn ? `VRN: ${hotelHeader.value.vrn}` : '',
  ].filter(Boolean).join(' · '),
)

const channels = [
  { key: 'email', label: 'common.email', icon: 'fas fa-envelope' },
  { key: 'sms', label: 'requisitionPanel.sms', icon: 'fas fa-comment-sms' },
  { key: 'both', label: 'requisitionPanel.both', icon: 'fas fa-share-nodes' },
]

const departments = ref([])
const items = ref([])
const itemsLoading = ref(false)
const itemsError = ref('')
let itemsRequest = 0
const form = reactive({ department_id: null, source_department_id: '', notes: '', lines: [{ item_id: null, quantity: 1 }] })
const supplyStoreOptions = computed(() => storeOutlets.value
  .map((outlet) => ({
    value: outlet.stock_department?.department_id || '',
    label: outlet.name || '—',
  }))
  .filter((option) => option.value))
const supplyStoreName = computed(() => {
  const id = form.source_department_id || supplyStoreOptions.value[0]?.value || ''
  return supplyStoreOptions.value.find((option) => option.value === id)?.label || ''
})
const supplyLines = ref([])
const supplySourceDepartmentId = ref('')
const supplyDefaultShelfId = ref('')

const allStatuses = ['draft', 'pending', 'forwarded', 'approved', 'fulfilled', 'rejected', 'voided']
const completeStatuses = ['forwarded', 'approved', 'fulfilled', 'rejected', 'voided']
const filterStatuses = {
  all: allStatuses,
  draft: ['draft'],
  pending: ['pending'],
  complete: completeStatuses,
}
const tabStatuses = computed(() => {
  let statuses = filterStatuses[statusFilter.value] || allStatuses
  if (tab.value === 'inbox' || tab.value === 'received') statuses = statuses.filter((s) => s !== 'draft')
  if (tab.value === 'forward') statuses = statuses.filter((s) => ['forwarded', 'approved', 'fulfilled'].includes(s))
  return statuses
})
const statusKeyMap = {
  draft: 'requisitionPanel.statusDraft',
  pending: 'requisitionPanel.statusPending',
  forwarded: 'requisitionPanel.statusForwarded',
  approved: 'requisitionPanel.statusApproved',
  fulfilled: 'requisitionPanel.statusFulfilled',
  rejected: 'requisitionPanel.statusRejected',
  voided: 'requisitionPanel.statusVoided',
}
const departmentOptions = computed(() =>
  departments.value.map((d) => ({ value: d.department_id, label: d.name })),
)
const sourceDepartmentOptions = computed(() =>
  departments.value.filter((d) => d.department_id !== editing.value?.department_id),
)

const availableItems = computed(() => items.value)

/** The signed-in user's own shelf, resolved by id or by department name. */
const myDepartmentId = computed(() => {
  if (auth.user?.department_id) return auth.user.department_id
  const name = String(auth.user?.department || '').trim().toLowerCase()
  if (!name) return null
  return departments.value.find((d) => String(d.name || '').trim().toLowerCase() === name)?.department_id || null
})

const itemEmptyLabel = computed(() => {
  if (itemsLoading.value) return t('common.loading')
  if (itemsError.value) return itemsError.value
  return '  -- Select an item -- '
})

function formatStockDate(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const itemOptions = computed(() =>
  availableItems.value.map((i) => {
    const quantity = Number(i.shelf_quantity_in_stock ?? i.quantity_in_stock ?? 0)
    const status = i.shelf_status
      || (quantity <= 0 ? 'out_of_stock' : quantity <= Number(i.reorder_level || 0) ? 'low_stock' : 'in_stock')
    const outOfStockSince = status === 'out_of_stock' ? formatStockDate(i.out_of_stock_since) : ''
    const statusLabel = status === 'out_of_stock'
      ? (outOfStockSince ? t('requisitionPanel.outOfStockSince', { date: outOfStockSince }) : t('inventory.statusOutOfStock'))
      : status === 'low_stock'
        ? t('inventory.statusLowStock')
        : ''
    return {
      value: i.item_id,
      name: i.item_name,
      quantity,
      unit: i.unit || '',
      status,
      statusLabel,
      outOfStockSince,
      label: `${i.item_name} — ${t('requisitionPanel.inStock')}: ${quantity} ${i.unit || ''}${statusLabel ? ` — ${statusLabel}` : ''}`.trim(),
    }
  }),
)

/** SI unit of the selected registered item, shown in the requisition line. */
function unitOf(itemId) {
  if (!itemId) return '—'
  return items.value.find((i) => String(i.item_id) === String(itemId))?.unit || '—'
}

const emptyText = computed(() => {
  if (tab.value === 'received') return t('requisitionPanel.emptyReceived')
  if (tab.value === 'forward' || tab.value === 'inbox') return t('requisitionPanel.emptyInbox')
  return t('requisitionPanel.emptyMine')
})

function statusLabel(s) {
  return s ? t(statusKeyMap[s] || 'common.status') : '—'
}
function money(value) {
  return formatMoney(value || 0)
}
function businessDateOf(indent) {
  const value = indent?.business_date || indent?.created_at
  if (!value) return '—'
  const date = String(value).length === 10 ? new Date(`${value}T00:00:00`) : new Date(value)
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
}
function costValue(indent) {
  if (!indent) return 0
  return ['forwarded', 'approved', 'fulfilled'].includes(indent.status)
    ? Number(indent.supplied_cost_value ?? indent.cost_value ?? 0)
    : Number(indent.cost_value ?? 0)
}
function isRequester(indent) {
  return indent.requested_by === auth.user?.user_id || indent.requester?.user_id === auth.user?.user_id
}

function canEdit(i) { return isRequester(i) && ['draft', 'pending'].includes(i.status) }
function canRecall(i) {
  // The requester recalls a sent request; the store keeper pulls back a
  // forwarded answer ONLY while it is still unanswered — once the requester
  // accepts, recall is gone and only view/void (management) remain.
  return (isRequester(i) && i.status === 'pending')
    || (isKeeper.value && !isRequester(i) && i.status === 'forwarded' && !i.accepted_at)
}
function canAccept(i) { return isRequester(i) && i.status === 'forwarded' }
// Once the store has answered a requisition, the requester may only ACCEPT it
// or REJECT it back to the store (never approve or reject their own pending
// request — that stays with the store keeper/management).
function canRejectAnswer(i) { return isRequester(i) && i.status === 'forwarded' }
function canSupply(i) { return isKeeper.value && !isRequester(i) && i.status === 'pending' }
function canVoid(i) {
  // Void is destructive, so only MANAGEMENT may void; and the store keeper can
  // no longer recall once the requester has accepted the forwarded answer.
  return isManagement.value && ['pending', 'approved', 'forwarded', 'fulfilled'].includes(i.status)
}
// The requester cancels their OWN requisition while it is still theirs to
// cancel: a draft or a sent-but-unanswered pending request. Once the store has
// forwarded an answer the requester accepts/rejects it instead of cancelling.
function canCancel(i) {
  return isRequester(i) && ['draft', 'pending'].includes(i.status)
}

function loadMessage(e, fallback) {
  return e?.response?.data?.message || fallback || t('requisitionPanel.failed')
}

async function loadItems() {
  const request = ++itemsRequest
  itemsLoading.value = true
  itemsError.value = ''
  try {
    const all = []
    let itemPage = 1
    let last = 1
    const sourceDepartmentId = form.source_department_id || supplyStoreOptions.value[0]?.value || undefined
    do {
      const res = await inventoryOpsApi.requisitionItems({ per_page: 100, page: itemPage, source_department_id: sourceDepartmentId })
      const pageItems = res.data?.data || res.data || []
      if (Array.isArray(pageItems)) all.push(...pageItems)
      last = res.data?.last_page ?? 1
      itemPage += 1
    } while (itemPage <= last)
    if (request === itemsRequest) items.value = all
  } catch (e) {
    if (request === itemsRequest) {
      items.value = []
      itemsError.value = loadMessage(e, t('requisitionPanel.failed'))
    }
  } finally {
    if (request === itemsRequest) itemsLoading.value = false
  }
}

async function loadDepartments() {
  try {
    const res = await inventoryOpsApi.departments()
    departments.value = res.data.departments || []
  } catch { departments.value = [] }
}

async function load() {
  loading.value = true
  err.value = ''
  notice.value = ''
  try {
    if (!tabStatuses.value.length) {
      indents.value = []
      lastPage.value = 1
      totalCount.value = 0
      return
    }
    const params = {
      per_page: PER_PAGE,
      page: page.value,
      mine: tab.value === 'mine' ? 1 : 0,
      statuses: tabStatuses.value,
    }
    if (businessDate.value) params.date = businessDate.value
    if (outletFilter.value) params.outlet_id = outletFilter.value
    const res = await inventoryOpsApi.indents(params)
    indents.value = res.data.indents || []
    totalCount.value = Number(res.data.meta?.total ?? indents.value.length)
    const nextLastPage = Math.max(1, Number(res.data.meta?.last_page || 1))
    if (page.value > nextLastPage) {
      page.value = nextLastPage
      return load()
    }
    lastPage.value = nextLastPage
  } catch (e) {
    err.value = loadMessage(e)
  } finally {
    loading.value = false
  }
}

function reload() {
  page.value = 1
  load()
}

function goToPage(next) {
  page.value = next
  load()
}

function switchTab(next) {
  tab.value = next
  reload()
}
function setStatusFilter(next) {
  statusFilter.value = next
  reload()
}

function openCreate() {
  err.value = ''
  Object.assign(form, {
    department_id: restricted.value ? myDepartmentId.value : (departments.value[0]?.department_id || null),
    source_department_id: form.source_department_id || selectedStore.value?.stock_department?.department_id || mainStore.value?.stock_department?.department_id || '',
    notes: '',
    lines: [{ item_id: null, quantity: 1 }],
  })
  editing.value = null
  modal.value = 'create'
  loadItems()
}

function openEdit(indent) {
  err.value = ''
  editing.value = indent
  const lines = (indent.items || []).map((l) => ({ item_id: l.item_id, quantity: l.quantity }))
  Object.assign(form, {
    department_id: indent.department_id || myDepartmentId.value,
    source_department_id: indent.source_department_id || selectedStore.value?.stock_department?.department_id || mainStore.value?.stock_department?.department_id || '',
    notes: indent.notes || '',
    lines: lines.length ? lines : [{ item_id: null, quantity: 1 }],
  })
  modal.value = 'edit'
  loadItems()
}

async function save(forStatus) {
  const payloadStatus = forStatus || null
  const isEdit = modal.value === 'edit' && editing.value
  const payload = {
    outlet_id: isEdit ? null : (selectedOutlet.value?.outlet_id || null),
    department_id: form.department_id,
    source_department_id: form.source_department_id || undefined,
    notes: form.notes,
    items: form.lines.filter((l) => l.item_id && l.quantity > 0),
  }
  if (payloadStatus) payload.status = payloadStatus
  if (!payload.items.length) {
    err.value = t('requisitionPanel.failed')
    return
  }
  saving.value = true
  err.value = ''
  try {
    if (modal.value === 'edit' && editing.value) {
      const res = await inventoryOpsApi.updateIndent(editing.value.indent_id, payload)
      const updated = res.data?.indent ?? res.data?.data ?? res.data
      if (updated?.business_date) businessDate.value = updated.business_date
      notice.value = t('requisitionPanel.updated')
      const outOfStock = res.data?.out_of_stock_items || []
      if (outOfStock.length) {
        modal.value = null
        await load()
        saving.value = false
        showOutOfStock(outOfStock)
        return
      }
    } else {
      const res = await inventoryOpsApi.storeIndent(payload)
      // The backend replies with the created requisition as `indent`. Fall
      // back to `data` for older responses so the notify step still works.
      const created = res.data?.indent ?? res.data?.data ?? res.data
      const outOfStock = res.data?.out_of_stock_items || []
      notice.value = payloadStatus === 'draft' ? t('requisitionPanel.savedDraft') : t('requisitionPanel.created')
      // A saved draft is not ready to notify; a submitted request is — offer to
      // push it out right away (the operator can still cancel and send later).
      if (payloadStatus === 'pending' && created?.indent_id) {
        // Show the new request even if the operator had another date selected:
        // it belongs to the hotel's current business date, not the filter.
        if (created.business_date) businessDate.value = created.business_date
        modal.value = null
        await load()
        saving.value = false
        if (outOfStock.length) {
          showOutOfStock(outOfStock, created)
        } else {
          openNotify(created)
        }
        return
      }
      if (created?.business_date) businessDate.value = created.business_date
    }
    modal.value = null
    await load()
  } catch (e) {
    err.value = loadMessage(e)
  } finally {
    saving.value = false
  }
}

async function send(indent) {
  if (!window.confirm(t('requisitionPanel.confirmSend', { ref: indent.indent_number }))) return
  saving.value = true
  err.value = ''
  try {
    const res = await inventoryOpsApi.sendIndent(indent.indent_id)
    const sent = res.data?.indent ?? res.data?.data ?? res.data
    const outOfStock = res.data?.out_of_stock_items || []
    // Keep the list on the date the requisition belongs to, which is the date
    // it was created — sending it later must not move it.
    if (sent?.business_date) businessDate.value = sent.business_date
    notice.value = t('requisitionPanel.sent')
    await load()
    // Sending is exactly when the recipient must hear about it, so offer the
    // notify dialog straight away — after warning about empty shelf lines.
    saving.value = false
    const target = sent?.indent_id ? sent : indent
    if (outOfStock.length) {
      showOutOfStock(outOfStock, target)
    } else {
      openNotify(target)
    }
  } catch (e) { err.value = loadMessage(e) } finally { saving.value = false }
}

async function recall(indent) {
  if (!window.confirm(t('requisitionPanel.confirmRecall', { ref: indent.indent_number }))) return
  saving.value = true
  err.value = ''
  try {
    await inventoryOpsApi.recallIndent(indent.indent_id)
    notice.value = t('requisitionPanel.recalledMsg')
    await load()
  } catch (e) { err.value = loadMessage(e) } finally { saving.value = false }
}

function stockOnSupplyShelf(line, shelfId) {
  if (!shelfId) return Number(line.global_stock ?? 0)
  const shelves = line.shelf_quantities || {}
  if (Object.keys(shelves).length) return Number(shelves[shelfId] ?? 0)
  return Number(line.global_stock ?? 0)
}

function refreshSupplyStocks() {
  const shelfId = supplySourceDepartmentId.value || supplyDefaultShelfId.value
  for (const line of supplyLines.value) {
    line.stock = stockOnSupplyShelf(line, shelfId || null)
    line.available = Math.min(Number(line.available ?? 0), line.stock)
    if (Number(line.supplied ?? 0) > line.available) line.supplied = line.available
  }
}

function openSupply(indent) {
  err.value = ''
  editing.value = indent
  supplyDefaultShelfId.value = indent.default_source_shelf_id || ''
  supplySourceDepartmentId.value = supplyDefaultShelfId.value
  const shelfId = supplySourceDepartmentId.value || supplyDefaultShelfId.value
  supplyLines.value = (indent.items || []).map((l) => {
    const line = {
      indent_item_id: l.indent_item_id,
      item_name: l.item_name,
      requested: l.quantity,
      shelf_quantities: l.shelf_quantities || {},
      global_stock: Number(l.quantity_in_stock ?? 0),
      stock: 0,
      available: 0,
      supplied: Number(l.quantity_supplied ?? 0),
    }
    line.stock = stockOnSupplyShelf(line, shelfId || null)
    line.available = Math.min(
      Number(l.quantity_available > 0 ? l.quantity_available : (l.quantity || 0)),
      line.stock,
    )
    line.supplied = Math.min(line.supplied, line.available)
    return line
  })
  modal.value = 'supply'
}

watch(supplySourceDepartmentId, () => {
  if (modal.value === 'supply') refreshSupplyStocks()
})

async function submitSupply() {
  err.value = ''
  for (const line of supplyLines.value) {
    if (line.supplied < 0 || line.available < 0) {
      err.value = t('requisitionPanel.failed')
      return
    }
    if (line.supplied > line.available) {
      err.value = t('requisitionPanel.suppliedExceeds')
      return
    }
    if (line.available > line.stock) {
      err.value = t('requisitionPanel.availableExceeds')
      return
    }
  }
  saving.value = true
  try {
    await inventoryOpsApi.supplyIndent(editing.value.indent_id, {
      source_department_id: supplySourceDepartmentId.value || null,
      lines: supplyLines.value.map((l) => ({
        indent_item_id: l.indent_item_id,
        quantity_available: l.available,
        quantity_supplied: l.supplied,
      })),
    })
    notice.value = t('requisitionPanel.suppliedMsg')
    modal.value = null
    await load()
  } catch (e) { err.value = loadMessage(e) } finally { saving.value = false }
}

function accept(indent) {
  editing.value = indent
  err.value = ''
  modal.value = 'acceptConfirm'
}

async function confirmAccept() {
  saving.value = true
  err.value = ''
  try {
    await inventoryOpsApi.acceptIndent(editing.value.indent_id)
    const ref = editing.value.indent_number
    modal.value = null
    resultModal.value = {
      kind: 'accept',
      title: t('requisitionPanel.acceptedTitle'),
      message: t('requisitionPanel.acceptedMsg'),
      ref,
    }
    await load()
    await loadItems()
  } catch (e) { err.value = loadMessage(e) } finally { saving.value = false }
}

function askReason(action, indent) {
  editing.value = indent
  editingAction.value = action
  reasonText.value = ''
  err.value = ''
  modal.value = 'reason'
}

async function confirmReason() {
  if (!reasonText.value.trim()) {
    err.value = t('requisitionPanel.reasonRequired')
    return
  }
  saving.value = true
  err.value = ''
  try {
    await editingAction.value(editing.value, reasonText.value.trim())
    modal.value = null
  } catch (e) { err.value = loadMessage(e) } finally { saving.value = false }
}

async function reject(indent, reason) {
  await inventoryOpsApi.rejectIndent(indent.indent_id, reason)
  resultModal.value = {
    kind: 'reject',
    title: t('requisitionPanel.rejectedTitle'),
    message: t('requisitionPanel.rejectedMsg'),
    ref: indent.indent_number,
  }
  await load()
}

async function voidRequisition(indent, reason) {
  await inventoryOpsApi.voidIndent(indent.indent_id, reason)
  notice.value = t('requisitionPanel.voidedMsg')
  await load()
}

// The requester CANCEL of their own draft/pending requisition rides the same
// void endpoint: the backend now permits the requester to void while the request
// is still draft or pending (before the store answers it).
async function cancelRequisition(indent, reason) {
  await inventoryOpsApi.voidIndent(indent.indent_id, reason)
  notice.value = t('requisitionPanel.cancelledMsg')
  await load()
}

function openDetail(indent) {
  editing.value = indent
  modal.value = 'detail'
  getOfficialHeader().then((header) => { hotelHeader.value = header })
}

function printDetail() {
  // Print the requisition silently through QZ Tray when a till printer is set
  // up (no Windows dialog); otherwise fall back to the browser print setup page
  // on the ready print layout.
  printElementSilently('#rq-print', {
    printer: printStore.resolveTillPrinter(),
    landscape: false,
    title: editing.value?.indent_id,
  }).then((ok) => {
    if (!ok) window.print()
  })
}

// Show the out-of-stock warning after the requisition has already been
// submitted. The optional indent continues to the notify dialog on dismiss.
function showOutOfStock(items, indent = null) {
  outOfStockNotice.value = { items }
  notifyAfterWarning.value = indent
}

function dismissOutOfStock() {
  const next = notifyAfterWarning.value
  outOfStockNotice.value = null
  notifyAfterWarning.value = null
  if (next) openNotify(next)
}

// Open the notify dialog for a requisition, defaulting to e-mail with no
// explicit recipient: leaving it blank lets the backend use the hotel's
// registered e-mail/phone, which is what most operators want.
function openNotify(indent) {
  notifyIndent.value = indent
  notifyChannel.value = 'email'
  notifyTo.value = ''
  notifyErr.value = ''
  showNotify.value = true
}

// Kept for the detail footer button; routes through the channel-aware dialog.
function emailDetail() {
  openNotify(editing.value)
}

async function submitNotify() {
  const indent = notifyIndent.value
  if (!indent) return
  const to = notifyTo.value.trim()
  notifySending.value = true
  notifyErr.value = ''
  try {
    // "both" has no single recipient field; the backend sends to the hotel's
    // e-mail and phone. For a single channel an optional address/number wins.
    const res = await inventoryOpsApi.emailIndent(
      indent.indent_id,
      notifyChannel.value === 'both' ? null : (to || null),
      notifyChannel.value,
    )
    showNotify.value = false
    notice.value = res.data?.message || t('requisitionPanel.notifySent')
  } catch (e) {
    notifyErr.value = e.response?.data?.message || loadMessage(e)
  } finally {
    notifySending.value = false
  }
}

onMounted(async () => {
  await Promise.all([workingDateStore.ensureLoaded(), loadOutlets()])
  getOfficialHeader().then((header) => { hotelHeader.value = header })
  form.source_department_id = selectedStore.value?.stock_department?.department_id
    || mainStore.value?.stock_department?.department_id
    || ''
  businessDate.value = workingDateStore.workingDate
  // Guard against the auth user hydrating after setup: snap onto a real tab.
  if (!tabs.value.some((tb) => tb.key === tab.value)) {
    tab.value = tabs.value[0]?.key || 'mine'
  }
  load()
  loadItems()
  loadDepartments()
})

watch(() => form.source_department_id, loadItems)
watch(() => selectedStore.value?.stock_department?.department_id, (shelfId) => {
  if (shelfId && !form.source_department_id) form.source_department_id = shelfId
})
</script>

<style scoped>
.rq-page { padding: 24px; max-width: 1200px; margin: 0 auto; position: relative; }
.rq-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; }
.rq-head h1 { margin: 0 0 4px; font-size: 26px; font-weight: 800; }
.rq-sub { margin: 0; color: #64748b; font-size: 13px; }
.rq-head-actions { display: flex; gap: 10px; }
.rq-tabs { display: flex; gap: 6px; margin-bottom: 14px; border-bottom: 1px solid #e2e8f0; }
.rq-tab {
  border: none; background: none; padding: 10px 16px; font-size: 14px; font-weight: 600;
  color: #64748b; cursor: pointer; border-bottom: 2px solid transparent; font-family: inherit;
}
.rq-tab.on { color: #005eb8; border-bottom-color: #005eb8; }
.rq-toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 10px; }
.rq-count { margin: 0 0 14px; color: #64748b; font-size: 12px; font-weight: 600; }
.rq-count i { color: #005eb8; margin-right: 4px; }
.rq-select, .rq-input {
  border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 12px; font-size: 13px;
  background: #fff; color: #1f2937; font-family: inherit;
}
.rq-select:focus, .rq-input:focus { outline: none; border-color: #005eb8; box-shadow: 0 0 0 3px rgba(0, 94, 184, 0.12); }
.rq-select.grow { flex: 1; }
.rq-input.slim { width: 90px; }
.rq-input.area { width: 100%; resize: vertical; }
.rq-dept-badge { display: inline-flex; align-items: center; gap: 6px; background: #e8f1fa; color: #005eb8; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; }
.rq-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04); }
.rq-table-scroll { overflow-x: auto; }
.rq-pagination {
  display: flex; align-items: center; justify-content: center; gap: 10px;
  padding: 12px; border-top: 1px solid #e2e8f0; font-size: 13px; color: #475569;
}
.rq-table { width: 100%; border-collapse: collapse; font-size: 13px; min-width: 640px; }
.rq-table th { text-align: left; padding: 12px 16px; background: #f8fafc; color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid #e2e8f0; }
.rq-table td { padding: 12px 16px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
.rq-table tr:last-child td { border-bottom: none; }
.rq-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.rq-btn {
  display: inline-flex; align-items: center; gap: 6px; border: none; cursor: pointer;
  padding: 9px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; font-family: inherit;
  background: #005eb8; color: #fff; transition: background 0.15s;
}
.rq-btn:hover { background: #00468c; }
.rq-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.rq-btn.primary { background: #005eb8; color: #fff; }
.rq-btn.ghost { background: #fff; color: #005eb8; border: 1px solid #dbe3ec; }
.rq-btn.ghost:hover { background: #f1f6fb; }
.rq-btn.ok { background: #e7f6ec; color: #15803d; }
.rq-btn.ok:hover { background: #d4efe0; }
.rq-btn.warning { background: #fff7ed; color: #b45309; }
.rq-btn.danger { background: #dc2626; color: #fff; }
.rq-btn.danger:hover { background: #b91c1c; }
.rq-btn.sm { padding: 5px 9px; font-size: 12px; }
.rq-btn.warn-fill { background: #b45309; }
.rq-btn.warn-fill:hover { background: #92400e; }
.danger-text { color: #b91c1c; }
.rq-chip { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; text-transform: capitalize; }
.rq-chip.ok { background: #e7f6ec; color: #15803d; }
.rq-chip.warn { background: #fff7ed; color: #b45309; }
.rq-chip.info { background: #e0f2fe; color: #0369a1; }
.rq-chip.bad { background: #fde8e8; color: #b91c1c; }
.rq-chip.muted { background: #f1f5f9; color: #64748b; }
.rq-banner { padding: 10px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 14px; }
.rq-banner.ok { background: #e7f6ec; color: #15803d; }
.rq-banner.bad { background: #fde8e8; color: #b91c1c; }
.rq-loading, .rq-empty { padding: 40px; text-align: center; color: #64748b; font-size: 14px; }
.rq-empty-inline { text-align: center; color: #94a3b8; padding: 20px; }
.rq-hint { color: #64748b; font-size: 12px; margin: 4px 0 10px; }
.rq-warning-list {
  list-style: none; margin: 0; padding: 12px 14px; border-radius: 10px;
  background: #fff7ed; border: 1px solid #fed7aa; display: flex;
  flex-direction: column; gap: 8px;
}
.rq-warning-list li { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; color: #9a3412; }
.rq-warning-list li span { color: #b45309; white-space: nowrap; }
.rq-channels { display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
.rq-channel {
  display: flex; align-items: center; gap: 8px; padding: 9px 14px; border: 1px solid #e2e8f0;
  border-radius: 8px; font-size: 13px; font-weight: 600; color: #334155; cursor: pointer;
}
.rq-channel.on { border-color: #005eb8; background: #eff6ff; color: #005eb8; }
.rq-channel input { margin: 0; }
.rq-overlay {
  position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); display: flex;
  align-items: center; justify-content: center; z-index: 1000; padding: 20px; overflow-y: auto;
}
.rq-overlay.top { z-index: 1100; }
.rq-modal {
  background: #fff; border-radius: 14px; width: 100%; max-width: 560px;
  max-height: 90vh; overflow-y: auto;
  padding: 22px; box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
}
.rq-modal.wide { max-width: 1120px; }
.rq-modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.rq-modal-head h3 { margin: 0; font-size: 17px; font-weight: 800; display: flex; align-items: center; gap: 8px; color: #1f2937; }
.rq-modal-head h3 i { color: #005eb8; }
.rq-x { border: none; background: none; font-size: 20px; color: #64748b; cursor: pointer; padding: 4px; line-height: 1; }
.rq-modal-body { display: flex; flex-direction: column; gap: 14px; padding-top: 14px; }
.rq-fld { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; color: #334155; }
.rq-line { display: flex; gap: 8px; align-items: center; }
.rq-line .ss { flex: 1; min-width: 0; }
.rq-line-head { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; }
.rq-line-head span:first-child { flex: 1; }
.rq-line-head span:nth-child(2) { width: 90px; }
.rq-line-head span:nth-child(3) { width: 90px; }
.rq-line-head span:nth-child(4) { width: 28px; }
.rq-si-unit { width: 90px; font-size: 12px; color: #334155; font-weight: 600; }
.rq-modal-foot { display: flex; justify-content: flex-end; gap: 10px; padding-top: 18px; }
.rq-modal-foot.center { justify-content: center; }
.rq-result { max-width: 400px; text-align: center; }
.rq-result-icon { font-size: 42px; line-height: 1; margin-bottom: 12px; }
.rq-result-icon.accept { color: #15803d; }
.rq-result-icon.reject { color: #b91c1c; }
.rq-result h3 { margin: 0 0 8px; font-size: 18px; font-weight: 800; color: #1f2937; }
.rq-result-text { margin: 0; font-size: 14px; color: #475569; }
.rq-result-ref { margin: 6px 0 0; font-size: 12px; font-weight: 700; color: #005eb8; }
.rq-letterhead {
  display: flex; justify-content: space-between; align-items: flex-start; gap: 24px;
  padding-bottom: 14px; margin-bottom: 14px; border-bottom: 2px solid #0f172a;
}
.rq-letterhead-main { display: flex; flex-direction: column; gap: 2px; }
.rq-letterhead-main h2 { margin: 0; color: #0f172a; font-size: 20px; font-weight: 800; letter-spacing: 0.01em; }
.rq-letterhead-main p { margin: 0; color: #475569; font-size: 12px; line-height: 1.45; }
.rq-letterhead-main .rq-letterhead-tax { color: #0f172a; font-weight: 600; }
.rq-letterhead-doc { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; text-align: right; }
.rq-letterhead-doc strong { color: #0f172a; font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; }
.rq-letterhead-doc span { color: #005eb8; font-size: 15px; font-weight: 800; }
.rq-meta { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; color: #334155; margin-bottom: 12px; }
.rq-meta strong { color: #0f172a; }
.rq-row { cursor: pointer; }
.rq-row:hover td { background: #f8fafc; }
.rq-ref { border: 0; background: none; padding: 0; color: #005eb8; font-weight: 700; font-family: inherit; font-size: 13px; cursor: pointer; }
.rq-ref:hover { text-decoration: underline; }
.rq-detail-actions { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 12px; }
.rq-low { color: #b91c1c; }
.rq-item-option { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
@media print {
  @page { size: A4 portrait; margin: 12mm; }
  body * { visibility: hidden; }
  #rq-print, #rq-print * { visibility: visible; }
  #rq-print { position: absolute; inset: 0; border: 1px solid #cbd5e1; }
  #rq-print .rq-modal-foot, #rq-print .rq-x, #rq-print .rq-detail-actions, #rq-print .no-print { display: none !important; }
  #rq-print .rq-table th, #rq-print .rq-table td { border: 1px solid #94a3b8 !important; }
  #rq-print .rq-letterhead { border-bottom-color: #0f172a; }
  #rq-print .rq-modal-body { padding-top: 0; }
}
</style>