<template>
  <div class="owner-page">
    <div class="dash-header"><div><h1>{{ $t('owner.roleManagement') }}</h1><p class="muted">{{ $t('owner.roleManagementSubtitle') }}</p></div></div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>
    <template v-else-if="data">
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-users"></i></div><div><span class="stat-value">{{ data.summary?.users || 0 }}</span><span class="stat-label">Users</span></div></div>
        <div class="stat-card"><div class="stat-icon ok"><i class="fas fa-user-check"></i></div><div><span class="stat-value">{{ data.summary?.active || 0 }}</span><span class="stat-label">Active</span></div></div>
        <div class="stat-card"><div class="stat-icon bad"><i class="fas fa-user-slash"></i></div><div><span class="stat-value">{{ data.summary?.inactive || 0 }}</span><span class="stat-label">Inactive</span></div></div>
      </div>
      <div class="grid2">
        <div class="card">
          <h2 class="card-title"><i class="fas fa-user-shield"></i> Roles</h2>
          <div class="rows">
            <div v-for="r in data.roles || []" :key="r.role" class="kv"><span>{{ humanizeValue(r.role) }}</span><strong>{{ r.count }}</strong></div>
            <p v-if="!(data.roles||[]).length" class="muted">{{ $t('owner.noData') }}</p>
          </div>
        </div>
        <div class="card">
          <h2 class="card-title"><i class="fas fa-circle-info"></i> Access control</h2>
          <p class="muted">Owner role management shows users across owned properties. Role/active changes here apply to the selected property user account. Feature visibility remains controlled by superadmin plan/feature toggles.</p>
        </div>
      </div>
      <div class="card">
        <div class="card-head-row">
          <h2 class="card-title"><i class="fas fa-users"></i> Users</h2>
          <div class="filters"><input v-model.trim="q" class="input" :placeholder="$t('common.search')" /><select v-model="role" class="input"><option value="">All roles</option><option v-for="r in roleOptions" :key="r" :value="r">{{ r }}</option></select></div>
        </div>
        <div class="table-scroll"><table class="table"><thead><tr><th>Name</th><th>{{ $t('owner.hotel') }}</th><th>Role</th><th>{{ $t('owner.status') }}</th><th>{{ $t('owner.email') }}</th><th>{{ $t('owner.actions') }}</th></tr></thead>
        <tbody>
          <tr v-for="u in filtered" :key="u.id">
            <td>{{ u.name || '—' }}</td><td>{{ u.hotel_name || '—' }}</td><td class="mono">{{ humanizeValue(u.role || '—') }}</td>
            <td><span class="badge" :class="u.is_active?'badge-green':'badge-gray'">{{ u.is_active ? 'Active':'Inactive' }}</span></td>
            <td>{{ u.email || '—' }}</td>
            <td><button class="btn btn-sm btn-secondary" @click="openEdit(u)">{{ $t('common.edit') }}</button></td>
          </tr>
          <tr v-if="!filtered.length"><td colspan="6" class="empty">{{ $t('owner.noData') }}</td></tr>
        </tbody></table></div>
      </div>
    </template>

    <div v-if="edit" class="modal-backdrop" @click.self="edit=null">
      <div class="modal card">
        <div class="modal-head"><h2>Edit user</h2><button class="icon-btn" @click="edit=null"><i class="fas fa-times"></i></button></div>
        <form class="form-grid" @submit.prevent="save">
          <label><span>Name</span><input v-model.trim="form.full_name" class="input" /></label>
          <label><span>Role</span><input v-model.trim="form.role" class="input" /></label>
          <label><span>Phone</span><input v-model.trim="form.phone" class="input" /></label>
          <label class="check"><input type="checkbox" v-model="form.is_active" /> <span>Active</span></label>
          <div class="modal-actions"><button type="button" class="btn btn-secondary" @click="edit=null">{{ $t('common.cancel') }}</button><button class="btn btn-primary" :disabled="saving">{{ saving?$t('common.saving'):$t('common.save') }}</button></div>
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
const loading=ref(false); const error=ref(''); const data=ref(null); const q=ref(''); const role=ref('')
const edit=ref(null); const form=ref({}); const saving=ref(false); const saveError=ref('')
const roleOptions=computed(()=>[...new Set((data.value?.users||[]).map(u=>u.role).filter(Boolean))].sort())
const filtered=computed(()=>{ let rows=data.value?.users||[]; if(role.value) rows=rows.filter(u=>u.role===role.value); const t=q.value.toLowerCase(); if(t) rows=rows.filter(u=>JSON.stringify(u).toLowerCase().includes(t)); return rows })
function openEdit(u){ edit.value=u; form.value={ full_name:u.name||'', role:u.role||'', phone:u.phone||'', is_active:!!u.is_active }; saveError.value='' }
async function load(){ loading.value=true; error.value=''; try{ data.value=(await ownerApi.roleManagement()).data } catch(e){ error.value=e.response?.data?.message||'Failed to load role management.' } finally{ loading.value=false } }
async function save(){ saving.value=true; saveError.value=''; try{ await ownerApi.updateOwnedUser(edit.value.id, form.value); edit.value=null; await load() } catch(e){ saveError.value=e.response?.data?.message||'Failed to update user.' } finally{ saving.value=false } }
onMounted(load)
</script>
<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px}.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}
.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}
.stat-card,.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px}.stat-card{padding:14px;display:flex;gap:12px;align-items:center}.card{padding:18px}
.stat-icon{width:40px;height:40px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center}.stat-icon.ok{background:#dcfce7;color:#15803d}.stat-icon.bad{background:#fee2e2;color:#b91c1c}
.stat-value{display:block;font-weight:700;font-size:1.2rem}.stat-label{display:block;color:#64748b;font-size:.82rem}
.card-title{margin:0 0 14px;font-size:1rem;display:flex;gap:8px;align-items:center}.card-head-row{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.filters{display:flex;gap:8px;flex-wrap:wrap}.input{border:1px solid #d1d5db;border-radius:8px;padding:9px 12px;background:#fff}
.rows{display:flex;flex-direction:column}.kv{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid #eef2f7}
.table-scroll{overflow:auto}.table{width:100%;border-collapse:collapse}.table th,.table td{padding:10px 12px;border-bottom:1px solid #eef2f7;text-align:left;font-size:.9rem}
.mono{font-family:ui-monospace,monospace}.badge{display:inline-block;padding:3px 8px;border-radius:999px;font-size:.75rem;font-weight:700}.badge-green{background:#dcfce7;color:#166534}.badge-gray{background:#f1f5f9;color:#475569}
.btn{border:none;border-radius:8px;padding:8px 12px;cursor:pointer;font-weight:600}.btn-sm{padding:6px 10px;font-size:.8rem}.btn-primary{background:#2563eb;color:#fff}.btn-secondary{background:#eef2ff;color:#3730a3}
.empty{text-align:center;color:#64748b;padding:24px}.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}
.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
.modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:20px;z-index:60}.modal{max-width:720px;width:100%}
.modal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}.icon-btn{border:none;background:#f1f5f9;width:36px;height:36px;border-radius:8px;cursor:pointer}
.form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.form-grid label{display:flex;flex-direction:column;gap:6px}.check{flex-direction:row!important;align-items:center}.modal-actions{display:flex;justify-content:flex-end;gap:10px;grid-column:1/-1}
</style>
