<!--
  StoreManagerLayout — dedicated panel for the store manager role.
  Dark-navy sidebar (MRK logo colors), top bar with page title + user chip.
-->

<template>
  <div class="sm-layout" :class="{ collapsed: sidebarCollapsed, 'mobile-open': mobileOpen }">
    <div v-if="mobileOpen" class="sm-backdrop" @click="mobileOpen = false"></div>
    <aside class="sm-sidebar">
      <router-link :to="{ name: 'store-dashboard' }" class="sm-brand">
        <img src="/MRK_logo_transparent.png" alt="MRK Hotels" class="sm-brand-logo" />
        <span class="sm-brand-text" v-show="!sidebarCollapsed || mobileOpen"><strong>MRK</strong> {{ $t('storeManager.panelTitle') }}</span>
      </router-link>

      <nav class="sm-nav">
        <template v-for="item in visibleNavItems" :key="item.to">
          <div v-if="item.children" class="sm-nav-group">
            <button class="sm-nav-link sm-group" :class="{ active: groupActive(item), open: isOpen(item.labelKey) }"
              @click="onGroupClick(item.labelKey)">
              <i :class="item.icon" aria-hidden="true"></i>
              <span v-show="!sidebarCollapsed || mobileOpen">{{ $t(item.labelKey) }}</span>
              <i v-show="!sidebarCollapsed || mobileOpen" class="fas fa-chevron-down sm-chevron" aria-hidden="true"></i>
            </button>
            <div class="sm-subnav" :class="{ open: isOpen(item.labelKey) }" v-show="!sidebarCollapsed || mobileOpen">
              <div class="sm-subnav-inner">
                <router-link v-for="child in item.children" :key="child.to" :to="child.to" class="sm-nav-link sm-sub"
                  :class="{ active: isActive(child.to) }" @click="mobileOpen = false">
                  <i :class="child.icon || 'fas fa-circle'" aria-hidden="true"></i>
                  <span>{{ $t(child.labelKey) }}</span>
                </router-link>
              </div>
            </div>
          </div>
          <router-link v-else :key="item.to" :to="item.to" class="sm-nav-link"
            :class="{ active: isActive(item.to) }" :title="sidebarCollapsed && !mobileOpen ? $t(item.labelKey) : undefined"
            @click="mobileOpen = false">
            <i :class="item.icon" aria-hidden="true"></i>
            <span v-show="!sidebarCollapsed || mobileOpen">{{ $t(item.labelKey) }}</span>
          </router-link>
        </template>
      </nav>

      <div class="sm-sidebar-footer">
        <button @click="handleLogout" class="sm-nav-link sm-logout">
          <i class="fas fa-right-from-bracket" aria-hidden="true"></i>
          <span v-show="!sidebarCollapsed || mobileOpen">{{ $t('common.logout') }}</span>
        </button>
      </div>
    </aside>

    <div class="sm-main">
      <header class="sm-topbar">
        <button class="sm-collapse" @click="toggleSidebar" :aria-label="$t('nav.menuToggle')">
          <i class="fas fa-bars" aria-hidden="true"></i>
        </button>
        <h1 class="sm-page-title">{{ pageTitle }}</h1>
        <div class="sm-topbar-right">
          <!-- Outlet picker: same control as the staff panel and till, so the
               store manager's stock work is stamped to one outlet. -->
          <div v-if="showOutletPicker" class="sm-outlet-picker">
            <i class="fas fa-store" aria-hidden="true"></i>
            <select
              class="sm-outlet-select"
              :aria-label="$t('outlet.switchLabel')"
              :value="selectedOutlet?.outlet_id || ''"
              @change="onOutletChange($event.target.value)"
            >
              <option value="">{{ $t('outlet.choosePlaceholder') }}</option>
              <optgroup :label="$t('outlets.typeStore')">
                <option v-for="o in inventoryOutlets" :key="o.outlet_id" :value="o.outlet_id">{{ o.name }}</option>
              </optgroup>
            </select>
          </div>
          <button
            v-if="showDepartmentPicker"
            type="button"
            class="sm-dept-picker"
            :aria-label="$t('outlet.chooseDepartmentPlaceholder')"
            @click="openDepartmentGate(true)"
          >
            <i class="fas fa-layer-group" aria-hidden="true"></i>
            <span>{{ selectedDepartment?.name || $t('outlet.chooseDepartmentPlaceholder') }}</span>
            <i class="fas fa-chevron-down" aria-hidden="true"></i>
          </button>
          <button class="sm-icon-btn sm-notif-bell" :title="$t('notifications.title')"
            :aria-label="$t('notifications.unreadCount', { count: notifStore.unreadCount })"
            @click="toggleNotifDropdown">
            <i class="fas fa-bell" aria-hidden="true"></i>
            <span v-if="notifStore.unreadCount > 0" class="sm-notif-badge">
              {{ notifStore.unreadCount > 99 ? '99+' : notifStore.unreadCount }}
            </span>
          </button>
          <router-link :to="{ name: 'store-messages' }" class="sm-icon-btn" :title="$t('storeManager.nav.messages')">
            <i class="fas fa-comments" aria-hidden="true"></i>
          </router-link>
          <div class="sm-profile">
            <button type="button" class="sm-user" :aria-expanded="profileOpen"
              :aria-label="$t('nav.profile')" @click="profileOpen = !profileOpen">
              <span v-if="accountAvatarUrl" class="sm-user-avatar has-image" aria-hidden="true">
                <img :src="accountAvatarUrl" alt="" class="sm-user-avatar-img" />
              </span>
              <span v-else class="sm-user-avatar" aria-hidden="true">{{ userInitials }}</span>
            </button>
            <div v-if="profileOpen" class="sm-profile-backdrop" @click="profileOpen = false"></div>
            <div v-if="profileOpen" class="sm-profile-panel">
              <div class="sm-profile-head">
                <span v-if="accountAvatarUrl" class="sm-user-avatar has-image" aria-hidden="true">
                  <img :src="accountAvatarUrl" alt="" class="sm-user-avatar-img" />
                </span>
                <span v-else class="sm-user-avatar" aria-hidden="true">{{ userInitials }}</span>
                <strong>{{ accountName }}</strong>
              </div>
              <router-link :to="{ name: 'store-user-manual' }" class="sm-profile-link" @click="profileOpen = false">
                <i class="fas fa-book-open" aria-hidden="true"></i> {{ $t('nav.userManual') }}
              </router-link>
              <router-link :to="{ name: 'store-profile' }" class="sm-profile-link" @click="profileOpen = false">
                <i class="fas fa-user-circle" aria-hidden="true"></i> {{ $t('nav.profile') }}
              </router-link>
              <button type="button" class="sm-profile-link" :aria-pressed="themeStore.isDark"
                :title="themeStore.isDark ? $t('topBar.lightMode') : $t('topBar.darkMode')"
                @click="themeStore.toggleTheme()">
                <i :class="themeStore.isDark ? 'fas fa-sun' : 'fas fa-moon'" aria-hidden="true"></i>
                {{ themeStore.isDark ? $t('topBar.lightMode') : $t('topBar.darkMode') }}
              </button>
              <div class="sm-profile-lang" role="group" :aria-label="$t('topBar.language')">
                <button type="button" class="lang-option" :class="{ active: locale === 'en' }"
                  @click="setLocale('en')" :aria-pressed="locale === 'en'">
                  <span aria-hidden="true">🇬🇧</span> EN
                </button>
                <button type="button" class="lang-option" :class="{ active: locale === 'sw' }"
                  @click="setLocale('sw')" :aria-pressed="locale === 'sw'">
                  <span aria-hidden="true">🇹🇿</span> SW
                </button>
              </div>
              <button type="button" class="sm-profile-link" @click="profileOpen = false; handleLogout()">
                <i class="fas fa-right-from-bracket" aria-hidden="true"></i> {{ $t('nav.logout') }}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main class="sm-content" id="main-content">
        <router-view />
      </main>
    </div>

    <!-- Notification dropdown panel -->
    <div v-if="showNotifDropdown" class="notif-dropdown" @click.self="showNotifDropdown = false">
      <div class="notif-panel">
        <div class="notif-panel-head">
          <h3>{{ $t('notifications.title') }}</h3>
          <button v-if="notifStore.unreadCount > 0" class="notif-mark-all" @click="notifStore.markAllRead()">
            {{ $t('notifications.markAllRead') }}
          </button>
        </div>
        <div class="notif-panel-body">
          <div v-if="notifStore.alerts.length" class="notif-section">
            <p class="notif-section-label">{{ $t('notifications.needsAction') }}</p>
            <div v-for="alert in notifStore.alerts" :key="alert.id" class="notif-item notif-item--alert">
              <div class="notif-item-body">
                <strong class="notif-item-title">{{ alert.title }}</strong>
                <p class="notif-item-text">{{ alert.body }}</p>
                <span class="notif-item-time">{{ formatNotifTime(alert.created_at) }}</span>
              </div>
              <button class="notif-item-dismiss" @click="notifStore.dismissAlert(alert.id)" :aria-label="$t('common.close')">
                <i class="fas fa-xmark"></i>
              </button>
            </div>
          </div>
          <div v-if="notifStore.notifications.length" class="notif-section">
            <p class="notif-section-label">{{ $t('notifications.recent') }}</p>
            <button v-for="notif in notifStore.notifications" :key="notif.id" class="notif-item notif-item--read"
              type="button" @click="notifStore.markRead(notif.id)">
              <div class="notif-item-body">
                <strong class="notif-item-title">{{ notif.title }}</strong>
                <p class="notif-item-text">{{ notif.body }}</p>
                <span class="notif-item-time">{{ formatNotifTime(notif.created_at) }}</span>
              </div>
            </button>
          </div>
          <p v-if="!notifStore.alerts.length && !notifStore.notifications.length" class="notif-empty">
            {{ $t('notifications.noNotifications') }}
          </p>
        </div>
        <div class="notif-panel-foot">
          <button class="notif-close" @click="showNotifDropdown = false">{{ $t('common.close') }}</button>
        </div>
      </div>
    </div>

    <!-- Day Close reminder (login popup): a new calendar day started while the
         open business day is still the previous one, so the inventory manager
         is told which date new entries are actually filed under. -->
    <!-- Review item 18: the inventory manager closes the same business date
         as the cashier, so this panel gets the shared Day Close reminder. -->
    <DayCloseReminderModal
      v-if="!outletGateOpen && selectedOutlet"
      proceed-route="store-day-close"
      :can-proceed-roles="DAY_CLOSE_ROLES"
      :role="authStore.user?.user_role"
    />

    <!-- Post-login outlet gate: the store manager panel reports and stocks
         against one outlet, so it holds the panel until one is chosen. -->
    <div v-if="outletGateOpen" class="sm-modal-backdrop">
      <div class="sm-modal" role="dialog" aria-modal="true">
        <div class="sm-modal-head">
          <h3><i class="fas fa-warehouse" aria-hidden="true"></i> {{ $t('outlet.gateChooseStore') }}</h3>
        </div>
        <p class="sm-gate-hint">{{ $t('outlet.gateHint') }}</p>
        <div class="sm-outlet-gate-list">
          <button v-for="o in inventoryOutlets" :key="o.outlet_id" type="button" class="sm-outlet-option"
            @click="chooseOutlet(o, { navigateToDashboard: true })">
            <i class="fas fa-warehouse" aria-hidden="true"></i>
            <span>
              <strong>{{ o.name }}</strong>
              <small>
                {{ o.stock_department?.name || $t('outlet.gateNoShelf') }}
                <template v-if="isMainStore(o)"> · {{ $t('outlet.mainStore') }}</template>
              </small>
            </span>
            <i class="fas fa-chevron-right sm-gate-arrow" aria-hidden="true"></i>
          </button>
          <p v-if="inventoryOutlets.length === 0" class="sm-gate-hint">{{ $t('outlet.gateEmpty') }}</p>
        </div>
        <div class="sm-gate-foot">
          <button type="button" class="sm-gate-logout" @click="handleLogout">
            <i class="fas fa-right-from-bracket" aria-hidden="true"></i>
            {{ $t('common.logout') }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="departmentGateOpen" class="sm-modal-backdrop">
      <div class="sm-modal" role="dialog" aria-modal="true">
        <div class="sm-modal-head">
          <h3><i class="fas fa-layer-group" aria-hidden="true"></i> {{ $t('outlet.gateChooseDepartment') }}</h3>
        </div>
        <p class="sm-gate-hint">
          {{ $t('outlet.gateDepartmentHint', { store: selectedStore?.name || '' }) }}
        </p>
        <div class="sm-outlet-gate-list">
          <button
            v-for="department in departmentChoices"
            :key="department.department_id"
            type="button"
            class="sm-outlet-option sm-department-option"
            @click="chooseDepartment(department)"
          >
            <i class="fas fa-layer-group" aria-hidden="true"></i>
            <span><strong>{{ department.name }}</strong></span>
            <i class="fas fa-chevron-right sm-gate-arrow" aria-hidden="true"></i>
          </button>
          <p v-if="!departmentChoices.length" class="sm-gate-hint">{{ $t('outlet.gateNoDepartments') }}</p>
        </div>
        <div class="sm-gate-foot">
          <button type="button" class="sm-gate-logout" @click="handleLogout">
            <i class="fas fa-right-from-bracket" aria-hidden="true"></i>
            {{ $t('common.logout') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { avatarUrl } from '@/utils/format'
import { useNotificationStore } from '@/stores/notifications'
import { useWorkingDateStore } from '@/stores/workingDate'
import { useThemeStore } from '@/stores/theme'
import { departmentApi } from '@/api'
import DayCloseReminderModal from '@/components/cashier/DayCloseReminderModal.vue'
import { useOutletContext } from '@/composables/useOutletContext'

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const authStore = useAuthStore()
const notifStore = useNotificationStore()
const workingDateStore = useWorkingDateStore()
const themeStore = useThemeStore()

// Outlet selection, shared with the staff panel and the till so one pick covers
// the whole app. The store manager only works through STORE outlets.
const {
  selectedOutlet,
  selectedStore,
  hasChoice,
  storeOutlets,
  mainStore,
  selectedDepartment,
  loadOutlets: loadOutletList,
  selectOutlet,
  selectDepartment,
  roleCanSelectOutlet,
} = useOutletContext()

const inventoryOutlets = computed(() => storeOutlets.value.filter((outlet) => outlet.is_active !== false))
const showOutletPicker = computed(
  () => inventoryOutlets.value.length > 1 && roleCanSelectOutlet(authStore.user?.user_role),
)
const outletGateOpen = ref(false)
const departmentGateOpen = ref(false)
const departmentOptions = ref([])
const departmentsLoaded = ref(false)

const departmentChoices = computed(() => {
  const choices = departmentOptions.value.slice()
  if (selectedDepartment.value && !choices.some((d) => d.department_id === selectedDepartment.value.department_id)) {
    choices.unshift(selectedDepartment.value)
  }
  return choices
})

const showDepartmentPicker = computed(
  () => !!selectedStore.value && roleCanSelectOutlet(authStore.user?.user_role),
)

async function loadDepartments() {
  if (departmentsLoaded.value) return
  try {
    const { data } = await departmentApi.index()
    departmentOptions.value = data.departments || []
  } catch {
    const fallback = []
    const seen = new Set()
    for (const outlet of inventoryOutlets.value) {
      const department = outlet.stock_department
      if (department?.department_id && !seen.has(department.department_id)) {
        seen.add(department.department_id)
        fallback.push(department)
      }
    }
    departmentOptions.value = fallback
  } finally {
    departmentsLoaded.value = true
  }
}

async function openDepartmentGate(force = false) {
  if (!selectedStore.value || !roleCanSelectOutlet(authStore.user?.user_role)) return
  if (selectedDepartment.value && !force) return
  await loadDepartments()
  departmentGateOpen.value = true
}

function chooseDepartment(department) {
  selectDepartment(department)
  departmentGateOpen.value = false
}

function findRestaurantDepartment() {
  const departments = departmentOptions.value.length
    ? departmentOptions.value
    : inventoryOutlets.value.map((outlet) => outlet.stock_department).filter(Boolean)
  return departments.find((department) => String(department.name || '').trim().toLowerCase() === 'restaurant') || null
}

async function applyDefaultDepartment() {
  if (selectedDepartment.value) return
  await loadDepartments()
  const restaurant = findRestaurantDepartment()
  if (restaurant) selectDepartment(restaurant)
}

function isMainStore(store) {
  return !!store?.outlet_id && store.outlet_id === mainStore.value?.outlet_id
}

function outletModalEnabled() {
  return authStore.user?.tenant?.pos_login_outlet_modal_enabled !== false
}

/** Opens only the store picker after sign-in; the header supplies the department. */
async function openOutletGateIfNeeded() {
  await loadOutletList()
  if (!roleCanSelectOutlet(authStore.user?.user_role)) return

  if (!outletModalEnabled()) {
    const fallback = selectedStore.value || inventoryOutlets.value[0] || null
    if (fallback) {
      await chooseOutlet(fallback)
    }
    return
  }

  if (!selectedStore.value) {
    outletGateOpen.value = true
    departmentGateOpen.value = false
    await loadDepartments()
    return
  }

  outletGateOpen.value = false
  departmentGateOpen.value = false
  await applyDefaultDepartment()
}

/** Confirms the store whose shelf the panel will work against. */
async function chooseOutlet(outlet, options = {}) {
  selectOutlet(outlet)
  outletGateOpen.value = false
  departmentGateOpen.value = false
  await applyDefaultDepartment()
  if (options.navigateToDashboard && route.path !== '/store-manager') {
    await router.push('/store-manager')
  }
}

/** Activates a different store from the header picker. */
function onOutletChange(outletId) {
  const outlet = inventoryOutlets.value.find((o) => o.outlet_id === outletId) || null
  chooseOutlet(outlet)
}

const sidebarCollapsed = ref(true)
const mobileOpen = ref(false)
const showNotifDropdown = ref(false)
const profileOpen = ref(false)

function toggleSidebar() {
  if (window.matchMedia('(max-width: 900px)').matches) {
    mobileOpen.value = !mobileOpen.value
    return
  }
  const willExpand = sidebarCollapsed.value
  sidebarCollapsed.value = !sidebarCollapsed.value
  if (willExpand) {
    const active = navItems.find((item) => item.children && item.children.some((child) => isActive(child.to)))
    if (active) openGroup.value = active.labelKey
  }
}

watch(() => route.fullPath, () => {
  mobileOpen.value = false
  sidebarCollapsed.value = true
  profileOpen.value = false
})

// Module navigation of the store manager panel, following the client's
// requested menu: Dashboard, Purchase Orders, GRN, Expenses, Cash Register,
// Reports, Department Indents, Inventory and Back Office. Reports, Inventory
// and Back Office are expandable groups.
const navItems = [
  { to: '/store-manager', icon: 'fas fa-gauge-high', labelKey: 'storeManager.nav.dashboard' },
  { to: '/store-manager/purchase-orders', icon: 'fas fa-file-invoice', labelKey: 'storeManager.nav.purchaseOrders' },
  { to: '/store-manager/goods-received', icon: 'fas fa-clipboard-check', labelKey: 'storeManager.nav.goodsReceived' },
  { to: '/store-manager/expenses', icon: 'fas fa-money-bill-wave', labelKey: 'storeManager.nav.expenses' },
  { to: '/store-manager/cash-register', icon: 'fas fa-vault', labelKey: 'storeManager.nav.cashRegister' },
  { to: '/store-manager/reports', icon: 'fas fa-chart-line', labelKey: 'storeManager.nav.reports' },
  { to: '/store-manager/indents', icon: 'fas fa-file-import', labelKey: 'storeManager.nav.indents' },
  {
    to: '/store-manager/inventory',
    icon: 'fas fa-boxes-stacked',
    labelKey: 'storeManager.nav.inventory',
    children: [
      { to: '/store-manager/low-stock', icon: 'fas fa-triangle-exclamation', labelKey: 'storeManager.nav.lowStock' },
      { to: '/store-manager/transfers', icon: 'fas fa-right-left', labelKey: 'storeManager.nav.transfers' },
      { to: '/store-manager/stock-counts', icon: 'fas fa-clipboard-check', labelKey: 'storeManager.nav.stockCounts' },
      { to: '/store-manager/stock-adjust', icon: 'fas fa-sliders', labelKey: 'storeManager.nav.stockAdjust' },
    ],
  },
  { to: '/store-manager/back-office', icon: 'fas fa-address-book', labelKey: 'storeManager.nav.backOffice' },
]

// Transfers need more than one outlet to make sense; hide the entry otherwise.
const visibleNavItems = computed(() => navItems.map((item) => item.children
  ? { ...item, children: item.children.filter((child) => child.to !== '/store-manager/transfers' || hasChoice.value) }
  : item))

// Sidebar groups are exclusive: opening one smoothly closes the others, so
// only the targeted group stays expanded. Empty string = all closed.
const openGroup = ref('')

function isOpen(labelKey) {
  return openGroup.value === labelKey
}

function toggleGroup(labelKey) {
  openGroup.value = openGroup.value === labelKey ? '' : labelKey
}

function onGroupClick(labelKey) {
  if (sidebarCollapsed.value && !mobileOpen.value) {
    sidebarCollapsed.value = false
    openGroup.value = labelKey
    return
  }
  toggleGroup(labelKey)
}

function groupActive(item) {
  return item.children.some((child) => isActive(child.to))
}

// Active-link test. Leaf targets match exactly on path (+ query view when a
// Reports child carries one); groups share their page's path.
function isActive(target) {
  const [path, qs] = target.split('?')
  if (path !== route.path) return false
  if (!qs) return true
  return new URLSearchParams(qs).get('view') === route.query.view
}

watch(() => route.query, () => {
  // Auto-expand only the group containing the active route (exclusive:
  // navigating to another group's page switches to that group).
  for (const item of navItems) {
    if (item.children && item.children.some((child) => isActive(child.to))) {
      openGroup.value = item.labelKey
      break
    }
  }
}, { immediate: true })

const pageTitle = computed(() => (route.meta.titleKey ? t(route.meta.titleKey) : t('storeManager.panelTitle')))
const accountName = computed(() =>
  authStore.user?.full_name ||
  [authStore.user?.first_name, authStore.user?.last_name].filter(Boolean).join(' ') ||
  authStore.user?.name ||
  (authStore.user?.email || '').split('@')[0] ||
  'Store Manager',
)
const userInitials = computed(() => {
  const name = accountName.value
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'SM'
})
const accountAvatarUrl = computed(() => avatarUrl(authStore.user?.profile_picture))

function setLocale(lang) {
  locale.value = lang
  localStorage.setItem('locale', lang)
}

async function handleLogout() {
  outletGateOpen.value = false
  departmentGateOpen.value = false
  await authStore.logout()
  router.push({ name: 'login' })
}

/** Open/close the notification dropdown, refreshing counts and the list. */
function toggleNotifDropdown() {
  showNotifDropdown.value = !showNotifDropdown.value
  if (showNotifDropdown.value) {
    notifStore.fetchCounts()
    notifStore.fetchAlerts()
    notifStore.fetchNotifications({ per_page: 20 })
  }
}

/** Format a notification timestamp as a relative or absolute time string. */
function formatNotifTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const diffMs = now - d
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

// The profile can resolve after mount (token restored on a refresh), so once
// the role is known re-check whether the outlet gate should open.
watch(() => authStore.user?.user_role, (role) => {
  if (role) openOutletGateIfNeeded()
})

onMounted(() => {
  notifStore.init()
  workingDateStore.initDayCloseReminder()
  openOutletGateIfNeeded()
})

onUnmounted(() => {
  notifStore.destroy()
})

// The review lets the inventory manager proceed from the reminder into Day
// Close; every other role on this panel may only CONFIRM.
const DAY_CLOSE_ROLES = ['store_manager', 'cashier', 'bartender', 'waiter', 'hotel_admin', 'manager']
</script>

<style>
@import '@/pages/store/store-shared.css';
</style>

<style scoped>
.sm-layout {
  --sm-blue: #005eb8;
  --sm-blue-dark: #00468c;
  --sm-blue-deep: #00468c;
  --sm-blue-darker: #062a52;
  --sm-blue-tint: #b0cde9;
  --sm-blue-light: #e8f1fa;
  --sm-text: #1f2937;
  --sm-muted: #64748b;
  --sm-bg: #f3f6fa;
  display: flex;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--sm-bg);
  font-family: 'Inter', sans-serif;
  color: var(--sm-text);
}
.sm-sidebar {
  width: 250px;
  flex-shrink: 0;
  background: linear-gradient(180deg, var(--sm-blue) 0%, var(--sm-blue-deep) 100%);
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100dvh;
  transition: width 0.2s ease;
}
.collapsed .sm-sidebar { width: 72px; }
.sm-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 16px;
  text-decoration: none;
  color: #fff;
  background: var(--sm-blue-darker);
  border-bottom: 3px solid var(--sm-blue-tint);
}
.sm-brand-logo {
  width: 40px;
  height: 40px;
  object-fit: contain;
  background: #fff;
  border-radius: 10px;
  padding: 4px;
  flex-shrink: 0;
}
.sm-brand-text { font-size: 15px; white-space: nowrap; color: #b0cde9; }
.sm-brand-text strong { color: #fff; }
.sm-nav { flex: 1; min-height: 0; padding: 12px 10px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.sm-nav-link {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
  border-radius: 10px;
  color: #dbeafe;
  text-decoration: none;
  font-size: 14px;
  font-weight: 500;
  border: none;
  background: none;
  width: 100%;
  text-align: left;
  cursor: pointer;
  font-family: inherit;
  transition: background 0.15s, color 0.15s;
}
.sm-nav-link i { width: 20px; text-align: center; font-size: 16px; flex-shrink: 0; }
.sm-nav-link:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }
.sm-nav-link.active {
  background: #fff;
  color: var(--sm-blue-deep);
  font-weight: 700;
  box-shadow: 0 4px 14px rgba(6, 42, 82, 0.45);
  border-left: 3px solid var(--mrk-blue-bright, #1269bd);
}
.sm-nav-group { display: flex; flex-direction: column; gap: 2px; }
.sm-chevron { margin-left: auto; transition: transform 0.2s ease; }
.sm-group.open .sm-chevron { transform: rotate(180deg); }
.sm-subnav {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.3s ease;
  margin-left: 10px;
  padding-left: 10px;
  border-left: 2px solid rgba(255, 255, 255, 0.18);
}
.sm-subnav.open { grid-template-rows: 1fr; }
.sm-subnav-inner { overflow: hidden; min-height: 0; display: flex; flex-direction: column; gap: 2px; }
.sm-nav-link.sm-sub { padding: 9px 12px; font-size: 13px; font-weight: 500; }
.sm-sidebar-footer { flex-shrink: 0; padding: 10px; padding-bottom: calc(10px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid rgba(255, 255, 255, 0.1); }
.sm-logout:hover { background: rgba(220, 38, 38, 0.2); color: #fca5a5; }
.sm-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.sm-topbar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 24px;
  background: #fff;
  border-bottom: 1px solid #e2e8f0;
  position: sticky;
  top: 0;
  z-index: 20;
}
.sm-collapse {
  border: 1px solid #e2e8f0;
  background: #fff;
  border-radius: 8px;
  width: 36px;
  height: 36px;
  cursor: pointer;
  color: var(--sm-blue);
  font-size: 15px;
}
.sm-collapse:hover { background: var(--sm-blue-light); }
.sm-page-title { font-size: 18px; font-weight: 700; margin: 0; flex: 1; color: var(--sm-blue-dark); }
.sm-topbar-right { display: flex; align-items: center; gap: 14px; }
.sm-outlet-picker {
  display: flex; align-items: center; gap: 8px;
  padding: 0 10px; height: 38px; border-radius: 10px;
  background: var(--sm-blue-light); color: var(--sm-blue);
}
.sm-outlet-select {
  border: none; background: transparent; color: var(--sm-blue-dark);
  font: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
  max-width: 180px;
}
.sm-outlet-select:focus-visible { outline: 2px solid var(--sm-blue); outline-offset: 2px; }
.sm-dept-picker {
  display: inline-flex; align-items: center; gap: 8px; height: 38px;
  padding: 0 12px; border: 1px solid #bfdbfe; border-radius: 10px;
  background: #fff; color: var(--sm-blue-dark); font: inherit;
  font-size: 13px; font-weight: 600; cursor: pointer;
}
.sm-dept-picker:hover { background: var(--sm-blue-light); border-color: var(--sm-blue); }
.sm-dept-picker span { max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sm-dept-picker .fa-chevron-down { font-size: 10px; color: var(--sm-muted); }
.sm-gate-hint { margin: 4px 0 14px; color: var(--sm-muted); font-size: 13px; line-height: 1.5; }
.sm-gate-form { display: flex; flex-direction: column; gap: 10px; }
.sm-gate-form label { color: var(--sm-text); font-size: 13px; font-weight: 600; }
.sm-gate-form .sm-btn { width: 100%; justify-content: center; }
.sm-outlet-gate-list { display: flex; flex-direction: column; gap: 10px; }
.sm-outlet-option {
  display: flex; align-items: center; gap: 12px; width: 100%;
  padding: 14px 16px; border: 1px solid #e2e8f0; border-radius: 12px;
  background: #fff; color: var(--sm-blue-dark); font: inherit; font-weight: 600;
  text-align: left; cursor: pointer; transition: border-color .15s, background .15s;
}
.sm-outlet-option:hover { border-color: var(--sm-blue); background: var(--sm-blue-light); }
.sm-outlet-option i { color: var(--sm-blue); font-size: 16px; }
.sm-outlet-option span { display: flex; flex-direction: column; gap: 2px; }
.sm-outlet-option strong { font-size: 14px; }
.sm-outlet-option small { color: var(--sm-muted); font-size: 11.5px; font-weight: 500; }
.sm-gate-arrow { margin-left: auto; color: var(--sm-muted); font-size: 12px; }
.sm-gate-back {
  display: inline-flex; align-items: center; gap: 6px; border: 0; background: none;
  color: var(--sm-blue); font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
}
.sm-gate-foot {
  display: flex; justify-content: flex-end; margin-top: 16px; padding-top: 14px;
  border-top: 1px solid #e2e8f0;
}
.sm-gate-logout {
  display: inline-flex; align-items: center; gap: 7px; border: 0; background: none;
  color: var(--sm-muted); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
}
.sm-gate-logout:hover { color: #b91c1c; }
.sm-gate-logout:disabled { opacity: .6; cursor: not-allowed; }
.sm-icon-btn {
  width: 38px; height: 38px; border-radius: 10px;
  display: flex; align-items: center; justify-content: center;
  color: var(--sm-blue); background: var(--sm-blue-light);
  text-decoration: none; font-size: 16px;
}
.sm-profile { position: relative; }
.sm-user {
  display: flex; align-items: center; justify-content: center;
  padding: 0; border: 1px solid #e2e8f0; border-radius: 50%;
  background: #f8fafc; cursor: pointer;
}
.sm-user:hover { border-color: var(--sm-blue); box-shadow: 0 2px 8px rgba(0, 94, 184, 0.18); }
.sm-user:focus-visible { outline: 2px solid var(--sm-blue); outline-offset: 2px; }
.sm-user-avatar {
  width: 38px; height: 38px; border-radius: 50%;
  background: linear-gradient(135deg, #005eb8, #0a7ee8); color: #fff;
  display: flex; align-items: center; justify-content: center;
  font-weight: 700; font-size: 14px; letter-spacing: 0.3px;
  overflow: hidden;
}
.sm-user-avatar.has-image { background: #e2e8f0; }
.sm-user-avatar-img { width: 100%; height: 100%; object-fit: cover; display: block; }
.sm-profile-backdrop { position: fixed; inset: 0; z-index: 94; }
.sm-profile-panel {
  position: absolute; top: calc(100% + 8px); right: 0; z-index: 95;
  min-width: 240px; padding: 8px; border: 1px solid #e2e8f0; border-radius: 12px;
  background: #fff; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16);
}
.sm-profile-head {
  display: flex; align-items: center; gap: 12px; padding: 8px 10px 12px;
  margin-bottom: 6px; border-bottom: 1px solid #f1f5f9;
}
.sm-profile-head .sm-user-avatar { width: 34px; height: 34px; font-size: 13px; }
.sm-profile-head strong {
  max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #1e293b; font-size: 14px;
}
.sm-profile-link {
  display: flex; align-items: center; gap: 10px; width: 100%;
  padding: 9px 10px; border: none; border-radius: 8px; background: none;
  color: #334155; font: inherit; font-size: 13px; text-align: left;
  text-decoration: none; cursor: pointer;
}
.sm-profile-link:hover { background: #f1f5f9; color: var(--sm-blue); }
.sm-profile-link i { width: 18px; text-align: center; font-size: 14px; }
.sm-profile-lang {
  display: flex; gap: 6px; padding: 8px 10px 4px; margin-top: 4px;
  border-top: 1px solid #f1f5f9;
}
.sm-profile-lang .lang-option {
  display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px;
  border: 1px solid #e2e8f0; border-radius: 8px; background: #fff;
  color: #475569; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
}
.sm-profile-lang .lang-option.active { border-color: var(--sm-blue); color: var(--sm-blue); background: var(--sm-blue-light); }
html[data-theme='dark'] .sm-profile-panel { background: #1e293b; border-color: #334155; }
html[data-theme='dark'] .sm-profile-head { border-bottom-color: #334155; }
html[data-theme='dark'] .sm-profile-head strong { color: #e2e8f0; }
html[data-theme='dark'] .sm-profile-link { color: #cbd5e1; }
html[data-theme='dark'] .sm-profile-link:hover { background: #334155; color: #7cc0ff; }
html[data-theme='dark'] .sm-profile-lang { border-top-color: #334155; }
html[data-theme='dark'] .sm-profile-lang .lang-option { background: #0f172a; border-color: #334155; color: #cbd5e1; }
html[data-theme='dark'] .sm-profile-lang .lang-option.active { border-color: #7cc0ff; color: #7cc0ff; background: #1e3a5f; }
.sm-content { flex: 1; padding: 28px 28px 32px; overflow-y: auto; min-height: 0; }
@media (min-width: 1400px) {
  .sm-content { padding: 32px 40px 40px; }
}
.sm-backdrop { display: none; }
@media (max-width: 900px) {
  .sm-sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 60;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
    box-shadow: 8px 0 24px rgba(6, 42, 82, 0.35);
  }
  .mobile-open .sm-sidebar { transform: translateX(0); }
  .collapsed .sm-sidebar { width: 250px; }
  .collapsed .sm-nav-link span, .collapsed .sm-brand-text { display: inline; }
  .sm-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 55;
    background: rgba(33, 33, 33, 0.5);
  }
  .sm-user-meta { display: none; }
  .sm-page-title { font-size: 16px; }
}

/* --- Notification bell & dropdown --- */
.sm-notif-bell { position: relative; }
.sm-notif-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  background: #ef4444;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  min-width: 18px;
  height: 18px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 4px;
  line-height: 1;
}
.notif-dropdown {
  position: fixed;
  inset: 0;
  z-index: 9998;
}
.notif-panel {
  position: absolute;
  top: 60px;
  right: 16px;
  width: 380px;
  max-height: 70vh;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.notif-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid #e2e8f0;
}
.notif-panel-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: #1e293b;
}
.notif-mark-all {
  background: none;
  border: none;
  color: #2563eb;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.notif-panel-body {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}
.notif-section-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  color: #94a3b8;
  letter-spacing: 0.04em;
  padding: 4px 8px;
  margin: 0;
}
.notif-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 8px;
  border-radius: 8px;
  transition: background 0.1s;
}
.notif-item:hover { background: #f1f5f9; }
.notif-item--alert {
  background: #fffbeb;
  border: 1px solid #fde68a;
}
.notif-item--alert:hover { background: #fef3c7; }
.notif-item--read {
  width: 100%;
  text-align: left;
  border: none;
  background: none;
  font-family: inherit;
  cursor: pointer;
}
.notif-item-body { flex: 1; min-width: 0; }
.notif-item-title {
  font-size: 13px;
  font-weight: 600;
  color: #1e293b;
  display: block;
}
.notif-item-text {
  font-size: 12px;
  color: #64748b;
  margin: 2px 0 0;
  line-height: 1.4;
}
.notif-item-time {
  font-size: 11px;
  color: #94a3b8;
}
.notif-item-dismiss {
  background: none;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 4px;
  flex-shrink: 0;
}
.notif-item-dismiss:hover {
  background: rgba(0, 0, 0, 0.06);
  color: #64748b;
}
.notif-empty {
  text-align: center;
  color: #94a3b8;
  font-size: 13px;
  padding: 24px 16px;
  margin: 0;
}
.notif-panel-foot {
  padding: 10px 16px;
  border-top: 1px solid #e2e8f0;
  display: flex;
  justify-content: flex-end;
}
.notif-close {
  border: 1px solid #cbd5e1;
  background: #fff;
  color: #334155;
  border-radius: 8px;
  padding: 6px 14px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.notif-close:hover { background: #f1f5f9; }

/* Day Close reminder (login popup) */
.dc-reminder-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1400;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.dc-reminder-modal {
  background: #fff;
  border-radius: 12px;
  width: min(460px, 94vw);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
  overflow: hidden;
}
.dc-reminder-head { background: #3f3f46; color: #fff; padding: 14px 18px; }
.dc-reminder-head h3 { margin: 0; font-size: 16px; display: flex; align-items: center; gap: 8px; }
.dc-reminder-text { margin: 0; padding: 18px; font-size: 14px; color: #334155; }
.dc-reminder-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 18px;
  border-top: 1px solid #e2e8f0;
  background: #f8fafc;
}
.dc-btn {
  border: 1px solid #d6d3d1;
  background: #fff;
  color: #44403c;
  padding: 7px 14px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
}
.dc-btn.ok { background: #005eb8; border-color: #005eb8; color: #fff; }
.dc-btn.ok:hover { background: #00468c; }
</style>
