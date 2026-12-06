// Access matrix for the hotel (/app) panel.
//
// Each module lists the roles allowed to see it. An empty `roles` array means
// every signed-in staff member can see it (dashboard, profile). `permission`
// is an optional extra gate: the role must also hold that backend permission.
// `feature` ties the module to a subscription feature key: when the tenant's
// negotiated features are set and a module's feature is missing from that
// list, the module is hidden from the panel entirely.
//
// The coarse "minimum level" model was the reason housekeeping could see F&B
// orders and receptionists could see procurement pages; explicit role lists
// keep each panel to what its staff actually need.
export const MODULES = [
  // Front-desk stay-view board. Everyone who signs in lands somewhere, and
  // management now lands on the overview instead, so management reaches this
  // board as the "Dashboard" entry nested inside the FRONT DESK dropdown (see
  // the management branch of StoreLayout's visibleModules). It stays the place
  // where voiding a reservation, editing/voiding room charges and post-checkout
  // folio work happen, so management keeps it.
  { key: 'dashboard', to: '/app', icon: 'fas fa-gauge-high', labelKey: 'nav.dashboard', roles: ['receptionist', 'housekeeping', 'procurement_officer', 'staff', 'kitchen', 'waiter', 'bartender', 'hotel_admin', 'manager', 'accountant'] },
  // Read-only operational dashboard for management.
  { key: 'overview', to: '/app/overview', icon: 'fas fa-chart-simple', labelKey: 'overview.title', roles: ['hotel_admin', 'manager', 'accountant'], feature: 'overview' },
  // Reservations management.
  { key: 'reservations', to: '/app/reservations', icon: 'fas fa-calendar-check', labelKey: 'nav.reservations', roles: ['hotel_admin', 'manager', 'receptionist'], feature: 'reservations' },
  // Room directory and statuses.
  { key: 'rooms', to: '/app/rooms', icon: 'fas fa-bed', labelKey: 'nav.rooms', roles: ['hotel_admin', 'manager', 'receptionist'], feature: 'rooms' },
  // Guest registry.
  { key: 'guests', to: '/app/guests', icon: 'fas fa-users', labelKey: 'nav.guests', roles: ['hotel_admin', 'manager', 'receptionist'], feature: 'guests' },
  // Payment capture and confirmation.
  { key: 'payments', to: '/app/payments', icon: 'fas fa-money-bill-wave', labelKey: 'nav.payments', roles: ['hotel_admin', 'manager', 'receptionist'], feature: 'payments' },
  // Public booking requisitions inbox.
  { key: 'booking-requisitions', to: '/app/booking-requisitions', icon: 'fas fa-envelope-open-text', labelKey: 'bookingRequisitions.title', roles: ['hotel_admin', 'manager', 'receptionist'], feature: 'booking_requisitions' },
  // Night audit — day close for receptionists.
  { key: 'night-audit', to: '/app/night-audit', icon: 'fas fa-moon', labelKey: 'nav.nightAudit', roles: ['hotel_admin', 'manager', 'receptionist'] },
  // Channel distribution — auto stop-sell and channel logs.
  { key: 'distribution', to: '/app/distribution/channel-logs', icon: 'fas fa-share-nodes', labelKey: 'nav.distribution', roles: ['hotel_admin', 'manager', 'receptionist'] },
  // Activity log report — daily/weekly/monthly staff activity.
  { key: 'activity-log-report', to: '/app/activity-log-report', icon: 'fas fa-clock-rotate-left', labelKey: 'nav.activityLogReport', roles: ['hotel_admin', 'manager', 'receptionist'] },
  // Housekeeping task board.
  { key: 'housekeeping', to: '/app/housekeeping', icon: 'fas fa-broom', labelKey: 'nav.housekeeping', roles: ['hotel_admin', 'manager', 'housekeeping'], feature: 'housekeeping' },
  // Food & beverage order queue for the service teams. The kitchen works from
  // its Kitchen Board instead, and the waiter's Restaurant & Bar section is
  // Take Order + Issue Reports only (see the panel review).
  { key: 'orders', to: '/app/orders', icon: 'fas fa-utensils', labelKey: 'nav.orders', roles: ['hotel_admin', 'manager', 'bartender', 'staff'], feature: 'orders' },
  // Single-click kitchen board for the cooks. Managers and admins are on it
  // too: a chef's account is often a manager account, and being unable to see
  // the pass because of a role mismatch is not a useful restriction.
  { key: 'kitchen-board', to: '/app/kitchen', icon: 'fas fa-fire-burner', labelKey: 'nav.kitchenBoard', roles: ['kitchen', 'hotel_admin', 'manager'], feature: 'orders' },
  // Touch-POS order pad (restaurant/bar toggle) for the service teams. Not part
  // of the kitchen panel (see the panel review).
  { key: 'take-order', to: '/app/take-order', icon: 'fas fa-cash-register', labelKey: 'nav.takeOrder', roles: ['hotel_admin', 'manager', 'waiter', 'bartender', 'staff'], feature: 'orders' },
  // Staff issue reporting, open to everyone.
  { key: 'issue-reports', to: '/app/issue-reports', icon: 'fas fa-flag', labelKey: 'nav.issueReports', roles: [], feature: 'issue_reports' },
  // Staff messaging/calls, open to everyone.
  { key: 'messages', to: '/app/messages', icon: 'fas fa-comments', labelKey: 'nav.messages', roles: [], feature: 'messages' },
  // Ephemeral staff statuses, open to everyone.
  { key: 'statuses', to: '/app/statuses', icon: 'fas fa-circle-dot', labelKey: 'nav.statuses', roles: [], feature: 'statuses' },
  // Menu item management. Not part of the kitchen panel (see the panel review).
  // Cashiers and bartenders run a till on their own department and maintain the
  // menu from here, so they reach this page alongside the back-office roles.
  { key: 'menu', to: '/app/menu', icon: 'fas fa-book-open', labelKey: 'nav.menu', roles: ['hotel_admin', 'manager', 'cashier', 'bartender'], feature: 'menu' },
  // Who changed the menu, and when. Same roles as the menu above on purpose: the
  // trail is only useful to the people who can change the menu, and duplicating
  // that list is the only thing to keep in step.
  { key: 'menu-activity', to: '/app/menu/activity', icon: 'fas fa-clock-rotate-left', labelKey: 'nav.menuActivity', roles: ['hotel_admin', 'manager', 'cashier', 'bartender'], feature: 'menu' },
  // POS outlets (restaurant/bar) cashiers work from.
  { key: 'outlets', to: '/app/outlets', icon: 'fas fa-store', labelKey: 'nav.outlets', roles: ['hotel_admin', 'manager'] },
  // Till printer connection for direct thermal printing. The accountant is in
  // too: management panels mirror everything the cashier does.
  { key: 'printer', to: '/app/printer', icon: 'fas fa-print', labelKey: 'nav.printer', roles: ['hotel_admin', 'manager', 'accountant'] },
  // Laundry orders; additionally gated by the manage_laundry permission.
  { key: 'laundry', to: '/app/laundry', icon: 'fas fa-jug-detergent', labelKey: 'laundry.title', roles: ['hotel_admin', 'manager', 'housekeeping'], permission: 'manage_laundry', feature: 'laundry' },
  // Guest fun-game activities.
  { key: 'fun-games', to: '/app/fun-games', icon: 'fas fa-gamepad', labelKey: 'funGames.title', roles: ['hotel_admin', 'manager', 'housekeeping'], feature: 'fun_games' },
  // Inventory stock management.
  { key: 'inventory', to: '/app/inventory', icon: 'fas fa-boxes-stacked', labelKey: 'nav.inventory', roles: ['hotel_admin', 'manager', 'procurement_officer'], feature: 'inventory' },
  // Inventory departments.
  { key: 'departments', to: '/app/departments', icon: 'fas fa-building', labelKey: 'nav.departments', roles: ['hotel_admin', 'manager', 'procurement_officer'], feature: 'inventory' },
  // Single-source category vocabularies (inventory/supplier/expense).
  { key: 'categories', to: '/app/categories', icon: 'fas fa-tags', labelKey: 'nav.categories', roles: ['hotel_admin', 'manager', 'procurement_officer'], feature: 'inventory' },
  // Supplier records.
  { key: 'suppliers', to: '/app/suppliers', icon: 'fas fa-truck', labelKey: 'nav.suppliers', roles: ['hotel_admin', 'manager', 'procurement_officer'], feature: 'suppliers' },
  // Store requisitions — department-scoped. Visible to every staff panel
  // except waiters: a waiter's requests are ordered through the cashier or
  // bartender, so the order-taker panel does not need its own requisitions.
  { key: 'requisitions', to: '/app/requisitions', icon: 'fas fa-file-signature', labelKey: 'nav.requisitions', roles: ['hotel_admin', 'manager', 'accountant', 'receptionist', 'procurement_officer', 'housekeeping', 'kitchen', 'bartender', 'staff'] },
  // Purchase requisitions submitted to procurement.
  { key: 'purchase-requisitions', to: '/app/purchase-requisitions', icon: 'fas fa-file-signature', labelKey: 'nav.purchaseRequisitions', roles: ['hotel_admin', 'manager', 'procurement_officer'], feature: 'requisitions' },
  // Purchase orders (accountant can view/approve payments side).
  { key: 'purchase-orders', to: '/app/purchase-orders', icon: 'fas fa-file-invoice', labelKey: 'nav.purchaseOrders', roles: ['hotel_admin', 'manager', 'accountant', 'procurement_officer'], feature: 'purchase_orders' },
  // Goods received notes.
  { key: 'goods-received', to: '/app/goods-received', icon: 'fas fa-clipboard-check', labelKey: 'nav.goodsReceived', roles: ['hotel_admin', 'manager', 'procurement_officer'], feature: 'goods_received' },
  // Staff/user management.
  { key: 'staff', to: '/app/staff', icon: 'fas fa-user-tie', labelKey: 'nav.staff', roles: ['hotel_admin', 'manager'], feature: 'staff' },
  // Business reporting (the classic PMS report browser).
  { key: 'reports', to: '/app/reports', icon: 'fas fa-chart-pie', labelKey: 'nav.reportBrowser', roles: ['hotel_admin', 'manager', 'receptionist', 'bartender'], feature: 'reports' },
  // Department-scoped F&B report for floor staff, cashiers and bartenders. The
  // accountant is in too: management panels mirror everything the cashier does.
  { key: 'staff-reports', to: '/app/staff-reports', icon: 'fas fa-chart-simple', labelKey: 'nav.staffReports', roles: ['hotel_admin', 'manager', 'accountant', 'waiter', 'bartender', 'staff'] },
  // Food & beverage POS report browser (iPOS-style catalogue: menu item sales,
  // back office, inventory, audit...). Seen by every staff panel except the
  // waiter (orders through Take Order) and the kitchen (cooks from the Kitchen
  // Board); those two work from their own dashboards and never need reporting.
  { key: 'pos-reports', to: '/app/pos-report-browser', icon: 'fas fa-utensils', labelKey: 'nav.posReports', roles: ['hotel_admin', 'manager', 'accountant', 'receptionist', 'procurement_officer', 'housekeeping', 'bartender', 'staff'], feature: 'reports' },
  // Accounting reports.
  { key: 'accounting', to: '/app/accounting', icon: 'fas fa-scale-balanced', labelKey: 'accounting.title', roles: ['hotel_admin', 'manager', 'accountant'], feature: 'accounting' },
  // Back Office — the management settings browser (the EZEE-style "Switch to
  // Back"): hotel identity, rates, time zone, printer, payment settings, LIPA /
  // bank accounts, departments and categories. Management panel review.
  { key: 'back-office', to: '/app/back-office', icon: 'fas fa-briefcase', labelKey: 'backOffice.title', roles: ['hotel_admin', 'manager', 'accountant'] },
  // Personal profile, visible to all staff.
  { key: 'profile', to: '/app/profile', icon: 'fas fa-user-circle', labelKey: 'nav.profile', roles: [], feature: 'profile' },
  // Booking.com channel manager integration.
  { key: 'integrations/booking-com', to: '/app/integrations/booking-com', icon: 'fas fa-plug', labelKey: 'nav.bookingCom', roles: ['hotel_admin', 'manager'] },
  // QuickBooks Online accounting integration.
  // Manager review: connectivity + functionality belong to the ACCOUNTANT panel
  // only, so these are no longer offered on the manager/administration panel.
  { key: 'integrations/quickbooks', to: '/app/integrations/quickbooks', icon: 'fas fa-calculator', labelKey: 'nav.quickbooks', roles: ['accountant'] },
  // Xero accounting integration. Accountant-only, per the same review item.
  { key: 'integrations/xero', to: '/app/integrations/xero', icon: 'fas fa-chart-line', labelKey: 'nav.xero', roles: ['accountant'] },
  // The hotel's own registered business details — name, address, tax IDs and
  // payment accounts. These print on invoices, receipts and every export, so the
  // manager needs one place to change them.
  { key: 'hotel-settings', to: '/app/settings/hotel', icon: 'fas fa-building-circle-check', labelKey: 'hotelSettings.title', roles: ['hotel_admin', 'manager', 'accountant', 'receptionist'] },
  { key: 'hotel-marketing', to: '/app/marketing', icon: 'fas fa-bullhorn', labelKey: 'hotelMarketing.title', roles: ['hotel_admin', 'manager'] },
  // Computers/terminals trusted to sign in with a 4-digit PIN — admins
  // revoke any they no longer recognise (security review item).
  { key: 'trusted-devices', to: '/app/settings/trusted-devices', icon: 'fas fa-mobile-screen-button', labelKey: 'nav.trustedDevices', roles: ['hotel_admin', 'manager'] },
  // Check-in override approvals.
  { key: 'overrides', to: '/app/overrides', icon: 'fas fa-user-shield', labelKey: 'nav.overrideApprovals', roles: ['hotel_admin', 'manager', 'receptionist'] },
  // Bulk data import (CSV) — administrators only, since commits write records.
  { key: 'imports', to: '/app/import', icon: 'fas fa-file-import', labelKey: 'nav.importData', roles: ['hotel_admin'] },
  // POS manager screens shared with the cashier panel (Product Library and
  // Shift Manager) surfaced in the Restaurant & Bar Manager sub. The accountant
  // is included: management panels mirror the cashier's tools.
  { key: 'item-lookup', to: '/app/pos/item-lookup', icon: 'fas fa-magnifying-glass', labelKey: 'nav.itemLookup', roles: ['hotel_admin', 'manager', 'accountant'] },
  { key: 'pos-sales', to: '/app/pos/sales', icon: 'fas fa-receipt', labelKey: 'cashier.nav.sales', roles: ['hotel_admin', 'manager', 'accountant'] },
  { key: 'shift', to: '/app/pos/shift', icon: 'fas fa-user-clock', labelKey: 'nav.shiftManager', roles: ['hotel_admin', 'manager', 'accountant'] },
  // Store management screens shared with the store-manager panel, surfaced in
  // the Inventory & Procurement accordion (Dashboard, Expenses, Cash Register,
  // Reports, Physical Stock, Stock Adjustment, Back Office).
  { key: 'store-dashboard', to: '/app/store/dashboard', icon: 'fas fa-chart-simple', labelKey: 'nav.storeDashboard', roles: ['hotel_admin', 'manager', 'accountant'] },
  { key: 'store-reports', to: '/app/store/reports', icon: 'fas fa-chart-pie', labelKey: 'nav.storeReports', roles: ['hotel_admin', 'manager', 'accountant'] },
  { key: 'store-expenses', to: '/app/store/expenses', icon: 'fas fa-money-bill-wave', labelKey: 'nav.expenses', roles: ['hotel_admin', 'manager', 'accountant'] },
  { key: 'store-cash-register', to: '/app/store/cash-register', icon: 'fas fa-vault', labelKey: 'nav.cashRegister', roles: ['hotel_admin', 'manager', 'accountant'] },
  { key: 'stock-counts', to: '/app/store/stock-counts', icon: 'fas fa-clipboard-list', labelKey: 'nav.physicalStock', roles: ['hotel_admin', 'manager'] },
  { key: 'stock-adjust', to: '/app/store/stock-adjust', icon: 'fas fa-sliders', labelKey: 'nav.stockAdjust', roles: ['hotel_admin', 'manager'] },
  { key: 'store-low-stock', to: '/app/store/low-stock', icon: 'fas fa-triangle-exclamation', labelKey: 'storeManager.nav.lowStock', roles: ['hotel_admin', 'manager', 'accountant'] },
  { key: 'store-settings', to: '/app/store/settings', icon: 'fas fa-briefcase', labelKey: 'nav.backOffice', roles: ['hotel_admin', 'manager'] },
]

export const OWNER_MODULES = [
  { key: 'owner-payment-methods', to: '/owner/payment-methods', icon: 'fas fa-credit-card', labelKey: 'hotelSettings.paymentSection', roles: ['hotel_admin'] },
]

/**
 * Looks up a module config by its key.
 * @param {string} key - Module key, e.g. 'reservations'.
 * @returns {object|undefined} The matching module config.
 */
export function moduleByKey(key) {
  return [...MODULES, ...OWNER_MODULES].find((m) => m.key === key)
}

/**
 * Looks up a module config by its route path.
 * @param {string} path - Route path, e.g. '/app/reservations'.
 * @returns {object|undefined} The matching module config.
 */
export function moduleByPath(path) {
  return [...MODULES, ...OWNER_MODULES].find((m) => m.to === path)
}
