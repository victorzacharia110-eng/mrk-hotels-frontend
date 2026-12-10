<template>
  <div class="owner-page">
    <div class="dash-header"><div><h1>{{ $t('owner.plansPricing') }}</h1><p class="muted">{{ $t('owner.plansSubtitle') }}</p></div></div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>
    <div v-if="loading" class="loading-spinner"><div class="spinner"></div></div>
    <div v-else class="plans-grid">
      <div v-for="p in plans" :key="p.slug" class="card plan-card">
        <div class="plan-head">
          <div>
            <h2>{{ p.label || p.slug }}</h2>
            <p class="muted">{{ p.client_tier || 'standard' }} <span v-if="!p.is_active">· inactive</span></p>
          </div>
          <span class="badge" :class="p.is_active ? 'badge-green':'badge-gray'">{{ p.is_active ? 'Active' : 'Inactive' }}</span>
        </div>
        <div class="price">{{ money(p.price_monthly) }} <small>/ month</small></div>
        <div class="price-sub" v-if="p.price_yearly">{{ money(p.price_yearly) }} / year</div>
        <div class="meta">Trial: {{ p.trial_days ?? 0 }} days</div>
        <p v-if="p.description" class="muted desc">{{ p.description }}</p>
        <ul class="features">
          <li v-for="(enabled, key) in (p.features || {})" :key="key" :class="{off: !enabled}">
            <i :class="enabled ? 'fas fa-check':'fas fa-minus'"></i> <span>{{ human(key) }}</span>
          </li>
          <li v-if="!Object.keys(p.features || {}).length" class="muted">No features listed.</li>
        </ul>
      </div>
      <div v-if="!plans.length" class="card empty">{{ $t('owner.noData') }}</div>
    </div>
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import { ownerApi } from '@/api'
import { useTenantCurrency } from '@/utils/currency'
const { moneyAs: money } = useTenantCurrency()
const loading=ref(false); const error=ref(''); const plans=ref([])
function human(k){
  const labels = {
    owner_dashboard:'Owner dashboard', owner_booking_requests:'Booking requests', owner_listed_properties:'Listed properties',
    owner_subscriptions:'Subscriptions', owner_payments_management:'Payments management', owner_plans_pricing:'Plans & pricing',
    owner_role_management:'Role management', owner_revenue_analytics:'Revenue analytics', owner_system_monitoring:'System monitoring',
    owner_notifications:'Notifications', owner_audit_logs:'Audit logs', owner_platform_settings:'Platform settings',
  }
  if (labels[k]) return labels[k]
  return String(k).replace(/^owner_/,'Owner: ').replace(/_/g,' ').replace(/\b\w/g, c=>c.toUpperCase())
}
onMounted(async()=>{ loading.value=true; try{ plans.value=(await ownerApi.plans()).data.plans||[] } catch(e){ error.value=e.response?.data?.message||'Failed to load plans.' } finally{ loading.value=false } })
</script>
<style scoped>
.owner-page{display:flex;flex-direction:column;gap:16px;min-height:calc(100vh - 120px)}.dash-header h1{margin:0;font-size:1.5rem}.muted{color:#64748b}
.plans-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;align-items:stretch;min-height:calc(100vh - 180px)}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:20px}
.plan-card{display:flex;flex-direction:column;min-height:calc(100vh - 220px);max-height:calc(100vh - 120px);overflow:hidden}
.plan-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.plan-head h2{margin:0;font-size:1.15rem}
.price{font-size:1.7rem;font-weight:800;margin:10px 0 2px}.price small{font-size:.85rem;font-weight:600;color:#64748b}.price-sub,.meta{color:#64748b;font-size:.9rem;margin-bottom:6px}
.desc{margin:8px 0 0;line-height:1.45}
.features{list-style:none;padding:0;margin:14px 0 0;display:flex;flex-direction:column;gap:8px;overflow:auto;flex:1;min-height:120px;padding-right:6px}
.features li{display:flex;gap:10px;align-items:flex-start;font-size:.9rem;color:#166534;line-height:1.35}
.features li span{display:block}
.features li.off{color:#94a3b8}
.badge{display:inline-block;padding:3px 8px;border-radius:999px;font-size:.75rem;font-weight:700}.badge-green{background:#dcfce7;color:#166534}.badge-gray{background:#f1f5f9;color:#475569}
.empty{text-align:center;color:#64748b}.alert-error{background:#fef2f2;color:#b91c1c;padding:10px 12px;border-radius:8px}
.loading-spinner{display:flex;justify-content:center;padding:24px}.spinner{width:28px;height:28px;border:3px solid #e5e7eb;border-top-color:#2563eb;border-radius:50%;animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
@media (max-width: 900px){.plans-grid,.plan-card{min-height:auto;max-height:none}.features{overflow:visible}}
</style>
