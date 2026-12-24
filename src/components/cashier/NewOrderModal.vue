<!--
  NewOrderModal — shared order builder for every POS ordering mode.

  Props select the mode and prefill the header (table, room, guest...);
  the cashier searches the menu, adds line items with quantities, then
  posts the order stamped with the currently selected outlet.
-->

<template>
  <!-- Teleported so the backdrop is never trapped under the layout's stacking
       contexts; the served-with popup layers above it via z-index. -->
  <Teleport to="body">
  <div class="sm-modal-backdrop order-modal-backdrop" @click.self="$emit('close')">
    <div class="sm-modal wide order-modal" role="dialog" aria-modal="true">
      <div class="sm-modal-head">
        <h3><i class="fas fa-cart-plus" aria-hidden="true"></i> {{ title }}</h3>
        <button class="sm-btn ghost sm" @click="$emit('close')">{{ $t('common.cancel') }}</button>
      </div>

      <div class="order-grid">
        <section class="order-items">
          <div class="sm-search">
            <i class="fas fa-search" aria-hidden="true"></i>
            <input v-model="search" type="search" :placeholder="$t('cashier.order.searchItems')" />
          </div>

          <div class="menu-bar">
            <div class="dept-toggle" role="group" :aria-label="$t('cashier.order.department')">
              <button type="button" class="dept-btn" :class="{ active: dept === 'restaurant' }" @click="dept = 'restaurant'">
                <i class="fas fa-utensils" aria-hidden="true"></i> {{ $t('cashier.order.restaurant') }}
              </button>
              <button type="button" class="dept-btn" :class="{ active: dept === 'bar' }" @click="dept = 'bar'">
                <i class="fas fa-martini-glass-citrus" aria-hidden="true"></i> {{ $t('cashier.order.bar') }}
              </button>
            </div>
            <span v-if="deptLoading" class="dept-loading">
              <i class="fas fa-spinner fa-spin" aria-hidden="true"></i> {{ $t('common.loading') }}
            </span>
          </div>

          <div v-if="categories.length" class="cat-rail" role="tablist" :aria-label="$t('cashier.order.category')">
            <button
              type="button"
              role="tab"
              class="cat-chip"
              :class="{ active: !activeCat }"
              :aria-selected="!activeCat"
              @click="activeCat = ''"
            >
              {{ $t('cashier.order.allCategories') }}
            </button>
            <button
              v-for="cat in categories"
              :key="cat"
              type="button"
              role="tab"
              class="cat-chip"
              :class="{ active: activeCat === cat }"
              :aria-selected="activeCat === cat"
              @click="activeCat = cat"
            >
              {{ cat }}
            </button>
          </div>

          <div class="cat-list">
            <div v-for="(itemsInCat, cat) in filteredMenu" :key="cat" class="cat-group">
              <p class="cat-title">{{ cat }}</p>
              <button v-for="item in itemsInCat" :key="item.menu_item_id" class="cat-item"
                :class="{ 'out-of-stock': isBlocked(item) }"
                @click="addItem(item)">
                <span class="cat-item-name">{{ dishName(item) }}</span>
                <!-- Review item 4: take-away, room service and delivery order
                     screens must show the live count of the stock this item
                     draws on. A recipe-tracked item reports the servings its
                     ingredients can still cover, so it is labelled as such
                     rather than as raw units. -->
                <span v-if="item.quantity_on_hand !== null && item.quantity_on_hand !== undefined" class="cat-item-stock">
                  <i class="fas fa-boxes-stacked" aria-hidden="true"></i>
                  <template v-if="item.ingredient_count > 0">
                    {{ $t('cashier.order.servingsLeft', { qty: item.quantity_on_hand }) }}
                  </template>
                  <template v-else>
                    {{ $t('cashier.order.stockCount', { qty: item.quantity_on_hand, unit: item.linked_item_unit || '' }) }}
                  </template>
                </span>
                <span v-if="isBlocked(item)" class="cat-item-oos">
                  {{ $t('orderTaker.outOfStock') }}
                </span>
                <span class="cat-item-price">{{ money(item.price) }}</span>
              </button>
            </div>
            <button v-if="hasMore" type="button" class="load-more" :disabled="deptLoading" @click="loadMenu(menuPage + 1)">
              <i class="fas fa-ellipsis-h" aria-hidden="true"></i> {{ $t('cashier.order.loadMore') }}
            </button>
            <p v-if="!Object.keys(filteredMenu).length" class="empty">{{ $t('cashier.order.noItems') }}</p>
          </div>
        </section>

        <section class="order-side">
          <div class="fld-col">
            <label class="fld-label" for="no-guest">{{ $t('cashier.order.guestName') }}</label>
            <input id="no-guest" v-model="form.guest_name" class="sm-input" type="text" />
          </div>

          <div class="fld-col">
            <label class="fld-label" for="no-room">{{ $t('cashier.order.assignRoom') }}</label>
            <SearchableSelect
              id="no-room"
              v-model="form.room_number"
              :options="roomOptions"
              :placeholder="roomPlaceholder"
              :empty-label="$t('common.none')"
              :disabled="busy"
              @change="onRoomPicked"
            />
            <p class="fld-hint"><i class="fas fa-circle-info" aria-hidden="true"></i> {{ $t('cashier.order.assignRoomHint') }}</p>
          </div>

          <div class="fld-col">
            <label class="fld-label" for="no-waiter">{{ $t('cashier.order.waiter') }}</label>
            <SearchableSelect
              v-model="form.waiter_name"
              :options="waiterOptions"
              :placeholder="$t('cashier.order.waiter')"
              :empty-label="$t('common.none')"
            />
          </div>

          <div v-if="mode === 'delivery'" class="fld-col">
            <label class="fld-label" for="no-driver">{{ $t('cashier.order.driver') }}</label>
            <SearchableSelect
              id="no-driver"
              v-model="form.driver_name"
              :options="driverOptions"
              :placeholder="$t('cashier.order.driverPlaceholder')"
              :empty-label="$t('common.none')"
            />
            <p v-if="!driverOptions.length" class="fld-hint">
              <i class="fas fa-circle-info" aria-hidden="true"></i>
              {{ $t('cashier.order.driverRegistryEmpty') }}
              <router-link :to="{ name: 'cashier-drivers' }">{{ $t('cashier.order.driverRegistryLink') }}</router-link>
            </p>
          </div>
          <div v-if="mode === 'delivery'" class="fld-row2">
            <div class="fld-col">
              <label class="fld-label" for="no-phone">{{ $t('cashier.order.deliveryPhone') }} *</label>
              <input id="no-phone" v-model="form.delivery_phone" class="sm-input" type="tel" />
            </div>
            <div class="fld-col">
              <label class="fld-label" for="no-mins">{{ $t('cashier.order.expectedMinutes') }}</label>
              <input id="no-mins" v-model.number="form.expected_minutes" class="sm-input" type="number" min="5" max="240" />
            </div>
          </div>
          <div v-if="mode === 'delivery'" class="fld-col">
            <label class="fld-label" for="no-addr">{{ $t('cashier.order.deliveryAddress') }} *</label>
            <textarea id="no-addr" v-model="form.delivery_address" class="sm-textarea" rows="2"></textarea>
          </div>

          <div v-if="mode === 'no_charge'" class="fld-col">
            <label class="fld-label" for="no-account">{{ $t('cashier.order.selectAccount') }} *</label>
            <SearchableSelect
              id="no-account"
              v-model="form.no_charge_account"
              :options="accountOptions"
              :placeholder="$t('cashier.order.accountPlaceholder')"
              :empty-label="$t('cashier.order.accountEmpty')"
              :empty-as-hint="true"
              :force-search="true"
              :required="true"
              :disabled="busy"
            />
            <!-- Item 7: with an empty registry the picker is a dead end, so it
                 says where to register the account and offers the link. -->
            <p v-if="!accountOptions.length" class="fld-hint">
              <i class="fas fa-circle-info" aria-hidden="true"></i>
              {{ $t('cashier.order.accountRegistryEmpty') }}
              <router-link :to="{ name: 'cashier-account-lookup' }">{{ $t('cashier.order.accountRegistryLink') }}</router-link>
            </p>
            <p v-else class="fld-hint"><i class="fas fa-circle-info" aria-hidden="true"></i> {{ $t('cashier.order.accountHint') }}</p>
            <p v-if="accountError" class="form-error"><i class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ accountError }}</p>
          </div>

          <div v-if="mode === 'dine_in'" class="fld-col">
            <label class="fld-label" for="no-covers">{{ $t('cashier.order.covers') }}</label>
            <input id="no-covers" v-model.number="form.covers" class="sm-input" type="number" min="0" max="999" />
          </div>

          <div v-if="existingLines.length" class="lines existing-lines">
            <p class="fld-label">{{ $t('cashier.order.existingItems') }}</p>
            <div v-for="line in existingLines" :key="line.order_item_id" class="line-row">
              <span class="line-name">{{ line.item_name }}</span>
              <div class="line-qty"><strong>{{ line.quantity }}</strong></div>
              <span class="line-sum">{{ money(line.subtotal ?? line.unit_price * line.quantity) }}</span>
            </div>
          </div>

          <div class="lines">
            <p class="fld-label">{{ $t('cashier.order.lines') }}</p>
            <p v-if="!lines.length" class="empty">{{ $t('cashier.order.emptyLines') }}</p>
            <div v-for="(line, idx) in lines" :key="line.menu_item_id" class="line-row">
              <span class="line-name">{{ line.name }}</span>
              <div class="line-qty">
                <button class="qty-btn" @click="dec(idx)" :aria-label="$t('common.decrement')">−</button>
                <strong>{{ line.quantity }}</strong>
                <button class="qty-btn" @click="inc(idx)" :aria-label="$t('common.increment')">+</button>
              </div>
              <span class="line-sum">{{ money(line.price * line.quantity) }}</span>
              <button class="line-del" @click="lines.splice(idx, 1)" :aria-label="$t('common.delete')">
                <i class="fas fa-trash-can" aria-hidden="true"></i>
              </button>
            </div>
          </div>

          <div class="order-total">
            <span>{{ $t('cashier.order.total') }}</span>
            <strong>{{ money(total) }}</strong>
          </div>

          <p v-if="error" class="form-error">{{ error }}</p>

          <button class="sm-btn success submit-btn" :disabled="busy || (!lines.length && !existing)" @click="submit">
            <i class="fas fa-check" aria-hidden="true"></i>
            {{ busy ? $t('common.saving') : existing ? $t('cashier.order.saveChanges') : $t('cashier.order.placeOrder') }}
          </button>
        </section>
      </div>
    </div>
  </div>
  </Teleport>

  <Teleport to="body">
    <Transition name="fade">
      <div v-if="accompItem" :key="accompItem.menu_item_id" class="cat-pop" role="dialog" :aria-label="$t('orders.servedWithTitle')">
        <div class="cat-pop-backdrop" @click="skipAccompaniment"></div>
        <div class="cat-pop-panel accomp-panel">
          <header class="cat-pop-head">
            <strong>{{ $t('orders.servedWithTitle') }}</strong>
            <div class="cat-pop-head-actions">
              <button
                v-if="canManageSides"
                type="button"
                class="cat-pop-close"
                :title="$t('orders.manageSides')"
                :aria-label="$t('orders.manageSides')"
                @click="manageAccompaniments"
              >
                <i class="fas fa-plus" aria-hidden="true"></i>
              </button>
              <button type="button" class="cat-pop-close" :aria-label="$t('common.close')" @click="skipAccompaniment">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
          </header>
          <p class="accomp-hint">
            {{ $t('orders.servedWithHint', { item: accompItem.item_name }) }}
          </p>
          <div class="accomp-grid">
            <button
              v-for="option in accompanimentOptions"
              :key="option.value"
              type="button"
              class="accomp-option"
              @click="pickAccompaniment(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>

  <!-- Register restaurant "served with" sides (cashier-owned) from the prompt. -->
  <AccompanimentManager
    v-if="showAccompanimentManager"
    :department="'restaurant'"
    :lock-department="true"
    @close="showAccompanimentManager = false"
    @changed="loadAccompaniments(true)"
  />
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { deliveryDriverApi, menuItemApi, orderApi } from '@/api'
import { selectedOutlet } from '@/pages/cashier/outlet-context'
import SearchableSelect from '@/components/SearchableSelect.vue'
import AccompanimentManager from '@/components/AccompanimentManager.vue'
import { usePrintSettingsStore } from '@/stores/printSettings'
import { useAuthStore } from '@/stores/auth'
import { useWorkingDateStore } from '@/stores/workingDate'
import { orderPrintLines } from '@/utils/orderPrint'
import { hasPrintableLines } from '@/utils/receipts'
import { isGrillMenuItem, canManageAccompaniments } from '@/utils/menuAccompaniment'
import { useAccompaniments } from '@/composables/useAccompaniments'
import { toast } from '@/utils/toast'

const props = defineProps({
  mode: { type: String, default: 'dine_in' }, // dine_in | takeaway | room_service | delivery | no_charge
  title: { type: String, required: true },
  tableNumber: { type: String, default: null },
  roomNumber: { type: String, default: null },
  guestNamePrefill: { type: String, default: '' },
  knownAccounts: { type: Array, default: () => [] },
  // Registered F&B credit accounts (from fnb/credit-accounts) shown in the
  // no-charge account picker ahead of the legacy hard-coded account list.
  creditAccounts: { type: Array, default: () => [] },
  // Existing open ticket: when present the modal becomes a continuation
  // screen. Header fields are editable, existing lines stay read-only and
  // only the newly picked lines are appended.
  existingOrder: { type: Object, default: null },
})
const emit = defineEmits(['close', 'created'])

const { t } = useI18n()
const printStore = usePrintSettingsStore()
const authStore = useAuthStore()
const workingDateStore = useWorkingDateStore()
const businessDate = computed(() => workingDateStore.workingDate)

/** The logged-in cashier/bartender's display name — used to default the waiter. */
const selfName = computed(
  () =>
    authStore.user?.full_name ||
    authStore.user?.name ||
    [authStore.user?.first_name, authStore.user?.last_name].filter(Boolean).join(' ') ||
    '',
)

const menu = ref([])
const waiters = ref([])
const drivers = ref([])
const inHouseRooms = ref([])
const search = ref('')
const activeCat = ref('')
const lines = ref([])
const busy = ref(false)
const error = ref('')
/** Grill item waiting for its "served with" side-dish choice. */
const accompItem = ref(null)

// Department the order is stamped with, also driving which menu lists. A
// bartender opens on the BAR menu, a cashier on the RESTAURANT menu; either
// can flip the toggle to offer items from the other outlet.
const dept = ref(authStore.user?.user_role === 'bartender' ? 'bar' : 'restaurant')
const deptLoading = ref(false)
const menuPage = ref(1)
const menuTotal = ref(0)
const menuPerPage = 100
const hasMore = computed(() => menu.value.length < menuTotal.value)

/** Fetches one page of menu items for the active department, appending pages. */
async function loadMenu(page = 1) {
  deptLoading.value = true
  try {
    const params = {
      department: dept.value,
      per_page: menuPerPage,
      page,
      is_available: 1,
    }
    if (selectedOutlet.value?.outlet_id) params.outlet_id = selectedOutlet.value.outlet_id
    const { data } = await menuItemApi.index(params)
    const rows = (data.data || data).filter((item) => item.is_available !== false)
    menu.value = page === 1 ? rows : [...menu.value, ...rows]
    menuTotal.value = data.total ?? rows.length
    menuPage.value = page
  } catch (e) {
    error.value = e.message
  } finally {
    deptLoading.value = false
  }
}

/** Reloads from the first page whenever the outlet toggle changes. */
watch(dept, () => {
  search.value = ''
  activeCat.value = ''
  // The ticket lines were priced against the menu they were taken from; keep
  // them, but the freshly selected outlet drives the next picks.
  loadMenu(1)
})

const existing = computed(() => props.existingOrder || null)
const existingLines = computed(() => existing.value?.items || [])
/** Room-service and delivery may record items the kitchen marked unavailable. */
const allowsUnavailable = computed(() => ['room_service', 'delivery'].includes(props.mode))

const form = reactive({
  guest_name: existing.value?.guest_name || props.guestNamePrefill || '',
  room_number: existing.value?.room_number || props.roomNumber || '',
  // Default the waiter to the person taking the order (cashier/bartender).
  // They can still reassign it to another waiter via the searchable select.
  waiter_name: existing.value?.waiter_name || selfName.value,
  driver_name: existing.value?.driver_name || '',
  covers: existing.value?.covers ?? null,
  no_charge_account: existing.value?.no_charge_account || '',
  delivery_phone: existing.value?.delivery_phone || '',
  delivery_address: existing.value?.delivery_address || '',
  expected_minutes: existing.value?.expected_minutes ?? 30,
})

const waiterOptions = computed(() =>
  waiters.value.map(w => ({ value: w.full_name, label: w.full_name }))
)

const driverOptions = computed(() =>
  drivers.value.map(d => ({
    value: d.full_name,
    label: d.phone ? `${d.full_name} — ${d.phone}` : d.full_name,
  }))
)

/** In-house rooms as searchable "Room N — Guest" choices for room billing. */
const roomOptions = computed(() =>
  inHouseRooms.value.map((room) => ({
    value: room.room_number,
    label: `${room.room_number} — ${room.guest_name || ''}`,
  })),
)

const roomPlaceholder = computed(() => t('cashier.order.assignRoom'))

/** Fills in the guest auto-name when the cashier picks a room to bill. */
function onRoomPicked(value) {
  const room = inHouseRooms.value.find((r) => r.room_number === value)
  if (room?.guest_name) form.guest_name = room.guest_name
}

// Order type derived from the modal's POS mode; department comes from the toggle.
const ORDER_TYPE = {
  dine_in: 'dine_in',
  takeaway: 'takeaway',
  room_service: 'room_service',
  delivery: 'delivery',
  no_charge: 'no_charge',
}

/** No-charge accounts to offer: registered registry entries first, then the
    legacy hard-coded list the cashier panel used to suggest. */
const accountOptions = computed(() => {
  const seen = new Set()
  const options = []
  for (const account of props.creditAccounts) {
    const value = account.name?.trim()
    if (!value || seen.has(value)) continue
    seen.add(value)
    options.push({ value, label: value })
  }
  for (const value of props.knownAccounts) {
    const name = typeof value === 'string' ? value.trim() : value?.name?.trim()
    if (!name || seen.has(name)) continue
    seen.add(name)
    options.push({ value: name, label: name })
  }
  return options
})

/** Inline error for the account field, cleared as soon as one is picked. */
const accountError = ref('')
watch(
  () => form.no_charge_account,
  (value) => {
    if (value?.trim()) accountError.value = ''
  },
)

const total = computed(() => {
  const added = lines.value.reduce((sum, l) => sum + l.price * l.quantity, 0)
  const previous = Number(existing.value?.total_amount || 0)
  return previous + added
})

/** Category names available for the active department, in menu order. */
const categories = computed(() => {
  const seen = new Set()
  for (const item of menu.value) {
    if (item.category) seen.add(item.category)
  }
  return [...seen]
})

const filteredMenu = computed(() => {
  const term = search.value.trim().toLowerCase()
  const groups = {}
  for (const item of menu.value) {
    if (term && !`${dishName(item)} ${item.item_name} ${item.category || ''} ${item.sub_category || ''}`.toLowerCase().includes(term)) continue
    // A chosen category narrows the list; a live search deliberately ignores it
    // so every matching item surfaces under its own sub-category.
    if (!term && activeCat.value && item.category !== activeCat.value) continue
    const key = item.sub_category || item.category || t('cashier.order.uncategorized')
    ;(groups[key] ||= []).push(item)
  }
  return groups
})

function isBlocked(item) {
  if (item.is_available === false) return true
  if (allowsUnavailable.value) return false
  return item.is_in_stock === false
}

function addItem(item) {
  if (isBlocked(item)) {
    toast(t('orderTaker.outOfStockToast', { name: dishName(item) }), 'error')
    return
  }
  if (isGrillItem(item)) {
    accompItem.value = item
    return
  }
  commitItem(item, '')
}

/** "Served with" side-dish choices for grill-style mains (mshikaki, choma...). */
const { accompanimentOptions, loadAccompaniments } = useAccompaniments(t, 'restaurant')

// The cashier owns the restaurant list, so they may register a missing side
// straight from the prompt without leaving the order.
const canManageSides = computed(() => canManageAccompaniments(authStore.user?.user_role))
const showAccompanimentManager = ref(false)

/** Opens the registry (closing the prompt) so the cashier can add a side. */
function manageAccompaniments() {
  accompItem.value = null
  showAccompanimentManager.value = true
}

function isGrillItem(item) {
  return isGrillMenuItem(item)
}

function accompanimentLabel(value) {
  return accompanimentOptions.value.find((option) => option.value === value)?.label || value
}

function pickAccompaniment(invoiceValue) {
  if (accompItem.value) commitItem(accompItem.value, invoiceValue)
  accompItem.value = null
}

function skipAccompaniment() {
  accompItem.value = null
}

/** Places the item on the ticket, bumping quantity for the same item+side combo. */
function commitItem(item, accompaniment) {
  const key = `${item.menu_item_id}|${accompaniment}`
  const found = lines.value.find((l) => l.key === key)
  if (found) found.quantity += 1
  else lines.value.push({
    key,
    menu_item_id: item.menu_item_id,
    name: accompaniment
      ? `${dishName(item)} · ${accompanimentLabel(accompaniment)}`
      : dishName(item),
    accompaniment,
    price: Number(item.price),
    quantity: 1,
  })
}

function inc(idx) {
  lines.value[idx].quantity += 1
}
function dec(idx) {
  if (lines.value[idx].quantity > 1) lines.value[idx].quantity -= 1
}

/**
 * The dish name to show on this screen.
 *
 * `item_name_display` is resolved by the API from the `Accept-Language` header
 * this client sends, so a cashier on a Kiswahili till reads Kiswahili dish
 * names. Falls back to the raw `item_name` for an older or cached payload.
 *
 * Display only: the order is submitted with `menu_item_id` and the API resolves
 * the authoritative name itself, so translating what is shown here cannot change
 * what the kitchen ticket or the sales report records.
 */
function dishName(item) {
  return item?.item_name_display || item?.item_name || ''
}

function money(value) {
  return new Intl.NumberFormat(undefined, { style: 'decimal', maximumFractionDigits: 2 }).format(value ?? 0)
}

async function submit() {
  error.value = ''
  // Item 7: the account is what makes a no-charge order reportable, and the
  // API rejects a blank one with a 422 the cashier cannot act on.
  if (props.mode === 'no_charge' && !form.no_charge_account?.trim()) {
    accountError.value = t('cashier.order.accountRequired')
    return
  }
  busy.value = true
  try {
    const itemLines = lines.value.map((l) => ({
      menu_item_id: l.menu_item_id,
      quantity: l.quantity,
      accompaniment: l.accompaniment || null,
    }))
    const header = {
      room_number: form.room_number || props.roomNumber || null,
      guest_name: form.guest_name || null,
      waiter_name: form.waiter_name || null,
    }
    if (props.mode === 'dine_in' && form.covers != null) header.covers = form.covers
    if (props.mode === 'delivery') {
      header.delivery_phone = form.delivery_phone || null
      header.delivery_address = form.delivery_address || null
      header.expected_minutes = form.expected_minutes || null
      header.driver_name = form.driver_name || null
    }

    if (existing.value) {
      // Continuation: update the header first, then append only the new lines
      // so the ticket total and its original items stay intact.
      await orderApi.update(existing.value.order_id, header)
      let order = existing.value
      if (itemLines.length) {
        const { data } = await orderApi.addItems(existing.value.order_id, { items: itemLines })
        order = data.order || order
        await printAddedOrder(order, itemLines, lines.value)
      }
      emit('created', order)
      emit('close')
      return
    }

    const payload = {
      department: dept.value,
      outlet_id: selectedOutlet.value?.outlet_id || null,
      business_date: businessDate.value,
      order_type: ORDER_TYPE[props.mode],
      table_number: props.tableNumber,
      ...header,
      items: itemLines,
    }
    if (props.mode === 'no_charge') {
      payload.is_no_charge = true
      payload.no_charge_account = form.no_charge_account
    }

    const { data } = await orderApi.store(payload)
    const order = data.order
    emit('created', order)
    emit('close')
    printNewOrder(order)
  } catch (e) {
    error.value = e.response?.data?.message || e.message
  } finally {
    busy.value = false
  }
}

/**
 * Prints the placed order according to the Cloud Print Settings:
 *  - a food ticket for the kitchen the moment the order is placed;
 *  - a receipt/guest check on save when "printOnSave" is on;
 *  - a guest check when the order is not settled (left open on a table).
 *
 * The two are gated separately: a manager may want the kitchen cooking straight
 * away while the guest is still ordering drinks at the table, which means the
 * ticket goes out with "print on save" off.
 */
async function printNewOrder(order) {
  if (!order) return
  const wantFoodTicket = printStore.printFoodTicketOnOrder
  const wantGuestCheck = printStore.printOnSave || printStore.printGuestCheckWhenUnsettled
  if (!wantFoodTicket && !wantGuestCheck) return

  let full = order
  if (!full.items?.length) {
    try {
      const { data } = await orderApi.show(order.order_id)
      full = data.order
    } catch {
      /* still print with whatever items we have */
    }
  }

  // The order carries the service line it was placed against, which is what
  // decides which printer the kitchen ticket lands on. Each pass prints its own
  // ticket, so a drink filed under the bar printer does not ride into the
  // kitchen (manager review item 4).
  // Only a pass that was tried and refused is a failure. An order with nothing
  // to cook or pour (every line switched off "print on order") is not a printer
  // problem and must stay silent.
  let ticketFailed = false
  if (wantFoodTicket) {
    const { failed } = await printStore.printFoodTicketsByStation(
      (station) => orderPrintLines(full, 'kot', { station }),
      full.department || order.department,
      { hasLinesFor: (station) => hasPrintableLines(full, 'kot', { station }) },
    )
    ticketFailed = failed.length > 0
  }

  let checkSent = true
  if (wantGuestCheck) {
    checkSent = await printStore.print(await orderPrintLines(full, 'receipt', {}))
  }

  // A food ticket that never printed means the kitchen never heard about the
  // order, so that failure is the one worth shouting about; a missed guest
  // check is an annoyance by comparison.
  if (ticketFailed || !checkSent) toast(t('orderTaker.noPrinter'), 'error')
}

async function printAddedOrder(order, itemLines, modalLines) {
  if (!order) return
  const wantFoodTicket = printStore.printFoodTicketOnOrder || printStore.printFoodTicketOnItemAdded
  const wantGuestCheck = printStore.printOnSave || printStore.printGuestCheckWhenUnsettled
  if (!wantFoodTicket && !wantGuestCheck) return

  const addedLines = itemLines.map((line) => {
    const catalog = menu.value.find((m) => String(m.menu_item_id) === String(line.menu_item_id)) || {}
    const ordered = (order.items || []).find(
      (i) =>
        String(i.menu_item_id) === String(line.menu_item_id) &&
        (i.accompaniment || null) === line.accompaniment,
    ) || {}
    const modalLine = (modalLines || []).find(
      (l) => String(l.menu_item_id) === String(line.menu_item_id) && (l.accompaniment || null) === line.accompaniment,
    ) || {}
    const unitPrice = Number(ordered.unit_price ?? catalog.price ?? 0)
    return {
      menu_item_id: line.menu_item_id,
      item_name: ordered.item_name || catalog.item_name || modalLine.name || '',
      accompaniment: line.accompaniment || '',
      quantity: line.quantity,
      unit_price: unitPrice,
      subtotal: unitPrice * line.quantity,
      print_on_order: catalog.print_on_order !== false,
      printer_station: catalog.printer_station || 'kitchen',
    }
  })

  let ticketFailed = false
  if (wantFoodTicket) {
    const added = { ...order, items: addedLines }
    const { failed } = await printStore.printFoodTicketsByStation(
      (station) => orderPrintLines(added, 'kot', { station }),
      order.department || dept.value,
      { hasLinesFor: (station) => hasPrintableLines(added, 'kot', { station }) },
    )
    ticketFailed = failed.length > 0
  }

  let checkSent = true
  if (wantGuestCheck) {
    checkSent = await printStore.print(await orderPrintLines(order, 'receipt', {}))
  }

  if (ticketFailed || !checkSent) toast(t('orderTaker.noPrinter'), 'error')
}

onMounted(async () => {
  await loadMenu(1)
  try {
    const { data } = await orderApi.formOptions()
    waiters.value = data.waiters || []
    drivers.value = data.drivers || []
    inHouseRooms.value = data.in_house_guests || []
    // Snap the prefilled waiter to the exact waiter-list entry (case/spacing
    // differences between the auth profile and the waiter roster) so the order
    // resolves to a real waiter. An existing ticket keeps its assigned waiter.
    if (!existing.value) {
      const self = selfName.value.trim().toLowerCase()
      if (self) {
        const match = waiters.value.find((w) => (w.full_name || '').trim().toLowerCase() === self)
        if (match) form.waiter_name = match.full_name
      }
    }
  } catch (e) {
    error.value = e.message
  }
  // The driver roster is optional; the order form still works if it fails.
  if (props.mode === 'delivery' && !drivers.value.length) {
    try {
      const { data } = await deliveryDriverApi.index({ is_active: true })
      drivers.value = data.drivers || []
    } catch {
      /* leave the picker empty; drivers can be registered from the panel */
    }
  }
})
</script>

<style scoped>
.order-modal { max-height: 90vh; overflow: hidden; display: flex; flex-direction: column; }
.order-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(300px, 34%); gap: 16px; overflow-y: auto; padding: 16px 18px 18px; }
@media (max-width: 800px) { .order-grid { grid-template-columns: 1fr; } }
.order-items { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.cat-rail { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: thin; }
.cat-chip {
  flex: 0 0 auto; border: 1px solid #cbd5e1; border-radius: 999px; background: #fff;
  color: #475569; cursor: pointer; font-family: inherit; font-size: 12px; font-weight: 600;
  padding: 6px 12px; white-space: nowrap;
}
.cat-chip.active { background: #005eb8; border-color: #005eb8; color: #fff; }
.cat-list { max-height: 46vh; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
.menu-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.dept-toggle { display: inline-flex; border: 1px solid #cbd5e1; border-radius: 9px; overflow: hidden; background: #fff; }
.dept-btn {
  border: none; background: #fff; color: #475569; cursor: pointer;
  font-family: inherit; font-size: 12.5px; font-weight: 600;
  padding: 7px 14px; display: inline-flex; align-items: center; gap: 6px;
}
.dept-btn + .dept-btn { border-left: 1px solid #e2e8f0; }
.dept-btn.active { background: #005eb8; color: #fff; }
.dept-loading { font-size: 12px; color: #94a3b8; display: inline-flex; align-items: center; gap: 6px; }
.cat-title { margin: 0 0 4px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #94a3b8; }
.cat-item {
  display: flex; justify-content: space-between; align-items: center; gap: 10px;
  width: 100%; text-align: left; font-family: inherit;
  background: #fff; border: 1px solid #e2e8f0; border-radius: 9px;
  padding: 8px 12px; cursor: pointer; font-size: 13px;
}
.cat-item:hover:not(.out-of-stock) { border-color: #005eb8; background: #e8f1fa; }
.cat-item.out-of-stock { opacity: 0.6; background: #f4f4f5; cursor: not-allowed; }
.cat-item-oos { align-self: flex-start; background: #dc2626; color: #fff; font-size: 9px; font-weight: 800; letter-spacing: 0.04em; padding: 2px 7px; border-radius: 999px; text-transform: uppercase; }
.cat-item:disabled { opacity: 0.45; cursor: not-allowed; }
.cat-item-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cat-item-stock {
  color: #0f766e; font-size: 11.5px; font-weight: 600; white-space: nowrap;
  display: inline-flex; align-items: center; gap: 4px;
}
.cat-item-price { color: #00468c; font-weight: 700; white-space: nowrap; }
.load-more {
  font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
  background: #f1f5f9; border: 1px dashed #cbd5e1; color: #005eb8;
  border-radius: 9px; padding: 9px 12px;
}
.load-more:disabled { opacity: 0.55; cursor: wait; }
.order-side { display: flex; flex-direction: column; gap: 10px; }
.fld-col { display: flex; flex-direction: column; gap: 4px; }
.fld-row2 { display: grid; grid-template-columns: 1fr 110px; gap: 10px; }
.fld-label { font-size: 12px; font-weight: 600; color: #475569; }
.fld-hint { margin: 2px 0 0; font-size: 11.5px; color: #94a3b8; display: flex; align-items: center; gap: 4px; }
.sm-input.full { width: 100%; }
.lines { border-top: 1px dashed #e2e8f0; padding-top: 8px; display: flex; flex-direction: column; gap: 6px; }
.line-row { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.line-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.line-qty { display: inline-flex; align-items: center; gap: 7px; }
.qty-btn {
  width: 22px; height: 22px; border-radius: 6px;
  border: 1px solid #cbd5e1; background: #fff; cursor: pointer;
  font-weight: 700; line-height: 1;
}
.qty-btn:hover { background: #e8f1fa; border-color: #005eb8; color: #005eb8; }
.line-sum { font-weight: 700; color: #0d2b45; min-width: 70px; text-align: right; }
.line-del { border: none; background: none; color: #dc2626; cursor: pointer; }
.order-total {
  display: flex; justify-content: space-between; align-items: center;
  border-top: 2px solid #333333; padding-top: 8px; font-size: 15px;
}
.order-total strong { font-size: 19px; color: #005eb8; }
.form-error { color: #dc2626; font-size: 13px; margin: 0; }
.submit-btn { justify-content: center; }

/* ---- Layering: the teleported modal sits above the layout chrome, and the
     "served with" popup stacks one level above the modal backdrop so picking
     a grill item never looks like a dead darker overlay. ---- */
.order-modal-backdrop { z-index: 1200; }

/* ---- "Served with" popup (single-tap side dish) ---- */
.cat-pop {
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.cat-pop-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
}

.cat-pop {
  --pad-accent: #b8860b;
  --pad-accent-deep: #a8871e;
  --pad-accent-soft: #fffbeb;
  --pad-accent-soft-text: #92400e;
}

.cat-pop-panel {
  position: relative;
  background: #fff;
  border-radius: 12px;
  width: min(760px, 94vw);
  max-height: 80vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
}

.cat-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 18px;
  background: #3f3f46;
  color: #fff;
  font-size: 16px;
}

.cat-pop-close {
  border: none;
  background: none;
  color: #fff;
  font-size: 18px;
  cursor: pointer;
}

.cat-pop-head-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.accomp-panel {
  width: min(560px, 94vw);
}

.accomp-hint {
  margin: 0;
  padding: 12px 18px 0;
  color: #71717a;
  font-size: 13px;
}

.accomp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
  padding: 16px;
}

.accomp-option {
  border: 1px solid #d4d4d8;
  background: linear-gradient(180deg, #fafafa, #f0f0f2);
  border-radius: 9px;
  padding: 20px 10px;
  font-size: 15px;
  font-weight: 700;
  color: #27272a;
  cursor: pointer;
  transition: transform 0.12s, border-color 0.12s, box-shadow 0.12s;
}

.accomp-option:hover {
  transform: translateY(-2px);
  border-color: var(--pad-accent);
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.1);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
