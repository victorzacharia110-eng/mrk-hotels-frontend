<!--
  Owner property detail (route: /owner/hotels/:id).
  PDF-driven profile with tabs: Property Profile, Subscriptions, Affiliated Integrations,
  Business Licences, Revenue & Expenses. Read/manage view is constrained by superadmin-enabled modules.
-->
<template>
  <div>
    <router-link :to="{ name: 'owner-properties' }" class="back-link">
      <i class="fas fa-arrow-left"></i> {{ $t('owner.listedProperties') }}
    </router-link>

    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>

    <template v-else-if="hotel">
      <div class="card detail-head">
        <div>
          <h1>{{ hotel.hotel_name }}</h1>
          <p class="muted">{{ [hotel.city, hotel.country].filter(Boolean).join(', ') || '—' }}</p>
          <p class="muted">{{ [hotel.address, hotel.phone, hotel.email].filter(Boolean).join(' · ') || '—' }}</p>
        </div>
        <div class="head-badges">
          <span class="badge" :class="statusBadge(hotel.status)">{{ humanizeValue(hotel.status) }}</span>
          <span class="badge badge-blue">{{ hotel.subscription_plan || '—' }}</span>
          <button class="btn btn-secondary btn-sm" @click="startEdit"><i class="fas fa-pen"></i> {{ $t('common.edit') }}</button>
        </div>
      </div>

      <div class="tabs card">
        <button v-for="tab in tabs" :key="tab.key" class="tab" :class="{active: activeTab===tab.key}" @click="activeTab=tab.key">{{ tab.label }}</button>
      </div>

      <div v-if="activeTab==='profile'" class="card">
        <h2 class="card-title">{{ $t('owner.propertyProfile') }}</h2>
        <div class="detail-grid">
          <div class="field"><span class="label">{{ $t('owner.hotel') }}</span><strong>{{ hotel.hotel_name || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.propertyCode') }}</span><strong class="mono">{{ hotel.tenant_code || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.propertyType') }}</span><strong>{{ hotel.property_type || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.location') }}</span><strong>{{ [hotel.address, hotel.city, hotel.region, hotel.country].filter(Boolean).join(', ') || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.contactPerson') }}</span><strong>{{ hotel.contact_person || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('superadmin.tin') }}</span><strong>{{ hotel.tin || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('superadmin.vrn') }}</span><strong>{{ hotel.vrn || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.businessRegistration') || 'Business Registration' }}</span><strong>{{ hotel.business_registration_number || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.email') }}</span><strong>{{ hotel.email || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.phone') }}</span><strong>{{ hotel.phone || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.rooms') }}</span><strong>{{ hotel.rooms ?? hotel.total_rooms_declared ?? '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.status') }}</span><strong>{{ humanizeValue(hotel.status || '—') }}</strong></div>
        </div>
      </div>

      <div v-else-if="activeTab==='subscriptions'" class="card">
        <div class="card-head-row"><h2 class="card-title">{{ $t('owner.subscriptionsTab') }}</h2></div>
        <div class="detail-grid">
          <div class="field"><span class="label">{{ $t('owner.subscriptionPlan') }}</span><strong>{{ hotel.subscription_plan || '—' }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.status') }}</span><strong>{{ humanizeValue(hotel.subscription_status || hotel.status || '—') }}</strong></div>
          <div class="field"><span class="label">{{ $t('superadmin.trialEnds') }}</span><strong>{{ formatDate(hotel.trial_ends_at) }}</strong></div>
          <div class="field"><span class="label">{{ $t('owner.subscriptionDates') }}</span><strong>{{ formatRange(hotel.created_at, hotel.subscription_renewal_at || hotel.trial_ends_at) }}</strong></div>
        </div>
        <form class="sub-form" @submit.prevent="saveSubscription">
          <label><span>{{ $t('owner.subscriptionPlan') }}</span><input v-model.trim="subForm.subscription_plan" class="input" /></label>
          <label><span>{{ $t('owner.status') }}</span>
            <select v-model="subForm.subscription_status" class="input"><option value="trial">trial</option><option value="active">active</option><option value="past_due">past_due</option><option value="cancelled">cancelled</option></select>
          </label>
          <label><span>{{ $t('owner.extendTrialDays') }}</span><input v-model.number="subForm.extend_trial_days" type="number" min="1" class="input" /></label>
          <label><span>{{ $t('owner.nextBilling') }}</span><input v-model="subForm.subscription_renewal_at" type="date" class="input" /></label>
          <div class="sub-actions"><button class="btn btn-primary" :disabled="saving">{{ saving ? $t('common.saving') : $t('common.save') }}</button></div>
        </form>
        <p v-if="saveError" class="alert alert-error" style="margin-top:10px">{{ saveError }}</p>
      </div>

      <div v-else-if="activeTab==='integrations'" class="card">
        <div class="card-head-row"><h2 class="card-title">{{ $t('owner.affiliatedIntegrations') }}</h2></div>
        <form class="sub-form" @submit.prevent="saveIntegration">
          <label><span>Name</span><input v-model.trim="integrationForm.name" class="input" required /></label>
          <label><span>Provider</span><input v-model.trim="integrationForm.provider" class="input" /></label>
          <label><span>Status</span><select v-model="integrationForm.status" class="input"><option value="active">active</option><option value="inactive">inactive</option></select></label>
          <label><span>Notes</span><input v-model.trim="integrationForm.notes" class="input" /></label>
          <div class="sub-actions"><button class="btn btn-primary" :disabled="saving">{{ integrationForm.id ? $t('common.update') : $t('common.add') }}</button><button v-if="integrationForm.id" type="button" class="btn btn-secondary" @click="resetIntegration">Cancel</button></div>
        </form>
        <div class="table-scroll" style="margin-top:14px"><table class="table"><thead><tr><th>Name</th><th>Provider</th><th>Status</th><th>Notes</th><th>{{ $t('owner.actions') }}</th></tr></thead><tbody>
          <tr v-for="r in integrations" :key="r.id"><td>{{ r.name }}</td><td>{{ humanizeValue(r.provider || '—') }}</td><td>{{ humanizeValue(r.status || '—') }}</td><td>{{ r.notes || '—' }}</td><td class="actions"><button class="btn btn-sm btn-secondary" @click="editIntegration(r)">Edit</button><button class="btn btn-sm btn-danger" @click="removeIntegration(r)">Delete</button></td></tr>
          <tr v-if="!integrations.length"><td colspan="5" class="empty">{{ $t('owner.noData') }}</td></tr>
        </tbody></table></div>
      </div>

      <div v-else-if="activeTab==='licenses'" class="card">
        <div class="card-head-row"><h2 class="card-title">{{ $t('owner.businessLicences') }}</h2></div>
        <form class="sub-form" @submit.prevent="saveLicense">
          <label><span>Name</span><input v-model.trim="licenseForm.name" class="input" required /></label>
          <label><span>License number</span><input v-model.trim="licenseForm.license_number" class="input" /></label>
          <label><span>Issuer</span><input v-model.trim="licenseForm.issuer" class="input" /></label>
          <label><span>Issued</span><input v-model="licenseForm.issued_at" type="date" class="input" /></label>
          <label><span>Expires</span><input v-model="licenseForm.expires_at" type="date" class="input" /></label>
          <label><span>Status</span><select v-model="licenseForm.status" class="input"><option value="active">active</option><option value="expired">expired</option><option value="pending">pending</option></select></label>
          <div class="sub-actions"><button class="btn btn-primary" :disabled="saving">{{ licenseForm.id ? $t('common.update') : $t('common.add') }}</button><button v-if="licenseForm.id" type="button" class="btn btn-secondary" @click="resetLicense">Cancel</button></div>
        </form>
        <div class="table-scroll" style="margin-top:14px"><table class="table"><thead><tr><th>Name</th><th>Number</th><th>Issuer</th><th>Expires</th><th>Status</th><th>{{ $t('owner.actions') }}</th></tr></thead><tbody>
          <tr v-for="r in licenses" :key="r.id"><td>{{ r.name }}</td><td>{{ r.license_number || '—' }}</td><td>{{ r.issuer || '—' }}</td><td>{{ formatDate(r.expires_at) }}</td><td>{{ humanizeValue(r.status || '—') }}</td><td class="actions"><button class="btn btn-sm btn-secondary" @click="editLicense(r)">Edit</button><button class="btn btn-sm btn-danger" @click="removeLicense(r)">Delete</button></td></tr>
          <tr v-if="!licenses.length"><td colspan="6" class="empty">{{ $t('owner.noData') }}</td></tr>
        </tbody></table></div>
      </div>

      <div v-else-if="activeTab==='revenue'" class="card">
        <h2 class="card-title">{{ $t('owner.revenueExpenses') }}</h2>
        <div class="stats-grid">
          <div class="stat-card"><div class="stat-icon revenue"><i class="fas fa-dollar-sign"></i></div><div><span class="stat-value">{{ curCode() }} {{ (hotel.revenue_30_days || 0).toLocaleString() }}</span><span class="stat-label">{{ $t('owner.revenue30d') }}</span></div></div>
          <div class="stat-card"><div class="stat-icon total"><i class="fas fa-sack-dollar"></i></div><div><span class="stat-value">{{ curCode() }} {{ (hotel.revenue_total || 0).toLocaleString() }}</span><span class="stat-label">{{ $t('owner.revenueTotal') }}</span></div></div>
          <div class="stat-card"><div class="stat-icon"><i class="fas fa-plus-circle"></i></div><div><span class="stat-value">{{ curCode() }} {{ Number(revenueSummary.revenue||0).toLocaleString() }}</span><span class="stat-label">Manual revenue</span></div></div>
          <div class="stat-card"><div class="stat-icon" style="background:#fee2e2;color:#b91c1c"><i class="fas fa-minus-circle"></i></div><div><span class="stat-value">{{ curCode() }} {{ Number(revenueSummary.expenses||0).toLocaleString() }}</span><span class="stat-label">Manual expenses</span></div></div>
        </div>
        <form class="sub-form" @submit.prevent="saveEntry">
          <label><span>Type</span><select v-model="entryForm.type" class="input"><option value="revenue">revenue</option><option value="expense">expense</option></select></label>
          <label><span>Category</span><input v-model.trim="entryForm.category" class="input" /></label>
          <label><span>Description</span><input v-model.trim="entryForm.description" class="input" /></label>
          <label><span>Amount</span><input v-model.number="entryForm.amount" type="number" min="0" step="0.01" class="input" required /></label>
          <label><span>Date</span><input v-model="entryForm.occurred_on" type="date" class="input" /></label>
          <label><span>Reference</span><input v-model.trim="entryForm.reference" class="input" /></label>
          <div class="sub-actions"><button class="btn btn-primary" :disabled="saving">{{ entryForm.id ? $t('common.update') : $t('common.add') }}</button><button v-if="entryForm.id" type="button" class="btn btn-secondary" @click="resetEntry">Cancel</button></div>
        </form>
        <h3 class="subhead">{{ $t('owner.revenueExpenses') }}</h3>
        <div class="table-scroll"><table class="table"><thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Description</th><th class="num">Amount</th><th>{{ $t('owner.actions') }}</th></tr></thead><tbody>
          <tr v-for="r in entries" :key="r.id"><td>{{ formatDate(r.occurred_on) }}</td><td>{{ humanizeValue(r.type) }}</td><td>{{ humanizeValue(r.category || '—') }}</td><td>{{ r.description || '—' }}</td><td class="num">{{ curCode() }} {{ Number(r.amount||0).toLocaleString() }}</td><td class="actions"><button class="btn btn-sm btn-secondary" @click="editEntry(r)">Edit</button><button class="btn btn-sm btn-danger" @click="removeEntry(r)">Delete</button></td></tr>
          <tr v-if="!entries.length"><td colspan="6" class="empty">{{ $t('owner.noData') }}</td></tr>
        </tbody></table></div>
      </div>
    </template>

    <div v-if="editing" class="modal-backdrop" @click.self="editing=false">
      <div class="modal card">
        <div class="modal-head"><h2>{{ $t('common.edit') }} - {{ hotel?.hotel_name }}</h2><button class="icon-btn" @click="editing=false"><i class="fas fa-times"></i></button></div>
        <form class="form-grid" @submit.prevent="saveProfile">
          <label><span>{{ $t('owner.hotel') }}</span><input v-model.trim="form.hotel_name" class="input" required /></label>
          <label><span>{{ $t('owner.propertyType') }}</span><select v-model="form.property_type" class="input"><option value="hotel">Hotel</option><option value="restaurant">Restaurant</option><option value="night_club">Night Club</option></select></label>
          <label><span>{{ $t('owner.contactPerson') }}</span><input v-model.trim="form.contact_person" class="input" /></label>
          <label><span>{{ $t('owner.email') }}</span><input v-model.trim="form.email" type="email" class="input" /></label>
          <label><span>{{ $t('owner.phone') }}</span><input v-model.trim="form.phone" class="input" /></label>
          <div class="address-block">
            <button type="button" class="btn btn-secondary btn-sm" @click="showAddress = !showAddress"><i class="fas" :class="showAddress ? 'fa-chevron-up':'fa-location-dot'"></i> {{ showAddress ? 'Hide address details' : 'Add/Edit address details (optional)' }}</button>
            <div v-if="showAddress" class="address-grid">
              <label><span>Address</span><input v-model.trim="form.address" class="input" /></label>
              <label><span>City</span><input v-model.trim="form.city" class="input" /></label>
              <label><span>{{ $t('owner.region') || 'Region' }}</span><input v-model.trim="form.region" class="input" /></label>
              <label><span>District</span><input v-model.trim="form.district" class="input" /></label>
              <label><span>Country</span><input v-model.trim="form.country" class="input" /></label>
              <label><span>Postal Address</span><input v-model.trim="form.postal_address" class="input" /></label>
            </div>
          </div>
          <label><span>TIN</span><input v-model.trim="form.tin" class="input" /></label>
          <label><span>VRN</span><input v-model.trim="form.vrn" class="input" /></label>
          <label><span>Business Registration</span><input v-model.trim="form.business_registration_number" class="input" /></label>
          <label><span>Registration Country</span><input v-model.trim="form.registration_country" class="input" /></label>
          <label><span>Rooms (declared)</span><input v-model.number="form.total_rooms_declared" type="number" min="0" class="input" /></label>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" @click="editing=false">{{ $t('common.cancel') }}</button>
            <button class="btn btn-primary" :disabled="saving">{{ saving ? $t('common.saving') : $t('common.save') }}</button>
          </div>
        </form>
        <p v-if="saveError" class="alert alert-error" style="margin-top:10px">{{ saveError }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { ownerApi } from '@/api'
import { useTenantCurrency } from '@/utils/currency'

const { curCode } = useTenantCurrency()
const route = useRoute()
const { t } = useI18n()
const hotel = ref(null)
const loading = ref(false)
const error = ref('')
const activeTab = ref('profile')
const editing = ref(false)
const saving = ref(false)
const saveError = ref('')
const form = ref({})
const showAddress = ref(false)
const subForm = ref({ subscription_plan:'', subscription_status:'trial', extend_trial_days:null, subscription_renewal_at:'' })
const integrations = ref([])
const licenses = ref([])
const entries = ref([])
const revenueSummary = ref({revenue:0, expenses:0})
const integrationForm = ref({ id:null, name:'', provider:'', status:'active', notes:'' })
const licenseForm = ref({ id:null, name:'', license_number:'', issuer:'', issued_at:'', expires_at:'', status:'active', notes:'' })
const entryForm = ref({ id:null, type:'revenue', category:'', description:'', amount:0, occurred_on:'', reference:'', notes:'' })

const tabs = computed(() => [
  { key:'profile', label:t('owner.propertyProfile') },
  { key:'subscriptions', label:t('owner.subscriptionsTab') },
  { key:'integrations', label:t('owner.affiliatedIntegrations') },
  { key:'licenses', label:t('owner.businessLicences') },
  { key:'revenue', label:t('owner.revenueExpenses') },
])

function statusBadge(status) {
  const map = { active: 'badge-green', pending: 'badge-yellow', suspended: 'badge-red', cancelled: 'badge-gray' }
  return map[status] || 'badge-gray'
}
function formatDate(v){ if(!v) return '—'; const d=new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(); }
function formatRange(a,b){ const s=formatDate(a); const e=formatDate(b); return s==='—'&&e==='—' ? '—' : `${s} - ${e}`; }
function syncForms() {
  const h = hotel.value || {}
  form.value = { hotel_name:h.hotel_name||'', property_type:h.property_type||'hotel', contact_person:h.contact_person||'', email:h.email||'', phone:h.phone||'', address:h.address||'', city:h.city||'', region:h.region||'', district:h.district||'', country:h.country||'', postal_address:h.postal_address||'', tin:h.tin||'', vrn:h.vrn||'', business_registration_number:h.business_registration_number||'', registration_country:h.registration_country||'', total_rooms_declared:h.total_rooms_declared ?? '' }
  subForm.value = { subscription_plan:h.subscription_plan||'', subscription_status:h.subscription_status||'trial', extend_trial_days:null, subscription_renewal_at:h.subscription_renewal_at||'' }
}
function startEdit(){ syncForms(); saveError.value=''; editing.value=true; showAddress.value = !!(form.value.address||form.value.city||form.value.region||form.value.district||form.value.country||form.value.postal_address) }
async function loadHotel(){ loading.value = true; try { hotel.value = (await ownerApi.hotel(route.params.id)).data.hotel; syncForms() } catch (err) { error.value = err.response?.data?.message || 'Failed to load hotel details.' } finally { loading.value = false } }
async function saveProfile(){ saving.value=true; saveError.value=''; try { const payload={...form.value}; if(payload.total_rooms_declared==='') delete payload.total_rooms_declared; await ownerApi.updateHotel(route.params.id, payload); editing.value=false; await loadHotel() } catch(err){ saveError.value=err.response?.data?.message || 'Failed to save property.' } finally { saving.value=false } }
async function saveSubscription(){ saving.value=true; saveError.value=''; try { const payload={...subForm.value}; if(!payload.extend_trial_days) delete payload.extend_trial_days; if(!payload.subscription_renewal_at) delete payload.subscription_renewal_at; await ownerApi.updateHotel(route.params.id, payload); await loadHotel() } catch(err){ saveError.value=err.response?.data?.message || 'Failed to update subscription.' } finally { saving.value=false } }

function resetIntegration(){ integrationForm.value = { id:null, name:'', provider:'', status:'active', notes:'' } }
function editIntegration(r){ integrationForm.value = { id:r.id, name:r.name||'', provider:r.provider||'', status:r.status||'active', notes:r.notes||'' } }
async function loadIntegrations(){ try { integrations.value = (await ownerApi.integrations(route.params.id)).data.integrations || [] } catch(e){ saveError.value = e.response?.data?.message || 'Failed to load integrations.' } }
async function saveIntegration(){ saving.value=true; saveError.value=''; try { const p={name:integrationForm.value.name,provider:integrationForm.value.provider,status:integrationForm.value.status,notes:integrationForm.value.notes}; if(integrationForm.value.id) await ownerApi.updateIntegration(route.params.id,integrationForm.value.id,p); else await ownerApi.createIntegration(route.params.id,p); resetIntegration(); await loadIntegrations() } catch(e){ saveError.value=e.response?.data?.message||'Failed to save integration.' } finally{ saving.value=false } }
async function removeIntegration(r){ if(!confirm('Delete integration?')) return; await ownerApi.deleteIntegration(route.params.id,r.id); await loadIntegrations() }

function resetLicense(){ licenseForm.value = { id:null, name:'', license_number:'', issuer:'', issued_at:'', expires_at:'', status:'active', notes:'' } }
function editLicense(r){ licenseForm.value = { id:r.id, name:r.name||'', license_number:r.license_number||'', issuer:r.issuer||'', issued_at:(r.issued_at||'').slice(0,10), expires_at:(r.expires_at||'').slice(0,10), status:r.status||'active', notes:r.notes||'' } }
async function loadLicenses(){ try { licenses.value = (await ownerApi.licenses(route.params.id)).data.licenses || [] } catch(e){ saveError.value = e.response?.data?.message || 'Failed to load licenses.' } }
async function saveLicense(){ saving.value=true; saveError.value=''; try { const p={...licenseForm.value}; delete p.id; Object.keys(p).forEach(k=>{ if(p[k]==='') p[k]=null }); if(licenseForm.value.id) await ownerApi.updateLicense(route.params.id,licenseForm.value.id,p); else await ownerApi.createLicense(route.params.id,p); resetLicense(); await loadLicenses() } catch(e){ saveError.value=e.response?.data?.message||'Failed to save license.' } finally{ saving.value=false } }
async function removeLicense(r){ if(!confirm('Delete license?')) return; await ownerApi.deleteLicense(route.params.id,r.id); await loadLicenses() }

function resetEntry(){ entryForm.value = { id:null, type:'revenue', category:'', description:'', amount:0, occurred_on:'', reference:'', notes:'' } }
function editEntry(r){ entryForm.value = { id:r.id, type:r.type||'revenue', category:r.category||'', description:r.description||'', amount:r.amount??0, occurred_on:(r.occurred_on||'').slice(0,10), reference:r.reference||'', notes:r.notes||'' } }
async function loadEntries(){ try { const res=(await ownerApi.revenueExpenses(route.params.id)).data; entries.value=res.entries||[]; revenueSummary.value=res.summary||{revenue:0,expenses:0} } catch(e){ saveError.value = e.response?.data?.message || 'Failed to load entries.' } }
async function saveEntry(){ saving.value=true; saveError.value=''; try { const p={...entryForm.value}; delete p.id; Object.keys(p).forEach(k=>{ if(p[k]==='') p[k]=null }); if(entryForm.value.id) await ownerApi.updateRevenueExpense(route.params.id,entryForm.value.id,p); else await ownerApi.createRevenueExpense(route.params.id,p); resetEntry(); await loadEntries() } catch(e){ saveError.value=e.response?.data?.message||'Failed to save entry.' } finally{ saving.value=false } }
async function removeEntry(r){ if(!confirm('Delete entry?')) return; await ownerApi.deleteRevenueExpense(route.params.id,r.id); await loadEntries() }

async function loadTabData(){
  if (activeTab.value==='integrations') await loadIntegrations()
  if (activeTab.value==='licenses') await loadLicenses()
  if (activeTab.value==='revenue') await loadEntries()
}
watch(activeTab, loadTabData)
onMounted(async ()=>{ await loadHotel(); await loadTabData() })
</script>

<style scoped>
.back-link { display:inline-flex; align-items:center; gap:8px; color:#2563eb; text-decoration:none; margin-bottom:16px; font-weight:600; }
.card { background:#fff; border:1px solid #e5e7eb; border-radius:12px; padding:18px; margin-bottom:16px; }
.detail-head { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; }
.detail-head h1 { margin:0 0 6px; font-size:1.5rem; }
.muted { color:#64748b; margin:2px 0; }
.head-badges { display:flex; gap:8px; flex-wrap:wrap; }
.badge { display:inline-block; padding:4px 10px; border-radius:999px; font-size:.75rem; font-weight:700; text-transform:capitalize; }
.badge-green{background:#dcfce7;color:#166534}.badge-yellow{background:#fef3c7;color:#92400e}.badge-red{background:#fee2e2;color:#991b1b}.badge-gray{background:#f1f5f9;color:#475569}.badge-blue{background:#dbeafe;color:#1d4ed8}
.tabs{display:flex;gap:8px;flex-wrap:wrap;padding:12px}
.tab{border:1px solid #dbe3ef;background:#f8fafc;color:#334155;padding:9px 12px;border-radius:8px;cursor:pointer;font-weight:600}
.tab.active{background:#2563eb;color:#fff;border-color:#2563eb}
.card-title{margin:0 0 14px;font-size:1.1rem}
.detail-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}
.field{display:flex;flex-direction:column;gap:4px}.label{font-size:.8rem;color:#64748b}.mono{font-family:ui-monospace,monospace}
.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:16px}
.stat-card{background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:14px;display:flex;gap:12px;align-items:center}
.stat-icon{width:40px;height:40px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center}
.stat-icon.revenue{background:#dcfce7;color:#15803d}.stat-icon.total{background:#ede9fe;color:#7c3aed}
.stat-value{display:block;font-weight:700;font-size:1.1rem}.stat-label{display:block;color:#64748b;font-size:.82rem}
.subhead{margin:18px 0 8px;font-size:1rem}
.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px;margin-bottom:12px}
.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.btn{border:none;border-radius:8px;padding:9px 14px;cursor:pointer;font-weight:600}.btn-sm{padding:6px 10px;font-size:.8rem}
.btn-primary{background:#2563eb;color:#fff}.btn-secondary{background:#eef2ff;color:#3730a3}
.card-head-row{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:12px}
.sub-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:18px;padding-top:16px;border-top:1px solid #eef2f7}
.sub-form label{display:flex;flex-direction:column;gap:6px;font-size:.9rem;color:#334155}.sub-actions{display:flex;align-items:end}
.input{border:1px solid #d1d5db;border-radius:8px;padding:9px 12px;background:#fff}
.modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:20px;z-index:60}
.modal{max-width:920px;width:100%;max-height:90vh;overflow:auto}
.modal-head{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:14px}.modal-head h2{margin:0}
.icon-btn{border:none;background:#f1f5f9;width:36px;height:36px;border-radius:8px;cursor:pointer}
.form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.form-grid label{display:flex;flex-direction:column;gap:6px;font-size:.9rem;color:#334155}
.modal-actions{display:flex;justify-content:flex-end;gap:10px;grid-column:1/-1;margin-top:6px}
.address-block{grid-column:1/-1;display:flex;flex-direction:column;gap:10px;padding:10px 0}
.address-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.table-scroll{overflow:auto}.table{width:100%;border-collapse:collapse}.table th,.table td{padding:10px 12px;border-bottom:1px solid #eef2f7;text-align:left;font-size:.9rem}
.actions{display:flex;gap:8px;flex-wrap:wrap}.btn-danger{background:#fee2e2;color:#b91c1c}.empty{text-align:center;color:#64748b;padding:18px}.num{text-align:right}
</style>
