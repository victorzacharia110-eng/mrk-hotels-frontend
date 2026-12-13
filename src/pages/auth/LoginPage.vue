<!--
  LoginPage.vue
  Staff sign-in page for the MRK Hotels back-office (public route).
  Features: two switchable sign-in modes — the classic email + password form
  and an iPOS-style 4-digit PIN mode with an on-screen keypad that
  auto-submits once the PIN is complete — plus localized per-field
  validation, password visibility toggle, server-error surfacing, one-time
  password-rotation toast, and role-based redirects (superadmin / owner /
  staff) after a successful login.
-->

<template>
  <div class="auth-page">
    <div class="auth-card">
      <!-- Brand header: hotel logo and localized subtitle -->
      <div class="auth-header">
        <span class="logo-wrap">
          <span class="logo-icon"><i class="fas fa-hotel"></i></span>
          <HolidayDecor v-if="holiday" :holiday="holiday" />
        </span>
        <h1>MRK Hotels</h1>
        <p>{{ $t('auth.signInSubtitle') }}</p>
      </div>

      <!-- Sign-in mode switcher: classic password form vs. iPOS-style PIN keypad.
           Hidden while an OTP challenge is pending so it can't wipe it. -->
      <div v-if="savedProfiles.length && !deviceVerify.required" class="saved-profiles">
        <div class="saved-profiles-head">
          <span class="saved-label">{{ $t('auth.savedProfiles') }}</span>
          <button type="button" class="saved-profile add-profile" :disabled="loading" @click="addAccount">
            <i class="fas fa-plus"></i> {{ $t('auth.addAccount') }}
          </button>
        </div>
        <div class="profile-picker">
          <input v-model="profileQuery" type="search" class="profile-search" :placeholder="$t('auth.searchSavedAccounts')"
            @focus="onEmailFocus" @input="showProfileList = true" @blur="hideProfileList" />
          <div v-if="showProfileList && filteredProfiles.length" class="profile-list">
            <button v-for="profile in filteredProfiles" :key="profile.email" type="button" class="profile-item"
              :class="{ active: selectedProfile === profile.email }" :disabled="loading" @mousedown.prevent="selectProfile(profile)">
              <span class="profile-email">{{ profile.email }}</span>
              <span class="profile-code" v-if="profile.property_code">{{ profile.property_code }}</span>
            </button>
          </div>
        </div>
      </div>

      <div v-if="!deviceVerify.required" class="mode-switch">
        <button type="button" class="mode-btn" :class="{ active: mode === 'password' }" :disabled="loading"
          @click="switchMode('password')"><i class="fas fa-keyboard"></i> {{ $t('auth.modePassword') }}</button>
        <button v-if="canUsePin" type="button" class="mode-btn" :class="{ active: mode === 'pin' }" :disabled="loading"
          @click="switchMode('pin')"><i class="fas fa-calculator"></i> {{ $t('auth.modePin') }}</button>
      </div>

      <!-- Sign-in form: validates on blur/input, submits via handleLogin (browser validation disabled in favour of custom messages) -->
      <form v-if="mode === 'password' && !deviceVerify.required" @submit.prevent="handleLogin" novalidate>
        <!-- Email field; error appears only after the field is touched -->
        <div class="form-group" :class="{ 'has-error': errors.email }">
          <label>{{ $t('auth.email') }}</label>
          <input ref="emailInput" v-model="form.email" type="email" :placeholder="$t('auth.emailPlaceholder')" autocomplete="username"
            @focus="onEmailFocus" @blur="touch('email'); hideProfileList()" @input="onEmailInput" />

          <span class="field-error" v-if="errors.email"><i class="fas fa-exclamation-triangle"></i> {{
            errors.email }}</span>
        </div>

        <!-- Password field with show/hide visibility toggle -->
        <div class="form-group" :class="{ 'has-error': errors.password }">
          <label>{{ $t('common.password') }}</label>
          <div class="password-input-wrap">
            <input ref="passwordInput" v-model="form.password" :type="showPw ? 'text' : 'password'"
              :placeholder="$t('auth.passwordPlaceholder')" autocomplete="current-password" @blur="touch('password')"
              @input="validateField('password')" />
            <button type="button" class="pw-toggle" @click="showPw = !showPw"><i
                :class="showPw ? 'fas fa-eye-slash' : 'fas fa-eye'"></i></button>
          </div>
          <span class="field-error" v-if="errors.password"><i class="fas fa-exclamation-triangle"></i> {{
            errors.password }}</span>
        </div>

        <!-- Property code field (disambiguates email shared across hotels) -->
        <div class="form-group" :class="{ 'has-error': errors.property_code }">
          <label>{{ $t('auth.hotelCode', 'Property code') }}</label>
          <input id="login-property-code" v-model="form.property_code" type="text" inputmode="numeric" maxlength="6" placeholder="000000"
            autocomplete="off" @blur="touch('property_code')" @input="onPropertyCodeInput" />
          <span class="field-error" v-if="errors.property_code"><i class="fas fa-exclamation-triangle"></i> {{
            errors.property_code }}</span>
        </div>

        <!--
          Device trust is what makes PIN sign-in possible later: without it the
          login never asks for the one-time code, the browser never receives a
          device key, and the PIN keypad can only answer "this device is not
          trusted". On by default; untick for a shared/public machine.
        -->
        <label v-if="!canUsePin" class="trust-device">
          <input v-model="form.trust_device" type="checkbox" />
          <span>
            <strong>{{ $t('auth.trustDeviceLabel') }}</strong>
            <small>{{ $t('auth.trustDeviceHint') }}</small>
          </span>
        </label>

        <!-- Authentication failures returned by the API -->
        <div class="server-errors" v-if="serverErrors.length > 0">
          <div v-for="(msg, i) in serverErrors" :key="i" class="server-error"><i class="fas fa-exclamation-circle"></i>
            {{ msg }}</div>
        </div>

        <!-- Submit stays disabled while the login request is in flight -->
        <button type="submit" class="btn btn-primary full-width" :disabled="loading"><i
            class="fas fa-right-to-bracket"></i> {{ loading ? $t('auth.signInLoading') : $t('auth.signIn') }}</button>
      </form>

      <!--
        Device trust verification step (one-time code + trust duration).
        It is a SIBLING of the password form, not a child: the form hides
        itself while a challenge is pending, so nesting this step inside it
        would render nothing at all — the exact bug that left staff with an
        OTP in hand and no box to type it into.
      -->
      <div v-if="mode === 'password' && deviceVerify.required" class="device-verify">
        <p class="pin-hint">{{ $t('auth.verifyDevicePrompt') }}</p>
        <p class="pin-hint" v-if="deviceVerify.email"><small>{{ $t('auth.sentTo', 'Sent to:') }} {{
            deviceVerify.email }}</small></p>
        <p class="pin-hint" v-if="deviceVerify.phone"><small>{{ $t('auth.sentTo', 'Sent to:') }} {{
            deviceVerify.phone }}</small></p>

        <div class="form-group" :class="{ 'has-error': errors.code }">
          <label>{{ $t('auth.verificationCode', 'Verification code') }}</label>
          <input v-model="deviceVerify.code" type="text" inputmode="numeric" autocomplete="one-time-code"
            placeholder="123456" maxlength="10" @input="deviceVerify.code = deviceVerify.code.replace(/[^0-9]/g, '')" />
        </div>

        <div class="form-group">
          <label>{{ $t('auth.trustDuration', 'Trust this device for') }}</label>
          <select v-model.number="deviceVerify.trustMonths" class="form-control">
            <option v-for="m in trustOptions" :key="m" :value="m">{{ m }} {{ m === 1 ? 'month' : 'months' }}
            </option>
          </select>
        </div>

        <div class="server-errors" v-if="serverErrors.length > 0">
          <div v-for="(msg, i) in serverErrors" :key="i" class="server-error"><i class="fas fa-exclamation-circle"></i>
            {{ msg }}</div>
        </div>

        <button type="button" class="btn btn-primary full-width" :disabled="loading" @click="submitDeviceVerification">
          <i class="fas fa-shield-check"></i> {{ loading ? $t('auth.signInLoading') : 'Verify and sign in' }}
        </button>
        <button type="button" class="btn btn-secondary full-width" style="margin-top:10px;"
          :disabled="loading || resendCooldown > 0" @click="resendDeviceCode">
          <i class="fas fa-rotate"></i> {{ resendCooldown > 0 ? ('Resend (' + resendCooldown + 's)') : 'Resend code' }}
        </button>
        <button type="button" class="btn btn-secondary full-width" style="margin-top:10px;" :disabled="loading"
          @click="deviceVerify.required = false">
          Back
        </button>
      </div>

      <!-- PIN sign-in mode: just the 4-digit PIN entered via the on-screen keypad; auto-submits at 4 digits -->
      <div v-if="mode === 'pin' && canUsePin && !deviceVerify.required" class="pin-mode">
        <div class="form-group pin-identifier">
          <label>{{ $t('auth.pinIdentifier') }}</label>
          <input v-model.trim="pinForm.identifier" type="text" autocomplete="username"
            :placeholder="$t('auth.pinIdentifierPlaceholder')" />
        </div>
        <!-- 4-dot progress indicator; dots fill as PIN digits are entered -->
        <div class="pin-dots">
          <span v-for="i in 4" :key="i" class="pin-dot" :class="{ filled: pinForm.pin.length >= i }"></span>
        </div>
        <p class="pin-hint">{{ $t('auth.enterPin') }}</p>
        <span class="field-error pin-error" v-if="errors.pin"><i class="fas fa-exclamation-triangle"></i> {{
          errors.pin }}</span>

        <!-- PIN-mode authentication failures, surfaced in the same style as password-mode server errors -->
        <div class="server-errors" v-if="serverErrors.length > 0">
          <div v-for="(msg, i) in serverErrors" :key="i" class="server-error"><i class="fas fa-exclamation-circle"></i>
            {{ msg }}</div>
        </div>

        <!-- On-screen numeric keypad: 'C' empties the PIN, the delete key removes the last digit; disabled while signing in -->
        <div class="pin-keypad">
          <button v-for="digit in keypadDigits" :key="digit" type="button" class="pin-key" :disabled="loading"
            @click="pressDigit(digit)">{{ digit }}</button>
          <button type="button" class="pin-key pin-key-action" :disabled="loading" :aria-label="$t('auth.clearPin')"
            :title="$t('auth.clearPin')" @click="pressClear">C</button>
          <button type="button" class="pin-key" :disabled="loading" @click="pressDigit('0')">0</button>
          <button type="button" class="pin-key pin-key-action" :disabled="loading" :aria-label="$t('auth.backspacePin')"
            :title="$t('auth.backspacePin')" @click="pressBackspace"><i class="fas fa-delete-left"></i></button>
        </div>
      </div>

      <!-- Link back to the public landing page -->
      <p class="auth-link home-link">
        <router-link to="/"><i class="fas fa-arrow-left"></i> {{ $t('common.backToHome') }}</router-link>
      </p>

      <!-- Small app footer: version, short description and copyright -->
      <footer class="auth-footer">
        <p class="home-version">{{ $t('common.version') }} {{ appVersion }}</p>
        <p class="home-version">{{ $t('auth.appInfo') }}</p>
        <p class="home-version">{{ $t('footer.copyright', { year }) }}</p>
      </footer>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { resolveLanding } from '@/router'
import { useAuthStore } from '@/stores/auth'
import { useSessionStore } from '@/stores/session'
import { useHoliday } from '@/composables/useHoliday'
import HolidayDecor from '@/components/HolidayDecor.vue'
import versionData from '@/version.json'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const sessionStore = useSessionStore()
const appVersion = versionData.version
const year = new Date().getFullYear()

const { holiday } = useHoliday()

// Login form model, per-field validation errors, server errors and UI flags.
const form = ref({ email: '', password: '', property_code: '', trust_device: true })
const errors = ref({})
const serverErrors = ref([])
const touched = ref({})
const loading = ref(false)
const showPw = ref(false)

// Sign-in mode: 'password' (classic form) or 'pin' (iPOS-style keypad).
const mode = ref('password')
// PIN-mode model: an optional email/registration number plus the 4-digit PIN.
const pinForm = ref({ identifier: '', pin: '' })
// Keypad digit keys 1-9; the bottom row (clear, 0, backspace) is rendered separately.
const keypadDigits = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

// Device trust two-step flow (email + OTP + trust duration).
const deviceVerify = ref({
  required: false,
  challenge: '',
  email: '',
  phone: '',
  code: '',
  trustMonths: 3,
})
const trustOptions = [1, 3, 6]

function describeDevice() {
  const clientHints = navigator.userAgentData
  if (clientHints?.brands?.length) {
    return `${clientHints.brands[0].brand} ${clientHints.brands[0].version} on ${clientHints.platform || 'this device'}`.trim()
  }

  const ua = navigator.userAgent || ''
  const browser = ua.match(/(Edg|Chrome|Firefox|Safari|Opera)\/[\d.]+/)?.[0] || 'Browser'
  const os = ua.match(/Windows NT [\d.]+|Mac OS X [\d_]+|Android [\d.]+|iPhone OS [\d_]+|Linux/)?.[0] || 'this device'

  return `${browser} on ${os}`.trim()
}

const resendCooldown = ref(0)
const savedProfiles = ref([])
const selectedProfile = ref('')
const forcePasswordLogin = ref(false)
const hasTrustedDevice = ref(authStore.isTrustedDevice())
const canUsePin = computed(() => hasTrustedDevice.value && !forcePasswordLogin.value)
let resendTimer = null

const emailInput = ref(null)
const passwordInput = ref(null)
const profileQuery = ref('')
const showProfileList = ref(false)

const filteredProfiles = computed(() => {
  const q = profileQuery.value.trim().toLowerCase()
  const list = savedProfiles.value || []
  if (!q) return list
  return list.filter((p) => String(p.email || '').toLowerCase().includes(q))
})

onMounted(() => {
  hasTrustedDevice.value = authStore.isTrustedDevice()
  if (!hasTrustedDevice.value) {
    forcePasswordLogin.value = true
    mode.value = 'password'
  }
  savedProfiles.value = authStore.loginProfiles()
  if (savedProfiles.value.length) selectProfile(savedProfiles.value[0])
})

function selectProfile(profile) {
  selectedProfile.value = profile.email
  form.value.email = profile.email
  form.value.property_code = profile.property_code || ''
  form.value.password = ''
  pinForm.value.identifier = profile.email
  profileQuery.value = profile.email
  showProfileList.value = false
  serverErrors.value = []
  delete errors.value.password
  nextTick(() => passwordInput.value?.focus())
}

function addAccount() {
  selectedProfile.value = ''
  form.value.email = ''
  form.value.password = ''
  form.value.property_code = ''
  pinForm.value.identifier = ''
  profileQuery.value = ''
  showProfileList.value = false
  nextTick(() => emailInput.value?.focus())
}

function onEmailInput() {
  selectedProfile.value = ''
  profileQuery.value = form.value.email
  showProfileList.value = true
  validateField('email')
}

function onEmailFocus() {
  profileQuery.value = form.value.email
  showProfileList.value = !!savedProfiles.value.length
}

function hideProfileList() {
  setTimeout(() => { showProfileList.value = false }, 120)
}

function onPropertyCodeInput(event) {
  form.value.property_code = String(event?.target?.value ?? '').replace(/\D/g, '').slice(0, 6)
  if (event?.target) event.target.value = form.value.property_code
  validateField('property_code')
}

/**
 * Marks a form field as touched (so its errors show once blurred).
 * @param {string} field - Key of the form model ('email' | 'password').
 */
function touch(field) {
  touched.value[field] = true
}

/**
 * Validates a single field when it has been touched or already contains a value.
 * Skips untouched, empty fields so the form does not scream errors on first paint.
 * @param {string} field - Key of the form model to validate ('email' | 'password').
 */
function validateField(field) {
  const value = form.value[field]
  if (!touched.value[field] && !value) return

  switch (field) {
    case 'email':
      if (!form.value.email.trim()) errors.value.email = t('auth.validation.emailRequired')
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.value.email)) errors.value.email = t('auth.validation.emailInvalid')
      else delete errors.value.email
      break
    case 'password':
      if (!form.value.password) errors.value.password = t('auth.validation.passwordRequired')
      else delete errors.value.password
      break
    case 'property_code':
      if (!/^\d{6}$/.test(String(value || '').trim())) errors.value.property_code = t('auth.validation.propertyCodeInvalid')
      else delete errors.value.property_code
      break
  }
}

/**
 * Validates every field and returns true only when the whole form is valid.
 * Forces all fields to "touched" so every error becomes visible on submit.
 * @returns {boolean} True when neither email nor password has an error.
 */
function validateAll() {
  ;['email', 'password', 'property_code'].forEach((f) => {
    touched.value[f] = true
    validateField(f)
  })
  return !errors.value.email && !errors.value.password && !errors.value.property_code
}

/**
 * Performs the login, redirecting by role and surfacing API/server errors.
 * Honours the ?redirect= query param first, then falls back to role-based
 * landing pages; also starts the inactivity session timer on success.
 * @returns {Promise<void>}
 */
async function handleLogin() {
  serverErrors.value = []
  if (!validateAll()) return

  loading.value = true
  try {
    const payload = { ...form.value }
    if (payload.property_code) payload.property_code = payload.property_code.trim()
    const data = await authStore.login(payload)
    if (data?.requires_device_verification) {
      deviceVerify.value.required = true
      deviceVerify.value.challenge = data.challenge
      deviceVerify.value.email = data.email || form.value.email
      deviceVerify.value.phone = data.phone || ''
      serverErrors.value = []
      loading.value = false
      return
    }
    forcePasswordLogin.value = false
    hasTrustedDevice.value = authStore.isTrustedDevice()
    authStore.rememberLoginProfile(form.value.email, form.value.property_code)
    savedProfiles.value = authStore.loginProfiles()
    selectedProfile.value = form.value.email.trim().toLowerCase()
    sessionStore.start()
    const redirect = route.query.redirect
    if (redirect) {
      router.push(redirect)
    } else if (authStore.isSuperadmin) {
      router.push('/superadmin')
    } else if (authStore.user?.user_role === 'owner') {
      router.push('/owner')
    } else {
      router.push(resolveLanding(authStore))
    }
  } catch (e) {
    if (e.response?.data?.message) {
      serverErrors.value = [e.response.data.message]
    } else {
      serverErrors.value = [t('auth.validation.connectionFailed')]
    }
  } finally {
    loading.value = false
  }
}

/**
 * Switches between password and PIN sign-in modes. Clears validation errors,
 * server errors and any in-progress PIN so no state leaks across modes.
 * @param {string} m - The mode to activate ('password' | 'pin').
 */
function switchMode(m) {
  if (mode.value === m || loading.value || (m === 'pin' && !canUsePin.value)) return
  mode.value = m
  errors.value = {}
  serverErrors.value = []
  pinForm.value.pin = ''
  if (m === 'pin' && !pinForm.value.identifier) {
    pinForm.value.identifier = form.value.email || savedProfiles.value[0]?.email || ''
  }
  deviceVerify.value = {
    required: false,
    challenge: '',
    email: '',
    phone: '',
    code: '',
    trustMonths: 3,
  }
}

/**
 * Appends a keypad digit to the PIN and auto-submits once it reaches 4 digits
 * (iPOS-style: no separate submit button). Ignored while a login is in flight.
 * @param {string} digit - Single digit ('0'-'9') pressed on the keypad.
 */
function pressDigit(digit) {
  if (loading.value || pinForm.value.pin.length >= 4) return
  pinForm.value.pin += digit
  // A new digit supersedes any previous PIN validation error.
  delete errors.value.pin
  if (pinForm.value.pin.length === 4) submitPin()
}

/** Removes the last entered PIN digit (keypad backspace key). */
function pressBackspace() {
  if (loading.value) return
  pinForm.value.pin = pinForm.value.pin.slice(0, -1)
}

/** Empties the whole PIN so the user can start over (keypad clear key). */
function pressClear() {
  if (loading.value) return
  pinForm.value.pin = ''
}

/**
 * Performs the PIN sign-in, mirroring handleLogin's redirect and error
 * handling. Requires a complete 4-digit PIN; on failure the server message is
 * surfaced and the PIN reset so it has to be re-entered from scratch (iPOS
 * behaviour).
 * @returns {Promise<void>}
 */
async function submitPin() {
  serverErrors.value = []
  if (pinForm.value.pin.length !== 4) {
    errors.value.pin = t('auth.validation.pinInvalid')
    return
  }

  loading.value = true
  try {
    const identifier = pinForm.value.identifier.trim()
    await authStore.loginPin({ pin: pinForm.value.pin, ...(identifier ? { identifier } : {}) })
    sessionStore.start()
    const redirect = route.query.redirect
    if (redirect) {
      router.push(redirect)
    } else if (authStore.isSuperadmin) {
      router.push('/superadmin')
    } else if (authStore.user?.user_role === 'owner') {
      router.push('/owner')
    } else {
      router.push(resolveLanding(authStore))
    }
  } catch (e) {
    const msg = e.response?.data?.message
    const pinLocked = e.response?.data?.pin_locked
    const deviceUntrusted = e.response?.data?.device_untrusted
    if (deviceUntrusted || pinLocked) {
      forcePasswordLogin.value = true
      hasTrustedDevice.value = false
      authStore.clearTrustedDevice()
      serverErrors.value = [msg || (pinLocked
        ? 'PIN is locked. Sign in with email, password and property code to unlock.'
        : 'This device is not trusted. Sign in with email, password and property code.')]
      switchMode('password')
    } else if (e.response?.data?.attempts_remaining !== undefined) {
      serverErrors.value = [msg ? `${msg} Attempts remaining: ${e.response.data.attempts_remaining}` : `Invalid credentials. Attempts remaining: ${e.response.data.attempts_remaining}`]
      pinForm.value.pin = ''
    } else if (msg) {
      serverErrors.value = [msg]
      pinForm.value.pin = ''
    } else {
      serverErrors.value = [t('auth.validation.connectionFailed')]
      pinForm.value.pin = ''
    }
  } finally {
    loading.value = false
  }
}

async function submitDeviceVerification() {
  serverErrors.value = []
  if (!deviceVerify.value.code || deviceVerify.value.code.trim().length < 4) {
    serverErrors.value = ['Enter the verification code sent to your email.']
    return
  }

  loading.value = true
  try {
    await authStore.verifyDevice({
      challenge: deviceVerify.value.challenge,
      code: deviceVerify.value.code.trim(),
      trust_months: Number(deviceVerify.value.trustMonths),
      device_name: describeDevice(),
    })
    // The store persists the returned device key itself — no second copy here.
    forcePasswordLogin.value = false
    hasTrustedDevice.value = authStore.isTrustedDevice()
    authStore.rememberLoginProfile(form.value.email, form.value.property_code)
    savedProfiles.value = authStore.loginProfiles()
    selectedProfile.value = form.value.email.trim().toLowerCase()
    sessionStore.start()
    const redirect = route.query.redirect
    if (redirect) {
      router.push(redirect)
    } else if (authStore.isSuperadmin) {
      router.push('/superadmin')
    } else if (authStore.user?.user_role === 'owner') {
      router.push('/owner')
    } else {
      router.push(resolveLanding(authStore))
    }
  } catch (e) {
    if (e.response?.data?.message) {
      serverErrors.value = [e.response.data.message]
    } else {
      serverErrors.value = [t('auth.validation.connectionFailed')]
    }
  } finally {
    loading.value = false
  }
}

async function resendDeviceCode() {
  if (!deviceVerify.value.challenge || resendCooldown.value > 0 || loading.value) return
  try {
    const data = await authStore.verifyDeviceResend({ challenge: deviceVerify.value.challenge })
    if (data?.challenge) {
      deviceVerify.value.challenge = data.challenge
    }
    if (data?.phone) {
      deviceVerify.value.phone = data.phone
    }
    startResendCooldown()
  } catch (e) {
    if (e.response?.data?.message) {
      serverErrors.value = [e.response.data.message]
    }
  }
}

function startResendCooldown() {
  resendCooldown.value = 60
  clearInterval(resendTimer)
  resendTimer = setInterval(() => {
    resendCooldown.value -= 1
    if (resendCooldown.value <= 0) {
      clearInterval(resendTimer)
      resendTimer = null
    }
  }, 1000)
}
</script>

<style scoped>
.auth-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f8f9fa;
  padding: 24px;
}

.auth-card {
  width: 100%;
  max-width: 420px;
  background: transparent;
  border-radius: 0;
  padding: 0;
  box-shadow: none;
}

.auth-header {
  text-align: center;
  margin-bottom: 28px;
}

.logo-wrap {
  position: relative;
  display: inline-block;
}

.auth-header .logo-icon {
  display: inline-flex;
  background: url('/MRK_mark_transparent.png') center/contain no-repeat;
  justify-content: center;
  align-items: center;
  width: 170px;
  height: 56px;
  font-size: 24px;
  margin-bottom: 16px;
}

.auth-header .logo-icon i {
  opacity: 0;
}

.auth-header h1 {
  font-size: 24px;
  margin-bottom: 8px;
}

.auth-header p {
  color: #6b7280;
  font-size: 14px;
}

.full-width {
  width: 100%;
  justify-content: center;
  padding: 14px;
  margin-top: 8px;
}

.auth-link {
  text-align: center;
  margin-top: 20px;
  font-size: 14px;
  color: #888;
}

.auth-link a {
  color: var(--brand);
  font-weight: 600;
}

.home-link {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid #f0f0f0;
  display: flex;
  justify-content: center;
  gap: 16px;
  flex-wrap: wrap;
}

.manual-link {
  color: #64748b;
  font-weight: 600;
}

.manual-link:hover { color: var(--brand); }

.home-version {
  margin-top: 10px;
  text-align: center;
  font-size: 12px;
  letter-spacing: 0.02em;
  color: #64748b;
}

.auth-footer {
  margin-top: 14px;
}

.form-group {
  margin-bottom: 18px;
}

.form-group label {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: #333;
  margin-bottom: 6px;
}

.form-group input {
  width: 100%;
  padding: 12px 14px;
  border: 2px solid #e0e0e0;
  border-radius: 6px;
  font-size: 14px;
  font-family: 'Inter', sans-serif;
  transition: border-color 0.2s;
  box-sizing: border-box;
}

.form-group input:focus {
  outline: none;
  border-color: var(--brand);
}

.form-group.has-error input {
  border-color: #e74c3c;
  background: #fef8f8;
}

.password-input-wrap {
  position: relative;
}

.password-input-wrap input {
  padding-right: 44px;
}

.pw-toggle {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  background: none;
  border: none;
  color: #999;
  cursor: pointer;
  font-size: 16px;
}

.pw-toggle:hover {
  color: #333;
}

.field-error {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  font-size: 12px;
  color: #e74c3c;
  font-weight: 500;
}

.field-error i {
  font-size: 11px;
}

.form-control {
  width: 100%;
  padding: 12px 14px;
  border: 2px solid #e0e0e0;
  border-radius: 6px;
  font-size: 14px;
  font-family: 'Inter', sans-serif;
  box-sizing: border-box;
}

.device-verify {
  margin-top: 20px;
}

.server-errors {
  margin-bottom: 12px;
}

.server-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: #fef5f5;
  border: 1px solid #fdd;
  border-radius: 6px;
  color: #c0392b;
  font-size: 13px;
  font-weight: 500;
  margin-bottom: 6px;
}

.server-error i {
  font-size: 12px;
  flex-shrink: 0;
}

.saved-profiles {
  margin-bottom: 16px;
}

.saved-profiles-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.saved-label {
  font-size: 12px;
  color: #667085;
}

.saved-profile.add-profile {
  border: 1px dashed #d0d5dd;
  border-radius: 999px;
  background: #fff;
  color: #344054;
  cursor: pointer;
  font-size: 12px;
  padding: 6px 10px;
}

.profile-picker { position: relative; }
.profile-search {
  width: 100%;
  padding: 10px 12px;
  border: 2px solid #e0e0e0;
  border-radius: 6px;
  font-size: 13px;
  box-sizing: border-box;
}
.profile-search:focus { outline: none; border-color: var(--brand); }
.profile-list {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  max-height: 220px;
  overflow-y: auto;
  background: #fff;
  border: 1px solid #d0d5dd;
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(16,24,40,.12);
  z-index: 20;
}
.profile-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border: none;
  background: #fff;
  text-align: left;
  cursor: pointer;
  font-size: 13px;
  color: #344054;
}
.profile-item:hover, .profile-item.active { background: #eef6ff; color: #005EB8; }
.profile-email { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.profile-code { font-size: 11px; color: #667085; flex-shrink: 0; }

.mode-switch {
  display: flex;
  gap: 4px;
  padding: 4px;
  margin-bottom: 20px;
  background: #f3f4f6;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
}

.mode-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #6b7280;
  font-family: 'Inter', sans-serif;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}

.mode-btn.active {
  background: #fff;
  color: var(--brand);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}

.mode-btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

/* PIN dots indicator: dots fill with the brand colour as digits are entered */
.pin-dots {
  display: flex;
  justify-content: center;
  gap: 14px;
  margin: 20px 0 8px;
}

.pin-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid #e0e0e0;
  background: #fff;
  transition: background 0.15s, border-color 0.15s;
}

.pin-dot.filled {
  background: var(--brand);
  border-color: var(--brand);
}

.pin-hint {
  text-align: center;
  color: #6b7280;
  font-size: 13px;
  margin-bottom: 14px;
}

.pin-error {
  justify-content: center;
}

/* Device-trust opt-in: checkbox plus a short explanation of the OTP step. */
.trust-device {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 10px 12px;
  margin: 2px 0 14px;
  background: #f5f8fc;
  border: 1px solid #e3ecf6;
  border-radius: 8px;
  cursor: pointer;
}
.trust-device input {
  margin-top: 3px;
  accent-color: #005eb8;
}
.trust-device strong {
  display: block;
  font-size: 13px;
  color: #1f2937;
}
.trust-device small {
  display: block;
  font-size: 12px;
  color: #6b7280;
  line-height: 1.45;
  margin-top: 2px;
}

/* On-screen numeric keypad: 3x4 grid of digit keys plus clear/backspace */
.pin-keypad {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  max-width: 280px;
  margin: 0 auto;
}

.pin-key {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px 0;
  border: 2px solid #e0e0e0;
  border-radius: 6px;
  background: #fff;
  color: #333;
  font-family: 'Inter', sans-serif;
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, background 0.2s;
}

.pin-key:hover:not(:disabled) {
  border-color: var(--brand);
  color: var(--brand);
}

.pin-key:active:not(:disabled) {
  background: #f0f7ff;
}

.pin-key:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

/* Clear/backspace keys read as secondary actions rather than digits */
.pin-key-action {
  color: #6b7280;
  font-size: 16px;
}
</style>
