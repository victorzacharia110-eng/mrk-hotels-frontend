<template>
  <div class="owner-page">
    <div class="dash-header"><div><h1>{{ $t('owner.paymentsManagement') }}</h1><p class="muted">{{ $t('owner.paymentsSubtitle') }}</p></div></div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>
    <div v-else class="card">
      <div class="card-head-row">
        <h2 class="card-title"><i class="fas fa-money-check-dollar"></i> {{ $t('owner.paymentsManagement') }}</h2>
        <input v-model.trim="q" class="input" :placeholder="$t('common.search')" />
      </div>
      <div class="table-scroll">
        <table class="table">
          <thead><tr><th>{{ $t('common.date') || 'Date' }}</th><th>{{ $t('owner.hotel') }}</th><th>{{ $t('owner.amount') || 'Amount' }}</th><th>{{ $t('owner.method') || 'Method' }}</th><th>{{ $t('owner.status') }}</th><th>{{ $t('owner.reference') || 'Reference' }}</th></tr></thead>
          <tbody>
            <tr v-for="p in filtered" :key="p.id">
              <td>{{ fmt(p.created_at) }}</td>
              <td>{{ p.hotel_name || p.tenant_id }}</td>
              <td>{{ Number(p.amount||0).toLocaleString() }}</td>
              <td>{{ humanizeValue(p.payment_method || '—') }}</td>
              <td><span class="badge" :class="badge(p.payment_status)">{{ humanizeValue(p.payment_status || '—') }}</span></td>
              <td class="mono">{{ p.transaction_reference || '—' }}</td>
            </tr>
            <tr v-if="!filtered.length"><td colspan="6" class="empty">{{ $t('owner.noData') }}</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { ownerApi } from '@/api'
const loading=ref(false); const error=ref(''); const rows=ref([]); const q=ref('')
const filtered=computed(()=>{ const t=q.value.toLowerCase(); if(!t) return rows.value; return rows.value.filter(r=>JSON.stringify(r).toLowerCase().includes(t)) })
function fmt(v){ if(!v) return '—'; const d=new Date(v); return Number.isNaN(d.getTime())?'—':d.toLocaleString() }
function badge(s){ return ({paid:'badge-green',completed:'badge-green',pending:'badge-yellow',failed:'badge-red',cancelled:'badge-gray'})[String(s||'').toLowerCase()]||'badge-gray' }
onMounted(async()=>{ loading.value=true; try{ rows.value=(await ownerApi.payments()).data.payments||[] } catch(e){ error.value=e.response?.data?.message||'Failed to load payments.' } finally{ loading.value=false } })
</script>
<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px}.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px}.card-head-row{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.card-title{margin:0;display:flex;gap:8px;align-items:center}.input{border:1px solid #d1d5db;border-radius:8px;padding:9px 12px;background:#fff}
.table-scroll{overflow:auto}.table{width:100%;border-collapse:collapse}.table th,.table td{padding:10px 12px;border-bottom:1px solid #eef2f7;text-align:left;font-size:.9rem}
.badge{display:inline-block;padding:3px 8px;border-radius:999px;font-size:.75rem;font-weight:700;text-transform:capitalize}.badge-green{background:#dcfce7;color:#166534}.badge-yellow{background:#fef3c7;color:#92400e}.badge-red{background:#fee2e2;color:#991b1b}.badge-gray{background:#f1f5f9;color:#475569}
.empty{text-align:center;color:#64748b;padding:24px}.mono{font-family:ui-monospace,monospace}
.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
</style>
