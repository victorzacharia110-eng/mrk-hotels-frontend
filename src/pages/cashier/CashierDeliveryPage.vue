<!--
  CashierDeliveryPage — the Delivery Manager board.
  Pending / Settled / Voided tabs with live counts, a combined Sender /
  Driver column, plus an "Add Delivery Order" flow that captures contact
  details, the delivery address, the registered driver and the expected
  delivery time.
-->

<template>
  <div class="sm-page">
    <div class="sm-toolbar">
      <div class="status-tabs">
        <button v-for="tab in tabs" :key="tab.key" class="status-tab"
          :class="{ active: activeTab === tab.key }" @click="activeTab = tab.key">
          {{ tab.label }} <span class="n">{{ tab.count }}</span>
        </button>
      </div>
      <span class="spacer"></span>
      <label class="sm-inline-label" for="dl-date">{{ $t('cashier.summary.workingDate') }}</label>
      <OrderDateNav input-id="dl-date" v-model="date" :today="workingDateStore.workingDate"
        :today-label="$t('cashier.delivery.today')" @change="load" />
      <router-link :to="{ name: 'cashier-drivers' }" class="sm-btn sm ghost">
        <i class="fas fa-id-card" aria-hidden="true"></i> {{ $t('cashier.delivery.drivers') }}
      </router-link>
      <button class="sm-btn sm success" @click="showModal = true">
        {{ $t('cashier.delivery.addOrder') }}
      </button>
    </div>

    <section class="panel">
      <div class="table-scroll">
      <SkeletonLoader v-if="loading" variant="table" :count="6" :cols="9" />
      <table class="sm-table" v-else>
        <thead>
          <tr>
            <th>{{ $t('cashier.summary.order') }}</th>
            <th>{{ $t('cashier.roomService.guest') }}</th>
            <th>{{ $t('cashier.summary.waiter') }}</th>
            <th>{{ $t('cashier.delivery.senderDriver') }}</th>
            <th>{{ $t('cashier.delivery.time') }}</th>
            <th>{{ $t('cashier.delivery.phone') }}</th>
            <th>{{ $t('cashier.delivery.address') }}</th>
            <th>{{ $t('common.status') }}</th>
            <th>{{ $t('cashier.summary.amount') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="order in filteredOrders" :key="order.order_id">
            <td><button class="order-link" @click="peekId = order.order_id">{{ order.order_number }}</button></td>
            <td>{{ order.guest_name || '—' }}</td>
            <td>{{ order.waiter_name || '—' }}</td>
            <td>{{ order.driver_name || senderOf(order) }}</td>
            <td>{{ timeOf(order) }}</td>
            <td>{{ order.delivery_phone || '—' }}</td>
            <td class="addr-cell">{{ order.delivery_address || '—' }}</td>
            <td><span class="chip" :class="statusChip(order)">{{ statusLabel(order) }}</span></td>
            <td>{{ money(order.total_amount) }}</td>
          </tr>
          <tr v-if="!filteredOrders.length">
            <td colspan="9" class="empty"><i class="fas fa-circle-info" aria-hidden="true"></i> {{ $t('cashier.delivery.none') }}</td>
          </tr>
        </tbody>
      </table>
      </div>
    </section>

    <NewOrderModal
      v-if="showModal || continuingOrder"
      mode="delivery"
      :title="continuingOrder ? $t('cashier.order.continueOrder', { number: continuingOrder.order_number }) : $t('cashier.delivery.addOrder')"
      :existing-order="continuingOrder"
      @close="closeOrderModal"
      @created="onCreated"
    />
    <OrderPeekModal
      :open="!!peekId"
      :order-id="peekId"
      can-add-items
      @close="peekId = null"
      @add-items="continueOrder"
    />
  </div>
</template>

<script setup>
import '@/pages/cashier/cashier-shared.css'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { orderApi } from '@/api'
import { selectedOutlet } from '@/composables/useOutletContext'
import NewOrderModal from '@/components/cashier/NewOrderModal.vue'
import OrderDateNav from '@/components/cashier/OrderDateNav.vue'
import OrderPeekModal from '@/components/cashier/OrderPeekModal.vue'
import SkeletonLoader from '@/components/SkeletonLoader.vue'
import { useWorkingDateStore } from '@/stores/workingDate'
import { formatTime } from '@/utils/dates'

const { t } = useI18n()
const route = useRoute()
const workingDateStore = useWorkingDateStore()

const orders = ref([])
const loading = ref(true)
const activeTab = ref('pending')
const showModal = ref(false)
const continuingOrder = ref(null)
const date = ref('')
const peekId = ref(null)

const isSettled = (o) => o.status === 'completed' || (o.payment_status && o.payment_status !== 'unpaid')
const isVoided = (o) => o.status === 'cancelled'
const isPending = (o) => !isSettled(o) && !isVoided(o)

const tabs = computed(() => [
  { key: 'pending', label: t('cashier.takeAway.tabPending'), count: orders.value.filter(isPending).length },
  { key: 'settled', label: t('cashier.takeAway.tabSettled'), count: orders.value.filter(isSettled).length },
  { key: 'voided', label: t('cashier.takeAway.tabVoided'), count: orders.value.filter(isVoided).length },
])

const filteredOrders = computed(() => {
  if (activeTab.value === 'settled') return orders.value.filter(isSettled)
  if (activeTab.value === 'voided') return orders.value.filter(isVoided)
  return orders.value.filter(isPending)
})

function statusLabel(order) {
  if (isVoided(order)) return t('cashier.takeAway.status.cancelled')
  if (isSettled(order)) return t('cashier.takeAway.status.completed')
  return t('cashier.takeAway.status.pending')
}

function statusChip(order) {
  if (isVoided(order)) return 'cancelled'
  if (isSettled(order)) return 'approved'
  return 'pending'
}

function senderOf(order) {
  return order.created_user?.full_name || order.settled_by_name || '—'
}

function timeOf(order) {
  return formatTime(order.created_at || order.order_date)
}

function money(value) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value ?? 0)
}

async function load() {
  loading.value = true
  try {
    const params = {
      order_type: 'delivery',
      per_page: 100,
      date: date.value,
      outlet_id: selectedOutlet.value?.outlet_id || undefined,
    }
    const { data } = await orderApi.index(params)
    orders.value = data.data || []
  } finally {
    loading.value = false
  }
}

function continueOrder(order) {
  continuingOrder.value = order
  peekId.value = null
}

function closeOrderModal() {
  showModal.value = false
  continuingOrder.value = null
}

function onCreated() {
  closeOrderModal()
  load()
}

watch(() => selectedOutlet.value?.outlet_id, () => load(), { immediate: false })

async function openFromQuery() {
  const id = route.query.addToOrder
  if (!id) return
  try {
    const { data } = await orderApi.show(id)
    if (data?.order && data.order.order_type === 'delivery') continuingOrder.value = data.order
  } catch { /* ignore */ }
}

onMounted(async () => {
  await workingDateStore.ensureLoaded()
  date.value = workingDateStore.workingDate
  await load()
  openFromQuery()
})
</script>

<style scoped>
.addr-cell { max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.order-link { background: none; border: none; padding: 0; color: #005eb8; font-weight: 700; cursor: pointer; text-decoration: underline; }
.chip.cancelled { background: #fee2e2; color: #b91c1c; }
</style>
