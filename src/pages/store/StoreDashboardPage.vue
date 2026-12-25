<!--
  StoreDashboardPage — store manager landing: stock KPIs, low-stock alerts,
  pending requisitions/PO approvals and quick actions.
-->

<template>
  <div class="sm-page">
    <!-- KPI cards -->
    <section class="kpi-grid">
      <template v-if="loading">
        <div v-for="n in 3" :key="'kpi-' + n" class="sk sk-kpi" style="height: 62px"></div>
      </template>
      <template v-else>
        <router-link :to="{ name: routeNames.items }" class="kpi-card kpi-link">
          <span class="kpi-icon blue"><i class="fas fa-boxes-stacked"></i></span>
          <div><strong>{{ stats.totalItems }}</strong><small>{{ $t('storeManager.dashboard.totalItems') }}</small></div>
        </router-link>
        <router-link :to="{ name: routeNames.lowStock }" class="kpi-card kpi-link">
          <span class="kpi-icon red"><i class="fas fa-triangle-exclamation"></i></span>
          <div><strong>{{ stats.lowStock }}</strong><small>{{ $t('storeManager.dashboard.lowStock') }}</small></div>
        </router-link>
        <router-link :to="{ name: routeNames.requisitions, query: { status: 'pending' } }" class="kpi-card kpi-link">
          <span class="kpi-icon amber"><i class="fas fa-file-signature"></i></span>
          <div><strong>{{ stats.pendingRequisitions }}</strong><small>{{ $t('storeManager.dashboard.pendingRequisitions') }}</small></div>
        </router-link>
      </template>
    </section>

    <!-- Quick actions -->
    <section class="quick-actions">
      <router-link :to="{ name: routeNames.items, query: { create: '1' } }" class="qa-btn"><i class="fas fa-plus"></i> {{ $t('storeManager.dashboard.newItem') }}</router-link>
      <router-link :to="{ name: routeNames.purchaseOrders, query: { create: '1' } }" class="qa-btn"><i class="fas fa-file-invoice"></i> {{ $t('storeManager.dashboard.newPurchaseOrder') }}</router-link>
      <router-link :to="{ name: routeNames.goodsReceived, query: { create: '1' } }" class="qa-btn"><i class="fas fa-clipboard-check"></i> {{ $t('storeManager.dashboard.recordGrn') }}</router-link>
      <router-link :to="{ name: routeNames.suppliers, query: { create: '1' } }" class="qa-btn"><i class="fas fa-truck"></i> {{ $t('storeManager.dashboard.newSupplier') }}</router-link>
    </section>

    <div class="panel-grid">
      <!-- Low stock alerts -->
      <section class="panel">
        <header class="panel-head">
          <h2><i class="fas fa-triangle-exclamation"></i> {{ $t('storeManager.dashboard.lowStockAlerts') }}</h2>
          <router-link :to="{ name: routeNames.items, query: { filter: 'low' } }" class="panel-link">{{ $t('common.viewAll') }}</router-link>
        </header>
        <div class="table-scroll">
        <SkeletonLoader v-if="loading" variant="table" :count="4" :cols="4" />
        <table class="sm-table" v-else-if="lowStock.length">
          <thead><tr><th>{{ $t('inventory.itemName') }}</th><th>{{ $t('requisitionPanel.siUnit') }}</th><th>{{ $t('inventory.category') }}</th><th>{{ $t('inventory.inStock') }}</th><th>{{ $t('inventory.reorderLevel') }}</th></tr></thead>
          <tbody>
            <tr v-for="item in lowStock" :key="item.item_id">
              <td><strong>{{ item.item_name }}</strong></td>
              <td>{{ item.unit || '—' }}</td>
              <td><span class="chip">{{ humanizeValue(item.category) }}</span></td>
              <td><span class="stock-low">{{ Number(item.quantity_in_stock || 0) }}</span></td>
              <td>{{ Number(item.reorder_level || 0) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="empty"><i class="fas fa-circle-check"></i> {{ $t('storeManager.dashboard.noLowStock') }}</p>
      </div>
      </section>

      <!-- Pending requisitions -->
      <section class="panel">
        <header class="panel-head">
          <h2><i class="fas fa-file-signature"></i> {{ $t('storeManager.dashboard.pendingRequisitions') }}</h2>
          <router-link :to="{ name: routeNames.requisitions, query: { status: 'pending' } }" class="panel-link">{{ $t('common.viewAll') }}</router-link>
        </header>
        <div class="table-scroll">
        <SkeletonLoader v-if="loading" variant="table" :count="4" :cols="4" />
        <table class="sm-table" v-else-if="pendingReqs.length">
          <thead><tr><th>{{ $t('requisitions.number') }}</th><th>{{ $t('requisitions.department') }}</th><th>{{ $t('requisitions.items') }}</th><th>{{ $t('common.date') }}</th></tr></thead>
          <tbody>
            <tr v-for="req in pendingReqs" :key="req.requisition_id">
              <td><strong>{{ req.requisition_number }}</strong></td>
              <td>{{ humanizeValue(req.department) }}</td>
              <td>{{ (req.items || []).length }}</td>
              <td>{{ formatDate(req.created_at) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="empty"><i class="fas fa-circle-check"></i> {{ $t('storeManager.dashboard.noPending') }}</p>
      </div>
      </section>
    </div>

    <!-- Recent goods received -->
    <section class="panel">
      <header class="panel-head">
        <h2><i class="fas fa-clipboard-check"></i> {{ $t('storeManager.dashboard.recentReceipts') }}</h2>
        <router-link :to="{ name: routeNames.goodsReceived }" class="panel-link">{{ $t('common.viewAll') }}</router-link>
      </header>
      <div class="table-scroll">
        <SkeletonLoader v-if="loading" variant="table" :count="4" :cols="5" />
        <table class="sm-table" v-else-if="recentGrns.length">
        <thead><tr><th>{{ $t('goodsReceived.number') }}</th><th>{{ $t('goodsReceived.purchaseOrder') }}</th><th>{{ $t('goodsReceived.supplier') }}</th><th>{{ $t('goodsReceived.receivedDate') }}</th></tr></thead>
        <tbody>
          <tr v-for="grn in recentGrns" :key="grn.grn_id">
            <td><strong>{{ grn.grn_number }}</strong></td>
            <td>{{ grn.purchase_order?.po_number || '-' }}</td>
            <td>{{ grn.supplier?.supplier_name || '-' }}</td>
            <td>{{ formatDate(grn.received_date) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-else class="empty">{{ $t('storeManager.dashboard.noReceipts') }}</p>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useRoute } from 'vue-router'
import { inventoryApi, purchaseRequisitionApi, goodsReceivedNoteApi } from '@/api'
import { shelfId, shelfName, outletId } from '@/composables/useOutletContext'
import { useStockRealtime } from '@/composables/useStockRealtime'
import SkeletonLoader from '@/components/SkeletonLoader.vue'
import '@/pages/store/store-shared.css'

const route = useRoute()
const inAppLayout = computed(() => route.path.startsWith('/app'))
const routeNames = computed(() => inAppLayout.value
  ? {
      items: 'hotel-inventory',
      lowStock: 'hotel-store-low-stock',
      requisitions: 'hotel-requisitions',
      purchaseOrders: 'hotel-purchase-orders',
      goodsReceived: 'hotel-goods-received',
      suppliers: 'hotel-suppliers',
    }
  : {
      items: 'store-items',
      lowStock: 'store-low-stock',
      requisitions: 'store-requisitions',
      purchaseOrders: 'store-purchase-orders',
      goodsReceived: 'store-goods-received',
      suppliers: 'store-suppliers',
    })

const loading = ref(true)
const items = ref([])
const lowStockAlerts = ref([])
const requisitions = ref([])
const grns = ref([])

// Counts come from the API pagination totals so the KPI cards always report the
// real number even when the table only carries the first page of rows.
const totals = ref({ items: 0, lowStock: 0, pendingRequisitions: 0 })

const lowStock = computed(() => lowStockAlerts.value.slice(0, 5))
const pendingReqs = computed(() => requisitions.value.slice(0, 8))
const recentGrns = computed(() => grns.value.slice(0, 3))

const stats = computed(() => ({
  totalItems: totals.value.items,
  lowStock: totals.value.lowStock,
  pendingRequisitions: totals.value.pendingRequisitions,
}))

function formatDate(d) {
  if (!d) return '-'
  return new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
}

async function loadDashboard() {
  const department = shelfId.value || undefined
  const [inv, low, req, grn] = await Promise.allSettled([
    inventoryApi.index({ per_page: 100, department_id: department }),
    inventoryApi.index({ low_stock: 1, per_page: 1, department_id: department }),
    purchaseRequisitionApi.index({
      status: 'pending',
      per_page: 8,
      department: shelfName.value || undefined,
      outlet_id: outletId.value || undefined,
    }),
    goodsReceivedNoteApi.index({ per_page: 3, outlet_id: outletId.value || undefined }),
  ])
  if (inv.status === 'fulfilled') {
    items.value = inv.value.data.data || inv.value.data || []
    totals.value.items = inv.value.data.meta?.total ?? items.value.length
    // Derive the alerts from the full inventory list so the IN STOCK column
    // always shows the real quantity on hand, not a possibly stale aggregate.
    lowStockAlerts.value = items.value.filter((i) => Number(i.quantity_in_stock || 0) <= Number(i.reorder_level || 0))
  }
  // The low-stock KPI is the server total, not the length of the capped table.
  totals.value.lowStock = low.status === 'fulfilled'
    ? (low.value.data.meta?.total ?? lowStockAlerts.value.length)
    : lowStockAlerts.value.length
  if (req.status === 'fulfilled') {
    requisitions.value = req.value.data.data || req.value.data || []
    totals.value.pendingRequisitions = req.value.data.meta?.total ?? requisitions.value.length
  }
  if (grn.status === 'fulfilled') grns.value = grn.value.data.data || grn.value.data || []
}

let stockRealtime = null

watch([shelfId, outletId], () => {
  loadDashboard()
})

onMounted(async () => {
  loading.value = true
  await loadDashboard()
  loading.value = false
  // Live stock: any movement (GRN, indent accepted, issue/adjustment) reloads
  // the dashboard so IN STOCK / LOW STOCK never show a stale snapshot.
  stockRealtime = useStockRealtime(() => loadDashboard())
})

onUnmounted(() => {
  if (stockRealtime) stockRealtime.stop()
})
</script>
