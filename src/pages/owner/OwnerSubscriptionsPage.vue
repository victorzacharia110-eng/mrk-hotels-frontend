<template>
  <div class="owner-page">
    <div class="dash-header">
      <div>
        <h1>{{ $t('owner.subscriptions') }}</h1>
        <p class="muted">{{ $t('owner.subscriptionsSubtitle') }}</p>
      </div>
    </div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>
    <template v-else-if="data">
      <div class="stats-grid">
        <div class="stat-card" v-for="card in cards" :key="card.label"><div class="stat-icon"><i :class="card.icon"></i></div><div><span class="stat-value">{{ card.value }}</span><span class="stat-label">{{ card.label }}</span></div></div>
      </div>

      <div class="card">
        <div class="card-head-row">
          <h2 class="card-title"><i class="fas fa-repeat"></i> {{ $t('owner.subscriptions') }}</h2>
          <div class="filters">
            <input v-model.trim="q" class="input" :placeholder="$t('common.search')" />
            <select v-model="status" class="input"><option value="">{{ $t('owner.allStatuses') }}</option><option value="active">Active</option><option value="trial">Trial</option><option value="past_due">Past due</option><option value="cancelled">Cancelled</option><option value="pending">Pending</option></select>
            <select v-model="plan" class="input"><option value="">{{ $t('owner.allPlans') }}</option><option v-for="p in plans" :key="p" :value="p">{{ p }}</option></select>
          </div>
        </div>
        <div class="table-scroll">
          <table class="table">
            <thead><tr><th>{{ $t('owner.hotel') }}</th><th>{{ $t('owner.plan') }}</th><th>{{ $t('owner.status') }}</th><th>{{ $t('owner.subscriptionDates') }}</th><th>{{ $t('owner.nextBilling') }}</th><th>{{ $t('owner.actions') }}</th></tr></thead>
            <tbody>
              <tr v-for="r in filtered" :key="r.tenant_id">
                <td><router-link class="hotel-link" :to="{name:'owner-hotel-detail', params:{id:r.tenant_id}}">{{ r.hotel_name }}</router-link></td>
                <td>{{ r.subscription_plan || '—' }}</td>
                <td><span class="badge" :class="badge(r.subscription_status || r.status)">{{ humanizeValue(r.subscription_status || r.status) }}</span></td>
                <td>{{ range(r.created_at, r.subscription_renewal_at || r.trial_ends_at) }}</td>
                <td>{{ fmt(r.subscription_renewal_at || r.trial_ends_at) }}</td>
                <td><button class="btn btn-sm btn-secondary" @click="openManage(r)">{{ $t('common.manage') || 'Manage' }}</button></td>
              </tr>
              <tr v-if="!filtered.length"><td colspan="6" class="empty">{{ $t('owner.noData') }}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <div v-if="manage" class="modal-backdrop" @click.self="manage=null">
      <div class="modal card">
        <div class="modal-head"><h2>{{ manage.hotel_name }}</h2><button class="icon-btn" @click="manage=null"><i class="fas fa-times"></i></button></div>
        <form class="form-grid" @submit.prevent="saveManage">
          <label><span>{{ $t('owner.subscriptionPlan') }}</span><input v-model.trim="manageForm.subscription_plan" class="input" /></label>
          <label><span>{{ $t('owner.status') }}</span>
            <select v-model="manageForm.subscription_status" class="input"><option value="trial">trial</option><option value="active">active</option><option value="past_due">past_due</option><option value="cancelled">cancelled</option></select>
          </label>
          <label><span>{{ $t('owner.extendTrialDays') }}</span><input v-model.number="manageForm.extend_trial_days" type="number" min="1" class="input" placeholder="30" /></label>
          <label><span>{{ $t('owner.nextBilling') }}</span><input v-model="manageForm.subscription_renewal_at" type="date" class="input" /></label>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" @click="manage=null">{{ $t('common.cancel') }}</button>
            <button class="btn btn-primary" :disabled="saving">{{ saving ? $t('common.saving') : $t('common.save') }}</button>
          </div>
        </form>
        <p v-if="saveError" class="alert alert-error" style="margin-top:10px">{{ saveError }}</p>
      </div>
    </div>
  </div>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { ownerApi } from '@/api'
const loading=ref(false); const error=ref(''); const data=ref(null); const q=ref(''); const status=ref(''); const plan=ref('')
const manage=ref(null); const manageForm=ref({}); const saving=ref(false); const saveError=ref('')
const cards=computed(()=>{ const s=data.value?.summary||{}; return [
  {label:'Total Subscriptions', value:s.total||0, icon:'fas fa-layer-group'},
  {label:'Active Subscriptions', value:s.active||0, icon:'fas fa-check-circle'},
  {label:'Trial Subscriptions', value:s.trial||0, icon:'fas fa-hourglass-half'},
  {label:'Pending', value:s.pending||0, icon:'fas fa-clock'},
  {label:'Past due', value:s.past_due||0, icon:'fas fa-exclamation-circle'},
  {label:'Cancelled', value:s.cancelled||0, icon:'fas fa-ban'},
  {label:'Expired', value:s.expired||0, icon:'fas fa-calendar-xmark'},
]})
const plans=computed(()=>[...new Set((data.value?.subscriptions||[]).map(r=>r.subscription_plan).filter(Boolean))].sort())
const filtered=computed(()=>{ let rows=data.value?.subscriptions||[]; if(status.value) rows=rows.filter(r=>(r.subscription_status||r.status)===status.value); if(plan.value) rows=rows.filter(r=>r.subscription_plan===plan.value); const t=q.value.toLowerCase(); if(t) rows=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(t)); return rows })
function fmt(v){ if(!v) return '—'; const d=new Date(v); return Number.isNaN(d.getTime())?'—':d.toLocaleDateString() }
function range(a,b){ const s=fmt(a),e=fmt(b); return s==='—'&&e==='—'?'—':`${s} - ${e}` }
function badge(s){ return ({active:'badge-green',trial:'badge-yellow',pending:'badge-yellow',past_due:'badge-red',cancelled:'badge-gray',suspended:'badge-red'})[s]||'badge-gray' }
function openManage(r){ manage.value=r; manageForm.value={ subscription_plan:r.subscription_plan||'', subscription_status:r.subscription_status||'trial', extend_trial_days:null, subscription_renewal_at:r.subscription_renewal_at||'' }; saveError.value='' }
async function load(){ loading.value=true; error.value=''; try{ data.value=(await ownerApi.subscriptions()).data } catch(e){ error.value=e.response?.data?.message||'Failed to load subscriptions.' } finally{ loading.value=false } }
async function saveManage(){ saving.value=true; saveError.value=''; try{ const payload={...manageForm.value}; if(!payload.extend_trial_days) delete payload.extend_trial_days; if(!payload.subscription_renewal_at) delete payload.subscription_renewal_at; await ownerApi.updateHotel(manage.value.tenant_id,payload); manage.value=null; await load() } catch(e){ saveError.value=e.response?.data?.message||'Failed to update subscription.' } finally{ saving.value=false } }
onMounted(load)
</script>
<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px}.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}
.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.stat-card,.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px}.stat-card{padding:14px;display:flex;gap:12px;align-items:center}.card{padding:18px}
.stat-icon{width:40px;height:40px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center}
.stat-value{display:block;font-weight:700;font-size:1.2rem}.stat-label{display:block;color:#64748b;font-size:.82rem}
.card-head-row{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}.card-title{margin:0;display:flex;gap:8px;align-items:center}
.filters{display:flex;gap:8px;flex-wrap:wrap}.input{border:1px solid #d1d5db;border-radius:8px;padding:9px 12px;background:#fff}
.table-scroll{overflow:auto}.table{width:100%;border-collapse:collapse}.table th,.table td{padding:10px 12px;border-bottom:1px solid #eef2f7;text-align:left;font-size:.9rem}
.hotel-link{color:#2563eb;text-decoration:none;font-weight:600}
.badge{display:inline-block;padding:3px 8px;border-radius:999px;font-size:.75rem;font-weight:700;text-transform:capitalize}.badge-green{background:#dcfce7;color:#166534}.badge-yellow{background:#fef3c7;color:#92400e}.badge-red{background:#fee2e2;color:#991b1b}.badge-gray{background:#f1f5f9;color:#475569}
.btn{border:none;border-radius:8px;padding:8px 12px;cursor:pointer;font-weight:600}.btn-sm{padding:6px 10px;font-size:.8rem}.btn-primary{background:#2563eb;color:#fff}.btn-secondary{background:#eef2ff;color:#3730a3}
.empty{text-align:center;color:#64748b;padding:24px}.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}
.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
.modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:20px;z-index:60}.modal{max-width:760px;width:100%}
.modal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}.icon-btn{border:none;background:#f1f5f9;width:36px;height:36px;border-radius:8px;cursor:pointer}
.form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.form-grid label{display:flex;flex-direction:column;gap:6px}.modal-actions{display:flex;justify-content:flex-end;gap:10px;grid-column:1/-1}
</style>
