<template>
  <div class="owner-page">
    <div class="dash-header"><div><h1>{{ $t('owner.revenueAnalytics') }}</h1><p class="muted">{{ $t('owner.revenueAnalyticsSubtitle') }}</p></div>
      <select v-model.number="days" class="input" @change="load"><option :value="7">7 days</option><option :value="30">30 days</option><option :value="90">90 days</option><option :value="365">365 days</option></select>
    </div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>
    <template v-else-if="data">
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon revenue"><i class="fas fa-sack-dollar"></i></div><div><span class="stat-value">{{ money(data.summary?.revenue||0) }}</span><span class="stat-label">Revenue ({{ days }}d)</span></div></div>
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-receipt"></i></div><div><span class="stat-value">{{ data.summary?.transactions||0 }}</span><span class="stat-label">Transactions</span></div></div>
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-building"></i></div><div><span class="stat-value">{{ data.summary?.properties||0 }}</span><span class="stat-label">Properties</span></div></div>
      </div>

      <div class="grid2">
        <div class="card">
          <h2 class="card-title"><i class="fas fa-chart-line"></i> Revenue by day</h2>
          <div class="bars">
            <div v-for="(value, day) in data.by_day || {}" :key="day" class="bar-row">
              <span class="bar-label">{{ day.slice(5) }}</span>
              <div class="bar-track"><div class="bar-fill" :style="{width: pct(value)+'%'}"></div></div>
              <span class="bar-value">{{ money(value) }}</span>
            </div>
            <p v-if="!Object.keys(data.by_day||{}).length" class="muted">{{ $t('owner.noData') }}</p>
          </div>
        </div>
        <div class="card">
          <h2 class="card-title"><i class="fas fa-credit-card"></i> Revenue by method</h2>
          <div class="rows">
            <div v-for="(value, method) in data.by_method || {}" :key="method" class="kv"><span>{{ humanizeValue(method) }}</span><strong>{{ money(value) }}</strong></div>
            <p v-if="!Object.keys(data.by_method||{}).length" class="muted">{{ $t('owner.noData') }}</p>
          </div>
        </div>
      </div>

      <div class="card">
        <h2 class="card-title"><i class="fas fa-building"></i> Revenue by property</h2>
        <div class="table-scroll"><table class="table"><thead><tr><th>{{ $t('owner.hotel') }}</th><th>Transactions</th><th class="num">Revenue</th></tr></thead>
        <tbody>
          <tr v-for="r in data.by_hotel || []" :key="r.tenant_id"><td>{{ r.hotel_name }}</td><td>{{ r.transactions }}</td><td class="num">{{ money(r.revenue) }}</td></tr>
          <tr v-if="!(data.by_hotel||[]).length"><td colspan="3" class="empty">{{ $t('owner.noData') }}</td></tr>
        </tbody></table></div>
      </div>
    </template>
  </div>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { ownerApi } from '@/api'
import { useTenantCurrency } from '@/utils/currency'
const { moneyAs: money } = useTenantCurrency()
const loading=ref(false); const error=ref(''); const data=ref(null); const days=ref(30)
const maxVal=computed(()=>Math.max(1,...Object.values(data.value?.by_day||{}).map(Number)))
function pct(v){ return Math.max(2,(Number(v)/maxVal.value)*100) }
async function load(){ loading.value=true; error.value=''; try{ data.value=(await ownerApi.revenueAnalytics({days:days.value})).data } catch(e){ error.value=e.response?.data?.message||'Failed to load analytics.' } finally{ loading.value=false } }
onMounted(load)
</script>
<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px}.dash-header{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start}.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}
.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}
.stat-card,.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px}.stat-card{padding:14px;display:flex;gap:12px;align-items:center}.card{padding:18px}
.stat-icon{width:40px;height:40px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center}.stat-icon.revenue{background:#dcfce7;color:#15803d}
.stat-value{display:block;font-weight:700;font-size:1.2rem}.stat-label{display:block;color:#64748b;font-size:.82rem}
.card-title{margin:0 0 14px;font-size:1rem;display:flex;gap:8px;align-items:center}.input{border:1px solid #d1d5db;border-radius:8px;padding:9px 12px;background:#fff}
.bars{display:flex;flex-direction:column;gap:8px}.bar-row{display:grid;grid-template-columns:52px 1fr 110px;gap:10px;align-items:center;font-size:.82rem}.bar-track{background:#eef2f7;border-radius:999px;height:10px;overflow:hidden}.bar-fill{background:#2563eb;height:100%;border-radius:999px}.bar-label{color:#64748b}.bar-value{text-align:right}
.rows{display:flex;flex-direction:column;gap:10px}.kv{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #eef2f7}
.table-scroll{overflow:auto}.table{width:100%;border-collapse:collapse}.table th,.table td{padding:10px 12px;border-bottom:1px solid #eef2f7;text-align:left;font-size:.9rem}.num{text-align:right}
.empty{text-align:center;color:#64748b;padding:24px}.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}
.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
</style>
