<!--
  PaymentMethodSelect — payment method picker with a dependent provider
  picker. The provider dropdown appears only for methods that need one
  (mobile money, bank), and a notice tells the receptionist which payment
  status the chosen method will create on save.
-->

<template>
  <div class="form-group">
    <label :for="`${uid}-method`">
      {{ $t('paymentFields.method') }}<span v-if="required" class="req">*</span>
    </label>
    <SearchableSelect
      :id="`${uid}-method`"
      :model-value="method"
      :options="methodOptions"
      :required="required"
      :disabled="disabled"
      @update:model-value="onMethodChange"
    />
  </div>

  <!-- Only mobile money and banks have a provider to choose. -->
  <div v-if="providers.length" class="form-group">
    <label :for="`${uid}-provider`"> {{ providerLabel }}<span class="req">*</span> </label>
    <SearchableSelect
      :id="`${uid}-provider`"
      :model-value="provider"
      :options="providerOptions"
      :empty-label="$t('paymentFields.selectProvider')"
      required
      :disabled="disabled"
      @update:model-value="onProviderChange"
    >
      <template #option="{ option }">
        <span class="provider-option">
          <ProviderLogo :provider="option.value" />
          <span>{{ option.label }}</span>
        </span>
      </template>
    </SearchableSelect>
    <p v-if="selectedAccountLabel" class="account-hint">{{ selectedAccountLabel }}</p>
  </div>

  <!-- Tells the receptionist what the payment status will be on save. -->
  <div v-if="notice" class="form-full">
    <p class="method-notice" :class="noticeClass">
      <i :class="noticeIcon" />
      <span>{{ notice }}</span>
    </p>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useI18n } from 'vue-i18n'
import {
  PAYMENT_METHODS,
  METHOD_BANK,
  METHOD_CRYPTO_WALLET,
  accountLabel,
  dedupeMobileAliases,
  effectivePaymentMethods,
  isAutoPaid,
  providerLabel as paymentProviderLabel,
  providersFor,
  requiresConfirmation,
} from '@/utils/payments'
import { useAuthStore } from '@/stores/auth'
import SearchableSelect from '@/components/SearchableSelect.vue'
import ProviderLogo from '@/components/ProviderLogo.vue'

// Props: the selected method/provider (owned by the parent), plus form flags
// and the list of methods to offer. Emits update the method and provider.
const props = defineProps({
  method: { type: String, default: '' },
  provider: { type: String, default: '' },
  account: { type: String, default: '' },
  accounts: { type: Object, default: null },
  required: { type: Boolean, default: true },
  disabled: { type: Boolean, default: false },
  methods: { type: Array, default: () => PAYMENT_METHODS },
})

// v-model updates for the parent's method, provider and account values.
const emit = defineEmits(['update:method', 'update:provider', 'update:account'])

const { t, te } = useI18n()
const authStore = useAuthStore()
// Scopes the label/datalist ids so several instances can coexist on a page.
const uid = `pay-${Math.random().toString(36).slice(2, 8)}`

// Derived options and labels: providers available for the chosen method, the
// method/provider dropdown options, and the label for the provider field.
const accounts = computed(() => props.accounts || authStore.user?.tenant?.payment_accounts || {})

function translatedMethodLabel(value) {
  const key = `paymentFields.methods.${value}`
  return te(key) ? t(key) : humanizeValue(String(value || ''))
}
const providers = computed(() => dedupeMobileAliases(providersFor(props.method, accounts.value), props.method, { selected: props.provider, accounts: accounts.value }))

watch(providers, (list) => {
  if (!list.length) return
  if (props.provider && list.includes(props.provider)) return
  const next = list[0]
  emit('update:provider', next)
  emit('update:account', accountLabel(next, accounts.value))
}, { immediate: true })
const selectedAccountLabel = computed(() => props.account || accountLabel(props.provider, accounts.value))

const methodOptions = computed(() => {
  const configured = authStore.user?.tenant?.payment_methods || []
  const source = props.methods === PAYMENT_METHODS ? effectivePaymentMethods(configured, PAYMENT_METHODS) : props.methods
  return (Array.isArray(source) ? source : []).map((method) => {
    const value = typeof method === 'string' ? method : String(method.value ?? method.key ?? method.name ?? '').trim()
    return {
      value,
      label: method.label || translatedMethodLabel(value),
    }
  }).filter((method) => method.value)
})
const providerOptions = computed(() =>
  providers.value.map((provider) => ({
    value: provider,
    label: accountLabel(provider, accounts.value) || (te(`paymentFields.providers.${provider}`) ? t(`paymentFields.providers.${provider}`) : paymentProviderLabel(provider)),
  })),
)

const providerLabel = computed(() => {
  if (props.method === METHOD_BANK) return t('paymentFields.bank')
  if (props.method === METHOD_CRYPTO_WALLET) return te('paymentFields.cryptoWallet') ? t('paymentFields.cryptoWallet') : 'Crypto Wallet'
  return t('paymentFields.wallet')
})

/**
 * Explains the consequence of the chosen method: Selcom is settled instantly,
 * mobile money has to be confirmed at the desk.
 */
const notice = computed(() => {
  if (isAutoPaid(props.method)) return t('paymentFields.selcomNotice')
  if (requiresConfirmation(props.method)) return t('paymentFields.mobileMoneyNotice')
  return ''
})

const noticeClass = computed(() => (isAutoPaid(props.method) ? 'is-paid' : 'is-pending'))

const noticeIcon = computed(() =>
  isAutoPaid(props.method) ? 'fas fa-circle-check' : 'fas fa-clock',
)

/**
 * Reacts to a method selection: propagates the new method and drops the old
 * provider, which no longer belongs to the newly chosen method.
 *
 * @param {string} value - Newly selected payment method key.
 */
function onMethodChange(value) {
  emit('update:method', value)
  // The old provider belongs to the old method, so drop it.
  emit('update:provider', '')
  emit('update:account', '')
}

function onProviderChange(value) {
  emit('update:provider', value)
  emit('update:account', accountLabel(value, accounts.value))
}
</script>

<style scoped>
.req {
  color: #c0392b;
  margin-left: 2px;
}

.method-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 16px;
  padding: 10px 14px;
  border-radius: 4px;
  font-size: 13px;
  line-height: 1.4;
}

.method-notice.is-paid {
  background: #eafaf1;
  color: #1e8449;
}

.method-notice.is-pending {
  background: #fef9e7;
  color: #856f00;
}

.provider-option {
  display: flex;
  align-items: center;
  gap: 8px;
}

.account-hint {
  margin: 6px 0 0;
  color: #6b7280;
  font-size: 12px;
}
</style>
