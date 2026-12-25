<!--
  RequisitionListPage.vue
  Purchase requisition register: departments request goods, managers approve
  or reject them here. Features: status/priority/department filters, create
  modal with dynamic line items and justification, reject-with-comments modal,
  read-only detail modal, and cancel for pending records. Approval is gated by
  permission 80; create/cancel by canOperate. Authenticated back-office route.
-->

<template>
  <div class="dashboard-page container">
    <!-- Page header: refresh plus permission-gated "new requisition" button -->
    <div class="page-head">
      <div>
        <h1>{{ $t('requisitions.title') }}</h1>
        <p class="muted">{{ $t('requisitions.subtitle') }}</p>
      </div>
      <div class="head-actions">
        <button class="btn btn-secondary" @click="load">
          <i class="fas fa-rotate"></i> {{ $t('requisitions.refresh') }}
        </button>
        <button v-if="canOperate" class="btn btn-primary" @click="openCreate">
          <i class="fas fa-plus"></i> {{ $t('requisitions.newRequisition') }}
        </button>
        <TableExportButton
          filename="purchase-requisitions"
          :load-all="loadAllRequisitions"
          :title="$t('requisitions.title')"
        />
      </div>
    </div>

    <!-- Global success / error feedback banners -->
    <div v-if="success" class="alert alert-success">{{ success }}</div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <!-- Filter bar: status, priority and department (department searches as you type) -->
    <div class="card filter-bar">
      <div class="filter-grid">
        <div class="form-group">
          <label>{{ $t('requisitions.status') }}</label>
          <SearchableSelect
            v-model="filters.status"
            :options="statusOptions"
            :empty-label="$t('common.all')"
            @change="load"
          />
        </div>
        <div class="form-group">
          <label>{{ $t('requisitions.priority') }}</label>
          <SearchableSelect
            v-model="filters.priority"
            :options="priorityOptions"
            :empty-label="$t('common.all')"
            @change="load"
          />
        </div>
        <div class="form-group">
          <label>{{ $t('common.department') }}</label>
          <SearchableSelect
            v-model="filters.department"
            :options="departmentOptions"
            :empty-label="$t('common.all')"
            :force-search="true"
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
    <div v-if="loading" class="alert alert-info">{{ $t('requisitions.loading') }}</div>

    <!-- Requisitions table: reference, department, requester, item count, total, priority and status badges -->
    <div v-else class="table-scroll">
      <table class="table">
        <thead>
          <tr>
            <th scope="col">{{ $t('requisitions.reference') }}</th>
            <th scope="col">{{ $t('common.department') }}</th>
            <th scope="col">{{ $t('requisitions.requestedBy') }}</th>
            <th scope="col">{{ $t('requisitions.items') }}</th>
            <th scope="col">{{ $t('requisitions.total') }}</th>
            <th scope="col">{{ $t('requisitions.priority') }}</th>
            <th scope="col">{{ $t('requisitions.status') }}</th>
            <th scope="col">{{ $t('common.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="pr in requisitions" :key="pr.pr_id">
            <td>
              <strong>{{ pr.pr_number }}</strong>
            </td>
            <td class="capitalize">{{ humanizeValue(pr.department) }}</td>
            <td>{{ pr.requester?.full_name || '-' }}</td>
            <td>
              <button class="link-btn" @click="openDetail(pr)">
                {{
                  $t('requisitions.viewItems', {
                    count: (pr.items || []).length,
                  })
                }}
              </button>
            </td>
            <td>
              <span class="price">{{ curCode() }} {{ Number(pr.total_amount).toLocaleString() }}</span>
            </td>
            <td>
              <span class="badge" :class="priorityBadge(pr.priority)">{{ humanizeValue(pr.priority) }}</span>
            </td>
            <td>
              <span class="badge" :class="statusBadge(pr.status)">{{ humanizeValue(pr.status) }}</span>
            </td>
            <td>
              <!-- Approve/reject/cancel actions, visible only for pending records with the right permission -->
              <div class="actions">
                <button
                  v-if="pr.status === 'pending' && canApprove"
                  class="btn btn-sm btn-success"
                  @click="approve(pr)"
                >
                  <i class="fas fa-check"></i> {{ $t('requisitions.approve') }}
                </button>
                <button
                  v-if="pr.status === 'pending' && canApprove"
                  class="btn btn-sm btn-danger"
                  @click="openReject(pr)"
                >
                  <i class="fas fa-xmark"></i> {{ $t('requisitions.reject') }}
                </button>
                <button
                  v-if="pr.status === 'pending' && canOperate"
                  class="btn btn-sm btn-secondary"
                  @click="cancel(pr)"
                >
                  {{ $t('common.cancel') }}
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="!requisitions.length && !loading">
            <td colspan="8" class="muted">{{ $t('requisitions.empty') }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Server-side pagination controls -->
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

    <!-- Create purchase-requisition modal with line items -->
    <div v-if="showModal" class="modal-overlay" @click.self="closeModal">
      <div class="modal modal-lg">
        <div class="modal-head">
          <h2><i class="fas fa-file-signature"></i> {{ $t('requisitions.newRequisition') }}</h2>
          <button class="modal-close" @click="closeModal"><i class="fas fa-xmark"></i></button>
        </div>

        <div v-if="modalError" class="alert alert-error">{{ modalError }}</div>

        <form @submit.prevent="save">
          <div class="form-grid">
            <div class="form-group">
              <label>{{ $t('common.department') }} *</label>
              <SearchableSelect
                v-model="form.department"
                :options="departmentOptions"
                :placeholder="$t('requisitions.departmentPlaceholder')"
                :force-search="true"
                :required="true"
              />
            </div>
            <div class="form-group">
              <label>{{ $t('requisitions.priority') }}</label>
              <SearchableSelect v-model="form.priority" :options="priorityOptions" />
            </div>
          </div>
          <div class="form-group">
            <label>{{ $t('requisitions.justification') }}</label>
            <textarea v-model="form.justification" rows="2" class="textarea"></textarea>
          </div>

          <div class="items-head">
            <h3>{{ $t('requisitions.items') }}</h3>
            <button type="button" class="btn btn-sm btn-secondary" @click="addItem">
              <i class="fas fa-plus"></i> {{ $t('requisitions.addItem') }}
            </button>
          </div>

          <div v-for="(item, idx) in form.items" :key="idx" class="item-row">
            <div class="item-grid">
              <div class="form-group">
                <label>{{ $t('requisitions.itemName') }}</label>
                <SearchableSelect
                  v-model="item.item_id"
                  :options="itemOptions"
                  :placeholder="$t('inventory.searchItems')"
                  :search-placeholder="$t('inventory.searchItems')"
                  :empty-label="$t('inventory.selectItem')"
                  required
                  @change="onPickItem(idx, $event)"
                >
                  <template #option="{ option }">
                    <span>{{ option.label }} <small class="muted">{{ humanizeValue(option.category) }}</small></span>
                  </template>
                </SearchableSelect>
              </div>
              <div class="form-group">
                <label>{{ $t('common.description') }}</label>
                <input v-model="item.description" type="text" class="input" />
              </div>
              <div class="form-group">
                <label>{{ $t('requisitions.quantity') }}</label>
                <input
                  v-model.number="item.quantity"
                  type="number"
                  min="0.01"
                  step="0.01"
                  class="input"
                  required
                />
              </div>
              <div class="form-group">
                <label>{{ $t('common.unit') }}</label>
                <SearchableSelect
                  v-model="item.unit"
                  :options="unitOptionsFor(item)"
                  :searchable="false"
                  :placeholder="$t('requisitions.unitPlaceholder')"
                />
              </div>
              <div class="form-group">
                <label>{{ $t('requisitions.estPrice', { currency: curCode() }) }}</label>
                <input
                  v-model.number="item.estimated_price"
                  type="number"
                  min="0"
                  step="0.01"
                  class="input"
                  required
                />
              </div>
              <div class="form-group item-remove">
                <button type="button" class="btn btn-sm btn-danger" @click="removeItem(idx)">
                  <i class="fas fa-trash"></i>
                </button>
              </div>
            </div>
            <div class="item-total">
              <span class="muted">{{ $t('requisitions.tableSubtotal') }}</span>
              <span class="price">{{ curCode() }} {{ lineSubtotal(item).toLocaleString() }}</span>
            </div>
          </div>

          <div class="requisition-total">
            <span>{{ $t('requisitions.total') }}</span>
            <strong>{{ curCode() }} {{ prTotal.toLocaleString() }}</strong>
          </div>

          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" @click="closeModal">
              {{ $t('common.cancel') }}
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              <i class="fas fa-check"></i>
              {{ saving ? $t('common.saving') : $t('requisitions.saveRequisition') }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Reject-with-comments modal -->
    <div v-if="showReject" class="modal-overlay" @click.self="showReject = false">
      <div class="modal modal-sm">
        <div class="modal-head">
          <h2>
            <i class="fas fa-xmark"></i>
            {{ $t('requisitions.rejectHeading', { reference: rejectPr?.pr_number }) }}
          </h2>
          <button class="modal-close" @click="showReject = false">
            <i class="fas fa-xmark"></i>
          </button>
        </div>
        <form @submit.prevent="reject">
          <div class="form-group">
            <label>{{ $t('requisitions.comments') }}</label>
            <textarea v-model="rejectComments" rows="3" class="textarea"></textarea>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" @click="showReject = false">
              {{ $t('common.cancel') }}
            </button>
            <button type="submit" class="btn btn-danger" :disabled="saving">
              <i class="fas fa-xmark"></i> {{ $t('requisitions.reject') }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Requisition detail modal with item estimates and subtotals -->
    <div v-if="showDetail" class="modal-overlay" @click.self="showDetail = false">
      <div class="modal modal-lg">
        <div class="modal-head">
          <h2><i class="fas fa-file-signature"></i> {{ detail?.pr_number }}</h2>
          <button class="modal-close" @click="showDetail = false">
            <i class="fas fa-xmark"></i>
          </button>
        </div>
        <p class="muted">
          {{ humanizeValue(detail?.department) }} · {{ humanizeValue(detail?.priority) }} ·
          {{ $t('requisitions.requestedByLabel') }} {{ detail?.requester?.full_name || '-' }}
          <span v-if="detail?.justification"> · {{ detail.justification }}</span>
        </p>
        <div class="table-scroll">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">{{ $t('requisitions.tableItem') }}</th>
                <th scope="col">{{ $t('requisitions.tableQty') }}</th>
                <th scope="col">{{ $t('requisitions.tableUnit') }}</th>
                <th scope="col">{{ $t('requisitions.tableEstPrice') }}</th>
                <th scope="col">{{ $t('requisitions.tableSubtotal') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in detail?.items || []" :key="item.pr_item_id">
                <td>
                  <strong>{{ item.item_name }}</strong>
                  <div v-if="item.description" class="muted">{{ item.description }}</div>
                </td>
                <td>{{ item.quantity }}</td>
                <td>{{ item.unit || '-' }}</td>
                <td>{{ curCode() }} {{ Number(item.estimated_price).toLocaleString() }}</td>
                <td>
                  <span class="price">{{ curCode() }} {{ Number(item.subtotal).toLocaleString() }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useAuthStore } from '@/stores/auth'
import { inventoryOpsApi, purchaseRequisitionApi } from '@/api'
import { useI18n } from 'vue-i18n'
import SearchableSelect from '@/components/SearchableSelect.vue'
import TableExportButton from '@/components/TableExportButton.vue'
import { collectAllRows } from '@/utils/export'
import { fetchAllInventoryItems } from '@/utils/inventoryItems'

import { useTenantCurrency } from '@/utils/currency'

const { curCode } = useTenantCurrency()

const { t } = useI18n()

const authStore = useAuthStore()

// Permission gates: approval requires the manager permission; operating is general.
const canApprove = computed(() => authStore.can(80))
const canOperate = computed(() => authStore.canOperate)

// List state: requisitions, pagination, filters, and load flags/messages.
const requisitions = ref([])
const page = ref(1)
const meta = ref({
  total: 0,
  per_page: 15,
  current_page: 1,
  last_page: 1,
  prev_page_url: null,
  next_page_url: null,
})
const filters = reactive({ status: '', priority: '', department: '' })
const loading = ref(false)
const error = ref('')
const success = ref('')

// Modal state: create form, reject modal, and detail view.
const showModal = ref(false)
const saving = ref(false)
const modalError = ref('')
const showReject = ref(false)
const rejectPr = ref(null)
const rejectComments = ref('')
const showDetail = ref(false)
const detail = ref(null)
const form = reactive({ department: '', priority: 'normal', justification: '', items: [] })

// Dropdown option lists for filters and the create form.
const statusOptions = computed(() => [
  { value: 'pending', label: t('requisitions.statusPending') },
  { value: 'approved', label: t('requisitions.statusApproved') },
  { value: 'rejected', label: t('requisitions.statusRejected') },
  { value: 'cancelled', label: t('requisitions.statusCancelled') },
])

const priorityOptions = computed(() => [
  { value: 'low', label: t('requisitions.priorityLow') },
  { value: 'normal', label: t('requisitions.priorityNormal') },
  { value: 'high', label: t('requisitions.priorityHigh') },
  { value: 'urgent', label: t('requisitions.priorityUrgent') },
])

// Department options sourced from the live departments registry so the
// field is a searchable dropdown rather than free text (department name
// is still what gets stored on the requisition).
const departmentOptions = ref([])
async function loadDepartments() {
  try {
    const res = await inventoryOpsApi.departments()
    departmentOptions.value = (res.data.departments || [])
      .map((d) => ({ value: d.name, label: d.name }))
      .sort((a, b) => a.label.localeCompare(b.label))
  } catch {
    departmentOptions.value = []
  }
}

// Registered inventory items become the only selectable line items, so a
// requisition always maps to real stock (and can feed a purchase order).
const inventoryItems = ref([])

const itemOptions = computed(() =>
  inventoryItems.value.map((item) => ({
    value: item.item_id,
    label: `${item.item_name}${item.unit ? ` (${item.unit})` : ''}`,
    category: item.category,
    unit_cost: item.unit_cost,
  })),
)

// Common SI units offered when the picked item registers no units.
const STANDARD_UNITS = [
  'BTL', 'PCS', 'KG', 'L', 'GLN', 'BOX', 'CARTON', 'PKT', 'ROLL', 'DOZ', 'PAIR', 'SET', 'M', 'GM', 'ML', 'TIN', 'SACHET',
]

/**
 * Units shown for a line: the selected item's registered SI units (or its
 * primary unit when it has none), else the common SI-unit list.
 *
 * @param {object} item - The requisition line item.
 * @returns {Array<{value: string, label: string}>} Unit dropdown options.
 */
function unitOptionsFor(item) {
  const units = new Set()
  const registered = (item.si_units || []).filter(Boolean)
  if (registered.length) {
    registered.forEach((u) => units.add(u))
  } else if (item.unit) {
    units.add(item.unit)
  } else {
    STANDARD_UNITS.forEach((u) => units.add(u))
  }
  return Array.from(units).map((u) => ({ value: u, label: u }))
}

/**
 * Applies a picked registered inventory item to a requisition line: captures
 * its id, name, registered SI units, default unit and unit cost so the line
 * mirrors the purchase-order form.
 *
 * @param {number} idx - Index of the line item in the form.
 * @param {object|string} hit - The chosen inventory option object (or id).
 */
function onPickItem(idx, hit) {
  const line = form.items[idx]
  const id = hit?.value ?? hit
  const found = inventoryItems.value.find((i) => String(i.item_id) === String(id))

  modalError.value = ''

  if (id && form.items.some((l, i) => i !== idx && String(l.item_id) === String(id))) {
    modalError.value = t('requisitions.duplicateItem')
    line.item_id = ''
    line.item_name = ''
    return
  }

  line.item_id = id ?? ''
  line.item_name = found?.item_name || ''
  line.si_units = (found?.si_units || [])
    .map((u) => (typeof u === 'string' ? u : u?.unit))
    .filter(Boolean)
  if (found?.unit) line.unit = found.unit
  if (found?.unit_cost) line.estimated_price = Number(found.unit_cost)
}

/** Loads the registered inventory catalogue for the item picker. */
async function loadInventory() {
  try {
    inventoryItems.value = await fetchAllInventoryItems()
  } catch {
    inventoryItems.value = []
  }
}

/** Returns a fresh blank requisition line item. */
function emptyItem() {
  return {
    item_id: '',
    item_name: '',
    description: '',
    quantity: null,
    unit: '',
    si_units: [],
    estimated_price: null,
  }
}

/** Computes one line's estimated subtotal. */
function lineSubtotal(item) {
  return Number(item.quantity || 0) * Number(item.estimated_price || 0)
}

/** Computes the whole requisition's estimated total. */
const prTotal = computed(() =>
  form.items.reduce((sum, item) => sum + lineSubtotal(item), 0),
)

/** Maps a requisition status to its badge CSS class for the table. */
function statusBadge(status) {
  const map = {
    pending: 'badge-yellow',
    approved: 'badge-green',
    rejected: 'badge-red',
    cancelled: 'badge-gray',
  }
  return map[status] || 'badge-gray'
}

/** Maps a priority level to its badge CSS class for the table. */
function priorityBadge(priority) {
  const map = { urgent: 'badge-red', high: 'badge-yellow', normal: 'badge-blue', low: 'badge-gray' }
  return map[priority] || 'badge-gray'
}

/** Fetches the paged requisition list using the current filters. */
async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await purchaseRequisitionApi.index({
      status: filters.status,
      priority: filters.priority,
      department: filters.department,
      page: page.value,
      per_page: 15,
    })
    requisitions.value = res.data.data || []
    meta.value = res.data
  } catch (err) {
    error.value = err.response?.data?.message || t('requisitions.loadError')
  } finally {
    loading.value = false
  }
}

const loadAllRequisitions = () =>
  collectAllRows((page, perPage) =>
    purchaseRequisitionApi.index({
      status: filters.status,
      priority: filters.priority,
      department: filters.department,
      page,
      per_page: perPage,
    }),
  )

/** Moves to the given page and reloads. */
function goPage(p) {
  page.value = p
  load()
}

/** Resets all filters and reloads from the first page. */
function clearFilters() {
  page.value = 1
  filters.status = ''
  filters.priority = ''
  filters.department = ''
  load()
}

/** Opens the create-requisition modal with a fresh form and one blank line item. */
function openCreate() {
  modalError.value = ''
  form.department = ''
  form.priority = 'normal'
  form.justification = ''
  form.items = [emptyItem()]
  showModal.value = true
}

/** Adds an empty line item row to the requisition form. */
function addItem() {
  form.items.push(emptyItem())
}

/** Removes the line item at the given index. */
function removeItem(idx) {
  form.items.splice(idx, 1)
}

/** Closes the create-requisition modal. */
function closeModal() {
  showModal.value = false
}

/** Creates the requisition, sending only the filled-in line items. */
async function save() {
  modalError.value = ''
  saving.value = true
  try {
    const items = form.items
      .filter((item) => item.item_id || item.item_name)
      .map((item) => ({
        item_id: item.item_id || null,
        item_name: item.item_name,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        estimated_price: item.estimated_price,
      }))

    if (!items.length) {
      modalError.value = t('requisitions.addItemError')
      return
    }

    const res = await purchaseRequisitionApi.store({
      department: form.department,
      priority: form.priority,
      justification: form.justification,
      items,
    })
    success.value = res.data.message || t('requisitions.createSuccess')
    showModal.value = false
    await load()
  } catch (err) {
    modalError.value = flattenError(err)
  } finally {
    saving.value = false
  }
}

/** Shows the requisition detail modal for the selected record. */
function openDetail(pr) {
  detail.value = pr
  showDetail.value = true
}

/** Approves a pending requisition after confirmation. */
async function approve(pr) {
  if (!window.confirm(t('requisitions.approveConfirm', { reference: pr.pr_number }))) return
  error.value = ''
  try {
    const res = await purchaseRequisitionApi.approve(pr.pr_id)
    success.value = res.data.message || t('requisitions.approved')
    await load()
  } catch (err) {
    error.value = flattenError(err)
  }
}

/** Opens the reject modal pre-loaded for the given requisition. */
function openReject(pr) {
  rejectPr.value = pr
  rejectComments.value = ''
  showReject.value = true
}

/** Rejects the requisition with the supplied comments. */
async function reject() {
  error.value = ''
  saving.value = true
  try {
    const res = await purchaseRequisitionApi.reject(rejectPr.value.pr_id, {
      comments: rejectComments.value,
    })
    success.value = res.data.message || t('requisitions.rejected')
    showReject.value = false
    await load()
  } catch (err) {
    error.value = flattenError(err)
  } finally {
    saving.value = false
  }
}

/** Cancels a pending requisition after confirmation. */
async function cancel(pr) {
  if (!window.confirm(t('requisitions.cancelConfirm', { reference: pr.pr_number }))) return
  error.value = ''
  try {
    const res = await purchaseRequisitionApi.cancel(pr.pr_id)
    success.value = res.data.message || t('requisitions.cancelled')
    await load()
  } catch (err) {
    error.value = flattenError(err)
  }
}

/** Flattens Laravel-style validation errors into a single readable message. */
function flattenError(err) {
  const messages = err.response?.data?.errors
  return messages
    ? Object.values(messages).flat().join(' ')
    : err.response?.data?.message || t('common.actionFailed')
}

onMounted(() => {
  loadDepartments()
  loadInventory()
  load()
})
</script>

<style scoped>
.dashboard-page {
  padding: 32px 20px;
}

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

.head-actions {
  display: flex;
  gap: 10px;
}

.filter-bar {
  margin-bottom: 16px;
  padding: 16px 20px;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr) auto;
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

.price {
  font-weight: 700;
  color: #005eb8;
}

.actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.link-btn {
  color: #005eb8;
  font-weight: 600;
  background: none;
  border: none;
  padding: 0;
  font-size: 13px;
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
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
  grid-template-columns: 2fr 2fr 1fr 1fr 1fr auto;
  gap: 10px;
  align-items: end;
}

.item-remove {
  padding-bottom: 1px;
}

.item-total {
  display: flex;
  justify-content: flex-end;
  align-items: baseline;
  gap: 8px;
  margin-top: 6px;
  font-size: 12px;
}

.requisition-total {
  display: flex;
  justify-content: flex-end;
  align-items: baseline;
  gap: 12px;
  margin: 16px 0 8px;
  font-size: 15px;
  font-weight: 600;
}

.requisition-total strong {
  font-size: 20px;
  color: #005eb8;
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

.modal-lg {
  max-width: 820px;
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
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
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

  .item-grid {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
