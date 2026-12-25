<template>
  <div class="owner-page">
    <div class="dash-header"><div><h1>{{ $t('owner.systemMonitoring') }}</h1><p class="muted">{{ $t('owner.systemMonitoringSubtitle') }}</p></div><button class="btn btn-secondary" @click="load"><i class="fas fa-rotate"></i> Refresh</button></div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>
    <template v-else-if="data">
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon" :class="data.app?.status==='ok'?'ok':'bad'"><i class="fas fa-server"></i></div><div><span class="stat-value">{{ humanizeValue(data.app?.status || '—') }}</span><span class="stat-label">Application</span></div></div>
        <div class="stat-card"><div class="stat-icon" :class="data.database?.status==='ok'?'ok':'bad'"><i class="fas fa-database"></i></div><div><span class="stat-value">{{ humanizeValue(data.database?.status || '—') }}</span><span class="stat-label">Database {{ data.database?.latency_ms != null ? `(${data.database.latency_ms}ms)` : '' }}</span></div></div>
        <div class="stat-card"><div class="stat-icon"><i class="fas fa-layer-group"></i></div><div><span class="stat-value">{{ data.queue?.pending_jobs ?? '—' }}</span><span class="stat-label">Pending jobs</span></div></div>
        <div class="stat-card"><div class="stat-icon" :class="(data.queue?.failed_jobs||0)>0?'bad':'ok'"><i class="fas fa-triangle-exclamation"></i></div><div><span class="stat-value">{{ data.queue?.failed_jobs ?? '—' }}</span><span class="stat-label">Failed jobs</span></div></div>
      </div>
      <div class="grid2">
        <div class="card">
          <h2 class="card-title"><i class="fas fa-building"></i> Portfolio health</h2>
          <div class="rows">
            <div class="kv"><span>Total properties</span><strong>{{ data.portfolio?.properties_total ?? 0 }}</strong></div>
            <div class="kv"><span>Active properties</span><strong>{{ data.portfolio?.properties_active ?? 0 }}</strong></div>
            <div class="kv"><span>Users</span><strong>{{ data.portfolio?.users_total ?? 0 }}</strong></div>
            <div class="kv"><span>Rooms</span><strong>{{ data.portfolio?.rooms_total ?? 0 }}</strong></div>
            <div class="kv"><span>Active reservations</span><strong>{{ data.portfolio?.reservations_active ?? 0 }}</strong></div>
          </div>
        </div>
        <div class="card">
          <h2 class="card-title"><i class="fas fa-hard-drive"></i> Infrastructure</h2>
          <div class="rows">
            <div class="kv"><span>Environment</span><strong>{{ data.app?.env || '—' }}</strong></div>
            <div class="kv"><span>Server time</span><strong>{{ fmt(data.app?.time) }}</strong></div>
            <div class="kv"><span>Disk free</span><strong>{{ data.storage?.disk_free_mb != null ? data.storage.disk_free_mb.toLocaleString()+' MB' : '—' }}</strong></div>
            <div class="kv"><span>Disk total</span><strong>{{ data.storage?.disk_total_mb != null ? data.storage.disk_total_mb.toLocaleString()+' MB' : '—' }}</strong></div>
            <div class="kv"><span>Disk usage</span><strong>{{ diskPct }}</strong></div>
          </div>
        </div>
      </div>
      <div class="card">
        <h2 class="card-title"><i class="fas fa-shield-halved"></i> Security / monitoring notes</h2>
        <p class="muted">Application and database checks are live. Queue and disk metrics are reported from the API host. Deeper infrastructure metrics (CPU, memory, WAF, external uptime) depend on server/provider integrations.</p>
      </div>
    </template>
  </div>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { ownerApi } from '@/api'
const loading=ref(false); const error=ref(''); const data=ref(null)
const diskPct=computed(()=>{ const f=data.value?.storage?.disk_free_mb; const t=data.value?.storage?.disk_total_mb; if(!f||!t) return '—'; return (((t-f)/t)*100).toFixed(1)+'%' })
function fmt(v){ if(!v) return '—'; const d=new Date(v); return Number.isNaN(d.getTime())?v:d.toLocaleString() }
async function load(){ loading.value=true; error.value=''; try{ data.value=(await ownerApi.systemMonitoring()).data } catch(e){ error.value=e.response?.data?.message||'Failed to load monitoring.' } finally{ loading.value=false } }
onMounted(load)
</script>
<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px}.dash-header{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start}.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}
.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}
.stat-card,.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px}.stat-card{padding:14px;display:flex;gap:12px;align-items:center}.card{padding:18px}
.stat-icon{width:40px;height:40px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center}.stat-icon.ok{background:#dcfce7;color:#15803d}.stat-icon.bad{background:#fee2e2;color:#b91c1c}
.stat-value{display:block;font-weight:700;font-size:1.2rem;text-transform:capitalize}.stat-label{display:block;color:#64748b;font-size:.82rem}
.card-title{margin:0 0 14px;font-size:1rem;display:flex;gap:8px;align-items:center}
.rows{display:flex;flex-direction:column}.kv{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid #eef2f7}.kv:last-child{border-bottom:none}
.btn{border:none;border-radius:8px;padding:9px 14px;cursor:pointer;font-weight:600}.btn-secondary{background:#eef2ff;color:#3730a3}
.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
</style>
