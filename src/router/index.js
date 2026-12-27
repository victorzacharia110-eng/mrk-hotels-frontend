/**
 * Application router.
 *
 * Three areas: the public storefront + staff panel (StoreLayout; /app
 * children are module-guarded via config/modules), the superadmin panel
 * (/superadmin, role-guarded) and the owner panel (/owner, role-guarded).
 * Every page is lazy-loaded through dynamic imports. Route meta fields:
 * `requiresAuth` (login needed), `guest` (only while logged out), `role`
 * (single role allowed) and `module` (key into the /app access matrix). The
 * error handler reloads the tab once when a deploy invalidates old chunks.
 */

import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { moduleByKey } from '@/config/modules'

// Child routes under /app: every page of a hotel's staff panel.
const hotelChildren = [
  // Staff landing page; the component picked depends on the role.
  { path: '', name: 'hotel-dashboard', component: () => import('@/pages/dashboards/HotelDashboard.vue'), meta: { module: 'dashboard' } },
  // Order-taking landing page for waiters and bartenders.
  { path: 'take-order', name: 'hotel-take-order', component: () => import('@/pages/dashboards/OrderTakerDashboard.vue'), meta: { module: 'take-order' } },
  // Single-click kitchen board (one tap per dish to mark it ready/served).
  { path: 'kitchen', name: 'hotel-kitchen', component: () => import('@/pages/kitchen/KitchenBoardPage.vue'), meta: { module: 'kitchen-board' } },
  // Operational overview read-only for management.
  { path: 'overview', name: 'hotel-overview', component: () => import('@/pages/overview/AdminOverviewPage.vue'), meta: { module: 'overview' } },
  // Manage guest reservations.
  { path: 'reservations', name: 'hotel-reservations', component: () => import('@/pages/reservations/ReservationListPage.vue'), meta: { module: 'reservations' } },
  // Manage rooms and their statuses.
  { path: 'rooms', name: 'hotel-rooms', component: () => import('@/pages/rooms/RoomListPage.vue'), meta: { module: 'rooms' } },
  // The hotel's own registered business details (name, address, tax IDs,
  // payment accounts). Manager review: this had an API and translations but no
  // page or route, so the details could not be edited from the panel. Writing is
  // gated to level 80 by the backend; the page shows read-only below that.
  { path: 'settings/hotel', name: 'hotel-settings', component: () => import('@/pages/settings/HotelSettingsPage.vue'), meta: { module: 'hotel-settings' } },
  { path: 'marketing', name: 'hotel-marketing', component: () => import('@/pages/marketing/HotelMarketingPage.vue'), meta: { module: 'hotel-marketing' } },
  // Terminals allowed to PIN sign-in — hotel admins revoke them here.
  { path: 'settings/trusted-devices', name: 'hotel-trusted-devices', component: () => import('@/pages/settings/TrustedDevicesPage.vue'), meta: { module: 'trusted-devices', role: ['hotel_admin', 'manager'] } },
  // Manage guest records.
  { path: 'guests', name: 'hotel-guests', component: () => import('@/pages/guests/GuestListPage.vue'), meta: { module: 'guests' } },
  // List and confirm payments.
  { path: 'payments', name: 'hotel-payments', component: () => import('@/pages/payments/PaymentListPage.vue'), meta: { module: 'payments' } },
  // Receptionist Payments dropdown — billing.
  { path: 'payments/cashiering', name: 'hotel-payments-cashiering', component: () => import('@/pages/reception/CashieringCenterPage.vue'), meta: { module: 'payments' } },
  // Receptionist Payments dropdown — cash register.
  { path: 'payments/cash-drawer', name: 'hotel-payments-cash-drawer', component: () => import('@/pages/reception/CashDrawerPage.vue'), meta: { module: 'payments' } },
  // Receptionist Payments dropdown — business sources.
  { path: 'payments/business-source', name: 'hotel-payments-business-source', component: () => import('@/pages/reception/BusinessSourcePage.vue'), meta: { module: 'payments' } },
  // Receptionist Payments dropdown — company database.
  { path: 'payments/company-data', name: 'hotel-payments-company-data', component: () => import('@/pages/reception/CompanyDataPage.vue'), meta: { module: 'payments' } },
  // Receptionist Payments dropdown — exchange rates.
  { path: 'payments/exchange-rate', name: 'hotel-payments-exchange-rate', component: () => import('@/pages/reception/ExchangeRatePage.vue'), meta: { module: 'payments' } },
  // Respond to public booking requisitions.
  { path: 'booking-requisitions', name: 'hotel-booking-requisitions', component: () => import('@/pages/booking/BookingRequisitionListPage.vue'), meta: { module: 'booking-requisitions' } },
  // Night audit — day close for receptionists.
  { path: 'night-audit', name: 'hotel-night-audit', component: () => import('@/pages/reception/NightAuditPage.vue'), meta: { module: 'night-audit' } },
  // Night audit log — audit trail of night-audit actions.
  { path: 'night-audit/logs', name: 'hotel-night-audit-logs', component: () => import('@/pages/reception/NightAuditLogPage.vue'), meta: { module: 'night-audit' } },
  // Night audit insert transaction — manual transaction before day close.
  { path: 'night-audit/transactions', name: 'hotel-night-audit-transactions', component: () => import('@/pages/reception/InsertTransactionPage.vue'), meta: { module: 'night-audit' } },
  // Activity log report — daily/weekly/monthly staff activity.
  { path: 'activity-log-report', name: 'hotel-activity-log-report', component: () => import('@/pages/reception/ActivityLogReportPage.vue'), meta: { module: 'activity-log-report' } },
  // Channel logs — stop-sell schedule changes and channel activity.
  { path: 'distribution/channel-logs', name: 'hotel-distribution-channel-logs', component: () => import('@/pages/reception/ChannelLogsPage.vue'), meta: { module: 'distribution' } },
  // Housekeeping task board.
  { path: 'housekeeping', name: 'hotel-housekeeping', component: () => import('@/pages/housekeeping/HousekeepingPage.vue'), meta: { module: 'housekeeping' } },
  // F&B orders for kitchen and wait staff.
  { path: 'orders', name: 'hotel-orders', component: () => import('@/pages/orders/OrderListPage.vue'), meta: { module: 'orders' } },
  // Staff issue reports.
  { path: 'issue-reports', name: 'hotel-issue-reports', component: () => import('@/pages/issuereports/IssueReportListPage.vue'), meta: { module: 'issue-reports' } },
  // Staff chat, calls and messages.
  { path: 'messages', name: 'hotel-messages', component: () => import('@/pages/messages/MessagesPage.vue'), meta: { module: 'messages' } },
  // Ephemeral staff status updates.
  { path: 'statuses', name: 'hotel-statuses', component: () => import('@/pages/statuses/StatusesPage.vue'), meta: { module: 'statuses' } },
  // Menu item management.
  { path: 'menu', name: 'hotel-menu', component: () => import('@/pages/menu/MenuListPage.vue'), meta: { module: 'menu', role: ['hotel_admin', 'manager'] } },
  // Who changed the menu, and when. Guarded by the same `menu` module as the page
  // above, so the two can never drift apart and a waiter is turned away from both.
  { path: 'menu/activity', name: 'hotel-menu-activity', component: () => import('@/pages/menu/MenuActivityPage.vue'), meta: { module: 'menu', role: ['hotel_admin', 'manager'] } },
  // POS outlets (restaurant/bar) cashiers pick from after login.
  { path: 'outlets', name: 'hotel-outlets', component: () => import('@/pages/outlets/OutletManagePage.vue'), meta: { module: 'outlets' } },
  // Till printer connection (Web Serial ESC/POS thermal printing).
  { path: 'printer', name: 'hotel-printer', component: () => import('@/pages/printer/PrinterSettingsPage.vue'), meta: { module: 'printer' } },
  // Laundry order management.
  { path: 'laundry', name: 'hotel-laundry', component: () => import('@/pages/laundry/LaundryListPage.vue'), meta: { module: 'laundry' } },
  // Laundry cloth/linen price registry.
  { path: 'laundry/cloth-types', name: 'hotel-laundry-cloth-types', component: () => import('@/pages/laundry/ClothTypesPage.vue'), meta: { module: 'laundry' } },
  // Guest fun game activities.
  { path: 'fun-games', name: 'hotel-fun-games', component: () => import('@/pages/fungames/FunGameListPage.vue'), meta: { module: 'fun-games' } },
  // Inventory items and stock adjustments.
  { path: 'inventory', name: 'hotel-inventory', component: () => import('@/pages/inventory/InventoryListPage.vue'), meta: { module: 'inventory' } },
  // Inventory departments.
  { path: 'departments', name: 'hotel-departments', component: () => import('@/pages/inventory/DepartmentListPage.vue'), meta: { module: 'departments' } },
  // Single-source inventory/supplier/expense categories.
  { path: 'categories', name: 'hotel-categories', component: () => import('@/pages/inventory/CategoryListPage.vue'), meta: { module: 'categories' } },
  // Supplier records.
  { path: 'suppliers', name: 'hotel-suppliers', component: () => import('@/pages/suppliers/SupplierListPage.vue'), meta: { module: 'suppliers' } },
  // Store requisitions — department-scoped workflow open to all staff.
  { path: 'requisitions', name: 'hotel-requisitions', component: () => import('@/pages/requisitions/RequisitionPage.vue'), meta: { module: 'requisitions' } },
  // Purchase requisitions submitted to procurement.
  { path: 'purchase-requisitions', name: 'hotel-purchase-requisitions', component: () => import('@/pages/procurement/RequisitionListPage.vue'), meta: { module: 'purchase-requisitions' } },
  // Purchase orders workflow.
  { path: 'purchase-orders', name: 'hotel-purchase-orders', component: () => import('@/pages/store/StorePurchaseOrdersPage.vue'), meta: { module: 'purchase-orders', management: true } },
  // Goods received notes.
  { path: 'goods-received', name: 'hotel-goods-received', component: () => import('@/pages/store/StoreGoodsReceivedPage.vue'), meta: { module: 'goods-received', management: true } },
  // Staff/user management.
  { path: 'staff', name: 'hotel-staff', component: () => import('@/pages/staff/StaffListPage.vue'), meta: { module: 'staff' } },
  // Business reports.
  { path: 'reports', name: 'hotel-reports', component: () => import('@/pages/reports/ReportBrowserPage.vue'), meta: { module: 'reports' } },
  { path: 'staff-reports', name: 'hotel-staff-reports', component: () => import('@/pages/reports/StaffReportsPage.vue'), meta: { module: 'staff-reports' } },
  { path: 'pos-report-browser', name: 'hotel-pos-reports', component: () => import('@/pages/reports/PosReportBrowserPage.vue'), meta: { module: 'pos-reports' } },
  // Accounting reports.
  { path: 'accounting', name: 'hotel-accounting', component: () => import('@/pages/accounting/AccountingPage.vue'), meta: { module: 'accounting' } },
  // Back Office — the management settings/reports browser (EZEE "Switch to
  // Back"): hotel info, rates, printer, payments, LIPA/Bank, departments,
  // categories and the other back-office surfaces in one place.
  { path: 'back-office', name: 'hotel-back-office', component: () => import('@/pages/backoffice/BackOfficePage.vue'), meta: { module: 'back-office' } },
  // POS manager screens shared with the cashier panel (Restaurant & Bar > Manager).
  { path: 'pos/item-lookup', name: 'hotel-pos-item-lookup', component: () => import('@/pages/cashier/CashierItemLookupPage.vue'), meta: { module: 'item-lookup' } },
  { path: 'pos/shift', name: 'hotel-pos-shift', component: () => import('@/pages/cashier/CashierShiftManagerPage.vue'), meta: { module: 'shift' } },
  // Restaurant & Bar pages mounted under StoreLayout so management keeps the
  // main department navigation while using the cashier screens.
  { path: 'pos/dine-in', name: 'app-pos-dine-in', component: () => import('@/pages/dashboards/OrderTakerDashboard.vue'), meta: { titleKey: 'cashier.nav.dineIn' } },
  { path: 'pos/take-away', name: 'app-pos-take-away', component: () => import('@/pages/cashier/CashierTakeAwayPage.vue'), meta: { titleKey: 'cashier.nav.takeAway' } },
  { path: 'pos/room-service', name: 'app-pos-room-service', component: () => import('@/pages/cashier/CashierRoomServicePage.vue'), meta: { titleKey: 'cashier.nav.roomService' } },
  { path: 'pos/delivery', name: 'app-pos-delivery', component: () => import('@/pages/cashier/CashierDeliveryPage.vue'), meta: { titleKey: 'cashier.nav.delivery' } },
  { path: 'pos/no-charge', name: 'app-pos-no-charge', component: () => import('@/pages/cashier/CashierNoChargePage.vue'), meta: { titleKey: 'cashier.nav.noCharge' } },
  { path: 'pos/order-summary', name: 'app-pos-order-summary', component: () => import('@/pages/cashier/CashierOrderSummaryPage.vue'), meta: { titleKey: 'cashier.nav.orderSummary' } },
  { path: 'pos/sales', name: 'app-pos-sales', component: () => import('@/pages/cashier/CashierSalesPage.vue'), meta: { titleKey: 'cashier.nav.sales', module: 'pos-sales' } },
  { path: 'pos/day-close', name: 'app-pos-day-close', component: () => import('@/pages/cashier/CashierDayClosePage.vue'), meta: { titleKey: 'cashier.nav.dayClose' } },
  { path: 'pos/ingredients', name: 'app-pos-ingredients', component: () => import('@/pages/cashier/CashierIngredientsPage.vue'), meta: { titleKey: 'cashier.nav.ingredients' } },
  { path: 'pos/transaction-lock', name: 'app-pos-transaction-lock', component: () => import('@/pages/cashier/CashierTransactionLockPage.vue'), meta: { titleKey: 'cashier.nav.transactionLock' } },
  { path: 'pos/account-lookup', name: 'app-pos-account-lookup', component: () => import('@/pages/cashier/CashierAccountLookupPage.vue'), meta: { titleKey: 'cashier.nav.accountLookup' } },
  // Store management screens shared with the store-manager panel
  // (Inventory & Procurement accordion).
  { path: 'store/dashboard', name: 'hotel-store-dashboard', component: () => import('@/pages/store/StoreDashboardPage.vue'), meta: { module: 'store-dashboard' } },
  { path: 'store/reports', name: 'hotel-store-reports', component: () => import('@/pages/store/StoreReportsPage.vue'), meta: { module: 'store-reports' } },
  { path: 'store/expenses', name: 'hotel-store-expenses', component: () => import('@/pages/store/StoreExpensesPage.vue'), meta: { module: 'store-expenses' } },
  { path: 'store/cash-register', name: 'hotel-store-cash-register', component: () => import('@/pages/store/StoreCashRegisterPage.vue'), meta: { module: 'store-cash-register' } },
  { path: 'store/stock-counts', name: 'hotel-store-stock-counts', component: () => import('@/pages/store/StoreStockCountsPage.vue'), meta: { module: 'stock-counts' } },
  { path: 'store/stock-adjust', name: 'hotel-store-stock-adjust', component: () => import('@/pages/store/StoreStockAdjustPage.vue'), meta: { module: 'stock-adjust' } },
  { path: 'store/low-stock', name: 'hotel-store-low-stock', component: () => import('@/pages/store/StoreLowStockPage.vue'), meta: { module: 'store-low-stock' } },
  { path: 'store/settings', name: 'hotel-store-settings', component: () => import('@/pages/store/StoreSettingsPage.vue'), meta: { module: 'store-settings' } },
  // Current user's own profile.
  { path: 'profile', name: 'hotel-profile', component: () => import('@/pages/profile/ProfilePage.vue'), meta: { module: 'profile' } },
  // Staff user manual: the in-app guides and quick references. Reachable from
  // the top-right profile circle; open to any signed-in staff member.
  { path: 'user-manual', name: 'user-manual', component: () => import('@/pages/guide/UserManualPage.vue'), meta: { title: 'User Manual' } },
  // Booking.com channel manager integration.
  { path: 'integrations/booking-com', name: 'booking-com', component: () => import('@/pages/integrations/BookingComPage.vue'), meta: { module: 'integrations/booking-com', title: 'Booking.com Integration' } },
  // QuickBooks Online accounting integration.
  { path: 'integrations/quickbooks', name: 'quickbooks', component: () => import('@/pages/integrations/QuickBooksPage.vue'), meta: { module: 'integrations/quickbooks', title: 'QuickBooks Integration' } },
  // Xero accounting integration.
  { path: 'integrations/xero', name: 'xero', component: () => import('@/pages/integrations/XeroPage.vue'), meta: { module: 'integrations/xero', title: 'Xero Integration' } },
  // Check-in override approvals (manager).
  { path: 'overrides', name: 'override-approvals', component: () => import('@/pages/overrides/OverrideApprovalsPage.vue'), meta: { title: 'Override Approvals' } },
  // Bulk data import (CSV dry-run then commit) — hotel admins.
  { path: 'import', name: 'hotel-import', component: () => import('@/pages/imports/ImportPage.vue'), meta: { module: 'imports' } },
]

const marketingCmsChildren = (namePrefix, includeSettings = true) => [
  { path: 'pages', name: `${namePrefix}-pages`, component: () => import('@/pages/superadmin/marketing/MarketingPagesPage.vue') },
  { path: 'sections', name: `${namePrefix}-sections`, component: () => import('@/pages/superadmin/marketing/MarketingSectionsPage.vue') },
  { path: 'integrations', name: `${namePrefix}-integrations`, component: () => import('@/pages/superadmin/marketing/MarketingIntegrationsPage.vue') },
  { path: 'faqs', name: `${namePrefix}-faqs`, component: () => import('@/pages/superadmin/marketing/MarketingFaqsPage.vue') },
  { path: 'team', name: `${namePrefix}-team`, component: () => import('@/pages/superadmin/marketing/MarketingTeamPage.vue') },
  { path: 'pricing-products', name: `${namePrefix}-pricing-products`, component: () => import('@/pages/superadmin/marketing/MarketingPricingProductsPage.vue') },
  { path: 'pricing-features', name: `${namePrefix}-pricing-features`, component: () => import('@/pages/superadmin/marketing/MarketingPricingFeaturesPage.vue') },
  { path: 'pricing-plans', name: `${namePrefix}-pricing-plans`, component: () => import('@/pages/superadmin/marketing/MarketingPricingPlansPage.vue') },
  { path: 'media', name: `${namePrefix}-media`, component: () => import('@/pages/superadmin/marketing/MarketingMediaPage.vue') },
  ...(includeSettings ? [{ path: 'settings', name: `${namePrefix}-settings`, component: () => import('@/pages/superadmin/marketing/MarketingSettingsPage.vue') }] : []),
  { path: 'contact-submissions', name: `${namePrefix}-contact-submissions`, component: () => import('@/pages/superadmin/marketing/MarketingContactSubmissionsPage.vue') },
]

const routes = [
  // Public marketing site.
  {
    path: '/',
    component: () => import('@/layouts/MrkMarketingLayout.vue'),
    children: [
      {
        path: '',
        name: 'marketing-home',
        component: () => import('@/pages/marketing/MarketingHomePage.vue'),
      },
      {
        path: 'products/:slug',
        name: 'marketing-product',
        component: () => import('@/pages/marketing/MarketingProductPage.vue'),
      },
      {
        path: 'integrations',
        name: 'marketing-integrations',
        component: () => import('@/pages/marketing/MarketingIntegrationsPage.vue'),
      },
      {
        path: 'pricing',
        name: 'marketing-pricing',
        component: () => import('@/pages/marketing/MarketingPricingPage.vue'),
      },
      {
        path: 'about',
        name: 'marketing-about',
        component: () => import('@/pages/marketing/MarketingAboutPage.vue'),
      },
    ],
  },
  // Public hotel directory + the authenticated staff panel under /app.
  {
    path: '/',
    component: () => import('@/layouts/StoreLayout.vue'),
    children: [
      {
        path: 'hotels',
        name: 'public-home',
        component: () => import('@/pages/public/HotelDirectoryPage.vue'),
      },
      {
        path: 'hotels/:id',
        name: 'public-hotel',
        component: () => import('@/pages/public/HotelDetailPage.vue'),
      },
      {
        path: 'booking',
        name: 'public-booking',
        component: () => import('@/pages/public/BookingPage.vue'),
      },
      {
        path: 'guest/login',
        name: 'guest-login',
        component: () => import('@/pages/guest/GuestLoginPage.vue'),
        meta: { guest: true },
      },
      {
        path: 'guest/booking',
        name: 'guest-booking',
        component: () => import('@/pages/guest/GuestBookingPage.vue'),
        meta: { requiresGuestAuth: true },
      },
      {
        path: 'guest/folio',
        name: 'guest-folio',
        component: () => import('@/pages/guest/GuestFolioPage.vue'),
        meta: { requiresGuestAuth: true },
      },
      {
        path: 'guest/requests',
        name: 'guest-requests',
        component: () => import('@/pages/guest/GuestRequestsPage.vue'),
        meta: { requiresGuestAuth: true },
      },
      {
        path: 'app',
        meta: { requiresAuth: true },
        children: hotelChildren,
      },
    ],
  },
  // Login page, only reachable while logged out.
  {
    path: '/login',
    name: 'login',
    component: () => import('@/pages/auth/LoginPage.vue'),
    meta: { guest: true },
  },
  // Self-service registration (public, plan selected from pricing page).
  {
    path: '/register',
    name: 'register',
    component: () => import('@/pages/auth/RegisterPage.vue'),
    meta: { guest: true },
  },

  // Public/printable staff user manual (tenant-generic).
  {
    path: '/user-manual',
    name: 'public-user-manual',
    component: () => import('@/pages/guide/UserManualPage.vue'),
    meta: { title: 'User Manual' },
  },
  // Marketing pages (pricing, customer auth) — TSCL branded layout.
  {
    path: '/portal',
    component: () => import('@/layouts/MarketingLayout.vue'),
    children: [
      { path: 'login', name: 'portal-login', component: () => import('@/pages/portal/PortalLoginPage.vue'), meta: { guest: true } },
      { path: 'register', name: 'portal-register', component: () => import('@/pages/auth/RegisterPage.vue'), meta: { guest: true } },
      { path: 'pricing', name: 'portal-pricing', component: () => import('@/pages/public/PricingPage.vue') },
      { path: 'forgot-password', name: 'portal-forgot-password', component: () => import('@/pages/portal/ForgotPasswordPage.vue'), meta: { guest: true } },
      { path: 'reset-password', name: 'portal-reset-password', component: () => import('@/pages/portal/ResetPasswordPage.vue'), meta: { guest: true } },
    ],
  },
  // Customer portal (superadmin-style panel for self-service customers).
  {
    path: '/portal',
    component: () => import('@/layouts/CustomerLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', name: 'portal-dashboard', component: () => import('@/pages/portal/PortalDashboard.vue') },
      { path: 'hotel', name: 'portal-hotel', component: () => import('@/pages/portal/PortalHotelPage.vue') },
      { path: 'subscription', name: 'portal-subscription', component: () => import('@/pages/portal/PortalSubscriptionPage.vue') },
      { path: 'staff', name: 'portal-staff', component: () => import('@/pages/portal/PortalStaffPage.vue') },
      { path: 'payments', name: 'portal-payments', component: () => import('@/pages/portal/PortalPaymentsPage.vue') },
      { path: 'profile', name: 'portal-profile', component: () => import('@/pages/portal/PortalProfilePage.vue') },
      { path: 'notifications', name: 'portal-notifications', component: () => import('@/pages/portal/PortalNotificationsPage.vue') },
    ],
  },
  // Superadmin-only platform management area.
  {
    path: '/superadmin',
    component: () => import('@/layouts/SuperadminLayout.vue'),
    meta: { requiresAuth: true, role: 'superadmin' },
    children: [
      // Platform-wide KPIs.
      {
        path: '',
        name: 'superadmin-dashboard',
        component: () => import('@/pages/superadmin/SuperadminDashboard.vue'),
      },
      // Manage registered tenant hotels.
      {
        path: 'tenants',
        name: 'superadmin-tenants',
        component: () => import('@/pages/superadmin/TenantListPage.vue'),
      },
      // Detail view of a single tenant.
      {
        path: 'tenants/:id',
        name: 'superadmin-tenant-detail',
        component: () => import('@/pages/superadmin/TenantDetailPage.vue'),
      },
      // Superadmin reports.
      {
        path: 'reports',
        name: 'superadmin-reports',
        component: () => import('@/pages/superadmin/ReportsPage.vue'),
      },
      // Superadmin plans & features management.
      {
        path: 'plans',
        name: 'superadmin-plans',
        component: () => import('@/pages/superadmin/PlansPage.vue'),
      },
      // Superadmin integration health dashboard.
      {
        path: 'integrations',
        name: 'superadmin-integrations',
        component: () => import('@/pages/superadmin/IntegrationDashboardPage.vue'),
      },
      {
        path: 'marketing',
        component: () => import('@/pages/superadmin/marketing/MarketingAdminLayout.vue'),
        redirect: '/superadmin/marketing/pages',
        children: marketingCmsChildren('superadmin-marketing'),
      },
      // Superadmin's own profile.
      {
        path: 'profile',
        name: 'superadmin-profile',
        component: () => import('@/pages/superadmin/ProfilePage.vue'),
      },
    ],
  },
  // Cashier POS panel: outlet-gated ordering, summary and item lookup (role-guarded).
  // Management (hotel_admin / manager / accountant) is in too: the panel review
  // asks that everything the cashier does stays reachable from their panels.
  {
    path: '/cashier',
    component: () => import('@/layouts/CashierLayout.vue'),
    meta: { requiresAuth: true, role: ['cashier', 'bartender', 'hotel_admin', 'manager', 'accountant'] },
    children: [
      // Dine In floor map with running-order timers.
      {
        path: '',
        redirect: { name: 'cashier-dine-in' },
      },
      {
        path: 'dine-in',
        name: 'cashier-dine-in',
        component: () => import('@/pages/dashboards/OrderTakerDashboard.vue'),
        meta: { titleKey: 'cashier.nav.dineIn' },
      },
      {
        path: 'waiter-assignment',
        name: 'cashier-waiter-assignment',
        component: () => import('@/pages/cashier/CashierWaiterAssignmentPage.vue'),
        meta: { titleKey: 'cashier.nav.waiterAssignment', deactivated: true },
      },
      {
        path: 'take-away',
        name: 'cashier-take-away',
        component: () => import('@/pages/cashier/CashierTakeAwayPage.vue'),
        meta: { titleKey: 'cashier.nav.takeAway' },
      },
      {
        path: 'room-service',
        name: 'cashier-room-service',
        component: () => import('@/pages/cashier/CashierRoomServicePage.vue'),
        meta: { titleKey: 'cashier.nav.roomService' },
      },
      {
        path: 'delivery',
        name: 'cashier-delivery',
        component: () => import('@/pages/cashier/CashierDeliveryPage.vue'),
        meta: { titleKey: 'cashier.nav.delivery' },
      },
      {
        path: 'drivers',
        name: 'cashier-drivers',
        component: () => import('@/pages/cashier/CashierDriversPage.vue'),
        meta: { titleKey: 'cashier.nav.drivers' },
      },
      {
        path: 'no-charge',
        name: 'cashier-no-charge',
        component: () => import('@/pages/cashier/CashierNoChargePage.vue'),
        meta: { titleKey: 'cashier.nav.noCharge' },
      },
      {
        path: 'order-summary',
        name: 'cashier-order-summary',
        component: () => import('@/pages/cashier/CashierOrderSummaryPage.vue'),
        meta: { titleKey: 'cashier.nav.orderSummary' },
      },
      {
        path: 'sales',
        name: 'cashier-sales',
        component: () => import('@/pages/cashier/CashierSalesPage.vue'),
        meta: { titleKey: 'cashier.nav.sales' },
      },
      {
        path: 'printer',
        name: 'cashier-printer',
        component: () => import('@/pages/printer/PrinterSettingsPage.vue'),
        meta: { titleKey: 'cashier.nav.printer' },
      },
      {
        path: 'item-lookup',
        name: 'cashier-item-lookup',
        component: () => import('@/pages/cashier/CashierItemLookupPage.vue'),
        meta: { titleKey: 'cashier.nav.itemLookup' },
      },
      {
        path: 'ingredients',
        name: 'cashier-ingredients',
        component: () => import('@/pages/cashier/CashierIngredientsPage.vue'),
        meta: { titleKey: 'cashier.nav.ingredients' },
      },
      {
        path: 'shift-manager',
        name: 'cashier-shift-manager',
        component: () => import('@/pages/cashier/CashierShiftManagerPage.vue'),
        meta: { titleKey: 'cashier.nav.shiftManager' },
      },
      {
        path: 'transaction-lock',
        name: 'cashier-transaction-lock',
        component: () => import('@/pages/cashier/CashierTransactionLockPage.vue'),
        meta: { titleKey: 'cashier.nav.transactionLock', role: ['cashier', 'bartender', 'hotel_admin', 'manager'] },
      },
      {
        path: 'account-lookup',
        name: 'cashier-account-lookup',
        component: () => import('@/pages/cashier/CashierAccountLookupPage.vue'),
        meta: { titleKey: 'cashier.nav.accountLookup' },
      },
      {
        path: 'profile',
        name: 'cashier-profile',
        component: () => import('@/pages/profile/ProfilePage.vue'),
        meta: { titleKey: 'profile.title' },
      },
      {
        path: 'requisitions',
        name: 'cashier-requisitions',
        component: () => import('@/pages/requisitions/RequisitionPage.vue'),
        meta: { titleKey: 'cashier.nav.requisitions' },
      },
      {
        path: 'day-close',
        name: 'cashier-day-close',
        component: () => import('@/pages/cashier/CashierDayClosePage.vue'),
        // Review item 18 shows the waiter panel the same popup, PROCEED TO DAY
        // CLOSE included, so a waiter is allowed in. The leaf meta overrides
        // the parent group's list; the F&B endpoint takes level:30, which the
        // waiter already holds.
        meta: {
          titleKey: 'cashier.nav.dayClose',
          role: ['cashier', 'bartender', 'waiter', 'hotel_admin', 'manager', 'accountant'],
        },
      },
      // Inventory workbench surfaced from the cashier panel: low stock,
      // transfers, stock counts and stock adjustments.
      {
        path: 'inventory/low-stock',
        name: 'cashier-low-stock',
        component: () => import('@/pages/cashier/CashierLowStockPage.vue'),
        meta: { titleKey: 'cashier.nav.lowStock' },
      },
      {
        path: 'inventory/transfers',
        name: 'cashier-stock-transfers',
        component: () => import('@/pages/store/StoreTransfersPage.vue'),
        meta: { titleKey: 'cashier.nav.stockTransfers' },
      },
      {
        path: 'inventory/stock-counts',
        name: 'cashier-stock-counts',
        component: () => import('@/pages/store/StoreStockCountsPage.vue'),
        meta: { titleKey: 'cashier.nav.stockCounts' },
      },
      {
        path: 'inventory/stock-adjust',
        name: 'cashier-stock-adjust',
        component: () => import('@/pages/store/StoreStockAdjustPage.vue'),
        meta: { titleKey: 'cashier.nav.stockAdjust' },
      },
      {
        path: 'reports',
        name: 'cashier-reports',
        component: () => import('@/pages/reports/StaffReportsPage.vue'),
        meta: { titleKey: 'cashier.nav.summaryReport' },
      },
      {
        path: 'report-browser',
        name: 'cashier-report-browser',
        component: () => import('@/pages/reports/ReportBrowserPage.vue'),
        meta: { titleKey: 'cashier.nav.reportBrowser' },
      },
      {
        path: 'pos-report-browser',
        name: 'cashier-pos-reports',
        component: () => import('@/pages/reports/PosReportBrowserPage.vue'),
        meta: { titleKey: 'cashier.nav.posReports' },
      },
    ],
  },
  // Store / procurement panel: inventory, suppliers and procurement (role-guarded).
  {
    path: '/store-manager',
    component: () => import('@/layouts/StoreManagerLayout.vue'),
    meta: { requiresAuth: true, role: ['store_manager', 'procurement_officer'] },
    children: [
      // Stock KPIs, low-stock alerts and pending approvals.
      {
        path: '',
        name: 'store-dashboard',
        component: () => import('@/pages/store/StoreDashboardPage.vue'),
        meta: { titleKey: 'storeManager.nav.dashboard' },
      },
      // Stock item management with adjustments.
      {
        path: 'inventory',
        name: 'store-inventory',
        component: () => import('@/pages/store/StoreInventoryPage.vue'),
        meta: { titleKey: 'storeManager.nav.inventory' },
      },
      // Dedicated ITEMS list (same register as inventory, surfaced under the
      // Back Office dropdown per the panel review).
      {
        path: 'items',
        name: 'store-items',
        component: () => import('@/pages/store/StoreInventoryPage.vue'),
        meta: { titleKey: 'storeManager.nav.items' },
      },
      // Supplier directory.
      {
        path: 'suppliers',
        name: 'store-suppliers',
        component: () => import('@/pages/store/StoreSuppliersPage.vue'),
        meta: { titleKey: 'storeManager.nav.suppliers' },
      },
      // Purchase requisition workflow.
      {
        path: 'requisitions',
        name: 'store-requisitions',
        component: () => import('@/pages/store/StoreRequisitionsPage.vue'),
        meta: { titleKey: 'storeManager.nav.requisitions' },
      },
      // Purchase orders with approval flow.
      {
        path: 'purchase-orders',
        name: 'store-purchase-orders',
        component: () => import('@/pages/store/StorePurchaseOrdersPage.vue'),
        meta: { titleKey: 'storeManager.nav.purchaseOrders' },
      },
      // Goods received notes.
      {
        path: 'goods-received',
        name: 'store-goods-received',
        component: () => import('@/pages/store/StoreGoodsReceivedPage.vue'),
        meta: { titleKey: 'storeManager.nav.goodsReceived' },
      },
      // Department indents (item requests from departments) + own requisitions.
      {
        path: 'indents',
        name: 'store-indents',
        component: () => import('@/pages/requisitions/RequisitionPage.vue'),
        meta: { titleKey: 'storeManager.nav.indents' },
      },
      // Market lists (buyer's shopping list).
      {
        path: 'market-lists',
        name: 'store-market-lists',
        component: () => import('@/pages/store/StoreMarketListsPage.vue'),
        meta: { titleKey: 'storeManager.nav.marketLists' },
      },
      // Production runs from BOM recipes.
      {
        path: 'production',
        name: 'store-production',
        component: () => import('@/pages/store/StoreProductionPage.vue'),
        meta: { titleKey: 'storeManager.nav.production' },
      },
      // Returns to suppliers.
      {
        path: 'goods-returns',
        name: 'store-goods-returns',
        component: () => import('@/pages/store/StoreGoodsReturnsPage.vue'),
        meta: { titleKey: 'storeManager.nav.goodsReturns' },
      },
      // Internal messaging (shared staff page).
      {
        path: 'messages',
        name: 'store-messages',
        component: () => import('@/pages/messages/MessagesPage.vue'),
        meta: { titleKey: 'storeManager.nav.messages' },
      },
      // Shared category vocabularies (inventory, supplier and expense).
      {
        path: 'categories',
        name: 'store-categories',
        component: () => import('@/pages/inventory/CategoryListPage.vue'),
        meta: { titleKey: 'storeManager.nav.categories' },
      },
      // Expense category vocabulary, opened on the expense tab.
      {
        path: 'expense-categories',
        name: 'store-expense-categories',
        component: () => import('@/pages/inventory/CategoryListPage.vue'),
        meta: { titleKey: 'storeManager.nav.expenseCategories' },
      },
      // SI-unit registry shared by items, purchase orders and GRNs.
      {
        path: 'units',
        name: 'store-units',
        component: () => import('@/pages/store/StoreUnitsPage.vue'),
        meta: { titleKey: 'storeManager.nav.siUnits' },
      },
      // Store customer database.
      {
        path: 'customers',
        name: 'store-customers',
        component: () => import('@/pages/store/StoreCustomersPage.vue'),
        meta: { titleKey: 'storeManager.nav.customers' },
      },
      // Date-range sales/inventory/expense reports.
      {
        path: 'reports',
        name: 'store-reports',
        component: () => import('@/pages/store/StoreReportsPage.vue'),
        meta: { titleKey: 'storeManager.nav.reports' },
      },
      // Stock Movement Detail page removed per the panel review — the Stock
      // Ledger (Reports) now carries the movement detail with date/time and
      // reference per row.
      // Store expense tracking.
      {
        path: 'expenses',
        name: 'store-expenses',
        component: () => import('@/pages/store/StoreExpensesPage.vue'),
        meta: { titleKey: 'storeManager.nav.expenses' },
      },
      // Cash register drawer and shift history.
      {
        path: 'cash-register',
        name: 'store-cash-register',
        component: () => import('@/pages/store/StoreCashRegisterPage.vue'),
        meta: { titleKey: 'storeManager.nav.cashRegister' },
      },
      // Discount codes.
      {
        path: 'discounts',
        name: 'store-discounts',
        component: () => import('@/pages/store/StoreDiscountsPage.vue'),
        meta: { titleKey: 'storeManager.nav.discounts' },
      },
      // Stock transfers between locations.
      {
        path: 'transfers',
        name: 'store-transfers',
        component: () => import('@/pages/store/StoreTransfersPage.vue'),
        meta: { titleKey: 'storeManager.nav.transfers' },
      },
      // Physical stock counts.
      {
        path: 'stock-counts',
        name: 'store-stock-counts',
        component: () => import('@/pages/store/StoreStockCountsPage.vue'),
        meta: { titleKey: 'storeManager.nav.stockCounts' },
      },
      // Dedicated low-stock alert list.
      {
        path: 'low-stock',
        name: 'store-low-stock',
        component: () => import('@/pages/store/StoreLowStockPage.vue'),
        meta: { titleKey: 'storeManager.nav.lowStock' },
      },
      // Store, receipt, printer and tax settings.
      {
        path: 'settings',
        name: 'store-settings',
        component: () => import('@/pages/store/StoreSettingsPage.vue'),
        meta: { titleKey: 'storeManager.nav.settings' },
      },
      // Store activity audit log.
      {
        path: 'activity-log',
        name: 'store-activity',
        component: () => import('@/pages/store/StoreActivityLogPage.vue'),
        meta: { titleKey: 'storeManager.nav.activityLog' },
      },
      // Dedicated stock adjustment workbench (client menu group: Inventory).
      {
        path: 'stock-adjust',
        name: 'store-stock-adjust',
        component: () => import('@/pages/store/StoreStockAdjustPage.vue'),
        meta: { titleKey: 'storeManager.nav.stockAdjust' },
      },
      // Flat Back Office launchpad for the master-data screens.
      {
        path: 'back-office',
        name: 'store-back-office',
        component: () => import('@/pages/store/StoreBackOfficePage.vue'),
        meta: { titleKey: 'storeManager.nav.backOffice' },
      },
      // The store manager's own account: personal info and password.
      {
        path: 'profile',
        name: 'store-profile',
        component: () => import('@/pages/profile/ProfilePage.vue'),
        meta: { titleKey: 'storeManager.nav.profile' },
      },
      {
        path: 'user-manual',
        name: 'store-user-manual',
        component: () => import('@/pages/guide/UserManualPage.vue'),
        meta: { titleKey: 'nav.userManual' },
      },
      // The F&B business day close, shared with the cashier/bar panels: the
      // inventory manager closes the same business date, so the store panel
      // mounts the same page inside its own shell.
      {
        path: 'day-close',
        name: 'store-day-close',
        component: () => import('@/pages/cashier/CashierDayClosePage.vue'),
        meta: { titleKey: 'cashier.nav.dayClose' },
      },
    ],
  },
  // Owner-only area: their hotels and per-hotel analytics.
  {
    path: '/owner',
    component: () => import('@/layouts/OwnerLayout.vue'),
    meta: { requiresAuth: true, role: 'owner' },
    children: [
      // Owner dashboard listing their hotels.
      {
        path: '',
        name: 'owner-dashboard',
        component: () => import('@/pages/owner/OwnerDashboard.vue'),
        meta: { ownerFeature: 'owner_dashboard' },
      },
      // Analytics for one owned hotel.
      {
        path: 'hotels/:id',
        name: 'owner-hotel-detail',
        component: () => import('@/pages/owner/OwnerHotelDetail.vue'),
      },
      {
        path: 'marketing',
        name: 'owner-marketing',
        component: () => import('@/pages/owner/OwnerMarketingPage.vue'),
      },
      {
        path: 'marketing/content',
        component: () => import('@/pages/superadmin/marketing/MarketingAdminLayout.vue'),
        redirect: '/owner/marketing/content/pages',
        children: marketingCmsChildren('owner-marketing', false),
      },
      {
        path: 'payment-methods',
        name: 'owner-payment-methods',
        component: () => import('@/pages/settings/HotelSettingsPage.vue'),
        props: { paymentMethodsOnly: true },
        meta: { module: 'owner-payment-methods' },
      },
      // The owner's own account: personal info and password.
      {
        path: 'profile',
        name: 'owner-profile',
        component: () => import('@/pages/owner/ProfilePage.vue'),
      },
      { path: 'booking-requests', name: 'owner-booking-requests', component: () => import('@/pages/owner/OwnerBookingRequestsPage.vue'), meta: { ownerFeature: 'owner_booking_requests' } },
      { path: 'properties', name: 'owner-properties', component: () => import('@/pages/owner/OwnerPropertiesPage.vue'), meta: { ownerFeature: 'owner_listed_properties' } },
      { path: 'subscriptions', name: 'owner-subscriptions', component: () => import('@/pages/owner/OwnerSubscriptionsPage.vue'), meta: { ownerFeature: 'owner_subscriptions' } },
      { path: 'payment-management', name: 'owner-payment-management', component: () => import('@/pages/owner/OwnerPaymentsPage.vue'), meta: { ownerFeature: 'owner_payments_management' } },
      { path: 'plans-pricing', name: 'owner-plans-pricing', component: () => import('@/pages/owner/OwnerPlansPage.vue'), meta: { ownerFeature: 'owner_plans_pricing' } },
      { path: 'roles', name: 'owner-roles', component: () => import('@/pages/owner/OwnerRoleManagementPage.vue'), meta: { ownerFeature: 'owner_role_management' } },
      { path: 'revenue-analytics', name: 'owner-revenue-analytics', component: () => import('@/pages/owner/OwnerRevenueAnalyticsPage.vue'), meta: { ownerFeature: 'owner_revenue_analytics' } },
      { path: 'system-monitoring', name: 'owner-system-monitoring', component: () => import('@/pages/owner/OwnerSystemMonitoringPage.vue'), meta: { ownerFeature: 'owner_system_monitoring' } },
      { path: 'notifications', name: 'owner-notifications', component: () => import('@/pages/owner/OwnerNotificationsPage.vue'), meta: { ownerFeature: 'owner_notifications' } },
      { path: 'audit-logs', name: 'owner-audit-logs', component: () => import('@/pages/owner/OwnerAuditLogsPage.vue'), meta: { ownerFeature: 'owner_audit_logs' } },
      { path: 'platform-settings', name: 'owner-platform-settings', component: () => import('@/pages/owner/OwnerPlatformSettingsPage.vue'), meta: { ownerFeature: 'owner_platform_settings' } },
    ],
  },
  // Any unknown URL falls back to the public home page.
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  // Every navigation starts scrolled to the top of the new page.
  scrollBehavior() {
    return { top: 0 }
  },
})

// After a deploy the old chunk URLs 404; reload once to fetch the new build.
router.onError((error) => {
  const isChunkError =
    /dynamically imported module|Failed to fetch dynamically imported|error loading dynamically/i.test(error?.message || '')

  if (isChunkError && !sessionStorage.getItem('chunk_reload')) {
    sessionStorage.setItem('chunk_reload', '1')
    window.location.reload()
  }
})

// Where each role lands after login and where they get bounced when denied.
//
// Management (hotel_admin / manager / accountant) lands on the operational
// overview, which is the reporting panel they are actually accountable for.
// The front-desk stay view at /app stays available to them through the drawer
// entry labelled "Front desk", because that is still where voiding a
// reservation, editing/voiding room charges and folio operations after checkout
// are driven from. Receptionists and every other role keep their own landing.
export const dashboardMap = {
  superadmin: '/superadmin',
  owner: '/owner',
  hotel_admin: '/app/overview',
  manager: '/app/overview',
  accountant: '/app/overview',
  receptionist: '/app',
  store_manager: '/store-manager',
  procurement_officer: '/store-manager',
  housekeeping: '/app',
  kitchen: '/app/kitchen',
  waiter: '/app/take-order',
  bartender: '/cashier',
  cashier: '/cashier',
  staff: '/app',
}

// The roles that are given the reporting overview as their landing page.
export const MANAGEMENT_ROLES = ['hotel_admin', 'manager', 'accountant']

/**
 * Resolves the page a user should actually land on.
 *
 * `dashboardMap` states the intent, but the overview is a subscription-gated
 * module: a tenant whose negotiated features exclude `overview` is refused
 * entry by the module guard, which then redirects the denied user back to
 * `dashboardMap[role]` — the very page that refused them. Pointing the landing
 * at a gated page therefore loops forever on tenants without the feature, so
 * the overview is only chosen when this user can genuinely open it, and the
 * front-desk board is the fallback.
 *
 * @param {object} authStore - The auth store, used for role and module access.
 * @returns {string} An absolute path into the panel.
 */
export function resolveLanding(authStore) {
  const role = authStore?.user?.user_role
  const preferred = dashboardMap[role]

  if (!preferred) return '/app'
  if (preferred !== '/app/overview') return preferred

  const overview = moduleByKey('overview')

  return overview && authStore?.canAccess?.(overview) ? preferred : '/app'
}

/**
 * Global navigation guard: enforces auth, guest-only pages, role checks and
 * per-module access for the /app panel.
 * @param {object} to - Target route being navigated to.
 * @returns {object|undefined} Redirect location, or nothing to allow the nav.
 */
router.beforeEach(async (to) => {
  const token = sessionStorage.getItem('auth_token')
  const guestToken = sessionStorage.getItem('guest_token')
  const authStore = useAuthStore()

  // Guest portal pages require guest_token.
  if (to.meta.requiresGuestAuth && !guestToken) {
    return { name: 'guest-login' }
  }

  // Unauthenticated users are sent to login, remembering where they came from.
  if (to.meta.requiresAuth && !token) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  // Deactivated pages stay in source control but are unreachable in the UI.
  if (to.meta.deactivated) {
    return authStore.user?.user_role === 'bartender' ? '/cashier' : '/app'
  }

  // Signed-in users can't visit guest-only pages; send them to their dashboard.
  if (to.meta.guest && token) {
    // Role-based redirect takes priority (superadmin, owner always go to their panels).
    if (authStore.user?.user_role && dashboardMap[authStore.user.user_role]) {
      return resolveLanding(authStore)
    }
    // Self-service customers (registered via portal) go to /portal panel.
    if (authStore.user?.tenant?.self_service) return '/portal'
    return { path: '/app' }
  }

  if (token && (to.meta.role || to.meta.module)) {
    // Permissions come from /me, so make sure they are loaded before any
    // role/module check (a fresh login leaves them empty until fetched).
    if (!authStore.user || !authStore.permissions.length) {
      // Fresh page loads reset the store, so the profile is fetched here. A
      // single transient failure (5xx/network) must not log the user out, so
      // retry a few times and only fall back to login on a genuine 401/403.
      let profileFailed = false
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await authStore.fetchProfile()
          profileFailed = false
          break
        } catch (err) {
          profileFailed = true
          if (err?.response?.status === 401 || err?.response?.status === 403 || !authStore.isAuthenticated) break
          await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
        }
      }
      if (profileFailed) {
        if (!authStore.isAuthenticated) return { name: 'login', query: { redirect: to.fullPath } }
        // Session is still valid — allow the page to mount and let its own
        // requests surface any real problem instead of bouncing to login.
        return undefined
      }
    }

    // Role-guarded pages reject the wrong role back to that role's dashboard.
    if (to.meta.role) {
      const allowed = Array.isArray(to.meta.role) ? to.meta.role : [to.meta.role]
      if (!allowed.includes(authStore.user?.user_role)) {
        return resolveLanding(authStore)
      }
    }

    // Owners must pick a hotel from their dashboard before opening a panel.
    if (authStore.user?.user_role === 'owner' && to.path.startsWith('/app')
      && !sessionStorage.getItem('owner_viewing_hotel')) {
      return { path: '/owner' }
    }

    // Owner module feature gating (superadmin-controlled per tenant plan/features).
    if (to.meta.ownerFeature && authStore.user?.user_role === 'owner') {
      try {
        const { ownerApi } = await import('@/api')
        const { setOwnerModules, ownerCan, useOwnerModules } = await import('@/utils/ownerModules')
        const { ownerModulesLoaded } = useOwnerModules()
        if (!ownerModulesLoaded.value) {
          const res = await ownerApi.dashboard()
          setOwnerModules(res.data?.owner_modules || null)
        }
        if (!ownerCan(to.meta.ownerFeature)) {
          return ownerCan('owner_dashboard') ? { path: '/owner' } : { path: '/owner/profile' }
        }
      } catch {
        // fail-open on transient network error
      }
    }

    // Module-guarded pages check the module's role/permission allow-list.
    // Redirects to the resolved landing, not the raw role map: the map can name
    // a feature-gated page this user cannot open, and redirecting there would
    // be denied and bounced straight back.
    const module = to.meta.module ? moduleByKey(to.meta.module) : null
    if (module && !authStore.canAccess(module)) {
      return authStore.isSuperadmin ? '/superadmin' : resolveLanding(authStore)
    }

    // Order takers (waiter/bartender) have no business on the stay-view dashboard —
    // waiters land on the order pad, bartenders on the cashier panel.
    if (to.path === '/app' && ['waiter', 'bartender'].includes(authStore.user?.user_role)) {
      return authStore.user?.user_role === 'bartender' ? '/cashier' : '/app/take-order'
    }

    // Kitchen staff get bounced to their single-click cooking board.
    if (to.path === '/app' && authStore.user?.user_role === 'kitchen') {
      return '/app/kitchen'
    }
  }
})

export default router
