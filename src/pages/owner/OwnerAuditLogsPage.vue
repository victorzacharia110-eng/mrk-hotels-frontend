<template>
  <div class="owner-page">
    <div class="dash-header"><div><h1>{{ $t('owner.auditLogs') }}</h1><p class="muted">{{ $t('owner.auditLogsSubtitle') }}</p></div></div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>
    <div v-else class="card">
      <div class="card-head-row">
        <h2 class="card-title"><i class="fas fa-clipboard-list"></i> {{ $t('owner.auditLogs') }}</h2>
        <div class="filters"><input v-model.trim="q" class="input" :placeholder="$t('common.search')" /><input v-model.trim="action" class="input" placeholder="Action" /></div>
      </div>
      <div class="table-scroll"><table class="table"><thead><tr><th>{{ $t('common.date') || 'Date' }}</th><th>{{ $t('owner.hotel') }}</th><th>User</th><th>Action</th><th>Entity</th><th>IP</th></tr></thead>
      <tbody>
        <tr v-for="l in filtered" :key="l.id">
          <td>{{ fmt(l.created_at) }}</td><td>{{ l.hotel_name || '—' }}</td><td>{{ l.user?.name || '—' }}</td><td class="mono">{{ l.action }}</td><td class="mono">{{ l.entity_type }}<span v-if="l.entity_id"> #{{ short(l.entity_id) }}</span></td><td class="mono">{{ l.ip_address || '—' }}</td>
        </tr>
        <tr v-if="!filtered.length"><td colspan="6" class="empty">{{ $t('owner.noData') }}</td></tr>
      </tbody></table></div>
    </div>
  </div>
</template>
<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { ownerApi } from '@/api'
const loading=ref(false); const error=ref(''); const rows=ref([]); const q=ref(''); const action=ref('')
const filtered=computed(()=>{ const t=q.value.toLowerCase(); let r=rows.value; if(t) r=r.filter(x=>JSON.stringify(x).toLowerCase().includes(t)); return r })
function fmt(v){ if(!v) return '—'; const d=new Date(v); return Number.isNaN(d.getTime())?'—':d.toLocaleString() }
function short(v){ const s=String(v||''); return s.length>10 ? s.slice(0,8)+'…' : s }
async function load(){ loading.value=true; error.value=''; try{ rows.value=(await ownerApi.auditLogs({ action: action.value || undefined, search: q.value || undefined })).data.audit_logs||[] } catch(e){ error.value=e.response?.data?.message||'Failed to load audit logs.' } finally{ loading.value=false } }
let timer; watch([q,action], ()=>{ clearTimeout(timer); timer=setTimeout(load,300) })
onMounted(load)
</script>
<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px}.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px}.card-head-row{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.filters{display:flex;gap:8px;flex-wrap:wrap}.card-title{margin:0;display:flex;gap:8px;align-items:center}.input{border:1px solid #d1d5db;border-radius:8px;padding:9px 12px;background:#fff}
.table-scroll{overflow:auto}.table{width:100%;border-collapse:collapse}.table th,.table td{padding:10px 12px;border-bottom:1px solid #eef2f7;text-align:left;font-size:.9rem}
.mono{font-family:ui-monospace,monospace;font-size:.82rem}.empty{text-align:center;color:#64748b;padding:24px}.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}
.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
</style>
