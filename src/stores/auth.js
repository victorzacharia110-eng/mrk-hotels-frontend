/**
 * Auth store: session token, current user, permissions and access checks.
 *
 * The token lives in sessionStorage: a refresh keeps the session (the router
 * guard re-fetches the user profile and permissions from /auth/me), while
 * closing the tab ends it. Credentials left behind in localStorage by older
 * builds are cleared once when the store is created.
 */

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { authApi } from '@/api'
import { ownerHotelFeatures } from '@/utils/ownerView'
import { DAY_CLOSE_REMINDER_KEY, useWorkingDateStore } from '@/stores/workingDate'

// Numeric seniority per role; `can(level)` checks against these.
const ROLE_LEVELS = {
  superadmin: 100,
  hotel_admin: 90,
  manager: 80,
  accountant: 70,
  receptionist: 60,
  store_manager: 55,
  procurement_officer: 50,
  housekeeping: 40,
  kitchen: 40,
  waiter: 30,
  bartender: 30,
  staff: 20,
}

/**
 * Trusted-device key storage.
 *
 * The key lives in localStorage because trust belongs to the BROWSER, not to
 * one tab or one signed-in session: a till keeps its key across refreshes,
 * new tabs and sign-outs (the backend only revokes it by expiry or from the
 * Trusted Devices screen). It used to sit in sessionStorage, which wiped it
 * on every logout and per-tab — so PIN sign-in reached the API with no
 * device_key and died on "The device key field is required."
 */
const DEVICE_KEY = 'trusted_device_key'
const DEVICE_UNTIL = 'trusted_device_until'
const LOGIN_PROFILES_KEY = 'mrk_login_profiles'

/**
 * Reads the trusted-device key, migrating a legacy sessionStorage copy.
 * @returns {string} The raw device key, or '' when this browser is untrusted.
 */
function readDeviceKey() {
  const live = localStorage.getItem(DEVICE_KEY)
  if (live) return live
  const legacy = sessionStorage.getItem(DEVICE_KEY)
  if (!legacy) return ''
  localStorage.setItem(DEVICE_KEY, legacy)
  const until = sessionStorage.getItem(DEVICE_UNTIL)
  if (until) localStorage.setItem(DEVICE_UNTIL, until)
  sessionStorage.removeItem(DEVICE_KEY)
  sessionStorage.removeItem(DEVICE_UNTIL)
  return legacy
}

/**
 * Persists the trusted-device key and its expiry for this browser.
 * @param {string} key   Raw device key returned by the API.
 * @param {string} [until] ISO trusted-until timestamp, when the API sent one.
 */
function rememberDeviceKey(key, until) {
  if (key) localStorage.setItem(DEVICE_KEY, key)
  if (until) localStorage.setItem(DEVICE_UNTIL, until)
}

function trustedDeviceIsActive() {
  if (!readDeviceKey()) return false
  const until = localStorage.getItem(DEVICE_UNTIL)
  if (!until) return true
  const expires = Date.parse(until)
  return Number.isNaN(expires) || expires > Date.now()
}

function readLoginProfiles() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOGIN_PROFILES_KEY) || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((p) => p && typeof p.email === 'string' && p.email.trim())
      .sort((a, b) => String(b.last_used_at || '').localeCompare(String(a.last_used_at || '')))
      .slice(0, 50)
  } catch {
    return []
  }
}

function rememberLoginProfile(email, propertyCode = '') {
  const normalizedEmail = String(email || '').trim().toLowerCase()
  if (!normalizedEmail) return
  const existing = readLoginProfiles().find((p) => p.email.toLowerCase() === normalizedEmail)
  const normalizedCode = String(propertyCode || '').replace(/\D/g, '').slice(0, 6)
  const profiles = readLoginProfiles().filter((p) => p.email.toLowerCase() !== normalizedEmail)
  profiles.unshift({
    email: normalizedEmail,
    property_code: normalizedCode || existing?.property_code || '',
    last_used_at: new Date().toISOString(),
  })
  localStorage.setItem(LOGIN_PROFILES_KEY, JSON.stringify(profiles.slice(0, 50)))
}

function clearTrustedDevice() {
  localStorage.removeItem(DEVICE_KEY)
  localStorage.removeItem(DEVICE_UNTIL)
  sessionStorage.removeItem(DEVICE_KEY)
  sessionStorage.removeItem(DEVICE_UNTIL)
}

// Central auth store: session token, current user and role-based access checks.
export const useAuthStore = defineStore('auth', () => {
  // Currently signed-in user object (or null when logged out).
  const user = ref(null)
  // API token, hydrated from sessionStorage so a refresh keeps the session
  // while a closed tab ends it.
  const token = ref(sessionStorage.getItem('auth_token') || null)
  // One-time cleanup of credentials stored in localStorage by older builds
  // (the raw token plus the pinia-plugin-persistedstate snapshot).
  localStorage.removeItem('auth_token')
  localStorage.removeItem('auth')
  // Flat list of backend permissions granted to the user.
  const permissions = ref([])
  // True while a login/profile fetch is in flight.
  const loading = ref(false)
  // Flag forcing the user to reset their password before continuing.
  const mustChangePassword = ref(false)

  /** True while a session token exists. */
  const isAuthenticated = computed(() => !!token.value)
  /** True for the platform superadmin. */
  const isSuperadmin = computed(() => user.value?.user_role === 'superadmin')
  /** True for a hotel's own administrator. */
  const isHotelAdmin = computed(() => user.value?.user_role === 'hotel_admin')
  /** Seniority of the user's role; prefers the backend's level over the local map. */
  const roleLevel = computed(() => user.value?.role_level ?? ROLE_LEVELS[user.value?.user_role] ?? 0)
  // Hotel admins and managers carry every other staff member's work too, so
  // they operate alongside the staff; only the owner observes rather than acts.
  // `can()` still gates the privileged actions on top of this.
  const canOperate = computed(() => user.value?.user_role !== 'owner')

  /**
   * The subscription features enabled for the panel the user is looking at.
   * Null means every feature is enabled (a tenant with no explicit feature
   * override). For owners browsing a hotel this is the viewed hotel's feature
   * list; for staff it is their own tenant's list.
   */
  const enabledFeatures = computed(() => {
    if (user.value?.user_role === 'owner') return ownerHotelFeatures()
    return user.value?.tenant?.features ?? null
  })

  /**
   * Stores the login payload and persists the token.
   * @param {object} payload - Response from /auth/login or /auth/me.
   */
  function applyAuth(payload) {
    token.value = payload.token
    user.value = payload.user
    mustChangePassword.value = payload.must_change_password || false
    permissions.value = payload.permissions || user.value?.permissions || []
    sessionStorage.setItem('auth_token', payload.token)
    sessionStorage.removeItem(DAY_CLOSE_REMINDER_KEY)
    useWorkingDateStore().reset()
  }

  /**
   * Authenticates with the backend and stores the returned session.
   * @param {object} data - Login credentials (email, password, property_code?, trust_device?, device_key?).
   * @returns {Promise<object>} The login response payload.
   */
  async function login(data) {
    loading.value = true
    try {
      const payload = { ...data }
      // An already-trusted terminal sends its key back: the backend then skips
      // the one-time code, signs in directly and lifts any PIN lockout.
      const deviceKey = readDeviceKey()
      if (deviceKey && !payload.device_key) payload.device_key = deviceKey
      const response = await authApi.login(payload)
      // A fresh login must not inherit an owner's previously selected hotel.
      sessionStorage.removeItem('owner_viewing_hotel')
      sessionStorage.removeItem('owner_viewing_hotel_name')
      if (response.data?.device_key) {
        rememberDeviceKey(response.data.device_key, response.data?.trusted_until)
      }
      // A pending device-trust challenge carries no session yet — only apply
      // auth once the OTP step returns a real token, or "auth_token" would be
      // written as the string "undefined".
      if (response.data?.token) {
        applyAuth(response.data)
      }
      return response.data
    } finally {
      loading.value = false
    }
  }

  /**
   * Confirms a device-trust one-time code and stores the returned session.
   * @param {object} data - { challenge, code, trust_months }.
   * @returns {Promise<object>} The verification response payload.
   */
  async function verifyDevice(data) {
    loading.value = true
    try {
      const response = await authApi.verifyDevice(data)
      sessionStorage.removeItem('owner_viewing_hotel')
      sessionStorage.removeItem('owner_viewing_hotel_name')
      applyAuth(response.data)
      if (response.data?.device_key) {
        rememberDeviceKey(response.data.device_key, response.data?.trusted_until)
      }
      return response.data
    } finally {
      loading.value = false
    }
  }

  async function verifyDeviceResend(data) {
    const response = await authApi.verifyDeviceResend(data)
    return response.data
  }

  /**
   * Authenticates with a 4-digit staff PIN and stores the returned session.
   * Mirrors login(); the response shape is identical to /auth/login.
   * @param {object} data - PIN login credentials ({ pin: 4 digits }).
   * @returns {Promise<object>} The login response payload.
   */
  async function loginPin(data) {
    const payload = { ...data }
    if (!payload.device_key) payload.device_key = readDeviceKey()
    // PIN sign-in only exists on a trusted terminal. Without a key the API
    // would 422 on the required device_key field, so mirror the server's
    // device_untrusted response instead — the login screen then explains and
    // falls back to email + password, which re-trusts the browser.
    if (!payload.device_key) {
      const err = new Error('device_key required')
      err.response = {
        data: {
          message: 'This device is not trusted for PIN sign-in. Sign in with your email, password and property code first.',
          device_untrusted: true,
        },
      }
      throw err
    }
    loading.value = true
    try {
      const response = await authApi.loginPin(payload)
      // A fresh login must not inherit an owner's previously selected hotel.
      sessionStorage.removeItem('owner_viewing_hotel')
      sessionStorage.removeItem('owner_viewing_hotel_name')
      applyAuth(response.data)
      if (response.data?.device_key) {
        rememberDeviceKey(response.data.device_key, response.data?.trusted_until)
      }
      return response.data
    } finally {
      loading.value = false
    }
  }

  /**
   * Ends the session server-side and wipes all local auth state.
   * The API call is best-effort: an expired/revoked token (401) or a network
   * failure must not block the client-side logout.
   * @returns {Promise<void>}
   */
  async function logout() {
    try {
      await authApi.logout()
    } catch {
      // Server session already gone (401) or unreachable — ignore, logout locally.
    } finally {
      token.value = null
      user.value = null
      permissions.value = []
      mustChangePassword.value = false
      sessionStorage.removeItem('auth_token')
      // Drop the owner's selected hotel on logout as well.
      sessionStorage.removeItem('owner_viewing_hotel')
      sessionStorage.removeItem('owner_viewing_hotel_name')
      // Forget the outlet chosen last session so the next sign-in is asked to
      // confirm which outlet to work in (the review wants the prompt on login).
      sessionStorage.removeItem('active_outlet')
      sessionStorage.removeItem('active_store_outlet')
      // Unlocked counters are a per-session convenience, not device trust.
      sessionStorage.removeItem('cashier_unlocked_outlets')
      sessionStorage.removeItem(DAY_CLOSE_REMINDER_KEY)
      // The trusted-device key is deliberately kept: sign-out ends the session,
      // not the device's trust (only expiry or the Trusted Devices screen
      // revokes that), and wiping it here is what made PIN sign-in fail with
      // "device key field is required" right after logging out.
    }
  }

  /**
   * Reloads the user + permissions from /auth/me.
   * @returns {Promise<object|undefined>} The refreshed user, or undefined when not authenticated.
   */
  async function fetchProfile() {
    if (!token.value) return
    loading.value = true
    try {
      const response = await authApi.me()
      user.value = response.data.user
      permissions.value = response.data.permissions || []
      mustChangePassword.value = false
      return user.value
    } catch (error) {
      // A genuinely expired/revoked session is hard-cleared so the router guard
      // can bounce to /login; transient failures (5xx, network blips) keep the
      // session intact and let the guard retry instead of logging the user out.
      const status = error?.response?.status
      if (status === 401 || status === 403) {
        token.value = null
        user.value = null
        permissions.value = []
        mustChangePassword.value = false
        sessionStorage.removeItem('auth_token')
        sessionStorage.removeItem('cashier_unlocked_outlets')
        sessionStorage.removeItem(DAY_CLOSE_REMINDER_KEY)
        // Device trust survives a dead session — see logout() above.
      }
      throw error
    } finally {
      loading.value = false
    }
  }

  /**
   * True when the user's role level is at least the given minimum.
   * @param {number} minLevel - Minimum role level to satisfy.
   * @returns {boolean}
   */
  function can(minLevel) {
    return roleLevel.value >= minLevel
  }

  /**
   * True when the user holds the given backend permission.
   * @param {string} name - Permission key, e.g. 'manage_laundry'.
   * @returns {boolean}
   */
  function hasPermission(name) {
    return permissions.value.includes(name)
  }

  /**
   * Role-based module access. A module is reachable when the user's role is in
   * its allow-list (an empty list means everyone) and any required permission
   * is held, and — when the tenant's negotiated feature list is set — the
   * module's subscription feature is enabled. Superadmin bypasses the lists.
   * @param {object} module - Module config from @/config/modules.
   * @returns {boolean}
   */
  function canAccess(module) {
    // Owners browse a hotel's panel with hotel_admin-level visibility.
    const role = user.value?.user_role === 'owner' ? 'hotel_admin' : user.value?.user_role
    if (!role) return false
    if (role === 'superadmin') return true
    if (module.roles.length && !module.roles.includes(role)) return false
    if (module.permission && !hasPermission(module.permission)) return false
    // A null feature list means "all features enabled" (backward compatible).
    const features = enabledFeatures.value
    if (features && module.feature && !features.includes(module.feature)) return false
    return true
  }

  /**
   * Changes the current user's password and clears the forced-change flag.
   * @param {object} data - Current + new password fields.
   * @returns {Promise<object>} The change-password response payload.
   */
  async function changePassword(data) {
    const response = await authApi.changePassword(data)
    mustChangePassword.value = false
    return response.data
  }

  async function changePin(data) {
    const response = await authApi.changePin(data)
    return response.data
  }

  return {
    user,
    token,
    permissions,
    loading,
    mustChangePassword,
    isAuthenticated,
    isSuperadmin,
    isHotelAdmin,
    roleLevel,
    canOperate,
    isTrustedDevice: trustedDeviceIsActive,
    loginProfiles: readLoginProfiles,
    rememberLoginProfile,
    clearTrustedDevice,
    enabledFeatures,
    login,
    verifyDevice,
    verifyDeviceResend,
    loginPin,
    logout,
    fetchProfile,
    changePassword,
    changePin,
    can,
    canAccess,
    hasPermission,
  }
})
