<!--
  StoreLayout — shell for the public storefront and the staff panel.
  Hosts the top bar, the main header (logo, directory search, auth actions,
  language switch), the module navigation filtered by the user's access
  rights, the owner's read-only preview banner, the routed page and the
  footer.
-->

<template>
  <div class="store-layout" :class="{ 'app-shell': isAppMode }">
    <a href="#main-content" class="skip-link">{{ $t('common.skipToContent') }}</a>
    <header class="site-header">
      <!--
        Top bar: contact details; the viewed hotel's name when in app mode.
        Panel review: "The top panel has the hotel info should be removed" —
        phone, email, address and hotel name all leave the staff panel, so the
        strip now renders on the public storefront only. The footer still
        carries the contact details for public visitors.
      -->
      <div v-if="!isAppMode" class="top-bar">
        <div class="container top-bar-inner">
          <div class="top-bar-left">
            <span><i class="fas fa-phone" aria-hidden="true"></i> {{ contactPhone }}</span>
            <span><i class="fas fa-envelope" aria-hidden="true"></i> {{ contactEmail }}</span>
            <span><i class="fas fa-location-dot" aria-hidden="true"></i>
              {{ contactLocation }}</span>
          </div>
          <div class="top-bar-right">
            <span class="top-bar-tagline"><i class="fas fa-hotel" aria-hidden="true"></i> {{ $t('topBar.tagline')
            }}</span>
          </div>
        </div>
      </div>

      <!-- Main header: logo, directory search and account/language actions. -->
      <div class="main-header">
        <div class="container main-header-inner">
          <div v-if="isAppMode" class="app-nav-triggers">
            <button v-if="isManagement" type="button" class="home-drawer-btn" :aria-label="$t('nav.home')" @click="openDepartments">
              <i class="fas fa-home" aria-hidden="true"></i>
            </button>
            <button class="hamburger side-hamburger"
              :class="{ active: sideOpen && drawerMode === 'pages' }" @click="openDepartmentPages" :aria-expanded="sideOpen && drawerMode === 'pages'"
              :aria-label="$t('nav.menuToggle')" aria-controls="staff-drawer">
              <span></span><span></span><span></span>
            </button>
          </div>

          <router-link :to="homeLink" class="logo" @click="navOpen = false"
            :aria-label="$t('nav.portal') + ' — MRK Hotels'">
            <span class="logo-icon" aria-hidden="true"><i class="fas fa-hotel"></i></span>
            <span class="logo-text">MRK<span>Hotels</span></span>
            <HolidayDecor v-if="holiday" :holiday="holiday" />
          </router-link>

          <!--
            Return cue for the Back Office browser. Its editors are separate
            routes, so once you click Open there was no obvious way back. This
            shows only right after leaving the Back Office and clears once you
            are on it again.
          -->
          <router-link v-if="isAppMode && backToBackOffice" :to="{ name: 'hotel-back-office' }" class="bo-back">
            <i class="fas fa-arrow-left" aria-hidden="true"></i>
            <span class="bo-back-label">{{ $t('backOffice.backToBackOffice') }}</span>
          </router-link>

          <div v-if="isDirectory" class="search-bar">
            <div class="search-input-wrap">
              <label for="directory-search" class="visually-hidden">{{ $t('common.search') }}</label>
              <input id="directory-search" v-model="searchQuery" type="text" :placeholder="$t('search.placeholder')"
                @keyup.enter="handleSearch" />
              <button v-if="searchQuery" @click="clearSearch" class="search-clear" type="button"
                :aria-label="$t('common.clear')"><i class="fas fa-xmark" aria-hidden="true"></i></button>
            </div>
          </div>

          <div class="header-actions">
            <!--
              Outlet picker. The manager review asks for this on the panel, not
              just in the till: "all users even management except receptionist get
              to select which outlet would they use in order to perform their
              activities", with a property running two stores as the example.
              Hidden when there is nothing to choose between, so a single-outlet
              property is not shown a control that does nothing.
            -->
            <div v-if="showOutletPicker" class="outlet-picker">
              <label class="visually-hidden" for="active-outlet">{{ $t('outlet.switchLabel') }}</label>
              <i class="fas fa-store outlet-picker-icon" aria-hidden="true"></i>
              <select id="active-outlet" class="outlet-picker-select" :value="selectedOutlet?.outlet_id || ''"
                @change="onOutletChange($event.target.value)">
                <option value="">{{ $t('outlet.choosePlaceholder') }}</option>
                <option v-for="o in ((['hotel_admin','manager','accountant','owner'].includes(authStore.user?.user_role)) ? outlets : roleOutlets)" :key="o.outlet_id" :value="o.outlet_id">{{ o.name }}</option>
              </select>
            </div>

            <!-- Warehouse/store picker: the outlet is the business unit, the
                 store is the stock location the panel is working against. -->
            <div v-if="showStorePicker" class="outlet-picker outlet-store-picker">
              <label class="visually-hidden" for="active-store">{{ $t('outlet.storePickerLabel') }}</label>
              <i class="fas fa-warehouse outlet-picker-icon" aria-hidden="true"></i>
              <select id="active-store" class="outlet-picker-select" :value="selectedStore?.outlet_id || ''"
                @change="onStoreChange($event.target.value)">
                <option value="">{{ $t('outlet.chooseStorePlaceholder') }}</option>
                <option v-for="store in storeOutlets" :key="store.outlet_id" :value="store.outlet_id">
                  {{ store.name }}{{ isMainStore(store) ? ` · ${$t('outlet.mainStore')}` : '' }}
                </option>
              </select>
            </div>

            <template v-if="isAppMode">
              <!--
                Staff panel header: the notification bell and the profile circle
                replace the inline account chip, Portal / Dashboard / My Profile /
                Logout links and language switch. Panel review: the circle holds
                the user's INITIALS only (no name, no role), and clicking it
                reveals Portal / User Manual / My Profile / Log Out / language.
              -->
              <template v-if="authStore.isAuthenticated">
                <button type="button" class="header-bell" :aria-expanded="showNotifDropdown"
                  :aria-label="$t('notifications.unreadCount', { count: notifStore.unreadCount })"
                  @click="toggleNotifDropdown">
                  <i class="fas fa-bell" aria-hidden="true"></i>
                  <span v-if="notifStore.unreadCount > 0" class="header-bell-badge">{{ notifStore.unreadCount > 99 ?
                    '99+' : notifStore.unreadCount }}</span>
                </button>
                <div class="profile-menu">
                  <button type="button" class="profile-menu-trigger" :aria-expanded="profileOpen"
                    :aria-label="$t('nav.profile')" @click="profileOpen = !profileOpen">
                    <span class="profile-menu-avatar has-image" v-if="accountAvatarUrl" aria-hidden="true">
                      <img :src="accountAvatarUrl" :alt="accountName" class="profile-menu-avatar-img" />
                    </span>
                    <span v-else class="profile-menu-avatar" aria-hidden="true">{{ accountInitials }}</span>
                  </button>
                  <div v-if="profileOpen" class="profile-menu-backdrop" @click="profileOpen = false"></div>
                  <div v-if="profileOpen" class="profile-menu-panel">
                    <div class="profile-menu-head">
                      <span class="profile-menu-avatar has-image" v-if="accountAvatarUrl" aria-hidden="true">
                        <img :src="accountAvatarUrl" :alt="accountName" class="profile-menu-avatar-img" />
                      </span>
                      <span v-else class="profile-menu-avatar" aria-hidden="true">{{ accountInitials }}</span>
                      <strong class="profile-menu-name">{{ accountName }}</strong>
                    </div>
                    <router-link :to="{ name: 'public-home' }" class="profile-menu-link" @click="profileOpen = false">
                      <i class="fas fa-store" aria-hidden="true"></i> {{ $t('nav.portal') }}
                    </router-link>
                    <router-link :to="{ name: 'user-manual' }" class="profile-menu-link" @click="profileOpen = false">
                      <i class="fas fa-book-open" aria-hidden="true"></i> {{ $t('nav.userManual') }}
                    </router-link>
                    <router-link :to="{ name: 'hotel-profile' }" class="profile-menu-link" @click="profileOpen = false">
                      <i class="fas fa-user-circle" aria-hidden="true"></i> {{ $t('nav.profile') }}
                    </router-link>
                    <button type="button" class="profile-menu-link theme-toggle" :aria-pressed="themeStore.isDark"
                      :title="themeStore.isDark ? $t('topBar.lightMode') : $t('topBar.darkMode')"
                      @click="themeStore.toggleTheme()">
                      <i :class="themeStore.isDark ? 'fas fa-sun' : 'fas fa-moon'" aria-hidden="true"></i>
                      {{ themeStore.isDark ? $t('topBar.lightMode') : $t('topBar.darkMode') }}
                    </button>
                    <div class="profile-menu-lang" role="group" :aria-label="$t('topBar.language')">
                      <button type="button" class="lang-option" :class="{ active: locale === 'en' }"
                        @click="setLocale('en')" :title="$t('topBar.switchToEnglish')" :aria-pressed="locale === 'en'">
                        <span class="lang-flag" aria-hidden="true">🇬🇧</span>
                        <span class="lang-code">EN</span>
                      </button>
                      <button type="button" class="lang-option" :class="{ active: locale === 'sw' }"
                        @click="setLocale('sw')" :title="$t('topBar.switchToSwahili')" :aria-pressed="locale === 'sw'">
                        <span class="lang-flag" aria-hidden="true">🇹🇿</span>
                        <span class="lang-code">SW</span>
                      </button>
                    </div>
                    <button type="button" class="profile-menu-link" @click="profileOpen = false; handleLogout()">
                      <i class="fas fa-right-from-bracket" aria-hidden="true"></i> {{ $t('nav.logout') }}
                    </button>
                  </div>
                </div>
              </template>
              <router-link v-else to="/login" class="action-link">
                <i class="fas fa-user" aria-hidden="true"></i>
                <span class="action-label">{{ $t('nav.signIn') }}</span>
              </router-link>
            </template>
            <template v-else>
              <template v-if="authStore.isAuthenticated">
                <router-link :to="dashboardRoute" class="action-link" @click="navOpen = false">
                  <i class="fas fa-gauge-high" aria-hidden="true"></i>
                  <span class="action-label">{{ $t('nav.dashboard') }}</span>
                </router-link>
                <button @click="handleLogout" class="action-link logout-btn">
                  <i class="fas fa-right-from-bracket" aria-hidden="true"></i>
                  <span class="action-label">{{ $t('nav.logout') }}</span>
                </button>
              </template>
              <router-link v-else to="/login" class="action-link">
                <i class="fas fa-user" aria-hidden="true"></i>
                <span class="action-label">{{ $t('nav.signIn') }}</span>
              </router-link>
              <ThemeToggle class="public-theme" />
              <div class="lang-switch" role="group" :aria-label="$t('topBar.language')">
                <button type="button" class="lang-option" :class="{ active: locale === 'en' }" @click="setLocale('en')"
                  :title="$t('topBar.switchToEnglish')" :aria-pressed="locale === 'en'">
                  <span class="lang-flag" aria-hidden="true">🇬🇧</span>
                  <span class="lang-code">EN</span>
                </button>
                <button type="button" class="lang-option" :class="{ active: locale === 'sw' }" @click="setLocale('sw')"
                  :title="$t('topBar.switchToSwahili')" :aria-pressed="locale === 'sw'">
                  <span class="lang-flag" aria-hidden="true">🇹🇿</span>
                  <span class="lang-code">SW</span>
                </button>
              </div>
            </template>
          </div>

          <button v-if="!isAppMode" class="hamburger" :class="{ active: navOpen }" @click="navOpen = !navOpen"
            :aria-expanded="navOpen" :aria-label="$t('nav.menuToggle')" aria-controls="mobile-menu">
            <span></span><span></span><span></span>
          </button>
        </div>

        <!-- Collapsible mobile menu (public pages only — staff use the sidebar drawer). -->
        <div v-if="!isAppMode" id="mobile-menu" class="mobile-dropdown" :class="{ open: navOpen }">
          <div class="mobile-dropdown-inner">
            <div v-if="isDirectory" class="mobile-search">
              <div class="mobile-search-row">
                <input v-model="searchQuery" type="text" :placeholder="$t('search.placeholder')"
                  @keyup.enter="handleSearch(); navOpen = false" :aria-label="$t('common.search')" />
                <button v-if="searchQuery" @click="clearSearch(); navOpen = false" class="search-clear" type="button"
                  :aria-label="$t('common.clear')"><i class="fas fa-xmark" aria-hidden="true"></i></button>
              </div>
            </div>

            <template v-if="isAppMode">
              <router-link v-for="item in allModulesFlat" :key="item.key || item.to" :to="item.to" class="mobile-link"
                @click="navOpen = false">
                <i :class="item.icon" aria-hidden="true"></i> {{ item.label }}
              </router-link>
              <div class="mobile-divider"></div>
              <router-link :to="{ name: 'public-home' }" class="mobile-link" @click="navOpen = false">
                <i class="fas fa-store" aria-hidden="true"></i> {{ $t('nav.portal') }}
              </router-link>
              <router-link :to="{ name: 'user-manual' }" class="mobile-link" @click="navOpen = false">
                <i class="fas fa-book-open" aria-hidden="true"></i> {{ $t('nav.userManual') }}
              </router-link>
              <router-link :to="{ name: 'hotel-profile' }" class="mobile-link" @click="navOpen = false">
                <i class="fas fa-user-circle" aria-hidden="true"></i> {{ $t('nav.profile') }}
              </router-link>
            </template>
            <template v-else>
              <router-link :to="{ name: 'marketing-home' }" class="mobile-link" @click="navOpen = false">
                <i class="fas fa-home" aria-hidden="true"></i> {{ $t('nav.home') }}
              </router-link>
              <router-link :to="{ name: 'public-home' }" class="mobile-link" @click="navOpen = false">
                <i class="fas fa-hotel" aria-hidden="true"></i> {{ $t('nav.hotels') }}
              </router-link>
              <router-link :to="{ name: 'public-booking' }" class="mobile-link" @click="navOpen = false">
                <i class="fas fa-calendar-check" aria-hidden="true"></i> {{ $t('nav.bookStay') }}
              </router-link>
              <router-link to="/portal/pricing" class="mobile-link" @click="navOpen = false">
                <i class="fas fa-cloud" aria-hidden="true"></i> {{ $t('nav.poweredByTscl') }}
              </router-link>
            </template>

            <div class="mobile-divider"></div>

            <template v-if="authStore.isAuthenticated">
              <router-link v-if="!isAppMode" :to="dashboardRoute" class="mobile-link" @click="navOpen = false">
                <i class="fas fa-gauge-high" aria-hidden="true"></i> {{ $t('nav.dashboard') }}
              </router-link>
              <button @click="handleLogout" class="mobile-link logout">
                <i class="fas fa-right-from-bracket" aria-hidden="true"></i> {{ $t('nav.logout') }}
              </button>
            </template>
            <template v-else>
              <router-link to="/login" class="mobile-link" @click="navOpen = false">
                <i class="fas fa-user" aria-hidden="true"></i> {{ $t('nav.signIn') }}
              </router-link>
            </template>

            <div class="mobile-divider"></div>

            <button class="mobile-link theme-toggle" :aria-pressed="themeStore.isDark"
              @click="themeStore.toggleTheme()">
              <i :class="themeStore.isDark ? 'fas fa-sun' : 'fas fa-moon'" aria-hidden="true"></i>
              {{ themeStore.isDark ? $t('topBar.lightMode') : $t('topBar.darkMode') }}
            </button>

            <button class="mobile-link" @click="toggleLocale">
              <span class="mobile-lang-flag" aria-hidden="true">{{ locale === 'sw' ? '🇬🇧' : '🇹🇿' }}</span>
              {{ locale === 'sw' ? $t('topBar.switchToEnglish') : $t('topBar.switchToSwahili') }}
            </button>
          </div>
        </div>
      </div>

      <!-- Module navigation: access-filtered staff links, or the public links. -->
      <nav class="main-nav" :class="{ 'main-nav--app': isAppMode }" :aria-label="$t('common.navigation')">
        <div class="container nav-inner">
          <div v-if="isAppMode" class="nav-links nav-scroll">
            <!-- Staff work entirely from their dashboard (chart, bars and
                 modals), so module links are hidden for every staff role —
                 no more jumping between tabs. -->
          </div>
          <div v-else class="nav-links">
            <router-link :to="{ name: 'marketing-home' }" class="nav-link" @click="navOpen = false">
              <i class="fas fa-home" aria-hidden="true"></i> {{ $t('nav.home') }}
            </router-link>
            <router-link :to="{ name: 'public-home' }" class="nav-link" @click="navOpen = false">
              <i class="fas fa-hotel" aria-hidden="true"></i> {{ $t('nav.hotels') }}
            </router-link>
            <router-link :to="{ name: 'public-booking' }" class="nav-link" @click="navOpen = false">
              <i class="fas fa-calendar-check" aria-hidden="true"></i> {{ $t('nav.bookStay') }}
            </router-link>
            <div class="nav-powered-wrap">
              <router-link to="/portal/pricing" class="nav-link nav-link--powered" @click="navOpen = false">
                {{ $t('nav.poweredByTscl') }}
              </router-link>
              <div v-if="poweredTipOpen" class="powered-tip-bubble">
                <span>{{ $t('nav.poweredByTsclTip') }}</span>
                <button type="button" class="powered-tip-close" :aria-label="$t('common.close')"
                  @click.stop.prevent="poweredTipOpen = false">
                  <i class="fas fa-times" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          </div>
          <div class="nav-right">
            <button v-if="isAppMode" class="nav-bell" @click="toggleNotifDropdown"
              :aria-label="$t('notifications.unreadCount', { count: notifStore.unreadCount })">
              <i class="fas fa-bell"></i>
              <span v-if="notifStore.unreadCount > 0" class="nav-bell-badge">{{ notifStore.unreadCount > 99 ? '99+' :
                notifStore.unreadCount }}</span>
            </button>
            <span v-else class="nav-text"><i class="fas fa-moon" aria-hidden="true"></i> {{ $t('nav.fastBooking')
            }}</span>
          </div>
        </div>
      </nav>
    </header>

    <!-- Staff drawer: collapsed by default; the hamburger slides it in over a
         dark overlay. Holds every module the role can access (messages,
         inventory, reports, ...) so the dashboard stays uncluttered. -->
    <Transition name="drawer-fade">
      <div v-if="isAppMode && sideOpen" class="drawer-overlay" aria-hidden="true" @click="sideOpen = false"></div>
    </Transition>
    <Transition name="drawer-slide">
      <aside v-if="isAppMode && sideOpen" id="staff-drawer" class="staff-drawer" :aria-label="$t('common.navigation')">
        <div class="drawer-head">
          <router-link :to="homeLink" class="logo drawer-brand" :aria-label="$t('nav.portal') + ' — MRK Hotels'"
            @click="sideOpen = false">
            <span class="logo-icon" aria-hidden="true"><i class="fas fa-hotel"></i></span>
            <span class="logo-text">MRK<span>Hotels</span></span>
            <HolidayDecor v-if="holiday" :holiday="holiday" />
          </router-link>
          <button type="button" class="drawer-close" :aria-label="$t('common.close')" @click="sideOpen = false">
            <i class="fas fa-times" aria-hidden="true"></i>
          </button>
        </div>
        <div v-if="isAppMode && authStore.isAuthenticated" class="drawer-user">
          <span class="drawer-user-avatar has-image" v-if="accountAvatarUrl" aria-hidden="true">
            <img :src="accountAvatarUrl" :alt="accountName" class="drawer-user-avatar-img" />
          </span>
          <span v-else class="drawer-user-avatar" aria-hidden="true">{{ accountInitials }}</span>
          <span class="drawer-user-meta">
            <strong>{{ accountName }}</strong>
            <RoleBadge />
          </span>
        </div>
        <nav class="drawer-nav">
          <template v-if="drawerMode === 'departments'">
            <button
              v-for="department in departments"
              :key="department.key"
              type="button"
              class="drawer-link drawer-department"
              @click="selectDepartment(department)"
            >
              <i :class="department.icon" aria-hidden="true"></i> {{ department.label }}
              <i class="fas fa-arrow-right drawer-department-arrow" aria-hidden="true"></i>
            </button>
          </template>
          <template v-else>
          <template v-for="item in drawerModules" :key="item.to || item.key">
            <template v-if="item.children">
              <button type="button" class="drawer-link drawer-acc-head" @click="toggleAccordion(item.key)">
                <i :class="item.icon" aria-hidden="true"></i> {{ item.label }}
                <i class="fas fa-chevron-down drawer-acc-caret" :class="{ open: accOpen(item.key) }"
                  aria-hidden="true"></i>
              </button>
              <div class="drawer-acc-children" :class="{ open: accOpen(item.key) }">
                <div class="drawer-acc-children-inner">
                  <template v-for="child in item.children" :key="child.key || child.to">
                    <template v-if="child.children">
                      <button type="button" class="drawer-link drawer-acc-subhead"
                        @click="toggleSubAccordion(item.key, child.key)">
                        <i :class="child.icon" aria-hidden="true"></i> {{ child.label }}
                        <i class="fas fa-chevron-down drawer-acc-caret"
                          :class="{ open: subAccOpen(item.key, child.key) }" aria-hidden="true"></i>
                      </button>
                      <div class="drawer-acc-subchildren" :class="{ open: subAccOpen(item.key, child.key) }">
                        <div class="drawer-acc-subchildren-inner">
                          <button v-for="gchild in child.children.filter((c) => c.action)" :key="gchild.action"
                            type="button" class="drawer-link drawer-acc-subchild"
                            @click="handleAccordionAction(child.key, gchild.action)">
                            <i :class="gchild.icon" aria-hidden="true"></i> {{ gchild.label }}
                          </button>
                          <router-link v-for="gchild in child.children.filter((c) => c.to)" :key="gchild.to"
                            :to="gchild.to" class="drawer-link drawer-acc-subchild" @click="sideOpen = false">
                            <i :class="gchild.icon" aria-hidden="true"></i> {{ gchild.label }}
                          </router-link>
                        </div>
                      </div>
                    </template>
                    <template v-else>
                      <button v-if="child.action" :key="child.action" type="button" class="drawer-link drawer-acc-child"
                        @click="handleAccordionAction(item.key, child.action)">
                        <i :class="child.icon" aria-hidden="true"></i> {{ child.label }}
                      </button>
                      <router-link v-else :key="child.to" :to="child.to" class="drawer-link drawer-acc-child"
                        @click="sideOpen = false">
                        <i :class="child.icon" aria-hidden="true"></i> {{ child.label }}
                      </router-link>
                    </template>
                  </template>
                </div>
              </div>
            </template>
            <router-link v-else :key="item.to" :to="item.to" class="drawer-link" :class="{ 'is-exact': item.exact }"
              @click="sideOpen = false">
              <i :class="item.icon" aria-hidden="true"></i> {{ item.label }}
            </router-link>
          </template>
          </template>
        </nav>
        <div class="drawer-foot">
          <button class="drawer-link drawer-notif" @click="toggleNotifDropdown(); sideOpen = false">
            <i class="fas fa-bell" aria-hidden="true"></i>
            {{ $t('notifications.title') }}
            <span v-if="notifStore.unreadCount > 0" class="drawer-notif-badge">{{ notifStore.unreadCount > 99 ? '99+' :
              notifStore.unreadCount }}</span>
          </button>
          <!-- Portal / User Manual / My Profile / Log Out / language now live
               in the top-right profile circle, so they leave the drawer. -->
        </div>
      </aside>
    </Transition>

    <!-- Notification dropdown panel -->
    <div v-if="showNotifDropdown && isAppMode" class="notif-dropdown" @click.self="showNotifDropdown = false">
      <div class="notif-panel">
        <div class="notif-panel-head">
          <h3>{{ $t('notifications.title') }}</h3>
          <button v-if="notifStore.unreadCount > 0" class="notif-mark-all"
            @click="notifStore.markAllRead(); showNotifDropdown = false">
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
              <button class="notif-item-dismiss" @click="notifStore.dismissAlert(alert.id)"
                :aria-label="$t('common.close')">
                <i class="fas fa-xmark"></i>
              </button>
            </div>
          </div>
          <div v-if="notifStore.notifications.length" class="notif-section">
            <p class="notif-section-label">{{ $t('notifications.recent') }}</p>
            <button v-for="notif in notifStore.notifications" :key="notif.id" type="button"
              class="notif-item notif-item-btn" @click="notifStore.markRead(notif.id)">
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
          <button class="btn btn-sm btn-secondary" @click="showNotifDropdown = false">{{ $t('common.close') }}</button>
          <button type="button" class="btn btn-sm btn-sound" @click="showNotifSound = !showNotifSound">
            <i class="fas fa-music"></i> {{ $t('notificationSound.soundSettings') }}
          </button>
        </div>
        <div v-if="showNotifSound" class="notif-sound-wrap">
          <NotificationSoundSettings />
        </div>
      </div>
    </div>

    <!-- Read-only banner shown when an owner is previewing one of their hotels. -->
    <div v-if="isOwnerViewing" class="owner-banner" role="status">
      <i class="fas fa-eye" aria-hidden="true"></i>
      <span>{{ $t('owner.viewingHotel', { hotel: hotelNameForBanner }) }}</span>
      <span class="owner-banner-readonly">{{ $t('owner.readOnly') }}</span>
      <button class="owner-banner-btn" @click="exitOwnerView">
        <i class="fas fa-arrow-left" aria-hidden="true"></i> {{ $t('owner.backToOwnerPanel') }}
      </button>
    </div>

    <!-- Routed page content with a fade transition between pages. A shimmer
         skeleton fills the brief gap on public routes while the leaving page
         fades out and the next one fades in. -->
    <main id="main-content" tabindex="-1">
      <div v-if="routeResolving && !isAppMode" class="route-skeleton" aria-hidden="true">
        <SkeletonLoader variant="cards" :count="6" :cols="3" />
      </div>
      <RouterView v-slot="{ Component }">
        <Transition name="page" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </main>

    <!-- Site footer: brand, quick links, support and contact details.
         Hidden in the staff panel (/app) — panels use the full viewport. -->
    <footer v-if="!isAppMode" class="site-footer">
      <div class="container footer-grid">
        <div>
          <div class="footer-logo">
            <span class="logo-icon" aria-hidden="true"><i class="fas fa-hotel"></i></span>
            <span class="logo-text">MRK<span>Hotels</span></span>
            <HolidayDecor v-if="holiday" :holiday="holiday" />
          </div>
          <p class="footer-desc">{{ $t('footer.description') }}</p>
        </div>
        <div>
          <h4>{{ $t('footer.quickLinks') }}</h4>
          <router-link :to="{ name: 'public-home' }">{{ $t('nav.hotels') }}</router-link>
          <router-link :to="{ name: 'public-booking' }">{{ $t('nav.bookStay') }}</router-link>
          <div class="footer-powered">
            <router-link to="/portal/pricing" class="footer-powered-link">{{ $t('nav.poweredByTscl') }}</router-link>
            <span class="footer-powered-tip">{{ $t('nav.poweredByTsclTip') }}</span>
          </div>
          <router-link :to="{ name: 'login' }">{{ $t('nav.signIn') }}</router-link>
        </div>
        <div>
          <h4>{{ $t('footer.support') }}</h4>
          <a href="#">{{ $t('footer.helpCenter') }}</a>
          <a href="#">{{ $t('footer.privacyPolicy') }}</a>
          <a href="#">{{ $t('footer.terms') }}</a>
        </div>
        <div>
          <h4>{{ $t('footer.contact') }}</h4>
          <p><i class="fas fa-phone" aria-hidden="true"></i> {{ contactPhone }}</p>
          <p><i class="fas fa-envelope" aria-hidden="true"></i> {{ contactEmail }}</p>
          <p><i class="fas fa-location-dot" aria-hidden="true"></i> {{ contactLocation }}</p>
        </div>
      </div>
      <div class="footer-bottom">
        <div class="container">
          <span>{{ $t('footer.copyright', { year }) }}</span>
        </div>
      </div>
    </footer>

    <!-- Welcome card: once per visit, introduces what the TSCL system offers
         and links to pricing. Mobile-first — desktop already has the nav tooltip. -->
    <Transition name="welcome-ad">
      <div v-if="welcomeAdOpen" class="welcome-ad" role="dialog" :aria-label="$t('nav.welcomeAd.title')">
        <div class="welcome-ad-card">
          <button type="button" class="welcome-ad-close" :aria-label="$t('common.close')" @click="closeWelcomeAd">
            <i class="fas fa-times" aria-hidden="true"></i>
          </button>
          <p class="welcome-ad-kicker">{{ $t('nav.welcomeAd.kicker') }}</p>
          <h3 class="welcome-ad-title">{{ $t('nav.welcomeAd.title') }}</h3>
          <ul class="welcome-ad-services">
            <li><i class="fas fa-calendar-check" aria-hidden="true"></i> {{ $t('nav.welcomeAd.s1') }}</li>
            <li><i class="fas fa-people-roof" aria-hidden="true"></i> {{ $t('nav.welcomeAd.s2') }}</li>
            <li><i class="fas fa-mobile-screen" aria-hidden="true"></i> {{ $t('nav.welcomeAd.s3') }}</li>
            <li><i class="fas fa-chart-line" aria-hidden="true"></i> {{ $t('nav.welcomeAd.s4') }}</li>
          </ul>
          <router-link to="/portal/pricing" class="welcome-ad-cta" @click="closeWelcomeAd">
            {{ $t('nav.welcomeAd.cta') }}
          </router-link>
        </div>
      </div>
    </Transition>

    <!-- Outlet gate: every operating role chooses the outlet they work in as
         soon as they sign in. A property with one outlet starts there
         automatically; multiple outlets are grouped by type first so the
         manager can pick the exact store or counter. -->
    <div v-if="outletGateOpen" class="outlet-gate-backdrop">
      <div class="outlet-gate" role="dialog" aria-modal="true" :aria-label="$t('outlet.gateTitle')">
        <div class="outlet-gate-head">
          <i :class="gateTitleIcon" aria-hidden="true"></i>
          <div>
            <h3>{{ gateTitle }}</h3>
            <p>{{ $t('outlet.gateHint') }}</p>
          </div>
          <button v-if="gateStep !== 'type'" type="button" class="outlet-gate-back" @click="goBackFromGate">
            <i class="fas fa-arrow-left" aria-hidden="true"></i> {{ $t('outlet.gateBack') }}
          </button>
        </div>

        <div v-if="gateStep === 'type'" class="outlet-gate-list">
          <button v-for="group in outletTypeGroups" :key="group.type" type="button" class="outlet-gate-option"
            @click="chooseType(group)">
            <i :class="group.icon" aria-hidden="true"></i>
            <span class="outlet-gate-copy">
              <strong>{{ group.label }}</strong>
              <small>{{ $t('outlet.gatePointCount', { count: group.outlets.length }) }}</small>
            </span>
            <i class="fas fa-chevron-right outlet-gate-arrow" aria-hidden="true"></i>
          </button>
          <p v-if="!outlets.length" class="outlet-gate-empty">{{ $t('outlet.gateEmpty') }}</p>
          <button v-if="canCreateStore" type="button" class="outlet-gate-create" :disabled="gateBusy" @click="startCreateStore">
            <i class="fas fa-plus" aria-hidden="true"></i> {{ $t('outlet.gateCreateStore') }}
          </button>
        </div>

        <div v-else-if="gateStep === 'point'" class="outlet-gate-list">
          <button v-for="o in gateOutlets" :key="o.outlet_id" type="button" class="outlet-gate-option"
            @click="chooseOutlet(o)">
            <i :class="gateTitleIcon" aria-hidden="true"></i>
            <span class="outlet-gate-copy">
              <strong>{{ o.name }}</strong>
              <small>{{ o.stock_department?.name || $t('outlet.gateNoShelf') }}</small>
            </span>
          </button>
          <p v-if="!gateOutlets.length" class="outlet-gate-empty">{{ $t('outlet.gateEmpty') }}</p>
        </div>

        <div v-else-if="gateStep === 'store'" class="outlet-gate-list">
          <button v-if="selectedStore" type="button" class="outlet-gate-option" @click="chooseStore(selectedStore)">
            <i class="fas fa-warehouse" aria-hidden="true"></i>
            <span class="outlet-gate-copy">
              <strong>{{ selectedStore.name }}</strong>
              <small>
                {{ selectedStore.stock_department?.name || $t('outlet.gateNoShelf') }}
                <template v-if="isMainStore(selectedStore)"> · {{ $t('outlet.mainStore') }}</template>
              </small>
            </span>
            <i class="fas fa-chevron-right outlet-gate-arrow" aria-hidden="true"></i>
          </button>
          <p v-if="selectedStore && gateStoreList.length" class="outlet-gate-hint">{{ $t('outlet.orChooseStore') }}</p>
          <button v-for="store in gateStoreList" :key="store.outlet_id" type="button" class="outlet-gate-option"
            @click="chooseStore(store)">
            <i class="fas fa-warehouse" aria-hidden="true"></i>
            <span class="outlet-gate-copy">
              <strong>{{ store.name }}</strong>
              <small>
                {{ store.stock_department?.name || $t('outlet.gateNoShelf') }}
                <template v-if="isMainStore(store)"> · {{ $t('outlet.mainStore') }}</template>
              </small>
            </span>
            <i class="fas fa-chevron-right outlet-gate-arrow" aria-hidden="true"></i>
          </button>
          <p v-if="!selectedStore && !gateStoreList.length" class="outlet-gate-empty">{{ $t('outlet.gateEmpty') }}</p>
        </div>

        <div v-else class="outlet-gate-form">
          <label for="manager-gate-store-name">{{ $t('outlet.gateStoreNameLabel') }}</label>
          <input id="manager-gate-store-name" v-model="newStoreName" type="text" maxlength="100"
            :placeholder="$t('outlet.gateStoreNamePlaceholder')" @keyup.enter="createStore" />
          <p v-if="gateError" class="outlet-gate-error">{{ gateError }}</p>
          <button type="button" class="outlet-gate-submit" :disabled="gateBusy || !newStoreName.trim()"
            @click="createStore">
            <i class="fas fa-plus" aria-hidden="true"></i>
            {{ gateBusy ? $t('outlet.gateCreatingStore') : $t('outlet.gateCreateStoreButton') }}
          </button>
        </div>
        <div class="outlet-gate-foot">
          <button type="button" class="outlet-gate-logout" :disabled="gateBusy" @click="handleLogout">
            <i class="fas fa-right-from-bracket" aria-hidden="true"></i> {{ $t('common.logout') }}
          </button>
        </div>
      </div>
    </div>

    <!-- The staff order pad lives in this shell, so the waiter and bar-tender
         panels get the unsettled-order Day Close reminder from here. -->
    <DayCloseReminderModal v-if="!outletGateOpen && selectedOutlet" proceed-route="cashier-day-close"
      :can-proceed-roles="DAY_CLOSE_ROLES" :role="authStore.user?.user_role" />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import RoleBadge from '@/components/RoleBadge.vue'
import { outletApi, publicApi } from '@/api'
import { MODULES } from '@/config/modules'
import { clearOwnerHotel, ownerHotelId, ownerHotelName } from '@/utils/ownerView'
import { avatarUrl } from '@/utils/format'
import { useHoliday } from '@/composables/useHoliday'
import HolidayDecor from '@/components/HolidayDecor.vue'
import { initEcho, destroyEcho } from '@/plugins/echo'
import { joinPresence, leavePresence } from '@/composables/usePresence'
import { useDistribution } from '@/composables/useDistribution'
import { useNotificationStore } from '@/stores/notifications'
import { useNotificationSettingsStore } from '@/stores/notificationSettings'
import NotificationSoundSettings from '@/components/notification/NotificationSoundSettings.vue'
import DayCloseReminderModal from '@/components/cashier/DayCloseReminderModal.vue'
import { useWorkingDateStore } from '@/stores/workingDate'
import { useOutletContext } from '@/composables/useOutletContext'
import { useThemeStore } from '@/stores/theme'
import SkeletonLoader from '@/components/SkeletonLoader.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const authStore = useAuthStore()
const themeStore = useThemeStore()
const notifStore = useNotificationStore()
const workingDateStore = useWorkingDateStore()
// The review's Day Close reminder lists the waiter panel too, so a waiter may
// walk from it into Day Close; every other role may only CONFIRM.
const DAY_CLOSE_ROLES = ['cashier', 'bartender', 'waiter', 'store_manager', 'hotel_admin', 'manager']

// The signed-in user's full display name (used by the header account chip and
// the staff drawer), falling back across every field the API may provide.
const accountName = computed(() =>
  authStore.user?.full_name ||
  [authStore.user?.first_name, authStore.user?.last_name].filter(Boolean).join(' ') ||
  authStore.user?.name ||
  (authStore.user?.email || '').split('@')[0] ||
  authStore.user?.user_role ||
  'User',
)

// Two-letter initials for the account avatar (e.g. "JD" for Jane Doe).
const accountInitials = computed(() => {
  const parts = accountName.value.split(' ').filter(Boolean)
  return (parts.slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('') || 'U')
})

const accountAvatarUrl = computed(() => avatarUrl(authStore.user?.profile_picture))

const { holiday } = useHoliday()

const year = new Date().getFullYear()
// Header UI state: the mobile menu toggle, the directory search query, and notification dropdown.
const navOpen = ref(false)
// Staff drawer (hamburger menu) open state — collapsed by default. The home
// button opens the department picker; the hamburger opens pages for the
// department the user is currently in.
const sideOpen = ref(false)
const drawerMode = ref('pages')
const activeDepartment = ref('')
const homeOptionSelected = ref(false)
const keepDrawerOpen = ref(false)
const keepDrawerAccordionOpen = ref(false)
const showNotifDropdown = ref(false)

function allowedDepartmentKeysForRole() {
  return ['dashboard', 'front-desk', 'restaurant-bar', 'guest-services', 'inventory-procurement', 'communication', 'back-office']
}

function firstNavigableTo(item) {
  if (!item) return '/app'
  if (item.to) return item.to
  for (const child of (item.children || [])) {
    if (child.to) return child.to
    if (child.children) {
      const nested = child.children.find((c) => c.to)
      if (nested?.to) return nested.to
    }
  }
  return '/app'
}

/** Home icon picker: management gets cross-panel departments; other roles get their own sidebar sections. */
const departments = computed(() => {
  if (isManagement.value) {
    const all = [
      { key: 'dashboard', icon: 'fas fa-gauge-high', label: t('overview.title'), to: '/app/overview' },
      { key: 'front-desk', icon: 'fas fa-bed', label: t('accordion.frontDesk'), to: '/app' },
      { key: 'restaurant-bar', icon: 'fas fa-utensils', label: t('accordion.foodBeverage'), to: '/app/pos/dine-in' },
      { key: 'guest-services', icon: 'fas fa-broom', label: t('accordion.guestServices'), to: '/app/housekeeping' },
      { key: 'inventory-procurement', icon: 'fas fa-boxes-stacked', label: t('accordion.inventoryProcurement'), to: '/app/store/dashboard' },
      { key: 'communication', icon: 'fas fa-comments', label: t('accordion.communication'), to: '/app/messages' },
      { key: 'back-office', icon: 'fas fa-briefcase', label: t('backOffice.title'), to: '/app/back-office' },
    ]
    return all.filter((d) => new Set(allowedDepartmentKeysForRole()).has(d.key))
  }
  return visibleModules.value.map((item) => ({
    key: item.key,
    icon: item.icon,
    label: item.label,
    to: firstNavigableTo(item),
    hasChildren: !!item.children?.length,
  }))
})

const departmentModuleKeys = {
  dashboard: ['dashboard', 'overview'],
  'front-desk': [
    'front-desk', 'reception-reservations', 'reception-payments', 'reception-comms', 'reception-admin',
    'rates', 'dashboard', 'reservations', 'rooms', 'guests', 'payments', 'booking-requisitions',
    'distribution', 'group-front-desk', 'night-audit', 'activity-log-report',
  ],
  'restaurant-bar': [
    'restaurant-bar', 'group-fnb', 'kitchen-board', 'take-order', 'orders', 'menu', 'outlets',
    'issue-reports', 'pos-reports', 'item-lookup', 'pos-sales', 'shift', 'dashboard',
  ],
  'guest-services': ['guest-services', 'housekeeping', 'laundry', 'fun-games'],
  'inventory-procurement': [
    'inventory-procurement', 'group-stock', 'store-dashboard', 'store-reports',
    'store-expenses', 'store-cash-register', 'stock-counts', 'stock-adjust', 'store-low-stock',
    'inventory', 'departments', 'categories', 'suppliers', 'requisitions',
    'purchase-requisitions', 'purchase-orders', 'goods-received', 'accounting',
  ],
  communication: ['communication', 'group-comms', 'messages', 'statuses', 'requisitions'],
  'back-office': [
    'back-office', 'group-admin', 'group-reports', 'staff', 'hotel-settings', 'hotel-marketing',
    'trusted-devices', 'activity-log-report', 'overrides', 'imports', 'reports', 'staff-reports', 'pos-reports',
    'printer', 'accounting', 'night-audit', 'integrations/booking-com',
    'integrations/quickbooks', 'integrations/xero',
  ],
}

function openDepartments() {
  openAcc.value = ''
  openSubAccs.value = new Set()
  drawerMode.value = 'departments'
  sideOpen.value = true
}

function openDepartmentPages() {
  if (isManagement.value && !activeDepartment.value) {
    drawerMode.value = 'departments'
    sideOpen.value = true
    return
  }
  if (!isManagement.value) {
    activeDepartment.value = ''
  }
  openAcc.value = ''
  openSubAccs.value = new Set()
  drawerMode.value = 'pages'
  sideOpen.value = !sideOpen.value
  if (sideOpen.value) {
    if (isManagement.value) {
      openMainAccordionForPath(route.path)
    } else {
      openDrawerAccordionForPath(route.path)
    }
  }
}

function applyManagementDepartment(department) {
  activeDepartment.value = department.key
  homeOptionSelected.value = true
  openAcc.value = ''
  openSubAccs.value = new Set()
  drawerMode.value = 'pages'
  sideOpen.value = true
  const target = department.to || route.path
  if (department.to && route.path !== department.to) {
    keepDrawerOpen.value = true
    keepDrawerAccordionOpen.value = true
    router.push(department.to)
  }
  openMainAccordionForPath(target)
}

async function selectDepartment(department) {
  if (!isManagement.value) {
    activeDepartment.value = department.key
    homeOptionSelected.value = true
    openSubAccs.value = new Set()
    if (department.hasChildren) {
      openAcc.value = department.key
      openSubAccs.value = new Set(subAccordionKeys(department.key, departmentModuleKeys[department.key] || []))
      drawerMode.value = 'pages'
      sideOpen.value = true
      return
    }
    openAcc.value = ''
    openSubAccs.value = new Set()
    drawerMode.value = 'pages'
    sideOpen.value = false
    router.push(department.to)
    return
  }

  if (department.key === 'restaurant-bar' || department.key === 'inventory-procurement') {
    await openDepartmentOutletGate(department)
    return
  }

  applyManagementDepartment(department)
}

/** Infers the active department from a route so the hamburger stays scoped. */
function inferDepartment(path) {
  if (path === '/app/overview') return 'dashboard'
  if (path === '/app' || path === '/app/') {
    return (activeDepartment.value === 'dashboard' || activeDepartment.value === 'front-desk')
      ? activeDepartment.value
      : 'front-desk'
  }
  if (path.startsWith('/app/back-office') || path.startsWith('/app/settings')
    || path.startsWith('/app/staff') || path.startsWith('/app/import')
    || path.startsWith('/app/night-audit') || path.startsWith('/app/activity-log-report')
    || path.startsWith('/app/overrides') || path.startsWith('/app/reports')
    || path.startsWith('/app/integrations/booking-com') || path.startsWith('/app/marketing')) return 'back-office'
  if (path.startsWith('/app/store') || path.startsWith('/app/purchase')
    || path.startsWith('/app/goods-received') || path.startsWith('/app/inventory')
    || path.startsWith('/app/suppliers') || path.startsWith('/app/requisitions')) return 'inventory-procurement'
  if (path.startsWith('/app/pos') || path.startsWith('/app/take-order')
    || path.startsWith('/app/orders') || path.startsWith('/app/menu')
    || path.startsWith('/app/outlets') || path.startsWith('/app/kitchen')) return 'restaurant-bar'
  if (path.startsWith('/app/housekeeping') || path.startsWith('/app/laundry')
    || path.startsWith('/app/fun-games')) return 'guest-services'
  if (path.startsWith('/app/messages') || path.startsWith('/app/statuses')) return 'communication'
  return 'front-desk'
}

const showNotifSound = ref(false)
// Staff profile dropdown (top-right initials circle). It closes on route
// change so navigating out of the panel never strands it open.
const profileOpen = ref(false)
function syncActiveDepartment() {
  if (!route.path.startsWith('/app')) return
  if (isManagement.value) {
    activeDepartment.value = inferDepartment(route.path)
    return
  }
  if (activeDepartment.value) return
  const current = visibleModules.value.find((item) => {
    if (item.to && route.path === item.to) return true
    const kids = item.children || []
    return kids.some((c) => c.to === route.path || (c.children || []).some((g) => g.to === route.path))
  })
  activeDepartment.value = current?.key || ''
}

/** Opens every sub accordion under a main accordion. */
function subAccordionKeys(mainKey, childKeys = []) {
  return childKeys.map((key) => subAccordionKey(mainKey, key))
}

function allSubAccordionKeys(item) {
  return (item?.children || [])
    .filter((child) => child.children?.length)
    .map((child) => subAccordionKey(item.key, child.key))
}

/** Opens the main and sub accordion that contain the given route. */
function openDrawerAccordionForPath(path) {
  for (const item of visibleModules.value) {
    if (!item.children) continue
    for (const child of item.children) {
      if (child.children) {
        for (const gchild of child.children) {
          if (gchild.to && (path === gchild.to || path.startsWith(gchild.to))) {
            openAcc.value = item.key
            openSubAccs.value = new Set([subAccordionKey(item.key, child.key)])
            return
          }
        }
      } else if (child.to && (path === child.to || path.startsWith(child.to))) {
        openAcc.value = item.key
        openSubAccs.value = new Set()
        return
      }
    }
  }
}

function openMainAccordionForPath(path) {
  const candidates = isManagement.value ? drawerModules.value : visibleModules.value
  let fallback = null
  for (const item of candidates) {
    if (!item.children) continue
    if (!fallback) fallback = item
    const keys = allSubAccordionKeys(item)
    for (const child of item.children) {
      if (child.children) {
        for (const gchild of child.children) {
          if (gchild.to && (path === gchild.to || path.startsWith(gchild.to))) {
            openAcc.value = item.key
            openSubAccs.value = new Set(keys)
            return
          }
        }
      } else if (child.to && (path === child.to || path.startsWith(child.to))) {
        openAcc.value = item.key
        openSubAccs.value = new Set(keys)
        return
      }
    }
  }
  openAcc.value = fallback?.key || ''
  openSubAccs.value = new Set(fallback ? allSubAccordionKeys(fallback) : [])
}
// Return cue for the Back Office browser: its editors are separate routes, so
// after clicking Open there was no obvious way back. The chip shows once the
// user leaves the Back Office and clears when they reach it again.
const backToBackOffice = ref(false)
watch(
  () => route.path,
  (to, from) => {
    if (to === '/app/back-office') backToBackOffice.value = false
    else if (from === '/app/back-office') backToBackOffice.value = true
  },
)
const notifSettingsStore = useNotificationSettingsStore()
notifSettingsStore.load()

// True while the routed page is swapping in/out (the out-in fade briefly
// empties #main-content). Public pages show a skeleton shimmer during that
// gap so the storefront never looks blank mid-navigation.
const routeResolving = ref(false)
let routeResolveTimer = null
let offAfterEach = null

onBeforeRouteUpdate(() => {
  routeResolving.value = true
})
onBeforeRouteLeave(() => {
  routeResolving.value = true
})

/** Open/close the notification dropdown, refreshing counts and the list. */
function toggleNotifDropdown() {
  showNotifDropdown.value = !showNotifDropdown.value
  if (showNotifDropdown.value) {
    showNotifSound.value = false
    notifStore.fetchCounts()
    notifStore.fetchAlerts()
    notifStore.fetchNotifications({ per_page: 20 })
  }
}
const searchQuery = ref(Array.isArray(route.query.search) ? route.query.search[0] : (route.query.search || ''))
// Drawer accordions are exclusive: opening a main group smoothly closes the
// others, and only one sub accordion stays open inside the open group (an
// empty string means the level is fully closed). Sub keys use the
// "mainKey::subKey" composite form.
const openAcc = ref('')
const openSubAccs = ref(new Set())

// Mode detection: whether the header renders the hotel app (/app) or the
// public directory, and which root the logo should link to.
const isAppMode = computed(() => route.path.startsWith('/app'))

// Outlet selection, shared with the POS so one pick covers the whole panel.
// Reception is excluded by the review, and the picker stays hidden until there
// is a genuine choice to make.
const {
  outlets,
  selectedOutlet,
  selectedStore,
  storeOutlets,
  mainStore,
  loadOutlets: loadOutletList,
  selectOutlet,
  selectStore,
  roleCanSelectOutlet,
  roleNeedsOutletGate,
} = useOutletContext()

const showOutletPicker = computed(() => {
  if (!isAppMode.value || !authStore.isAuthenticated) return false
  const role = authStore.user?.user_role
  if (!roleCanSelectOutlet(role)) return false
  if (['hotel_admin', 'manager', 'accountant', 'owner'].includes(role)) return outlets.value.length > 1
  return roleOutlets.value.length > 1
})
const showStorePicker = computed(
  () => showOutletPicker.value
    && ['hotel_admin', 'manager', 'accountant', 'owner'].includes(authStore.user?.user_role)
    && storeOutlets.value.length > 0
    && String(selectedOutlet.value?.type || '').toLowerCase() !== 'store',
)

// The post-login outlet gate. A single outlet is selected automatically by the
// shared context; multiple outlets are grouped by type before the exact one is
// confirmed.
const outletGateOpen = ref(false)
const gateStep = ref('type')
const gateType = ref('')
const gateMode = ref('')
const pendingDepartment = ref(null)
const newStoreName = ref('')
const gateError = ref('')
const gateBusy = ref(false)

const OUTLET_TYPE_META = {
  bar: { icon: 'fas fa-martini-glass-citrus', labelKey: 'outlets.typeBar' },
  restaurant: { icon: 'fas fa-utensils', labelKey: 'outlets.typeRestaurant' },
  laundry: { icon: 'fas fa-shirt', labelKey: 'outlets.typeLaundry' },
  swimming: { icon: 'fas fa-person-swimming', labelKey: 'outlets.typeSwimming' },
  spa: { icon: 'fas fa-spa', labelKey: 'outlets.typeSpa' },
  kitchen: { icon: 'fas fa-kitchen-set', labelKey: 'outlets.typeKitchen' },
  store: { icon: 'fas fa-warehouse', labelKey: 'outlets.typeStore' },
  other: { icon: 'fas fa-store', labelKey: 'outlets.typeOther' },
}

function outletTypeMeta(type) {
  return OUTLET_TYPE_META[String(type || 'other').toLowerCase()] || OUTLET_TYPE_META.other
}

function allowedOutletTypesForRole(role) {
  const map = {
    kitchen: ['kitchen'],
    waiter: ['restaurant', 'bar'],
    bartender: ['bar', 'restaurant'],
    cashier: ['restaurant', 'bar'],
    housekeeping: ['housekeeping', 'laundry', 'spa', 'swimming'],
    procurement_officer: ['store'],
    store_manager: ['store'],
  }
  return map[role] || null
}

const roleOutlets = computed(() => {
  const allowed = allowedOutletTypesForRole(authStore.user?.user_role)
  const list = outlets.value || []
  if (!allowed) return list
  return list.filter((o) => allowed.includes(String(o.type || '').toLowerCase()))
})

const outletTypeGroups = computed(() => {
  const groups = new Map()
  for (const outlet of roleOutlets.value) {
    const type = String(outlet.type || 'other').toLowerCase()
    if (!groups.has(type)) groups.set(type, [])
    groups.get(type).push(outlet)
  }
  return [...groups.entries()]
    .map(([type, list]) => ({
      type,
      outlets: list,
      icon: outletTypeMeta(type).icon,
      label: t(outletTypeMeta(type).labelKey),
    }))
    .sort((a, b) => a.label.localeCompare(b.label))
})

const gateOutlets = computed(() => {
  if (gateMode.value === 'restaurant-bar') {
    const types = ['bar', 'restaurant']
    return roleOutlets.value.filter((outlet) => types.includes(String(outlet.type || '').toLowerCase()))
  }
  return outletTypeGroups.value.find((group) => group.type === gateType.value)?.outlets || []
})
const gateStoreList = computed(
  () => storeOutlets.value.filter((store) => store.outlet_id !== selectedStore.value?.outlet_id),
)
function isMainStore(store) {
  return !!store?.outlet_id && store.outlet_id === mainStore.value?.outlet_id
}
const gateTypeIcon = computed(() => outletTypeMeta(gateType.value).icon)
const gateTitle = computed(() => {
  if (gateMode.value === 'restaurant-bar') return t('outlet.gateChooseRestaurantBar')
  if (gateMode.value === 'inventory-procurement') return t('outlet.gateChooseStore')
  return gateStep.value === 'create'
    ? t('outlet.gateCreateStore')
    : gateStep.value === 'store'
      ? t('outlet.gateChooseStore')
      : gateStep.value === 'point'
        ? t('outlet.gateChoosePoint', { type: outletTypeMeta(gateType.value).label || '' })
        : t('outlet.gateChooseType')
})
const gateTitleIcon = computed(() => {
  if (gateMode.value === 'restaurant-bar') return 'fas fa-utensils'
  if (gateMode.value === 'inventory-procurement') return 'fas fa-warehouse'
  if (gateStep.value === 'create') return 'fas fa-plus'
  if (gateStep.value === 'store') return 'fas fa-warehouse'
  if (gateStep.value === 'point') return gateTypeIcon.value
  return 'fas fa-store'
})

/** True when a selling outlet must be paired with a warehouse/store. */
function needsStoreStep(outlet) {
  return String(outlet?.type || '').toLowerCase() !== 'store' && storeOutlets.value.length > 0
}

function outletModalEnabled() {
  return authStore.user?.tenant?.pos_login_outlet_modal_enabled !== false
}

function sellingPointModalEnabled() {
  return authStore.user?.tenant?.pos_login_selling_point_modal_enabled === true
}

/** Opens the picker when the role may choose and there is a real choice. */
async function openOutletGateIfNeeded() {
  gateMode.value = ''
  pendingDepartment.value = null
  await loadOutletList({ autoSelectSingle: true })
  if (!authStore.isAuthenticated || !roleNeedsOutletGate(authStore.user?.user_role)) {
    outletGateOpen.value = false
    return
  }
  const allowed = roleOutlets.value
  const currentAllowed = selectedOutlet.value && allowed.some((o) => o.outlet_id === selectedOutlet.value.outlet_id)
  if (!outletModalEnabled()) {
    if (currentAllowed) {
      chooseOutlet(selectedOutlet.value)
    } else if (allowed.length) {
      chooseOutlet(allowed[0])
    }
    if (gateStep.value === 'store') outletGateOpen.value = true
    return
  }
  if (currentAllowed && (!needsStoreStep(selectedOutlet.value) || selectedStore.value)) {
    outletGateOpen.value = false
    return
  }
  if (allowed.length === 1) {
    chooseOutlet(allowed[0])
    if (gateStep.value !== 'store') outletGateOpen.value = false
    return
  }
  if (!allowed.length) {
    outletGateOpen.value = false
    return
  }
  gateStep.value = 'type'
  gateType.value = ''
  gateError.value = ''
  outletGateOpen.value = true
}

function chooseType(group) {
  gateType.value = group.type
  if (!sellingPointModalEnabled()) {
    const first = group?.outlets?.[0]
    if (first) {
      chooseOutlet(first)
      return
    }
  }
  gateStep.value = 'point'
}

function goBackToTypes() {
  gateStep.value = 'type'
  gateType.value = ''
  gateError.value = ''
}

function goBackFromGate() {
  gateError.value = ''
  if (gateMode.value) {
    cancelDepartmentGate()
    return
  }
  if (gateStep.value === 'store') {
    gateStep.value = gateType.value ? 'point' : 'type'
    return
  }
  goBackToTypes()
}

async function openDepartmentOutletGate(department) {
  await loadOutletList({ autoSelectSingle: true })
  pendingDepartment.value = department
  gateMode.value = department.key
  gateStep.value = department.key === 'restaurant-bar' ? 'point' : 'store'
  gateType.value = ''
  gateError.value = ''
  outletGateOpen.value = true
}

function cancelDepartmentGate() {
  gateMode.value = ''
  pendingDepartment.value = null
  gateStep.value = 'type'
  gateType.value = ''
  gateError.value = ''
  outletGateOpen.value = false
  drawerMode.value = 'departments'
  sideOpen.value = true
}

function completeDepartmentGate() {
  const department = pendingDepartment.value
  gateMode.value = ''
  pendingDepartment.value = null
  gateStep.value = 'type'
  gateType.value = ''
  gateError.value = ''
  outletGateOpen.value = false
  if (department) applyManagementDepartment(department)
}

function rememberOutlet(outlet) {
  if (!outlet?.outlet_id) return
  const exists = outlets.value.some((row) => row.outlet_id === outlet.outlet_id)
  const next = exists
    ? outlets.value.map((row) => (row.outlet_id === outlet.outlet_id ? { ...row, ...outlet } : row))
    : [...outlets.value, outlet]
  outlets.value = next.sort((a, b) => a.name.localeCompare(b.name))
}

/** Confirms the outlet, then asks which store supplies its stock. */
function chooseOutlet(outlet) {
  selectOutlet(outlet)
  if (gateMode.value === 'restaurant-bar') {
    completeDepartmentGate()
    return
  }
  if (needsStoreStep(outlet)) {
    if (!sellingPointModalEnabled()) {
      const fallbackStore = selectedStore.value || mainStore.value || storeOutlets.value[0] || null
      if (fallbackStore) {
        selectStore(fallbackStore)
        outletGateOpen.value = false
        return
      }
    }
    gateStep.value = 'store'
    return
  }
  outletGateOpen.value = false
}

/** Confirms the warehouse/store whose shelf the panel should use. */
function chooseStore(store) {
  selectStore(store)
  if (gateMode.value === 'inventory-procurement') {
    completeDepartmentGate()
    return
  }
  outletGateOpen.value = false
}

function startCreateStore() {
  gateError.value = ''
  newStoreName.value = ''
  gateStep.value = 'create'
}

/** Creates another store and switches straight into it. */
async function createStore() {
  const name = newStoreName.value.trim()
  if (!name) return
  gateBusy.value = true
  gateError.value = ''
  try {
    const { data } = await outletApi.storeStore({ name })
    rememberOutlet(data.outlet)
    selectOutlet(data.outlet)
    outletGateOpen.value = false
    newStoreName.value = ''
  } catch (error) {
    gateError.value = error.response?.data?.message || t('outlet.gateCreateFailed')
  } finally {
    gateBusy.value = false
  }
}

/** Activates the chosen outlet for the rest of the session. */
function onOutletChange(outletId) {
  const outlet = outlets.value.find((o) => o.outlet_id === outletId) || null
  selectOutlet(outlet)
  gateMode.value = ''
  pendingDepartment.value = null
  gateStep.value = 'type'
  gateType.value = ''
  gateError.value = ''
  outletGateOpen.value = false
}

/** Switches the warehouse/store without changing the operating outlet. */
function onStoreChange(storeId) {
  selectStore(storeOutlets.value.find((s) => s.outlet_id === storeId) || null)
}
const isDirectory = computed(() => route.name === 'public-home')

const homeLink = computed(() => (isAppMode.value ? '/app' : '/'))

// Branding kept only for the owner preview banner.
const hotelNameForBanner = computed(() =>
  isOwnerViewing.value
    ? viewingHotelName.value
    : (authStore.user?.tenant?.hotel_name || 'MRK Hotels'),
)

// Per-hotel public contact details: the top bar and footer show the currently
// viewed hotel's stored phone/email/location when browsing its public pages,
// falling back to the platform's own details elsewhere.
const currentHotel = ref(null)
const contactLoading = ref(false)

/**
 * The tenant id of the hotel currently being browsed on the public pages,
 * or null when there is no single-hotel context (directory, auth screens...).
 */
const hotelContextId = computed(() => {
  if (route.name === 'public-hotel') return route.params.id
  if (route.name === 'public-booking') return route.query.hotel_id
  return null
})

const contactPhone = computed(() => currentHotel.value?.phone || '+255 700 000 000')
const contactEmail = computed(() => currentHotel.value?.email || 'bookings@mrkhotels.com')
const contactLocation = computed(() => {
  if (currentHotel.value) {
    const parts = [currentHotel.value.address, currentHotel.value.city, currentHotel.value.country].filter(Boolean)
    return parts.length ? parts.join(', ') : t('topBar.location')
  }
  return t('topBar.location')
})

watch(hotelContextId, async (id) => {
  currentHotel.value = null
  if (!id) return
  contactLoading.value = true
  try {
    const res = await publicApi.hotelShow(id)
    currentHotel.value = res.data.hotel
  } catch {
    currentHotel.value = null
  } finally {
    contactLoading.value = false
  }
}, { immediate: true })

// Owner hotel-switching: an owner browsing one of their hotels, read-only.
const viewingHotelName = computed(() => ownerHotelName() || '—')
const isOwnerViewing = computed(
  () => authStore.user?.user_role === 'owner' && isAppMode.value && !!ownerHotelId(),
)

/**
 * Ends the owner hotel-switching preview and returns to the owner panel.
 */
function exitOwnerView() {
  clearOwnerHotel()
  router.push('/owner')
}

/** Route that the dashboard link points to, based on the user's role. */
const dashboardRoute = computed(() => (authStore.isSuperadmin ? '/superadmin' : '/app'))

/** True when the signed-in staff member is the front-desk receptionist. */
const isReceptionist = computed(() => authStore.user?.user_role === 'receptionist')

/** True when the signed-in staff member is on the housekeeping team. */
const isHousekeeping = computed(() => authStore.user?.user_role === 'housekeeping')

/** True when the signed-in staff member is on the kitchen team. */
const isKitchen = computed(() => authStore.user?.user_role === 'kitchen')

/** True when the signed-in staff member is a waiter (order taker). */
const isWaiter = computed(() => authStore.user?.user_role === 'waiter')

/** True when the signed-in staff member is on the management panel (manager,
 * hotel admin or accountant), whose drawer follows the client's panel menu
 * design document. */
const isManagement = computed(() =>
  ['hotel_admin', 'manager', 'accountant'].includes(authStore.user?.user_role)
)
const canCreateStore = computed(() => ['store_manager', 'procurement_officer'].includes(authStore.user?.user_role))

/** Builds a collapsible accordion group for the staff drawer. */
function accordionGroup(key, icon, labelKey, children) {
  return { key, icon, labelKey, label: t(labelKey), to: undefined, children }
}

/** Navigation modules the current user is allowed to see, with localised labels. */
const visibleModules = computed(() => {
  const allowed = MODULES.filter((item) => authStore.canAccess(item)).map((item) => ({
    ...item,
    label: t(item.labelKey),
  }))

  // Expand the flat "night audit" module into an accordion group holding the
  // three night-audit actions a receptionist runs: End of Day Audit, Night
  // Audit Log, and Insert Transaction.
  const expand = (item) => {
    if (item.key === 'night-audit') {
      return {
        ...item,
        to: undefined,
        children: [
          { to: '/app/night-audit', label: t('nightAudit.run'), icon: 'fas fa-play' },
          { to: '/app/night-audit/logs', label: t('nightAudit.log'), icon: 'fas fa-clock-rotate-left' },
          { to: '/app/night-audit/transactions', label: t('nightAudit.insert'), icon: 'fas fa-circle-plus' },
        ],
      }
    }
    // Expand the flat "distribution" module into an accordion holding the
    // Auto Stopsell drawer action and the Channel Logs page.
    if (item.key === 'distribution') {
      return {
        ...item,
        to: undefined,
        children: [
          { action: 'stop-sell', label: t('distribution.autoStopsell'), icon: 'fas fa-hand' },
          { to: '/app/distribution/channel-logs', label: t('distribution.channelLogs'), icon: 'fas fa-list-ul' },
        ],
      }
    }
    return item
  }

  const items = allowed.map(expand)
  const byKey = Object.fromEntries(items.map((i) => [i.key, i]))

  // The receptionist panel is deliberately ordered and grouped per the panel
  // review: Rooms, Reservations, Rates, Distribution, Guests, Payments
  // (dropdown), Night Audit, Communication, Administration. Restaurant & Bar
  // (take-order/orders) is not shown to the front desk.
  if (isReceptionist.value) {
    const pick = (keys) => keys.map((k) => byKey[k]).filter(Boolean)
    const child = (item, label) => item && { to: item.to, label, icon: item.icon }
    const out = []

    // Dashboard: the front-desk home board (arrivals, departures, occupancy),
    // so the receptionist has a one-click way back to their landing page from
    // any screen. `exact` keeps it lit only on /app itself rather than on every
    // /app/* page. My Profile stays in the top-right account circle.
    if (byKey.dashboard) out.push({ ...byKey.dashboard, exact: true })

    if (byKey.rooms) out.push(byKey.rooms)

    // Reservations: manual booking, channel bookings and public booking requests.
    if (byKey.reservations) {
      out.push(
        accordionGroup('reception-reservations', 'fas fa-calendar-check', 'nav.reservations', [
          { to: byKey.reservations.to, label: t('receptionMenu.manualBooking'), icon: 'fas fa-hotel' },
          { to: '/app/distribution/channel-logs', label: t('receptionMenu.channelBookings'), icon: 'fas fa-share-nodes' },
          child(byKey['booking-requisitions'], t('receptionMenu.bookingRequests')),
        ].filter(Boolean)),
      )
    }

    // Rates: registering rooms and their nightly prices (room directory page).
    out.push({ key: 'rates', to: '/app/rooms', icon: 'fas fa-tags', label: t('receptionMenu.rates') })

    if (byKey.distribution) out.push(byKey.distribution)
    if (byKey.guests) out.push(byKey.guests)

    // Payments dropdown: billing, cash register, business sources, company
    // database and exchange rates.
    out.push(
      accordionGroup('reception-payments', 'fas fa-money-bill-wave', 'nav.payments', [
        { to: '/app/payments/cashiering', label: t('receptionMenu.cashieringCenter'), icon: 'fas fa-credit-card' },
        { to: '/app/payments/cash-drawer', label: t('receptionMenu.cashDrawer'), icon: 'fas fa-cash-register' },
        { to: '/app/payments/business-source', label: t('receptionMenu.businessSource'), icon: 'fas fa-diagram-project' },
        { to: '/app/payments/company-data', label: t('receptionMenu.companyData'), icon: 'fas fa-building' },
        { to: '/app/payments/exchange-rate', label: t('receptionMenu.exchangeRate'), icon: 'fas fa-right-left' },
      ]),
    )

    if (byKey['night-audit']) out.push(byKey['night-audit'])

    // Requisitions: store requisitions inbox (per the panel review, the
    // receptionist panel carries its own Requisitions entry).
    if (byKey['requisitions']) out.push(byKey['requisitions'])

    // Communication: messaging and staff statuses.
    const comm = pick(['messages', 'statuses'])
    if (comm.length) out.push(accordionGroup('reception-comms', 'fas fa-comments', 'accordion.communication', comm))

    // Administration: reports, activity log and override approvals.
    const admin = pick(['reports', 'activity-log-report', 'overrides'])
    if (admin.length) out.push(accordionGroup('reception-admin', 'fas fa-user-tie', 'accordion.administration', admin))

    return out
  }

  // The housekeeping team works from a short, order-consistent panel,
  // per the panel review: Dashboard, Housekeeping, Laundry, Issue Reports,
  // then Communication. My Profile, Fun Games and the Restaurant & Bar
  // groups stay off the housekeeping drawer.
  if (isHousekeeping.value) {
    const pick = (keys) => keys.map((k) => byKey[k]).filter(Boolean)
    const out = []

    if (byKey.dashboard) out.push(byKey.dashboard)
    if (byKey.housekeeping) out.push(byKey.housekeeping)
    if (byKey.laundry) out.push(byKey.laundry)
    if (byKey['issue-reports']) out.push(byKey['issue-reports'])

    const comm = pick(['messages', 'statuses'])
    if (comm.length) out.push(accordionGroup('housekeeping-comms', 'fas fa-comments', 'accordion.communication', comm))

    return out
  }

  // The kitchen team works from a short panel per the panel review: Kitchen
  // Board, Requisitions, then Communication. The Restaurant & Bar group
  // (take-order/orders/menu) stays off the kitchen drawer.
  if (isKitchen.value) {
    const pick = (keys) => keys.map((k) => byKey[k]).filter(Boolean)
    const out = []

    if (byKey['kitchen-board']) out.push(byKey['kitchen-board'])

    const requisitions = pick(['requisitions'])
    if (requisitions.length) out.push(accordionGroup('kitchen-requisitions', 'fas fa-file-signature', 'nav.requisitions', requisitions))

    const comm = pick(['messages', 'statuses'])
    if (comm.length) out.push(accordionGroup('kitchen-comms', 'fas fa-comments', 'accordion.communication', comm))

    return out
  }

  // The waiter panel follows the panel menu design: Dashboard, Restaurant &
  // Bar (Take Order and Issue Reports), then Communication — no Reports
  // accordion.
  if (isWaiter.value) {
    const pick = (keys) => keys.map((k) => byKey[k]).filter(Boolean)
    const out = []

    if (byKey.dashboard) out.push(byKey.dashboard)

    const restaurantBar = pick(['take-order', 'issue-reports'])
    if (restaurantBar.length) out.push(accordionGroup('waiter-restaurant-bar', 'fas fa-utensils', 'accordion.foodBeverage', restaurantBar))

    const comm = pick(['messages', 'statuses'])
    if (comm.length) out.push(accordionGroup('waiter-comms', 'fas fa-comments', 'accordion.communication', comm))

    return out
  }

  // The management panel (hotel_admin / manager / accountant) follows the
  // client's "Panel Menu Design" drawing: DASHBOARD sits alone at the top as
  // a single menu item (not an accordion), then the Front Desk, Restaurant &
  // Bar, Housekeeping & Services, Inventory & Procurement and Communication
  // accordions. Restaurant & Bar nests the Ordering, Manager and Inventory
  // sub accordions plus the Printer link, and deliberately carries no
  // Communication sub — communication is its own top-level accordion. The
  // Ordering/Manager subs mirror the cashier panel, so management can do
  // everything the cashier does.
  if (isManagement.value) {
    const pick = (keys) => keys.map((k) => byKey[k]).filter(Boolean)
    const link = (k, label) => {
      const m = byKey[k]
      return m && { key: k, to: m.to, icon: m.icon, label }
    }
    const subGroup = (key, icon, label, children) => ({ key, icon, label, to: undefined, children })
    const out = []

    // 1. DASHBOARD — a single menu item, not an accordion.
    if (byKey.overview) out.push({ ...byKey.overview, label: t('nav.dashboard') })

    // 2. FRONT DESK.
    const frontDesk = []
    // The front-desk stay board itself, first in its own dropdown. Management
    // land on the overview, so without this there was no sidebar route at all
    // into /app for a manager — the module was open to the role but never
    // emitted here. Labelled "Dashboard" because that is what the board is
    // called for the staff who work it; nesting it under FRONT DESK is what
    // keeps it distinct from the overview DASHBOARD entry above.
    if (byKey.dashboard) {
      frontDesk.push({ key: 'front-desk-dashboard', to: byKey.dashboard.to, icon: byKey.dashboard.icon, label: t('nav.dashboard') })
    }
    if (byKey.reservations) {
      frontDesk.push(subGroup('front-reservations', 'fas fa-calendar-check', t('nav.reservations'), [
        { to: byKey.reservations.to, label: t('receptionMenu.manualBooking'), icon: 'fas fa-hotel' },
        { to: '/app/distribution/channel-logs', label: t('receptionMenu.channelBookings'), icon: 'fas fa-share-nodes' },
      ]))
    }
    if (byKey.rooms) frontDesk.push(link('rooms', t('nav.rooms')))
    if (byKey.rooms) frontDesk.push({ key: 'rates', to: '/app/rooms', icon: 'fas fa-tags', label: t('nav.rates') })
    if (byKey.distribution) frontDesk.push(byKey.distribution)
    if (byKey.guests) frontDesk.push(link('guests', t('nav.guests')))
    if (byKey.payments) {
      frontDesk.push(subGroup('front-payments', 'fas fa-money-bill-wave', t('nav.payments'), [
        { to: '/app/payments', label: t('nav.payments'), icon: 'fas fa-list' },
        { to: '/app/payments/cashiering', label: t('receptionMenu.cashieringCenter'), icon: 'fas fa-credit-card' },
        { to: '/app/payments/cash-drawer', label: t('receptionMenu.cashDrawer'), icon: 'fas fa-cash-register' },
        { to: '/app/payments/business-source', label: t('receptionMenu.businessSource'), icon: 'fas fa-diagram-project' },
        { to: '/app/payments/company-data', label: t('receptionMenu.companyData'), icon: 'fas fa-building' },
        { to: '/app/payments/exchange-rate', label: t('receptionMenu.exchangeRate'), icon: 'fas fa-right-left' },
      ]))
    }
    // Management panel review: "just keep one communication tab & requisitions
    // tab ... and remove the rest from the management panel." Both now live in
    // the single COMMUNICATION accordion below, so they are not repeated here.
    if (frontDesk.length) out.push(accordionGroup('front-desk', 'fas fa-bed', 'accordion.frontDesk', frontDesk))

    // 3. RESTAURANT & BAR — Ordering / Manager / Inventory / Printer sub
    // accordions, no Communication sub. ORDERING now mirrors the cashier
    // panel page-for-page: the old F&B Orders queue (/app/orders) is removed
    // — Order Summary is its replacement — and admin / manager / accountant
    // work the same Dine In, Take Away, Room Service, Delivery and No Charge
    // pages the cashier does (the /cashier routes admit all three roles).
    // Housekeeping, laundry and fun-games moved out into their own
    // HOUSEKEEPING & SERVICES accordion below.
    const restaurantBar = []
    if (byKey.orders || byKey['take-order']) {
      restaurantBar.push(subGroup('fnb-ordering', 'fas fa-cash-register', t('accordion.ordering'), [
        { key: 'dine-in', to: { name: 'app-pos-dine-in' }, icon: 'fas fa-chair', label: t('cashier.nav.dineIn') },
        { key: 'take-away', to: { name: 'app-pos-take-away' }, icon: 'fas fa-bag-shopping', label: t('cashier.nav.takeAway') },
        { key: 'room-service', to: { name: 'app-pos-room-service' }, icon: 'fas fa-bed', label: t('cashier.nav.roomService') },
        { key: 'delivery', to: { name: 'app-pos-delivery' }, icon: 'fas fa-motorcycle', label: t('cashier.nav.delivery') },
        { key: 'no-charge', to: { name: 'app-pos-no-charge' }, icon: 'fas fa-gift', label: t('cashier.nav.noCharge') },
        { key: 'order-summary', to: { name: 'app-pos-order-summary' }, icon: 'fas fa-receipt', label: t('cashier.nav.orderSummary') },
      ]))
    }
    // `reports` (the Report Browser) is deliberately absent: it belongs to the
    // BACK OFFICE browser now, per the manager review. POS Reports stays here
    // as the department-scoped F&B browser.
    const manager = pick(['staff-reports', 'pos-reports', 'item-lookup', 'shift'])
    // Day Close is the cashier panel's F&B business-day close (it used to
    // point at the accounting report); Expense / Income Voucher stay the
    // store expense ledger and the accounting workbench.
    manager.push({ key: 'day-close', to: { name: 'app-pos-day-close' }, icon: 'fas fa-calendar-check', label: t('nav.dayClose') })
    if (byKey['store-expenses']) manager.push({ key: 'expense-voucher', to: byKey['store-expenses'].to, icon: 'fas fa-file-invoice-dollar', label: t('nav.expenseVoucher') })
    if (byKey.accounting) manager.push({ key: 'income-voucher', to: byKey.accounting.to, icon: 'fas fa-sack-dollar', label: t('nav.incomeVoucher') })
    // The rest of the cashier panel's Manager group, offered to every
    // management role — the accountant included, since management does
    // everything the cashier does. Review item 7: an account has to be
    // registered before it can be picked on a no-charge order, so the
    // creditors registry stays reachable from here.
    manager.push(
      { key: 'ingredients', to: { name: 'app-pos-ingredients' }, icon: 'fas fa-flask', label: t('cashier.nav.ingredients') },
      { key: 'transaction-lock', to: { name: 'app-pos-transaction-lock' }, icon: 'fas fa-lock', label: t('cashier.nav.transactionLock') },
      { key: 'credit-accounts', to: { name: 'app-pos-account-lookup' }, icon: 'fas fa-users', label: t('cashier.nav.accountLookup') },
    )
    if (manager.length) restaurantBar.push(subGroup('fnb-manager', 'fas fa-user-gear', t('accordion.manager'), manager))
    const rbInventory = pick(['requisitions', 'stock-counts', 'stock-adjust'])
    if (rbInventory.length) restaurantBar.push(subGroup('fnb-inventory', 'fas fa-boxes-stacked', t('accordion.inventory'), rbInventory))
    if (byKey['issue-reports']) restaurantBar.push(byKey['issue-reports'])
    if (restaurantBar.length) out.push(accordionGroup('restaurant-bar', 'fas fa-utensils', 'accordion.foodBeverage', restaurantBar))

    // 3b. HOUSEKEEPING & SERVICES — housekeeping, laundry and fun & games get
    // their own accordion on the management panels instead of hiding at the
    // bottom of Restaurant & Bar.
    const guestServices = pick(['housekeeping', 'laundry', 'fun-games'])
    if (guestServices.length) out.push(accordionGroup('guest-services', 'fas fa-broom', 'accordion.guestServices', guestServices))

    // 4. INVENTORY & PROCUREMENT — the store/procurement workbench. Per the
    // management panel review, DEPARTMENTS & CATEGORIES move to BACK OFFICE and
    // the old "Back Office" (store settings) page is removed from this group;
    // SUPPLIER stays. ACCOUNTING is accountant-only.
    const inventoryProcurement = [
      ...pick(['store-dashboard', 'purchase-orders', 'goods-received', 'store-expenses', 'store-cash-register', 'store-reports', 'requisitions', 'inventory', 'store-low-stock', 'stock-counts', 'stock-adjust', 'suppliers']),
    ]
    if (authStore.user?.user_role === 'accountant') {
      inventoryProcurement.push(...pick(['accounting']))
    }
    if (inventoryProcurement.length) out.push(accordionGroup('inventory-procurement', 'fas fa-boxes-stacked', 'accordion.inventoryProcurement', inventoryProcurement))

    // 5. COMMUNICATION — one communication tab plus the requisitions tab, which
    // is the management inbox summarising requisitions from every department.
    const communication = pick(['messages', 'statuses'])
    if (byKey['requisitions']) communication.push(byKey['requisitions'])
    if (communication.length) out.push(accordionGroup('communication', 'fas fa-comments', 'accordion.communication', communication))

    // 6. BACK OFFICE — the management engine (EZEE "Switch to Back"): hotel
    // info, rates/prices, time zone, printer config, payment settings, LIPA and
    // bank accounts, departments and categories. It used to be a dropdown whose
    // entries each redirected to one editor; per the panel review it now opens
    // the Back Office browser, which files every editor under an accordion on
    // its own page — the same pattern as the POS Reports browser.
    if (byKey['back-office']) out.push({ ...byKey['back-office'], exact: true })

    return out
  }

  const GROUPING = [
    {
      key: 'group-front-desk', icon: 'fas fa-bed', labelKey: 'accordion.frontDesk',
      keys: ['reservations', 'rooms', 'guests', 'payments', 'booking-requisitions', 'activity-log-report', 'overrides'],
    },
    {
      key: 'group-fnb', icon: 'fas fa-utensils', labelKey: 'accordion.foodBeverage',
      keys: ['take-order', 'orders', 'menu', 'outlets', 'issue-reports', 'housekeeping', 'laundry', 'fun-games'],
    },
    {
      key: 'group-stock', icon: 'fas fa-boxes-stacked', labelKey: 'accordion.inventoryProcurement',
      keys: ['inventory', 'departments', 'categories', 'suppliers', 'requisitions', 'purchase-requisitions', 'purchase-orders', 'goods-received'],
    },
    {
      key: 'group-admin', icon: 'fas fa-user-tie', labelKey: 'accordion.administration',
      keys: ['staff', 'hotel-settings', 'hotel-marketing', 'trusted-devices', 'accounting', 'printer', 'imports', 'integrations/booking-com', 'integrations/quickbooks', 'integrations/xero'],
    },
    {
      key: 'group-reports', icon: 'fas fa-chart-line', labelKey: 'accordion.reports',
      keys: ['reports', 'staff-reports', 'pos-reports'],
    },
    {
      key: 'group-comms', icon: 'fas fa-comments', labelKey: 'accordion.communication',
      keys: ['messages', 'statuses'],
    },
  ]

  const standalone = []
  const grouped = []
  for (const group of GROUPING) {
    const children = group.keys.map((k) => byKey[k]).filter(Boolean)
    if (!children.length) continue
    // Preserve the first child's icon/label for the group header.
    grouped.push({
      key: group.key,
      icon: group.icon,
      labelKey: group.labelKey,
      label: t(group.labelKey),
      to: undefined,
      children,
    })
  }

  for (const item of items) {
    const inGroup = GROUPING.some((g) => g.keys.includes(item.key))
    if (!inGroup) standalone.push(item)
  }

  return [...standalone, ...grouped]
})

/** Pages shown by the hamburger, scoped to the selected home section. */
const drawerModules = computed(() => {
  if (drawerMode.value !== 'pages') return visibleModules.value
  if (!activeDepartment.value) return visibleModules.value

  if (!isManagement.value) {
    return visibleModules.value
  }

  const keys = departmentModuleKeys[activeDepartment.value] || []
  const filtered = visibleModules.value.filter((item) => keys.includes(item.key) || keys.includes(item.labelKey))
  return filtered.length ? filtered : visibleModules.value
})

/** Flat list of every module (used by the mobile menu so nothing is hidden). */
const allModulesFlat = computed(() =>
  visibleModules.value.flatMap((item) => {
    if (!item.children) return [item]
    return item.children.flatMap((child) =>
      child.children ? child.children.filter((c) => c.to) : [child],
    )
  }),
)

/** Composite key for a sub accordion nested inside a main accordion. */
function subAccordionKey(mainKey, subKey) {
  return `${mainKey}::${subKey}`
}

/** Whether the main accordion group is the currently expanded one. */
function accOpen(key) {
  return openAcc.value === key
}

/** Whether the sub accordion nested under `mainKey` is the expanded one. */
function subAccOpen(mainKey, subKey) {
  return openSubAccs.value.has(subAccordionKey(mainKey, subKey))
}

/** Toggle a main accordion group; opening it closes every other group. */
function toggleAccordion(key) {
  const opening = openAcc.value !== key
  openAcc.value = opening ? key : ''
  openSubAccs.value = opening ? new Set(allSubAccordionKeys(drawerModules.value.find((item) => item.key === key))) : new Set()
}

/** Toggle a sub accordion. */
function toggleSubAccordion(mainKey, subKey) {
  const key = subAccordionKey(mainKey, subKey)
  const next = new Set(openSubAccs.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  openSubAccs.value = next
}

/** Runs a non-route accordion action (e.g. opening the Auto Stopsell drawer). */
function handleAccordionAction(moduleKey, action) {
  if (moduleKey === 'distribution' && action === 'stop-sell') {
    sideOpen.value = false
    openStopsell()
    if (route.path !== '/app/distribution/channel-logs') {
      router.push('/app/distribution/channel-logs')
    }
  }
}

const { openStopsell } = useDistribution()


watch(
  () => route.fullPath,
  () => {
    profileOpen.value = false
    syncActiveDepartment()
    if (keepDrawerOpen.value) {
      keepDrawerOpen.value = false
      return
    }
    sideOpen.value = false
  },
  { immediate: true },
)
// When the user lands on one of their pages, expand just the accordion chain
// that leads to it (main group + the sub accordion that holds it) and close
// everything else, so the active item stays visible yet the drawer never
// keeps several groups open at once.
watch(
  () => route.path,
  (path) => {
    if (!isAppMode.value) return
    if (isManagement.value) {
      if (keepDrawerAccordionOpen.value) {
        keepDrawerAccordionOpen.value = false
        return
      }
      openAcc.value = ''
      openSubAccs.value = new Set()
      return
    }
    openDrawerAccordionForPath(path)
  },
  { immediate: true },
)

/**
 * Sets the UI language explicitly and persists the choice in localStorage.
 * @param {'en'|'sw'} lang - The language to switch to.
 */
function setLocale(lang) {
  locale.value = lang
  localStorage.setItem('locale', lang)
}

/**
 * Toggles the UI language between English and Swahili and persists the
 * choice in localStorage.
 */
function toggleLocale() {
  locale.value = locale.value === 'sw' ? 'en' : 'sw'
  localStorage.setItem('locale', locale.value)
}

/**
 * Submits the directory search query as a URL parameter and navigates to the
 * home page, closing any open mobile menu. An empty query resets the directory
 * back to its default (unfiltered) state.
 */
function handleSearch() {
  clearTimeout(searchTimer)
  const query = searchQuery.value.trim()
  router.push({ path: '/', query: query ? { search: query } : {} })
  navOpen.value = false
}

/**
 * Clears the directory search input and restores the default full list.
 */
function clearSearch() {
  clearTimeout(searchTimer)
  searchQuery.value = ''
  router.push({ path: '/', query: {} })
  navOpen.value = false
}

// Live search: re-run the directory query as the user types (or deletes), so
// clearing the bar automatically restores the full list. The search field only
// exists on the directory page, so never hijack navigation from any other page
// (e.g. the hotel detail page) when the query is synced/cleared there — that
// used to bounce the user back to the unfiltered home page.
let searchTimer = null
watch(searchQuery, (q) => {
  clearTimeout(searchTimer)
  if (!isDirectory.value) return
  searchTimer = setTimeout(() => {
    const query = q.trim()
    router.push({ path: '/', query: query ? { search: query } : {} })
  }, 350)
})

// Keep the header input in sync when the directory is reset or deep-linked.
watch(
  () => route.query.search,
  (q) => {
    searchQuery.value = Array.isArray(q) ? q[0] : (q || '')
  }
)

/**
 * Logs the user out via the auth store and returns to the portal home page.
 *
 * @returns {Promise<void>}
 */
async function handleLogout() {
  navOpen.value = false
  outletGateOpen.value = false
  gateMode.value = ''
  pendingDepartment.value = null
  sideOpen.value = false
  homeOptionSelected.value = false
  activeDepartment.value = ''
  await authStore.logout()
  router.push('/login')
}

// Close the mobile menu when switching between the app and directory modes.
watch(isAppMode, () => {
  navOpen.value = false
  if (!isAppMode.value) {
    sideOpen.value = false
    homeOptionSelected.value = false
    activeDepartment.value = ''
  }
})

/**
 * Keeps the WebSocket + tenant presence channel in step with the session:
 * join once the user has a tenant, and tear both down on logout. This makes
 * the online-status dots accurate across the whole app, not just the chat.
 */
function syncPresence() {
  if (authStore.isAuthenticated && authStore.user?.tenant_id) {
    initEcho()
    joinPresence(authStore.user.tenant_id, authStore.user)
  } else if (!authStore.isAuthenticated) {
    leavePresence()
    destroyEcho()
  }
}

// A refresh restores the token instantly but loads /auth/me afterwards, so
// watch both the session flag and the tenant id (resolves once the profile
// arrives).
watch(() => authStore.isAuthenticated, syncPresence)
watch(() => authStore.user?.tenant_id, syncPresence)
// The profile can resolve after mount (token restored on a refresh), so once
// the role is known re-check whether the outlet gate should open.
watch(() => authStore.user?.user_role, (role) => {
  if (role && isAppMode.value) openOutletGateIfNeeded()
})

onMounted(() => {
  syncPresence()
  // Fetched once here so the header can decide whether to show the picker AND
  // so the post-login outlet gate can hold the panel until one is chosen; the
  // cashier layout reuses the same loaded list rather than requesting it again.
  if (isAppMode.value) openOutletGateIfNeeded()
  notifStore.init()
  workingDateStore.initDayCloseReminder()
  // Hide the transition skeleton once the newly resolved page has mounted and
  // finished its fade-in (leave 0.25s + enter 0.25s).
  offAfterEach = router.afterEach(() => {
    clearTimeout(routeResolveTimer)
    routeResolveTimer = setTimeout(() => {
      routeResolving.value = false
    }, 500)
  })
  // Show the TSCL services card on every fresh visit (page load / refresh).
  // The × only hides it while browsing — navigating between pages keeps it
  // away since the layout stays mounted.
  welcomeAdOpen.value = true
})

// Desktop tooltip dismissal — plain component state, so a page refresh
// brings it back automatically.
const poweredTipOpen = ref(true)

// Mobile welcome card visibility.
const welcomeAdOpen = ref(false)

/** Dismisses the welcome card until the next page load. */
function closeWelcomeAd() {
  welcomeAdOpen.value = false
}

// The layout lives for the whole app session; release the socket on exit.
onUnmounted(() => {
  if (offAfterEach) offAfterEach()
  if (routeResolveTimer) clearTimeout(routeResolveTimer)
  notifStore.destroy()
  leavePresence()
  destroyEcho()
})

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
</script>

<style scoped>
/* Staff panels already implement their own full-viewport layout (internal
   scrolling, pinned headers), so the app shell must not grow taller than the
   window — otherwise the page itself scrolls and pinned controls ride up and
   out of view. Confined to app mode: the public storefront keeps normal flow
   scrolling. */
.store-layout.app-shell {
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}

.store-layout.app-shell #main-content {
  flex: 1;
  min-width: 0;
  width: 100%;
  min-height: 0;
  overflow-y: auto;
  padding: 28px 32px 36px;
  box-sizing: border-box;
}

.store-layout.app-shell #main-content:has(.stayview-page) {
  padding: 0;
  overflow: hidden;
}

@media (max-width: 900px) {
  .store-layout.app-shell #main-content {
    padding: 16px;
  }
}

@media (min-width: 1400px) {
  .store-layout.app-shell #main-content {
    padding: 32px 44px 44px;
  }
}

.store-layout.app-shell #main-content > * {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}

/* Shimmer placeholder while a public route swaps in (out-in fade gap). */
.route-skeleton {
  padding: 24px 0;
}

.top-bar {
  background: var(--brand-dark);
  color: #fff;
  font-size: 13px;
  padding: 8px 0;
}

.top-bar-inner {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.top-bar-left {
  display: flex;
  gap: 24px;
}

.top-bar-left span {
  display: flex;
  align-items: center;
  gap: 6px;
  opacity: 0.85;
}

.top-bar-left i {
  color: var(--brand);
}

.top-bar-right {
  display: flex;
  gap: 12px;
}

.top-bar-tagline {
  display: flex;
  align-items: center;
  gap: 6px;
  opacity: 0.85;
  font-weight: 500;
}

.top-bar-tagline i {
  color: var(--brand);
}

.main-header {
  background: #fff;
  padding: 16px 0;
  border-bottom: 1px solid #eee;
  position: relative;
  z-index: 100;
}

.main-header-inner {
  display: flex;
  align-items: center;
  gap: 32px;
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  flex-shrink: 0;
  position: relative;
}

.logo-icon {
  background: #fff url('/MRK_mark_transparent.png') center/78% no-repeat;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  font-size: 18px;
  box-shadow: 0 12px 32px rgba(0, 94, 184, 0.12);
  background-size: 70%;
}

.logo-icon i {
  opacity: 0;
}

.logo-text {
  font-size: 24px;
  font-weight: 800;
  color: var(--brand-dark);
}

.logo-text span {
  color: var(--brand);
}

.search-bar {
  flex: 1;
  display: flex;
  max-width: 500px;
}

.search-input-wrap {
  position: relative;
  flex: 1;
}

.search-input-wrap input {
  width: 100%;
  padding: 12px 44px 12px 16px;
  border: 2px solid #858585;
  border-radius: 4px;
  font-size: 14px;
  font-family: 'Inter', sans-serif;
}

.search-input-wrap input:focus {
  outline: none;
  border-color: var(--brand);
}

.search-clear {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  padding: 6px;
  background: none;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  font-size: 14px;
}

.search-clear:hover {
  color: #475569;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-left: auto;
}

/* Back Office return chip: a slim pill beside the logo that only appears after
   leaving the Back Office browser. */
.bo-back {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--brand, #005eb8);
  color: var(--brand, #005eb8);
  background: rgba(0, 94, 184, 0.06);
  text-decoration: none;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease;
}

.bo-back:hover {
  background: var(--brand, #005eb8);
  color: #fff;
}

.bo-back i {
  font-size: 12px;
}

/* Outlet picker. Sits in the header row with the account chip so the working
   outlet is visible from every back-office screen, which is the whole point:
   the review's complaint is having to guess which store you are working in. */
.outlet-picker {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border: 1px solid var(--border-color, #d9dee7);
  border-radius: 999px;
  background: var(--surface, #fff);
}

.outlet-picker-icon {
  color: var(--primary-color, #0f6f5c);
  font-size: 0.9rem;
}

.outlet-picker-select {
  border: 0;
  background: transparent;
  font: inherit;
  color: inherit;
  max-width: 180px;
  cursor: pointer;
}

.outlet-picker-select:focus-visible {
  outline: 2px solid var(--primary-color, #0f6f5c);
  outline-offset: 2px;
}

.action-link {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  color: #555;
  font-size: 12px;
  text-decoration: none;
  transition: color 0.2s;
  position: relative;
}

.action-link:hover {
  color: var(--brand);
}

.action-link.router-link-exact-active {
  color: var(--brand);
}

.action-link i {
  font-size: 20px;
}

.action-label {
  font-weight: 500;
}

.logout-btn {
  cursor: pointer;
  background: none;
  border: none;
  font-family: inherit;
}

/* ── Signed-in account chip (app mode): avatar + name + role ─────── */
.header-account {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px 6px 6px;
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  background: #f8fafc;
  text-decoration: none;
  transition: border-color 0.2s, background 0.2s, box-shadow 0.2s;
}

.header-account:hover {
  border-color: var(--brand);
  background: #eef6ff;
  box-shadow: 0 2px 8px rgba(0, 94, 184, 0.12);
}

.header-account-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: linear-gradient(135deg, #005eb8, #0a7ee8);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.4px;
  flex-shrink: 0;
}

.header-account-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
}

.header-account-name {
  font-size: 13px;
  font-weight: 700;
  color: #1e293b;
  line-height: 1.2;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-account-meta .role-badge {
  font-size: 10px;
  padding: 2px 8px;
}

/* ── Staff panel header: notification bell + profile circle ──────── */
.header-bell {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1px solid #e2e8f0;
  border-radius: 50%;
  background: #f8fafc;
  color: #475569;
  font-size: 16px;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, background 0.2s;
}

.header-bell:hover {
  border-color: var(--brand, #005eb8);
  color: var(--brand, #005eb8);
  background: #eef6ff;
}

.header-bell-badge {
  position: absolute;
  top: -2px;
  right: -2px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: #dc2626;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 17px;
  text-align: center;
}

.profile-menu {
  position: relative;
}

.profile-menu-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #e2e8f0;
  border-radius: 50%;
  background: #f8fafc;
  padding: 0;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.profile-menu-trigger:hover {
  border-color: var(--brand, #005eb8);
  box-shadow: 0 2px 8px rgba(0, 94, 184, 0.18);
}

.profile-menu-trigger:focus-visible,
.header-bell:focus-visible {
  outline: 2px solid var(--brand, #005eb8);
  outline-offset: 2px;
}

.profile-menu-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: linear-gradient(135deg, #005eb8, #0a7ee8);
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.4px;
  overflow: hidden;
}

.profile-menu-avatar.has-image {
  background: #e2e8f0;
}

.profile-menu-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* Full-screen transparent layer so a click anywhere closes the menu. */
.profile-menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: 94;
}

.profile-menu-panel {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 95;
  min-width: 230px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16);
  padding: 8px;
}

.profile-menu-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px 12px;
  border-bottom: 1px solid #f1f5f9;
  margin-bottom: 6px;
}

.profile-menu-head .profile-menu-avatar {
  width: 34px;
  height: 34px;
  font-size: 13px;
}

.profile-menu-name {
  font-size: 14px;
  font-weight: 700;
  color: #1e293b;
  line-height: 1.25;
  max-width: 170px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-menu-link {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 10px;
  border-radius: 8px;
  border: none;
  background: none;
  font-family: inherit;
  font-size: 13px;
  color: #334155;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.profile-menu-link:hover {
  background: #f1f5f9;
  color: var(--brand, #005eb8);
}

.profile-menu-link i {
  width: 18px;
  text-align: center;
  font-size: 14px;
}

.profile-menu-lang {
  display: flex;
  gap: 6px;
  padding: 8px 10px 4px;
  border-top: 1px solid #f1f5f9;
  margin-top: 4px;
}

.profile-menu-lang .lang-option {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.hamburger {
  display: none;
  flex-direction: column;
  gap: 5px;
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
}

/* The staff-drawer hamburger is always visible in /app mode */
.hamburger.side-hamburger {
  display: flex;
}

/* Sidebar logo: keep the brand styling inside the dark drawer */
.drawer-brand.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  font-size: 1.25rem;
}

.hamburger span {
  display: block;
  width: 22px;
  height: 2px;
  background: #333;
  border-radius: 2px;
  transition: all 0.3s;
}

.app-nav-triggers {
  display: flex;
  align-items: center;
  gap: 6px;
}

.home-drawer-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  background: none;
  cursor: pointer;
  color: #333;
  font-size: 18px;
  border-radius: 8px;
}

.home-drawer-btn:hover {
  background: #f1f5f9;
  color: var(--brand, #005eb8);
}

/* Staff drawer: dark overlay + sliding panel */
.drawer-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  z-index: 1400;
}

.staff-drawer {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: 280px;
  max-width: 85vw;
  background: #005eb8;
  color: #e8f2fb;
  z-index: 1500;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 4px 0 24px rgba(0, 0, 0, 0.35);
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px;
  border-bottom: 1px solid #004a93;
}

.drawer-brand {
  font-weight: 700;
  font-size: 17px;
}

.drawer-brand span {
  color: #c9a227;
}

.drawer-close {
  background: none;
  border: none;
  color: #a9d1f2;
  font-size: 18px;
  cursor: pointer;
  padding: 4px 6px;
}

.drawer-close:hover {
  color: #fff;
}

/* Signed-in identity row at the top of the staff drawer. */
.drawer-user {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid #004a93;
  background: rgba(255, 255, 255, 0.06);
}

.drawer-user-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: linear-gradient(135deg, #fbbf24, #f59e0b);
  color: #1e293b;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.4px;
  flex-shrink: 0;
  overflow: hidden;
}

.drawer-user-avatar.has-image {
  background: #334155;
}

.drawer-user-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.drawer-user-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}

.drawer-user-meta strong {
  font-size: 14px;
  color: #fff;
  line-height: 1.2;
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer-user-meta .role-badge {
  font-size: 10px;
  padding: 2px 8px;
}

.drawer-nav {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 0;
  display: flex;
  flex-direction: column;
}

.drawer-link {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  color: #d6e9f9;
  text-decoration: none;
  font-size: 14px;
  background: none;
  border: none;
  cursor: pointer;
  text-align: left;
  width: 100%;
  font-family: inherit;
}

.drawer-link i {
  width: 18px;
  text-align: center;
  color: #a9d1f2;
}

.drawer-link:hover,
.drawer-link.router-link-active {
  background: #004a93;
  color: #fff;
}

.drawer-link:hover i,
.drawer-link.router-link-active i {
  color: #c9a227;
}

/* A dashboard entry that points at /app would otherwise stay lit on every
   /app/* page through router-link-active. Undo that and let only the exact
   dashboard route highlight it. */
.drawer-link.is-exact.router-link-active {
  background: none;
  color: #d6e9f9;
}

.drawer-link.is-exact.router-link-active i {
  color: #a9d1f2;
}

.drawer-link.is-exact.router-link-exact-active {
  background: #004a93;
  color: #fff;
}

.drawer-link.is-exact.router-link-exact-active i {
  color: #c9a227;
}

.drawer-link.logout {
  color: #ffd7d7;
}

.drawer-department {
  justify-content: flex-start;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.drawer-department-arrow {
  margin-left: auto;
  width: auto;
  font-size: 12px;
  opacity: 0.7;
}

/* Night Audit accordion group in the staff drawer. */
.drawer-acc-head {
  padding-right: 16px;
}

.drawer-acc-caret {
  margin-left: auto;
  width: auto;
  transition: transform 0.2s ease;
}

.drawer-acc-caret.open {
  transform: rotate(180deg);
}

.drawer-acc-children {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.3s ease;
}

.drawer-acc-children.open {
  grid-template-rows: 1fr;
}

.drawer-acc-children-inner {
  overflow: hidden;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.drawer-acc-child {
  padding-left: 34px;
  font-size: 13px;
}

/* Sub accordion level (Ordering / Manager / Inventory inside Restaurant & Bar). */
.drawer-acc-subhead {
  padding-left: 30px;
  font-size: 13px;
  color: #b9dcf7;
}

.drawer-acc-subhead i {
  color: #7fb6df;
}

.drawer-acc-subchildren {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.3s ease;
}

.drawer-acc-subchildren.open {
  grid-template-rows: 1fr;
}

.drawer-acc-subchildren-inner {
  overflow: hidden;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.drawer-acc-subchild {
  padding-left: 54px;
  font-size: 13px;
}


.drawer-notif-badge {
  margin-left: auto;
  background: #dc2626;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  border-radius: 999px;
  padding: 2px 8px;
}

.drawer-foot {
  flex-shrink: 0;
  border-top: 1px solid #004a93;
  padding: 8px 0;
  padding-bottom: calc(8px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
}

.drawer-fade-enter-active,
.drawer-fade-leave-active {
  transition: opacity 0.25s;
}

.drawer-fade-enter-from,
.drawer-fade-leave-to {
  opacity: 0;
}

.drawer-slide-enter-active,
.drawer-slide-leave-active {
  transition: transform 0.28s ease;
}

.drawer-slide-enter-from,
.drawer-slide-leave-to {
  transform: translateX(-100%);
}

.hamburger span {
  display: block;
  width: 22px;
  height: 2px;
  background: #333;
  border-radius: 2px;
  transition: all 0.3s;
}

.hamburger.active span:nth-child(1) {
  transform: rotate(45deg) translate(5px, 5px);
}

.hamburger.active span:nth-child(2) {
  opacity: 0;
}

.hamburger.active span:nth-child(3) {
  transform: rotate(-45deg) translate(5px, -5px);
}

.main-nav {
  background: var(--brand);
}

/* In staff app mode the navigation bar is gone — staff use the hamburger
   sidebar drawer, which keeps notifications/profile inside it on mobile. */
.main-nav--app {
  display: none;
}

.nav-inner {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.nav-links {
  display: flex;
}

.nav-scroll {
  overflow-x: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.4) transparent;
  max-width: 100%;
}

.nav-link {
  color: #fff;
  padding: 14px 20px;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transition: background 0.2s;
  white-space: nowrap;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.nav-link i {
  font-size: 13px;
}

/* "POWERED BY TSCL" pricing link (caps) — real tooltip bubble with a close
   button. Component state drives visibility, so a refresh restores it. */
.nav-powered-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.nav-link--powered {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #fbbf24;
}

.nav-link--powered:hover {
  color: #fcd34d;
}

.powered-tip-bubble {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  max-width: min(420px, 90vw);
  display: flex;
  align-items: flex-start;
  gap: 8px;
  background: #1e293b;
  color: #fff;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: normal;
  text-transform: none;
  line-height: 1.5;
  padding: 9px 12px;
  border-radius: 10px;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.3);
  z-index: 200;
  animation: powered-tip-in 0.18s ease both;
}

.powered-tip-bubble::before {
  content: '';
  position: absolute;
  top: -4px;
  right: 18px;
  width: 9px;
  height: 9px;
  background: #1e293b;
  border-radius: 2px;
  transform: rotate(45deg);
}

@keyframes powered-tip-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.powered-tip-close {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  margin: -2px -4px -2px 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 9px;
  border: none;
  border-radius: 50%;
  cursor: pointer;
  transition: background 0.15s ease;
}

.powered-tip-close:hover {
  background: rgba(255, 255, 255, 0.3);
}

.nav-link:hover {
  background: rgba(0, 0, 0, 0.1);
}

.nav-link.router-link-exact-active {
  background: rgba(0, 0, 0, 0.2);
  box-shadow: inset 0 -3px 0 rgba(255, 255, 255, 0.85);
}

.nav-portal {
  border-left: 1px solid rgba(255, 255, 255, 0.25);
}

.nav-right {
  display: flex;
  align-items: center;
}

.nav-text {
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 6px;
  opacity: 0.9;
  white-space: nowrap;
  padding-left: 20px;
}

.mobile-dropdown {
  display: none;
  background: #fff;
  border-top: 1px solid #eee;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 99;
  max-height: 0;
  overflow: hidden;
  transition:
    max-height 0.3s ease,
    opacity 0.3s ease;
  opacity: 0;
}

.mobile-dropdown.open {
  max-height: 80vh;
  overflow-y: auto;
  opacity: 1;
}

.mobile-dropdown-inner {
  padding: 12px 0;
}

.mobile-search {
  display: none;
  padding: 0 16px 12px;
}

.mobile-search input {
  width: 100%;
  padding: 12px 16px;
  border: 2px solid #eee;
  border-radius: 8px;
  font-size: 14px;
  font-family: 'Inter', sans-serif;
}

.mobile-search input:focus {
  outline: none;
  border-color: var(--brand);
}

.mobile-search-row {
  position: relative;
}

.mobile-search-row input {
  width: 100%;
  padding: 12px 44px 12px 16px;
  border: 2px solid #eee;
  border-radius: 8px;
}

.mobile-search-row .search-clear {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  padding: 6px;
  background: none;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  font-size: 14px;
}

.mobile-lang-flag {
  font-size: 16px;
  line-height: 1;
}

.mobile-link {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 20px;
  color: #333;
  text-decoration: none;
  font-size: 15px;
  font-weight: 500;
  transition: background 0.15s;
  border: none;
  background: none;
  width: 100%;
  text-align: left;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
}

.mobile-link:hover {
  background: #f5f5f5;
}

.mobile-link.router-link-exact-active {
  background: #e8f1fb;
  color: var(--brand);
  font-weight: 700;
}

.mobile-link.router-link-exact-active i {
  color: var(--brand);
}

.mobile-link i {
  width: 20px;
  text-align: center;
  color: var(--brand);
  font-size: 16px;
}

.mobile-link.logout {
  color: var(--brand);
}

.mobile-divider {
  height: 1px;
  background: #eee;
  margin: 8px 16px;
}

.site-footer {
  background: var(--brand-dark);
  color: #ccc;
  padding-top: 48px;
}

.footer-grid {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1.5fr;
  gap: 40px;
  padding-bottom: 40px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.footer-logo {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  position: relative;
}

.footer-logo .logo-icon {
  width: 44px;
  height: 44px;
  font-size: 16px;
  background: #fff url('/MRK_mark_transparent.png') center/78% no-repeat;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  background-size: 70%;
}

.footer-logo .logo-icon i {
  opacity: 0;
}

.footer-logo .logo-text {
  color: #fff;
  font-size: 20px;
}

.footer-desc {
  font-size: 13px;
  line-height: 1.7;
  opacity: 0.7;
}

.site-footer h4 {
  color: #fff;
  font-size: 15px;
  margin-bottom: 16px;
}

.site-footer a,
.site-footer p {
  display: block;
  font-size: 13px;
  color: #ccc;
  text-decoration: none;
  margin-bottom: 10px;
  opacity: 0.7;
  transition: opacity 0.2s;
}

.site-footer a:hover {
  opacity: 1;
  color: var(--brand);
}

/* Footer "POWERED BY TSCL" pricing link — plain on desktop; the explainer
   line below only appears in the mobile breakpoint. */
.footer-powered-link {
  display: inline-block !important;
  font-size: 11px !important;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #fbbf24 !important;
}

.footer-powered-link:hover {
  color: #fcd34d !important;
}

.footer-powered-tip {
  display: none;
}

/* Welcome card — TSCL services pitch, once per visit. Mobile-only:
   desktop visitors already see the nav tooltip next to the link. */
.welcome-ad {
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: 12px;
  z-index: 300;
}

.welcome-ad-card {
  position: relative;
  background: #101826;
  border: 1px solid rgba(251, 191, 36, 0.35);
  border-radius: 16px;
  padding: 18px 16px 16px;
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.45);
  max-width: 420px;
  margin: 0 auto;
}

.welcome-ad-close {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.08);
  color: #cbd5e1;
  font-size: 12px;
  border: none;
  border-radius: 50%;
  cursor: pointer;
}

.welcome-ad-close:hover {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.welcome-ad-kicker {
  margin: 0 0 4px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #fbbf24;
}

.welcome-ad-title {
  margin: 0 0 10px;
  font-size: 17px;
  line-height: 1.3;
  color: #fff;
}

.welcome-ad-services {
  list-style: none;
  margin: 0 0 14px;
  padding: 0;
  display: grid;
  gap: 7px;
}

.welcome-ad-services li {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.82);
}

.welcome-ad-services i {
  width: 15px;
  text-align: center;
  color: #fbbf24;
  font-size: 12px;
}

.welcome-ad-cta {
  display: block;
  text-align: center;
  padding: 10px 14px;
  border-radius: 10px;
  background: linear-gradient(135deg, #f59e0b, #d97706);
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-decoration: none;
}

.welcome-ad-cta:hover {
  filter: brightness(1.08);
}

/* Slide-up entrance/exit for the welcome card. */
.welcome-ad-enter-active,
.welcome-ad-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.welcome-ad-enter-from,
.welcome-ad-leave-to {
  opacity: 0;
  transform: translateY(24px);
}

@media (min-width: 769px) {
  .welcome-ad {
    display: none;
  }
}

/* Printers/print previews run at narrow widths, where the mobile welcome
   card would otherwise be "visible" and leak into every printed page. */
@media print {

  .welcome-ad,
  .powered-tip-bubble {
    display: none !important;
  }
}

.site-footer p i {
  color: var(--brand);
  width: 18px;
  margin-right: 4px;
}

.footer-bottom {
  padding: 20px 0;
  text-align: center;
  font-size: 13px;
  opacity: 0.5;
}

.lang-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  padding: 3px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
}

.lang-option {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: none;
  background: none;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  color: #94a3b8;
  cursor: pointer;
  transition: all 0.2s;
}

.lang-option:hover {
  color: var(--brand);
}

.lang-option.active {
  background: #fff;
  color: var(--brand);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
}

.lang-flag {
  font-size: 15px;
  line-height: 1;
}

.lang-code {
  line-height: 1;
}

/* Narrower windows keep just the avatar + role pill of the account chip so the
   header never crowds the remaining app actions. */
@media (max-width: 1099px) {
  .header-account-name {
    display: none;
  }

  .header-account-meta .role-badge {
    font-size: 9px;
    padding: 2px 6px;
  }

  .header-account {
    gap: 8px;
    padding-right: 8px;
  }
}

@media (max-width: 767px) {
  .top-bar {
    display: none;
  }

  .main-header-inner {
    gap: 6px;
    justify-content: space-between;
  }

  .search-bar {
    display: none;
  }

  .store-layout:not(.app-shell) .header-actions {
    display: none;
  }

  .header-actions {
    gap: 8px;
  }

  .header-actions .action-label {
    display: none;
  }

  .header-actions .action-link {
    gap: 0;
  }

  /* The mobile dropdown already carries the theme switch (and the language
     button), so the header pill is dropped below the phone breakpoint to keep
     the row from overflowing. */
  .public-theme {
    display: none;
  }

  .bo-back {
    padding: 8px 10px;
  }

  .bo-back-label {
    display: none;
  }

  .logo-text {
    font-size: 17px;
  }

  .logo-icon {
    width: 34px;
    height: 34px;
    font-size: 15px;
  }

  .hamburger {
    display: flex;
  }

  .main-nav {
    display: none;
  }

  .mobile-dropdown {
    display: block;
  }

  .mobile-search {
    display: flex;
    flex-direction: column;
  }

  .footer-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  /* Mobile footer: surface the pricing explainer as a quiet inline line
     under the link — no tooltip machinery, keeps the client info readable. */
  .footer-powered-tip {
    display: block;
    font-size: 11px;
    line-height: 1.55;
    color: rgba(255, 255, 255, 0.45);
    margin-top: 4px;
    max-width: 280px;
  }
}

@media (min-width: 768px) and (max-width: 960px) {

  .store-layout:not(.app-shell) .top-bar,
  .store-layout:not(.app-shell) .main-nav,
  .store-layout:not(.app-shell) .header-actions {
    display: none;
  }

  .store-layout:not(.app-shell) .hamburger:not(.side-hamburger) {
    display: flex;
  }

  .store-layout:not(.app-shell) .mobile-dropdown {
    display: block;
  }
}

/* Tablets: 768px is the classic iPad portrait width, so the phone treatment
   above stops at 767px and this tier takes over. The header keeps the top bar,
   the brand and the staff drawer button — what a tablet actually needs — while
   the secondary actions drop their text so the row cannot overflow. */
@media (min-width: 768px) and (max-width: 1024px) {
  .top-bar-left span:not(:first-child) {
    display: none;
  }

  .search-bar {
    display: none;
  }

  .header-actions .action-label {
    display: none;
  }

  .header-actions .action-link {
    gap: 0;
  }

  .bo-back {
    padding: 8px 10px;
  }

  .bo-back-label {
    display: none;
  }

  .header-actions {
    gap: 4px;
  }

  .main-header-inner {
    gap: 10px;
  }

  .logo-text {
    font-size: 18px;
  }
}

@media (min-width: 961px) {
  .mobile-dropdown {
    display: none !important;
  }
}

.owner-banner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
  background: #1a1a2e;
  color: #fff;
  padding: 10px 16px;
  font-size: 13px;
}

.owner-banner i {
  color: #7db8f0;
}

.owner-banner-readonly {
  background: rgba(255, 255, 255, 0.12);
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.owner-banner-btn {
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 6px;
  padding: 5px 12px;
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.owner-banner-btn:hover {
  background: rgba(255, 255, 255, 0.12);
}

/* --- Notification bell & dropdown --- */
.nav-bell {
  position: relative;
  background: none;
  border: none;
  color: inherit;
  font-size: 18px;
  cursor: pointer;
  padding: 6px;
  border-radius: 6px;
  transition: background 0.15s;
}

.nav-bell:hover {
  background: rgba(0, 0, 0, 0.06);
}

.nav-bell-badge {
  position: absolute;
  top: -2px;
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

.notif-item:hover {
  background: #f1f5f9;
}

.notif-item-btn {
  width: 100%;
  border: none;
  background: none;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
}

.notif-item--alert {
  background: #fffbeb;
  border: 1px solid #fde68a;
}

.notif-item--alert:hover {
  background: #fef3c7;
}

.notif-item-body {
  flex: 1;
  min-width: 0;
}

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
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.btn-sound {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: #eff6ff;
  color: #2563eb;
}

.btn-sound:hover {
  background: #dbeafe;
}

.notif-sound-wrap {
  padding: 0 16px 14px;
  border-top: 1px dashed #e2e8f0;
}

/* ---- Post-login outlet gate ---- */
.outlet-gate-backdrop {
  position: fixed;
  inset: 0;
  z-index: 4000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(15, 23, 42, 0.55);
}

.outlet-gate {
  width: 100%;
  max-width: 460px;
  background: #fff;
  border-radius: 14px;
  padding: 22px;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.28);
}

.outlet-gate-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
}

.outlet-gate-back {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: none;
  color: #005eb8;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.outlet-gate-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #e2e8f0;
}

.outlet-gate-logout {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 0;
  background: none;
  color: #64748b;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.outlet-gate-logout:hover {
  color: #b91c1c;
}

.outlet-gate-logout:disabled {
  opacity: .6;
  cursor: not-allowed;
}

.outlet-gate-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}

.outlet-gate-copy small {
  color: #64748b;
  font-size: 11.5px;
  font-weight: 500;
}

.outlet-gate-arrow {
  color: #94a3b8;
  font-size: 12px;
}

.outlet-gate-empty {
  margin: 0;
  color: #64748b;
  font-size: 13px;
}

.outlet-gate-create {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 11px 14px;
  border: 1px dashed #93c5fd;
  border-radius: 10px;
  background: #eff6ff;
  color: #005eb8;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.outlet-gate-create:hover {
  background: #dbeafe;
}

.outlet-gate-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.outlet-gate-form label {
  font-size: 13px;
  font-weight: 700;
  color: #334155;
}

.outlet-gate-form input {
  width: 100%;
  padding: 11px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  font: inherit;
  font-size: 14px;
  color: #1e293b;
  background: #fff;
}

.outlet-gate-form input:focus {
  outline: 2px solid #005eb8;
  outline-offset: 1px;
  border-color: #005eb8;
}

.outlet-gate-error {
  margin: 0;
  color: #b91c1c;
  font-size: 12.5px;
}

.outlet-gate-submit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 12px 14px;
  border: 0;
  border-radius: 10px;
  background: #005eb8;
  color: #fff;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.outlet-gate-submit:disabled {
  opacity: .6;
  cursor: not-allowed;
}

.outlet-gate-head>i {
  color: #005eb8;
  font-size: 22px;
  margin-top: 2px;
}

.outlet-gate-head h3 {
  margin: 0 0 4px;
  font-size: 18px;
  font-weight: 800;
}

.outlet-gate-head p {
  margin: 0;
  font-size: 13px;
  color: #64748b;
}

.outlet-gate-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.outlet-gate-hint {
  margin: 0;
  color: #64748b;
  font-size: 12.5px;
  font-weight: 600;
}

.outlet-gate-option {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 14px 16px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #f8fafc;
  font-size: 15px;
  font-weight: 600;
  color: #1e293b;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.outlet-gate-option:hover {
  border-color: #005eb8;
  background: #e8f1fa;
}

.outlet-gate-option i {
  color: #005eb8;
}
</style>
