<template>
  <div class="owner-page">
    <div class="dash-header">
      <div>
        <h1>{{ $t('owner.listedProperties') }}</h1>
        <p class="muted">{{ $t('owner.listedPropertiesSubtitle') }}</p>
      </div>
      <button class="btn btn-primary" @click="showAdd = true"><i class="fas fa-plus"></i> {{ $t('owner.addProperty') }}</button>
    </div>

    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>

    <template v-else-if="data">
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-building"></i></div><div><span class="stat-value">{{ data.properties_subscribed ?? 0 }}</span><span class="stat-label">{{ $t('owner.propertiesSubscribed') }}</span></div></div>
        <div class="stat-card"><div class="stat-icon trial"><i class="fas fa-hourglass-half"></i></div><div><span class="stat-value">{{ data.properties_on_trial ?? 0 }}</span><span class="stat-label">{{ $t('owner.propertiesOnTrial') }}</span></div></div>
        <div class="stat-card"><div class="stat-icon request"><i class="fas fa-inbox"></i></div><div><span class="stat-value">{{ data.properties_on_request ?? 0 }}</span><span class="stat-label">{{ $t('owner.propertiesOnRequest') }}</span></div></div>
        <div class="stat-card"><div class="stat-icon revenue"><i class="fas fa-sack-dollar"></i></div><div><span class="stat-value">{{ curCode() }} {{ (data.revenue_total || 0).toLocaleString() }}</span><span class="stat-label">{{ $t('owner.revenueSummary') }}</span></div></div>
      </div>

      <div class="card">
        <div class="card-head-row">
          <h2 class="card-title"><i class="fas fa-building"></i> {{ $t('owner.listedProperties') }}</h2>
          <div class="filters">
            <input v-model.trim="q" class="input" :placeholder="$t('common.search')" />
            <select v-model="status" class="input">
              <option value="">{{ $t('owner.allStatuses') }}</option>
              <option value="active">{{ $t('superadmin.statusActive') }}</option>
              <option value="pending">{{ $t('superadmin.statusPending') }}</option>
              <option value="suspended">{{ $t('superadmin.statusSuspended') }}</option>
            </select>
            <select v-model="plan" class="input">
              <option value="">{{ $t('owner.allPlans') }}</option>
              <option v-for="p in planOptions" :key="p" :value="p">{{ p }}</option>
            </select>
            <select v-model="region" class="input">
              <option value="">{{ $t('owner.allRegions') }}</option>
              <option v-for="r in regionOptions" :key="r" :value="r">{{ r }}</option>
            </select>
            <select v-model="type" class="input">
              <option value="">{{ $t('owner.allTypes') }}</option>
              <option value="hotel">Hotel</option>
              <option value="restaurant">Restaurant</option>
              <option value="night_club">Night Club</option>
            </select>
            <select v-model="sortBy" class="input">
              <option value="name">{{ $t('owner.sortBy') }}: {{ $t('owner.alphabet') }}</option>
              <option value="type">{{ $t('owner.sortBy') }}: {{ $t('owner.type') }}</option>
              <option value="region">{{ $t('owner.sortBy') }}: {{ $t('owner.region') }}</option>
              <option value="plan">{{ $t('owner.sortBy') }}: {{ $t('owner.plan') }}</option>
              <option value="status">{{ $t('owner.sortBy') }}: {{ $t('owner.status') }}</option>
            </select>
          </div>
        </div>
        <div class="table-scroll">
          <table class="table">
            <thead>
              <tr>
                <th>{{ $t('owner.hotel') }}</th>
                <th>{{ $t('owner.propertyCode') }}</th>
                <th>{{ $t('owner.propertyType') }}</th>
                <th>{{ $t('owner.location') }}</th>
                <th>{{ $t('owner.subscriptionPackage') }}</th>
                <th>{{ $t('owner.subscriptionDates') }}</th>
                <th>{{ $t('owner.cloudStorage') }}</th>
                <th>{{ $t('owner.status') }}</th>
                <th>{{ $t('owner.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="h in filtered" :key="h.tenant_id">
                <td><router-link class="hotel-link" :to="{ name: 'owner-hotel-detail', params: { id: h.tenant_id } }">{{ h.hotel_name }}</router-link></td>
                <td class="mono">{{ h.tenant_code || '—' }}</td>
                <td>{{ h.property_type || 'Hotel' }}</td>
                <td>{{ [h.city, h.region, h.country].filter(Boolean).join(', ') || '—' }}</td>
                <td>{{ h.subscription_plan || '—' }}</td>
                <td>{{ formatRange(h.created_at, h.subscription_renewal_at || h.trial_ends_at) }}</td>
                <td>{{ h.cloud_storage_consumed || '—' }}</td>
                <td><span class="badge" :class="statusBadge(h.status)">{{ humanizeValue(h.status) }}</span></td>
                <td><button class="btn btn-sm btn-secondary" @click="openPanel(h)"><i class="fas fa-arrow-up-right-from-square"></i> {{ $t('owner.viewPanel') }}</button></td>
              </tr>
              <tr v-if="!filtered.length"><td colspan="9" class="empty">{{ $t('owner.noHotels') }}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <div v-if="showAdd" class="modal-backdrop" @click.self="showAdd=false">
      <div class="modal card">
        <div class="modal-head"><h2>{{ $t('owner.addProperty') }}</h2><button class="icon-btn" @click="showAdd=false"><i class="fas fa-times"></i></button></div>
        <form class="form-grid" @submit.prevent="createProperty">
          <label><span>{{ $t('owner.hotel') }}</span><input v-model.trim="form.hotel_name" class="input" required /></label>
          <label><span>{{ $t('owner.propertyType') }}</span>
            <select v-model="form.property_type" class="input"><option value="hotel">Hotel</option><option value="restaurant">Restaurant</option><option value="night_club">Night Club</option></select>
          </label>
          <label><span>{{ $t('owner.contactPerson') }}</span><input v-model.trim="form.contact_person" class="input" /></label>
          <label><span>{{ $t('owner.email') }}</span><input v-model.trim="form.email" type="email" class="input" /></label>
          <label><span>{{ $t('owner.phone') }}</span><input v-model.trim="form.phone" class="input" /></label>
          <label><span>{{ $t('owner.subscriptionPlan') }}</span><input v-model.trim="form.subscription_plan" class="input" placeholder="trial / starter / growth / enterprise" /></label>
          <div class="address-block">
            <button type="button" class="btn btn-secondary btn-sm" @click="showAddress = !showAddress"><i class="fas" :class="showAddress ? 'fa-chevron-up':'fa-location-dot'"></i> {{ showAddress ? 'Hide address details' : 'Add address details (optional)' }}</button>
            <div v-if="showAddress" class="address-grid">
              <label><span>Address</span><input v-model.trim="form.address" class="input" /></label>
              <label><span>City</span><input v-model.trim="form.city" class="input" /></label>
              <label><span>{{ $t('owner.region') || 'Region' }}</span><input v-model.trim="form.region" class="input" /></label>
              <label><span>District</span><input v-model.trim="form.district" class="input" /></label>
              <label><span>Country</span><input v-model.trim="form.country" class="input" /></label>
              <label><span>Postal Address</span><input v-model.trim="form.postal_address" class="input" /></label>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" @click="showAdd=false">{{ $t('common.cancel') }}</button>
            <button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? $t('common.saving') : $t('common.save') }}</button>
          </div>
        </form>
        <p v-if="formError" class="alert alert-error" style="margin-top:10px">{{ formError }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useRouter } from 'vue-router'
import { ownerApi } from '@/api'
import { useTenantCurrency } from '@/utils/currency'
import { setOwnerHotel } from '@/utils/ownerView'

const { curCode } = useTenantCurrency()
const router = useRouter()
const data = ref(null)
const loading = ref(false)
const error = ref('')
const q = ref('')
const status = ref('')
const plan = ref('')
const region = ref('')
const type = ref('')
const sortBy = ref('name')
const showAdd = ref(false)
const saving = ref(false)
const formError = ref('')
const showAddress = ref(false)
const form = ref({ hotel_name:'', property_type:'hotel', contact_person:'', email:'', phone:'', city:'', region:'', country:'', address:'', district:'', postal_address:'', subscription_plan:'trial' })

const planOptions = computed(() => [...new Set((data.value?.hotels||[]).map(h=>h.subscription_plan).filter(Boolean))].sort())
const regionOptions = computed(() => [...new Set((data.value?.hotels||[]).map(h=>h.region||h.city).filter(Boolean))].sort())

const filtered = computed(() => {
  let rows = data.value?.hotels || []
  if (status.value) rows = rows.filter(h => h.status === status.value)
  if (plan.value) rows = rows.filter(h => h.subscription_plan === plan.value)
  if (region.value) rows = rows.filter(h => (h.region || h.city) === region.value)
  if (type.value) rows = rows.filter(h => (h.property_type || 'hotel') === type.value)
  const term = q.value.toLowerCase()
  if (term) rows = rows.filter(h => JSON.stringify([h.hotel_name,h.tenant_code,h.city,h.region,h.country,h.subscription_plan,h.property_type]).toLowerCase().includes(term))
  rows = [...rows].sort((a,b) => {
    const key = {name:a.hotel_name, type:a.property_type||'hotel', region:a.region||a.city||'', plan:a.subscription_plan||'', status:a.status||''}[sortBy.value] || a.hotel_name || ''
    const keyb = {name:b.hotel_name, type:b.property_type||'hotel', region:b.region||b.city||'', plan:b.subscription_plan||'', status:b.status||''}[sortBy.value] || b.hotel_name || ''
    return String(key).localeCompare(String(keyb))
  })
  return rows
})

function statusBadge(status) {
  const map = { active:'badge-green', pending:'badge-yellow', suspended:'badge-red', cancelled:'badge-gray' }
  return map[status] || 'badge-gray'
}
function formatDate(v){ if(!v) return '—'; const d=new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(); }
function formatRange(a,b){ const s=formatDate(a); const e=formatDate(b); return s==='—'&&e==='—' ? '—' : `${s} - ${e}`; }
function openPanel(hotel) {
  setOwnerHotel(hotel.tenant_id, hotel.hotel_name, hotel.features ?? null)
  router.push('/app/overview')
}
async function load() {
  loading.value = true; error.value = ''
  try { data.value = (await ownerApi.dashboard()).data } catch (err) { error.value = err.response?.data?.message || 'Failed to load properties.' }
  finally { loading.value = false }
}
async function createProperty() {
  saving.value = true; formError.value = ''
  try {
    await ownerApi.createHotel(form.value)
    showAdd.value = false
    form.value = { hotel_name:'', property_type:'hotel', contact_person:'', email:'', phone:'', city:'', region:'', country:'', address:'', district:'', postal_address:'', subscription_plan:'trial' }; showAddress.value=false
    await load()
  } catch (err) {
    formError.value = err.response?.data?.message || 'Failed to create property.'
  } finally { saving.value = false }
}
onMounted(load)
</script>

<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px}
.dash-header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;flex-wrap:wrap}
.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}
.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
.stat-card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:14px;display:flex;gap:12px;align-items:center}
.stat-icon{width:40px;height:40px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center}
.stat-icon.trial{background:#fef3c7;color:#b45309}.stat-icon.request{background:#f3e8ff;color:#7c3aed}.stat-icon.revenue{background:#dcfce7;color:#15803d}
.stat-value{display:block;font-weight:700;font-size:1.2rem}.stat-label{display:block;color:#64748b;font-size:.82rem}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px}
.card-head-row{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:12px;flex-wrap:wrap}
.card-title{margin:0;font-size:1rem;display:flex;gap:8px;align-items:center}
.filters{display:flex;gap:8px;flex-wrap:wrap}
.input{border:1px solid #d1d5db;border-radius:8px;padding:9px 12px;background:#fff}
.table-scroll{overflow:auto}.table{width:100%;border-collapse:collapse}
.table th,.table td{padding:10px 12px;border-bottom:1px solid #eef2f7;text-align:left;font-size:.9rem;vertical-align:top}
.num{text-align:right}.mono{font-family:ui-monospace,monospace}
.hotel-link{color:#2563eb;text-decoration:none;font-weight:600}
.badge{display:inline-block;padding:3px 8px;border-radius:999px;font-size:.75rem;font-weight:700;text-transform:capitalize}
.badge-green{background:#dcfce7;color:#166534}.badge-yellow{background:#fef3c7;color:#92400e}.badge-red{background:#fee2e2;color:#991b1b}.badge-gray{background:#f1f5f9;color:#475569}
.btn{border:none;border-radius:8px;padding:9px 14px;cursor:pointer;font-weight:600}.btn-sm{padding:6px 10px;font-size:.8rem}
.btn-primary{background:#2563eb;color:#fff}.btn-secondary{background:#eef2ff;color:#3730a3}
.empty{text-align:center;color:#64748b;padding:24px}
.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}
.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:20px;z-index:60}
.modal{max-width:860px;width:100%;max-height:90vh;overflow:auto}
.modal-head{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:14px}
.modal-head h2{margin:0}
.icon-btn{border:none;background:#f1f5f9;width:36px;height:36px;border-radius:8px;cursor:pointer}
.form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.form-grid label{display:flex;flex-direction:column;gap:6px;font-size:.9rem;color:#334155}
.modal-actions{display:flex;justify-content:flex-end;gap:10px;grid-column:1/-1;margin-top:6px}
.address-block{grid-column:1/-1;display:flex;flex-direction:column;gap:10px;padding:10px 0}
.address-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
</style>
