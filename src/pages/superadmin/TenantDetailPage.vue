<!--
  Tenant detail page (route: /superadmin/tenants/:id, name: superadmin-tenant-detail).
  Superadmin control panel for one tenant hotel: operational analytics,
  subscription plan/status editing, tax details with signature/stamp branding,
  owner assignment/creation, and accepted payment methods with account numbers.
-->
<template>
  <div v-if="tenant">
    <router-link :to="{ name: 'superadmin-tenants' }" class="back-link">
      <i class="fas fa-arrow-left"></i> {{ $t('superadmin.backToHotels') }}
    </router-link>

    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <!-- Tenant header: identity, location, contact and status badge -->
    <div class="card detail-head">
      <div>
        <h1>{{ tenant.hotel_name }}</h1>
        <p class="muted">
          {{ tenant.subdomain }} &middot; {{ [tenant.city, tenant.country].filter(Boolean).join(', ') || $t('superadmin.locationNotSpecified') }}
        </p>
        <p class="muted">{{ tenant.email }} {{ tenant.phone ? '· ' + tenant.phone : '' }}</p>
        <div class="code-form">
          <span class="code-label">{{ $t('superadmin.registrationCode') }}</span>
          <span class="code-value mono">{{ tenant.registration_code || $t('superadmin.noRegistrationCode') }}</span>
          <button class="btn btn-sm code-generate" type="button" :disabled="codeGenerating" @click="generateCode">
            {{ codeGenerating ? $t('superadmin.generatingCode') : $t('superadmin.generateCode') }}
          </button>
        </div>
      </div>
      <span class="badge" :class="statusBadge(tenant.status)">{{ humanizeValue(tenant.status) }}</span>
    </div>

    <div class="head-actions" style="margin-bottom: 1rem;">
      <button class="btn btn-secondary" @click="downloadBackup">
        <i class="fas fa-download"></i> {{ $t('superadmin.downloadBackup') }}
      </button>
    </div>

    <!-- Operational analytics pulled from the reporting API -->
    <div class="stat-grid">
      <div class="stat-card">
        <p class="stat-label">{{ $t('superadmin.staff') }}</p>
        <p class="stat-value">{{ analytics?.staff_count ?? '-' }}</p>
      </div>
      <div class="stat-card">
        <p class="stat-label">{{ $t('superadmin.rooms') }}</p>
        <p class="stat-value">{{ analytics?.room_count ?? '-' }}</p>
      </div>
      <div class="stat-card">
        <p class="stat-label">{{ $t('superadmin.reservations') }}</p>
        <p class="stat-value">{{ analytics?.reservation_count ?? '-' }}</p>
      </div>
      <div class="stat-card">
        <p class="stat-label">{{ $t('superadmin.occupancy') }}</p>
        <p class="stat-value">{{ analytics?.occupancy_rate ?? '-' }}%</p>
      </div>
      <div class="stat-card">
        <p class="stat-label">{{ $t('superadmin.revenue30d') }}</p>
        <p class="stat-value">{{ curCode() }} {{ (analytics?.revenue_30_days ?? 0).toLocaleString() }}</p>
      </div>
    </div>

    <!-- Hotel business details: the name and contact info shown to guests on
         the hotel's public pages (details, booking form, footer) -->
    <div class="card">
      <h2 class="card-title"><i class="fas fa-building"></i> {{ $t('hotelSettings.title') }}</h2>
      <p class="muted">{{ $t('hotelSettings.hint') }}</p>
      <form @submit.prevent="saveContact" class="sub-form">
        <div class="form-group">
          <label>{{ $t('hotelSettings.hotelName') }}</label>
          <input v-model.trim="contactForm.hotel_name" type="text" class="input" required />
        </div>
        <div class="form-group">
          <label>{{ $t('hotelSettings.contactPerson') }}</label>
          <input v-model.trim="contactForm.contact_person" type="text" class="input" />
        </div>
        <div class="form-group">
          <label>{{ $t('hotelSettings.email') }}</label>
          <input v-model.trim="contactForm.email" type="email" class="input" />
        </div>
        <div class="form-group">
          <label>{{ $t('hotelSettings.phone') }}</label>
          <input v-model.trim="contactForm.phone" type="text" class="input" />
        </div>
        <div class="form-group">
          <label>{{ $t('hotelSettings.city') }}</label>
          <input v-model.trim="contactForm.city" type="text" class="input" />
        </div>
        <div class="form-group">
          <label>{{ $t('hotelSettings.country') }}</label>
          <input v-model.trim="contactForm.country" type="text" class="input" />
        </div>
        <div class="form-group">
          <label>{{ $t('hotelSettings.address') }}</label>
          <input v-model.trim="contactForm.address" type="text" class="input" />
        </div>
        <button class="btn" :disabled="savingContact">
          {{ savingContact ? $t('common.saving') : $t('superadmin.updateTenant') }}
        </button>
      </form>
    </div>

    <!-- Subscription plan and status management -->
    <div class="card">
      <h2 class="card-title">{{ $t('superadmin.subscription') }}</h2>
      <p class="muted">
        {{ $t('superadmin.plan') }}: <strong>{{ tenant.subscription_plan }}</strong> &middot; {{ $t('superadmin.subscriptionStatus') }}:
        <strong>{{ humanizeValue(tenant.subscription_status) }}</strong>
        <template v-if="tenant.trial_ends_at"> &middot; {{ $t('superadmin.trialEnds') }}: {{ new Date(tenant.trial_ends_at).toLocaleDateString() }}</template>
      </p>
      <form @submit.prevent="updateSubscription" class="sub-form">
        <div class="form-group">
          <label>{{ $t('superadmin.plan') }}</label>
          <SearchableSelect v-model="subForm.subscription_plan" :options="planOptions" />
        </div>
        <div class="form-group">
          <label>{{ $t('superadmin.subscriptionStatus') }}</label>
          <SearchableSelect v-model="subForm.subscription_status" :options="subscriptionStatusOptions" />
        </div>
        <button class="btn" :disabled="saving">
          {{ saving ? $t('common.saving') : $t('superadmin.updateSubscription') }}
        </button>
      </form>
      <div v-if="effectiveMonthlyPrice !== null" class="negotiated-price">
        <span class="negotiated-price-label">{{ $t('superadmin.effectiveMonthlyPrice') }}:</span>
        <strong>{{ curCode() }} {{ effectiveMonthlyPrice.toLocaleString() }}/mo</strong>
        <span class="negotiated-price-note">{{ $t('superadmin.negotiationHint') }}</span>
      </div>
    </div>

    <!-- Feature flags: check/uncheck individual features for this tenant -->
    <div class="card">
      <h2 class="card-title"><i class="fas fa-layer-group"></i> {{ $t('superadmin.featureManagement') }}</h2>
      <p class="muted">
        {{ $t('superadmin.featureHint') }}
      </p>
      <div v-if="planFeatureLabelsLoading" class="muted">{{ $t('superadmin.loadingFeatures') }}</div>
      <template v-else>
        <!-- Quick actions -->
        <div class="feature-quick-actions">
          <button type="button" class="btn btn-sm btn-secondary" :disabled="featuresSaving" @click="selectAllFeatures">
            <i class="fas fa-check-double"></i> {{ $t('superadmin.selectAll') }}
          </button>
          <button type="button" class="btn btn-sm btn-secondary" :disabled="featuresSaving" @click="deselectAllFeatures">
            <i class="fas fa-xmark"></i> {{ $t('superadmin.deselectAll') }}
          </button>
          <button type="button" class="btn btn-sm btn-secondary" :disabled="featuresSaving" @click="resetFeatureSelection">
            <i class="fas fa-rotate"></i> {{ $t('superadmin.resetToPlan') }}
          </button>
        </div>
        <!-- Grouped feature checkboxes -->
        <div class="feature-groups">
          <div v-for="(features, groupKey) in featureGroups" :key="groupKey" class="feature-group">
            <h3 class="feature-group-title">{{ groupKey }}</h3>
            <div class="feature-grid">
              <label v-for="feat in features" :key="feat.key" class="feature-toggle">
                <input
                  type="checkbox"
                  :value="feat.key"
                  :checked="selectedFeatures.includes(feat.key)"
                  :disabled="featuresSaving"
                  class="feature-checkbox"
                  @change="toggleFeature(feat.key)"
                />
                <span class="feature-info">
                  <span class="feature-name">{{ feat.label }}</span>
                  <span class="feature-desc">{{ feat.description }}</span>
                </span>
              </label>
            </div>
          </div>
        </div>
        <p class="feature-count">
          {{ selectedFeatures.length }} {{ $t('superadmin.of') }} {{ allFeatureKeys.length }} {{ $t('superadmin.featuresEnabled') }}
          <template v-if="tenant.features === null"> {{ $t('superadmin.allFeaturesActive') }}</template>
        </p>
      </template>
    </div>

    <!-- Tax details plus the signature and stamp images used on the hotel's documents -->
    <div class="card">
      <h2 class="card-title">{{ $t('superadmin.taxDetails') }}</h2>
      <p class="muted">{{ $t('superadmin.taxDetailsHint') }}</p>
      <form @submit.prevent="saveTaxDetails" class="sub-form">
        <div class="form-group">
          <label>{{ $t('superadmin.tin') }}</label>
          <input v-model.trim="taxForm.tin" type="text" class="input" :placeholder="$t('superadmin.tinPlaceholder')" />
        </div>
        <div class="form-group">
          <label>{{ $t('superadmin.vrn') }}</label>
          <input v-model.trim="taxForm.vrn" type="text" class="input" :placeholder="$t('superadmin.vrnPlaceholder')" />
        </div>
        <button class="btn" :disabled="savingTax">
          {{ savingTax ? $t('common.saving') : $t('superadmin.saveTaxDetails') }}
        </button>
      </form>

<div class="branding-section">
          <h3 class="accounts-title">{{ $t('superadmin.hotelLogo') }}</h3>
          <p class="muted">{{ $t('superadmin.hotelLogoHint') }}</p>
          <div class="branding-grid">
            <div class="branding-field">
              <label>{{ $t('superadmin.hotelLogo') }}</label>
              <div v-if="tenant.logo_url" class="branding-preview">
                <img :src="tenant.logo_url" :alt="$t('superadmin.hotelLogo')" />
                <button type="button" class="btn-link" @click="removeBranding('logo')">
                  {{ $t('superadmin.removeImage') }}
                </button>
              </div>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" @change="onBrandingFile($event, 'logo')" />
            </div>
          </div>
        </div>

        <div class="branding-section">
          <h3 class="accounts-title">{{ $t('superadmin.signatureStamp') }}</h3>
        <p class="muted">{{ $t('superadmin.signatureStampHint') }}</p>
        <div class="branding-grid">
          <div class="branding-field">
            <label>{{ $t('superadmin.signatureImage') }}</label>
            <div v-if="tenant.signature_url" class="branding-preview">
              <img :src="tenant.signature_url" :alt="$t('superadmin.signatureImage')" />
              <button type="button" class="btn-link" @click="removeBranding('signature')">
                {{ $t('superadmin.removeImage') }}
              </button>
            </div>
            <input type="file" accept="image/png,image/jpeg" @change="onBrandingFile($event, 'signature')" />
          </div>
          <div class="branding-field">
            <label>{{ $t('superadmin.stampImage') }}</label>
            <div v-if="tenant.stamp_url" class="branding-preview">
              <img :src="tenant.stamp_url" :alt="$t('superadmin.stampImage')" />
              <button type="button" class="btn-link" @click="removeBranding('stamp')">
                {{ $t('superadmin.removeImage') }}
              </button>
            </div>
            <input type="file" accept="image/png,image/jpeg" @change="onBrandingFile($event, 'stamp')" />
          </div>
        </div>
        <button class="btn" :disabled="savingBranding || (!brandingFiles.logo && !brandingFiles.signature && !brandingFiles.stamp)" @click="saveBranding">
          {{ savingBranding ? $t('common.saving') : $t('superadmin.uploadBranding') }}
        </button>
      </div>
    </div>

    <!-- Assign an existing owner or create a brand new owner account for the hotel -->
    <div class="card">
      <h2 class="card-title">{{ $t('superadmin.owner') }}</h2>
      <p class="muted">{{ $t('superadmin.ownerHint') }}</p>
      <form @submit.prevent="saveOwner" class="sub-form">
        <div class="form-group">
          <SearchableSelect v-model="ownerForm.owner_id" :options="ownerOptions" />
        </div>
        <button class="btn" :disabled="savingOwner">
          {{ savingOwner ? $t('common.saving') : $t('superadmin.saveOwner') }}
        </button>
      </form>

      <div class="branding-section">
        <h3 class="accounts-title">{{ $t('superadmin.newOwner') }}</h3>
        <form @submit.prevent="createOwner" class="sub-form">
          <div class="form-group">
            <input v-model.trim="newOwner.full_name" type="text" class="input" :placeholder="$t('superadmin.ownerNamePlaceholder')" required />
          </div>
          <div class="form-group">
            <input v-model.trim="newOwner.email" type="email" class="input" :placeholder="$t('superadmin.ownerEmailPlaceholder')" required />
          </div>
          <button class="btn" :disabled="creatingOwner">
            {{ creatingOwner ? $t('superadmin.creatingOwner') : $t('superadmin.createOwner') }}
          </button>
        </form>
      </div>
    </div>

    <!-- Payment methods the hotel accepts, and per-provider account numbers -->
    <div class="card">
      <h2 class="card-title">{{ $t('superadmin.paymentMethods') }}</h2>
      <p class="muted">
        {{ $t('superadmin.paymentMethodsHint') }}
      </p>
      <div class="method-grid">
        <label
          v-for="m in paymentMethods"
          :key="m.value"
          class="method-toggle"
          :class="{ checked: paymentForm.methods.includes(m.value) }"
        >
          <input v-model="paymentForm.methods" type="checkbox" :value="m.value" />
          <span>{{ m.label }}</span>
        </label>
      </div>

      <div class="custom-method-row">
        <input
          v-model.trim="customPaymentMethod"
          type="text"
          class="input"
          :placeholder="$t('superadmin.customPaymentMethodPlaceholder')"
          maxlength="64"
          @keyup.enter="addCustomPaymentMethod"
        />
        <button type="button" class="btn" :disabled="!customPaymentMethod" @click="addCustomPaymentMethod">
          {{ $t('superadmin.addPaymentMethod') }}
        </button>
      </div>

      <!-- Account fields only for the providers matching the enabled payment methods -->
      <div v-if="accountProviders.length" class="accounts-section">
        <h3 class="accounts-title">{{ $t('superadmin.paymentAccounts') }}</h3>
        <p class="muted">{{ $t('superadmin.paymentAccountsHint') }}</p>
        <div class="accounts-grid">
          <div v-for="p in accountProviders" :key="p" class="account-field">
            <span class="provider-head">
              <ProviderLogo :provider="p" />
              <label :for="`acc-${p}`">{{ $t(`paymentFields.providers.${p}`) }}</label>
            </span>
            <input
              :id="`acc-${p}`"
              v-model="paymentForm.accounts[p].number"
              type="text"
              class="input"
              :placeholder="$t('superadmin.accountPlaceholder')"
            />
            <div v-if="MOBILE_MONEY_PROVIDERS.includes(p)" class="account-subfields">
              <label class="account-sublabel" :for="`lipa-${p}`">{{ $t('superadmin.lipaNumberLabel') }}</label>
              <input
                :id="`lipa-${p}`"
                v-model="paymentForm.accounts[p].lipa_number"
                type="text"
                class="input"
                :placeholder="$t('superadmin.lipaNumberPlaceholder')"
              />
              <label class="account-sublabel" :for="`rcvr-${p}`">{{ $t('superadmin.receiverNameLabel') }}</label>
              <input
                :id="`rcvr-${p}`"
                v-model="paymentForm.accounts[p].name"
                type="text"
                class="input"
                :placeholder="$t('superadmin.receiverNamePlaceholder')"
              />
            </div>
          </div>
        </div>
      </div>

      <button class="btn" :disabled="savingPayment" @click="savePaymentMethods">
        {{ savingPayment ? $t('common.saving') : $t('superadmin.savePaymentMethods') }}
      </button>
    </div>
  </div>

  <div v-else-if="loading" class="alert alert-info">{{ $t('superadmin.loadingHotel') }}</div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { tenantApi, superadminReportApi, planApi } from '@/api'
import {
  ALL_PROVIDERS,
  METHOD_BANK,
  METHOD_MOBILE_MONEY,
  MOBILE_MONEY_PROVIDERS,
  PAYMENT_METHODS,
  normalizePaymentAccount,
  normalizePaymentMethods,
} from '@/utils/payments'
import ProviderLogo from '@/components/ProviderLogo.vue'
import SearchableSelect from '@/components/SearchableSelect.vue'
import { useSuperadminResult } from '@/composables/useSuperadminResult'

import { useTenantCurrency } from '@/utils/currency'

const { curCode } = useTenantCurrency()

const route = useRoute()
const { t } = useI18n()
const { showSuccess, showError, actionError } = useSuperadminResult()
const tenant = ref(null)
const analytics = ref(null)
const loading = ref(false)
const saving = ref(false)
const savingPayment = ref(false)
const savingTax = ref(false)
const savingBranding = ref(false)
const error = ref('')
const subForm = ref({ subscription_plan: 'trial', subscription_status: 'active' })
const taxForm = ref({ tin: '', vrn: '' })
const codeGenerating = ref(false)
const contactForm = ref({ hotel_name: '', contact_person: '', email: '', phone: '', address: '', city: '', country: '' })
const savingContact = ref(false)
const brandingFiles = ref({ logo: null, signature: null, stamp: null })
const owners = ref([])
const ownerForm = ref({ owner_id: '' })
const newOwner = ref({ full_name: '', email: '' })
const savingOwner = ref(false)
const creatingOwner = ref(false)
const selectedFeatures = ref([])
const featuresSaving = ref(false)
const planFeatures = ref({})
const planFeatureLabels = ref({})
const planFeaturePrices = ref({})
const planFeatureLabelsLoading = ref(true)

// Options for the subscription plan / status selects and the assign-owner select
const ownerOptions = computed(() => [
  { value: '', label: t('superadmin.noOwner') },
  ...owners.value.map((o) => ({ value: o.user_id, label: `${o.full_name} (${o.email})` })),
])

const planOptions = computed(() => [
  { value: 'trial', label: t('superadmin.planTrial') },
  ...Object.values(planFeatures.value).map((p) => ({
    value: p.slug,
    label: `${p.label} — TZS ${Number(p.price_monthly || 0).toLocaleString()}/mo`,
  })),
])

const subscriptionStatusOptions = computed(() => [
  { value: 'active', label: t('superadmin.subscriptionActive') },
  { value: 'trial', label: t('superadmin.subscriptionTrial') },
  { value: 'past_due', label: t('superadmin.subscriptionPastDue') },
  { value: 'cancelled', label: t('superadmin.subscriptionCancelled') },
])
// Static payment configuration plus the form collecting enabled methods and accounts
const customPaymentMethod = ref('')
const customPaymentLabels = ref({})
const paymentForm = ref({ methods: defaultPaymentMethods(), accounts: emptyAccounts() })
const paymentMethods = computed(() => {
  const configured = normalizePaymentMethods(tenant.value?.payment_methods)
  const values = [...new Set([...PAYMENT_METHODS, ...paymentForm.value.methods, ...configured.map((m) => m.value)])]
  return values.map((value) => {
    const configuredMethod = configured.find((m) => m.value === value)
    return {
      value,
      label: configuredMethod?.label || customPaymentLabels.value[value] || t(`paymentFields.methods.${value}`),
    }
  })
})

// Feature toggle logic.
const allFeatureKeys = computed(() => Object.keys(planFeatureLabels.value))

// The plan currently selected in the subscription form (falls back to the
// tenant's stored plan while plans are still loading).
const currentPlan = computed(() => {
  return (
    planFeatures.value[subForm.value.subscription_plan] ||
    planFeatures.value[tenant.value?.subscription_plan] ||
    null
  )
})

// Negotiation price: the selected plan's monthly price minus a credit for
// every plan feature that is toggled OFF. Internal to the superadmin panel —
// never shown to the client.
const effectiveMonthlyPrice = computed(() => {
  const plan = currentPlan.value
  if (!plan) return null
  const base = Number(plan.price_monthly || 0)
  const credits = (plan.features || []).reduce((sum, feat) => {
    if (!selectedFeatures.value.includes(feat)) {
      return sum + Number(planFeaturePrices.value[feat] || 0)
    }
    return sum
  }, 0)
  return Math.max(0, base - credits)
})

const featureGroups = computed(() => {
  const coreOps = t('superadmin.coreOperations')
  const fb = t('superadmin.foodAndBeverage')
  const ops = t('superadmin.operations')
  const proc = t('superadmin.procurement')
  const comm = t('superadmin.communication')
  const ent = t('superadmin.enterpriseGroup')
  const owner = t('superadmin.ownerPanelGroup') || 'Owner Panel'
  const groups = {
    [coreOps]: [], [fb]: [], [ops]: [], [proc]: [], [comm]: [], [ent]: [], [owner]: [],
  }
  const grouping = {
    reservations: coreOps, rooms: coreOps, guests: coreOps,
    payments: coreOps, payment_methods: coreOps, booking_requisitions: coreOps, staff: coreOps,
    profile: coreOps, reports: coreOps, overview: coreOps,
    orders: fb, menu: fb,
    housekeeping: ops, laundry: ops, fun_games: ops,
    inventory: ops, suppliers: ops, accounting: ops,
    requisitions: proc, purchase_orders: proc, goods_received: proc,
    issue_reports: comm, messages: comm, statuses: comm,
    owner_portal: ent, multi_hotel: ent, advanced_analytics: ent,
    owner_dashboard: owner, owner_booking_requests: owner, owner_listed_properties: owner,
    owner_subscriptions: owner, owner_payments_management: owner, owner_plans_pricing: owner,
    owner_revenue_analytics: owner, owner_role_management: owner, owner_notifications: owner,
    owner_system_monitoring: owner, owner_audit_logs: owner, owner_platform_settings: owner,
  }
  allFeatureKeys.value.forEach((key) => {
    const group = grouping[key] || coreOps
    groups[group].push({ key, ...planFeatureLabels.value[key] })
  })
  return Object.fromEntries(Object.entries(groups).filter(([, v]) => v.length > 0))
})

function notifySuccess(res, fallback) {
  showSuccess(res?.data?.message || fallback)
}

function notifyError(err, fallback) {
  const message = actionError(err, fallback)
  error.value = message
  showError(message)
}

async function applyFeatureSelection(next, previous = [...selectedFeatures.value]) {
  if (featuresSaving.value) return
  selectedFeatures.value = [...next]
  featuresSaving.value = true
  try {
    const res = await tenantApi.updateSubscription(route.params.id, {
      features: selectedFeatures.value,
    })
    notifySuccess(res, t('superadmin.featureUpdated'))
    await load()
  } catch (err) {
    selectedFeatures.value = [...previous]
    notifyError(err, t('superadmin.featureUpdateFailed'))
  } finally {
    featuresSaving.value = false
  }
}

function toggleFeature(key) {
  const next = selectedFeatures.value.includes(key)
    ? selectedFeatures.value.filter((feat) => feat !== key)
    : [...selectedFeatures.value, key]
  return applyFeatureSelection(next)
}

function selectAllFeatures() {
  return applyFeatureSelection([...allFeatureKeys.value])
}

function deselectAllFeatures() {
  return applyFeatureSelection([])
}

async function loadPlanFeatures({ notify = false } = {}) {
  planFeatureLabelsLoading.value = true
  try {
    const { data } = await planApi.index()
    planFeatures.value = Object.fromEntries((data.plans || []).map((p) => [p.slug, p]))
    planFeatureLabels.value = data.feature_labels || {}
    planFeaturePrices.value = data.feature_prices || {}
  } catch (err) {
    if (notify) notifyError(err, t('superadmin.failedToLoadFeatures'))
  } finally {
    planFeatureLabelsLoading.value = false
  }
}

function planFeatureKeys(plan = tenant.value?.subscription_plan) {
  const planKey = planFeatures.value[plan] ? plan : (plan === 'trial' ? 'starter' : 'enterprise')
  return planFeatures.value[planKey]?.features || allFeatureKeys.value
}

async function resetFeatureSelection() {
  await loadPlanFeatures({ notify: true })
  return applyFeatureSelection(planFeatureKeys())
}

function seedFeaturesFromTenant() {
  if (tenant.value?.features && tenant.value.features.length) {
    selectedFeatures.value = [...tenant.value.features]
  } else {
    selectedFeatures.value = [...planFeatureKeys(tenant.value?.subscription_plan)]
  }
}

/**
 * Returns a fresh copy of the default payment method list.
 * @returns {string[]} All supported payment method codes.
 */
function defaultPaymentMethods() {
  return PAYMENT_METHODS.slice()
}

function addCustomPaymentMethod() {
  const label = customPaymentMethod.value.trim()
  const value = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64)
  if (!value) return
  customPaymentLabels.value = { ...customPaymentLabels.value, [value]: label }
  if (!paymentForm.value.methods.includes(value)) paymentForm.value.methods.push(value)
  customPaymentMethod.value = ''
}

/**
 * Builds the per-provider account form entries in the object shape (number /
 * lipa_number / name). Bank providers only use the number field.
 * @returns {Object<string, Object<string, string>>} Map of provider code to account fields.
 */
function emptyAccounts() {
  return Object.fromEntries(
    ALL_PROVIDERS.map((p) => [
      p,
      MOBILE_MONEY_PROVIDERS.includes(p)
        ? { number: '', lipa_number: '', name: '' }
        : { number: '' },
    ]),
  )
}

/** Providers worth configuring, based on which methods the hotel enables. */
const accountProviders = computed(() => {
  const enabled = paymentForm.value.methods
  return ALL_PROVIDERS.filter((p) =>
    enabled.includes(MOBILE_MONEY_PROVIDERS.includes(p) ? METHOD_MOBILE_MONEY : METHOD_BANK),
  )
})

/**
 * Maps a tenant status to the CSS class used for its badge colour.
 * @param {string} s - The tenant status (active, pending, suspended, cancelled).
 * @returns {string} The badge CSS class.
 */
function statusBadge(s) {
  const map = { active: 'badge-green', pending: 'badge-yellow', suspended: 'badge-red', cancelled: 'badge-gray' }
  return map[s] || 'badge-gray'
}

/** Loads the tenant and its analytics, and seeds every edit form from the response. */
async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await tenantApi.show(route.params.id)
    tenant.value = res.data.data || res.data.tenant || res.data
    subForm.value.subscription_plan = tenant.value.subscription_plan
    subForm.value.subscription_status = tenant.value.subscription_status
    taxForm.value.tin = tenant.value.tin || ''
    taxForm.value.vrn = tenant.value.vrn || ''
    contactForm.value.hotel_name = tenant.value.hotel_name || ''
    contactForm.value.contact_person = tenant.value.contact_person || ''
    contactForm.value.email = tenant.value.email || ''
    contactForm.value.phone = tenant.value.phone || ''
    contactForm.value.address = tenant.value.address || ''
    contactForm.value.city = tenant.value.city || ''
    contactForm.value.country = tenant.value.country || ''
    ownerForm.value.owner_id = tenant.value.owner_id || ''
    const configuredMethods = normalizePaymentMethods(tenant.value.payment_methods)
    paymentForm.value.methods = configuredMethods.length
      ? configuredMethods.map((m) => m.value)
      : defaultPaymentMethods()
    customPaymentLabels.value = Object.fromEntries(
      configuredMethods
        .filter((m) => m.label && !PAYMENT_METHODS.includes(m.value))
        .map((m) => [m.value, m.label]),
    )
    const accounts = tenant.value.payment_accounts || {}
    ALL_PROVIDERS.forEach((p) => {
      paymentForm.value.accounts[p] =
        normalizePaymentAccount(accounts[p]) ||
        (MOBILE_MONEY_PROVIDERS.includes(p) ? { number: '', lipa_number: '', name: '' } : { number: '' })
    })
    seedFeaturesFromTenant()
  } catch (err) {
    error.value = err.response?.data?.message || t('superadmin.failedToLoad')
  }

  try {
    const res = await superadminReportApi.tenantAnalytics(route.params.id)
    analytics.value = res.data
  } catch {
    analytics.value = null
  }
  loading.value = false
}

/** Persists the chosen subscription plan, status, and feature flags. */
async function updateSubscription() {
  saving.value = true
  error.value = ''
  try {
    const payload = { ...subForm.value, features: selectedFeatures.value }
    const res = await tenantApi.updateSubscription(route.params.id, payload)
    notifySuccess(res, t('superadmin.subscriptionUpdated'))
    await load()
  } catch (err) {
    notifyError(err, t('superadmin.subscriptionUpdateError'))
  } finally {
    saving.value = false
  }
}

/** Saves the hotel's TIN and VRN tax numbers. */
async function saveTaxDetails() {
  savingTax.value = true
  error.value = ''
  try {
    const res = await tenantApi.update(route.params.id, {
      tin: taxForm.value.tin || null,
      vrn: taxForm.value.vrn || null,
    })
    tenant.value.tin = res.data.tenant?.tin ?? taxForm.value.tin
    tenant.value.vrn = res.data.tenant?.vrn ?? taxForm.value.vrn
    notifySuccess(res, t('superadmin.taxDetailsSaved'))
  } catch (err) {
    notifyError(err, t('superadmin.taxDetailsSaveError'))
  } finally {
    savingTax.value = false
  }
}

/** Saves the hotel's business name and public contact details. */
async function saveContact() {
  savingContact.value = true
  error.value = ''
  try {
    const res = await tenantApi.update(route.params.id, {
      hotel_name: contactForm.value.hotel_name || null,
      contact_person: contactForm.value.contact_person || null,
      email: contactForm.value.email || null,
      phone: contactForm.value.phone || null,
      address: contactForm.value.address || null,
      city: contactForm.value.city || null,
      country: contactForm.value.country || null,
    })
    const updated = res.data.tenant || res.data.data || res.data
    ;['hotel_name', 'contact_person', 'email', 'phone', 'address', 'city', 'country'].forEach((key) => {
      if (updated[key] !== undefined) tenant.value[key] = updated[key]
    })
    notifySuccess(res, t('superadmin.updateSuccess'))
  } catch (err) {
    notifyError(err, t('superadmin.updateError'))
  } finally {
    savingContact.value = false
  }
}

async function generateCode() {
  codeGenerating.value = true
  error.value = ''
  try {
    const res = await tenantApi.generateRegistrationCode(route.params.id)
    tenant.value.registration_code = res.data.registration_code || res.data.tenant?.registration_code || ''
    notifySuccess(res, t('superadmin.codeGenerated'))
  } catch (err) {
    notifyError(err, t('superadmin.codeGenerateError'))
  } finally {
    codeGenerating.value = false
  }
}

/** Downloads a JSON backup of this hotel's operational data. */
async function downloadBackup() {
  error.value = ''
  try {
    const res = await tenantApi.backup(route.params.id)
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `backup-${tenant.value.hotel_name}-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    notifySuccess(null, t('superadmin.backupDownloaded'))
  } catch (err) {
    notifyError(err, t('superadmin.backupFailed'))
  }
}

/**
 * Stores the selected image file ('logo', 'signature' or 'stamp') for the
 * branding upload.
 * @param {Event} event - The file input change event.
 * @param {string} key - Which branding asset the input belongs to.
 */
function onBrandingFile(event, key) {
  brandingFiles.value[key] = event.target.files?.[0] || null
}

/** Uploads the logo/signature/stamp images and updates their URLs on the tenant. */
async function saveBranding() {
  savingBranding.value = true
  error.value = ''
  try {
    const fd = new FormData()
    if (brandingFiles.value.logo) fd.append('logo', brandingFiles.value.logo)
    if (brandingFiles.value.signature) fd.append('signature', brandingFiles.value.signature)
    if (brandingFiles.value.stamp) fd.append('stamp', brandingFiles.value.stamp)
    const res = await tenantApi.uploadBranding(route.params.id, fd)
    tenant.value.logo_url = res.data.tenant?.logo_url ?? tenant.value.logo_url
    tenant.value.signature_url = res.data.tenant?.signature_url ?? null
    tenant.value.stamp_url = res.data.tenant?.stamp_url ?? null
    brandingFiles.value = { logo: null, signature: null, stamp: null }
    notifySuccess(res, t('superadmin.brandingSaved'))
  } catch (err) {
    notifyError(err, t('superadmin.brandingSaveError'))
  } finally {
    savingBranding.value = false
  }
}

/**
 * Removes one of the branding assets by telling the API to clear its image.
 * @param {string} asset - The asset to remove ('logo', 'signature' or 'stamp').
 */
async function removeBranding(asset) {
  savingBranding.value = true
  error.value = ''
  try {
    const fd = new FormData()
    fd.append(`remove_${asset}`, '1')
    const res = await tenantApi.uploadBranding(route.params.id, fd)
    tenant.value.logo_url = res.data.tenant?.logo_url ?? null
    tenant.value.signature_url = res.data.tenant?.signature_url ?? null
    tenant.value.stamp_url = res.data.tenant?.stamp_url ?? null
    notifySuccess(res, t('superadmin.brandingRemoved'))
  } catch (err) {
    notifyError(err, t('superadmin.brandingSaveError'))
  } finally {
    savingBranding.value = false
  }
}

/** Assigns an existing owner account to this tenant. */
async function saveOwner() {
  savingOwner.value = true
  error.value = ''
  try {
    const res = await tenantApi.update(route.params.id, { owner_id: ownerForm.value.owner_id || null })
    tenant.value.owner_id = res.data.tenant?.owner_id ?? ownerForm.value.owner_id
    notifySuccess(res, t('superadmin.ownerSaved'))
  } catch (err) {
    notifyError(err, t('superadmin.ownerSaveError'))
  } finally {
    savingOwner.value = false
  }
}

/** Creates a new owner account, reloads the owner list and selects the new owner. */
async function createOwner() {
  creatingOwner.value = true
  error.value = ''
  try {
    const res = await tenantApi.createOwner(newOwner.value)
    newOwner.value = { full_name: '', email: '' }
    await loadOwners()
    if (res.data.owner?.user_id) {
      ownerForm.value.owner_id = res.data.owner.user_id
    }
    notifySuccess(res, t('superadmin.ownerCreated'))
  } catch (err) {
    notifyError(err, t('superadmin.ownerCreateError'))
  } finally {
    creatingOwner.value = false
  }
}

/** Loads the pool of owners available for assignment. */
async function loadOwners() {
  try {
    const res = await tenantApi.owners()
    owners.value = res.data.owners || []
  } catch {
    owners.value = []
  }
}

/** Persists the enabled payment methods and their (non-empty) account details. */
async function savePaymentMethods() {
  savingPayment.value = true
  error.value = ''
  try {
    const accounts = Object.fromEntries(
      ALL_PROVIDERS.map((p) => [p, normalizePaymentAccount(paymentForm.value.accounts[p])]).filter(
        ([, v]) => !!v,
      ),
    )
    const methods = paymentForm.value.methods.map((value) =>
      customPaymentLabels.value[value] ? { value, label: customPaymentLabels.value[value] } : value,
    )
    const res = await tenantApi.update(route.params.id, {
      payment_methods: methods,
      payment_accounts: accounts,
    })
    tenant.value.payment_methods = methods
    tenant.value.payment_accounts = res.data.tenant?.payment_accounts || accounts
    notifySuccess(res, t('superadmin.paymentMethodsSaved'))
  } catch (err) {
    notifyError(err, t('superadmin.paymentMethodsSaveError'))
  } finally {
    savingPayment.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadPlanFeatures(), load()])
  seedFeaturesFromTenant()
  loadOwners()
})
</script>

<style scoped>
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  text-decoration: none;
  color: #0e7490;
  font-weight: 600;
  margin-bottom: 16px;
}

.detail-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 16px;
}

.muted {
  color: #64748b;
  font-size: 13px;
}

.sub-form {
  margin-top: 16px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
  align-items: end;
}

.code-form {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  flex-wrap: wrap;
}

.code-label {
  font-size: 13px;
  font-weight: 600;
  color: #888;
}

.code-value {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 1px;
}

.method-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
  margin: 16px 0;
}

.method-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.method-toggle.checked {
  border-color: #005EB8;
  background: #f0f7ff;
}

.method-toggle input {
  accent-color: #005EB8;
}

.custom-method-row {
  display: flex;
  gap: 8px;
  margin: -4px 0 16px;
  max-width: 420px;
}

.custom-method-row .input {
  flex: 1;
}

.accounts-section {
  margin: 20px 0;
  padding-top: 16px;
  border-top: 1px solid #e2e8f0;
}

.accounts-title {
  font-size: 15px;
  margin: 0 0 4px;
}

.accounts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 14px;
  margin: 14px 0;
}

.account-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.provider-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 13px;
}

.account-subfields {
  display: grid;
  gap: 4px;
}

.account-sublabel {
  font-size: 12px;
  color: #64748b;
  margin-top: 4px;
}

.branding-section {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid #e2e8f0;
}

.branding-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
  margin: 14px 0;
}

.branding-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.branding-preview {
  display: flex;
  align-items: center;
  gap: 12px;
}

.branding-preview img {
  height: 56px;
  padding: 6px;
  border: 1px dashed #cbd5e1;
  border-radius: 8px;
  background: #fff;
}

.btn-link {
  background: none;
  border: none;
  padding: 0;
  color: #b91c1c;
  font-size: 13px;
  cursor: pointer;
  text-decoration: underline;
}

/* Feature toggles */
.feature-quick-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
}

.feature-groups {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.feature-group-title {
  font-size: 14px;
  font-weight: 700;
  color: #334155;
  margin: 0 0 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid #e2e8f0;
}

.feature-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 8px;
}

.feature-toggle {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s;
  background: #fff;
}

.feature-toggle:hover {
  border-color: #93c5fd;
  background: #f0f7ff;
}

.feature-toggle:has(.feature-checkbox:checked) {
  border-color: #3b82f6;
  background: #eff6ff;
}

.feature-checkbox {
  margin-top: 2px;
  width: 16px;
  height: 16px;
  accent-color: #2563eb;
  flex-shrink: 0;
}

.feature-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.feature-name {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
}

.feature-desc {
  font-size: 11px;
  color: #94a3b8;
  line-height: 1.4;
}

.feature-count {
  margin-top: 16px;
  font-size: 13px;
  color: #64748b;
}

.negotiated-price {
  margin-top: 14px;
  padding: 10px 14px;
  border: 1px dashed #cbd5e1;
  border-radius: 8px;
  background: #f8fafc;
  font-size: 14px;
  color: #334155;
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.negotiated-price-label {
  font-weight: 600;
}

.negotiated-price-note {
  font-size: 12px;
  color: #94a3b8;
  width: 100%;
}
</style>
