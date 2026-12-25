<template>
  <div class="owner-page">
    <div class="dash-header">
      <div>
        <h1>{{ $t('owner.bookingRequests') }}</h1>
        <p class="muted">{{ $t('owner.bookingRequestsSubtitle') }}</p>
      </div>
    </div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>
    <div v-else class="card">
      <div class="card-head-row">
        <div><h2 class="card-title"><i class="fas fa-inbox"></i> {{ $t('owner.bookingRequests') }}</h2><p class="muted small">{{ $t('owner.bookingRequestsSource') }}</p></div>
        <input v-model.trim="q" class="input search" :placeholder="$t('common.search')" />
      </div>
      <div class="table-scroll">
        <table class="table">
          <thead>
            <tr>
              <th>{{ $t('owner.hotel') }}</th>
              <th>{{ $t('owner.contactPerson') }}</th>
              <th>{{ $t('owner.email') }}</th>
              <th>{{ $t('owner.phone') }}</th>
              <th>{{ $t('owner.status') }}</th>
              <th>{{ $t('owner.date') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in filtered" :key="r.id || r._id">
              <td>{{ r.hotel_name || r.business_name || r.property_name || '—' }}</td>
              <td>{{ r.contact_person || r.full_name || r.name || '—' }}</td>
              <td>{{ r.email || '—' }}</td>
              <td>{{ r.phone || '—' }}</td>
              <td><span class="badge" :class="statusBadge(r.status)">{{ humanizeValue(r.status || 'pending') }}</span></td>
              <td>{{ formatDate(r.created_at) }}</td>
            </tr>
            <tr v-if="!filtered.length">
              <td colspan="6" class="empty">{{ $t('owner.noBookingRequests') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useI18n } from 'vue-i18n'
import { ownerApi } from '@/api'

const { t } = useI18n()
const loading = ref(false)
const error = ref('')
const rows = ref([])
const q = ref('')

const filtered = computed(() => {
  const term = q.value.toLowerCase()
  if (!term) return rows.value
  return rows.value.filter(r => JSON.stringify(r).toLowerCase().includes(term))
})

function statusBadge(status) {
  const map = { active:'badge-green', pending:'badge-yellow', approved:'badge-green', rejected:'badge-red', suspended:'badge-red', cancelled:'badge-gray' }
  return map[status] || 'badge-gray'
}
function formatDate(v){ if(!v) return '—'; const d=new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(); }

async function load() {
  loading.value = true; error.value = ''
  try {
    const res = await ownerApi.bookingRequests()
    rows.value = res.data?.booking_requests || res.data?.data || res.data || []
    if (!Array.isArray(rows.value)) rows.value = []
  } catch (err) {
    // fallback: no dedicated endpoint yet
    rows.value = []
    error.value = err?.response?.status === 404 ? '' : (err.response?.data?.message || '')
  } finally { loading.value = false }
}
onMounted(load)
</script>

<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px}
.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}.small{font-size:.85rem;margin:4px 0 0}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px}
.card-head-row{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:12px;flex-wrap:wrap}
.card-title{margin:0;font-size:1rem;display:flex;gap:8px;align-items:center}
.search{max-width:280px}
.table-scroll{overflow:auto}.table{width:100%;border-collapse:collapse}
.table th,.table td{padding:10px 12px;border-bottom:1px solid #eef2f7;text-align:left;font-size:.9rem}
.badge{display:inline-block;padding:3px 8px;border-radius:999px;font-size:.75rem;font-weight:700;text-transform:capitalize}
.badge-green{background:#dcfce7;color:#166534}.badge-yellow{background:#fef3c7;color:#92400e}.badge-red{background:#fee2e2;color:#991b1b}.badge-gray{background:#f1f5f9;color:#475569}
.empty{text-align:center;color:#64748b;padding:24px}
.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}
.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.input{border:1px solid #d1d5db;border-radius:8px;padding:9px 12px}
</style>
