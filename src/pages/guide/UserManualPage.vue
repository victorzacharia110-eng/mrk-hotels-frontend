<template>
  <div class="manual-page container" ref="manualRoot">
    <div class="manual-head no-print">
      <div>
        <h1><i class="fas fa-book-open" aria-hidden="true"></i> {{ $t('userManual.title') }}</h1>
        <p class="muted"><span v-if="hotelName">{{ hotelName }} — </span>{{ $t('userManual.subtitle') }}</p>
        <p class="muted manual-note-inline">{{ $t('userManual.screenshotNote') }}</p>
      </div>
      <div class="manual-actions">
        <button class="manual-btn" @click="printManual"><i class="fas fa-print"></i> {{ $t('userManual.printPdf') }}</button>
      </div>
    </div>

    <div class="manual-layout">
      <aside class="manual-toc no-print">
        <div class="toc-title"><i class="fas fa-list"></i> {{ $t('userManual.contents') }}</div>
        <input v-model="q" class="toc-search" type="search" :placeholder="$t('common.search')" />
        <a v-for="s in filteredSections" :key="s.id" class="toc-link" :href="`#${s.id}`" @click.prevent="scrollTo(s.id)">
          {{ s.title }}
        </a>
      </aside>

      <main class="manual-content" id="manual-content">
        <div class="manual-cover print-only">
          <div class="cover-brand" v-if="hotelName">{{ hotelName }}</div>
          <h2>{{ $t('userManual.title') }}</h2>
          <p>{{ $t('userManual.subtitle') }}</p>
          <p class="cover-date">{{ $t('userManual.generatedOn') }}: {{ today }}</p>
        </div>

        <section v-for="s in filteredSections" :key="s.id" :id="s.id" class="manual-section">
          <h2>{{ s.title }}</h2>
          <ManualBody :body="s.body" />
        </section>
      </main>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, defineComponent, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'

const { t, locale } = useI18n()
const authStore = useAuthStore()
const q = ref('')
const manualRoot = ref(null)

const hotelName = computed(() => authStore.user?.tenant?.name || authStore.user?.hotel_name || authStore.user?.business_name || '')
const today = computed(() => new Intl.DateTimeFormat(locale.value || 'en', { dateStyle: 'long' }).format(new Date()))

const sections = [
{ id: `s-2`, title: `Search Bar`, body: `**Purpose:** Helps you find information quickly without scrolling through the whole list.

**How to use:**
1. Open the page/list you want to search (for example bookings, guests, rooms, orders, or reports).
2. Click inside the **Search** box.
3. Type what you are looking for (guest name, room number, booking reference, phone number, item name, etc.).
4. The list will show matching results.
5. Clear the search text to see the full list again.

**Expected result:** The system shows only records that match what you typed.

---` },
{ id: `s-3`, title: `How to Sign In (All Staff)`, body: `![Login screen](./user-manual/screens/login.png)

**Purpose:** Sign in to your assigned panel.

**Steps:**
1. Open the the hotel system system link in your browser.
2. On the login page, enter your **Email**.
3. Enter your **Password**.
4. Enter the **Property code** (hotel code) if asked.
5. If this is your own trusted device, keep **Trust this device** selected when shown.
6. Click **Sign In**.
7. If the system asks for a verification code, enter the code sent to you and confirm.

**Expected result:** You are signed in and taken to your role’s dashboard/panel.

---` },
{ id: `s-4`, title: `How to Use a Shared Computer (Many Staff on One Device)`, body: `**Purpose:** Make sign-in faster on a hotel computer used by many staff.

**How it works:**
- After a staff member signs in once on that computer, the system remembers their account on that device.
- Next time, the staff member can select their saved account and type only the password.

**Steps:**
1. Open the login page.
2. Look at the **Accounts used on this device** section.
3. Use the search box to find your account, or click your email from the list.
4. Confirm your email/property code is filled.
5. Type your **Password** only.
6. Click **Sign In**.

**To use a different/new account:**
1. Click **Add account**.
2. Enter the new staff email, password, and property code.
3. Sign in normally.

**Expected result:** The selected account details are filled in and the staff member signs in by entering the password.

---` },
{ id: `s-5`, title: `How to Change Your Password / PIN`, body: `**Purpose:** Keep your account secure.

**Steps:**
1. Sign in.
2. Open **Profile** from the menu.
3. Find the password/PIN section.
4. Enter the current password/PIN and the new password/PIN.
5. Click **Save/Update**.

**Expected result:** Your password/PIN is updated.

---` },
{ id: `s-6`, title: `Front Desk / Stay View Panel`, body: `![Front Desk Stay View](./user-manual/screens/frontdesk-stayview.png)

**Purpose:** This is the main screen for reception/front desk work. It shows room status, bookings, guest bills, and quick actions.

**What you can do here:**
- View room availability and room status.
- Create a new booking or walk-in.
- Open guest billing/folio.
- Check in, check out, amend, move room, cancel, or mark no-show.
- Add payments, charges, discounts, adjustments, and invoices.

![Stay View / Front Desk](./user-manual/user-manual-p1-1-IM14.jpg)

**Expected result:** Front desk staff can manage daily guest stay and billing from one screen.

---` },
{ id: `s-7`, title: `How to Add a Reservation`, body: `There are two options: **Option A** and **Option B**.

### Option A — Use the New Booking button

1. Open the **Stay View / Front Desk** screen.
2. Click the **NEW BOOKING** button.

![New Booking button](./user-manual/user-manual-p1-1-IM14.jpg)

3. The booking form will open.
4. Fill in the guest and booking details (guest name, phone/email if available, arrival date, departure date, room type/room, number of guests, rate/price, and any notes).
5. Check that the dates and room are correct.
6. Click **RESERVATION** (or **Save/Book**) to save the booking.

**Expected result:** The reservation is saved and the room booking appears on the calendar/stay view.

### Option B — Select date and room from the calendar

1. Open the **Stay View / Front Desk** calendar.
2. Select the **date** and **room number** based on the preferred room type.
3. Click the selected room/date cell.

![Select room and date](./user-manual/user-manual-p1-2-IM15.jpg)

4. A small booking option will appear (for example: **New booking for 26 Nov on Room 117**). Click it.

![New booking option](./user-manual/user-manual-p1-2-IM15.jpg)

5. This opens the **NEW BOOKING** page/form.

![New booking form](./user-manual/user-manual-p2-3-IM18.jpg)

6. Fill in all necessary information (guest details, stay dates, room, rate, and payment/notes where needed).
7. Click **RESERVATION** to save booking details.

![Save reservation](./user-manual/user-manual-p2-4-IM19.jpg)

**Expected result:** The booking is set and the system generates/displays a billing page for the guest.

### Open the guest billing page

1. After booking, find the guest/reservation on Stay View.
2. Click the **guest name**.
3. The guest billing/folio page opens.

![Guest billing page](./user-manual/user-manual-p3-5-IM22.jpg)

**Expected result:** You can see room charges, payments, balance, and available bill actions.

---` },
{ id: `s-8`, title: `How Walk In Works`, body: `**Purpose:** Use Walk In when the guest arrives without a previous reservation and needs to check in now.

**Steps:**
1. Open **Stay View / Front Desk**.
2. Click **New Booking** (or **Walk In**).
3. Choose **Walk In** as the booking type (if shown).
4. Select an available room for today.
5. Enter guest details (name is required; add phone/email/ID if available).
6. Confirm arrival date is today and set the departure date.
7. Confirm room rate/price.
8. Add advance payment if the guest pays now (optional, based on hotel policy).
9. Click **Check In / Save**.

**Expected result:** The guest is checked in immediately, the room status changes to occupied/checked-in, and a billing/folio page is created.

---` },
{ id: `s-9`, title: `How to Perform Group Booking`, body: `**Purpose:** Use Group Booking when one booking includes several rooms/guests.

**Steps:**
1. Open **Stay View / Front Desk**.
2. Click **New Booking**.
3. Select **Group** booking type.
4. Enter group/main guest details (group name or main guest name, contact details).
5. Set arrival and departure dates.
6. Click **Select Rooms** and tick the rooms needed for the group.
7. For each room, confirm guest name/details and rate (if required).
8. Choose the primary room if the system asks.
9. Add payment/deposit if needed.
10. Click **Save / Reservation**.

**Expected result:** The group booking is created with all selected rooms. Each room/guest appears under the same group, and balances/folios can be managed from the booking.

---` },
{ id: `s-10`, title: `How to Cancel Reservation`, body: `**Purpose:** Cancel a booking that will no longer happen.

**Steps:**
1. Open **Stay View / Front Desk**.
2. Find the reservation (use the Search bar or calendar).
3. Click the guest name/booking to open details.
4. Click **Cancel Booking**.
5. Confirm the cancellation when asked.

**Expected result:** The reservation status becomes cancelled and the room becomes available (based on system rules).

---` },
{ id: `s-11`, title: `How to Set Reservation to No Show`, body: `**Purpose:** Mark a guest who did not arrive.

**Steps:**
1. Open **Stay View / Front Desk**.
2. Find the reservation for the guest who did not arrive.
3. Open the reservation details.
4. Click **No Show** (or change status to No Show).
5. Confirm the action.

**Expected result:** The reservation is marked as **No Show** and the room is released according to hotel policy.

---` },
{ id: `s-12`, title: `How to Move Guest to Another Room`, body: `**Purpose:** Move a guest from one room to another room.

**Steps:**
1. Open the guest’s booking/folio from **Stay View**.
2. Click **Amend / Room Move** (or the room change option).
3. Select the new room.
4. If it is a group booking, select the correct guest/room to move.
5. Check the dates/rate if the system shows them.
6. Click **Save / Update**.

**Expected result:** The guest is moved to the new room. The old room is freed and the guest’s bill stays on the correct folio.

---` },
{ id: `s-13`, title: `How to Settle Bills`, body: `**Purpose:** Record payment and close the guest balance.

**Steps:**
1. Open the guest billing/folio page.
2. Check the **Balance Due**.
3. Click **Add Payment** / **Settle**.
4. Enter the amount being paid.
5. Select payment method (Cash, Card, Mobile Money, Bank, etc.).
6. Add reference/notes if required (for example bank/mobile reference).
7. Click **Save / Confirm Payment**.

**Expected result:** Payment is recorded, balance reduces, and the bill is settled when balance reaches zero.

---` },
{ id: `s-14`, title: `How to Post Bill to Creditors`, body: `**Purpose:** Move an unpaid bill to a creditor/company account instead of collecting cash now.

**Steps:**
1. Open the guest billing/folio page.
2. Confirm the amount to post.
3. Click **Post to Creditors** (or creditor/city ledger option).
4. Select the correct creditor/company account.
5. Add reference/notes if needed.
6. Confirm the action.

**Expected result:** The bill is posted to the selected creditor account and removed from normal guest cash settlement.

---` },
{ id: `s-15`, title: `How to Settle Creditors Bill`, body: `**Purpose:** Record payment received from a creditor/company.

**Steps:**
1. Open **Creditors / Accounts / Debtors** (depending on your menu).
2. Find the creditor account (use Search bar).
3. Open the creditor statement/details.
4. Click **Receive Payment / Settle**.
5. Enter amount, payment method, date, and reference.
6. Click **Save / Confirm**.

**Expected result:** The creditor balance is reduced and the payment is recorded.

---` },
{ id: `s-16`, title: `How to Send an Invoice Through Email`, body: `**Purpose:** Send the guest invoice to an email address.

**Steps:**
1. Open the guest billing/folio page.
2. Confirm the guest has a correct email address.
3. Click **Send Invoice**.
4. Choose **Email** (or SMS + Email if needed).
5. Confirm/send.

**Expected result:** The invoice is sent to the guest’s email address.

---` },
{ id: `s-17`, title: `How to Do Adjustment`, body: `**Purpose:** Correct a bill by adding or reducing an amount (based on permission/policy).

**Steps:**
1. Open the guest billing/folio page.
2. Click **Adjustment**.
3. Enter the adjustment amount.
4. Enter a clear reason (required).
5. Confirm whether it increases or reduces the balance (as shown by the system).
6. Click **Save / Post Adjustment**.

**Expected result:** The folio balance is updated and the adjustment appears in the bill history.

---` },
{ id: `s-18`, title: `How to Split Bill`, body: `**Purpose:** Separate charges so different items/amounts can be paid differently.

**Steps:**
1. Open the guest billing/folio page.
2. Click **Split Bill / Split Folio**.
3. Select the charges/items or amount to move.
4. Choose where to move them (new folio/split bill).
5. Confirm the split.

**Expected result:** Charges are separated into different bills/folios for easier payment.

---` },
{ id: `s-19`, title: `How to Transfer Bills to Another Room Guest`, body: `**Purpose:** Move selected charges from one guest/room folio to another.

**Steps:**
1. Open the guest billing/folio page with the charges.
2. Click **Transfer** / **Transfer Folio**.
3. Select the charge(s) to transfer.
4. Choose the destination room/guest folio.
5. Confirm the transfer.

**Expected result:** The selected charges move to the other guest’s bill, and both balances update.

---` },
{ id: `s-20`, title: `How to Add Extra Charges`, body: `**Purpose:** Add charges like drinks, laundry, damages, transport, or other services to the room bill.

**Steps:**
1. Open the guest billing/folio page.
2. Click **Add Charge / Extra Charge / Room Charge**.
3. Select charge type/service.
4. Enter amount and description.
5. Click **Save / Post Charge**.

**Expected result:** The extra charge appears on the guest bill and the balance increases.

---` },
{ id: `s-21`, title: `How to Add Inclusion`, body: `**Purpose:** Record an included item/service on the bill for reference (as configured by hotel policy).

**Steps:**
1. Open the guest billing/folio page.
2. Click **Inclusion**.
3. Select/enter the included item.
4. Enter amount/details if required.
5. Click **Save / Record Inclusion**.

**Expected result:** The inclusion is recorded on the bill/folio as an included item.

---` },
{ id: `s-22`, title: `How to Apply Discount`, body: `**Purpose:** Reduce the bill by an approved discount.

**Steps:**
1. Open the guest billing/folio page.
2. Click **Apply Discount**.
3. Enter discount amount or percentage (as available).
4. Enter reason/approval note if required.
5. Click **Save / Apply**.

**Expected result:** The discount is applied and the total balance is reduced.

---` },
{ id: `s-23`, title: `How to Add Payment`, body: `![Payments](./user-manual/screens/payments.png)

![Cashiering](./user-manual/screens/cashiering.png)

**Purpose:** Record money received from the guest.

**Steps:**
1. Open the guest billing/folio page.
2. Click **Add Payment**.
3. Enter payment amount.
4. Select payment method (Cash, Card, Mobile Money, Bank, etc.).
5. Enter reference number when required (especially for bank/mobile payments).
6. Add note if needed.
7. Click **Save / Confirm**.

**Expected result:** The payment is saved and appears in payment history; the balance due updates.

---` },
{ id: `s-24`, title: `Reservations, Rooms, Guests and Booking Requisitions`, body: `### Reservations page

![Reservations list](./user-manual/screens/reservations.png)
**Purpose:** View and manage all reservations in a list.

**Steps:**
1. Open **Reservations** from the menu.
2. Use **Search** or filters to find a reservation.
3. Click a reservation to view details.
4. Use available actions (edit, cancel, check-in, etc.) based on your role.

**Expected result:** You can find and manage reservations quickly.

### Rooms page

![Rooms](./user-manual/screens/rooms.png)
**Purpose:** View room list and room status.

**Steps:**
1. Open **Rooms**.
2. Check room number, type, and status.
3. Use Search/filter if needed.

**Expected result:** You can see which rooms are available, occupied, dirty, or blocked.

### Guests page

![Guests](./user-manual/screens/guests.png)
**Purpose:** View guest records.

**Steps:**
1. Open **Guests**.
2. Search guest by name, phone, or email.
3. Open the guest record to view details.

**Expected result:** Guest information is available for front desk use.

### Booking Requisitions

![Booking Requisitions](./user-manual/screens/booking-requisitions.png)
**Purpose:** Review booking requests coming from online/public booking channels.

**Steps:**
1. Open **Booking Requisitions**.
2. Review new requests.
3. Open a request to confirm details.
4. Approve/process or reject according to hotel procedure.

**Expected result:** Online booking requests are handled from one place.

---` },
{ id: `s-25`, title: `Night Audit / Day Close (Reception)`, body: `![Night Audit](./user-manual/screens/night-audit.png)

**Purpose:** Close the business day and review daily totals.

**Steps:**
1. Open **Night Audit**.
2. Confirm the business date.
3. Review totals (rooms, payments, balances, etc.).
4. Fix any pending issues shown by the system.
5. Click **Close Day / Run Night Audit** when ready.
6. Check Night Audit logs/transactions if needed.

**Expected result:** The day is closed and reports move to the next business date.

---` },
{ id: `s-26`, title: `Housekeeping Panel`, body: `![Housekeeping](./user-manual/screens/housekeeping.png)

**Purpose:** Manage room cleaning and housekeeping tasks.

**Steps:**
1. Open **Housekeeping**.
2. View rooms/tasks that need cleaning.
3. Open a task or room.
4. Update status (for example Dirty, Cleaning, Clean/Ready).
5. Assign task to staff if your role allows.
6. Save/update.

**Expected result:** Room housekeeping status is updated for front desk and management.

---` },
{ id: `s-27`, title: `Laundry and Fun Games`, body: `### Laundry

![Laundry](./user-manual/screens/laundry.png)
**Purpose:** Record and track guest laundry orders.

**Steps:**
1. Open **Laundry**.
2. Click **New/Add Order**.
3. Select guest/room and laundry items.
4. Enter quantities/prices.
5. Save the order.
6. Update status when processing/delivered.

**Expected result:** Laundry order is recorded and can be charged/tracked.

### Fun Games

![Fun Games](./user-manual/screens/fun-games.png)
**Purpose:** Record guest fun/game activities and charges.

**Steps:**
1. Open **Fun Games**.
2. Add a new activity/order.
3. Select guest/room and activity.
4. Enter amount/quantity.
5. Save.

**Expected result:** Activity is recorded and available for billing/reporting.

---` },
{ id: `s-28`, title: `Kitchen Board Panel`, body: `![Kitchen Board](./user-manual/screens/kitchen-board.png)

**Purpose:** Help kitchen staff see and prepare food orders.

**Steps:**
1. Open **Kitchen Board**.
2. View incoming/pending orders.
3. Open an order to see items and notes.
4. Start preparing the order.
5. Mark order/items as ready/completed when done.

**Expected result:** Kitchen and service staff can track order progress clearly.

---` },
{ id: `s-29`, title: `Take Order / Order Taker Panel`, body: `![Take Order](./user-manual/screens/take-order.png)

**Purpose:** Create food/drink orders for guests.

**Steps:**
1. Open **Take Order**.
2. Select order type (Dine In / Room / Takeaway as available).
3. Select table/room/guest.
4. Add menu items and quantities.
5. Add notes (for example no sugar, extra spicy) if needed.
6. Submit/send order.

**Expected result:** Order is sent to kitchen/bar and appears in order lists.

---` },
{ id: `s-30`, title: `POS Cashier / Bartender Panel`, body: `![POS Shift](./user-manual/screens/pos-shift.png)

![POS Dine In](./user-manual/screens/pos-dine-in.png)

![POS Take Away](./user-manual/screens/pos-take-away.png)

**Purpose:** Handle POS sales, bills, payments, and daily cashier operations.

### Start shift / open cash
1. Open **Cashier** panel.
2. Select the correct outlet/counter if asked.
3. Open shift/cash register and enter opening cash.

### Create and settle order
1. Open **Dine In**, **Take Away**, **Room Service**, **Delivery**, or **No Charge**.
2. Add items to the order.
3. Confirm quantity and price.
4. Click **Settle/Pay**.
5. Select payment method and confirm.

### Order summary and reprint

![POS Order Summary](./user-manual/screens/pos-order-summary.png)
1. Open **Order Summary**.
2. Find the order.
3. View, reprint receipt/KOT, or complete allowed actions.

### Other POS pages

![POS Day Close](./user-manual/screens/pos-day-close.png)

![POS Sales](./user-manual/screens/pos-sales.png)
- **Sales**: view sales records.
- **Item Lookup / Ingredients**: check items and stock-related details.
- **Shift Manager**: manage shift actions.
- **Day Close**: close cashier/POS day when required.
- **Printer**: check printer setup (if assigned).

**Expected result:** POS orders are recorded, payments collected, and receipts printed when needed.

---` },
{ id: `s-31`, title: `Store / Procurement / Inventory Panel`, body: `**Purpose:** Manage stock, purchases, suppliers, and store records.

### Inventory / Items

![Inventory](./user-manual/screens/inventory.png)
1. Open **Inventory** or **Items**.
2. Search item.
3. Add/edit item details.
4. Check stock quantity.

### Suppliers

![Suppliers](./user-manual/screens/suppliers.png)
1. Open **Suppliers**.
2. Add or update supplier details.

### Requisitions and Purchase Orders

![Requisitions](./user-manual/screens/requisitions.png)

![Purchase Requisitions](./user-manual/screens/purchase-requisitions.png)

![Purchase Orders](./user-manual/screens/purchase-orders.png)

![Goods Received](./user-manual/screens/goods-received.png)
1. Open **Requisitions**.
2. Create a requisition for needed items.
3. Submit for approval.
4. Procurement creates/approves **Purchase Order**.
5. Receive goods using **Goods Received**.

### Stock movement
1. Open **Transfers**, **Stock Counts**, **Stock Adjust**, or **Low Stock**.
2. Select item/location.
3. Enter quantity and reason.
4. Save/confirm.

### Expenses and cash
1. Open **Expenses** or **Cash Register**.
2. Record expense/cash movement.
3. Save.

**Expected result:** Stock and purchasing records stay accurate.

---` },
{ id: `s-32`, title: `Reports`, body: `![Orders](./user-manual/screens/orders.png)

![Reports](./user-manual/screens/reports.png)

![POS Reports](./user-manual/screens/pos-reports.png)

**Purpose:** View business and operations reports.

**Steps:**
1. Open **Reports** / **POS Reports** / **Store Reports** (based on your role).
2. Select date range and filters.
3. Click **Run/Load** if needed.
4. Review table/chart.
5. Use **Print** or **Export** if available.

**Expected result:** You can review performance and print/share reports.

---` },
{ id: `s-33`, title: `Messages, Issue Reports and Statuses`, body: `### Messages

![Messages](./user-manual/screens/messages.png)
1. Open **Messages**.
2. Select a staff member/group.
3. Type and send message.

### Issue Reports

![Issue Reports](./user-manual/screens/issue-reports.png)
1. Open **Issue Reports**.
2. Click **New/Report Issue**.
3. Describe the problem clearly.
4. Submit.

### Statuses
1. Open **Statuses**.
2. Post/update your status if used by your team.

**Expected result:** Staff can communicate and report issues inside the system.

---` },
{ id: `s-34`, title: `Staff, Settings and Back Office (Management)`, body: `**Purpose:** For managers/admin staff to configure and manage hotel operations.

### Staff/Users

![Staff](./user-manual/screens/staff.png)

![Overview](./user-manual/screens/overview.png)
1. Open **Staff**.
2. Add/edit staff account.
3. Assign role and permissions.

### Hotel Settings / Back Office

![Menu](./user-manual/screens/menu.png)

![Accounting](./user-manual/screens/accounting.png)

![Hotel Settings](./user-manual/screens/hotel-settings.png)

![Back Office](./user-manual/screens/back-office.png)
1. Open **Hotel Settings** or **Back Office**.
2. Update hotel details, payment settings, printers, departments, categories, or other allowed settings.
3. Save changes.

**Expected result:** System settings and staff access are kept up to date.

---` },
{ id: `s-35`, title: `Profile and Logout`, body: `### Profile

![Profile](./user-manual/screens/profile.png)
1. Open **Profile**.
2. Check your details.
3. Update password/PIN/photo if allowed.

### Logout
1. Click your account/menu.
2. Click **Logout**.

**Expected result:** Your account is secure when you finish work.

---` },
{ id: `s-36`, title: `Quick Tips for Non-Technical Users`, body: `- Always confirm the **guest name**, **room number**, and **dates** before saving.
- Use the **Search bar** to find records faster.
- If you make a mistake, check with a supervisor before deleting/adjusting financial records.
- For bank/mobile payments, enter the correct **reference number**.
- After every action, check the **Expected result** (status, balance, or room change).
- Do not share your password or PIN.
- On shared computers, select your own account before signing in.` }
]

const filteredSections = computed(() => {
  const term = q.value.trim().toLowerCase()
  if (!term) return sections
  return sections.filter((s) => s.title.toLowerCase().includes(term) || s.body.toLowerCase().includes(term))
})

function scrollTo(id) {
  const el = document.getElementById(id)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function printManual() {
  window.print()
}

function parseInline(text) {
  const out = []
  let rest = String(text || '')
  const re = /(\*\*(.+?)\*\*|`(.+?)`)/g
  let last = 0
  let m
  while ((m = re.exec(rest))) {
    if (m.index > last) out.push(rest.slice(last, m.index))
    if (m[2]) out.push(h('strong', m[2]))
    else if (m[3]) out.push(h('code', { class: 'md-code' }, m[3]))
    last = m.index + m[0].length
  }
  if (last < rest.length) out.push(rest.slice(last))
  return out
}

const ManualBody = defineComponent({
  name: 'ManualBody',
  props: { body: { type: String, default: '' } },
  setup(props) {
    return () => {
      const lines = String(props.body || '').split('\n')
      const nodes = []
      let i = 0
      while (i < lines.length) {
        const line = lines[i].trimEnd()
        const tline = line.trim()
        if (!tline) { i++; continue }
        if (tline.startsWith('### ')) { nodes.push(h('h3', tline.slice(4))); i++; continue }
        if (tline.startsWith('> ')) { nodes.push(h('p', { class: 'manual-note' }, parseInline(tline.slice(2)))); i++; continue }
        const img = tline.match(/^!\[(.*?)\]\((.*?)\)$/)
        if (img) {
          const src = img[2]
            .replace(/^\.\//, '/')
            .replace(/^docs\/user-manual\//, '/manual-assets/')
            .replace(/^\/user-manual\//, '/manual-assets/')
          nodes.push(h('figure', { class: 'manual-fig' }, [h('img', { src, alt: img[1], loading: 'lazy' }), img[1] ? h('figcaption', img[1]) : null]))
          i++; continue
        }
        if (tline.startsWith('- ')) {
          const items = []
          while (i < lines.length && lines[i].trim().startsWith('- ')) { items.push(h('li', parseInline(lines[i].trim().slice(2)))); i++ }
          nodes.push(h('ul', items)); continue
        }
        if (/^\d+\.\s/.test(tline)) {
          const items = []
          while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) { items.push(h('li', parseInline(lines[i].trim().replace(/^\d+\.\s/, '')))); i++ }
          nodes.push(h('ol', items)); continue
        }
        nodes.push(h('p', parseInline(tline))); i++
      }
      return h('div', { class: 'manual-body' }, nodes)
    }
  }
})
</script>

<style scoped>
.manual-page { padding: 28px 20px 40px; }
.manual-head { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; flex-wrap:wrap; margin-bottom:18px; }
.manual-head h1 { margin:0; font-size:26px; font-weight:800; display:flex; gap:10px; align-items:center; }
.manual-head h1 i { color:#005eb8; }
.muted { color:#6b7280; margin:6px 0 0; font-size:13px; }
.manual-btn { display:inline-flex; align-items:center; gap:8px; padding:10px 14px; border-radius:10px; background:#005eb8; color:#fff; border:0; font-size:13px; font-weight:700; cursor:pointer; }
.manual-btn:hover { background:#004a91; }
.manual-layout { display:grid; grid-template-columns: 280px minmax(0,1fr); gap:20px; align-items:start; }
.manual-toc { position:sticky; top:16px; background:#fff; border:1px solid #e5e7eb; border-radius:14px; padding:14px; max-height:calc(100vh - 32px); overflow:auto; }
.toc-title { font-weight:800; font-size:14px; margin-bottom:10px; color:#0f172a; display:flex; gap:8px; align-items:center; }
.toc-search { width:100%; padding:10px 12px; border:1px solid #d1d5db; border-radius:10px; font-size:13px; margin-bottom:10px; }
.toc-link { display:block; padding:8px 6px; color:#334155; text-decoration:none; font-size:12px; border-bottom:1px solid #f1f5f9; }
.toc-link:hover { color:#005eb8; background:#f8fafc; }
.manual-content { background:#fff; border:1px solid #e5e7eb; border-radius:14px; padding:24px; min-width:0; }
.manual-section { padding:10px 0 18px; border-bottom:1px solid #eef2f7; }
.manual-section:last-child { border-bottom:0; }
.manual-section h2 { margin:0 0 10px; font-size:20px; color:#0f2a44; }
.manual-body :deep(h3) { margin:14px 0 8px; font-size:15px; color:#1f4b6e; }
.manual-body :deep(p) { margin:0 0 10px; line-height:1.65; color:#334155; font-size:14px; }
.manual-body :deep(ul), .manual-body :deep(ol) { margin:0 0 12px 20px; color:#334155; line-height:1.65; font-size:14px; }
.manual-body :deep(li) { margin-bottom:6px; }
.manual-body :deep(.manual-note) { background:#f5f7fa; border-left:4px solid #005eb8; padding:10px 12px; border-radius:8px; }
.manual-body :deep(.md-code) { background:#f1f5f9; padding:1px 5px; border-radius:5px; font-size:12px; }
.manual-fig { margin:12px 0 16px; }
.manual-fig img { width:100%; max-width:980px; border:1px solid #dbe3ea; border-radius:10px; display:block; background:#fff; }
.manual-fig figcaption { margin-top:6px; font-size:12px; color:#64748b; }
.print-only { display:none; }
.cover-brand { font-size:14px; font-weight:800; color:#005eb8; margin-bottom:8px; text-transform:uppercase; letter-spacing:.04em; }
.cover-date { margin-top:10px; font-size:12px; color:#64748b; }
.manual-note-inline { margin-top:4px; font-size:12px; }
@media (max-width: 980px) { .manual-layout { grid-template-columns: 1fr; } .manual-toc { position:static; max-height:none; } }
@media print {
  .no-print { display:none !important; }
  .print-only { display:block !important; }
  .manual-page { padding:0; }
  .manual-layout { display:block; }
  .manual-content { border:0; padding:0; }
  .manual-section { break-inside: avoid-page; page-break-inside: avoid; }
  .manual-fig { break-inside: avoid-page; page-break-inside: avoid; }
  .manual-fig img { max-width:100%; }
  .manual-cover { margin-bottom:20px; padding-bottom:14px; border-bottom:2px solid #dbe3ea; }
}
</style>
