<template>
  <div class="owner-page">
    <div class="dash-header"><div><h1>{{ $t('owner.platformSettings') }}</h1><p class="muted">{{ $t('owner.platformSettingsSubtitle') }}</p></div></div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>
    <template v-else-if="data">
      <div class="grid2">
        <div class="card">
          <h2 class="card-title"><i class="fas fa-user"></i> Profile</h2>
          <form class="form-grid" @submit.prevent="save">
            <label><span>Name</span><input v-model.trim="form.name" class="input" /></label>
            <label><span>{{ $t('owner.email') }}</span><input :value="data.profile?.email || ''" class="input" disabled /></label>
            <label><span>{{ $t('owner.phone') }}</span><input v-model.trim="form.phone" class="input" /></label>
            <label><span>Role</span><input :value="data.profile?.role || 'owner'" class="input" disabled /></label>
            <div class="modal-actions"><button class="btn btn-primary" :disabled="saving">{{ saving?$t('common.saving'):$t('common.save') }}</button></div>
          </form>
          <p v-if="ok" class="ok-msg">Saved.</p>
          <p v-if="saveError" class="alert alert-error" style="margin-top:10px">{{ saveError }}</p>
        </div>
        <div class="card">
          <h2 class="card-title"><i class="fas fa-sliders"></i> Platform controls</h2>
          <p class="muted">Owner-panel module visibility is controlled by Superadmin per property. Use this page for owner account preferences.</p>
          <div class="rows">
            <div class="kv"><span>Platform</span><strong>{{ data.platform?.app_name || 'MRK Hotels' }}</strong></div>
            <div class="kv"><span>Configurable owner modules</span><strong>{{ Object.keys(data.platform?.owner_features || {}).length }}</strong></div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2 class="card-title"><i class="fas fa-bell"></i> Notification preferences</h2>
        <div class="pref-grid">
          <label v-for="(val, key) in prefs" :key="key" class="check">
            <input type="checkbox" v-model="prefs[key]" />
            <span>{{ human(key) }}</span>
          </label>
        </div>
        <div class="actions"><button class="btn btn-secondary" @click="addPref"><i class="fas fa-plus"></i> Add preference</button><button class="btn btn-primary" :disabled="saving" @click="save">Save preferences</button></div>
      </div>
    </template>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ownerApi } from '@/api'
const loading=ref(false); const error=ref(''); const data=ref(null); const saving=ref(false); const saveError=ref(''); const ok=ref(false)
const form=ref({ name:'', phone:'' }); const prefs=reactive({})
function human(k){ return String(k).replace(/_/g,' ') }
function addPref(){ const k = prompt('Preference key (snake_case):'); if(!k) return; prefs[k]=true }
async function load(){ loading.value=true; error.value=''; try{ data.value=(await ownerApi.platformSettings()).data.settings; form.value={ name:data.value.profile?.name||'', phone:data.value.profile?.phone||'' }; Object.keys(prefs).forEach(k=>delete prefs[k]); Object.assign(prefs, data.value.notifications && typeof data.value.notifications==='object' ? data.value.notifications : { booking_request_email:true, booking_request_sms:false, payment_alerts:true, system_alerts:true }) } catch(e){ error.value=e.response?.data?.message||'Failed to load settings.' } finally{ loading.value=false } }
async function save(){ saving.value=true; saveError.value=''; ok.value=false; try{ await ownerApi.updatePlatformSettings({ name: form.value.name, phone: form.value.phone, notification_prefs: { ...prefs } }); ok.value=true; await load() } catch(e){ saveError.value=e.response?.data?.message||'Failed to save settings.' } finally{ saving.value=false } }
onMounted(load)
</script>
<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px}.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px}
.card-title{margin:0 0 14px;font-size:1rem;display:flex;gap:8px;align-items:center}
.form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.form-grid label{display:flex;flex-direction:column;gap:6px}
.input{border:1px solid #d1d5db;border-radius:8px;padding:9px 12px;background:#fff}
.rows{display:flex;flex-direction:column}.kv{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid #eef2f7}
.pref-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.check{display:flex;gap:10px;align-items:center;padding:8px 0;text-transform:capitalize}
.actions,.modal-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:14px}
.btn{border:none;border-radius:8px;padding:9px 14px;cursor:pointer;font-weight:600}.btn-primary{background:#2563eb;color:#fff}.btn-secondary{background:#eef2ff;color:#3730a3}
.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}.ok-msg{color:#166534;margin-top:10px;font-weight:600}
.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
</style>
