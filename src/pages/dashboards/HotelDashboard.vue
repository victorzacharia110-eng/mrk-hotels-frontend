<!--
  HotelDashboard.vue
  Reception "Stay View" landing page (route /app/dashboard).
  Renders a tape-chart grid of rooms (grouped by room type) against a
  14-day window (starting 3 days before today), with color-coded booking
  bars (green = confirmed/paid, red = payment pending, blue = checked
  out), per-day availability/rate rows,
  status summary pills and a per-day availability/occupancy footer.
  Data comes from the existing rooms and reservations APIs; the schema
  is unchanged. Operational alerts still surface via the alert modal.
-->

<template>
  <div class="stayview-page">
    <!-- Full-page spinner shown until the first payload arrives -->
    <div v-if="loading && !loaded" class="loading-spinner">
      <div class="spinner"></div>
    </div>

    <template v-else>

      <!-- Toolbar: room/reservation status pills, search and assign-room shortcut -->
      <div class="sv-toolbar">
        <!--
          Panel review (NUMBER OF GUESTS): the circle that used to carry the
          signed-in user's name now shows the TOTAL number of guests in house
          on the current business date.
        -->
        <div class="session-chip">
          <span class="session-avatar"><i class="fas fa-people-roof" aria-hidden="true"></i></span>
          <span class="session-meta">
            <span class="session-name session-count">{{ totalGuestsInHouse }}</span>
            <span class="session-sub">{{ $t('stayview.guestsInHouse') }}</span>
          </span>
        </div>
        <div class="sv-pills">
          <span v-for="pill in pills" :key="pill.key" class="sv-pill" :class="pill.key">
            {{ pill.label }} <strong>{{ pill.count }}</strong>
          </span>
        </div>
        <div class="sv-toolbar-right">
          <button v-if="route?.query?.from === 'night-audit'" type="button" class="sv-btn sv-btn-ghost"
            @click="goBackToNightAudit">
            <i class="fas fa-arrow-left" aria-hidden="true"></i> {{ $t('nightAudit.title') || 'Night Audit' }}
          </button>
          <div class="sv-search" :class="{ open: searchOpen }" @focusout="onSearchFocusOut">
            <i class="fas fa-search" aria-hidden="true"></i>
            <input v-model="search" type="text" :placeholder="$t('stayview.searchPlaceholder')"
              @focus="searchOpen = true" @keydown.esc="searchOpen = false" />
            <div v-if="searchOpen && search.trim().length >= 2" class="sv-search-results">
              <button v-for="hit in searchResults" :key="hit.key" type="button" class="sv-search-hit"
                @mousedown.prevent="openSearchHit(hit)">
                <i :class="hit.icon" aria-hidden="true"></i>
                <span class="sv-hit-text">
                  <span class="sv-hit-main">{{ hit.title }}</span>
                  <span class="sv-hit-sub">{{ hit.subtitle }}</span>
                </span>
              </button>
              <p v-if="!searchResults.length" class="sv-search-empty">{{ $t('stayview.searchNoResults') }}</p>
            </div>
          </div>
          <button v-if="canSeeFrontDesk" type="button" class="btn btn-primary sv-assign" @click="openNewBooking">
            <i class="fas fa-plus" aria-hidden="true"></i> {{ $t('stayview.newBooking') }}
          </button>
          <button v-if="canSeeFrontDesk" type="button" class="btn sv-tool-btn" @click="openGuestModal">
            <i class="fas fa-user-plus" aria-hidden="true"></i> {{ $t('stayview.guests') }}
          </button>
          <button v-if="canSeeHousekeeping" type="button" class="btn sv-tool-btn" @click="openTasksModal">
            <i class="fas fa-broom" aria-hidden="true"></i> {{ $t('stayview.housekeeping') }}
          </button>
          <button v-if="canSeeLedger" type="button" class="btn sv-tool-btn" @click="openLedgerModal">
            <i class="fas fa-chart-line" aria-hidden="true"></i> {{ $t('stayview.stockLedger') }}
          </button>
        </div>
      </div>

      <!-- Inline error banner for failed loads/refreshes -->
      <div v-if="error" class="alert alert-error">{{ error }}</div>

      <!-- Tape chart -->
      <div v-if="groups.length" class="sv-chart">
        <div class="sv-grid" :style="gridStyle">
          <!-- Header: window navigation + day columns -->
          <div class="sv-corner">
            <button type="button" class="sv-nav-btn" :aria-label="$t('stayview.previous')" @click="shift(-7)">
              <i class="fas fa-chevron-left" aria-hidden="true"></i>
            </button>
            <!--
              Panel review: the corner shows the BUSINESS DATE as a number
              figure (09/10/2026) rather than the words "Business Date", and
              the figure is clickable — it opens a calendar that jumps the
              board to a chosen day. The figure follows the leftmost column,
              so the chevrons below move it too (review: "the business date
              must change also when the chevron arrows are selected").
            -->
            <button type="button" class="sv-today-btn sv-bizdate-btn" :class="{ active: calOpen }"
              :title="selectedDateDisplay" :aria-label="$t('stayview.businessDate')" :aria-expanded="calOpen"
              @click="toggleCal($event)">
              <span class="sv-bizdate-text">{{ selectedDateDisplay || $t('stayview.businessDate') }}</span>
              <i class="fas fa-calendar-days" aria-hidden="true"></i>
            </button>
            <button type="button" class="sv-nav-btn" :aria-label="$t('stayview.next')" @click="shift(7)">
              <i class="fas fa-chevron-right" aria-hidden="true"></i>
            </button>
            <!-- One click back to the hotel's business date after stepping away
                 with the chevrons, so the board never gets stuck on another day. -->
            <button v-if="!isOnBusinessDate" type="button" class="sv-bizdate-back"
              :title="$t('stayview.businessDateToday')" :aria-label="$t('stayview.businessDateToday')"
              @click="goToday()">
              <i class="fas fa-rotate-left" aria-hidden="true"></i>
            </button>
            <div v-if="calOpen" class="sv-cal-backdrop" @click="calOpen = false"></div>
            <div v-if="calOpen" class="sv-cal" :style="{ left: calRect.left + 'px', top: calRect.top + 'px' }">
              <div class="sv-cal-head">
                <button type="button" class="sv-nav-btn" aria-label="Previous month" @click="calMove(-1)">
                  <i class="fas fa-chevron-left" aria-hidden="true"></i>
                </button>
                <strong class="sv-cal-title">{{ calTitle }}</strong>
                <button type="button" class="sv-nav-btn" aria-label="Next month" @click="calMove(1)">
                  <i class="fas fa-chevron-right" aria-hidden="true"></i>
                </button>
              </div>
              <div class="sv-cal-grid">
                <span v-for="(d, i) in calWeekdays" :key="i" class="sv-cal-dow">{{ d }}</span>
                <button v-for="c in calCells" :key="c.key" type="button" class="sv-cal-day"
                  :class="{ blank: !c.iso, business: c.iso === businessTodayKey(), weekend: c.weekend }"
                  :disabled="!c.iso" :title="c.iso || undefined" @click="jumpTo(c.date)">
                  {{ c.day }}
                </button>
              </div>
              <div class="sv-cal-foot">
                <button type="button" class="sv-cal-reset" @click="calOpen = false; goToday()">
                  <i class="fas fa-location-crosshairs" aria-hidden="true"></i> {{ $t('stayview.businessDateToday') }}
                </button>
              </div>
            </div>
          </div>
          <div v-for="d in days" :key="d.iso" class="sv-day-head" :class="{ today: d.isToday, weekend: d.isWeekend }">
            <span class="dow">{{ d.dow }}</span>
            <span class="dom">{{ d.label }}</span>
          </div>

          <template v-for="group in groups" :key="group.type">
            <!-- Rate/availability row for the room type -->
            <div class="sv-type-cell">{{ roomTypeLabel(group.type) }}</div>
            <div v-for="d in days" :key="d.iso" class="sv-rate-cell"
              :class="{ today: d.isToday, weekend: d.isWeekend }">
              <span class="sv-avail-pill" :class="{ zero: group.availability[d.iso] === 0 }">
                {{ group.availability[d.iso] }}
              </span>
              <span class="sv-price">{{ formatPrice(group.price) }}</span>
            </div>

            <!-- One row per physical room, with booking bars spanning its stay dates -->
            <template v-for="room in group.rooms" :key="room.room_id">
              <div class="sv-room-cell" role="button" tabindex="0" :title="$t('stayview.roomDetails')"
                @click="openRoomModal(room, $event)" @keyup.enter="openRoomModal(room, $event)">
                <span role="button" tabindex="0" class="sv-room-dot"
                  :class="roomDotOccupied(room) ? 'occupied' : (room.status !== 'occupied' ? room.status : 'available')"
                  :title="roomDotOccupied(room) ? (hkRoomGuest(room.room_id) || $t('stayview.occupiedGuest')) : room.status"
                  @click.stop.prevent="openDotWhy(room)" @keydown.enter.stop.prevent="openDotWhy(room)"
                  @keydown.space.stop.prevent="openDotWhy(room)"></span>
                <span class="sv-room-number">{{ room.room_number }}</span>
                <i v-if="room.status === 'dirty' || room.status === 'cleaning'" class="fas fa-broom sv-room-flag"
                  :title="room.status" aria-hidden="true"></i>
                <i v-if="room.status === 'maintenance'" class="fas fa-screwdriver-wrench sv-room-flag"
                  :title="room.status" aria-hidden="true"></i>
                <i v-if="room.stop_sell" class="fas fa-ban sv-room-flag sv-room-flag-stop"
                  :title="$t('stayview.stopSell')" aria-hidden="true"></i>
                <button v-if="(hkByRoom[room.room_id] || []).length" type="button" class="sv-hk-badge"
                  :class="{ active: hkTip && hkTip.room.room_id === room.room_id }"
                  :aria-label="hkByRoom[room.room_id].length + ' ' + $t('housekeeping.title').toLowerCase()" title=""
                  @click.stop="toggleHkTip($event, room)" @mouseenter="showHkTip($event, room)" @mousemove="moveHkTip"
                  @mouseleave="hideHkTip">
                  <i class="fas fa-broom" aria-hidden="true"></i>
                  <b>{{ hkByRoom[room.room_id].length }}</b>
                </button>
                <button v-if="(laundryByRoom[room.room_number] || []).length && !(hkByRoom[room.room_id] || []).length"
                  type="button" class="sv-hk-badge sv-hk-badge-laundry"
                  :class="{ active: hkTip && hkTip.room.room_id === room.room_id }"
                  :aria-label="(laundryByRoom[room.room_number] || []).length + ' ' + $t('laundry.title').toLowerCase()"
                  title="" @click.stop="toggleHkTip($event, room)" @mouseenter="showHkTip($event, room)"
                  @mousemove="moveHkTip" @mouseleave="hideHkTip">
                  <i class="fas fa-jug-detergent" aria-hidden="true"></i>
                  <b>{{ (laundryByRoom[room.room_number] || []).length }}</b>
                </button>
              </div>
              <div class="sv-room-track">
                <div v-for="(d, di) in days" :key="d.iso" class="sv-cell-bg"
                  :class="{ today: d.isToday, weekend: d.isWeekend, vacant: isVacantCell(room, d.iso) }"
                  :style="{ gridColumn: `${di * 2 + 1} / span 2`, gridRow: '1 / -1' }" role="button" tabindex="0"
                  :title="isVacantCell(room, d.iso) ? $t('stayview.vacant') : ''"
                  @click="onCellTap($event, room, d.iso)" @keyup.enter="onCellTap($event, room, d.iso)"></div>
                <div v-for="(d, di) in days" :key="'mid-' + d.iso" class="sv-day-mid" :class="{ today: d.isToday }"
                  :style="{ gridColumn: `${di * 2 + 2} / span 1` }"></div>
                <div v-for="bar in barsByRoom[room.room_id] || []" :key="bar.id" class="sv-bar" :class="bar.colorClass"
                  :style="{ gridColumn: `${bar.start} / span ${bar.span}`, gridRow: '1 / -1', animationDelay: `${bar.start * 15}ms` }"
                  role="button" tabindex="0" @click="onBarTap($event, bar)" @keyup.enter="onBarTap($event, bar)"
                  @mouseenter="showBarTip($event, bar)" @mousemove="moveBarTip" @mouseleave="hideBarTip">
                  <i class="fas fa-hotel" aria-hidden="true"></i>
                  <span class="sv-bar-label">{{ bar.label }}</span>
                </div>
              </div>
            </template>
          </template>

          <!-- Footer: per-day availability counts (sticky at the bottom) -->
          <div class="sv-footer-cell sv-sticky-avail">{{ $t('stayview.availability') }}</div>
          <div v-for="d in days" :key="d.iso" class="sv-footer-day sv-sticky-avail"
            :class="{ today: d.isToday, weekend: d.isWeekend }">
            <strong>{{ footer[d.iso].available }}</strong>
          </div>

          <!-- Footer: per-day occupancy percentage bars (sticky at the bottom) -->
          <div class="sv-footer-cell sv-sticky-occ">{{ $t('stayview.occupancy') }}</div>
          <div v-for="d in days" :key="d.iso" class="sv-footer-day sv-sticky-occ"
            :class="{ today: d.isToday, weekend: d.isWeekend }">
            <div class="sv-occ">
              <div class="sv-occ-bar"><span :style="{ width: footer[d.iso].occupancy + '%' }"></span></div>
              <strong>{{ footer[d.iso].occupancy }}%</strong>
            </div>
          </div>
        </div>
      </div>
      <div v-else class="card sv-empty">{{ $t('stayview.noRooms') }}</div>
    </template>

    <!-- Hover popover for booking bars (guest, stay status, payment status) -->
    <div v-if="barTip" class="sv-popover" :style="{ left: barTip.x + 'px', top: barTip.y + 'px' }" role="tooltip">
      <div class="sv-popover-head">
        <span class="sv-popover-icon"><i class="fas fa-hotel" aria-hidden="true"></i></span>
        <div>
          <div class="sv-popover-name">{{ barTip.label }}</div>
          <span class="sv-popover-badge" :class="barTip.colorClass">{{ barTip.statusLabel }}</span>
        </div>
      </div>
      <div class="sv-popover-row">
        <i class="fas fa-calendar-days" aria-hidden="true"></i>
        <span>{{ barTip.dates }} · {{ barTip.nights }} {{ $t('stayview.nights') }}</span>
      </div>
      <div class="sv-popover-row">
        <i class="fas fa-bed" aria-hidden="true"></i>
        <span>{{ $t('stayview.room') }} {{ barTip.roomNumber }}</span>
      </div>
      <div class="sv-popover-row"
        :class="barTip.rawStatus === 'checked_in' ? 'pay-ok' : (barTip.paymentPending ? 'pay-pending' : 'pay-ok')">
        <i class="fas fa-dollar-sign" aria-hidden="true"></i>
        <span>
          <template v-if="barTip.rawStatus === 'checked_in'">{{ $t('stayview.balanceDue') }}</template>
          <template v-else>{{ barTip.paymentPending ? $t('stayview.paymentPending') : $t('stayview.paymentPaid')
            }}</template>
          <strong v-if="barTip.paymentPending"> · {{ curCode() }} {{ barTip.balance }}</strong>
        </span>
      </div>
    </div>

    <!-- Floating housekeeping card: the assigned work on a room (tap/pin or hover) -->
    <div v-if="hkTip" class="sv-hk-card" :class="{ pinned: hkTip.pinned }"
      :style="{ left: hkTip.left + 'px', top: hkTip.top + 'px' }" role="dialog" :aria-label="$t('housekeeping.title')"
      @mouseenter="pinHkTip" @mouseleave="hideHkTip">
      <header class="sv-hk-card-head">
        <div class="sv-hk-card-room">
          <span role="button" tabindex="0" class="sv-room-dot"
            :class="roomDotOccupied(hkTip.room) ? 'occupied' : (hkTip.room.status !== 'occupied' ? hkTip.room.status : 'available')"
            :title="roomDotOccupied(hkTip.room) ? (hkRoomGuest(hkTip.room.room_id) || $t('stayview.occupiedGuest')) : hkTip.room.status"
            @click="openDotWhy(hkTip.room)" @keydown.enter.prevent="openDotWhy(hkTip.room)"
            @keydown.space.prevent="openDotWhy(hkTip.room)"></span>
          <strong>{{ hkTip.room.room_number }}</strong>
          <span class="sv-hk-card-guest">
            {{ hkRoomGuest(hkTip.room.room_id) || roomTypeLabel(hkTip.room.room_type) }}
          </span>
        </div>
        <button type="button" class="sv-hk-card-close" :aria-label="$t('common.close')" @click="hkTip = null">
          <i class="fas fa-times" aria-hidden="true"></i>
        </button>
      </header>
      <ul v-if="hkTip.tasks.length" class="sv-hk-list">
        <li v-for="task in hkTip.tasks" :key="task.task_id" class="sv-hk-item" :class="task.priority">
          <div class="sv-hk-item-top">
            <span class="sv-hk-task-type"><i class="fas fa-broom" aria-hidden="true"></i> {{ hkLabel(task, 'task_type')
              }}</span>
            <span class="sv-hk-status" :class="task.status">{{ hkLabel(task, 'status') }}</span>
          </div>
          <div class="sv-hk-item-meta">
            <span><i class="fas fa-flag" aria-hidden="true"></i> {{ hkLabel(task, 'priority') }}</span>
            <span>
              <i class="fas fa-user" aria-hidden="true"></i>
              {{ task.assigned_user?.full_name || $t('housekeeping.unassigned') }}
            </span>
          </div>
          <p v-if="task.notes" class="sv-hk-notes">{{ task.notes }}</p>
          <div v-if="isHousekeepingStaff" class="sv-hk-actions">
            <button v-if="task.status === 'dirty'" type="button" class="sv-hk-btn sv-hk-btn-primary"
              :disabled="actionBusy" @click.stop="hkTaskAction(task, 'start')">
              <i class="fas fa-play" aria-hidden="true"></i> {{ $t('housekeeping.start') }}
            </button>
            <button v-if="task.status === 'in_progress' && hkCanConfirm" type="button" class="sv-hk-btn"
              :disabled="actionBusy" @click.stop="hkTaskAction(task, 'confirm')">
              <i class="fas fa-check-double" aria-hidden="true"></i> {{ $t('housekeeping.confirm') }}
            </button>
            <button v-if="task.status === 'confirmed' && hkCanVerify" type="button" class="sv-hk-btn"
              :disabled="actionBusy" @click.stop="hkTaskAction(task, 'verify')">
              <i class="fas fa-clipboard-check" aria-hidden="true"></i> {{ $t('housekeeping.verify') }}
            </button>
            <button v-if="task.status === 'verified'" type="button" class="sv-hk-btn sv-hk-btn-success"
              :disabled="actionBusy" @click.stop="hkTaskAction(task, 'complete')">
              <i class="fas fa-check" aria-hidden="true"></i> {{ $t('housekeeping.complete') }}
            </button>
          </div>
        </li>
      </ul>
      <p v-else class="sv-hk-empty">{{ $t('stayview.noTasks') }}</p>

      <!-- Laundry is housekeeping work too: open orders run on the same bars -->
      <template v-if="hkTip.laundry.length">
        <div class="sv-hk-section">
          <span class="sv-hk-section-title"><i class="fas fa-jug-detergent" aria-hidden="true"></i> {{
            $t('laundry.title') }}</span>
          <span v-if="hkTip.laundry.length" class="sv-hk-section-count">{{ hkTip.laundry.length }}</span>
        </div>
        <ul class="sv-hk-list">
          <li v-for="order in hkTip.laundry" :key="order.laundry_order_id" class="sv-hk-item" :class="order.status">
            <div class="sv-hk-item-top">
              <span class="sv-hk-task-type"><i class="fas fa-shirt" aria-hidden="true"></i> {{ hkLaundryLabel(order,
                'service') }}</span>
              <span class="sv-hk-status" :class="order.status">{{ hkLaundryLabel(order, 'status') }}</span>
            </div>
            <div class="sv-hk-item-meta">
              <span>{{ $t('laundry.orderNumber') }} {{ order.order_number }}</span>
              <span><i class="fas fa-user" aria-hidden="true"></i> {{ order.guest_name || '—' }}</span>
            </div>
            <div class="sv-hk-item-meta">
              <span><i class="fas fa-layer-group" aria-hidden="true"></i> {{ order.items_count ?? 0 }} {{
                $t('laundry.items') }}</span>
              <span><i class="fas fa-coins" aria-hidden="true"></i> {{ curCode() }} {{ fmtNum(order.total_charge)
              }}</span>
              <span v-if="order.attendant?.full_name"><i class="fas fa-user-gear" aria-hidden="true"></i> {{
                order.attendant.full_name }}</span>
            </div>
            <div v-if="isHousekeepingStaff && hkLaundryNext(order).length" class="sv-hk-actions">
              <button v-for="next in hkLaundryNext(order)" :key="next" type="button" class="sv-hk-btn"
                :class="{ 'sv-hk-btn-success': next === 'delivered' || next === 'ready', 'sv-hk-btn-danger': next === 'cancelled' }"
                :disabled="actionBusy" @click.stop="hkLaundryAction(order, next)">
                <i :class="next === 'delivered' ? 'fas fa-truck' : next === 'cancelled' ? 'fas fa-ban' : 'fas fa-check-double'"
                  aria-hidden="true"></i>
                {{ hkLaundryLabel({ status: next }, 'status') }}
              </button>
            </div>
          </li>
        </ul>
      </template>
    </div>

    <!-- Click modal: full reservation summary for the selected bar -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="activeBar" class="sv-modal-backdrop" @click.self="closeBarModal">
          <div class="sv-modal sv-modal-tabs" role="dialog" aria-modal="true" :aria-label="activeBar.label">
            <div class="sv-modal-head" :class="activeBar.colorClass">
              <span class="sv-modal-head-icon"><i class="fas fa-hotel" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ activeBar.label }}</h3>
                <span class="sv-modal-status">{{ activeBar.statusLabel }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="closeBarModal">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <!-- Stay summary strip (matches the reference panel header) -->
              <div class="sv-stay-strip">
                <div v-for="s in stayStrip" :key="s.key" class="sv-stay-item">
                  <span>{{ s.label }}</span>
                  <strong>{{ s.value }}</strong>
                </div>
              </div>

              <!-- Stay-view tabs -->
              <div class="sv-tabs" role="tablist">
                <button v-for="tab in stayTabs" :key="tab.key" type="button" class="sv-tab"
                  :class="{ active: stayTab === tab.key }" role="tab" :aria-selected="stayTab === tab.key"
                  @click="setStayTab(tab.key)">
                  <i :class="tab.icon" aria-hidden="true"></i>
                  <span>{{ tab.label }}</span>
                </button>
              </div>

              <!-- Folio Operations -->
              <div v-if="stayTab === 'folio'" class="sv-tab-panel" role="tabpanel">
                <div class="sv-folio-ref">
                  <i class="fas fa-book-open" aria-hidden="true"></i>
                  <span>{{ $t('folio.no') }}</span>
                  <strong>{{ ledgerHeader.code }}</strong>
                  <span v-if="ledgerHeader.guest" class="sv-folio-guest"> · {{ ledgerHeader.guest }}<template
                      v-if="ledgerHeader.room"> · {{ ledgerHeader.room }}</template></span>
                </div>
                <div v-if="relatedFolios.length" class="sv-folio-switch">
                  <span class="sv-folio-switch-label">{{ $t('stayview.foliosForStay') }}</span>
                  <div class="sv-folio-switch-table-wrap">
                    <table class="sv-folio-table-switch">
                      <thead>
                        <tr>
                          <th scope="col">{{ $t('folio.no') }}</th>
                          <th scope="col">{{ $t('stayview.viewingFolioGuest') }}</th>
                          <th scope="col" class="sv-folio-col-num">{{ ledgerHeader.guest ?
                            $t('stayview.totalRoomCharges') :
                            '' }}</th>
                          <th scope="col" class="sv-folio-col-num">{{ $t('stayview.viewingFolioBalance') }}</th>
                          <th scope="col" class="sv-folio-col-view"><span class="sv-visually-hidden">{{
                            $t('common.actions')
                              }}</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="r in [activeBar, ...relatedFolios]" :key="folioRowId(r)"
                          :class="{ 'sv-folio-row-active': activeFolioId === folioRowId(r) }">
                          <td>
                            <strong>{{ r.folio_code || ledgerHeader.code }}</strong>
                            <span class="sv-folio-row-type">{{ folioRowId(r) === activeBar.id ?
                              $t('stayview.currentFolio')
                              : $t('stayview.relatedFolio') }}</span>
                          </td>
                          <td>
                            {{ r.guest_name || r.label }}<template v-if="r.room_number"> · {{ r.room_number
                              }}</template>
                          </td>
                          <td class="sv-folio-col-num">
                            <template v-if="ledgerHeader.guest">{{ folioRowBalanceText(r) }}</template>
                          </td>
                          <td class="sv-folio-col-num">
                            <strong :class="{ 'sv-balance-negative': folioRowBalance(r) < 0 }">{{ folioRowBalanceText(r)
                              }}</strong>
                          </td>
                          <td class="sv-folio-col-view">
                            <button type="button" class="sv-folio-print-btn" :disabled="printBusy || folioLoading"
                              :title="$t('stayview.printInvoiceBreakdown') + ' ' + (r.folio_code || ledgerHeader.code)"
                              @click="openInvoicePreview(r)">
                              <i class="fas fa-print" aria-hidden="true"></i>
                            </button>
                            <button type="button" class="sv-folio-view-btn" :disabled="folioLoading"
                              :aria-label="$t('common.view') + ' ' + (r.folio_code || ledgerHeader.code)"
                              @click="switchFolio(r)">
                              <i class="fas fa-eye" aria-hidden="true"></i> {{ $t('common.view') }}
                            </button>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
                <div v-if="viewingFolio" class="sv-folio-now-viewing">
                  <i class="fas fa-book-bookmark" aria-hidden="true"></i>
                  <span>{{ $t('stayview.viewingFolio') }} <strong>{{ ledgerHeader.code }}</strong> — {{
                    ledgerHeader.guest
                    }}</span>
                  <button type="button" class="sv-folio-return" :disabled="folioLoading"
                    @click="switchFolio({ reservation_id: activeBar.id })">
                    <i class="fas fa-arrow-left" aria-hidden="true"></i> {{ $t('stayview.backToCurrentFolio') }}
                  </button>
                </div>
                <div class="sv-panel-cards">
                  <div class="sv-panel-card">
                    <span>{{ $t('stayview.totalRoomCharges') }}</span>
                    <strong>{{ curCode() }} {{ fmtNum(folioTotals.charges, 2) }}</strong>
                  </div>
                  <div class="sv-panel-card">
                    <span>{{ $t('stayview.totalPaid') }}</span>
                    <strong>{{ curCode() }} {{ fmtNum(folioTotals.paid, 2) }}</strong>
                  </div>
                  <div class="sv-panel-card" :class="activeBar.paymentPending ? 'pay-pending' : 'pay-ok'">
                    <span>{{ $t('stayview.balance') }}</span>
                    <strong :class="{ 'sv-balance-negative': balanceDisplay.negative }">{{ balanceDisplay.text
                      }}</strong>
                  </div>
                </div>

                <div v-if="folioLoading" class="sv-modal-row muted">
                  <i class="fas fa-spinner fa-spin" aria-hidden="true"></i>
                  <span>{{ $t('common.loading') }}</span>
                </div>
                <template v-else-if="folio">
                  <div class="sv-table-wrap sv-folio-table">
                    <table class="sv-table">
                      <thead>
                        <tr>
                          <th>{{ $t('folio.date') }}</th>
                          <th>{{ $t('folio.particular') }}</th>
                          <th>{{ $t('folio.description') }}</th>
                          <th>{{ $t('folio.user') }}</th>
                          <th class="num">{{ $t('folio.amount') }}</th>
                          <th class="sv-cell-actions">{{ $t('folio.actions') }}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="e in folioEntries" :key="e.key"
                          :class="[e.credit ? 'row-credit' : 'row-charge', { 'row-muted': e.muted, 'row-viewed': viewedRow === e.key }]">
                          <td>{{ formatDateDMY(e.date) }}</td>
                          <td class="sv-particular">{{ e.particular }}</td>
                          <td>
                            <template v-if="e.movedFrom"><span class="sv-moved-from">{{ $t('stayview.transferFrom', {
                              guest: e.movedFrom.guest_name, code: e.movedFrom.folio_code
                            }) }}</span> </template>
                            <template v-if="e.movedTo"><span class="sv-moved-from">{{ $t('stayview.transferTo', {
                              guest: e.movedTo.guest_name, code: e.movedTo.folio_code
                            }) }}</span> </template>
                            {{ e.description }}<span v-if="e.detail" class="sv-cap"> · {{ e.detail }}</span>
                            <button v-if="e.payment?.edited_by || e.payment?.edited_at" type="button"
                              class="sv-folio-edit-note sv-folio-history-trigger" @click.stop="openPaymentHistory(e)">
                              {{ $t('stayview.editedBy') }} {{ e.payment.edited_by_name || e.payment.edited_by
                              }}<template v-if="e.payment.edited_at"> {{ $t('stayview.editedAt') }} {{
                                formatDateDMY(e.payment.edited_at) }}</template>
                              <i class="fas fa-clock-rotate-left" aria-hidden="true"></i>
                            </button>
                          </td>
                          <td>{{ e.user }}</td>
                          <td class="num">{{ e.credit ? '−' : '' }}{{ curCode() }} {{ fmtNum(e.amount, 2) }}</td>
                          <td class="sv-cell-actions">
                            <button type="button" class="sv-icon-link sv-row-menu-btn" :aria-label="$t('folio.actions')"
                              :aria-expanded="entryMenu?.entry === e" @click.stop="toggleEntryMenu(e, $event)">
                              <i class="fas fa-ellipsis-vertical" aria-hidden="true"></i>
                            </button>
                          </td>
                        </tr>
                        <tr v-if="!folioEntries.length">
                          <td colspan="6" class="sv-muted-cell sv-no-posted">{{ donorEmptyFolio ?
                            $t('folio.noFolioPosted') :
                            $t('folio.empty') }}</td>
                        </tr>
                      </tbody>
                      <tfoot v-if="folioEntries.length">
                        <tr class="sv-folio-total">
                          <td colspan="4">{{ $t('folio.totalCharges') }}</td>
                          <td class="num"><strong>{{ curCode() }} {{ fmtNum(folioTotals.charges, 2) }}</strong></td>
                          <td></td>
                        </tr>
                        <tr class="sv-folio-total">
                          <td colspan="4">{{ $t('folio.totalPaid') }}</td>
                          <td class="num"><strong>{{ curCode() }} {{ fmtNum(folioTotals.paid, 2) }}</strong></td>
                          <td></td>
                        </tr>
                        <tr class="sv-folio-total sv-folio-balance">
                          <td colspan="4">{{ $t('folio.balance') }}</td>
                          <td class="num">
                            <strong :class="{ 'sv-balance-negative': ledgerBalance.negative }">{{ ledgerBalance.text
                              }}</strong>
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                    <p v-if="folioEntries.length" class="sv-folio-hint">
                      <i class="fas fa-circle-info" aria-hidden="true"></i>
                      {{ $t('folio.minusHint') }}
                    </p>
                  </div>
                </template>

                <template v-if="activeBar.specialRequests || activeBar.notes">
                  <div class="sv-tab-section">{{ $t('stayview.requestsNotes') }}</div>
                  <div v-if="activeBar.specialRequests" class="sv-modal-row">
                    <i class="fas fa-star" aria-hidden="true"></i>
                    <span>{{ activeBar.specialRequests }}</span>
                  </div>
                  <div v-if="activeBar.notes" class="sv-modal-row">
                    <i class="fas fa-note-sticky" aria-hidden="true"></i>
                    <span>{{ activeBar.notes }}</span>
                  </div>
                </template>

                <div v-if="canSeeFrontDesk" class="sv-panel-actions">
                  <button type="button" class="btn btn-secondary" :disabled="actionBusy" @click="openPaymentModal">
                    <i class="fas fa-money-bill-wave" aria-hidden="true"></i> {{ $t('stayview.addPayment') }}
                  </button>
                  <button v-if="canPostRoomPostings" type="button" class="btn btn-secondary" :disabled="actionBusy"
                    @click="openChargeModal">
                    <i class="fas fa-receipt" aria-hidden="true"></i> {{ $t('stayview.addCharges') }}
                  </button>
                </div>
              </div>

              <!-- Booking Details -->
              <div v-else-if="stayTab === 'booking'" class="sv-tab-panel" role="tabpanel">
                <div class="sv-tab-section">{{ $t('stayview.tabs.booking') }}</div>
                <div class="sv-grid">
                  <div v-for="(g, i) in bookingGrid" :key="'b' + i" class="sv-grid-item">
                    <span>{{ g.label }}</span>
                    <strong>{{ g.value }}</strong>
                  </div>
                </div>
              </div>

              <!-- Guest Details -->
              <div v-else-if="stayTab === 'guest'" class="sv-tab-panel" role="tabpanel">
                <div class="sv-tab-section">{{ $t('stayview.tabs.guest') }}</div>
                <div class="sv-grid">
                  <div v-for="(g, i) in guestGrid" :key="'g' + i" class="sv-grid-item">
                    <span>{{ g.label }}</span>
                    <strong>{{ g.value }}</strong>
                  </div>
                </div>
              </div>

              <!-- Room Charges -->
              <div v-else-if="stayTab === 'charges'" class="sv-tab-panel" role="tabpanel">
                <div class="sv-panel-cards">
                  <div class="sv-panel-card">
                    <span>{{ $t('stayview.totalRoomCharges') }}</span>
                    <strong>{{ curCode() }} {{ fmtNum((folio?.folio?.total_amount ?? 0) + (folio?.folio?.room_charges ??
                      0),
                      2)
                    }}</strong>
                  </div>
                  <div class="sv-panel-card">
                    <span>{{ $t('stayview.totalPaid') }}</span>
                    <strong>{{ curCode() }} {{ fmtNum(folio?.reservation?.advance_payment ?? 0, 2) }}</strong>
                  </div>
                  <div class="sv-panel-card">
                    <span>{{ $t('folio.balance') }}</span>
                    <strong :class="{ 'sv-balance-negative': balanceDisplay.negative }">{{ balanceDisplay.text
                      }}</strong>
                  </div>
                </div>
                <div v-if="chargeNights.length" class="sv-table-wrap">
                  <table class="sv-table">
                    <thead>
                      <tr>
                        <th>{{ $t('stayview.date') }}</th>
                        <th>{{ $t('stayview.day') }}</th>
                        <th class="num">{{ $t('stayview.rate') }}</th>
                        <th class="num">{{ $t('stayview.value') }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(n, i) in chargeNights" :key="i">
                        <td>{{ n.date }}</td>
                        <td>{{ n.day }}</td>
                        <td class="num">{{ curCode() }} {{ fmtNum(n.rate, 2) }}</td>
                        <td class="num">{{ curCode() }} {{ fmtNum(n.rate, 2) }}</td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colspan="3">{{ $t('stayview.nightTotal') }}</td>
                        <td class="num"><strong>{{ curCode() }} {{ fmtNum(nightTotal, 2) }}</strong></td>
                      </tr>
                    </tfoot>
                  </table>
                  <p class="sv-cap sv-note">{{ $t('stayview.rateHint') }}</p>
                </div>
                <div v-else class="sv-modal-row muted">
                  <i class="fas fa-bed" aria-hidden="true"></i>
                  <span>{{ $t('stayview.noCharges') }}</span>
                </div>
              </div>

              <!-- Credit Card -->
              <div v-else-if="stayTab === 'card'" class="sv-tab-panel" role="tabpanel">
                <div class="sv-empty-state">
                  <i class="fas fa-credit-card" aria-hidden="true"></i>
                  <p>{{ $t('stayview.cardEmpty') }}</p>
                </div>
              </div>

              <!-- Tasks -->
              <div v-else-if="stayTab === 'tasks'" class="sv-tab-panel" role="tabpanel">
                <div class="sv-tab-head">
                  <span class="sv-tab-section">{{ $t('stayview.tasksForRoom') }}</span>
                </div>
                <p v-if="isStayClosed" class="sv-cap sv-note">{{ $t('stayview.tasksLockedAfterCheckout') }}</p>
                <div v-if="roomTasksLoading" class="sv-modal-row muted">
                  <i class="fas fa-spinner fa-spin" aria-hidden="true"></i>
                  <span>{{ $t('common.loading') }}</span>
                </div>
                <template v-else>
                  <div v-for="(tk, i) in roomTasks" :key="'t' + i" class="sv-task-row">
                    <span class="sv-task-icon"><i class="fas fa-broom" aria-hidden="true"></i></span>
                    <div class="sv-task-main">
                      <strong>{{ humanizeValue(tk.task_type) }}</strong>
                      <span class="sv-cap">{{ humanizeValue(tk.priority) }} · {{ fmtDate(tk.created_at) }}</span>
                    </div>
                    <span class="sv-task-status">{{ humanizeValue(tk.status) }}</span>
                    <span v-if="canSeeFrontDesk" class="sv-task-actions">
                      <button v-if="tk.status === 'verified'" type="button" class="sv-icon-link"
                        :title="$t('stayview.taskComplete')" :disabled="actionBusy"
                        @click="runRoomTask(tk, 'complete')">
                        <i class="fas fa-check" aria-hidden="true"></i>
                      </button>
                      <button type="button" class="sv-icon-link"
                        :title="isStayClosed ? $t('stayview.tasksLockedAfterCheckout') : $t('stayview.taskDelete')"
                        :disabled="actionBusy || isStayClosed" @click="runRoomTask(tk, 'destroy')">
                        <i class="fas fa-trash-can" aria-hidden="true"></i>
                      </button>
                    </span>
                  </div>
                  <div v-if="!roomTasks.length" class="sv-modal-row muted">
                    <i class="fas fa-circle-check" aria-hidden="true"></i>
                    <span>{{ $t('stayview.tasksEmpty') }}</span>
                  </div>
                </template>
              </div>

              <!-- Audit Trail -->
              <div v-else class="sv-tab-panel" role="tabpanel">
                <div class="sv-tab-section">{{ $t('stayview.tabs.audit') }}</div>
                <div v-if="folio?.audit_trail?.length" class="sv-table-wrap">
                  <table class="sv-table">
                    <thead>
                      <tr>
                        <th>{{ $t('stayview.date') }}</th>
                        <th>{{ $t('stayview.action') }}</th>
                        <th>{{ $t('stayview.user') }}</th>
                        <th>IP</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(a, i) in folio.audit_trail" :key="'a' + i">
                        <td>{{ fmtDate(a.created_at) }}</td>
                        <td>{{ a.action }}</td>
                        <td>{{ a.actor }}</td>
                        <td>{{ a.ip_address || '—' }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div v-else class="sv-modal-row muted">
                  <i class="fas fa-magnifying-glass-chart" aria-hidden="true"></i>
                  <span>{{ $t('stayview.auditEmpty') }}</span>
                </div>
              </div>
            </div>
            <div v-if="canSeeFrontDesk" class="sv-modal-actions">
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
              <button v-if="['pending', 'confirmed'].includes(activeBar.rawStatus)" type="button"
                class="btn btn-primary sv-modal-manage" :disabled="actionBusy" @click="doCheckIn(activeBar)">
                <i class="fas fa-right-to-bracket" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : $t('stayview.checkIn') }}
              </button>
              <button v-if="activeBar.rawStatus === 'checked_in'" type="button" class="btn btn-primary sv-modal-manage"
                :disabled="actionBusy" @click="doCheckOut(activeBar)">
                <i class="fas fa-right-from-bracket" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : $t('stayview.checkOut') }}
              </button>
              <button v-if="['pending', 'confirmed'].includes(activeBar.rawStatus)" type="button"
                class="btn sv-modal-danger" :disabled="actionBusy" @click="doCancel(activeBar)">
                <i class="fas fa-ban" aria-hidden="true"></i> {{ $t('stayview.cancelBooking') }}
              </button>
              <button type="button" class="btn btn-secondary sv-modal-manage" :disabled="printBusy"
                @click="printInvoice(activeBar)">
                <i class="fas fa-print" aria-hidden="true"></i>
                {{ printBusy ? $t('invoices.preparing') : $t('stayview.printInvoice') }}
              </button>
              <div class="sv-dropdown">
                <button type="button" class="btn btn-secondary sv-modal-manage" :disabled="actionBusy"
                  @click.stop="moreOpen = !moreOpen">
                  <i class="fas fa-ellipsis" aria-hidden="true"></i> {{ $t('stayview.more') }}
                </button>
                <Transition name="sv-pop">
                  <ul v-if="moreOpen" class="sv-dropdown-menu">
                    <li v-if="['pending', 'confirmed', 'checked_in'].includes(activeBar.rawStatus)">
                      <button type="button" @click.stop="openPaymentModal(); moreOpen = false">
                        <i class="fas fa-money-bill-wave" aria-hidden="true"></i> {{ $t('stayview.addPayment') }}
                      </button>
                    </li>
                    <li v-if="canPostRoomPostings">
                      <button type="button" @click.stop="openPaymentModal('company'); moreOpen = false">
                        <i class="fas fa-building" aria-hidden="true"></i> {{ $t('stayview.postToCreditors') }}
                      </button>
                    </li>
                    <li v-if="['pending', 'confirmed', 'checked_in'].includes(activeBar.rawStatus)">
                      <button type="button" @click.stop="openAmendModal(false); moreOpen = false">
                        <i class="fas fa-calendar-check" aria-hidden="true"></i> {{ $t('stayview.amendStay') }}
                      </button>
                    </li>
                    <li v-if="['pending', 'confirmed', 'checked_in'].includes(activeBar.rawStatus)">
                      <button type="button" @click.stop="openAmendModal(true); moreOpen = false">
                        <i class="fas fa-arrows-left-right" aria-hidden="true"></i> {{ $t('stayview.roomMove') }}
                      </button>
                    </li>
                    <li v-if="canPostRoomPostings">
                      <button type="button" @click.stop="openChargeModal(); moreOpen = false">
                        <i class="fas fa-receipt" aria-hidden="true"></i> {{ $t('stayview.addCharges') }}
                      </button>
                    </li>
                    <li v-if="canPostRoomPostings">
                      <button type="button" @click.stop="openFolioOp('discount'); moreOpen = false">
                        <i class="fas fa-percent" aria-hidden="true"></i> {{ $t('stayview.applyDiscount') }}
                      </button>
                    </li>
                    <li v-if="canPostRoomPostings">
                      <button type="button" @click.stop="openFolioOp('adjustment'); moreOpen = false">
                        <i class="fas fa-scale-balanced" aria-hidden="true"></i> {{ $t('stayview.folioAdjustment') }}
                      </button>
                    </li>
                    <li v-if="canPostRoomPostings">
                      <button type="button" @click.stop="openFolioOp('inclusion'); moreOpen = false">
                        <i class="fas fa-gift" aria-hidden="true"></i> {{ $t('stayview.folioInclusion') }}
                      </button>
                    </li>
                    <li v-if="canPostRoomPostings">
                      <button type="button" @click.stop="openFolioOp('move'); moreOpen = false">
                        <i class="fas fa-repeat" aria-hidden="true"></i> {{ $t('stayview.transferFolio') }}
                      </button>
                    </li>
                    <li v-if="canRefundPayments">
                      <button type="button" @click.stop="openFolioOp('refund'); moreOpen = false">
                        <i class="fas fa-rotate-left" aria-hidden="true"></i> {{ $t('stayview.refund') }}
                      </button>
                    </li>
                    <li v-if="['pending', 'confirmed', 'checked_in'].includes(activeBar.rawStatus)">
                      <button type="button" @click.stop="openFolioOp('upload'); moreOpen = false">
                        <i class="fas fa-paperclip" aria-hidden="true"></i> {{ $t('stayview.uploadFiles') }}
                      </button>
                    </li>
                    <li v-if="canVoidReservation">
                      <button type="button" class="danger" @click.stop="openVoid(); moreOpen = false">
                        <i class="fas fa-trash-can" aria-hidden="true"></i> {{ $t('stayview.voidReservation') }}
                      </button>
                    </li>
                  </ul>
                </Transition>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Add payment modal for the active stay -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="paymentModal" class="sv-modal-backdrop" @click.self="paymentModal = false">
          <div v-if="dotWhyOpen" class="sv-modal sv-modal-sm" role="dialog" aria-modal="true"
            :aria-label="$t('stayview.dotWhyTitle')">
            <div class="sv-modal-head sv-bar-blue">
              <div class="sv-modal-head-text">
                <h3><i class="fas fa-circle-info" aria-hidden="true"></i> {{ $t('stayview.dotWhyTitle') }}</h3>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('stayview.dotWhyTitle')"
                @click="dotWhyOpen = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <p v-if="dotWhyOccupied && dotWhyGuest" class="sv-dot-why-guest">
                <i class="fas fa-user" aria-hidden="true"></i> {{ dotWhyGuest }}
              </p>
              <p v-if="dotWhyOccupied" class="sv-dot-why-line occupied">
                <i class="fas fa-circle-check" aria-hidden="true"></i> {{ $t('stayview.dotWhyOccupied') }}
              </p>
              <p v-if="dotWhyOccupied && dotWhyWindow" class="sv-dot-why-window">
                <i class="fas fa-calendar-days" aria-hidden="true"></i> {{ dotWhyWindow }}
              </p>
              <p v-else class="sv-dot-why-line clear">
                <i class="fas fa-circle-xmark" aria-hidden="true"></i> {{ $t('stayview.dotWhyClear') }}
              </p>
              <ul v-if="dotWhyRules.length" class="sv-dot-rules">
                <li v-for="rule in dotWhyRules" :key="rule.key" class="sv-dot-rule" :class="rule.ok ? 'ok' : 'no'">
                  <i :class="rule.ok ? 'fas fa-circle-check' : 'fas fa-circle-xmark'" aria-hidden="true"></i>
                  <span>{{ $t('stayview.' + rule.key) }}</span>
                </li>
              </ul>

            </div>
          </div>


          <div class="sv-modal sv-modal-sm" role="dialog" aria-modal="true" :aria-label="$t('stayview.addPayment')">
            <div class="sv-modal-head bar-green">
              <span class="sv-modal-head-icon"><i class="fas fa-money-bill-wave" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.paymentTitle') }}</h3>
                <span class="sv-modal-status">{{ activeBar?.label }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')"
                @click="paymentModal = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <div class="sv-seg" role="tablist">
                <button type="button" class="sv-seg-btn" :class="{ 'is-active': payMode === 'collect' }"
                  :disabled="actionBusy" @click="setPayMode('collect')">
                  <i class="fas fa-wallet" aria-hidden="true"></i> {{ $t('stayview.collectPayment') }}
                </button>
                <button v-if="canPostRoomPostings" type="button" class="sv-seg-btn"
                  :class="{ 'is-active': payMode === 'company' }" :disabled="actionBusy" @click="setPayMode('company')">
                  <i class="fas fa-building" aria-hidden="true"></i> {{ $t('stayview.postToCreditors') }}
                </button>
              </div>

              <template v-if="payMode === 'company'">
                <div class="sv-field">
                  <span>{{ $t('stayview.creditorCompany') }}</span>
                  <SearchableSelect v-model="paymentForm.company_id" :options="creditorOptions"
                    :search-placeholder="$t('stayview.searchCompany')"
                    :empty-label="$t('stayview.selectCreditorCompany')" force-search />
                  <span v-if="paymentErrors.company_id" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ paymentErrors.company_id }}</span>
                </div>
                <label class="sv-field">
                  <span>{{ $t('stayview.paymentAmount', { currency: curCode() }) }}</span>
                  <input v-model.number="paymentForm.amount" type="number" min="0" step="0.01" class="input"
                    data-field="amount" :class="{ 'sv-input-error': paymentErrors.amount }" required />
                  <span v-if="paymentErrors.amount" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ paymentErrors.amount }}</span>
                </label>
                <div v-if="creditorCompany" class="sv-credit-panel">
                  <div class="sv-credit-row">
                    <span class="muted">{{ $t('stayview.availableCredit') }}</span>
                    <strong>{{ curCode() }} {{ fmtNum(creditorAvailable, 2) }}</strong>
                  </div>
                  <div class="sv-credit-row">
                    <span class="muted">{{ $t('stayview.currentBalance') }}</span>
                    <strong>{{ curCode() }} {{ fmtNum(creditorBalance, 2) }}</strong>
                  </div>
                  <div class="sv-credit-row" :class="{ 'sv-credit-over': creditExceeded }">
                    <span class="muted">{{ $t('stayview.remainingCredit') }}</span>
                    <strong>{{ curCode() }} {{ fmtNum(creditorRemaining, 2) }}</strong>
                  </div>
                  <p v-if="creditExceeded" class="sv-credit-alert" role="alert">
                    <i class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ $t('stayview.creditExceeded') }}
                  </p>
                </div>
              </template>

              <template v-else>
                <label class="sv-field">
                  <span>{{ $t('stayview.paymentAmount', { currency: curCode() }) }}</span>
                  <input v-model.number="paymentForm.amount" type="number" min="0" step="0.01" class="input"
                    data-field="amount" :class="{ 'sv-input-error': paymentErrors.amount }" required />
                  <span v-if="paymentErrors.amount" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ paymentErrors.amount }}</span>
                </label>
                <div class="sv-field">
                  <PaymentMethodSelect v-model:method="paymentForm.payment_method"
                    v-model:provider="paymentForm.payment_provider" v-model:account="paymentForm.payment_account" />
                  <span v-if="paymentErrors.payment_method || paymentErrors.payment_provider" class="sv-field-msg"
                    role="alert"><i class="fas fa-circle-exclamation" aria-hidden="true"></i> {{
                      paymentErrors.payment_method || paymentErrors.payment_provider }}</span>
                </div>
                <label v-if="paymentForm.payment_method === 'bank'" class="sv-field">
                  <span>{{ $t('paymentFields.transactionReference') }}</span>
                  <input v-model="paymentForm.transaction_reference" type="text" class="input"
                    data-field="transaction_reference"
                    :class="{ 'sv-input-error': paymentErrors.transaction_reference }"
                    :placeholder="$t('paymentFields.transactionReferencePlaceholder')" />
                  <span v-if="paymentErrors.transaction_reference" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ paymentErrors.transaction_reference
                      }}</span>
                </label>
              </template>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" :disabled="actionBusy" @click="paymentModal = false">
                {{ $t('common.close') }}
              </button>
              <button type="button" class="btn btn-primary" :disabled="actionBusy || paySubmitDisabled"
                @click="submitPayment">
                <i class="fas fa-check" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : (payMode === 'company' ? $t('stayview.postToCreditors') :
                  $t('stayview.savePayment')) }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Edit payment modal: receptionist corrects capture details of a paid row -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="paymentEditModal" class="sv-modal-backdrop" @click.self="paymentEditModal = false">
          <div class="sv-modal sv-modal-sm" role="dialog" aria-modal="true"
            :aria-label="$t('stayview.paymentEditTitle')">
            <div class="sv-modal-head bar-green">
              <span class="sv-modal-head-icon"><i class="fas fa-pen" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.paymentEditTitle') }}</h3>
                <span class="sv-modal-status">{{ activeBar?.label }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')"
                @click="paymentEditModal = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body sv-pay-edit-page">
              <label class="sv-field">
                <span>{{ $t('stayview.paymentEditAmount', { currency: curCode() }) }}</span>
                <input v-model.number="paymentEditForm.amount" type="number" min="0" step="0.01" class="input"
                  data-field="amount" :class="{ 'sv-input-error': paymentEditErrors.amount }" required />
                <span v-if="paymentEditErrors.amount" class="sv-field-msg" role="alert"><i
                    class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ paymentEditErrors.amount }}</span>
              </label>
              <label class="sv-field">
                <span>{{ $t('paymentFields.method') }}</span>
                <select v-model="paymentEditForm.payment_method" class="input" data-field="payment_method"
                  :class="{ 'sv-input-error': paymentEditErrors.payment_method }">
                  <option v-for="opt in paymentMethodOptions" :key="opt.value" :value="opt.value">{{ opt.label }}
                  </option>
                </select>
                <span v-if="paymentEditErrors.payment_method" class="sv-field-msg" role="alert"><i
                    class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ paymentEditErrors.payment_method
                    }}</span>
              </label>
              <label v-if="requiresProvider(paymentEditForm.payment_method)" class="sv-field">
                <span>{{ $t('paymentFields.provider') }}</span>
                <select v-model="paymentEditForm.payment_provider" class="input" data-field="payment_provider">
                  <option v-for="opt in paymentProviderOptions" :key="opt.value" :value="opt.value">{{ opt.label }}
                  </option>
                </select>
              </label>
              <label class="sv-field">
                <span>{{ $t('stayview.paymentEditStatus') }}</span>
                <select v-model="paymentEditForm.payment_status" class="input" data-field="payment_status">
                  <option v-for="opt in paymentStatusOptions" :key="opt.value" :value="opt.value">{{ opt.label }}
                  </option>
                </select>
              </label>
              <label v-if="paymentMethodChanged" class="sv-field sv-pay-edit-description-choice">
                <span class="sv-check-line">
                  <input v-model="paymentEditDescriptionWanted" type="checkbox" />
                  {{ $t('stayview.paymentEditUpdateDescription') }}
                </span>
              </label>
              <label v-if="!paymentMethodChanged || paymentEditDescriptionWanted" class="sv-field">
                <span>{{ paymentMethodChanged ? $t('stayview.paymentEditDescription') : $t('common.notes') }}</span>
                <textarea v-model="paymentEditForm.notes" class="input" rows="2" data-field="notes"
                  :class="{ 'sv-input-error': paymentEditErrors.notes }"></textarea>
                <span v-if="paymentEditErrors.notes" class="sv-field-msg" role="alert"><i
                    class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ paymentEditErrors.notes }}</span>
                <span v-else-if="paymentMethodChanged" class="sv-field-hint muted">{{
                  $t('stayview.paymentEditDescriptionHint') }}</span>
              </label>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" :disabled="actionBusy" @click="paymentEditModal = false">
                {{ $t('common.close') }}
              </button>
              <button type="button" class="btn btn-primary sv-pay-edit-submit"
                :disabled="actionBusy || payEditSubmitDisabled" @click="submitPaymentEdit">
                <i class="fas fa-check" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : $t('stayview.paymentEditSave') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="paymentHistoryModal" class="sv-modal-backdrop" @click.self="paymentHistoryModal = false">
          <div class="sv-modal sv-modal-sm" role="dialog" aria-modal="true"
            :aria-label="$t('stayview.paymentEditHistoryTitle')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-clock-rotate-left" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.paymentEditHistoryTitle') }}</h3>
                <span class="sv-modal-status">{{ curCode() }} {{ fmtNum(paymentHistoryTarget?.payment?.amount ?? 0, 2)
                }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')"
                @click="paymentHistoryModal = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body sv-payment-history">
              <template v-if="paymentHistoryEntries.length">
                <article v-for="(update, index) in paymentHistoryEntries" :key="update.created_at + '-' + index"
                  class="sv-payment-history-item" :class="{ 'is-current': index === 0 }">
                  <header>
                    <strong>{{ index === 0 ? $t('stayview.paymentEditCurrent') : $t('stayview.paymentEditPrevious')
                      }}</strong>
                    <span>{{ update.actor || '—' }} · {{ fmtDate(update.created_at) }}</span>
                  </header>
                  <div v-for="change in update.changes" :key="change.field" class="sv-payment-history-change">
                    <span class="sv-payment-history-field">{{ paymentHistoryFieldLabel(change.field) }}</span>
                    <span class="sv-payment-history-from">{{ paymentHistoryValue(change.field, change.from) }}</span>
                    <i class="fas fa-arrow-right" aria-hidden="true"></i>
                    <span class="sv-payment-history-to">{{ paymentHistoryValue(change.field, change.to) }}</span>
                  </div>
                </article>
              </template>
              <div v-else class="sv-modal-row muted">
                <i class="fas fa-circle-info" aria-hidden="true"></i>
                <span>{{ $t('stayview.paymentEditHistoryEmpty') }}</span>
              </div>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" @click="paymentHistoryModal = false">
                {{ $t('common.close') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Invoice print breakdown preview for the folio shown in the switcher -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="invoicePreviewOpen" class="sv-modal-backdrop" @click.self="invoicePreviewOpen = false">
          <div class="sv-modal sv-modal-sm" role="dialog" aria-modal="true"
            :aria-label="$t('stayview.printInvoiceBreakdownTitle')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-print" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.printInvoiceBreakdownTitle') }}</h3>
                <span class="sv-modal-status">{{ invoicePreviewHeader.code }} · {{ invoicePreviewHeader.guest }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')"
                @click="invoicePreviewOpen = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <div v-if="invoicePreviewLoading" class="sv-modal-row muted">
                <i class="fas fa-spinner fa-spin" aria-hidden="true"></i>
                <span>{{ $t('common.loading') }}</span>
              </div>
              <template v-else-if="invoiceBreakdown">
                <p class="sv-cap sv-note">{{ $t('stayview.printBreakdownHint') }}</p>
                <table class="sv-print-breakdown">
                  <tbody>
                    <tr>
                      <td>{{ $t('stayview.totalRoomCharges') }}</td>
                      <td class="num">{{ curCode() }} {{ fmtNum(invoiceBreakdown.roomCharges, 2) }}</td>
                    </tr>
                    <tr>
                      <td>{{ $t('stayview.totalPaid') }}</td>
                      <td class="num">{{ curCode() }} {{ fmtNum(invoiceBreakdown.paid, 2) }}</td>
                    </tr>
                    <tr v-if="invoiceBreakdown.refund > 0" class="sv-refund-pos">
                      <td>{{ $t('stayview.refundLine') }}</td>
                      <td class="num">− {{ curCode() }} {{ fmtNum(invoiceBreakdown.refund, 2) }}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>{{ $t('stayview.balance') }}</td>
                      <td class="num">{{ curCode() }} {{ fmtNum(invoiceBreakdown.net, 2) }}</td>
                    </tr>
                  </tfoot>
                </table>
              </template>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" :disabled="invoicePreviewLoading"
                @click="invoicePreviewOpen = false">
                {{ $t('common.close') }}
              </button>
              <button type="button" class="btn btn-primary sv-breakdown-print"
                :disabled="printBusy || !invoiceBreakdown" @click="printInvoiceBreakdown">
                <i class="fas fa-print" aria-hidden="true"></i>
                {{ printBusy ? $t('invoices.preparing') : $t('stayview.printInvoiceBreakdown') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Amend stay / room move modal -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="amendModal" class="sv-modal-backdrop" @click.self="amendModal = false">
          <div class="sv-modal sv-modal-sm" role="dialog" aria-modal="true" :aria-label="$t('stayview.amendStay')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-calendar-check" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ amendIsRoomMove ? $t('stayview.roomMove') : $t('stayview.amendStay') }}</h3>
                <span class="sv-modal-status">{{ activeBar?.label }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="amendModal = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <div class="sv-tab-section">{{ $t('stayview.guestName') }}</div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('reservations.firstName') }}</span>
                  <input v-model="amendForm.first_name" type="text" class="input" data-field="first_name"
                    :class="{ 'sv-input-error': amendErrors.first_name }" required />
                  <span v-if="amendErrors.first_name" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ amendErrors.first_name }}</span>
                </label>
                <label class="sv-field">
                  <span>{{ $t('reservations.lastName') }}</span>
                  <input v-model="amendForm.last_name" type="text" class="input" data-field="last_name"
                    :class="{ 'sv-input-error': amendErrors.last_name }" required />
                  <span v-if="amendErrors.last_name" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ amendErrors.last_name }}</span>
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('stayview.phone') }}</span>
                  <PhoneInput v-model="amendForm.guest_phone" v-model:countryCode="amendForm.country_code"
                    :error="amendErrors.guest_phone" />
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.email') }}</span>
                  <input v-model="amendForm.guest_email" type="email" class="input" data-field="guest_email"
                    :class="{ 'sv-input-error': amendErrors.guest_email }" />
                  <span v-if="amendErrors.guest_email" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ amendErrors.guest_email }}</span>
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('guests.idTypeOptional') }}</span>
                  <select v-model="amendForm.id_type" class="input" data-field="id_type">
                    <option value=""></option>
                    <option value="national_id">{{ $t('guests.typeNationalId') }}</option>
                    <option value="passport">{{ $t('guests.typePassport') }}</option>
                    <option value="driving_license">{{ $t('guests.typeDriverLicense') }}</option>
                  </select>
                </label>
                <label class="sv-field">
                  <span>{{ $t('guests.idNumber') }}</span>
                  <input v-model="amendForm.id_number" type="text" class="input" data-field="id_number" />
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('guests.nationality') }}</span>
                  <input v-model="amendForm.nationality" type="text" class="input" data-field="nationality" />
                </label>
                <label class="sv-field">
                  <span>{{ $t('guests.vipStatus') }}</span>
                  <label class="sv-checkbox">
                    <input v-model="amendForm.vip_status" type="checkbox" data-field="vip_status" />
                    <span>{{ $t('guests.typeVip') }}</span>
                  </label>
                </label>
              </div>
              <div class="sv-tab-section">{{ $t('stayview.room') }}</div>
              <div v-if="amendIsGroup" class="sv-room-summary">
                <div class="sv-room-summary-head">
                  <i class="fas fa-layer-group" aria-hidden="true"></i>
                  {{ $t('stayview.amendGroupRooms', { count: amendGroupRooms.length }) }}
                </div>
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                  <i class="fas fa-arrow-down-wide-short" style="color:#005eb8;font-size:12px;"></i>
                  <label style="font-size:12px;color:#555;">{{ $t('stayview.sortBy') }}</label>
                  <select v-model="amendRoomSort" class="input" style="max-width:190px;padding:2px 6px;font-size:12px;">
                    <option v-for="opt in roomSortOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
                  </select>
                  <span style="font-size:12px;color:#555;">{{ $t('stayview.roomsSelected', {
                    count:
                      amendSelectedRoomIds.length
                  }) }}</span>
                </div>
                <div class="sv-room-picker-grid">
                  <div v-for="room in amendGroupRoomOptions" :key="room.value" class="sv-room-picker-item">
                    <label class="sv-room-picker-label">
                      <input type="checkbox" :value="room.value" v-model="amendSelectedRoomIds" />
                      <span>{{ room.guest_name || $t('stayview.guestName') }} · {{ room.room_number }}<template
                          v-if="room.room_type"> · {{ roomTypeLabel(room.room_type) }}</template></span>
                      <span v-if="room.is_primary" class="sv-tag-primary">{{ $t('stayview.primaryRoom') }}</span>
                    </label>
                    <button type="button" class="sv-room-focus" data-test="amend-focus-guest"
                      @click="focusAmendRoom(room)">
                      <i class="fas fa-user-pen" aria-hidden="true"></i> {{ $t('stayview.amendThisGuest') }}
                    </button>
                  </div>
                </div>
                <div style="margin-top:4px;font-size:11px;color:#888;">
                  <i class="fas fa-circle-info" aria-hidden="true"></i> {{ amendIsRoomMove ?
                    $t('stayview.roomMoveIndividualHint') : $t('stayview.amendIndividualHint') }}
                </div>
                <span v-if="amendErrors.room_id" class="sv-field-msg" role="alert"><i class="fas fa-circle-exclamation"
                    aria-hidden="true"></i> {{ amendErrors.room_id }}</span>
              </div>
              <label v-if="!amendIsGroup || amendIsRoomMove" class="sv-field">
                <span>{{ $t('stayview.room') }}</span>
                <SearchableSelect v-model="amendForm.room_id" :options="roomMoveOptions"
                  :search-placeholder="$t('stayview.searchRoom')" force-search />
                <span v-if="amendErrors.room_id" class="sv-field-msg" role="alert"><i class="fas fa-circle-exclamation"
                    aria-hidden="true"></i> {{ amendErrors.room_id }}</span>
              </label>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('stayview.arrival') }}</span>
                  <input v-model="amendForm.check_in_date" type="date" class="input" data-field="check_in_date"
                    :class="{ 'sv-input-error': amendErrors.check_in_date }" required />
                  <span v-if="amendErrors.check_in_date" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ amendErrors.check_in_date }}</span>
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.departure') }}</span>
                  <input v-model="amendForm.check_out_date" type="date" class="input" data-field="check_out_date"
                    :class="{ 'sv-input-error': amendErrors.check_out_date }" required />
                  <span v-if="amendErrors.check_out_date" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ amendErrors.check_out_date }}</span>
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('reservations.adultsLabel') }}</span>
                  <input v-model.number="amendForm.num_adults" type="number" min="1" class="input"
                    data-field="num_adults" :class="{ 'sv-input-error': amendErrors.num_adults }" required />
                  <span v-if="amendErrors.num_adults" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ amendErrors.num_adults }}</span>
                </label>
                <label class="sv-field">
                  <span>{{ $t('reservations.childrenLabel') }}</span>
                  <input v-model.number="amendForm.num_children" type="number" min="0" class="input"
                    data-field="num_children" :class="{ 'sv-input-error': amendErrors.num_children }" />
                  <span v-if="amendErrors.num_children" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ amendErrors.num_children }}</span>
                </label>
              </div>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" :disabled="actionBusy" @click="amendModal = false">
                {{ $t('common.close') }}
              </button>
              <button type="button" class="btn btn-primary" :disabled="actionBusy" @click="submitAmend">
                <i class="fas fa-check" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : $t('stayview.saveAmend') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Add charges modal for the active stay -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="chargeModal" class="sv-modal-backdrop" @click.self="chargeModal = false">
          <div class="sv-modal sv-modal-sm sv-modal-compact sv-modal-action" role="dialog" aria-modal="true"
            :aria-label="$t('stayview.addCharges')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-receipt" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.chargeTitle') }}</h3>
                <span class="sv-modal-status">{{ activeBar?.label }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')"
                @click="chargeModal = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <label class="sv-field">
                <span>{{ $t('stayview.chargeDescription') }}</span>
                <input v-model="chargeForm.description" type="text" class="input" data-field="description"
                  :class="{ 'sv-input-error': chargeErrors.description }" required maxlength="255" />
                <span v-if="chargeErrors.description" class="sv-field-msg" role="alert"><i
                    class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ chargeErrors.description }}</span>
              </label>
              <label class="sv-field">
                <span>{{ $t('stayview.paymentAmount', { currency: curCode() }) }}</span>
                <input v-model.number="chargeForm.amount" type="number" min="0" step="0.01" class="input"
                  data-field="amount" :class="{ 'sv-input-error': chargeErrors.amount }" required />
                <span v-if="chargeErrors.amount" class="sv-field-msg" role="alert"><i class="fas fa-circle-exclamation"
                    aria-hidden="true"></i> {{ chargeErrors.amount }}</span>
              </label>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" :disabled="actionBusy" @click="chargeModal = false">
                {{ $t('common.close') }}
              </button>
              <button type="button" class="btn btn-primary"
                :disabled="actionBusy || !chargeForm.description || !(chargeForm.amount > 0)" @click="submitCharge">
                <i class="fas fa-check" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : $t('stayview.saveCharge') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Folio operations modal (discount / adjustment / inclusion / move / upload) -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="folioOp" class="sv-modal-backdrop" @click.self="folioOp = null">
          <div class="sv-modal sv-modal-sm sv-modal-compact"
            :class="folioOpIsWide(folioOp) ? 'sv-modal-op' : 'sv-modal-action'" role="dialog" aria-modal="true"
            :aria-label="folioOpTitle">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-folder-open" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ folioOpTitle }}</h3>
                <span class="sv-modal-status">{{ activeBar?.label }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="folioOp = null">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <template v-if="folioOp === 'discount'">
                <label class="sv-field">
                  <span>{{ $t('stayview.discountAmount', { currency: curCode() }) }}</span>
                  <input v-model.number="folioOpForm.amount" type="number" min="0" step="0.01" class="input"
                    data-field="amount" required />
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.folioNote') }}</span>
                  <input v-model="folioOpForm.description" type="text" class="input" data-field="description"
                    maxlength="255" />
                </label>
              </template>
              <template v-else-if="folioOp === 'adjustment'">
                <label class="sv-field">
                  <span>{{ $t('stayview.adjustmentAmount', { currency: curCode() }) }}</span>
                  <input v-model.number="folioOpForm.amount" type="number" step="0.01" class="input" data-field="amount"
                    placeholder="+… / −…" required />
                </label>
                <p class="sv-cap sv-note">{{ $t('stayview.adjustmentHint') }}</p>
                <label class="sv-field">
                  <span>{{ $t('stayview.folioNote') }}</span>
                  <input v-model="folioOpForm.description" type="text" class="input" data-field="description"
                    maxlength="255" />
                </label>
              </template>
              <template v-else-if="folioOp === 'inclusion'">
                <label class="sv-field">
                  <span>{{ $t('stayview.chargeDescription') }}</span>
                  <input v-model="folioOpForm.description" type="text" class="input" data-field="description" required
                    maxlength="255" />
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.adjustmentAmount', { currency: curCode() }) }}</span>
                  <input v-model.number="folioOpForm.amount" type="number" min="0" step="0.01" class="input"
                    data-field="amount" :placeholder="$t('stayview.inclusionAmountHint', { currency: curCode() })" />
                </label>
                <p class="sv-cap sv-note">{{ $t('stayview.inclusionHint') }}</p>
              </template>
              <template v-else-if="folioOp === 'deposit'">
                <label class="sv-field">
                  <span>{{ $t('stayview.paymentAmount', { currency: curCode() }) }}</span>
                  <input v-model.number="folioOpForm.amount" type="number" min="0" step="0.01" class="input"
                    data-field="amount" required />
                </label>
                <div class="sv-field">
                  <PaymentMethodSelect v-model:method="folioOpForm.payment_method"
                    v-model:provider="folioOpForm.payment_provider" v-model:account="folioOpForm.payment_account" />
                </div>
                <p class="sv-cap sv-note">{{ $t('stayview.depositHint') }}</p>
              </template>
              <template v-else-if="folioOp === 'refund'">
                <p class="sv-cap sv-note">{{ $t('stayview.refundHint') }}</p>
                <div v-if="!refundablePayments.length" class="sv-modal-row muted">
                  <span>{{ $t('stayview.noRefundablePayments') }}</span>
                </div>
                <div v-else class="sv-split-ops">
                  <label v-for="p in refundablePayments" :key="p.payment_id" class="sv-split-op"
                    :class="{ checked: folioOpForm.payment_id === p.payment_id }">
                    <input type="radio" :value="p.payment_id" v-model="folioOpForm.payment_id" />
                    <span class="sv-split-op-text">
                      <span class="sv-cap">{{ formatDateDMY(p.date) }} · {{ paymentDescription(p) }}</span>
                      <span class="sv-cap sv-muted">{{ p.transaction_reference || '—' }}</span>
                    </span>
                    <strong class="num">{{ curCode() }} {{ fmtNum(p.amount, 2) }}</strong>
                  </label>
                </div>
              </template>
              <template v-else-if="folioOp === 'move'">
                <div class="sv-move-switch">
                  <button v-for="m in moveModes" :key="m.key" type="button" class="sv-status-btn"
                    :class="{ active: folioMoveMode === m.key }" :disabled="actionBusy || newFolioBusy"
                    @click="setMoveMode(m.key)">
                    <span class="sv-cap">{{ m.label }}</span>
                  </button>
                </div>

                <div class="sv-split-panel">
                  <div class="sv-split-side">
                    <div class="sv-split-head">
                      <strong>{{ $t('stayview.splitSourceLabel') }}</strong>
                      <label class="sv-split-any">
                        <input type="checkbox" :checked="allOpsSelected"
                          :disabled="!moveSourceOptions.length || actionBusy || newFolioBusy" @change="toggleAllOps" />
                        <span class="sv-cap">{{ $t('stayview.selectAll') }}</span>
                      </label>
                    </div>
                    <div v-if="folioLoading" class="sv-modal-row muted">
                      <i class="fas fa-spinner fa-spin" aria-hidden="true"></i>
                      <span>{{ $t('common.loading') }}</span>
                    </div>
                    <div v-else-if="!moveSourceOptions.length" class="sv-modal-row muted">
                      <span>{{ $t('stayview.noFolioOps') }}</span>
                    </div>
                    <div v-else class="sv-split-ops">
                      <label v-for="e in moveSourceOptions" :key="e.moveId" class="sv-split-op"
                        :class="{ locked: !e.selectable }">
                        <input type="checkbox" :value="e.moveId" v-model="moveSelected"
                          :disabled="!e.selectable || actionBusy || newFolioBusy" />
                        <span class="sv-split-op-text">
                          <span class="sv-cap">{{ formatDateDMY(e.date) }} · {{ e.particular }}</span>
                          <span class="sv-cap sv-muted">{{ e.description }}</span>
                        </span>
                        <strong class="num">{{ e.credit ? '−' : '' }}{{ curCode() }} {{ fmtNum(e.amount, 2) }}</strong>
                      </label>
                    </div>
                  </div>

                  <div class="sv-split-arrow" aria-hidden="false">
                    <div class="sv-split-arrow-bar"></div>
                    <button type="button" class="sv-arrow-btn"
                      :disabled="actionBusy || newFolioBusy || !moveSelected.length || !moveTarget"
                      :title="$t('stayview.moveSelectedOps')" @click="moveSelectedOps">
                      <i class="fas fa-arrow-right" aria-hidden="true"></i>
                    </button>
                    <div class="sv-split-arrow-bar"></div>
                  </div>

                  <div class="sv-split-side">
                    <div class="sv-split-head">
                      <strong>{{ $t('stayview.splitTargetLabel') }}</strong>
                      <span v-if="moveTargetObj" class="sv-cap sv-muted">{{ moveTargetObj.folio_code }}</span>
                    </div>
                    <div class="sv-split-search">
                      <input v-model="moveTargetSearch" type="text" class="input"
                        :placeholder="$t('stayview.splitSearchPlaceholder')" @keyup.enter="searchFolioTargets" />
                      <button type="button" class="btn btn-secondary btn-sm" :disabled="moveTargetLoading"
                        @click="searchFolioTargets">
                        <i class="fas fa-magnifying-glass" aria-hidden="true"></i>
                      </button>
                    </div>
                    {/* The created folio is targetable from any move mode once it
                    exists — show the open-new-folio shortcut on SPLIT/CUT too so
                    the receptionist can split a bill onto a brand-new folio. */}
                    <button v-if="folioMoveMode !== 'transfer'" type="button"
                      class="btn btn-secondary btn-sm sv-new-folio-btn" :disabled="newFolioBusy || actionBusy"
                      @click="createNewFolioTarget">
                      <i class="fas fa-plus" aria-hidden="true"></i> {{ newFolioBusy ? $t('common.loading') :
                        $t('stayview.openNewFolio') }}
                    </button>
                    <div v-if="moveTargetLoading" class="sv-modal-row muted">
                      <i class="fas fa-spinner fa-spin" aria-hidden="true"></i>
                      <span>{{ $t('common.loading') }}</span>
                    </div>
                    <div v-else-if="!moveTargets.length" class="sv-modal-row muted">
                      <span>{{ $t('stayview.noFolioTargets') }}</span>
                    </div>
                    <div v-else class="sv-split-ops">
                      <label v-for="tt in moveTargets" :key="tt.reservation_id" class="sv-split-op sv-split-target"
                        :class="{ checked: moveTarget === tt.reservation_id }">
                        <input type="radio" :value="tt.reservation_id" v-model="moveTarget"
                          :disabled="actionBusy || newFolioBusy || tt.reservation_id === activeBar?.id" />
                        <span class="sv-split-op-text">
                          <span><strong>{{ tt.guest_name || '—' }}</strong> <span class="sv-cap">· {{ tt.folio_code
                              }}</span></span>
                          <span class="sv-cap sv-muted">{{ tt.room_number || '—' }} · {{ humanizeValue(tt.status || '') }}</span>
                        </span>
                        <span class="sv-cap num">{{ tt.balance_due !== undefined && tt.balance_due !== null
                          ? `${curCode()} ${fmtNum(tt.balance_due, 0)}`
                          : '' }}</span>
                      </label>
                    </div>
                  </div>
                </div>

                <div v-if="moveSelected.length" class="sv-move-summary">
                  <span>{{ $t('stayview.selectedOpsTotal') }}:
                    <strong>{{ curCode() }} {{ fmtNum(moveSelectedTotal, 2) }}</strong>
                  </span>
                  <span v-if="moveTargetObj" class="sv-cap">
                    <i class="fas fa-arrow-right" aria-hidden="true"></i>
                    {{ moveTargetObj.guest_name || '—' }} · {{ moveTargetObj.folio_code }} ({{ moveTargetObj.room_number
                      || '—' }})
                  </span>
                </div>

                <label class="sv-field">
                  <span>{{ $t('stayview.folioNote') }}</span>
                  <input v-model="folioOpForm.description" type="text" class="input" data-field="description"
                    maxlength="255" />
                </label>
              </template>
              <template v-else>
                <label class="sv-field">
                  <span>{{ $t('stayview.chooseFiles') }}</span>
                  <input type="file" class="input" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    multiple @change="onFolioFilesPick" />
                </label>
                <ul v-if="folioOpForm.files.length" class="sv-file-list">
                  <li v-for="(f, i) in folioOpForm.files" :key="i">
                    <span>{{ f.name }}</span>
                    <span class="sv-muted-cell sv-cap">{{ (f.size / 1024).toFixed(0) }} KB</span>
                  </li>
                </ul>
                <p v-else class="sv-cap sv-note">{{ $t('stayview.noFiles') }}</p>
              </template>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" :disabled="actionBusy" @click="folioOp = null">
                {{ $t('common.close') }}
              </button>
              <button type="button" class="btn btn-primary" :disabled="actionBusy || !folioOpCanPost"
                @click="submitFolioOp">
                <i class="fas fa-check" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : folioOpPostLabel }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Edit folio entry modal: reword the note or fix the posted amount -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="folioEdit" class="sv-modal-backdrop" @click.self="folioEdit = null">
          <div class="sv-modal sv-modal-sm" role="dialog" aria-modal="true" :aria-label="$t('folio.edit')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-pen" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('folio.editTitle') }}</h3>
                <span class="sv-modal-status">{{ activeBar?.label }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="folioEdit = null">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <label class="sv-field">
                <span>{{ $t('folio.description') }}</span>
                <input v-model="folioEditForm.description" type="text" class="input" data-field="description"
                  :class="{ 'sv-input-error': folioEditErrors.description }" required maxlength="255" />
                <span v-if="folioEditErrors.description" class="sv-field-msg" role="alert"><i
                    class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ folioEditErrors.description }}</span>
              </label>
              <label class="sv-field">
                <span>{{ $t('folio.amount') }}</span>
                <input v-model.number="folioEditForm.amount" type="number" min="0" step="0.01" class="input"
                  data-field="amount" :class="{ 'sv-input-error': folioEditErrors.amount }" required />
                <span v-if="folioEditErrors.amount" class="sv-field-msg" role="alert"><i
                    class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ folioEditErrors.amount }}</span>
              </label>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" :disabled="actionBusy" @click="folioEdit = null">
                {{ $t('common.close') }}
              </button>
              <button type="button" class="btn btn-primary" :disabled="actionBusy || !folioEditCanSave()"
                @click="submitEditEntry">
                <i class="fas fa-check" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : $t('folio.save') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- View folio entry modal: read-only detail of an operation row -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="folioView" class="sv-modal-backdrop" @click.self="folioView = null">
          <div class="sv-modal sv-modal-sm" :class="{ 'sv-modal-receipt': viewEntryReceipt }" role="dialog"
            aria-modal="true" :aria-label="$t('folio.view')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-eye" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('folio.viewTitle') }}</h3>
                <span class="sv-modal-status">{{ activeBar?.label }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="folioView = null">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <template v-if="viewEntryReceipt">
                <div class="sv-receipt">
                  <div class="sv-receipt-head">
                    <div class="sv-receipt-hotel">{{ hotelName }}</div>
                    <div v-if="tenantPlace">
                      <span class="sv-receipt-line">{{ tenantAddress }}</span>
                      <span class="sv-receipt-line">{{ tenantContact }}</span>
                    </div>
                  </div>
                  <div class="sv-receipt-meta">
                    <div class="sv-receipt-meta-row">
                      <span class="sv-receipt-key">{{ $t('folio.receiptNo') }}</span>
                      <span class="sv-receipt-val">{{ viewEntryReceipt.receiptNo }}</span>
                      <span class="sv-receipt-key">{{ $t('folio.date') }}</span>
                      <span class="sv-receipt-val">{{ viewEntryReceipt.date }}</span>
                    </div>
                    <div class="sv-receipt-meta-row">
                      <span class="sv-receipt-key">{{ $t('stayview.room') }}</span>
                      <span class="sv-receipt-val">{{ viewEntryReceipt.room }}</span>
                      <span class="sv-receipt-key">{{ $t('folio.time') }}</span>
                      <span class="sv-receipt-val">{{ viewEntryReceipt.time }}</span>
                    </div>
                    <div class="sv-receipt-meta-row">
                      <span class="sv-receipt-key">{{ $t('folio.serviceTable') }}</span>
                      <span class="sv-receipt-val">{{ viewEntryReceipt.serviceTable || '—' }}</span>
                      <span class="sv-receipt-key">{{ $t('folio.guestName') }}</span>
                      <span class="sv-receipt-val">{{ viewEntryReceipt.guest }}</span>
                    </div>
                    <div class="sv-receipt-meta-row">
                      <span class="sv-receipt-key">{{ $t('folio.roomNo') }}</span>
                      <span class="sv-receipt-val">{{ viewEntryReceipt.room || '—' }}</span>
                    </div>
                  </div>
                  <table class="sv-receipt-items">
                    <thead>
                      <tr>
                        <th>{{ $t('folio.itemName') }}</th>
                        <th>{{ $t('folio.category') }}</th>
                        <th class="num">{{ $t('folio.qty') }}</th>
                        <th class="num">{{ $t('folio.amount') }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(it, i) in viewEntryReceipt.items" :key="i">
                        <td>{{ it.item_name }}</td>
                        <td>{{ humanizeValue(it.category || '—') }}</td>
                        <td class="num">{{ it.quantity }}</td>
                        <td class="num">{{ curCode() }} {{ fmtNum(it.subtotal, 2) }}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div class="sv-receipt-totals">
                    <div class="sv-receipt-total-row">
                      <span>{{ $t('folio.billAmount') }}</span>
                      <strong>{{ curCode() }} {{ fmtNum(viewEntryReceipt.billAmount ?? viewEntryReceipt.amount, 2)
                      }}</strong>
                    </div>
                    <div class="sv-receipt-total-row">
                      <span>{{ $t('folio.tax') }}</span>
                      <strong>—</strong>
                    </div>
                    <div class="sv-receipt-total-row sv-receipt-total-pay">
                      <span>{{ $t('folio.totalPayable') }}</span>
                      <strong>{{ curCode() }} {{ fmtNum(viewEntryReceipt.amount, 2) }}</strong>
                    </div>
                  </div>
                </div>
              </template>
              <div v-else class="sv-detail-list">
                <div class="sv-detail-row">
                  <span class="sv-cap muted">{{ $t('folio.date') }}</span>
                  <strong>{{ viewEntryLine }}</strong>
                </div>
                <div class="sv-detail-row">
                  <span class="sv-cap muted">{{ $t('folio.particular') }}</span>
                  <strong>{{ folioView?.particular }}</strong>
                </div>
                <div class="sv-detail-row">
                  <span class="sv-cap muted">{{ $t('folio.description') }}</span>
                  <strong>{{ viewEntryDescription }}</strong>
                </div>
                <div class="sv-detail-row">
                  <span class="sv-cap muted">{{ $t('folio.user') }}</span>
                  <strong>{{ folioView?.user }}</strong>
                </div>
                <div class="sv-detail-row">
                  <span class="sv-cap muted">{{ $t('folio.amount') }}</span>
                  <strong :class="folioView?.credit ? 'sv-amount-credit' : 'sv-amount-charge'">
                    {{ folioView?.credit ? '−' : '' }}{{ curCode() }} {{ fmtNum(folioView?.amount ?? 0, 2) }}
                  </strong>
                </div>
              </div>
              <p v-if="!viewEntryReceipt" class="sv-cap sv-note">{{ $t('folio.viewHint') }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" @click="folioView = null">
                {{ $t('common.close') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Void reservation modal -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="voidOpen" class="sv-modal-backdrop" @click.self="voidOpen = false">
          <div class="sv-modal sv-modal-sm" role="dialog" aria-modal="true"
            :aria-label="$t('stayview.voidReservation')">
            <div class="sv-modal-head bar-red">
              <span class="sv-modal-head-icon"><i class="fas fa-trash-can" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.voidTitle') }}</h3>
                <span class="sv-modal-status">{{ activeBar?.label }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="voidOpen = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <p class="sv-void-hint">{{ $t('stayview.voidHint') }}</p>
              <label class="sv-field">
                <span>{{ $t('stayview.voidReason') }}</span>
                <textarea v-model="voidReason" class="input" rows="3" maxlength="255" required
                  :placeholder="$t('stayview.voidReasonPlaceholder')"></textarea>
              </label>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" :disabled="actionBusy" @click="voidOpen = false">
                {{ $t('common.close') }}
              </button>
              <button type="button" class="btn sv-modal-danger" :disabled="actionBusy || !voidReason.trim()"
                @click="confirmVoid">
                {{ actionBusy ? $t('common.loading') : $t('stayview.confirmVoid') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- New booking modal: create a reservation without leaving the chart -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="bookingModal" class="sv-modal-backdrop" @click.self="closeBookingModal">
          <div class="sv-modal sv-modal-lg" role="dialog" aria-modal="true" :aria-label="$t('stayview.newBooking')">
            <div class="sv-modal-head bar-green">
              <span class="sv-modal-head-icon"><i class="fas fa-calendar-plus" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.newBooking') }}</h3>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="closeBookingModal">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('reservations.firstName') }}</span>
                  <input v-model="bookingForm.first_name" type="text" class="input" data-field="first_name"
                    :class="{ 'sv-input-error': bookingErrors.first_name }" required />
                  <span v-if="bookingErrors.first_name" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ bookingErrors.first_name }}</span>
                </label>
                <label class="sv-field">
                  <span>{{ $t('reservations.lastName') }}</span>
                  <input v-model="bookingForm.last_name" type="text" class="input" data-field="last_name"
                    :class="{ 'sv-input-error': bookingErrors.last_name }" required />
                  <span v-if="bookingErrors.last_name" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ bookingErrors.last_name }}</span>
                </label>
              </div>
              <div
                v-if="bookingGuestLookup.matches && bookingGuestLookup.matches.length > 0 && !bookingGuestLookup.found"
                class="sv-field" style="gap:4px; grid-column: 1 / -1;">
                <span class="sv-field-hint muted">{{ $t('guests.selectExisting') || 'Select existing guest' }}</span>
                <input :placeholder="$t('common.search') || 'Search'" type="text" class="input"
                  @input="(e) => { bookingGuestLookup._filter = e.target.value || '' }" />
                <div
                  style="display:flex; flex-direction:column; gap:4px; max-height:200px; overflow:auto; border:1px solid var(--sv-border,#d7dde8); border-radius:6px; padding:4px;">
                  <button v-for="gm in (bookingGuestLookup.matches || []).filter(gm => {
                    const f = (bookingGuestLookup._filter || '').toLowerCase()
                    if (!f) return true
                    const name = (gm.full_name || ((gm.first_name || '') + ' ' + (gm.last_name || '')).trim()).toLowerCase()
                    const phone = String(gm.phone || gm.phone_number || '').toLowerCase()
                    const email = String(gm.email || '').toLowerCase()
                    return name.includes(f) || phone.includes(f) || email.includes(f)
                  })" :key="gm.guest_id" type="button" class="btn btn-ghost btn-sm"
                    style="justify-content:flex-start; text-align:left;" @click="applyGuestToBooking(gm)">
                    <span style="font-weight:600;">{{ gm.full_name || ((gm.first_name || '') + ' ' +
                      (gm.last_name || '')).trim() }}</span>
                    <span class="muted" style="margin-left:8px;">{{ gm.phone || gm.phone_number || '' }}</span>
                    <span v-if="gm.email" class="muted" style="margin-left:8px;">{{ gm.email }}</span>
                  </button>
                </div>
              </div>
              <label class="sv-field">
                <span>{{ $t('reservations.guestPhone') }}</span>
                <PhoneInput v-model="bookingForm.guest_phone" v-model:countryCode="bookingForm.country_code"
                  :error="bookingErrors.guest_phone" required />
                <span v-if="bookingGuestLookup.loading" class="sv-field-hint muted"><i
                    class="fas fa-spinner fa-spin"></i>
                  {{ $t('common.searching') }}</span>
                <span v-else-if="bookingGuestLookup.found" class="sv-field-hint" style="color:#16a34a;"><i
                    class="fas fa-circle-check"></i> {{ $t('guests.returningGuest') || 'Returning guest found' }}: {{
                      bookingGuestLookup.found.full_name }}</span>
              </label>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('guests.idTypeOptional') }}</span>
                  <select v-model="bookingForm.id_type" class="input" data-field="id_type">
                    <option value=""></option>
                    <option value="national_id">{{ $t('guests.typeNationalId') }}</option>
                    <option value="passport">{{ $t('guests.typePassport') }}</option>
                    <option value="driving_license">{{ $t('guests.typeDriverLicense') }}</option>
                  </select>
                </label>
                <label class="sv-field">
                  <span>{{ $t('guests.idNumber') }}</span>
                  <input v-model="bookingForm.id_number" type="text" class="input" data-field="id_number"
                    :placeholder="$t('stayview.optional')" />
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('guests.vipStatus') }}</span>
                  <label class="sv-checkbox">
                    <input v-model="bookingForm.vip_status" type="checkbox" data-field="vip_status" />
                    <span>{{ $t('guests.typeVip') }}</span>
                  </label>
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('stayview.company') }}</span>
                  <input v-model="bookingForm.company_name" type="text" class="input" data-field="company_name"
                    maxlength="191" :placeholder="$t('stayview.optional')" />
                </label>
                <label class="sv-field">
                  <span>{{ $t('reservations.businessSource') }}</span>
                  <select v-model="bookingForm.business_source" class="input">
                    <option value=""></option>
                    <option v-for="src in bookingSourceOptions" :key="src.value" :value="src.value">{{ src.label }}
                    </option>
                  </select>
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field" style="grid-column: 1 / -1; width: 100%;">
                  <span>{{ $t('guests.country') }} / {{ $t('guests.city') }}</span>
                  <CountryCitySelect v-model:countryCode="bookingForm.country_code"
                    v-model:country="bookingForm.nationality" v-model:city="bookingForm.city" :required="false"
                    city-as-dropdown class="sv-cc-full" style="width:100%;" />
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('reservations.bookingType') }}</span>
                  <select v-model="bookingForm.booking_type" class="input" data-field="booking_type"
                    :class="{ 'sv-input-error': bookingErrors.booking_type }" required>
                    <option value="single">{{ $t('common.bookingTypes.single') }}</option>
                    <option value="couple">{{ $t('common.bookingTypes.couple') }}</option>
                    <option value="family">{{ $t('common.bookingTypes.family') }}</option>
                    <option value="group">{{ $t('common.bookingTypes.group') }}</option>
                  </select>
                  <span v-if="bookingErrors.booking_type" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ humanizeValue(bookingErrors.booking_type) }}</span>
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.room') }}</span>
                  <div v-if="bookingForm.booking_type === 'group' || roomSelectionsArray.length > 0"
                    class="sv-room-picker-shell">
                    <button type="button" class="btn btn-primary sv-room-picker-trigger"
                      data-testid="group-room-picker-trigger" @click="openRoomPicker">
                      <span class="sv-room-picker-trigger-main">
                        <i class="fas fa-door-open" aria-hidden="true"></i>
                        <span>{{ roomSelectionsArray.length ? $t('stayview.editRooms') : $t('stayview.selectRooms')
                        }}</span>
                      </span>
                      <span v-if="roomSelectionsArray.length" class="sv-room-picker-count">
                        {{ $t('stayview.roomsSelected', { count: roomSelectionsArray.length }) }}
                      </span>
                    </button>
                    <div v-if="roomSelectionsArray.length" class="sv-room-picker-summary">
                      <span v-for="sel in roomSelectionsArray" :key="sel.room_id" class="sv-room-picker-chip"
                        :class="{ primary: bookingForm.primary_room_id === sel.room_id }">
                        {{ sel.room_number }}
                        <span v-if="bookingForm.primary_room_id === sel.room_id" class="sv-room-picker-chip-primary">
                          {{ $t('stayview.primaryRoom') }}
                        </span>
                      </span>
                    </div>
                    <div v-else class="sv-field-hint muted">{{ $t('stayview.selectAtLeastOneRoom') }}</div>
                  </div>
                  <SearchableSelect v-else v-model="bookingForm.room_id" :options="bookingRoomOptions"
                    :search-placeholder="$t('stayview.searchRoom')" force-search style="flex:1;min-width:0;" />
                  <span v-if="bookingErrors.room_id" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ bookingErrors.room_id }}</span>
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('stayview.arrival') }}</span>
                  <input v-model="bookingForm.check_in_date" type="date" class="input" data-field="check_in_date"
                    :class="{ 'sv-input-error': bookingErrors.check_in_date }" required />
                  <span v-if="bookingErrors.check_in_date" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ bookingErrors.check_in_date }}</span>
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.departure') }}</span>
                  <input v-model="bookingForm.check_out_date" type="date" class="input" data-field="check_out_date"
                    :class="{ 'sv-input-error': bookingErrors.check_out_date }" required />
                  <span v-if="bookingErrors.check_out_date" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ bookingErrors.check_out_date
                      }}</span>
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('stayview.total') }}</span>
                  <input v-model.number="bookingForm.total_amount" type="number" min="0" step="0.01" class="input"
                    required @wheel.prevent
                    @keydown="(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()" />
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.advancePaid') }}</span>
                  <input v-model.number="bookingForm.advance_payment" type="number" min="0" step="0.01" class="input"
                    data-field="advance_payment" :class="{ 'sv-input-error': bookingErrors.advance_payment }"
                    @wheel.prevent @keydown="(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()" />
                  <span v-if="bookingErrors.advance_payment" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ bookingErrors.advance_payment
                      }}</span>
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('stayview.advanceAccount') }}</span>
                  <select v-model="bookingForm.advance_payment_method" class="input" data-field="advance_payment_method"
                    :class="{ 'sv-input-error': bookingErrors.advance_payment_method }">
                    <option value="">—</option>
                    <option v-for="opt in paymentMethodOptions" :key="opt.value" :value="opt.value">{{ opt.label }}
                    </option>
                  </select>
                  <span v-if="bookingErrors.advance_payment_method" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ bookingErrors.advance_payment_method
                      }}</span>
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.advanceDate') }}</span>
                  <input v-model="bookingForm.advance_payment_date" type="date" class="input" />
                </label>
              </div>
              <div v-if="requiresProvider(bookingForm.advance_payment_method)" class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('stayview.advanceProvider') }}</span>
                  <select v-model="bookingForm.advance_payment_provider" class="input"
                    data-field="advance_payment_provider"
                    :class="{ 'sv-input-error': bookingErrors.advance_payment_provider }">
                    <option value="">—</option>
                    <option v-for="provider in bookingAdvanceProviderOptions" :key="provider.value"
                      :value="provider.value">
                      {{ provider.label }}
                    </option>
                  </select>
                  <span v-if="bookingErrors.advance_payment_provider" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{
                        bookingErrors.advance_payment_provider
                      }}</span>
                </label>
              </div>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <!-- Walk-in → immediate check-in (green bar). Reservation → held
                   (red bar). Walk-ins only exist on the current business date,
                   so the walk-in button is disabled on any other arrival. -->
              <button type="button" class="btn sv-modal-manage sv-btn-walkin"
                :disabled="actionBusy || !bookingOnBusinessDate"
                :title="bookingOnBusinessDate ? '' : $t('stayview.walkInTodayOnly')" @click="submitBooking('walk_in')">
                <i class="fas" :class="actionBusy ? 'fa-spinner fa-spin' : 'fa-person-walking-arrow-right'"
                  aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : $t('stayview.walkIn') }}
              </button>
              <button type="button" class="btn btn-primary sv-modal-manage sv-btn-split" :disabled="actionBusy"
                @click="submitBooking('reservation')">
                <i class="fas" :class="actionBusy ? 'fa-spinner fa-spin' : 'fa-calendar-check'" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : $t('stayview.reservationAction') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="roomPickerOpen && bookingModal" class="sv-modal-backdrop sv-room-picker-backdrop"
          @click.self="roomPickerOpen = false">
          <div class="sv-modal sv-modal-lg sv-room-picker-modal" role="dialog" aria-modal="true"
            :aria-label="$t('stayview.selectRooms')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-door-open" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.selectRooms') }}</h3>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')"
                @click="roomPickerOpen = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <div class="sv-room-picker-bar">
                <div class="sv-room-picker-sort">
                  <i class="fas fa-arrow-down-wide-short" aria-hidden="true"></i>
                  <label>{{ $t('stayview.sortBy') }}</label>
                  <select v-model="roomSort" class="input">
                    <option v-for="opt in roomSortOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
                  </select>
                </div>
                <span class="sv-room-picker-count">
                  {{ $t('stayview.roomsSelected', { count: roomSelectionsArray.length }) }}
                </span>
              </div>
              <div class="sv-group-rooms">
                <div class="sv-group-col">
                  <div class="sv-group-col-head">
                    <i class="fas fa-door-open" aria-hidden="true"></i>
                    {{ $t('stayview.availableRooms') || 'Vacant rooms' }}
                  </div>
                  <div class="sv-group-list">
                    <label v-for="r in bookingRoomOptionsSorted" :key="r.value"
                      :class="['sv-group-item', { selected: roomSelectionsArray.some(s => s.room_id === r.value) }]">
                      <input type="checkbox" :value="r.value"
                        :checked="roomSelectionsArray.some(s => s.room_id === r.value)"
                        @change="toggleRoomSelection(r)" />
                      <span>{{ r.label }}</span>
                      <span v-if="bookingForm.primary_room_id === r.value" class="sv-group-primary-mark">(P)</span>
                    </label>
                    <div v-if="!bookingRoomOptionsSorted.length" class="sv-group-empty muted">
                      {{ $t('stayview.noRoomsAvailable') }}
                    </div>
                  </div>
                </div>
                <div class="sv-group-col">
                  <div class="sv-group-col-head">
                    <i class="fas fa-list-check" aria-hidden="true"></i>
                    {{ $t('stayview.selectedRooms') }} ({{ roomSelectionsArray.length }})
                  </div>
                  <div class="sv-group-list">
                    <div v-for="(sel, si) in roomSelectionsArray" :key="sel.room_id" class="sv-group-selected">
                      <div>
                        <div class="sv-group-selected-name">{{ sel.room_number }} · {{ roomTypeLabel(sel.room_type) }}
                        </div>
                        <div class="muted sv-group-selected-price">{{ curCode() }} {{ formatPrice(sel.price_per_night)
                        }}
                        </div>
                      </div>
                      <div class="sv-room-summary-tags">
                        <button v-if="bookingForm.primary_room_id !== sel.room_id" type="button" class="btn btn-xs"
                          @click="setPrimaryRoom(sel.room_id)">
                          {{ $t('stayview.makePrimary') || 'Make primary' }}
                        </button>
                        <span v-else class="sv-tag-primary">{{ $t('stayview.primaryRoom') }}</span>
                        <button type="button" class="sv-room-summary-x" @click="removeRoomFromSelection(si)"
                          :aria-label="$t('common.delete')">
                          <i class="fas fa-times" aria-hidden="true"></i>
                        </button>
                      </div>
                    </div>
                    <div v-if="!roomSelectionsArray.length" class="sv-group-empty muted">
                      {{ $t('stayview.selectRoomsFromLeft') || 'Select rooms from left' }}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-primary sv-modal-manage" @click="roomPickerOpen = false">
                <i class="fas fa-check" aria-hidden="true"></i> {{ $t('stayview.done') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Guest modal: quick guest registration -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="guestModal" class="sv-modal-backdrop" @click.self="guestModal = false">
          <div class="sv-modal" role="dialog" aria-modal="true" :aria-label="$t('stayview.registerGuest')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-user-plus" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.registerGuest') }}</h3>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="guestModal = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('stayview.firstName') }}</span>
                  <input v-model="guestForm.first_name" type="text" class="input" data-field="first_name"
                    :class="{ 'sv-input-error': guestErrors.first_name }" required />
                  <span v-if="guestErrors.first_name" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ guestErrors.first_name }}</span>
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.lastName') }}</span>
                  <input v-model="guestForm.last_name" type="text" class="input" data-field="last_name"
                    :class="{ 'sv-input-error': guestErrors.last_name }" required />
                  <span v-if="guestErrors.last_name" class="sv-field-msg" role="alert"><i
                      class="fas fa-circle-exclamation" aria-hidden="true"></i> {{ guestErrors.last_name }}</span>
                </label>
              </div>
              <label class="sv-field">
                <span>{{ $t('stayview.phone') }}</span>
                <PhoneInput v-model="guestForm.phone" v-model:countryCode="guestForm.country_code"
                  :error="guestErrors.phone" required />
              </label>
              <label class="sv-field">
                <span>{{ $t('stayview.email') }}</span>
                <input v-model="guestForm.email" type="email" class="input" data-field="email"
                  :class="{ 'sv-input-error': guestErrors.email }" />
                <span v-if="guestErrors.email" class="sv-field-msg" role="alert"><i class="fas fa-circle-exclamation"
                    aria-hidden="true"></i> {{ guestErrors.email }}</span>
              </label>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('guests.nationality') }}</span>
                  <input v-model="guestForm.nationality" type="text" class="input" data-field="nationality"
                    :placeholder="$t('stayview.optional')" />
                </label>
                <label class="sv-field">
                  <span>{{ $t('guests.idTypeOptional') }}</span>
                  <select v-model="guestForm.id_type" class="input" data-field="id_type">
                    <option value=""></option>
                    <option value="national_id">{{ $t('guests.typeNationalId') }}</option>
                    <option value="passport">{{ $t('guests.typePassport') }}</option>
                    <option value="driving_license">{{ $t('guests.typeDriverLicense') }}</option>
                  </select>
                </label>
              </div>
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('guests.idNumber') }}</span>
                  <input v-model="guestForm.id_number" type="text" class="input" data-field="id_number"
                    :placeholder="$t('stayview.optional')" />
                </label>
                <label class="sv-field">
                  <span>{{ $t('guests.vipStatus') }}</span>
                  <label class="sv-checkbox">
                    <input v-model="guestForm.vip_status" type="checkbox" data-field="vip_status" />
                    <span>{{ $t('guests.typeVip') }}</span>
                  </label>
                </label>
              </div>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-primary sv-modal-manage" :disabled="actionBusy" @click="submitGuest">
                <i class="fas fa-check" aria-hidden="true"></i>
                {{ actionBusy ? $t('common.loading') : $t('stayview.saveGuest') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Housekeeping modal: pending tasks + new task creation -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="tasksModal" class="sv-modal-backdrop" @click.self="tasksModal = false">
          <div class="sv-modal" role="dialog" aria-modal="true" :aria-label="$t('stayview.housekeeping')">
            <div class="sv-modal-head bar-red">
              <span class="sv-modal-head-icon"><i class="fas fa-broom" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.housekeeping') }}</h3>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="tasksModal = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <div class="sv-modal-section">{{ $t('stayview.openTasks') }}</div>
              <p v-if="!tasks.length" class="sv-muted">{{ $t('stayview.noTasks') }}</p>
              <div v-for="task in tasks" :key="task.task_id" class="sv-task-row">
                <span class="sv-task-room">{{ task.room?.room_number || '—' }}</span>
                <span class="sv-task-type sv-cap">{{ humanizeValue(task.task_type || 'cleaning') }}</span>
                <span class="sv-task-status">{{ humanizeValue(task.status) }}</span>
              </div>
              <p class="sv-cap sv-note">{{ $t('stayview.tasksAutoHint') }}</p>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-secondary" @click="tasksModal = false">
                {{ $t('common.close') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Room modal: room details + housekeeping status change -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="roomModal" class="sv-modal-backdrop" @click.self="roomModal = null">
          <div class="sv-modal" role="dialog" aria-modal="true" :aria-label="$t('stayview.roomDetails')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-bed" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.room') }} {{ roomModal.room_number }}</h3>
                <span class="sv-modal-status sv-cap">{{ humanizeValue(roomModal.status) }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')" @click="roomModal = null">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <div class="sv-modal-row">
                <i class="fas fa-layer-group" aria-hidden="true"></i>
                <span>{{ roomTypeLabel(roomModal.room_type) }} · {{ curCode() }} {{
                  formatPrice(roomModal.price_per_night)
                }}</span>
              </div>
              <header class="sv-dot-rules-head">
                <i class="fas fa-circle-info" aria-hidden="true"></i>
                <div>
                  <h4>{{ $t('stayview.dotLegendTitle') }}</h4>
                  <p>{{ $t('stayview.dotLegendDesc') }}</p>
                </div>
              </header>
              <ul v-if="roomModalRules.length" class="sv-dot-rules">
                <li v-for="rule in roomModalRules" :key="rule.key" class="sv-dot-rule" :class="rule.ok ? 'ok' : 'no'">
                  <i :class="rule.ok ? 'fas fa-circle-check' : 'fas fa-circle-xmark'" aria-hidden="true"></i>
                  <span>{{ $t('stayview.' + rule.key) }}</span>
                </li>
              </ul>
              <div class="sv-modal-section">{{ $t('stayview.baseStatus') }}</div>
              <div class="sv-status-grid">
                <div v-for="s in roomBaseStatusOptions" :key="s.key" class="sv-status-btn sv-status-static"
                  :class="{ active: roomBaseStatus(roomModal) === s.key }">
                  <span class="sv-room-dot" :class="s.key === 'due_out' ? 'dueout' : s.key" aria-hidden="true"></span>
                  <span class="sv-cap">{{ s.label }}</span>
                </div>
              </div>
              <p class="sv-field-hint muted">{{ $t('stayview.baseStatusHint') }}</p>

              <div class="sv-modal-section">{{ $t('stayview.housekeepingStatus') }}</div>
              <div class="sv-status-grid">
                <button type="button" class="sv-status-btn" :class="{ active: !roomIsDirty(roomModal) }"
                  :disabled="actionBusy" @click="setRoomClean">
                  <span class="sv-room-dot available" aria-hidden="true"></span>
                  <span class="sv-cap">{{ $t('stayview.clean') }}</span>
                </button>
                <button type="button" class="sv-status-btn" :class="{ active: roomIsDirty(roomModal) }"
                  :disabled="actionBusy" @click="setRoomDirty">
                  <span class="sv-room-dot dirty" aria-hidden="true"></span>
                  <span class="sv-cap">{{ $t('stayview.dirty') }}</span>
                </button>
                <button type="button" class="sv-status-btn" @click="toggleRoomBlocked" :disabled="actionBusy">
                  <span class="sv-room-dot maintenance" aria-hidden="true"></span>
                  <span class="sv-cap">{{ roomModal.status === 'maintenance' ? $t('stayview.unblockRoom') :
                    $t('stayview.blockRoom') }}</span>
                </button>
              </div>
              <p v-if="actionError" class="sv-action-error">{{ actionError }}</p>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Per-row folio actions, opened from the three-dot button. -->
    <Teleport to="body">
      <div v-if="entryMenu" class="sv-row-menu-layer" @click="closeEntryMenu">
        <ul class="sv-row-menu" role="menu" :style="{ top: entryMenu.y + 'px', left: entryMenu.x + 'px' }" @click.stop>
          <li>
            <button type="button" role="menuitem" @click="viewEntry(entryMenu.entry); closeEntryMenu()">
              <i class="fas fa-eye" aria-hidden="true"></i> {{ $t('folio.view') }}
            </button>
          </li>
          <li v-if="activeBar?.id && entryMenu.entry.entryId">
            <button type="button" role="menuitem" :disabled="entryPrintBusy === entryMenu.entry.entryId || printBusy"
              @click="printEntryInvoice(entryMenu.entry); closeEntryMenu()">
              <i class="fas fa-print" aria-hidden="true"></i> {{ $t('stayview.printEntryInvoice') }}
            </button>
          </li>
          <li v-if="entryMenu.entry.canEditAction">
            <button type="button" role="menuitem" :disabled="actionBusy" @click="requestEditEntry(entryMenu.entry)">
              <i class="fas fa-pen" aria-hidden="true"></i> {{ $t('folio.edit') }}
            </button>
          </li>
          <li v-if="entryMenu.entry.editableByPayment && canSeeFrontDesk">
            <button type="button" role="menuitem" :disabled="actionBusy" @click="openPaymentEdit(entryMenu.entry)">
              <i class="fas fa-pen" aria-hidden="true"></i> {{ $t('stayview.paymentEdit') }}
            </button>
          </li>
          <li v-if="entryMenu.entry.hasAttachment">
            <button type="button" role="menuitem" data-test="folio-attachment-view"
              :disabled="attachmentActionBusy === entryMenu.entry.entryId"
              @click="viewFolioAttachment(entryMenu.entry)">
              <i class="fas fa-paperclip" aria-hidden="true"></i> {{ $t('folio.viewAttachment') }}
            </button>
          </li>
          <li v-if="entryMenu.entry.hasAttachment">
            <button type="button" role="menuitem" data-test="folio-attachment-download"
              :disabled="attachmentActionBusy === entryMenu.entry.entryId"
              @click="downloadFolioAttachment(entryMenu.entry)">
              <i class="fas fa-download" aria-hidden="true"></i> {{ $t('folio.download') }}
            </button>
          </li>
          <li v-if="entryMenu.entry.entryId && !entryMenu.entry.moveLine && !entryMenu.entry.businessDateClosed">
            <button type="button" role="menuitem" class="danger" :disabled="actionBusy"
              @click="requestVoidEntry(entryMenu.entry)">
              <i class="fas fa-trash-can" aria-hidden="true"></i>
              {{ entryMenu.entry.hasAttachment ? $t('folio.remove') : $t('folio.void') }}
            </button>
          </li>
        </ul>
      </div>
    </Teleport>

    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="unauthorizedFolioAction" class="sv-modal-backdrop" @click.self="unauthorizedFolioAction = null">
          <div class="sv-modal sv-modal-sm" role="alertdialog" aria-modal="true"
            :aria-label="$t('folio.notAuthorizedTitle')">
            <div class="sv-modal-head sv-bar-blue">
              <div class="sv-modal-head-text">
                <h3><i class="fas fa-lock" aria-hidden="true"></i> {{ $t('folio.notAuthorizedTitle') }}</h3>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')"
                @click="unauthorizedFolioAction = null">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <p class="sv-action-error">{{ unauthorizedFolioMessage }}</p>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-primary" @click="unauthorizedFolioAction = null">
                {{ $t('common.close') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Stock ledger modal: build and print the ledger report without leaving the chart -->
    <Teleport to="body">
      <Transition name="sv-modal">
        <div v-if="ledgerModal" class="sv-modal-backdrop" @click.self="ledgerModal = false">
          <div class="sv-modal sv-modal-wide" role="dialog" aria-modal="true" :aria-label="$t('stayview.stockLedger')">
            <div class="sv-modal-head bar-blue">
              <span class="sv-modal-head-icon"><i class="fas fa-chart-line" aria-hidden="true"></i></span>
              <div class="sv-modal-head-text">
                <h3>{{ $t('stayview.stockLedger') }}</h3>
                <span class="sv-modal-status">{{ hotelName }}</span>
              </div>
              <button type="button" class="sv-modal-close" :aria-label="$t('common.close')"
                @click="ledgerModal = false">
                <i class="fas fa-times" aria-hidden="true"></i>
              </button>
            </div>
            <div class="sv-modal-body">
              <div class="sv-field-row">
                <label class="sv-field">
                  <span>{{ $t('stayview.reportFrom') }}</span>
                  <input v-model="ledgerForm.from" type="date" class="input" />
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.reportTo') }}</span>
                  <input v-model="ledgerForm.to" type="date" class="input" />
                </label>
                <label class="sv-field">
                  <span>{{ $t('stayview.category') }}</span>
                  <SearchableSelect v-model="ledgerForm.category" :options="ledgerCategoryOptions"
                    :empty-label="$t('stayview.allCategories')" force-search />
                </label>
                <label class="sv-field sv-check">
                  <input v-model="ledgerForm.ignoreZero" type="checkbox" />
                  <span>{{ $t('stayview.ignoreZero') }}</span>
                </label>
              </div>
              <p v-if="ledgerError" class="sv-action-error">{{ ledgerError }}</p>

              <!-- Generated report preview -->
              <div v-if="ledger" class="sv-ledger-preview">
                <div class="sv-ledger-head">
                  <strong>{{ hotelName }}</strong>
                  <span>{{ $t('stayview.stockLedger') }}</span>
                  <small>
                    {{ $t('stayview.date') }}: {{ ledgerForm.from }} {{ $t('stayview.reportTo').toLowerCase() }}
                    {{ ledgerForm.to }} · {{ $t('stayview.category') }}:
                    {{ ledgerForm.category || $t('stayview.allCategories') }}
                  </small>
                </div>
                <p v-if="!ledger.groups.length" class="sv-muted">{{ $t('stayview.ledgerEmpty') }}</p>
                <div v-else class="table-scroll">
                  <table class="sv-ledger-table">
                    <thead>
                      <tr>
                        <th>{{ $t('stayview.date') }}</th>
                        <th>{{ $t('stayview.tranType') }}</th>
                        <th>{{ $t('stayview.refNo') }}</th>
                        <th class="num">{{ $t('stayview.stockIn') }}</th>
                        <th class="num">{{ $t('stayview.stockOut') }}</th>
                        <th class="num">{{ $t('stayview.costPerUnit') }}</th>
                        <th class="num">{{ $t('stayview.value') }}</th>
                        <th class="num">{{ $t('stayview.stock') }}</th>
                        <th class="num">{{ $t('stayview.stockValue') }}</th>
                      </tr>
                    </thead>
                    <template v-for="group in ledger.groups" :key="group.category">
                      <tbody>
                        <tr class="cat-row">
                          <td colspan="9">{{ group.category.toUpperCase() }}</td>
                        </tr>
                        <template v-for="item in group.items" :key="item.item_id">
                          <tr class="item-row">
                            <td colspan="9">{{ item.item_name }}</td>
                          </tr>
                          <tr v-for="(row, i) in item.rows" :key="i">
                            <td>{{ row.date }}</td>
                            <td>{{ humanizeValue(row.type) }}</td>
                            <td>{{ row.ref }}</td>
                            <td class="num">{{ row.stockIn }}</td>
                            <td class="num">{{ row.stockOut }}</td>
                            <td class="num">{{ row.cost }}</td>
                            <td class="num">{{ row.value }}</td>
                            <td class="num">{{ row.stock }}</td>
                            <td class="num">{{ row.stockValue }}</td>
                          </tr>
                        </template>
                      </tbody>
                    </template>
                  </table>
                </div>
              </div>
            </div>
            <div class="sv-modal-actions">
              <button type="button" class="btn btn-primary sv-modal-manage" :disabled="ledgerBusy"
                @click="generateLedger">
                <i class="fas fa-rotate" aria-hidden="true"></i>
                {{ ledgerBusy ? $t('common.loading') : $t('stayview.generate') }}
              </button>
              <button v-if="ledger && ledger.groups.length" type="button" class="btn btn-secondary sv-modal-manage"
                @click="printLedger()">
                <i class="fas fa-print" aria-hidden="true"></i> {{ $t('stayview.print') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Dashboard alert modal for urgent notifications -->
    <AlertModal v-if="currentAlert" :show="true" :title="currentAlert.title" :body="currentAlert.body"
      :details="alertDetails" :timestamp="currentAlert.created_at" :type="alertType" @dismiss="dismissCurrentAlert" />

    <!-- Cancel dialog: a standalone room or a whole/subset of a group. -->
    <CancelReservationModal :show="showCancel" :reservation="cancelTarget" :busy="actionBusy"
      @cancel="showCancel = false" @confirm="confirmCancel" />

    <!-- Amend stay: confirm before any unticked group room is released. -->
    <ConfirmModal :show="amendReleaseConfirm" :title="$t('stayview.releaseConfirmTitle')"
      :body="$t('stayview.releaseConfirmBody', { rooms: amendReleaseNames })"
      :confirm-label="$t('stayview.releaseConfirmAction')" :busy="actionBusy" @cancel="amendReleaseConfirm = false"
      @confirm="confirmAmendRelease" />

    <!-- Return to Night Audit prompt when closing a stay opened from Night Audit. -->
    <ConfirmModal :show="returnToNightAuditModal" title="Return to Night Audit?"
      body="Return to the Night Audit page, or stay on Stayview?" confirm-label="Return to Night Audit"
      cancel-label="Stay on Stayview" @cancel="returnToNightAuditModal = false" @confirm="goBackToNightAudit" />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useNotificationStore } from '@/stores/notifications'

const route = useRoute()
const router = useRouter()
import { roomApi, reservationApi, guestApi, housekeepingApi, laundryApi, inventoryApi, paymentApi, companyApi, hotelSettingsApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import AlertModal from '@/components/AlertModal.vue'
import CancelReservationModal from '@/components/CancelReservationModal.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import SearchableSelect from '@/components/SearchableSelect.vue'
import PaymentMethodSelect from '@/components/PaymentMethodSelect.vue'
import PhoneInput from '@/components/PhoneInput.vue'
import CountryCitySelect from '@/components/CountryCitySelect.vue'
import {
  accountLabel,
  dedupeMobileAliases,
  effectivePaymentMethods,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  providersFor,
  requiresProvider,
} from '@/utils/payments'

import { folioBreakdown, isFolioRefundEntry } from '@/utils/folio'
import { displayBookingReference, normalizeBookingReference } from '@/utils/bookingReference'
import { roomOccupiedToday } from '@/utils/roomOccupancy'
import { getCountryName } from '@/utils/locations'
import { toast } from '@/utils/toast'
import { formatDateDMY, formatDateTime } from '@/utils/dates'
import { humanizeValue } from '@/utils/numbers'
import { formatPhoneGaps, formatPhoneNational, validatePhoneNumber } from '@/utils/phone'
import {
  after,
  bindBlurValidation,
  collectErrors,
  email,
  isBlank,
  minInteger,
  nonNegative,
  phone,
  positive,
  required,
} from '@/utils/formValidation'
import { useCategoriesStore } from '@/stores/categories'
import { useBusinessDateStore } from '@/stores/businessDate'
import { usePrintSettingsStore } from '@/stores/printSettings'
import { printHtmlSilently } from '@/utils/reportPrint'
import { saveBlob } from '@/utils/download'

import { useTenantCurrency } from '@/utils/currency'

const EDITABLE_PAYMENT_STATUSES = PAYMENT_STATUSES.filter((status) => !['failed', 'refunded'].includes(status))

const { curCode } = useTenantCurrency()

// The hotel's night-audit business date: every "today" on the board reads
// from here, not the browser clock, so reception agrees with the audit.
const businessDateStore = useBusinessDateStore()

const { t, te } = useI18n()
const notifStore = useNotificationStore()

// Number of day columns shown in the tape chart.
const DAYS = 14

// Number of past days shown before the business date. Panel review: "the
// business date ... should be the first column after room number", so the
// window now opens ON the business date instead of three days ahead of it —
// earlier days are reached by panning (the corner arrows or the calendar).
const PAST_DAYS = 0

/** Local-midnight Date for the hotel's business date (wall clock until loaded). */
function businessToday() {
  return parseDate(businessDateStore.current) || startOfDay(new Date())
}

/** The business date as a YYYY-MM-DD key. */
function businessTodayKey() {
  return isoKey(businessToday())
}

/** Default window start: a few days before the business date, like a stay view. */
function defaultWindowStart() {
  return addDays(businessToday(), -PAST_DAYS)
}

// Chart state: window start, room list, reservation list and search text.
const windowStart = ref(defaultWindowStart())
// Once the user has panned the window, don't yank it back when the business
// date loads or rolls over; "Today" re-centres and clears this.
let windowPinned = false
const rooms = ref([])
const reservations = ref([])
const search = ref('')
const searchOpen = ref(false)
const loading = ref(true)
const loaded = ref(false)
const error = ref('')

// Stays returned by the API for the current search term. The tape only holds
// the visible window, so without this a checked-out or far-future reservation
// can never be found from the toolbar.
const remoteReservations = ref([])
let searchTimer = null

watch(search, (value) => {
  window.clearTimeout(searchTimer)
  const q = String(value || '').trim()
  if (q.length < 2) {
    remoteReservations.value = []
    return
  }
  searchTimer = window.setTimeout(async () => {
    try {
      const res = await reservationApi.index({ search: q, per_page: 8 })
      const rows = res.data?.data ?? []
      remoteReservations.value = rows.filter(
        (r) => !['cancelled', 'no_show'].includes(r.status),
      )
    } catch {
      remoteReservations.value = []
    }
  }, 250)
})

// Live results for the toolbar search: matching stays (guest, room or
// reference) followed by matching rooms, so reception can jump straight to
// the stay/room instead of only filtering the tape.
const searchResults = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (q.length < 2) return []
  const hits = []
  const seen = new Set()
  const addStay = (r) => {
    if (!r || seen.has(r.reservation_id) || hits.length >= 6) return
    seen.add(r.reservation_id)
    const room = String(r.room?.room_number || '')
    hits.push({
      key: `res-${r.reservation_id}`,
      kind: 'reservation',
      icon: 'fas fa-bed',
      title: r.guest_name || '—',
      subtitle: [room && `${t('stayview.room')} ${room}`, displayBookingReference(r.booking_reference), r.status]
        .filter(Boolean)
        .join(' · '),
      reservation: r,
    })
  }
  // Results from outside the tape window (checked-out, reserved, future).
  for (const r of remoteReservations.value) addStay(r)
  for (const r of reservations.value) {
    if (hits.length >= 6) break
    const name = String(r.guest_name || '').toLowerCase()
    const room = String(r.room?.room_number || '')
    const ref = String(r.booking_reference || '').toLowerCase()
    const alias = normalizeBookingReference(q).toLowerCase()
    if (!name.includes(q) && !room.includes(q) && !ref.includes(q) && !ref.includes(alias)) continue
    addStay(r)
  }
  for (const room of rooms.value) {
    if (hits.length >= 8) break
    if (!String(room.room_number || '').toLowerCase().includes(q)) continue
    if (hits.some((h) => h.kind === 'room' && h.room?.room_id === room.room_id)) continue
    hits.push({
      key: `room-${room.room_id}`,
      kind: 'room',
      icon: 'fas fa-door-open',
      title: `${t('stayview.room')} ${room.room_number}`,
      subtitle: `${roomTypeLabel(room.room_type)} · ${room.status}`,
      room,
    })
  }
  return hits
})

/** Opens a search hit: a stay on the tape, or a room's details panel. */
function openSearchHit(hit) {
  searchOpen.value = false
  if (hit.kind === 'reservation' && hit.reservation) {
    const bar = toPanelBar(hit.reservation)
    if (isHousekeepingStaff.value) {
      const room = rooms.value.find((r) => r.room_id === bar.roomId)
      if (room) openRoomModal(room)
    } else {
      openBarModal(bar)
    }
    return
  }
  if (hit.kind === 'room' && hit.room) openRoomModal(hit.room)
}

/** Slight delay lets a hit's mousedown land before the blur closes the panel. */
function onSearchFocusOut() {
  setTimeout(() => {
    searchOpen.value = false
  }, 120)
}

// Operational alerts modal state (urgent notifications from the store).
const currentAlert = computed(() => notifStore.alerts[0] || null)
const alertType = computed(() => {
  if (!currentAlert.value) return 'info'
  switch (currentAlert.value.type) {
    case 'payment_awaiting_confirmation':
      return 'payment'
    case 'reservation_new':
      return 'reservation'
    case 'booking_requisition_new':
    case 'purchase_requisition_pending':
    case 'purchase_order_pending':
      return 'approval'
    default:
      return 'info'
  }
})
const alertDetails = computed(() => {
  if (!currentAlert.value?.data) return []
  const d = currentAlert.value.data
  const details = []
  if (d.guest_name) details.push({ label: t('guests.guestName'), value: d.guest_name })
  if (d.amount)
    details.push({ label: t('payments.amount'), value: `${curCode()} ${Number(d.amount).toLocaleString()}` })
  if (d.provider) details.push({ label: t('payments.provider'), value: d.provider })
  return details
})

/** Dismisses the currently displayed alert (marks it as read). */
function dismissCurrentAlert() {
  if (currentAlert.value) notifStore.dismissAlert(currentAlert.value.id)
}

/* ---------------- Date helpers ---------------- */

/** Returns a copy of the date at local midnight. */
function startOfDay(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

/** Returns a new date offset by the given number of days. */
function addDays(date, days) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

/** Whole days between two dates (b - a). */
function diffDays(a, b) {
  return Math.round((startOfDay(b) - startOfDay(a)) / 86400000)
}

/** Parses a YYYY-MM-DD (or datetime) value into a local date, or null. */
function parseDate(value) {
  if (!value) return null
  const d = new Date(String(value).slice(0, 10) + 'T00:00:00')
  return Number.isNaN(d.getTime()) ? null : d
}

/** ISO (YYYY-MM-DD) key for a date, used for per-day lookups. */
function isoKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/* ---------------- Data loading ---------------- */

/** Fetches every page of a paginated list endpoint (tolerates plain arrays too). */
async function fetchAll(apiFn, params = {}) {
  // 50 keeps within every endpoint's cap (GET /rooms is max per_page 50; asking
  // for 100 there returned a 422 that the caller swallowed, so the receptionist
  // tape — and the inventory calendar that reuses it — came up with no rooms).
  const perPage = 50
  const first = await apiFn({ ...params, page: 1, per_page: perPage })
  const payload = first.data
  const rows = [...(Array.isArray(payload) ? payload : payload?.data || [])]
  const lastPage =
    payload?.meta?.last_page ||
    payload?.last_page ||
    Math.ceil((payload?.meta?.total || payload?.total || rows.length) / perPage) ||
    1
  for (let page = 2; page <= lastPage; page++) {
    const res = await apiFn({ ...params, page, per_page: perPage })
    const p = res.data
    rows.push(...(Array.isArray(p) ? p : p?.data || []))
  }
  return rows
}

/** Loads rooms and active reservations; silent refreshes keep the chart visible. */
async function load(silent = false) {
  if (!silent) loading.value = true
  error.value = ''
  try {
    // Housekeeping staff (and admins/managers viewing the HK landing) get the
    // whole tape from the board: rooms, guest stays and open tasks through a
    // level:40 endpoint the housekeeping role is allowed to read. Everyone
    // else keeps the front-office feed (reservations are level:60).
    const windowParams = {
      window_start: isoKey(windowStart.value),
      window_end: isoKey(addDays(windowStart.value, DAYS)),
      search: search.value.trim() || undefined,
    }

    let roomRows = []
    let reservationRows = []
    if (canSeeHousekeeping.value) {
      const board = await housekeepingApi.board(windowParams).then((res) => res.data).catch(() => null)
      if (board) {
        roomRows = board.rooms ?? []
        reservationRows = board.stays ?? []
        hkTasks.value = board.tasks ?? []
        hkLaundry.value = board.laundry_orders ?? []
      }
    } else {
      const [rooms, stays] = await Promise.all([
        // Low-level staff (e.g. kitchen, waiter if they land here) cannot read
        // rooms (level 40) or reservations (level 60): render an empty chart
        // instead of flashing the backend's 403 message.
        fetchAll(roomApi.index).catch(() => []),
        // Only the stays overlapping the visible 14-day window — with real
        // booking volume, pulling every reservation ever made would crawl.
        fetchAll(reservationApi.index, {
          exclude_status: ['cancelled', 'no_show'],
          ...windowParams,
        }).catch(() => []),
      ])
      roomRows = rooms
      reservationRows = stays
    }
    rooms.value = roomRows
    reservations.value = reservationRows
    loaded.value = true
    notifStore.fetchAlerts()
  } catch (err) {
    error.value = err.response?.data?.message || t('stayview.loadError')
  } finally {
    loading.value = false
  }
}


/* ---------------- Chart computations ---------------- */

/** The 14 day columns of the current window. */
const days = computed(() => {
  const todayIso = businessTodayKey()
  return Array.from({ length: DAYS }, (_, i) => {
    const date = addDays(windowStart.value, i)
    const dow = date.toLocaleDateString([], { weekday: 'short' }).toUpperCase()
    const label = date.toLocaleDateString([], { day: 'numeric', month: 'short' })
    const day = date.getDay()
    return {
      date,
      iso: isoKey(date),
      dow,
      label,
      isToday: isoKey(date) === todayIso,
      isWeekend: day === 0 || day === 6,
    }
  })
})

/** Exclusive end date of the visible window. */
const windowEnd = computed(() => addDays(windowStart.value, DAYS))

/** Grid template: fixed room column plus one column per day. The first
 *  column must be wide enough to hold the corner's business-date nav
 *  (prev arrow + date pill + next arrow) so it never bleeds into the
 *  first day column. */
const gridStyle = computed(() => ({
  gridTemplateColumns: `210px repeat(${DAYS}, minmax(96px, 1fr))`,
}))

/** Normalized room id for a reservation (nested room object or flat field). */
function reservationRoomId(r) {
  return r.room?.room_id ?? r.room_id ?? null
}

/** Arrival/departure pair for a reservation. */
function reservationDates(r) {
  return {
    arrival: parseDate(r.arrival_date || r.check_in_date),
    departure: parseDate(r.departure_date || r.check_out_date),
  }
}

/** Identity key for clustering duplicate stays: the room plus the guest.
 *  Falls back to the guest name when the booking has no guest record, so the
 *  seeded/duplicated bookings the front desk actually sees still cluster. */
function stayKey(r) {
  const guest = r.guest_id !== null && r.guest_id !== undefined
    ? String(r.guest_id)
    : String(r.guest_name || '').trim().toLowerCase()
  return `${guest}@${reservationRoomId(r) ?? ''}`
}

/** A folio a bill-split opened: an un-billed twin of the source reservation
 *  carrying the same guest, room and dates (its tape twin). */
function isSplitTwin(r) {
  return String(r.notes || '').toLowerCase().startsWith('split folio of')
}

/** Reservations one-per-physical-stay. When a guest holds several overlapping
 *  bookings in a room (a doubled/re-booked stay, or the twin a bill-split
 *  opens), only the most representative one feeds the chart so a guest can
 *  never draw more than one bar whose status reflects the payment state. The
 *  raw reservations are untouched — this only trims the stayview feed. */
const tapeReservations = computed(() => {
  const rows = reservations.value
  const statusRank = { checked_in: 0, checked_out: 1, confirmed: 2, pending: 3, no_show: 4, cancelled: 5 }
  const keep = new Set(rows.map((r) => r.reservation_id))
  const rank = (r) => [
    isSplitTwin(r) ? 1 : 0,
    statusRank[r.status] ?? 9,
    -(Number(r.total_amount) || 0),
    r.reservation_id,
  ]
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i]
    if (!keep.has(a.reservation_id)) continue
    const da = reservationDates(a)
    if (!da.arrival || !da.departure) continue
    for (let j = i + 1; j < rows.length; j++) {
      const b = rows[j]
      if (!keep.has(b.reservation_id) || stayKey(a) !== stayKey(b)) continue
      const db = reservationDates(b)
      if (!db.arrival || !db.departure) continue
      if (!(da.arrival < db.departure && db.arrival < da.departure)) continue
      if (rank(a) <= rank(b)) keep.delete(b.reservation_id)
      else keep.delete(a.reservation_id)
    }
  }
  return rows.filter((r) => keep.has(r.reservation_id))
})

/** Active reservations overlapping the window and matching the search text. */
const visibleReservations = computed(() => {
  const q = search.value.trim().toLowerCase()
  return tapeReservations.value.filter((r) => {
    const { arrival, departure } = reservationDates(r)
    if (!arrival || !departure) return false
    // A stay departing ON the window's first day still owns the room for that
    // day's first half (half-day handover), so it must stay visible — only
    // stays that ended before the window are hidden. An exception: a resident
    // who is still checked in but overdue (checkout already behind the window)
    // is still in the room and must keep showing as a due-out.
    if (arrival >= windowEnd.value) return false
    if (departure < windowStart.value && r.status !== 'checked_in') return false
    if (!q) return true
    const roomNumber = r.room?.room_number || ''
    return (
      (r.guest_name || '').toLowerCase().includes(q) ||
      String(roomNumber).toLowerCase().includes(q)
    )
  })
})

/** Maps ONE raw reservation onto the fields the stay sidebar/modal renders.
 *  Shared by the booking-bar grid (which adds grid geometry on top) and by
 *  runStayAction, which re-points the open modal at the FRESH row after a stay
 *  action instead of leaving stale bar data (vis. a Send-invoice button that
 *  stays disabled after the guest's e-mail arrives via amend-stay). */
function toPanelBar(r, colorClass = '') {
  const { arrival, departure } = reservationDates(r)
  // Use this reservation's own outstanding balance. Group party totals are
  // shown at group level elsewhere; mixing party net into a room bar makes
  // settle/balance-due values disagree with the folio being acted on.
  const balance = Number(r.balance_due ?? r.outstanding_balance ?? r.balance ?? 0)
  const paymentPending = balance > 0
  if (!colorClass && departure) {
    colorClass =
      r.status === 'checked_out' ? 'bar-blue'
        : r.status === 'checked_in'
          // Purple = due out: a checked-in guest whose checkout day is the
          // business date OR has already passed (an overdue resident still in
          // house). The old equality test let an overdue guest flip back to
          // green once the business date rolled past their checkout day, which
          // is exactly the "due-out colour change condition bypassed" the
          // reception review reported.
          ? (departure.getTime() <= businessToday().getTime() ? 'bar-purple' : 'bar-green')
          : 'bar-red'
  }
  const fmt = (d) => `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`
  return {
    id: r.reservation_id,
    guest_id: r.guest_id,
    roomId: reservationRoomId(r),
    arrivalIso: arrival ? isoKey(arrival) : '',
    departureIso: departure ? isoKey(departure) : '',
    label: (r.guest_name || '—').toUpperCase(),
    colorClass,
    rawStatus: r.status,
    statusLabel: humanizeValue(r.status),
    folio_code: r.folio_code || '',
    dates: arrival && departure ? `${fmt(arrival)} → ${fmt(departure)}` : '—',
    nights: arrival && departure ? diffDays(arrival, departure) : 0,
    roomNumber: r.room?.room_number || '—',
    room_number: r.room?.room_number || '',
    paymentPending,
    balance: balance.toLocaleString(),
    // Full client/stay details so the modal shows everything in one place.
    reference: displayBookingReference(r.booking_reference) || '—',
    email: r.guest_email || r.guest?.email || '—',
    guestEmail: r.guest_email || r.guest?.email || '',
    phone: r.guest_phone || '—',
    location: [r.city, r.country].filter(Boolean).join(', ') || '—',
    guests: `${r.num_adults ?? 1} ${t('stayview.adults')}${r.num_children ? ` · ${r.num_children} ${t('stayview.children')}` : ''}`,
    roomType: roomTypeLabel(r.room_type || r.room?.room_type || ''),
    total: Number(r.total_amount || 0).toLocaleString(),
    advance: Number(r.advance_payment || 0).toLocaleString(),
    source: humanizeValue(r.booking_source || '—'),
    specialRequests: r.special_requests || '',
    notes: r.notes || '',
    checkedInAt: r.checked_in_at ? fmtDate(r.checked_in_at) : '',
    checkedOutAt: r.checked_out_at ? fmtDate(r.checked_out_at) : '',
  }
}

/** Booking bars keyed by room id, positioned on the 28 half-day sub-grid
 *  (two lanes per room, two half-cells per day). A stay's bar runs from the
 *  FIRST half of its arrival day to the FIRST half of its departure day, so
 *  it visibly extends INTO the checkout-day cell (ending on the day's vertical
 *  midpoint) instead of "touching" it from the outside. Successive guests
 *  taking over the room on the same departure day are stacked on the lane
 *  below, each also ending at the midpoint of its own checkout day. */
const barsByRoom = computed(() => {
  const map = {}
  for (const r of visibleReservations.value) {
    const roomId = reservationRoomId(r)
    if (!roomId) continue
    const { arrival, departure } = reservationDates(r)
    const startIdx = Math.max(0, diffDays(windowStart.value, arrival))
    const endIdx = Math.min(DAYS, diffDays(windowStart.value, departure))
    const halfStart = startIdx * 2
    const halfEnd = Math.max(halfStart, endIdx * 2)
    // Skip stays that fully ended before the window, but DO keep a resident
    // whose checkout day falls inside it: a guest arriving before the window
    // and checking out today draws a one-half-of-the-day sliver (their bar
    // otherwise degenerates to zero width because endIdx == startIdx at the
    // clamped window edge, hiding the resident the front desk must clear out
    // before their same-day successor checks in).
    // An overdue resident (checkout before the window, still checked in) must
    // stay visible as a due-out; anyone else fully ended before the window is
    // dropped. The resident is clamped to the first night and given one
    // half-cell so the room also reads as occupied (and not bookable).
    const endedBeforeWindow = diffDays(windowStart.value, departure) < 0
    if (halfEnd < halfStart || (endedBeforeWindow && r.status !== 'checked_in')) continue
    const effectiveHalfEnd = endedBeforeWindow && r.status === 'checked_in'
      ? Math.max(halfEnd, halfStart + 1)
      : halfEnd
      // Bar colors: blue = checked out, green = in-house, red = anything not yet
      // checked in. A reserved guest that has paid in full must NOT flip green —
      // only an actual check-in turns the bar green.
      ; (map[roomId] ||= []).push({
        ...toPanelBar(r),
        // Grid column/span on the 28 half-day track (1-based) + the inclusive
        // 0-based half-cell range used by the vacancy check.
        halfStart,
        halfEnd: effectiveHalfEnd,
        // The bar starts at the vertical MIDPOINT of the arrival day (check-in
        // is at mid-day, not midnight) and ends at the first half of the
        // departure day. `halfStart`/`halfEnd` keep their date semantics for the
        // vacancy check; only the visual grid column/span shift by one half-cell.
        start: halfStart + 2,
        span: Math.max(1, effectiveHalfEnd - halfStart),
        lane: 1,
      })
  }
  // Stack successive handovers on alternating lanes so a departing guest's
  // half of the checkout day and the arriving guest's other half render one
  // below the other on the shared day cell.
  for (const roomId of Object.keys(map)) {
    const arr = map[roomId].sort((a, b) =>
      a.arrivalIso < b.arrivalIso ? -1 : a.arrivalIso > b.arrivalIso ? 1 : 0
    )
    arr.forEach((bar, i) => {
      bar.lane = i % 2 === 0 ? 1 : 2
    })
  }
  return map
})

/** Count of reservations occupying rooms of a set on a given day. */
function occupiedOnDay(roomIds, day) {
  let count = 0
  for (const r of tapeReservations.value) {
    const roomId = reservationRoomId(r)
    if (!roomId || !roomIds.has(roomId)) continue
    const { arrival, departure } = reservationDates(r)
    if (arrival && departure && arrival <= day && departure > day) count++
  }
  return count
}

/** Rooms grouped by type with per-day availability and the type's nightly rate. */
const groups = computed(() => {
  const byType = {}
  for (const room of rooms.value) {
    const type = room.room_type || 'single'
      ; (byType[type] ||= []).push(room)
  }
  return Object.keys(byType)
    .sort()
    .map((type) => {
      const typeRooms = byType[type].sort((a, b) =>
        String(a.room_number).localeCompare(String(b.room_number), undefined, { numeric: true }),
      )
      const ids = new Set(typeRooms.map((r) => r.room_id))
      const price = Math.min(...typeRooms.map((r) => Number(r.price_per_night) || 0))
      const availability = {}
      for (const d of days.value) {
        availability[d.iso] = Math.max(0, typeRooms.length - occupiedOnDay(ids, d.date))
      }
      return { type, rooms: typeRooms, price, availability }
    })
})


/** Per-day totals for the footer: available rooms and occupancy percentage. */
const footer = computed(() => {
  // Maintenance rooms are not sellable, so they never count as "available".
  const bookable = rooms.value.filter((r) => r.status !== 'maintenance')
  const total = bookable.length
  const allIds = new Set(bookable.map((r) => r.room_id))
  const result = {}
  for (const d of days.value) {
    const occupied = occupiedOnDay(allIds, d.date)
    result[d.iso] = {
      available: Math.max(0, total - occupied),
      occupancy: total ? Math.round((occupied / total) * 100) : 0,
    }
  }
  return result
})

/** Reservations that are in house on the business date: every stay actually
 *  checked in (a due-out or overdue resident is still in house until the desk
 *  checks them out), counted from the stays — the same source as the tape. */
const inHouseReservations = computed(() => {
  const today = businessToday()
  return tapeReservations.value.filter((r) => {
    if (r.status !== 'checked_in') return false
    const { arrival } = reservationDates(r)
    return arrival && arrival <= today
  })
})

/** Total guests across every stay in house on the business date — the figure
 *  the toolbar circle shows where the signed-in user's name used to be
 *  (panel review: NUMBER OF GUESTS). */
const totalGuestsInHouse = computed(() =>
  inHouseReservations.value.reduce((sum, r) => sum + guestsForStay(r), 0),
)

/**
 * Guests a stay contributes to the in-house total.
 * Panel review: single = 1, couple = 2, family = up to 4 per room and a group
 * booking counts one guest per room (each room is its own reservation).
 */
function guestsForStay(r) {
  const adults = Number(r.num_adults) || 0
  const children = Number(r.num_children) || 0
  const entered = Math.max(0, adults + children)
  switch (r.booking_type) {
    case 'single':
      return 1
    case 'couple':
      return 2
    case 'family':
      return Math.min(4, Math.max(1, entered))
    case 'group':
      return 1
    default:
      return entered
  }
}

/** Summary pill counts shown above the chart. */
const pills = computed(() => {
  const today = businessToday()
  const occupied = new Set()
  const dueOut = new Set()
  const reserved = new Set()

  for (const r of tapeReservations.value) {
    const roomId = reservationRoomId(r)
    if (!roomId) continue
    const { arrival, departure } = reservationDates(r)

    if (r.status === 'checked_in' && arrival && arrival <= today) {
      if (departure && departure <= today) dueOut.add(roomId)
      else occupied.add(roomId)
    } else if (['pending', 'confirmed'].includes(r.status) && arrival && arrival.getTime() === today.getTime()) {
      reserved.add(roomId)
    }
  }

  let vacant = 0
  let blocked = 0
  for (const room of rooms.value) {
    if (dueOut.has(room.room_id) || occupied.has(room.room_id) || reserved.has(room.room_id)) continue
    if (room.status === 'maintenance' || room.stop_sell) blocked += 1
    else vacant += 1
  }

  return [
    { key: 'vacant', label: t('stayview.vacant'), count: vacant },
    { key: 'occupied', label: t('stayview.occupied'), count: occupied.size },
    { key: 'reserved', label: t('stayview.reserved'), count: reserved.size },
    { key: 'blocked', label: t('stayview.blocked'), count: blocked },
    { key: 'dueout', label: t('stayview.dueOut'), count: dueOut.size },
    {
      key: 'dirty',
      label: t('stayview.dirty'),
      count: rooms.value.filter((r) => ['dirty', 'cleaning'].includes(r.status)).length,
    },
  ]
})

/* ---------------- Interactions ---------------- */

/** Shifts the visible window by the given number of days. */
function shift(daysCount) {
  windowPinned = true
  windowStart.value = addDays(windowStart.value, daysCount)
  // The chart only holds the slice it fetched; moving to another week
  // needs a fresh (quiet) pull for that window.
  load(true)
}

/** Resets the window to its default position (a few days before the business date). */
function goToday() {
  windowPinned = false
  windowStart.value = defaultWindowStart()
  load(true)
}

/* ---------------- Business-date corner calendar ---------------- */

// The toolbar's business-date figure opens this month picker; picking a day
// pans the board so that day becomes the first column after the room number.
const calOpen = ref(false)
const calMonth = ref(new Date(2000, 0, 1))
const calRect = ref({ left: 0, top: 0 })

/**
 * The date shown in the corner pill as a DD/MM/YYYY figure (panel review
 * format). It tracks the leftmost visible column, which opens on the business
 * date but follows the chevrons once the user steps the window.
 */
const selectedDateDisplay = computed(() => {
  const d = windowStart.value
  if (!d) return ''
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
})

/** True while the pill still sits on the hotel's real business date. */
const isOnBusinessDate = computed(() => isoKey(windowStart.value) === businessTodayKey())

/** Opens the calendar under the date figure, anchored on the shown date. */
function toggleCal(event) {
  calOpen.value = !calOpen.value
  if (calOpen.value) {
    const rect = event.currentTarget.getBoundingClientRect()
    calRect.value = {
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 272)),
      top: rect.bottom + 8,
    }
    const base = windowStart.value || businessToday()
    calMonth.value = startOfDay(new Date(base.getFullYear(), base.getMonth(), 1))
  }
}

/** Steps the calendar to the previous/next month. */
function calMove(step) {
  calMonth.value = new Date(calMonth.value.getFullYear(), calMonth.value.getMonth() + step, 1)
}

/** Monday-first weekday labels ("MON", "TUE"...). */
const calWeekdays = computed(() => {
  const base = new Date(2000, 0, 3) // a Monday
  return Array.from({ length: 7 }, (_, i) =>
    addDays(base, i).toLocaleDateString([], { weekday: 'short' }).toUpperCase(),
  )
})

/** The month title ("October 2026"). */
const calTitle = computed(() =>
  calMonth.value.toLocaleDateString([], { month: 'long', year: 'numeric' }),
)

/** Grid cells for the visible month, Monday-first, blank leading cells. */
const calCells = computed(() => {
  const y = calMonth.value.getFullYear()
  const m = calMonth.value.getMonth()
  const monthStart = startOfDay(new Date(y, m, 1))
  const offset = (monthStart.getDay() + 6) % 7
  const cells = []
  for (let i = 0; i < offset; i++) cells.push({ key: `blank-${i}`, day: '', iso: '' })
  const daysInMonth = new Date(y, m + 1, 0).getDate()
  for (let d = 1; d <= daysInMonth; d++) {
    const date = startOfDay(new Date(y, m, d))
    cells.push({
      key: isoKey(date),
      day: d,
      date,
      iso: isoKey(date),
      weekend: date.getDay() === 0 || date.getDay() === 6,
    })
  }
  return cells
})

/** Pans the board so the chosen day becomes the leftmost column. */
function jumpTo(date) {
  windowPinned = true
  windowStart.value = startOfDay(date)
  calOpen.value = false
  load(true)
}

/* ---------------- Booking-bar hover popover ---------------- */

// Hovered bar payload plus viewport coordinates for the popover card.
const barTip = ref(null)

/** Positions the popover near the cursor, clamped inside the viewport. */
function tipPosition(event) {
  const width = 280
  const height = 190
  const x = Math.min(event.clientX + 14, window.innerWidth - width - 12)
  const y = Math.min(event.clientY + 14, window.innerHeight - height - 12)
  return { x: Math.max(8, x), y: Math.max(8, y) }
}

/** Shows the popover for the hovered booking bar. */
function showBarTip(event, bar) {
  if (isHousekeepingStaff.value) {
    const room = rooms.value.find((r) => r.room_id === bar.roomId)
    if (room) showHkTip(event, room)
    return
  }
  barTip.value = { ...bar, ...tipPosition(event) }
}

/** Keeps the popover glued to the cursor while moving within a bar. */
function moveBarTip(event) {
  if (barTip.value) Object.assign(barTip.value, tipPosition(event))
  if (isHousekeepingStaff.value) moveHkTip(event)
}

/** Hides the popover when the cursor leaves the bar. Housekeeping keeps the
 * floating card open a beat longer so the cursor can hop onto it and pin it. */
function hideBarTip() {
  barTip.value = null
  if (isHousekeepingStaff.value) scheduleHideHkTip()
  else hideHkTip()
}

/* ---------------- Booking-bar click modal ---------------- */

// Bar currently shown in the click modal (null = closed).
const activeBar = ref(null)

// Controls the "return to Night Audit?" dialog shown when closing a stay
// that was opened from the Night Audit page.
const returnToNightAuditModal = ref(false)
const folio = ref(null)
const folioLoading = ref(false)
let folioRequestId = 0
let relatedFolioRequestId = 0

/**
 * Opens the reservation summary modal for the clicked bar and, when the stay
 * has a reservation reference, fetches its full folio (postings + audit trail).
 */
function openBarModal(bar) {
  actionError.value = ''
  hideBarTip()
  activeBar.value = bar
  folio.value = null
  folioRequestId += 1
  relatedFolioRequestId += 1
  // A switcher VIEW is per-stay: opening a different bar must not keep showing
  // the previous stay's related folio in the ledger.
  viewingFolio.value = null
  stayTab.value = 'folio'
  moreOpen.value = false
  invoiceMenuOpen.value = false
  roomTasks.value = []
  roomTasksLoaded.value = false
  if (bar?.id) loadFolio(bar.id)
  else folioLoading.value = false
}

/**
 * Entry point for every bar click on the tape.
 *
 * Housekeeping staff get the stay-view layout but only housekeeping activities:
 * tapping a bar pins the assigned-work card for that room — never the front-desk
 * folio, payments or room charges. Front-desk roles keep the full reservation
 * modal.
 */
function onBarTap(event, bar) {
  if (isHousekeepingStaff.value) {
    const room = rooms.value.find((r) => r.room_id === bar.roomId)
    if (room) showHkTip(event, room, true)
    return
  }
  openBarModal(bar)
}

/**
 * Entry point for clicks on the empty day cells of a room row.
 *
 * Housekeeping staff cannot book rooms: a vacant cell tap just shows the room
 * details (housekeeping status panel). Front-desk roles keep the booking flow.
 */
function onCellTap(event, room, iso) {
  if (!isVacantCell(room, iso)) return
  if (isHousekeepingStaff.value) {
    openRoomModal(room, event)
    return
  }
  bookVacantDay(room, iso)
}

/** Closes the reservation summary modal. When the stay was opened from the
 *  Night Audit page, ask whether to stay on Stayview or return to Night Audit. */
function closeBarModal() {
  actionError.value = ''
  activeBar.value = null
  folio.value = null
  folioLoading.value = false
  folioRequestId += 1
  relatedFolioRequestId += 1
  viewingFolio.value = null
  stayTab.value = 'folio'
  moreOpen.value = false
  invoiceMenuOpen.value = false
  roomTasks.value = []
  roomTasksLoaded.value = false
  if (route?.query?.from === 'night-audit') {
    returnToNightAuditModal.value = true
  }
}

/** Returns to the Night Audit page using the saved return location. */
function goBackToNightAudit() {
  returnToNightAuditModal.value = false
  const target = sessionStorage.getItem('nightAuditReturn')
  if (target) {
    window.location.href = target
  } else {
    router.push({ name: 'hotel-night-audit' })
  }
}

/**
 * Formats a numeric amount with thousands separators. Pass decimals > 0 for
 * money that must read like a till slip (e.g. KES 540,000.00).
 */
function fmtNum(n, decimals = 0) {
  const value = Number(n || 0)
  return decimals > 0 ? value.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : value.toLocaleString()
}

/** Human-readable label for a payment method (falls back to the raw value). */
function paymentMethodLabel(method) {
  if (!method) return '—'
  const configured = effectivePaymentMethods(authStore.user?.tenant?.payment_methods, PAYMENT_METHODS).find(
    (m) => m.value === method,
  )
  if (configured?.label) return configured.label
  const key = `paymentFields.methods.${method}`
  return te(key) ? t(key) : humanizeValue(String(method))
}

/** Human-readable provider label (M-Pesa, Tigo Pesa, ...). */
function paymentProviderLabel(provider) {
  if (!provider) return ''
  const key = `paymentFields.providers.${provider}`
  return te(key) ? t(key) : humanizeValue(String(provider))
}

/** Endpoint label only when the provider has a registered tenant account. */
function configuredAccountLabel(provider, accounts) {
  if (!provider || !accounts?.[provider]) return ''
  return accountLabel(provider, accounts)
}

/** Payment description that keeps the provider and registered account visible. */
function paymentDescription(payment) {
  const accounts = authStore.user?.tenant?.payment_accounts
  const provider = paymentProviderLabel(payment?.payment_provider)
  const rawEndpoint = payment?.payment_account || payment?.account || configuredAccountLabel(payment?.payment_provider, accounts)
  const endpointParts = String(rawEndpoint || '')
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean)
  const providerKey = provider.replace(/\s+/g, '').toLowerCase()
  if (providerKey && endpointParts[0]?.replace(/\s+/g, '').toLowerCase().includes(providerKey)) {
    endpointParts.shift()
  }
  const parts = [paymentMethodLabel(payment?.payment_method)]
  if (provider) parts.push(provider)
  if (endpointParts.length) parts.push(endpointParts.join(' · '))
  return parts.filter(Boolean).join(' · ')
}

/** Advance source with the receiving vendor kept visible (M-Pesa, CRDB, ...). */
function advanceSourceLabel(source) {
  return paymentDescription({
    payment_method: source?.advance_payment_method,
    payment_provider: source?.advance_payment_provider,
    payment_account: source?.advance_payment_account,
  })
}

/**
 * Loads the reservation folio (payments, restaurant/bar orders, laundry and
 * audit trail) shown in the stay-view modal. Non-fatal on error.
 */
async function loadFolio(id) {
  const requestId = ++folioRequestId
  folioLoading.value = true
  try {
    const res = await reservationApi.folio(id)
    if (requestId !== folioRequestId) return
    folio.value = res.data
  } catch {
    if (requestId === folioRequestId) folio.value = null
  } finally {
    if (requestId === folioRequestId) folioLoading.value = false
  }
}

/* ---------- Folio switching (split / transfer / cut / new folio) ---------- */

/**
 * Full API payload (same shape as `folio`) of a folio linked to the active
 * stay by a transfer/split/cut. `null` means the actiove stay's own folio is
 * being shown, so the Folio Operations ledger toggles between the stay's
 * folio and every folio that money moved into or out of it.
 */
const viewingFolio = ref(null)

/** Real (charges − credits) ledger balances of related folios once drawn, so
 *  their switcher rows never read a stale backend balance_due — e.g. a split
 *  target the header formulas score at 0.00 although its ledger has a balance. */
const relatedBalanceCache = ref({})

/** Folio id of the row being shown: the toggled foreign folio, else the stay's own. */
const activeFolioId = computed(() => viewingFolio.value?.reservation?.reservation_id || activeBar.value?.id || null)

/** Normalises a switch-table row to the reservation id it stands for (the stay's own bar row only carries `id`). */
function folioRowId(r) {
  return r?.reservation_id || activeBar.value?.id || ''
}

/** Folios the backend linked to this stay through moves, one chip each. A
 *  TRANSFER posts money onto ANOTHER guest's bill, so its target must not keep
 *  surfacing here as a "Related Folio" chip under the donor — only split/cut
 *  (parts of the SAME bill) and new-folio (same guest) links stay visible. */
const relatedFolios = computed(() => {
  const donorId = activeBar.value?.id
  const away = donorId ? transferredAway(donorId) : new Set()
  return (folio.value?.related_folios || []).filter(
    (r) => r.reservation_id !== donorId && !away.has(String(r.reservation_id)),
  )
})

/** Persisted "transferred away" markers: donor stay id -> target folio ids.
 *  Written when the receptionist runs a TRANSFER (never split/cut/new-folio),
 *  so the removed RELATED FOLIO chip stays gone across reloads until the donor
 *  stay itself is long past. Kept in a reactive ref so the computed above
 *  recomputes on the spot, then mirrored to localStorage to survive reloads. */
const TRANSFER_MARK_KEY = 'mrk:folioTransferredAway'

function readTransferMark() {
  try {
    const map = JSON.parse(localStorage.getItem(TRANSFER_MARK_KEY) || '{}') || {}
    const out = {}
    for (const [key, value] of Object.entries(map)) out[String(key)] = new Set((value || []).map(String))
    return out
  } catch {
    return {}
  }
}

const transferredMark = ref(readTransferMark())

function transferredAway(donorId) {
  return transferredMark.value[String(donorId)] || new Set()
}

function markTransferredAway(donorId, targetId, donor, target) {
  const key = String(donorId)
  const set = new Set(transferredMark.value[key] || [])
  set.add(String(targetId))
  transferredMark.value = { ...transferredMark.value, [key]: set }
  if (donor && target) saveTransferLabels(donor, target)
  try {
    const map = {}
    for (const [k, v] of Object.entries(transferredMark.value)) map[k] = [...v]
    localStorage.setItem(TRANSFER_MARK_KEY, JSON.stringify(map))
  } catch {
    // Storage unavailable (private mode): the chip stays removed for the
    // current stay view via the reactive ref instead.
  }
}

// Test-only helper: clears the persisted transfer marks/labels.
/* eslint-disable-next-line no-unused-vars */
function resetTransferMark() {
  transferredMark.value = {}
  transferLabelMap.value = {}
  try {
    localStorage.removeItem(TRANSFER_MARK_KEY)
    localStorage.removeItem(TRANSFER_LABEL_KEY)
  } catch {
    // ignore storage failures
  }
}

/** Persisted display names for transfer partners: reservation id -> { guest_name, folio_code }.
 *  Both the donor and the receiver are saved at transfer time so the ledger can
 *  read "Transfer from <guest> (<code>)" on the receiver and "Transfer to
 *  <guest> (<code>)" on the sender even though transfers are deliberately
 *  absent from related_folios (which only links split/cut bills). */
const TRANSFER_LABEL_KEY = 'mrk:folioTransferLabels'

const transferLabelMap = ref(readTransferLabelMap())

function readTransferLabelMap() {
  try {
    return JSON.parse(localStorage.getItem(TRANSFER_LABEL_KEY) || '{}') || {}
  } catch {
    return {}
  }
}

async function persistTransferLabelMap() {
  try {
    localStorage.setItem(TRANSFER_LABEL_KEY, JSON.stringify(transferLabelMap.value))
  } catch {
    // storage unavailable (private mode): labels stay live for the session
  }
}

function saveTransferLabels(donor, target) {
  const next = { ...transferLabelMap.value }
  if (donor?.reservation_id) {
    next[String(donor.reservation_id)] = { guest_name: donor.guest_name, folio_code: donor.folio_code }
  }
  if (target?.reservation_id) {
    next[String(target.reservation_id)] = { guest_name: target.guest_name, folio_code: target.folio_code }
  }
  transferLabelMap.value = next
  persistTransferLabelMap()
}

/** Persisted "created folio" rows: donor stay id -> rows fit for the split/transfer
 *  target picker. The backend folio search only lists checked-in stays, so a
 *  freshly opened split folio (status confirmed) never comes back from the API —
 *  the review flagged that the created bill "doesn't appear anywhere". We keep a
 *  local mirror so the created folio stays visible and searchable on the split
 *  page, and survives modal close/reload. */
const CREATED_FOLIOS_KEY = 'mrk:folioCreatedTargets'

const createdFolioTargets = ref(readCreatedFolioTargets())

function readCreatedFolioTargets() {
  try {
    const map = JSON.parse(localStorage.getItem(CREATED_FOLIOS_KEY) || '{}') || {}
    const out = {}
    for (const [key, rows] of Object.entries(map)) {
      if (Array.isArray(rows)) out[String(key)] = rows
    }
    return out
  } catch {
    return {}
  }
}

async function persistCreatedFolioTargets() {
  try {
    localStorage.setItem(CREATED_FOLIOS_KEY, JSON.stringify(createdFolioTargets.value))
  } catch {
    // storage unavailable (private mode): keeps working for the session
  }
}

function rememberCreatedFolio(donorId, row) {
  const key = String(donorId)
  const rows = (createdFolioTargets.value[key] || []).filter((r) => String(r.reservation_id) !== String(row.reservation_id))
  createdFolioTargets.value = { ...createdFolioTargets.value, [key]: [row, ...rows] }
  persistCreatedFolioTargets()
}

/** The ledger shown in the Folio tab: the stay's own folio unless toggled. */
const ledgerFolio = computed(() => viewingFolio.value || folio.value)

/** Header identity data for the Folio tab, reflecting whichever folio is
 *  displayed. The charge/paid figures live in the ledger totals, not here —
 *  the backend's header fields (total_amount/room_charges/advance_payment) go
 *  stale after splits and creditor postings, so the panel cards read the ledger. */
const ledgerHeader = computed(() => {
  const src = viewingFolio.value || folio.value || null
  const f = src?.folio || null
  const res = src?.reservation || activeBar.value || null
  return {
    reservationId: src?.reservation?.reservation_id || activeBar.value?.id || null,
    code: f?.folio_code || res?.folio_code || activeBar.value?.folio_code || '—',
    guest: res?.guest_name || res?.label || '',
    room: res?.room?.room_number || activeBar.value?.roomNumber || '',
    balance: folioCardBalance(src, activeBar.value),
  }
})

/**
 * Balance shown on the current/related folio cards. Prefers the backend's
 * balance_due, then any balance on the reservation/bar. When neither carries
 * a value (some folio payloads omit balance_due entirely) the card must not
 * fall to 0.00 — derive it as charges − paid − refunds instead.
 */
function folioCardBalance(src, bar) {
  const f = src?.folio || null
  const res = src?.reservation || null
  const direct = f?.balance_due ?? res?.balance_due ?? bar?.balance
  if (direct !== undefined && direct !== null) return Number(direct)
  return folioBreakdown(src).net
}

/**
 * Balance a folio switch-row should show, independent of which folio is being
 * viewed. The current-folio row (the bar) carries no `balance_due` itself, so
 * its figure must come from the loaded stay folio — otherwise opening a
 * related folio would blank the current one to 0.00 exactly as the review
 * reported. Related rows prefer the folio's OWN ledger balance once it is (or
 * has been) loaded: the backend header `balance_due` on a split/cut target
 * reads 0 (its formula counts the post-split room_charges), while the real
 * ledger can be, say, 180,000. Only never-viewed related rows fall back to the
 * backend figure.
 */
function folioRowBalance(r) {
  if (r === activeBar.value || r?.reservation_id === activeBar.value?.id) {
    // The current folio's own ledger balance (charges − credits), computed
    // from the stay's folio alone — never from a related folio that happens
    // to be open — so toggling between bills cannot rewrite its figure.
    const t = currentFolioTotals.value
    const b = t.charges - t.credits
    return Number.isFinite(b) ? b : 0
  }
  const id = r?.reservation_id
  // While the related bill is OPEN its row reads the live viewed ledger, so a
  // payment or creditor posting made on it is reflected immediately.
  const viewing = viewingFolio.value
  if (viewing?.reservation?.reservation_id === id) {
    const t = totalsForEntries(folioEntries.value)
    const b = Math.round((t.charges - t.credits) * 100) / 100
    if (Number.isFinite(b)) {
      relatedBalanceCache.value[id] = b
      return b
    }
  }
  // Prefer the last opened-ledger figure when available (avoids stale header
  // formulas on split/cut targets), otherwise fall back to backend balance.
  const cached = relatedBalanceCache.value[id]
  const raw = cached ?? r?.balance_due ?? r?.outstanding_balance ?? r?.balance
  const b = Number(raw)
  return Number.isFinite(b) ? b : 0
}

/** Formatted per-row switcher balance, mirroring the ledger footer's style. */
function folioRowBalanceText(r) {
  const b = folioRowBalance(r)
  const sign = Number.isFinite(b) && b < 0 ? '- ' : ''
  return `${sign}${curCode()} ${fmtNum(Math.abs(b), 2)}`
}

/** Bottom-of-ledger BALANCE = TOTAL CHARGES − TOTAL PAID (negative when overpaid). */
const ledgerBalance = computed(() => {
  const b = folioTotals.value.charges - folioTotals.value.credits
  const negative = b < 0
  return { negative, text: `${negative ? '- ' : ''}${curCode()} ${fmtNum(Math.abs(b), 2)}` }
})

/** Balance text per the Folio Operations layout. The current folio's figure
 *  must match the balance due obtained in the ledger footer below, so both
 *  read the same charges − credits total. When paid exceeds charges the
 *  figure prints as "- KES x" (negative reading), mirrored by the tfoot. */
const balanceDisplay = computed(() => ledgerBalance.value)

/** Shows the stay's own folio (or reloads the toggled one) from a chip click. */
async function switchFolio(item) {
  // The current folio row is the stay's own bar (which only carries `id`), so
  // falling back to it keeps its VIEW button working as "return to my folio".
  const id = item?.reservation_id || (item === activeBar.value ? activeBar.value?.id : null)
  if (!id || folioLoading.value) return
  if (id === activeBar.value?.id) {
    viewingFolio.value = null
    return
  }
  if (viewingFolio.value?.reservation?.reservation_id === id) return
  const requestId = ++relatedFolioRequestId
  folioLoading.value = true
  try {
    const res = await reservationApi.folio(id)
    if (requestId !== relatedFolioRequestId) return
    viewingFolio.value = res.data
    const loaded = totalsForEntries(buildLedgerEntries(res.data))
    const bal = Math.round((loaded.charges - loaded.credits) * 100) / 100
    if (Number.isFinite(bal)) relatedBalanceCache.value[id] = bal
  } catch (err) {
    if (requestId === relatedFolioRequestId) actionError.value = apiErrorMsg(err, t('stayview.actionError'))
  } finally {
    if (requestId === relatedFolioRequestId) folioLoading.value = false
  }
}

/* ---------------- Stay-view tabs & panels ---------------- */

// Active tab in the stay-view modal; "More" dropdown open state.
const stayTab = ref('folio')
const moreOpen = ref(false)
const invoiceMenuOpen = ref(false)

/** Converts an ISO date ('YYYY-MM-DD') to a local midnight Date (null if malformed). */
function isoToLocalDay(iso) {
  const parts = String(iso || '').split('-').map((s) => Number(s))
  return parts.length === 3 && parts.every((n) => Number.isFinite(n)) ? new Date(parts[0], parts[1] - 1, parts[2]) : null
}

/**
 * Tasks are locked exactly as the doc states: once the current date has passed
 * AND the guest has checked out (or the stay was cancelled / never arrived).
 */
const isStayClosed = computed(() => {
  const bar = activeBar.value
  if (!['checked_out', 'cancelled', 'no_show'].includes(bar?.rawStatus)) return false
  const departure = isoToLocalDay(bar?.departureIso) || isoToLocalDay(folio.value?.reservation?.check_out_date)
  if (!departure) return bar?.rawStatus === 'checked_out'
  return departure < businessToday()
})

// The reference panel's tab strip: Folio Operations, Booking Details, Guest
// Details, Room Charges, Credit Card, Tasks and Audit Trail.
const stayTabs = computed(() => [
  { key: 'folio', icon: 'fas fa-receipt', label: t('stayview.tabs.folio') },
  { key: 'booking', icon: 'fas fa-calendar-days', label: t('stayview.tabs.booking') },
  { key: 'guest', icon: 'fas fa-user', label: t('stayview.tabs.guest') },
  { key: 'charges', icon: 'fas fa-bed', label: t('stayview.tabs.charges') },
  { key: 'card', icon: 'fas fa-credit-card', label: t('stayview.tabs.card') },
  { key: 'tasks', icon: 'fas fa-broom', label: t('stayview.tabs.tasks') },
  { key: 'audit', icon: 'fas fa-magnifying-glass-chart', label: t('stayview.tabs.audit') },
])

/** Compact header strip under the modal title (arrival/departure/nights/room/no). */
const stayStrip = computed(() => {
  const bar = activeBar.value
  if (!bar) return []
  const parts = String(bar.dates || '').split('→').map((s) => s.trim())
  return [
    { key: 'arrival', label: t('stayview.arrival'), value: bar.checkedInAt || parts[0] || '—' },
    { key: 'departure', label: t('stayview.departure'), value: parts[1] || '—' },
    { key: 'nights', label: t('stayview.nights'), value: String(bar.nights ?? '—') },
    {
      key: 'room',
      label: t('stayview.room'),
      value: [bar.roomNumber, bar.roomType].filter((v) => v && v !== '—').join(' · ') || '—',
    },
    { key: 'resno', label: t('stayview.resNo'), value: bar.reference || '—' },
    {
      key: 'balance',
      label: t('stayview.balance'),
      // Live figure from the same charges − credits arithmetic as the folio
      // card and ledger footer, so a stay edit (rate/dates/payment) moves the
      // strip balance at once instead of waiting on a stale backend balance_due.
      value: folio.value?.folio ? ledgerBalance.value.text : '—',
      fresh: true,
    },
  ]
})

/** Formats an ISO date/time string for the audit trail and task rows. */
function fmtDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()} ${hh}:${min}`
}

/** Label/value rows for the Booking Details tab (folio-aware with bar fallback). */
const bookingGrid = computed(() => {
  const res = folio.value?.reservation || null
  const src = res || activeBar.value || {}
  const show = (v) => (v === undefined || v === null || v === '' ? '—' : String(v))
  const fmtDay = (v) => (v ? formatDateDMY(v) : '')
  const roomName = res?.room
    ? `${res.room.room_number || ''}${res.room.room_type ? ' · ' + res.room.room_type : ''}`.trim()
    : ''
  return [
    { label: t('reservations.guestName'), value: show(src.guest_name || src.label) },
    { label: t('common.status'), value: show(humanizeValue(String(src.status || ''))) },
    { label: t('reservations.bookingType'), value: show(humanizeValue(String(src.booking_type || ''))) },
    { label: t('reservations.bookingSource'), value: show(humanizeValue(String(src.booking_source || src.source || ''))) },
    { label: t('reservations.bookingDate'), value: show(fmtDay(src.booking_date)) },
    {
      label: t('stayview.advancePaid'),
      value: Number(src.advance_payment || 0) > 0
        ? `${curCode()} ${fmtNum(src.advance_payment, 2)}${src.advance_payment_method ? ` · ${advanceSourceLabel(src)}` : ''}`
        : '—',
    },
    { label: t('stayview.reference'), value: show(displayBookingReference(src.booking_code || src.booking_reference || src.reference)) },
    ...(src.channel || src.external_ref
      ? [{ label: t('reservations.channel'), value: `${show(src.channel)}${src.external_ref ? ` · ${src.external_ref}` : ''}` }]
      : []),
    { label: t('stayview.company'), value: show(src.company_name) },
    { label: t('reservations.businessSource'), value: show(humanizeValue(String(src.business_source || ''))) },
    { label: t('stayview.rate'), value: `${curCode()} ${fmtNum(src.rate ?? src.room?.price_per_night ?? 0, 2)}` },
    { label: t('stayview.room'), value: show(roomName || src.roomNumber) },
    {
      label: t('stayview.arrival'),
      value: show(fmtDay(src.check_in_date || src.arrival_date) || (src.arrivalIso ? formatDateDMY(src.arrivalIso) : '')),
    },
    {
      label: t('stayview.departure'),
      value: show(fmtDay(src.check_out_date || src.departure_date) || (src.departureIso ? formatDateDMY(src.departureIso) : '')),
    },
    { label: t('reservations.nights'), value: show(src.nights ?? src.num_days ?? '') },
    { label: t('reservations.adultsLabel'), value: show(src.num_adults ?? '') },
    { label: t('reservations.childrenLabel'), value: show(src.num_children ?? '') },
    { label: t('stayview.total'), value: `${curCode()} ${fmtNum(src.total_amount ?? src.total ?? 0, 2)}` },
    { label: t('stayview.balance'), value: folioRowBalanceText(activeBar.value) },
  ]
})

/** Label/value rows for the Guest Details tab. */
const guestGrid = computed(() => {
  const res = folio.value?.reservation || {}
  const guest = res.guest || {}
  const fallback = activeBar.value || {}
  const normalize = (value) => String(value || '').trim().toLowerCase()
  const guestName = guest.full_name || [guest.first_name, guest.last_name].filter(Boolean).join(' ')
  const reservationName = res.guest_name || [res.first_name, res.last_name].filter(Boolean).join(' ')
  const trustedGuest = guestName && normalize(guestName) !== normalize(reservationName) ? {} : guest
  const show = (v) => (v === undefined || v === null || v === '' ? '—' : String(v))
  return [
    { label: t('stayview.guestName'), value: show(res.guest_name || res.full_name || trustedGuest.full_name || trustedGuest.guest_name || fallback.label) },
    { label: t('stayview.phone'), value: show(formatPhoneGaps(res.guest_phone || trustedGuest.phone || fallback.phone)) },
    { label: t('stayview.email'), value: show(res.guest_email || trustedGuest.email || res.guestEmail || fallback.guestEmail || '') },
    { label: t('guests.nationality'), value: show(res.nationality || res.country || trustedGuest.nationality || trustedGuest.country) },
    { label: t('guests.idType'), value: show(res.id_type || trustedGuest.id_type) === '—' ? '—' : humanizeValue(String(res.id_type || trustedGuest.id_type)) },
    { label: t('guests.idNumber'), value: show(res.id_number || trustedGuest.id_number) },
    { label: t('guests.vipStatus'), value: show((res.vip_status ?? trustedGuest.vip_status) ? t('guests.typeVip') : t('guests.typeRegular')) },
  ]
})

/** Per-night room charge rows derived from the stay dates and stored bill. */
const chargeNights = computed(() => {
  const res = folio.value?.reservation || activeBar.value || {}
  const cIn = res.check_in_date || res.arrival_date || res.arrivalIso
  const cOut = res.check_out_date || res.departure_date || res.departureIso
  if (!cIn || !cOut) return []
  const total = Number(res.total_amount || 0)
  if (!(total > 0)) return []
  const nights = []
  for (let d = parseDate(cIn); d < parseDate(cOut); d = addDays(d, 1)) {
    nights.push({ date: formatDateDMY(d), day: d.toLocaleDateString([], { weekday: 'short' }) })
  }
  if (!nights.length) return []
  const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100
  const share = round2(total / nights.length)
  let remaining = total
  return nights.map((n, i) => {
    const rate = i === nights.length - 1 ? round2(remaining) : share
    remaining -= rate
    return { ...n, rate }
  })
})
const nightTotal = computed(() => chargeNights.value.reduce((s, n) => s + n.rate, 0))

/**
 * Rental rows for the displayed folio. Splitting the stored `total_amount`
 * across the stay's nights keeps the ledger breakdown exact when a room charge
 * is edited: the rows always sum to the rental half of the top card, not to a
 * room rate that can no longer represent the saved bill.
 */
function buildRentalRows(res) {
  if (!res) return []
  if (!(Number(res.total_amount || 0) > 0)) return []
  const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100
  const cIn = res.check_in_date || res.arrival_date || res.arrivalIso
  const cOut = res.check_out_date || res.departure_date || res.departureIso
  const days = []
  if (cIn && cOut) {
    for (let d = parseDate(cIn); d < parseDate(cOut); d = addDays(d, 1)) days.push(d)
  }
  const total = Number(res.total_amount || 0)
  if (!(total > 0)) return []
  if (!days.length) return [{ date: null, time: null, day: '', amount: round2(total) }]
  const count = days.length
  const share = round2(total / count)
  let remaining = total
  return days.map((d, i) => {
    const amount = i === count - 1 ? round2(remaining) : share
    remaining -= amount
    return { date: formatDateDMY(d), time: isoKey(d), day: d.toLocaleDateString([], { weekday: 'short' }), amount }
  })
}

/** Sums the rental already sitting in the persisted folio entries. */
function rentalSum(entries) {
  return (entries || []).reduce((s, e) => {
    if (e.type === 'room_charge') s += Number(e.amount || 0)
    // Donor provenance rows (*_out) are book-keeping for money that already
    // left this folio — counting the moved amount keeps the generator from
    // re-synthesising the very rent night that was transferred/split away.
    else if ((e.type || '').endsWith('_out')) s += Math.abs(Number(e.amount || 0))
    return s
  }, 0)
}

/**
 * Flattened folio transactions for the DATE | PARTICULAR | DESCRIPTION |
 * USER | AMOUNT ledger. Only room-billed orders/laundry count towards the
 * balance; the manual extra-charge remainder and every payment make up the
 * rest, so the column totals always add up to balance_due.
 */
/** A folio whose rows all moved away still holds only its *_out provenance
 *  book-keeping — per the Folio Operations layout it reads "NO FOLIO POSTED YET". */
function isDonorEmptyFolio(f) {
  if (!f) return false
  const hadOutflow = (f.folio_entries || []).some((e) => String(e.type || '').endsWith('_out'))
  const hasLiveRows = (f.folio_entries || []).some((e) => !/_(out|in)$/.test(e.type || '') && e.type !== 'attachment')
  return (
    hadOutflow &&
    !hasLiveRows &&
    !(f.orders || []).some((o) => o.payment_status === 'billed_to_room') &&
    !(f.laundry || []).some((l) => l.payment_status === 'billed_to_room')
  )
}

const donorEmptyFolio = computed(() => isDonorEmptyFolio(ledgerFolio.value))

function isClosedFolioBusinessDate(date) {
  const latest = businessDateStore.latestClosedDate
  if (!latest || !date) return false
  const entryDate = String(date).slice(0, 10)
  const latestClosed = String(latest).slice(0, 10)
  return Boolean(entryDate) && entryDate <= latestClosed
}

function buildLedgerEntries(src) {
  const f = src || null
  if (!f) return []
  const fol = f.folio || {}
  // A donor whose rows all moved to another folio has only its book-keeping
  // provenance (*_out) left — it reads as "NO FOLIO POSTED YET" per the
  // Folio Operations layout.
  if (isDonorEmptyFolio(f)) return []
  const entries = []
  // The rental posts as one row PER NIGHT ("Room 101 · Rent 24/09/2026")
  // instead of a single generic "RENTAL CHARGES" line, so each night is
  // identifiable and stay edits show up live. Only the nights the backend has
  // NOT already posted as room-charge entries are synthesised here (after
  // check-in the backend's own per-night rows cover the stay and the net is
  // zero, so nothing extra appears). A stay with no usable dates still folds
  // into one legacy row so TOTAL CHARGES stays in step with the top card.
  const rentalRows = buildRentalRows(f.reservation || null)
  const rentalTotal = rentalRows.reduce((s, r) => s + Number(r.amount || 0), 0)
  const rentalNet = Math.round((rentalTotal - rentalSum(f.folio_entries || [])) * 100) / 100
  if (rentalNet > 0.004) {
    const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100
    const roomNo = f.reservation?.room?.room_number || ''
    const nights = rentalRows.length > 1 ? rentalRows : [{ date: '', time: '', amount: rentalNet }]
    const scale = rentalTotal > 0 ? rentalNet / rentalTotal : 0
    let remaining = rentalNet
    nights.forEach((n, i) => {
      const amount = i === nights.length - 1 ? round2(remaining) : round2(n.amount * scale)
      remaining -= amount
      const dated = n.date ? `${roomNo ? `Room ${roomNo} · ` : ''}${t('stayview.rentNight', { date: n.date })}` : ''
      entries.push({
        key: `rental:${i}`,
        date: n.date || f.reservation?.check_in_date || '',
        time: n.time || '',
        particular: t('folio.roomCharge'),
        description: dated || t('folio.rentalCharges'),
        detail: '',
        user: '—',
        amount,
        credit: false,
        muted: false,
        rental: true,
        entryId: null,
        moveId: null,
      })
    })
  }
  for (const o of f.orders || []) {
    if (o.payment_status !== 'billed_to_room') continue
    if (!canSeeRoomPostings.value) continue
    entries.push({
      key: `o${o.order_id ?? o.order_number}`,
      date: o.date,
      time: o.posted_at || o.date || '',
      particular: particularLabel(o.particular, t('folio.roomPosting')),
      description: o.reference || o.order_number || t('folio.order'),
      detail: o.order_type || '',
      user: o.user || '—',
      amount: Number(o.total_amount ?? o.total ?? 0),
      credit: false,
      order: o,
      moveId: o.order_id ? `o:${o.order_id}` : null,
    })
  }
  for (const l of f.laundry || []) {
    if (l.payment_status !== 'billed_to_room') continue
    if (!canSeeRoomPostings.value) continue
    entries.push({
      key: `l${l.laundry_order_id ?? l.order_number}`,
      date: l.date,
      time: l.posted_at || l.date || '',
      particular: t('folio.laundry'),
      description: l.order_number || t('folio.laundry'),
      detail: l.service || '',
      user: l.user || '—',
      amount: Number(l.total_charge ?? l.total_amount ?? l.total ?? 0),
      credit: false,
      entryId: null,
      moveId: l.laundry_order_id ? `l:${l.laundry_order_id}` : null,
    })
  }
  // Persisted front-desk postings (add folio, discount, adjustment,
  // inclusion, transfers/splits/cuts and attachments) render line by line
  // with their own poster and date, and can be voided or downloaded.
  // Partner lookups: split/cut partners ride on related_folios; transfer
  // partners are deliberately absent from it (the chip must go away), so they
  // are resolved from the labels persisted when the transfer ran.
  const moverInfo = (rid) => {
    if (!rid) return null
    const known = (f.related_folios || []).find((r) => r.reservation_id === rid)
    if (known) return { guest_name: known.guest_name, folio_code: known.folio_code || '' }
    const label = transferLabelMap.value[String(rid)]
    return label ? { guest_name: label.guest_name, folio_code: label.folio_code || '' } : null
  }
  for (const e of f.folio_entries || []) {
    // A confirmed/pending stay must not see front-desk postings against the
    // room — only checked-in/out guests do. The nightly room charge and the
    // advance/deposit rows stay visible (they make up the booked bill).
    if (!canSeeRoomPostings.value && !['room_charge', 'payment'].includes(e.type)) continue
    const amount = Number(e.amount ?? 0)
    const isRefund = isFolioRefundEntry(e.type)
    // Operations re-parented from another folio (transfer/split/cut) read on
    // the target as "Transferred from <guest> (<code>)" per the Folio
    // Operations layout; the `_out` provenance rows on the donor read
    // "Transferred to <guest> (<code>)".
    const isProvenance = e.type.endsWith('_out') || e.type.endsWith('_in')
    const toPartner = isProvenance && e.type.endsWith('_out')
      ? moverInfo(e.source_reservation_id)
      : null
    const fromOther = e.source_reservation_id && e.source_reservation_id !== f.reservation?.reservation_id
    const fromPartner = fromOther && !toPartner ? moverInfo(e.source_reservation_id) : null
    const entryDate = e.business_date || e.date
    const businessDateClosed = isClosedFolioBusinessDate(entryDate)
    entries.push({
      key: `e${e.folio_entry_id}`,
      date: entryDate,
      time: e.posted_at || entryDate || '',
      type: e.type,
      // Desk-added charges (add charge, adjustment, inclusion) all read as
      // EXTRA CHARGES on the folio; their own label stays in the description.
      particular: folioEntryParticular(e),
      description: isRefund
        ? (e.description || t('stayview.refundLine'))
        : (e.description || folioEntryLabel(e.type)),
      detail: e.reference || '',
      user: e.user || '—',
      amount: Math.abs(amount),
      credit: amount <= 0 && e.type !== 'inclusion',
      // An operator-side posting to a company A/R account (creditors) is money
      // the stay no longer owes: it clears the balance like a payment (the
      // backend already removed the amount from room_charges) and must surface
      // under TOTAL PAID so a creditor-settled bill reads as paid. Only *_out
      // rows that actually moved money to ANOTHER folio are donor book-keeping
      // and stay balance-neutral.
      kind: e.type === 'creditors_out' ? 'creditors' : undefined,
      // Inclusions read on the ledger at their display value but never count
      // towards the balance (the backend keeps them out of room_charges too).
      // A donor transfer/split/cut provenance row (*_out) is pure book-keeping
      // — the moved money already left room_charges, so treating it as a
      // credit here would deduct the same amount twice. It still renders in
      // the ledger, just never moves the charges−credits total.
      balanceNeutral: e.type === 'inclusion' || (e.type.endsWith('_out') && e.type !== 'creditors_out'),
      muted: e.type === 'attachment' || amount === 0,
      refund: isRefund,
      entryId: e.folio_entry_id,
      moveId: e.folio_entry_id ? `e:${e.folio_entry_id}` : null,
      // Transfer/split/cut rows are the ledger's own book-keeping for money
      // that moved between folios. A donor `*_out` row is a provenance credit
      // (its effect already lives in room_charges), so it cannot be voided or
      // moved; only the target folio's live rows travel again.
      moveLine: /_(out|in)$/.test(e.type),
      hasAttachment: Boolean(e.attachment_url && e.folio_entry_id),
      attachmentName: e.attachment_name || '',
      canEditAction: ['room_charge', 'extra_charge', 'adjustment', 'discount', 'inclusion'].includes(e.type)
        && e.folio_entry_id != null
        && !businessDateClosed,
      editable: ['room_charge', 'extra_charge', 'adjustment', 'discount', 'inclusion'].includes(e.type)
        && e.folio_entry_id != null
        && !businessDateClosed
        && (canManageFolioOps.value || isManualFolioType(e.type) || (!restrictedFolioType(e.type) && !folioLocked.value)),
      businessDateClosed,
      movedFrom: fromPartner || null,
      movedTo: toPartner || null,
    })
  }
  // Legacy manual extra charges (posted before the ledger existed) still show
  // as one aggregate line only when nothing newer accounts for them.
  const legacy = Number(fol.legacy_extra_charges ?? fol.extra_charges ?? 0)
  if (legacy > 0 && canSeeRoomPostings.value) {
    entries.push({
      key: 'extra',
      date: fol.room_charges_date,
      particular: t('folio.extraCharges'),
      description: t('folio.manualCharge'),
      detail: '',
      user: fol.room_charge_user || '—',
      amount: legacy,
      credit: false,
      entryId: null,
    })
  }
  for (const p of f.payments || []) {
    const refunded = p.payment_status === 'refunded'
    const settled = p.payment_status === 'completed'
    entries.push({
      key: `p${p.payment_id ?? p.transaction_reference}`,
      date: p.date,
      time: p.posted_at || p.date || '',
      particular: refunded ? t('stayview.refundLine') : t('folio.payment'),
      description: refunded
        ? `${paymentDescription(p)} · ${t('paymentFields.statuses.refunded')}`
        : (settled
          ? paymentDescription(p)
          : `${paymentDescription(p)} · ${t(`paymentFields.statuses.${p.payment_status}`)}`),
      detail: p.transaction_reference || p.clickpesa_reference || '',
      user: p.user || '—',
      amount: Number(p.amount ?? 0),
      credit: true,
      // A refunded payment already released its credit from the advance; the
      // row stays visible as history but must not move the ledger again.
      balanceNeutral: refunded || !settled,
      kind: refunded ? 'refunded' : (settled ? 'payment' : 'unsettled_payment'),
      payment: p,
      editableByPayment: p.payment_id != null && EDITABLE_PAYMENT_STATUSES.includes(p.payment_status),
    })
  }
  // The advance/deposit taken at booking is part of TOTAL PAID but has no
  // ledger row of its own (completed payments already reset it as they come in),
  // so one deposit credit closes the gap and makes the bottom Paid column match
  // the top card exactly.
  const advancePaid = Number(fol.advance_payment ?? f.reservation?.advance_payment ?? 0)
  const paymentsShown = entries.reduce((sum, e) => sum + (e.kind === 'payment' ? e.amount : 0), 0)
  const deposit = Math.round((advancePaid - paymentsShown) * 100) / 100
  if (deposit > 0) {
    // The deposit row shows the advance's recorded date; older bookings taken
    // without a payment method never stored one, so fall back to the arrival
    // date that started its bill.
    entries.push({
      key: 'deposit',
      date: fol.advance_payment_date || f.reservation?.advance_payment_date || f.reservation?.check_in_date || '',
      time: '',
      particular: t('folio.payment'),
      description: t('stayview.advancePaid'),
      detail: f.reservation?.advance_payment_method ? advanceSourceLabel(f.reservation) : '',
      user: '—',
      amount: deposit,
      credit: true,
      kind: 'deposit',
      entryId: null,
      moveId: null,
    })
  }
  // FIFO: sort by the actual posting timestamp, not by a stringified key — a
  // string-sorted key made same-day postings (orders, laundry, payments) fall
  // out of chronological order and appear "random". Timestamps that are missing
  // sort first by their insertion order.
  entries.forEach((e, i) => {
    e.seq = i
  })
  entries.sort(
    (a, b) =>
      (Date.parse(a.time || a.date) || 0) - (Date.parse(b.time || b.date) || 0) || a.seq - b.seq,
  )
  return entries
}

const folioEntries = computed(() => buildLedgerEntries(ledgerFolio.value))

// Column totals for the folio ledger: charges that move the balance up and
// credits (payments, discounts, adjustments) that move it down. `paid` is a
// smaller, narrower figure: only money actually RECEIVED (recorded payments +
// the booking deposit) plus folio amounts settled via a creditor posting —
// the client expressly wants a bill posted to creditors to read as PAID — so
// the "Total Paid" column can never be inflated by a discount, a negative
// adjustment, an early-departure refund or an inclusion.
function totalsForEntries(entries) {
  let charges = 0
  let credits = 0
  let paid = 0
  for (const e of entries) {
    // A complimentary inclusion carries a display value but never moves the
    // balance: it shows on the ledger at its amount yet must not alter the
    // charges−credits total (or the matching balance card).
    if (e.balanceNeutral) continue
    if (e.credit) credits += e.amount
    else charges += e.amount
    if (e.kind === 'payment' || e.kind === 'deposit' || e.kind === 'creditors') paid += e.amount
  }
  return { charges, credits, paid }
}

const folioTotals = computed(() => totalsForEntries(folioEntries.value))

// The stay's OWN folio ledger totals, independent of whichever related folio
// is being viewed. The switcher's current-folio row reads from here so its
// figure never changes when a related bill is toggled open — it keeps showing
// exactly the current folio's charges − credits whether the bill is being
// viewed or not.
const currentFolioEntries = computed(() => buildLedgerEntries(folio.value))
const currentFolioTotals = computed(() => totalsForEntries(currentFolioEntries.value))

// Housekeeping tasks for the active stay's room (Tasks tab).
const roomTasks = ref([])
const roomTasksLoading = ref(false)
const roomTasksLoaded = ref(false)
let roomTasksPollTimer = null

/** Loads open tasks filtered to the active stay's room. Non-fatal on error. */
async function loadRoomTasks() {
  const room = activeBar.value?.roomId
  roomTasksLoading.value = true
  try {
    if (!room) {
      roomTasks.value = []
      return
    }
    const p = (await housekeepingApi.index({ room_id: room, per_page: 50 })).data
    roomTasks.value = Array.isArray(p) ? p : p?.data || []
  } catch {
    roomTasks.value = []
  } finally {
    roomTasksLoading.value = false
    roomTasksLoaded.value = true
  }
}

/** Runs a task workflow step (complete / delete) from the stay's Tasks tab. */
async function runRoomTask(task, verb) {
  actionBusy.value = true
  actionError.value = ''
  try {
    if (verb === 'destroy' && !window.confirm(t('stayview.taskConfirm'))) return
    await housekeepingApi[verb](task.task_id)
    await loadRoomTasks()
    actionError.value = verb === 'complete' ? t('stayview.taskCompleted') : t('stayview.taskDeleted')
  } catch (err) {
    actionError.value = apiErrorMsg(err, t('stayview.actionError'))
  } finally {
    actionBusy.value = false
  }
}

/** Switches the stay-view tab, lazily loading the room's tasks when needed. */
function setStayTab(key) {
  stayTab.value = key
  moreOpen.value = false
  if (key === 'tasks') loadRoomTasks()
}

/* ---------------- In-place front-desk actions (no navigation) ---------------- */

// Shared busy/error state for every modal action on this page.
const actionBusy = ref(false)
const actionError = ref('')
const attachmentActionBusy = ref(null)

/** Reads the most specific error a backend call returned: the first field
 * validation error, then the API message, then a locale fallback — so the
 * reception desk sees the real reason instead of a generic sentence.
 */
function apiErrorMsg(err, fallback) {
  const data = err.response?.data
  const first = data?.errors ? Object.values(data.errors)[0] : null
  return (Array.isArray(first) ? first[0] : first) || data?.message || fallback
}

/** Runs a reservation lifecycle action then silently refreshes the chart. */
async function runAction(fn) {
  actionBusy.value = true
  actionError.value = ''
  try {
    await fn()
    closeBarModal()
    await load(true)
  } catch (err) {
    actionError.value = apiErrorMsg(err, t('stayview.actionError'))
  } finally {
    actionBusy.value = false
  }
}

/** Checks the guest in (pending/confirmed bars). */
function doCheckIn(bar) {
  runAction(() => reservationApi.checkIn(bar.id))
}

/** Checks the guest out (in-house bars). */
function doCheckOut(bar) {
  runAction(() => reservationApi.checkOut(bar.id, {}))
}

// Cancellation dialog state. A standalone room confirms inline; a grouped
// booking lists its rooms so the desk can cancel some or all of them.
const showCancel = ref(false)
const cancelTarget = ref(null)

/** Opens the cancel dialog for a booking (standalone or grouped). */
function doCancel(bar) {
  cancelTarget.value =
    reservations.value.find((r) => r.reservation_id === bar.id) || {
      reservation_id: bar.id,
      guest_name: bar.guest_name,
      room: bar.room,
    }
  showCancel.value = true
}

/** Runs the cancellation chosen in the dialog against the right endpoint. */
async function confirmCancel(payload) {
  await runAction(() =>
    payload.mode === 'single'
      ? reservationApi.cancel(payload.reservationIds[0])
      : reservationApi.cancelGroup(payload.reservationIds),
  )
  showCancel.value = false
}

/* ---------------- Stay-view sub-actions (keep the modal open) ---------------- */

/** Runs a stay-view action, keeps the modal open and refreshes folio + chart. */
async function runStayAction(fn, focusId = null) {
  actionBusy.value = true
  actionError.value = ''
  let result
  try {
    result = await fn()
    const targetId = focusId || activeBar.value?.id
    if (focusId) viewingFolio.value = null
    if (targetId) await loadFolio(targetId)
    // An action may have changed the linked folio too (edit/void of one of its
    // rows); reload it so the toggled ledger stays accurate.
    const viewedId = viewingFolio.value?.reservation?.reservation_id
    if (viewedId && viewedId !== targetId) {
      const res = await reservationApi.folio(viewedId)
      viewingFolio.value = res.data
    }
    await load(true)
    // A stay action (amend, room move, edit/void, payment…) may have changed
    // the bar the stay modal is bound to — the reservations list is fresh, so
    // re-point the modal at the UPDATED row (e-mail, status, dates, balance)
    // instead of showing stale bar data (e.g. Send-invoice staying disabled
    // after the guest's e-mail arrives via amend-stay).
    const fresh = reservations.value.find((r) => r.reservation_id === targetId)
    if (fresh) activeBar.value = toPanelBar(fresh)
    else if (focusId && result?.data?.reservation) activeBar.value = toPanelBar(result.data.reservation)
  } catch (err) {
    actionError.value = apiErrorMsg(err, t('stayview.actionError'))
  } finally {
    actionBusy.value = false
  }
}

/* ----- Add Payment ----- */
const paymentModal = ref(false)
const paymentForm = ref({})
const paymentErrors = ref({})
const paymentTouched = ref(false)
const paymentSnapshot = ref({})
const payMode = ref('collect')
const creditorCompanies = ref([])
const creditorLoading = ref(false)

const creditorOptions = computed(() =>
  creditorCompanies.value.map((c) => ({
    value: c.company_id,
    label: `${c.name}${c.city ? ` (${c.city})` : ''}`,
  })),
)

const creditorCompany = computed(() =>
  creditorCompanies.value.find((c) => c.company_id === paymentForm.value.company_id),
)

const creditorAvailable = computed(() => Number(creditorCompany.value?.available_credit ?? 0))
const creditorBalance = computed(() => Number(creditorCompany.value?.current_balance ?? 0))
const creditorRemaining = computed(() => Math.max(0, creditorAvailable.value - creditorBalance.value))
const creditExceeded = computed(
  () => payMode.value === 'company' && paymentForm.value.amount > creditorRemaining.value,
)

/**
 * The folio's current outstanding balance. A post-to-creditors amount above
 * this is invalid and must be blocked before anything is saved. Uses the same
 * derived fallback as the folio card so a payload without balance_due does
 * not read as 0 here either.
 */
const folioBalanceDue = computed(() => {
  // The payment/creditor form settles the folio the desk is VIEWING. When a
  // related/split folio is open its own ledger balance is the one to collect,
  // never the current folio's (review: post-to-creditors pre-filled the wrong
  // balance while viewing a related folio).
  const viewed = viewingFolio.value?.reservation
  if (viewed) return folioRowBalance(viewed)
  // Read the SAME ledger balance the Balance card shows, never the backend
  // header `balance_due`: that header is recomputed from total_amount +
  // room_charges − advance and shifts when a due-out guest is carried past
  // their checkout (night audit accrues another night), so the amount payable /
  // postable to creditors disagreed with the amount the desk was shown. The
  // ledger is charges − payments, exactly what is payable.
  return folioRowBalance(activeBar.value)
})

/**
 * Loads the postable (active) companies for the creditor picker. Called when
 * the receptionist switches to Post-to-creditors, then cached for the stay.
 */
async function loadCreditorCompanies() {
  if (creditorCompanies.value.length) return
  creditorLoading.value = true
  try {
    const res = await companyApi.index({ status: 'active', per_page: 100 })
    creditorCompanies.value = res.data?.companies || res.data?.data || []
  } catch {
    creditorCompanies.value = []
  } finally {
    creditorLoading.value = false
  }
}

/**
 * Matches the reservation's recorded company (taken at booking) against the
 * postable directory so the picker opens pre-filled for corporate stays.
 */
function prefillCreditorCompany() {
  const booked = folio.value?.reservation?.company_name
  if (!booked) return
  const match = creditorCompanies.value.find(
    (c) => c.name.trim().toLowerCase() === String(booked).trim().toLowerCase(),
  )
  if (match) paymentForm.value.company_id = match.company_id
}

function genReqId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `req-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function openPaymentModal(mode = 'collect') {
  moreOpen.value = false
  // The payment posts to the folio the receptionist is VIEWING (the active
  // stay's own folio, or a related/split folio the switcher has opened) — never
  // to the current folio behind their back, which is exactly what used to turn
  // the current balance negative when settling a related bill.
  payMode.value = mode
  paymentForm.value = { amount: null, payment_method: 'cash', payment_provider: '', payment_account: '', transaction_reference: '', company_id: '', note: '', request_id: genReqId() }
  paymentErrors.value = {}
  paymentTouched.value = false
  paymentSnapshot.value = { ...paymentForm.value }
  actionError.value = ''
  if (mode === 'company') {
    const outstanding = folioBalanceDue.value
    if (outstanding > 0) paymentForm.value.amount = outstanding
    loadCreditorCompanies().then(() => prefillCreditorCompany())
  }
  paymentModal.value = true
}

async function setPayMode(mode) {
  if (payMode.value === mode) return
  payMode.value = mode
  paymentErrors.value = {}
  if (mode === 'company') {
    const outstanding = folioBalanceDue.value
    if (!paymentForm.value.amount && outstanding > 0) paymentForm.value.amount = outstanding
    if (!creditorCompanies.value.length) {
      await loadCreditorCompanies()
      prefillCreditorCompany()
    }
  }
}

const paySubmitDisabled = computed(() => {
  if (actionBusy.value || !(paymentForm.value.amount > 0)) return true
  if (payMode.value === 'company') return !paymentForm.value.company_id || creditExceeded.value
  return false
})

function paymentRules() {
  if (payMode.value === 'company') {
    return [
      { field: 'amount', check: positive(t) },
      { field: 'company_id', check: required(t) },
    ]
  }
  return [
    { field: 'amount', check: positive(t) },
    { field: 'payment_method', check: required(t) },
    {
      field: 'payment_provider',
      check: (v, f) => (requiresProvider(f.payment_method) && !v ? t('validations.fieldRequired') : ''),
    },
    {
      field: 'transaction_reference',
      check: (v, f) => (f.payment_method === 'bank' && !String(v || '').trim() ? t('validations.fieldRequired') : ''),
    },
  ]
}
async function submitPayment() {
  const f = paymentForm.value
  paymentTouched.value = true
  const errors = collectErrors(f, paymentRules())
  if (Object.keys(errors).length) {
    paymentErrors.value = errors
    return
  }
  // Post-to-creditors: never let an amount above the folio's current balance
  // through — the form shows the overage message, and this guard stops the
  // submission itself so nothing is saved on the creditor's account.
  if (payMode.value === 'company' && folioBalanceDue.value > 0 && Number(f.amount) > folioBalanceDue.value) {
    paymentErrors.value = { amount: t('stayview.amountExceedsBalance') }
    return
  }
  if (!activeBar.value?.id) return
  paymentModal.value = false
  // Post the payment to whatever folio is on screen: the active stay, or the
  // related (split) folio the receptionist is viewing right now. Posting to
  // the active bar only is exactly why paying a related folio put the money
  // on the CURRENT folio and left a negative balance behind.
  const target = activeFolioId.value || activeBar.value.id
  if (payMode.value === 'company') {
    await runStayAction(() =>
      reservationApi.folioCreditors(target, {
        company_id: f.company_id,
        amount: f.amount,
        note: f.note || null,
        request_id: f.request_id || genReqId(),
      }),
    )
  } else {
    const payload = {
      reservation_id: target,
      amount: f.amount,
      payment_method: f.payment_method,
      payment_provider: f.payment_provider || null,
      ...(f.payment_account ? { payment_account: f.payment_account } : {}),
      // Desk-taken payments are settled there and then; the old
      // "awaiting confirmation" step is removed for mobile money.
      payment_status: 'completed',
      ...(f.transaction_reference?.trim() ? { transaction_reference: f.transaction_reference.trim() } : {}),
    }
    await runStayAction(() => paymentApi.store(payload))
  }
  if (actionError.value) paymentModal.value = true
}
bindBlurValidation(watch, () => paymentForm.value, paymentSnapshot, paymentTouched, paymentErrors, paymentRules)

/* ----- Edit payment (correct amount / method / status / notes) ----- */

// Compact editor for a payment ledger row. Posts { amount?, payment_method?,
// payment_status?, notes?, transaction_reference? } to paymentApi.paymentEdit;
// the backend returns the updated payment with edited_by + edited_at, which
// the ledger row then shows under the payment line.
const paymentEditModal = ref(false)
const paymentEditForm = ref({})
const paymentEditErrors = ref({})
const paymentEditTouched = ref(false)
const paymentEditSnapshot = ref({})
const paymentEditTarget = ref(null)
const paymentEditDescriptionWanted = ref(false)
const paymentHistoryModal = ref(false)
const paymentHistoryTarget = ref(null)

const paymentMethodChanged = computed(() => String(paymentEditForm.value.payment_method || '')
  !== String(paymentEditSnapshot.value.payment_method || ''))
const paymentHistoryEntries = computed(() => [...(paymentHistoryTarget.value?.payment?.edit_history || [])]
  .sort((a, b) => {
    const aTime = a.created_at ? new Date(a.created_at).getTime() : 0
    const bTime = b.created_at ? new Date(b.created_at).getTime() : 0
    return (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime)
  }))

const paymentMethodOptions = computed(() =>
  effectivePaymentMethods(authStore.user?.tenant?.payment_methods, PAYMENT_METHODS).map((m) => ({
    value: m.value,
    label: m.label || t(`paymentFields.methods.${m.value}`),
  })),
)
const paymentProviderOptions = computed(() =>
  dedupeMobileAliases(
    providersFor(paymentEditForm.value.payment_method, authStore.user?.tenant?.payment_accounts),
    paymentEditForm.value.payment_method,
    { selected: paymentEditForm.value.payment_provider, accounts: authStore.user?.tenant?.payment_accounts },
  ).map((p) => ({
    value: p,
    label: accountLabel(p, authStore.user?.tenant?.payment_accounts) || t(`paymentFields.providers.${p}`),
  })),
)
const paymentStatusOptions = computed(() =>
  EDITABLE_PAYMENT_STATUSES.map((s) => ({
    value: s,
    label: t(`paymentFields.statuses.${s}`),
  })),
)

const payEditSubmitDisabled = computed(() => actionBusy.value || !(Number(paymentEditForm.value.amount) > 0))

watch(() => paymentEditForm.value.payment_method, (method, previous) => {
  if (!previous || method === previous) return
  if (method !== paymentEditSnapshot.value.payment_method) {
    paymentEditDescriptionWanted.value = true
    paymentEditForm.value.payment_account = ''
  } else {
    paymentEditDescriptionWanted.value = false
    paymentEditForm.value.notes = paymentEditSnapshot.value.notes || ''
    paymentEditErrors.value.notes = ''
  }
})

/** Opens the payment editor pre-filled from a payment ledger row. */
function openPaymentEdit(entry) {
  const p = entry?.payment || {}
  moreOpen.value = false
  closeEntryMenu()
  paymentEditTarget.value = entry
  paymentEditForm.value = {
    amount: Number(p.amount ?? 0),
    payment_method: p.payment_method || 'cash',
    payment_provider: p.payment_provider || '',
    payment_account: p.payment_account || configuredAccountLabel(p.payment_provider, authStore.user?.tenant?.payment_accounts),
    payment_status: p.payment_status || 'completed',
    notes: p.notes || '',
  }
  paymentEditErrors.value = {}
  paymentEditTouched.value = false
  paymentEditDescriptionWanted.value = false
  paymentEditSnapshot.value = { ...paymentEditForm.value }
  actionError.value = ''
  paymentEditModal.value = true
}

function paymentEditRules() {
  const rules = [
    { field: 'amount', check: positive(t) },
    { field: 'payment_method', check: required(t) },
  ]
  if (paymentMethodChanged.value && paymentEditDescriptionWanted.value) {
    rules.push({ field: 'notes', check: required(t) })
  }
  return rules
}

async function submitPaymentEdit() {
  const f = paymentEditForm.value
  paymentEditTouched.value = true
  const errors = collectErrors(f, paymentEditRules())
  if (Object.keys(errors).length) {
    paymentEditErrors.value = errors
    return
  }
  const target = paymentEditTarget.value
  if (!target?.payment?.payment_id) return
  paymentEditModal.value = false
  const payload = {
    amount: Number(f.amount),
    payment_method: f.payment_method,
    payment_provider: f.payment_provider || null,
    ...(f.payment_account ? { payment_account: f.payment_account } : {}),
    payment_status: f.payment_status || null,
    ...(paymentMethodChanged.value && !paymentEditDescriptionWanted.value
      ? {}
      : { notes: f.notes?.trim() || null }),
  }
  await runStayAction(() => paymentApi.paymentEdit(target.payment.payment_id, payload))
  if (actionError.value) {
    paymentEditModal.value = true
  } else {
    toast(t('stayview.paymentEditDone'))
  }
}

function openPaymentHistory(entry) {
  moreOpen.value = false
  closeEntryMenu()
  paymentHistoryTarget.value = entry
  paymentHistoryModal.value = true
}

function paymentHistoryFieldLabel(field) {
  const key = `stayview.paymentEditFields.${field}`
  return te(key) ? t(key) : humanizeValue(String(field || ''))
}

function paymentHistoryValue(field, value) {
  if (value === null || value === undefined || value === '') return '—'
  if (field === 'amount') return `${curCode()} ${fmtNum(value, 2)}`
  if (field === 'payment_method') return paymentMethodLabel(value)
  if (field === 'payment_provider') return paymentProviderLabel(value)
  const statusKey = `paymentFields.statuses.${value}`
  if (field === 'payment_status' && te(statusKey)) return t(statusKey)
  return String(value)
}
bindBlurValidation(watch, () => paymentEditForm.value, paymentEditSnapshot, paymentEditTouched, paymentEditErrors, paymentEditRules)

/* ----- Add Charges ----- */
const chargeModal = ref(false)
const chargeForm = ref({})
const chargeErrors = ref({})
const chargeTouched = ref(false)
const chargeSnapshot = ref({})
function openChargeModal() {
  moreOpen.value = false
  // Postings keep targeting the folio being viewed (the related folio opened
  // via the switcher), so a post-split charge lands on the viewed guest.
  chargeForm.value = { description: '', amount: null, request_id: genReqId() }
  chargeErrors.value = {}
  chargeTouched.value = false
  chargeSnapshot.value = { ...chargeForm.value }
  actionError.value = ''
  chargeModal.value = true
}
function chargeRules() {
  return [
    { field: 'description', check: required(t) },
    { field: 'amount', check: positive(t) },
  ]
}
async function submitCharge() {
  const f = chargeForm.value
  chargeTouched.value = true
  const errors = collectErrors(f, chargeRules())
  if (Object.keys(errors).length) {
    chargeErrors.value = errors
    return
  }
  if (!activeBar.value?.id) return
  chargeModal.value = false
  // Post the charge to whatever folio is on screen: the active stay, or the
  // related (split) folio the receptionist is viewing right now.
  const target = activeFolioId.value || activeBar.value.id
  await runStayAction(() =>
    reservationApi.postRoomCharge(target, {
      description: f.description,
      amount: f.amount,
      request_id: f.request_id || genReqId(),
    }),
  )
  if (actionError.value) chargeModal.value = true
}
bindBlurValidation(watch, () => chargeForm.value, chargeSnapshot, chargeTouched, chargeErrors, chargeRules)

/* ----- Folio operations (discount / adjustment / inclusion / move / upload) ----- */

// Active folio-op modal (null = closed). move keeps transfer/split/cut in one
// modal with a mode switch so the ledger pairs stay readable.
const folioOp = ref(null)
const folioOpForm = ref({})
const folioMoveMode = ref('transfer')

/** Human-readable ledger label for a persisted folio entry type. */
function folioEntryLabel(type) {
  const raw = String(type || '')
  const snake = `folio.${raw}`
  if (te(snake)) return t(snake)
  const camel = `folio.${raw.replace(/_([a-z])/g, (_, c) => c.toUpperCase())}`
  if (te(camel)) return t(camel)
  return humanizeValue(raw)
}

function particularLabel(raw, fallback) {
  const value = String(raw || '').trim()
  if (!value) return fallback
  const key = value.toUpperCase()
  if (['EXTRA CHARGES', 'ADD CHARGES', 'ADD CHARGE', 'ADJUSTMENT', 'INCLUSION', 'DISCOUNT', 'MANUAL CHARGE'].includes(key)) {
    return t('folio.extraCharges')
  }
  if (key === 'ROOM CHARGES') return t('folio.roomCharge')
  if (key === 'ROOM POSTING') return t('folio.roomPosting')
  return value
}

function folioEntryParticular(entry) {
  if (isFolioRefundEntry(entry.type)) return t('stayview.refundLine')
  const raw = entry.particular || (isManualFolioType(entry.type) ? 'EXTRA CHARGES' : null)
  if (raw) return particularLabel(raw, folioEntryLabel(entry.type))
  return folioEntryLabel(entry.type)
}

/** Transfer/split/cut/new-folio mode buttons for the move modal. */
const moveModes = computed(() => [
  { key: 'transfer', label: t('stayview.modeTransfer') },
  { key: 'split', label: t('stayview.modeSplit') },
  { key: 'cut', label: t('stayview.modeCut') },
  { key: 'newfolio', label: t('stayview.modeNewFolio') },
])

/* Two-panel split/transfer/cut/new-folio state. */
const moveSelected = ref([])
const moveTarget = ref('')
const moveTargets = ref([])
const moveTargetSearch = ref('')
const moveTargetLoading = ref(false)
const newFolioBusy = ref(false)

/**
 * Operations offered in the source (left) panel. Every persisted ledger row
 * and every room-billed invoice line qualifies for a move; rows without a
 * stable key (e.g. the legacy aggregate line, payments) do not.
 */
const moveSourceOptions = computed(() =>
  folioEntries.value
    .filter((e) => e.moveId != null && !e.moveLine)
    .map((e) => ({
      moveId: e.moveId,
      entryId: e.entryId ?? null,
      date: e.date,
      particular: e.particular,
      description: e.description,
      amount: e.amount,
      credit: !!e.credit,
      // Inclusions and attachments carry no balance and travel without moving
      // it; the backend moves them (and everything else with a stable key).
      selectable: true,
    })),
)

const allOpsSelected = computed(
  () => moveSourceOptions.value.length > 0 && moveSourceOptions.value.every((e) => moveSelected.value.includes(e.moveId)),
)

function toggleAllOps() {
  moveSelected.value = allOpsSelected.value ? [] : moveSourceOptions.value.map((e) => e.moveId)
}

/** The currently highlighted target folio (resolves the picked reservation id). */
const moveTargetObj = computed(() => moveTargets.value.find((tt) => tt.reservation_id === moveTarget.value) || null)

/** Searches receivable folios to use as the transfer/split destination. */
async function loadFolioTargets(q = '') {
  if (!activeBar.value?.id) return
  moveTargetLoading.value = true
  try {
    const res = await reservationApi.folioSearch({ q: q || undefined, exclude: activeBar.value.id, limit: 15 })
    const server = res.data?.folios || []
    // Freshly created split folios (status confirmed) are invisible to the
    // checked-in-only folio search, so merge the local mirror back in — both
    // on the initial picker and on every search keystroke.
    const local = (createdFolioTargets.value[String(activeBar.value.id)] || [])
      .filter((tt) => tt && tt.reservation_id !== activeBar.value.id && !server.some((s) => s.reservation_id === tt.reservation_id))
      .filter((tt) => {
        if (!q?.trim()) return true
        const needle = q.trim().toLowerCase()
        return [tt.guest_name, tt.folio_code, tt.room_number].some((v) => String(v ?? '').toLowerCase().includes(needle))
      })
    moveTargets.value = [...server, ...local]
  } catch {
    moveTargets.value = (createdFolioTargets.value[String(activeBar.value.id)] || [])
      .filter((tt) => tt && tt.reservation_id !== activeBar.value.id)
  } finally {
    moveTargetLoading.value = false
  }
}

function searchFolioTargets() {
  loadFolioTargets(moveTargetSearch.value.trim())
}

function setMoveMode(mode) {
  folioMoveMode.value = mode
  moveSelected.value = []
  moveTarget.value = ''
  moveTargetSearch.value = ''
  loadFolioTargets('')
}

/** Creates a second folio for the stay via a room hearing (mode 'newfolio'). */
async function createNewFolioTarget() {
  if (!activeBar.value?.id || newFolioBusy.value || actionBusy.value) return
  newFolioBusy.value = true
  try {
    const res = await reservationApi.folioOpenNewFolio(activeBar.value.id)
    const created = res.data?.target_reservation
    await load(true)
    await loadFolioTargets('')
    // The freshly opened folio has status 'confirmed', so the checked-in-only
    // folio search never lists it — add it to the picker manually so the
    // receptionist can select it as the move destination.
    if (created?.reservation_id) {
      const shape = {
        reservation_id: created.reservation_id,
        folio_code: created.folio_code,
        guest_name: created.guest_name,
        room_number: created.room?.room_number || '',
        status: created.status || 'confirmed',
        balance_due: Number(created.balance_due ?? 0),
        check_in_date: created.check_in_date || '',
        check_out_date: created.check_out_date || '',
      }
      // Persist so the created folio re-appears on the split/transfer picker
      // after the modal closes and is findable via search.
      rememberCreatedFolio(activeBar.value.id, shape)
      moveTargets.value = [shape, ...moveTargets.value.filter((tt) => tt.reservation_id !== shape.reservation_id)]
      moveTarget.value = shape.reservation_id
    }
  } catch (err) {
    actionError.value = apiErrorMsg(err, t('stayview.actionError'))
  } finally {
    newFolioBusy.value = false
  }
}

/** Moves the selected operations onto the chosen target folio. */
async function moveSelectedOps() {
  const bar = activeBar.value
  if (!bar?.id || !moveSelected.value.length || !moveTarget.value || actionBusy.value) return
  const selected = [...moveSelected.value]
  const entryIds = selected.filter((k) => k.startsWith('e:')).map((k) => k.slice(2))
  const orderIds = selected.filter((k) => k.startsWith('o:')).map((k) => k.slice(2))
  const laundryIds = selected.filter((k) => k.startsWith('l:')).map((k) => k.slice(2))
  // The command the receptionist actually chose before the new-folio shortcut
  // rewrites it to a plain transfer for the API (transfer = onto another
  // guest's bill -> related chip removed later; new-folio = same guest's extra
  // folio -> chip stays).
  const realMode = folioMoveMode.value
  // "New Folio" opens the target folio first (createNewFolioTarget); the move
  // itself is a plain transfer on to that already-existing folio — the backend
  // only accepts transfer/split/cut as a move mode.
  const mode = realMode === 'newfolio' ? 'transfer' : realMode
  const payload = {
    mode,
    target_reservation_id: moveTarget.value,
    entry_ids: entryIds,
    order_ids: orderIds,
    laundry_ids: laundryIds,
    description: folioOpForm.value.description?.trim() || '',
  }
  folioOp.value = null
  await runStayAction(() => reservationApi.folioTransfer(bar.id, payload))
  if (actionError.value) {
    folioOp.value = 'move'
    return
  }
  // A transfer moved money off this folio onto ANOTHER guest's bill — that
  // target must not linger below as a "Related Folio" chip. The partner labels
  // are kept so the receiver's ledger can still read "Transfer from <guest>"
  // and the sender's "Transfer to <guest>".
  if (realMode === 'transfer') {
    const targetRow = moveTargetObj.value
    markTransferredAway(
      bar.id,
      moveTarget.value,
      { reservation_id: bar.id, guest_name: bar.guest_name, folio_code: bar.folio_code },
      { reservation_id: targetRow?.reservation_id, guest_name: targetRow?.guest_name, folio_code: targetRow?.folio_code },
    )
  }
}

/** Total of the operations currently ticked in the move source panel. */
const moveSelectedTotal = computed(() => {
  const byId = new Map(moveSourceOptions.value.map((e) => [e.moveId, e]))
  return moveSelected.value.reduce((sum, id) => sum + (byId.get(id)?.amount || 0), 0)
})

const folioOpTitle = computed(() => {
  if (folioOp.value === 'discount') return t('stayview.folioDiscountTitle')
  if (folioOp.value === 'adjustment') return t('stayview.folioAdjustmentTitle')
  if (folioOp.value === 'inclusion') return t('stayview.folioInclusionTitle')
  if (folioOp.value === 'move') return t('stayview.folioMoveTitle')
  if (folioOp.value === 'deposit') return t('stayview.addDeposit')
  if (folioOp.value === 'refund') return t('stayview.refundTitle')
  return t('stayview.folioUploadTitle')
})

const folioOpPostLabel = computed(() => {
  if (folioOp.value === 'discount') return t('stayview.postDiscount')
  if (folioOp.value === 'adjustment') return t('stayview.postAdjustment')
  if (folioOp.value === 'inclusion') return t('stayview.postInclusion')
  if (folioOp.value === 'move') return t('stayview.postMove')
  if (folioOp.value === 'deposit') return t('stayview.addDeposit')
  if (folioOp.value === 'refund') return t('stayview.refundPayment')
  return t('stayview.postUpload')
})

const refundablePayments = computed(() =>
  (viewingFolio.value?.payments || folio.value?.payments || []).filter(
    (p) => p.payment_id != null && p.payment_status === 'completed',
  ),
)

const folioOpCanPost = computed(() => {
  const f = folioOpForm.value
  if (folioOp.value === 'discount') return Number(f.amount) > 0
  if (folioOp.value === 'adjustment') return f.amount !== '' && Number(f.amount) !== 0
  if (folioOp.value === 'inclusion') return !!(f.description && f.description.trim()) && Number(f.amount) >= 0
  if (folioOp.value === 'move') return moveSelected.value.length > 0 && !!moveTarget.value
  if (folioOp.value === 'deposit') {
    return Number(f.amount) > 0 && !!f.payment_method &&
      (!requiresProvider(f.payment_method) || !!f.payment_provider)
  }
  if (folioOp.value === 'refund') return !!f.payment_id
  return f.files && f.files.length > 0
})

function folioOpIsWide(op) {
  return ['move', 'refund', 'upload'].includes(op)
}

function openFolioOp(op, mode = 'transfer') {
  moreOpen.value = false
  // Discounts/adjustments/inclusions land on the folio being viewed; moving
  // operations always start from the active stay's folio.
  if (op === 'move') viewingFolio.value = null
  folioOp.value = op
  folioMoveMode.value = mode
  folioOpForm.value = {
    amount: null,
    description: '',
    payment_method: 'cash',
    payment_provider: '',
    payment_account: '',
    payment_id: '',
    target_reservation_id: '',
    new_room_id: '',
    files: [],
  }
  moveSelected.value = []
  moveTarget.value = ''
  moveTargetSearch.value = ''
  moveTargets.value = []
  actionError.value = ''
  if (op === 'move') loadFolioTargets('')
}

function onFolioFilesPick(event) {
  folioOpForm.value.files = Array.from(event.target.files || [])
}

async function submitFolioOp() {
  const bar = activeBar.value
  const f = folioOpForm.value
  if (!bar?.id || !folioOpCanPost.value) return
  const op = folioOp.value
  // Discounts/adjustments/inclusions post to the folio currently on screen:
  // after a split the receptionist may be viewing the related folio.
  const target = activeFolioId.value || bar.id
  let payload = null
  if (op === 'discount') {
    payload = { amount: f.amount, description: f.description || null }
  } else if (op === 'adjustment') {
    payload = { amount: f.amount, description: f.description || null }
  } else if (op === 'inclusion') {
    payload = {
      description: f.description,
      amount: Number.isFinite(Number(f.amount)) && Number(f.amount) > 0 ? Number(f.amount) : 0,
    }
  } else if (op === 'deposit') {
    payload = {
      reservation_id: target,
      amount: f.amount,
      payment_method: f.payment_method,
      payment_provider: f.payment_provider || null,
      ...(f.payment_account ? { payment_account: f.payment_account } : {}),
      payment_status: 'completed',
    }
  } else if (op === 'move') {
    await moveSelectedOps()
    return
  }
  folioOp.value = null
  await runStayAction(() => {
    if (op === 'discount') return reservationApi.folioDiscount(target, payload)
    if (op === 'adjustment') return reservationApi.folioAdjustment(target, payload)
    if (op === 'inclusion') return reservationApi.folioInclusion(target, payload)
    if (op === 'deposit') return paymentApi.store(payload)
    if (op === 'refund') return paymentApi.refund(f.payment_id, {})
    if (op === 'move') return reservationApi.folioTransfer(bar.id, payload)
    return reservationApi.folioAttachments(target, f.files)
  })
  if (actionError.value) folioOp.value = op
}

/** Voids a persisted ledger entry (reverses its effect on the balance). */
async function voidFolioEntry(e) {
  if (!e?.entryId || actionBusy.value) return
  if (!window.confirm(`${t('folio.void')} · ${e.description} — ${curCode()} ${fmtNum(e.amount)}?`)) return
  await runStayAction(() => reservationApi.folioEntryVoid(e.entryId))
}

/** Removes an uploaded folio attachment (file + its ledger row). */
async function removeFolioAttachment(e) {
  if (!e?.entryId || actionBusy.value) return
  await runStayAction(() => reservationApi.folioEntryDeleteAttachment(e.entryId))
}

async function loadFolioAttachment(e) {
  if (!e?.entryId || attachmentActionBusy.value) return null
  actionError.value = ''
  attachmentActionBusy.value = e.entryId
  try {
    const res = await reservationApi.folioAttachment(e.entryId)
    const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: 'application/octet-stream' })
    return { blob, name: e.attachmentName || `attachment-${e.entryId}` }
  } catch (err) {
    actionError.value = apiErrorMsg(err, t('stayview.actionError'))
    return null
  } finally {
    attachmentActionBusy.value = null
  }
}

async function viewFolioAttachment(e) {
  closeEntryMenu()
  const loaded = await loadFolioAttachment(e)
  if (!loaded) return
  try {
    const url = URL.createObjectURL(loaded.blob)
    const opened = window.open(url, '_blank', 'noopener,noreferrer')
    if (!opened) saveBlob(loaded.blob, loaded.name)
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  } catch (err) {
    actionError.value = apiErrorMsg(err, t('stayview.actionError'))
  }
}

async function downloadFolioAttachment(e) {
  closeEntryMenu()
  const loaded = await loadFolioAttachment(e)
  if (loaded) saveBlob(loaded.blob, loaded.name)
}

/* ----- Edit folio entry (reword the note or fix the posted amount) ----- */
const folioEdit = ref(null)
const folioEditForm = ref({})
const folioEditErrors = ref({})

/** Row currently highlighted by the VIEW action (flashes, then clears). */
const viewedRow = ref(null)

/** Entry whose read-only detail is shown by the VIEW action. */
const folioView = ref(null)

const viewEntryLine = computed(() => formatDateTime(folioView.value?.time || folioView.value?.date).slice(0, 16))

const viewEntryDescription = computed(() => {
  const e = folioView.value
  if (!e) return ''
  const desc = e.description || e.particular || ''
  return e.detail ? `${desc} · ${e.detail}` : desc
})

/** Receipt payload for an F&B room-posting row (order with item lines). */
const viewEntryReceipt = computed(() => {
  const e = folioView.value
  const order = e?.order
  if (!order || !Array.isArray(order.items) || !order.items.length) return null
  const guest = order.guest_name || ledgerHeader.value?.guest || ''
  const room = order.room_number || ledgerHeader.value?.room || ''
  return {
    receiptNo: order.order_number || order.reference || t('folio.order'),
    date: formatDateDMY(e?.date),
    time: e?.time ? new Date(e.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
    room,
    serviceTable: order.table_number || '',
    guest,
    items: order.items,
    billAmount: order.total_amount,
    amount: e?.amount ?? order.total_amount ?? 0,
  }
})

/** Hotel contact block printed on the room-posting receipt. */
const tenantAddress = computed(() => {
  const tnt = authStore.user?.tenant || {}
  return [tnt.address, [tnt.city, tnt.country].filter(Boolean).join(', ')].filter(Boolean).join(', ') || ''
})
const tenantContact = computed(() => {
  const tnt = authStore.user?.tenant || {}
  return [tnt.phone ? `Tel: ${tnt.phone}` : '', tnt.email ? tnt.email : ''].filter(Boolean).join(' · ') || ''
})
const tenantPlace = computed(() => Boolean(tenantAddress.value || tenantContact.value))

/** Per-row three-dot action menu, anchored to the clicked button. */
const entryMenu = ref(null)
const unauthorizedFolioAction = ref(null)

const unauthorizedFolioMessage = computed(() => {
  const action = unauthorizedFolioAction.value
  if (!action) return ''
  let type = t('folio.notAuthorizedEntry')
  if (action.type === 'room_charge') type = t('folio.notAuthorizedRoomCharge')
  if (action.type === 'room_posting') type = t('folio.notAuthorizedRoomPosting')
  if (action.type === 'laundry') type = t('folio.notAuthorizedLaundry')
  return t(action.action === 'edit' ? 'folio.notAuthorizedEdit' : 'folio.notAuthorizedVoid', { type })
})

function restrictedFolioType(type) {
  return ['room_charge', 'room_posting', 'laundry'].includes(type)
}

function isManualFolioType(type) {
  return ['extra_charge', 'discount', 'adjustment', 'inclusion'].includes(type)
}

function canVoidEntry(entry) {
  if (!entry?.entryId || entry.moveLine || entry.businessDateClosed) return false
  if (entry.hasAttachment) return true
  if (canManageFolioOps.value) return true
  return isManualFolioType(entry.type) || (!restrictedFolioType(entry.type) && !folioLocked.value)
}

function requestEditEntry(entry) {
  closeEntryMenu()
  if (!entry?.editable) {
    unauthorizedFolioAction.value = { action: 'edit', type: entry?.type }
    return
  }
  openEditEntry(entry)
}

function requestVoidEntry(entry) {
  closeEntryMenu()
  if (!canVoidEntry(entry)) {
    unauthorizedFolioAction.value = { action: 'void', type: entry?.type }
    return
  }
  if (entry.hasAttachment) removeFolioAttachment(entry)
  else voidFolioEntry(entry)
}

function toggleEntryMenu(entry, event) {
  if (entryMenu.value?.entry === entry) {
    entryMenu.value = null
    return
  }
  const rect = event.currentTarget.getBoundingClientRect()
  const width = 220
  entryMenu.value = {
    entry,
    x: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
    y: Math.min(rect.bottom + 4, window.innerHeight - 60),
  }
}

function closeEntryMenu() {
  entryMenu.value = null
}

/** Opens the entry read-only and briefly highlights the row. */
function viewEntry(e) {
  folioView.value = e
  viewedRow.value = e?.key || e?.entryId
  window.setTimeout(() => {
    if (viewedRow.value === (e?.key || e?.entryId)) viewedRow.value = null
  }, 1600)
}

/** Opens the edit form pre-filled from an editable ledger row. */
function openEditEntry(e) {
  if (!e?.entryId) return
  moreOpen.value = false
  folioEdit.value = e
  folioEditForm.value = {
    description: e.description || '',
    amount: Math.abs(e.amount || 0),
    type: e.type,
    credit: Boolean(e.credit),
  }
  folioEditErrors.value = {}
  actionError.value = ''
}

function folioEditCanSave() {
  const amount = Number(folioEditForm.value.amount)
  return Boolean(folioEditForm.value.description?.trim())
    && Number.isFinite(amount)
    && (folioEditForm.value.type === 'inclusion' ? amount >= 0 : amount > 0)
}

/** Persists the edited row via PUT folio/entries/{id}, then reloads the folio. */
async function submitEditEntry() {
  const f = { ...folioEditForm.value }
  const amount = Number(f.amount)
  const errs = {}
  if (!f.description?.trim()) errs.description = t('validations.fieldRequired')
  if (!Number.isFinite(amount) || (f.type === 'inclusion' ? amount < 0 : amount <= 0)) {
    errs.amount = t('validations.positiveAmount')
  }
  folioEditErrors.value = errs
  if (Object.keys(errs).length || !folioEdit.value?.entryId) return
  const entryId = folioEdit.value.entryId
  folioEdit.value = null
  const signedAmount = (f.credit ? -1 : 1) * Math.abs(amount)
  await runStayAction(() =>
    reservationApi.folioEntryUpdate(entryId, { description: f.description.trim(), amount: signedAmount }),
  )
}

/* ----- Amend stay / room move ----- */
const amendModal = ref(false)
const amendIsRoomMove = ref(false)
const amendForm = ref({})
const amendErrors = ref({})
const amendTouched = ref(false)
const amendSnapshot = ref({})

/** Rooms as searchable options for the amend/room-move picker. */
const roomMoveOptions = computed(() => {
  const currentRoomId = folio.value?.reservation?.room_id || activeBar.value?.room_id
  const currentType = rooms.value.find((r) => r.room_id === currentRoomId)?.room_type
  return [...rooms.value]
    .sort((a, b) => {
      if (currentType && a.room_type !== b.room_type) {
        if (a.room_type === currentType) return -1
        if (b.room_type === currentType) return 1
      }
      return String(a.room_number).localeCompare(String(b.room_number), undefined, { numeric: true })
    })
    .map((room) => ({
      value: room.room_id,
      label: `${room.room_number} · ${roomTypeLabel(room.room_type)} · ${curCode()} ${formatPrice(room.price_per_night)}`,
    }))
})

/** Nights between the amend form's arrival and departure dates. */
const amendNights = computed(() => {
  const f = amendForm.value
  if (!f.check_in_date || !f.check_out_date) return 0
  const days = diffDays(parseDate(f.check_in_date), parseDate(f.check_out_date))
  return Number.isFinite(days) && days > 0 ? days : 0
})

/** Nightly rate of the room being amended (0 when none selected). */
const amendRate = computed(() => {
  const f = amendForm.value
  const room = rooms.value.find((r) => r.room_id === f.room_id)
  return Number(room?.price_per_night) || 0
})

/** Suggested total for the amended stay: nights × nightly rate. */
const amendTotal = computed(() => amendNights.value * amendRate.value)

/**
 * The rooms of the booking party when the bar being amended belongs to a
 * group. Empty for a single-room stay, where the form edits just that room.
 * The list view usually carries `group.rooms[]`, but the housekeeping board
 * feed (used by admin/manager) omits it, so we also fetch the reservation
 * directly when the in-memory row has no group.
 */
const amendGroupRooms = ref([])
const amendIsGroup = computed(() => amendGroupRooms.value.length > 1)
// Which rooms the shared amend should touch (all live rooms by default).
const amendSelectedRoomIds = ref([])
const amendRoomSort = ref('room')
// Holds the group payload while the desk confirms releasing unticked rooms.
const amendReleaseConfirm = ref(false)
const amendPendingPayload = ref(null)
const amendCompare = ref({})

/** Rooms that will be released (freed) if the amend is saved as-is. */
const amendReleaseRooms = computed(() =>
  amendGroupRooms.value.filter(
    (r) =>
      !amendSelectedRoomIds.value.includes(r.reservation_id) &&
      (r.status === 'pending' || r.status === 'confirmed'),
  ),
)
const amendReleaseNames = computed(() =>
  amendReleaseRooms.value.map((r) => r.room_number || '—').join(', '),
)

/** Room checkboxes for the party, ordered by the desk's choice. */
const amendGroupRoomOptions = computed(() => {
  const options = amendGroupRooms.value
    .filter((room) => !room.released_at && room.status !== 'cancelled')
    .map((room) => {
      const full = rooms.value.find((r) => r.room_id === room.room_id)
      return {
        value: room.reservation_id,
        room_number: room.room_number ?? full?.room_number ?? '—',
        room_type: full?.room_type ?? room.room_type ?? '',
        price: Number(full?.price_per_night) || 0,
        is_primary: !!room.is_primary,
        guest_name: room.guest_name || '',
        first_name: room.first_name || '',
        last_name: room.last_name || '',
        guest_email: room.guest_email || '',
        guest_phone: room.guest_phone || '',
        country_code: room.country_code || '',
        nationality: room.nationality || room.country || '',
        id_type: room.id_type || '',
        id_number: room.id_number || '',
        vip_status: room.vip_status ?? false,
        check_in_date: room.check_in_date || '',
        check_out_date: room.check_out_date || '',
        num_adults: room.num_adults,
        num_children: room.num_children,
      }
    })
  return sortRoomOptions(options, amendRoomSort.value)
})

/** Loads the party's rooms into the amend modal (in-memory first, then API). */
async function loadAmendGroupRooms(reservationId) {
  if (!reservationId) return
  const local = reservations.value.find((r) => r.reservation_id === reservationId)?.group?.rooms
  if (Array.isArray(local) && local.length > 1) {
    setAmendGroupRooms(local, reservationId)
    return
  }
  try {
    const resp = await reservationApi.show(reservationId)
    const rooms = resp?.data?.reservation?.group?.rooms || []
    if (amendModal.value && rooms.length > 1) setAmendGroupRooms(rooms, reservationId)
  } catch {
    /* no group (or not readable) — treat as a single-room amend */
  }
}

function amendGuestFields(room) {
  const names = String(room.guest_name || '').trim().split(/\s+/)
  return {
    first_name: room.first_name || names.shift() || '',
    last_name: room.last_name || names.join(' ') || '',
    guest_phone: formatPhoneNational(room.guest_phone || ''),
    guest_email: room.guest_email || '',
    country_code: room.country_code || 'TZ',
    nationality: room.nationality || room.country || '',
    id_type: room.id_type || '',
    id_number: room.id_number || '',
    vip_status: room.vip_status ?? false,
    check_in_date: room.check_in_date || '',
    check_out_date: room.check_out_date || '',
    num_adults: room.num_adults ?? amendForm.value.num_adults,
    num_children: room.num_children ?? amendForm.value.num_children,
  }
}

/** Seeds the active group rooms and ticks the stay being amended. */
function setAmendGroupRooms(rooms, activeId = null) {
  const activeRooms = rooms.filter((r) => !r.released_at && r.status !== 'cancelled')
  amendGroupRooms.value = activeRooms
  // Amending one guest's stay must not silently rewrite the whole party, so
  // only the viewed stay starts ticked. Cancelled/released rooms are hidden.
  const current = activeRooms.find((r) => String(r.reservation_id) === String(activeId))
  amendSelectedRoomIds.value = current ? [current.reservation_id] : []
  amendCompare.value = current ? amendGuestFields(current) : {}
}

function focusAmendRoom(room) {
  amendSelectedRoomIds.value = [room.value]
  const target = amendGroupRooms.value.find((r) => String(r.reservation_id) === String(room.value))
  const fields = amendGuestFields({ ...target, ...room })
  amendForm.value = {
    ...amendForm.value,
    ...fields,
  }
  amendCompare.value = fields
  amendSnapshot.value = { ...amendForm.value }
  amendTouched.value = false
  amendErrors.value = {}
}

function openAmendModal(roomMove = false) {
  moreOpen.value = false
  const res = folio.value?.reservation || activeBar.value || {}
  amendIsRoomMove.value = roomMove
  amendForm.value = {
    room_id: res.room_id || res.room?.room_id || null,
    check_in_date: res.check_in_date || res.arrivalIso || '',
    check_out_date: res.check_out_date || res.departureIso || '',
    num_adults: res.num_adults ?? 1,
    num_children: res.num_children ?? 0,
    first_name: res.first_name || '',
    last_name: res.last_name || '',
    guest_phone: formatPhoneNational(res.guest_phone),
    country_code: res.country_code || 'TZ',
    guest_email: res.guest_email || res.guest?.email || '',
    nationality: res.nationality || res.country || res.guest?.nationality || res.guest?.country || '',
    id_type: res.id_type || res.guest?.id_type || '',
    id_number: res.id_number || res.guest?.id_number || '',
    vip_status: res.vip_status ?? res.guest?.vip_status ?? false,
  }
  amendCompare.value = amendGuestFields({
    ...res,
    guest_email: res.guest_email || res.guest?.email || '',
    nationality: res.nationality || res.country || res.guest?.nationality || res.guest?.country || '',
    id_type: res.id_type || res.guest?.id_type || '',
    id_number: res.id_number || res.guest?.id_number || '',
    vip_status: res.vip_status ?? res.guest?.vip_status ?? false,
  })
  amendErrors.value = {}
  amendTouched.value = false
  amendSnapshot.value = { ...amendForm.value }
  actionError.value = ''
  amendModal.value = true
  // Party rooms for a group stay (may arrive a tick later for the HK feed).
  amendGroupRooms.value = []
  amendSelectedRoomIds.value = []
  amendRoomSort.value = 'room'
  loadAmendGroupRooms(res.reservation_id || activeBar.value?.id)
}
function amendRules() {
  return [
    { field: 'first_name', check: required(t) },
    { field: 'last_name', check: required(t) },
    { field: 'guest_email', check: email(t) },
    { field: 'guest_phone', check: phone(t) },
    { field: 'check_in_date', check: required(t) },
    { field: 'check_out_date', check: required(t) },
    { field: 'check_out_date', check: after(t, 'check_in_date') },
    { field: 'num_adults', check: minInteger(t, 1) },
    { field: 'num_children', check: minInteger(t, 0) },
  ]
}
async function submitAmend() {
  const f = amendForm.value
  amendTouched.value = true
  const errors = collectErrors(f, amendRules())
  if (Object.keys(errors).length) {
    amendErrors.value = errors
    return
  }
  if (!activeBar.value?.id) return
  // Only send a field when it actually changed, so a room move never wipes
  // guest details (and vice versa).
  const payload = {
    room_id: f.room_id,
    check_in_date: f.check_in_date,
    check_out_date: f.check_out_date,
    num_adults: Number(f.num_adults) || 1,
    num_children: Number(f.num_children) || 0,
  }
  // Re-price the amended stay: total = nights × nightly rate. Without this,
  // extending checkout divides the existing total across more nights (e.g.
  // TZS 100,000 for 1 night becomes TZS 50,000 for 2 nights) and breaks the
  // total balance. Only re-price when the dates actually changed, and only for
  // a single-room amend — group parties keep their existing totals.
  const datesChanged =
    f.check_in_date !== (amendSnapshot.value.check_in_date || '') ||
    f.check_out_date !== (amendSnapshot.value.check_out_date || '')
  if (!amendIsGroup.value && datesChanged && amendTotal.value > 0) {
    payload.total_amount = amendTotal.value
  }
  const compare = amendCompare.value || folio.value?.reservation || {}
  if (f.first_name !== (compare.first_name ?? '') && f.first_name) payload.first_name = f.first_name
  if (f.last_name !== (compare.last_name ?? '') && f.last_name) payload.last_name = f.last_name
  if (f.guest_phone) {
    const phoneCheck = validatePhoneNumber(f.guest_phone, f.country_code || 'TZ')
    if (String(phoneCheck.number || '').replace(/\D/g, '') !== String(compare.guest_phone || '').replace(/\D/g, '')) {
      payload.guest_phone = phoneCheck.number
      if (f.country_code && f.country_code !== (compare.country_code || '')) payload.country_code = f.country_code
    }
  }
  // The e-mail is sent on every amend that carries one (even when it already
  // matches the reservation) so the folio/Guest-Details/send-invoice always
  // read the address of record from the reservation after an amendment.
  if (f.guest_email) payload.guest_email = f.guest_email
  if ((f.nationality || '') !== (compare.nationality || '')) payload.nationality = f.nationality || null
  if ((f.id_type || '') !== (compare.id_type || '')) payload.id_type = f.id_type || null
  if ((f.id_number || '') !== (compare.id_number || '')) payload.id_number = f.id_number || null
  if (Boolean(f.vip_status) !== Boolean(compare.vip_status)) payload.vip_status = Boolean(f.vip_status)
  if (amendIsGroup.value && amendIsRoomMove.value) {
    const ids = amendSelectedRoomIds.value.slice()
    if (!ids.length) {
      amendErrors.value = { ...amendErrors.value, room_id: t('stayview.selectAtLeastOneRoom') }
      return
    }
    if (ids.length === 1) {
      const individualPayload = { ...payload }
      amendModal.value = false
      await runStayAction(() => reservationApi.update(ids[0], individualPayload), ids[0])
      if (actionError.value) amendModal.value = true
      return
    }
    const groupPayload = {
      ...payload,
      room_ids: ids,
      room_move: true,
      release_unselected: false,
    }
    amendModal.value = false
    await runStayAction(() => reservationApi.groupAmend(activeBar.value.id, groupPayload), ids[0])
    if (actionError.value) amendModal.value = true
    return
  }
  if (amendIsGroup.value) {
    // Every room keeps its own assignment (no room move here); the ticked
    // rooms are amended and any unticked active room is released.
    const ids = amendSelectedRoomIds.value.slice()
    if (!ids.length) {
      amendErrors.value = { ...amendErrors.value, room_id: t('stayview.selectAtLeastOneRoom') }
      return
    }
    if (ids.length === 1) {
      const individualPayload = { ...payload }
      delete individualPayload.room_id
      amendModal.value = false
      await runStayAction(() => reservationApi.update(ids[0], individualPayload), ids[0])
      if (actionError.value) amendModal.value = true
      return
    }
    // Never release the unticked rooms: amending one guest's stay must leave
    // the rest of the party exactly as it was. Cancelling is a separate action.
    const groupPayload = { ...payload, room_ids: ids, release_unselected: false }
    delete groupPayload.room_id
    amendModal.value = false
    await runStayAction(() => reservationApi.groupAmend(activeBar.value.id, groupPayload))
    if (actionError.value) amendModal.value = true
    return
  }
  amendModal.value = false
  await runStayAction(() => reservationApi.update(activeBar.value.id, payload))
  if (actionError.value) amendModal.value = true
}
async function confirmAmendRelease() {
  const groupPayload = amendPendingPayload.value
  amendReleaseConfirm.value = false
  amendPendingPayload.value = null
  if (!groupPayload || !activeBar.value?.id) return
  amendModal.value = false
  await runStayAction(() => reservationApi.groupAmend(activeBar.value.id, groupPayload))
  if (actionError.value) amendModal.value = true
}

bindBlurValidation(watch, () => amendForm.value, amendSnapshot, amendTouched, amendErrors, amendRules)

/* ----- Void reservation ----- */
const voidOpen = ref(false)
const voidReason = ref('')
function openVoid() {
  moreOpen.value = false
  voidReason.value = ''
  actionError.value = ''
  voidOpen.value = true
}
async function confirmVoid() {
  const bar = activeBar.value
  if (!bar?.id || !voidReason.value.trim()) return
  actionBusy.value = true
  actionError.value = ''
  try {
    await reservationApi.destroy(bar.id, { reason: voidReason.value.trim() })
    voidOpen.value = false
    closeBarModal()
    await load(true)
  } catch (err) {
    actionError.value = err.response?.data?.message || t('stayview.actionError')
  } finally {
    actionBusy.value = false
  }
}

/* ---------------- Invoice printing ---------------- */

const printBusy = ref(false)
// Per-row busy flag for the single-entry invoice print: holds the entryId of
// the row currently being printed so its button (and only its button) greys.
const entryPrintBusy = ref(null)

// Hotel logo shown on printed documents (loaded from settings, silent fallback).
const hotelLogo = ref('')

/**
 * Generates (or refreshes) the folio invoice for the booking and opens the
 * PDF in a new tab so the receptionist can print it (or save it). Falls back
 * to a direct download when the popup is blocked.
 */

/** Prints a single folio entry as its own branded invoice (frontend-built
 *  document): targets the clicked row only, with its own entry reference and
 *  issued-at timestamp, independent of the whole-folio bottom print button.
 *  Rendered with the hotel logo and brand palette on A4. */
/**
 * Opens a reception document in a new window and sends it to the print dialog.
 *
 * The guest invoice, invoice breakdown, folio ledger and stock ledger are all
 * laid out for A4 (portrait/landscape), so they must go through the browser's
 * own print dialog — which applies the A4 paper size, margins and pagination.
 * They are deliberately NOT shrunk onto the 80mm thermal roll: an invoice is an
 * A4 document for the guest, while the roll is only for receipts and kitchen
 * tickets.
 *
 * @param {string} html  A complete A4 HTML document that self-prints on load.
 * @returns {boolean} True when the print window was opened.
 */
function printReceptionDocument(html) {
  // Silent A4 print through QZ Tray when a till printer is configured, so
  // Windows tills never see the browser print dialog. Falls back to the
  // self-printing window when no printer is set up.
  printHtmlSilently(html, {
    printer: printStore.resolveTillPrinter(),
    landscape: false,
  }).then((ok) => {
    if (!ok) openPrintWindow(html)
  })
  return true
}

/** Prints the A4 document in a hidden frame so no separate Chrome tab opens. */
function openPrintWindow(html) {
  document.getElementById('mrk-print-frame')?.remove()
  const frame = document.createElement('iframe')
  frame.id = 'mrk-print-frame'
  frame.title = t('stayview.printEntryInvoice')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.position = 'fixed'
  frame.style.left = '-9999px'
  frame.style.width = '0'
  frame.style.height = '0'
  frame.style.border = '0'
  document.body.appendChild(frame)

  const printableHtml = html.replace(
    /<script>window\.onload\s*=\s*\(\)\s*=>\s*window\.print\(\)<\/script>/i,
    '',
  )
  let printed = false
  const printAndCleanup = () => {
    if (printed) return
    printed = true
    try {
      frame.contentWindow?.focus?.()
      frame.contentWindow?.print?.()
    } finally {
      setTimeout(() => frame.remove(), 1000)
    }
  }
  frame.onload = printAndCleanup
  frame.srcdoc = printableHtml
  setTimeout(printAndCleanup, 250)
  return true
}

async function printEntryInvoice(e) {
  if (!e?.entryId) return
  // Mark the row busy until the popup document has been handed to the print
  // dialog; cleared on popup-block and right after the write completes.
  entryPrintBusy.value = e.entryId
  const folioCode = ledgerHeader.value?.code || activeBar.value?.folio_code || ''
  const guest = ledgerHeader.value?.guest || activeBar.value?.guest_name || ''
  const room = ledgerHeader.value?.room || activeBar.value?.room_number || ''
  const op = e.credit ? '-' : ''
  const balance = e.running_balance != null ? op + fmtNum(e.running_balance, 2) : ''
  const now = new Date()
  const stamp = `${isoKey(now)} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  const logoTag = hotelLogo.value ? `<img src="${esc(hotelLogo.value)}" alt="" />` : ''
  const closeScript = '<' + '/script>'
  const doc = `
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${t('stayview.printEntryInvoice')} · ${(e.entry_code || e.entryId)}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; margin: 0; color: #111; font-size: 12px; line-height: 1.5; padding: 0; }
  .band { height: 8px; background: #062a52; }
  .accent { height: 3px; background: #005eb8; }
  .h { display: flex; justify-content: space-between; align-items: center; gap: 18px; padding: 18px 0 14px; border-bottom: 3px double #062a52; margin-bottom: 14px; }
  .h-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .h-left img { max-height: 52px; max-width: 170px; object-fit: contain; }
  .h-text .hotel { font-size: 11px; font-weight: 800; letter-spacing: 1px; color: #005eb8; text-transform: uppercase; }
  .h-text h1 { margin: 2px 0 0; font-size: 19px; font-weight: 800; color: #062a52; }
  .meta { display: grid; grid-template-columns: auto auto; gap: 2px 16px; font-size: 12px; text-align: right; }
  .meta b { color: #475569; font-size: 10px; text-transform: uppercase; letter-spacing: .5px; }
  .meta span { font-weight: 700; }
  .guest { font-size: 15px; font-weight: 700; margin: 4px 0 12px; color: #062a52; }
  .guest .muted { color: #475569; font-weight: 400; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; }
  thead th { background: #062a52; color: #fff; font-size: 10.5px; text-transform: uppercase; letter-spacing: .5px; padding: 9px 10px; text-align: left; border: 1px solid #062a52; }
  th.num { text-align: right; }
  td { padding: 10px; border: 1px solid #dbe4ef; vertical-align: top; }
  td.num { text-align: right; }
  tfoot td { background: #f1f5f9; font-weight: 800; border-top: 2px solid #062a52; }
  .tot .big { font-size: 16px; color: #005eb8; }
  .issued { margin-top: 26px; font-size: 11px; color: #94a3b8; }
  .foot { margin-top: 8px; padding-top: 10px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 10px; color: #94a3b8; letter-spacing: .4px; }

/* Larger modal for group/multi-room booking */
.sv-modal-lg {
  width: 720px;
  max-width: 96vw;
}
</style>
</head>
<body>
  <div class="band"></div>
  <div class="accent"></div>
  <div class="h">
    <div class="h-left">
      ${logoTag || `<div class="h-text"><div class="hotel">${esc(hotelName.value)}</div></div>`}
      <div class="h-text">
        <div class="hotel">${logoTag ? esc(hotelName.value) : ''}</div>
        <h1>${esc(t('stayview.printEntryInvoice'))}</h1>
      </div>
    </div>
    <div class="meta">
      <b>${esc(t('folio.no'))}</b><span>${esc(folioCode || '—')}</span>
      <b>${esc(t('stayview.printEntryInvoiceRef'))}</b><span>${esc(e.entry_code || e.entryId)}</span>
      <b>${esc(t('stayview.issuedAt'))}</b><span>${esc(formatDateDMY(now))} ${esc(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span>
    </div>
  </div>
  ${guest ? `<p class="guest">${esc(guest)}<span class="muted">${room ? ' · ' + esc(room) : ''}</span></p>` : ''}
  <table>
    <thead>
      <tr><th>${esc(t('stayview.printEntryInvoiceDesc'))}</th><th>${esc(t('folio.date'))}</th><th class="num">${esc(t('folio.amount'))}</th><th class="num">${esc(t('stayview.runningBalance'))}</th></tr>
    </thead>
    <tbody>
      <tr>
        <td>${esc(e.description || e.particular || '')}</td>
        <td>${esc(formatDateDMY(e.date || e.posted_at))}</td>
        <td class="num">${op}${curCode()} ${fmtNum(e.amount, 2)}</td>
        <td class="num">${balance}</td>
      </tr>
    </tbody>
    <tfoot>
      <tr class="tot">
        <td colspan="2">${esc(t('stayview.printEntryInvoiceTotal'))}</td>
        <td colspan="2" class="num big">${op}${curCode()} ${fmtNum(e.amount, 2)}</td>
      </tr>
    </tfoot>
  </table>
  <p class="issued">${esc(t('stayview.printEntryInvoiceNote', { date: formatDateDMY(now) }))}</p>
  <div class="foot">${esc(hotelName.value)} · ${esc(t('stayview.printedBy'))}: ${esc(printedBy.value)} · ${esc(stamp)}</div>
  <script>window.onload = () => window.print()${closeScript}
</body>
</html>`
  printReceptionDocument(doc)
  entryPrintBusy.value = null
}

/**
 * The folio/email to which a Print Invoice / Send Invoice action applies: the
 * folio the receptionist is CURRENTLY viewing, else the stay's own folio. This
 * is what makes split bills actionable — after a split, invoices are generated
 * and sent per folio (each gets its own number and its own guest line).
 */
const currentFolioTarget = computed(() => {
  const src = viewingFolio.value || folio.value || { reservation: activeBar.value }
  const res = src?.reservation || activeBar.value || {}
  return {
    reservation_id: res.reservation_id ?? activeBar.value?.id ?? null,
    name: res.guest_name || res.label || '',
    email: res.guest_email || res.guestEmail || res.guest?.email || src?.guest_email || src?.reservation?.guest?.email || '',
    phone: res.guest_phone || res.guestPhone || res.guest?.phone || src?.guest_phone || src?.reservation?.guest?.phone || '',
  }
})

/**
 * Prints the invoice for the folio currently on screen. Instead of opening the
 * raw backend PDF, it renders the folio invoice breakdown into a print page of
 * its own (A4, 12 mm margins, same layout the ledger reports use) so the
 * browser's print dialog applies margins and pagination.
 */
async function printInvoice(bar) {
  printBusy.value = true
  actionError.value = ''
  try {
    const id = currentFolioTarget.value.reservation_id || bar?.id
    if (!id) return
    let payload = null
    if (viewingFolio.value?.reservation?.reservation_id === id) payload = viewingFolio.value
    else if (folio.value?.reservation?.reservation_id === id) payload = folio.value
    else payload = (await reservationApi.folio(id)).data
    invoicePreviewFolio.value = payload
    printInvoiceBreakdown()
  } catch (err) {
    actionError.value = err.response?.data?.message || t('stayview.invoiceError')
  } finally {
    printBusy.value = false
  }
}

/* ----- Folio invoice print preview (switcher per-row action) ----- */

// Per-switcher-row "Print invoice": shows the breakdown for whichever folio is
// open (the active bar or a related folio after a switch), then opens the same
// clean print document the ledger reports use.
const invoicePreviewOpen = ref(false)
const invoicePreviewLoading = ref(false)
const invoicePreviewFolio = ref(null)

const invoicePreviewHeader = computed(() => {
  const f = invoicePreviewFolio.value
  const fol = f?.folio || {}
  const res = f?.reservation || {}
  return {
    code: fol.folio_code || res.folio_code || '—',
    guest: res.guest_name || res.label || '',
    room: res.room?.room_number || '',
  }
})

const invoiceBreakdown = computed(() => (invoicePreviewFolio.value ? folioBreakdown(invoicePreviewFolio.value) : null))

/**
 * Loads the full folio payload for the requested switcher row (reuses the
 * payload already shown when it is the active or currently-viewed folio) and
 * opens the invoice breakdown preview for it.
 */
async function openInvoicePreview(r) {
  const id = r?.reservation_id ?? r?.id
  if (!id || invoicePreviewLoading.value || printBusy.value) return
  invoicePreviewLoading.value = true
  actionError.value = ''
  try {
    let payload = null
    if (viewingFolio.value?.reservation?.reservation_id === id) payload = viewingFolio.value
    else if (activeBar.value?.id === id) payload = folio.value
    else {
      const res = await reservationApi.folio(id)
      payload = res.data
    }
    invoicePreviewFolio.value = payload
    invoicePreviewOpen.value = true
  } catch (err) {
    actionError.value = apiErrorMsg(err, t('stayview.invoiceError'))
  } finally {
    invoicePreviewLoading.value = false
  }
}

/**
 * Prints the folio invoice breakdown (room charges / advance / early-departure
 * refund when present / net balance) for the folio currently previewed.
 */
/**
 * The ledger lines for the printed invoice, mirroring the Folio Operations
 * table the front desk sees (DATE | PARTICULAR | DESCRIPTION | AMOUNT): the
 * nightly rent (synthesised only for the nights the backend has not posted),
 * room-billed orders and laundry, every persisted folio entry, payments and
 * the leftover advance/deposit credit. Rows carry a raw sort key so the bill
 * prints in the same posted_at order as the on-screen operations table.
 */
function buildInvoiceLines(f) {
  const res = f?.reservation || {}
  const fol = f?.folio || {}
  const lines = []
  const push = (raw, particular, description, amount) => {
    const value = Number(amount ?? 0)
    lines.push({
      raw,
      date: formatDateDMY(raw || ''),
      particular,
      description: String(description || ''),
      amount: value,
      credit: value < 0,
      muted: value === 0,
    })
  }

  // Rent: one line per unposted night, exactly like the stay-view ledger.
  const rentalRows = buildRentalRows(res)
  const rentalTotal = rentalRows.reduce((s, r) => s + Number(r.amount || 0), 0)
  const rentalNet = Math.round((rentalTotal - rentalSum(f.folio_entries || [])) * 100) / 100
  if (rentalNet > 0.004) {
    const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100
    const magnitudes = rentalRows.length > 1 ? rentalRows : [{ date: null, amount: rentalNet }]
    const scale = rentalTotal > 0 ? rentalNet / rentalTotal : 0
    let remaining = rentalNet
    magnitudes.forEach((n, i) => {
      const amount = i === magnitudes.length - 1 ? round2(remaining) : round2(n.amount * scale)
      remaining -= amount
      push(n.date, t('folio.roomCharge'), n.date ? t('stayview.rentNight', { date: n.date }) : t('folio.rentalCharges'), amount)
    })
  }

  for (const o of f?.orders || []) {
    if (o.payment_status !== 'billed_to_room') continue
    push(o.posted_at || o.date, particularLabel(o.particular, t('folio.roomPosting')), o.reference || o.order_number || t('folio.order'), o.total_amount ?? o.total ?? 0)
  }
  for (const l of f?.laundry || []) {
    if (l.payment_status !== 'billed_to_room') continue
    push(l.posted_at || l.date, t('folio.laundry'), l.order_number || t('folio.laundry'), l.total_charge ?? l.total_amount ?? l.total ?? 0)
  }
  for (const e of f?.folio_entries || []) {
    if (e.type === 'attachment') continue
    const amount = Number(e.amount ?? 0)
    push(e.posted_at || e.date, folioEntryParticular(e), e.description || '', amount)
  }
  const advancePaid = Number(fol.advance_payment ?? res.advance_payment ?? 0)
  let paymentsShown = 0
  for (const p of f?.payments || []) {
    const amount = Number(p.amount ?? 0)
    paymentsShown += amount
    push(p.posted_at || p.date, t('folio.payment'), paymentDescription(p), -amount)
  }
  const deposit = Math.round((advancePaid - paymentsShown) * 100) / 100
  if (deposit > 0) {
    push(fol.advance_payment_date || res.advance_payment_date || res.check_in_date, t('folio.payment'), t('stayview.advancePaid'), -deposit)
  }
  const legacy = Number(fol.legacy_extra_charges ?? fol.extra_charges ?? 0)
  if (legacy > 0) {
    push(fol.room_charges_date, t('folio.extraCharges'), t('folio.manualCharge'), legacy)
  }

  const iso = (raw) => (raw ? raw.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') : '')
  return lines.sort((a, b) => String(iso(a.raw) || a.raw).localeCompare(String(iso(b.raw) || b.raw)))
}

async function printInvoiceBreakdown() {
  const f = invoicePreviewFolio.value
  const b = invoiceBreakdown.value
  if (!f || !b) return
  const now = new Date()
  const stamp = `${isoKey(now)} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
  const header = invoicePreviewHeader.value
  const tenant = authStore.user?.tenant || {}
  const res = f?.reservation || {}
  const company = {
    name: hotelName.value,
    line: [tenant.city, tenant.country].filter(Boolean).join(', '),
    contacts: [tenant.phone, tenant.email].filter(Boolean).join(' · '),
    tax: [tenant.vrn, tenant.tin].filter(Boolean).join(' · '),
  }
  const logoTag = hotelLogo.value ? `<img src="${esc(hotelLogo.value)}" alt="" />` : ''
  const particulars = [
    `<b>${esc(t('folio.no'))}</b><span>${esc(header.code)}</span>`,
    `<b>${esc(t('stayview.guestName'))}</b><span>${esc(header.guest)}${header.room ? ' · Room ' + esc(header.room) : ''}</span>`,
    `<b>${esc(t('stayview.issuedAt'))}</b><span>${esc(formatDateDMY(now))} ${esc(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span>`,
  ]
  const checkIn = formatDateDMY(res.check_in_date || res.arrival_date)
  const checkOut = formatDateDMY(res.check_out_date || res.departure_date)
  if (checkIn) particulars.push(`<b>${esc(t('stayview.checkIn'))}</b><span>${esc(checkIn)}</span>`)
  if (checkOut) particulars.push(`<b>${esc(t('stayview.checkOut'))}</b><span>${esc(checkOut)}</span>`)

  const rows = buildInvoiceLines(f)
    .map(
      (r) => `<tr class="${r.muted ? 'muted' : ''}">
        <td>${esc(r.date || '—')}</td>
        <td>${esc(r.particular)}</td>
        <td>${esc(r.description)}</td>
        <td class="num ${r.credit ? 'credit' : ''}">${r.muted ? '—' : (r.credit ? '− ' : '') + `${curCode()} ` + esc(fmtNum(Math.abs(r.amount), 2))}</td>
      </tr>`,
    )
    .join('')

  const summary = []
  summary.push(`<tr class="tot"><td colspan="3">${esc(t('stayview.totalRoomCharges'))}</td><td class="num">${curCode()} ${esc(fmtNum(b.roomCharges, 2))}</td></tr>`)
  summary.push(`<tr><td colspan="3">${esc(t('stayview.totalPaid'))}</td><td class="num">${curCode()} ${esc(fmtNum(b.paid, 2))}</td></tr>`)
  if (b.refund > 0) {
    summary.push(`<tr><td colspan="3">${esc(t('stayview.refundLine'))}</td><td class="num credit">− ${curCode()} ${esc(fmtNum(b.refund, 2))}</td></tr>`)
  }
  const stillOwing = b.net > 0
  summary.push(`<tr class="balance"><td colspan="3">${esc(t('stayview.balance'))}</td><td class="num big">${stillOwing ? '' : '− '}${curCode()} ${esc(fmtNum(Math.abs(b.net), 2))}</td></tr>`)

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(t('stayview.printInvoiceBreakdownTitle'))} · ${esc(header.code)}</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  body { font-family: Arial, Helvetica, sans-serif; margin: 0; color: #111; font-size: 12px; line-height: 1.5; padding: 14mm 12mm; }
  .band { height: 8px; background: #062a52; }
  .accent { height: 3px; background: #005eb8; }
  .h { display: flex; justify-content: space-between; align-items: center; gap: 18px; padding: 16px 0 12px; border-bottom: 3px double #062a52; }
  .h-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .h-left img { max-height: 54px; max-width: 180px; object-fit: contain; }
  .h-text .hotel { font-size: 11px; font-weight: 800; letter-spacing: 1px; color: #005eb8; text-transform: uppercase; }
  .h-text h1 { margin: 2px 0 0; font-size: 20px; font-weight: 800; color: #062a52; }
  .co { margin-top: 6px; font-size: 10.5px; color: #475569; }
  .co .tax { color: #64748b; }
  .meta { display: grid; grid-template-columns: auto auto; gap: 3px 18px; font-size: 12px; text-align: right; }
  .meta b { color: #475569; font-size: 10px; text-transform: uppercase; letter-spacing: .5px; }
  .meta span { font-weight: 700; }
  .guest { font-size: 15px; font-weight: 700; margin: 12px 0 10px; color: #062a52; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  thead th { background: #062a52; color: #fff; font-size: 10.5px; text-transform: uppercase; letter-spacing: .5px; padding: 9px 10px; text-align: left; border: 1px solid #062a52; }
  th.num { text-align: right; }
  td { padding: 8px 10px; border: 1px solid #dbe4ef; vertical-align: top; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; }
  td.credit { color: #b91c1c; }
  tr.muted td { color: #94a3b8; }
  tbody tr:nth-child(even) td { background: #f8fafc; }
  .summary tr td { background: #f1f5f9; font-weight: 700; border-top: 1px solid #cbd5e1; }
  .summary .balance td { background: #fff; border-top: 2px solid #062a52; font-weight: 800; }
  .summary .balance td.big { font-size: 15px; color: #005eb8; }
  .issued { margin-top: 22px; font-size: 11px; color: #94a3b8; }
  .sign { display: flex; gap: 48px; margin-top: 28px; }
  .sign .line { flex: 1; }
  .sign .rule { border-top: 1px solid #94a3b8; height: 34px; }
  .sign .cap { font-size: 10.5px; color: #64748b; margin-top: 4px; }
  .foot { margin-top: 10px; padding-top: 10px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 10px; color: #94a3b8; letter-spacing: .4px; }

/* Larger modal for group/multi-room booking */
.sv-modal-lg {
  width: 720px;
  max-width: 96vw;
}
</style></head><body>
  <div class="band"></div>
  <div class="accent"></div>
  <div class="h">
    <div class="h-left">
      ${logoTag || `<div class="h-text"><div class="hotel">${esc(company.name)}</div></div>`}
      <div class="h-text">
        <div class="hotel">${logoTag ? esc(company.name) : ''}</div>
        <h1>${esc(t('stayview.printInvoiceBreakdownTitle'))}</h1>
        ${company.line ? `<div class="co">${esc(company.line)}</div>` : ''}
        ${company.contacts ? `<div class="co">${esc(company.contacts)}</div>` : ''}
        ${company.tax ? `<div class="co tax">${esc(company.tax)}</div>` : ''}
      </div>
    </div>
    <div class="meta">${particulars.join('')}</div>
  </div>
  <table>
    <thead>
      <tr><th>${esc(t('folio.date'))}</th><th>${esc(t('folio.particular'))}</th><th>${esc(t('common.description'))}</th><th class="num">${esc(t('folio.amount'))}</th></tr>
    </thead>
    <tbody>${rows}</tbody>
    <tfoot class="summary">
      ${summary.join('')}
    </tfoot>
  </table>
  <div class="sign">
    <div class="line"><div class="rule"></div><div class="cap">${esc(t('stayview.guestSignature'))}</div></div>
    <div class="line"><div class="rule"></div><div class="cap">${esc(t('stayview.staffSignature'))}</div></div>
  </div>
  <p class="issued">${esc(t('stayview.printEntryInvoiceNote', { date: formatDateDMY(now) }))}</p>
  <div class="foot">${esc(company.name)} · ${esc(t('stayview.printedBy'))}: ${esc(printedBy.value)} · ${esc(stamp)}</div>
  <script>window.onload = function () { window.print() }</${'script'}>
 </body></html>`
  printReceptionDocument(html)
}

/* ---------------- Stock ledger report ---------------- */

const authStore = useAuthStore()
const printStore = usePrintSettingsStore()

// Hotel name and staff identity used in the report header/footer.
const hotelName = computed(() => authStore.user?.tenant?.hotel_name || 'MRK Hotels')
const printedBy = computed(
  () =>
    authStore.user?.full_name ||
    [authStore.user?.first_name, authStore.user?.last_name].filter(Boolean).join(' ') ||
    authStore.user?.email ||
    '',
)

// Inventory categories come from the shared catalog (single source of truth).
const categoriesStore = useCategoriesStore()
const ledgerCategoryOptions = categoriesStore.inventoryCategoryOptions

// The stock ledger is an inventory/procurement function — receptionists and
// other front-desk roles never see it (matches the inventory module matrix).
const canSeeLedger = computed(() =>
  ['hotel_admin', 'manager', 'procurement_officer'].includes(authStore.user?.user_role),
)

// Front-desk tools (bookings, guest registration) follow the reservations /
// guests module matrix: hotel_admin, manager and receptionist only.
const canSeeFrontDesk = computed(() =>
  ['hotel_admin', 'manager', 'receptionist'].includes(authStore.user?.user_role),
)

// Room postings belong to a stay that has physically begun: a confirmed /
// pending booking (the red-bar wait for the guest) must not see front-desk
// or room postings, while a checked-in or checked-out guest sees the rows
// that were posted against their stay.
const canSeeRoomPostings = computed(() => {
  const status = activeBar.value?.rawStatus
  if (!status) return true
  return ['checked_in', 'checked_out'].includes(status)
})

// Only an in-house reservation can accept new postings (charges, moves); a
// checked-out guest merely reviews what was posted during the stay.
const canPostRoomPostings = computed(() => activeBar.value?.rawStatus === 'checked_in')

// Voiding a booking is management-only: a receptionist must never be able to
// erase a reservation (the backend route is gated at level:80 and
// ReservationService::destroy repeats the check).
const canVoidReservation = computed(() =>
  ['manager', 'hotel_admin', 'owner', 'superadmin'].includes(authStore.user?.user_role),
)

// A nightly room charge IS the frozen stay bill, so editing or voiding those
// rows is manager/accountant work. A closed (checked-out) folio is a final
// record too: after the guest leaves, every correction is management's job.
const canManageFolioOps = computed(() => authStore.can(70))
const canRefundPayments = computed(() => authStore.can(80))

const folioLocked = computed(() => activeBar.value?.rawStatus === 'checked_out')

// Housekeeping tasks follow the housekeeping module matrix.
const canSeeHousekeeping = computed(() =>
  ['hotel_admin', 'manager', 'housekeeping'].includes(authStore.user?.user_role),
)

// Pure housekeeping staff: the tape is their whole surface, and they may only
// perform housekeeping work on it — never book, open folios, take payment or
// touch room charges. Front-desk roles (admin/manager/receptionist) keep the
// full stay-view tools.
const isHousekeepingStaff = computed(() => authStore.user?.user_role === 'housekeeping')

// Housekeeping workflow rights for the room-level floating card: attendants can
// start their work; confirming and verifying are supervisory steps.
const hkCanConfirm = computed(() => authStore.can(40) && authStore.canOperate)
const hkCanVerify = computed(() => authStore.can(40) && authStore.canOperate)

/* ---- Housekeeping task chips & floating cards on the room bars ---- */

// Open tasks shown on the tape (only loaded for housekeeping-visible roles).
const hkTasks = ref([])

// Open tasks grouped by room id, so a room bar can show its work at a glance.
const hkByRoom = computed(() => {
  const map = {}
  for (const task of hkTasks.value) {
    const roomId = task.room_id
    if (!(roomId in map)) map[roomId] = []
    map[roomId].push(task)
  }
  return map
})

// Laundry is housekeeping work too: open laundry orders loaded with the board.
const hkLaundry = ref([])

// Open laundry orders grouped by room number, shown on the same room bars.
const laundryByRoom = computed(() => {
  const map = {}
  for (const order of hkLaundry.value) {
    const key = String(order.room_number || '')
    if (!key) continue
    if (!(key in map)) map[key] = []
    map[key].push(order)
  }
  return map
})

// Floating card state: pinned (tap/click) or hovered (mouse) over the bar.
const hkTip = ref(null)

const HK_TASK_TYPE_LABELS = {
  cleaning: 'housekeeping.typeCleaning',
  maintenance: 'housekeeping.typeMaintenance',
  inspection: 'housekeeping.typeInspection',
  turndown: 'housekeeping.typeTurndown',
  deep_clean: 'housekeeping.typeDeepClean',
}

const HK_PRIORITY_LABELS = {
  urgent: 'housekeeping.priorityUrgent',
  high: 'housekeeping.priorityHigh',
  normal: 'housekeeping.priorityNormal',
  low: 'housekeeping.priorityLow',
}

const HK_STATUS_LABELS = {
  dirty: 'housekeeping.statusDirty',
  in_progress: 'housekeeping.statusInProgress',
  confirmed: 'housekeeping.statusConfirmed',
  verified: 'housekeeping.statusVerified',
  completed: 'housekeeping.statusCompleted',
}

/** Localized label for a task field (type/priority/status) with a raw fallback. */
function hkLabel(task, field) {
  const source = field === 'task_type' ? HK_TASK_TYPE_LABELS : field === 'priority' ? HK_PRIORITY_LABELS : HK_STATUS_LABELS
  const key = source[task?.[field]]
  return key && te(key) ? t(key) : String(task?.[field] ?? '—')
}

/** Clamps a floating-card anchor inside the viewport (keeps the card tappable while walking). */
function hkTipPos(event) {
  const width = 300
  const height = 260
  const pad = 10
  const left = Math.min(Math.max(pad, event.clientX - width / 2), window.innerWidth - width - pad)
  const top = Math.min(Math.max(pad, event.clientY + 14), window.innerHeight - height - pad)
  return { left, top }
}

function showHkTip(event, room, force = false) {
  clearHkHideTimer()
  const tasks = (hkByRoom.value[room.room_id] || []).slice()
  const laundry = hkLaundryFor(room)
  if (!force && !tasks.length && !laundry.length) return
  hkTip.value = { room, tasks, laundry, pinned: force, ...hkTipPos(event) }
}

// The card may disappear in the same tick the user's cursor is moving onto it:
// leaving a bar fires mouseleave (which nulls the tip) before the card fires
// mouseenter. Never null-pin a vanished card — guard it.
function pinHkTip() {
  if (hkTip.value) hkTip.value.pinned = true
}

const hkHideTimer = { id: 0 }
function clearHkHideTimer() {
  if (hkHideTimer.id) {
    clearTimeout(hkHideTimer.id)
    hkHideTimer.id = 0
  }
}

/**
 * Hides the floating card shortly after the cursor leaves its source bar. The
 * short delay lets the cursor land on the card: when it does, the card pins
 * itself before the timer runs and stays open (a pinned card is never hidden).
 */
function scheduleHideHkTip() {
  clearHkHideTimer()
  hkHideTimer.id = setTimeout(() => {
    hkHideTimer.id = 0
    if (hkTip.value && !hkTip.value.pinned) hkTip.value = null
  }, 110)
}

function moveHkTip(event) {
  if (!hkTip.value || hkTip.value.pinned) return
  Object.assign(hkTip.value, hkTipPos(event))
}

function hideHkTip() {
  clearHkHideTimer()
  if (hkTip.value && !hkTip.value.pinned) hkTip.value = null
}

function toggleHkTip(event, room) {
  clearHkHideTimer()
  const tasks = (hkByRoom.value[room.room_id] || []).slice()
  const laundry = hkLaundryFor(room)
  if (!tasks.length && !laundry.length && !isHousekeepingStaff.value) return
  const open = hkTip.value?.room?.room_id === room.room_id
  // A tap on an already-pinned card closes it; a tap on a hover-open card pins it.
  if (open && hkTip.value?.pinned) {
    hkTip.value = null
    return
  }
  hkTip.value = { room, tasks, laundry, pinned: true, ...hkTipPos(event) }
}

/** Reservation-truth occupancy for the dot board (never the rooms.status column). */
const dotWhyOpen = ref(false)
const dotWhyRoom = ref(null)
const dotWhyOccupied = computed(() => !!dotWhyRoom.value && roomDotOccupied(dotWhyRoom.value))
const dotWhyGuest = computed(() => (dotWhyOccupied.value && dotWhyRoom.value) ? (hkRoomGuest(dotWhyRoom.value.room_id) || '') : '')
const dotWhyWindow = computed(() => {
  const room = dotWhyRoom.value
  if (!room || !dotWhyOccupied.value) return ''
  const today = businessToday()
  const stay = (reservations.value || []).find((r) => {
    if (!r || r.status !== 'checked_in') return false
    if (reservationRoomId(r) !== room.room_id) return false
    const { arrival, departure } = reservationDates(r)
    if (!arrival || !departure) return false
    return arrival <= today && today < departure
  })
  if (!stay) return ''
  const { arrival, departure } = reservationDates(stay)
  const fmt = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))
  return fmt(arrival) + ' \u2192 ' + fmt(departure)
})
/** Rule checklist explaining a room's dot colour (shared by both modals). */
function dotRulesFor(room) {
  if (!room) return []
  const today = businessToday()
  const dates = (r) => { try { return reservationDates(r) } catch { return { arrival: null, departure: null } } }
  const stay = (reservations.value || []).find((r) => {
    if (!r || r.status !== 'checked_in') return false
    if (reservationRoomId(r) !== room.room_id) return false
    const { arrival, departure } = reservationDates(r)
    if (!arrival || !departure) return false
    return arrival <= today && today < departure
  })
  const inWindow = () => {
    if (!stay) return false
    const { arrival, departure } = dates(stay)
    if (!arrival || !departure) return false
    return arrival <= today && today < departure
  }
  const isOccupied = roomDotOccupied(room)
  return [
    { key: 'dotRuleStatus', ok: isOccupied },
    { key: 'dotRuleStay', ok: !!stay },
    { key: 'dotRuleToday', ok: inWindow() },
    { key: 'dotRuleGuest', ok: isOccupied && !!hkRoomGuest(room.room_id) },
    { key: 'dotRuleClear', ok: !isOccupied },
  ]
}

const dotWhyRules = computed(() => dotRulesFor(dotWhyRoom.value))
const roomModalRules = computed(() => dotRulesFor(roomModal.value))

function openDotWhy(room) {
  dotWhyRoom.value = room
  dotWhyOpen.value = true
}

async function wireLogoAccent() {
  // Pull the hotel logo (if any) and lift its dominant accent so the stayview
  // board's dots/bars/modal can speak the brand's own colour instead of a
  // hard-coded blue. Pure client-side preference — silently degrades to the
  // existing default when there is no logo, a blocked canvas, or an error.
  try {
    let url = ''
    try {
      const res = await hotelSettingsApi.show()
      url = String(res?.data?.hotel?.logo_url || res?.data?.logo_url || '').trim()
      hotelLogo.value = url
    } catch {
      // Settings endpoint unreachable/None-widget — carry on with no accent.
    }
    if (!url) return
    // The public asset host caches objects without the bucket's CORS headers;
    // a fixed query param keys a fresh CDN entry that DOES carry them, so the
    // crossOrigin read succeeds regardless of the stale cache's TTL.
    const probeUrl = url + (url.includes('?') ? '&' : '?') + 'cors=1'
    const img = await new Promise((resolve) => {
      const i = new Image()
      i.crossOrigin = 'anonymous'
      i.onload = () => resolve(i)
      i.onerror = () => resolve(null)
      i.src = probeUrl
    })
    if (!img) return
    const c = document.createElement('canvas')
    c.width = c.height = 96
    const g = c.getContext('2d')
    g.drawImage(img, 0, 0, 96, 96)
    const d = g.getImageData(0, 0, 96, 96).data
    const buckets = new Map()
    for (let k = 0; k < d.length; k += 4) {
      const a = d[k + 3]
      if (a < 200) continue
      const r = d[k], gg = d[k + 1], b = d[k + 2]
      if (r > 250 && gg > 250 && b > 250) continue
      const key = (r >> 4) + ',' + (gg >> 4) + ',' + (b >> 4)
      buckets.set(key, (buckets.get(key) || 0) + 1)
    }
    let best = null, bestN = 0
    for (const [k, n] of buckets) if (n > bestN) { bestN = n; best = k }
    if (!best) return
    const [r, gg, b] = best.split(',').map(Number)
    const accent = '#' + [r, gg, b].map((v) => v.toString(16).padStart(2, '0')).join('')
    const root = document.documentElement
    root.style.setProperty('--sv-accent', accent)
    root.style.setProperty('--sv-accent-soft', accent + '24')
  } catch {
    // Cosmetic only — never block the board over a missing logo color.
  }
}

function roomDotOccupied(room) {
  return roomOccupiedToday(reservations.value, room?.room_id, businessToday())
}

/** Guest name of the current stay in a room (from the visible window stays). */
function hkRoomGuest(roomId) {
  const today = businessToday()
  const stay = (reservations.value || []).find((r) => {
    if (reservationRoomId(r) !== roomId) return false
    const { arrival, departure } = reservationDates(r)
    return arrival && departure && arrival <= today && departure > today
  })
  return stay?.guest_name || ''
}

const LAUNDRY_SERVICE_LABELS = {
  wash: 'laundry.serviceWash',
  iron: 'laundry.serviceIron',
  dry_clean: 'laundry.serviceDryClean',
}

const LAUNDRY_STATUS_LABELS = {
  pending: 'laundry.statusPending',
  ready: 'laundry.statusReady',
  delivered: 'laundry.statusDelivered',
  cancelled: 'laundry.statusCancelled',
}

/** Localized laundry service/status label with a raw fallback. */
function hkLaundryLabel(order, field) {
  const source = field === 'service' ? LAUNDRY_SERVICE_LABELS : LAUNDRY_STATUS_LABELS
  const key = source[order?.[field]]
  return key && te(key) ? t(key) : String(order?.[field] ?? '—')
}

/** Open laundry orders for a room (matched by the room's number). */
function hkLaundryFor(room) {
  return (laundryByRoom.value[String(room?.room_number || '')] || []).slice()
}

/** Laundry workflow steps allowed from a room bar, by current status. */
function hkLaundryNext(order) {
  if (order.status === 'pending') return ['ready', 'cancelled']
  if (order.status === 'ready') return ['delivered']
  return []
}

/** Runs a laundry workflow step from the room card, then refreshes the tape. */
async function hkLaundryAction(order, status) {
  actionBusy.value = true
  actionError.value = ''
  try {
    clearHkHideTimer()
    await laundryApi.update(order.laundry_order_id, { status })
    await load(true)
    const room = rooms.value.find((r) => String(r.room_number) === String(order.room_number))
    if (room) {
      hkTip.value = {
        room,
        tasks: (hkByRoom.value[room.room_id] || []).slice(),
        laundry: hkLaundryFor(room),
        pinned: true,
        left: 12,
        top: 12,
      }
    }
  } catch (err) {
    actionError.value = apiErrorMsg(err, t('stayview.actionError'))
  } finally {
    actionBusy.value = false
  }
}

/** Runs a housekeeping workflow step from the room card, then refreshes the tape. */
async function hkTaskAction(task, verb) {
  actionBusy.value = true
  actionError.value = ''
  try {
    clearHkHideTimer()
    await housekeepingApi[verb](task.task_id)
    await load(true)
    const room = rooms.value.find((r) => r.room_id === task.room_id)
    if (room) {
      hkTip.value = {
        room,
        tasks: (hkByRoom.value[room.room_id] || []).slice(),
        laundry: hkLaundryFor(room),
        pinned: true,
        left: 12,
        top: 12,
      }
    }
  } catch (err) {
    actionError.value = apiErrorMsg(err, t('stayview.actionError'))
  } finally {
    actionBusy.value = false
  }
}

const ledgerModal = ref(false)
const ledgerForm = ref({ from: '', to: '', category: '', ignoreZero: false })
const ledgerBusy = ref(false)
const ledgerError = ref('')
const ledger = ref(null)

/** Opens the ledger modal with a default one-week date range. */
function openLedgerModal() {
  const today = businessToday()
  ledgerForm.value = {
    from: isoKey(addDays(today, -6)),
    to: isoKey(today),
    category: '',
    ignoreZero: false,
  }
  ledger.value = null
  ledgerError.value = ''
  ledgerModal.value = true
}

/** Signed stock delta of a movement; null when it cannot be derived. */
function movementDelta(m) {
  if (m.movement_type === 'in') return m.quantity
  if (m.movement_type === 'out') return -m.quantity
  return null // adjustment: absolute level, delta unknown without prior stock
}

/** Display label for a movement type, matching classic ledger wording. */
function movementLabel(m) {
  if (m.movement_type === 'in') return t('stayview.stockReceived')
  if (m.movement_type === 'out') return t('stayview.sales')
  return t('stayview.adjustment')
}

/** Quantity cell text, e.g. "3 BTL". */
function qtyText(qty, unit) {
  return `${Number(qty).toLocaleString()} ${unit || ''}`.trim()
}

/** Money cell text with two decimals. */
function moneyText(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/** Timestamp cell: date for the opening row, datetime for movements. */
function movementDate(m) {
  const d = new Date(m.created_at)
  const date = isoKey(d)
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  return `${date} ${time}`
}

/**
 * Builds the stock ledger: opening balance per item, one row per movement in
 * the selected range with running stock and value, grouped by category.
 */
async function generateLedger() {
  ledgerBusy.value = true
  ledgerError.value = ''
  ledger.value = null
  try {
    const params = ledgerForm.value.category ? { category: ledgerForm.value.category } : {}
    const items = await fetchAll(inventoryApi.index, params)
    const from = ledgerForm.value.from
    const to = ledgerForm.value.to
    const groups = {}

    for (const item of items) {
      const movements = await fetchAll((p) => inventoryApi.movements(item.item_id, p))
      movements.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))

      // Opening balance at the start of the range: walk backwards from the
      // current stock; crossing an adjustment makes the level unknown.
      const inRange = movements.filter((m) => {
        const day = String(m.created_at).slice(0, 10)
        return day >= from && day <= to
      })
      let opening = Number(item.quantity_in_stock) || 0
      let openingKnown = true
      for (let i = movements.length - 1; i >= 0; i--) {
        const m = movements[i]
        const day = String(m.created_at).slice(0, 10)
        if (day < from) break
        const delta = movementDelta(m)
        if (delta === null) {
          openingKnown = false
          break
        }
        opening -= delta
      }

      if (ledgerForm.value.ignoreZero && !opening && !inRange.length) continue

      const unit = item.unit || ''
      const cost = Number(item.unit_cost) || 0
      const rows = [
        {
          date: from,
          type: t('stayview.opening'),
          ref: '',
          stockIn: openingKnown ? qtyText(opening, unit) : '—',
          stockOut: '',
          cost: '',
          value: '',
          stock: openingKnown ? qtyText(opening, unit) : '—',
          stockValue: openingKnown ? moneyText(opening * cost) : '—',
        },
      ]
      let stock = openingKnown ? opening : null
      for (const m of inRange) {
        const delta = movementDelta(m)
        if (m.movement_type === 'adjustment') stock = m.quantity
        else if (stock !== null && delta !== null) stock += delta
        rows.push({
          date: movementDate(m),
          type: movementLabel(m),
          ref: m.reference_id || '',
          stockIn: m.movement_type !== 'out' ? qtyText(m.quantity, unit) : '',
          stockOut: m.movement_type === 'out' ? qtyText(m.quantity, unit) : '',
          cost: moneyText(cost),
          value: moneyText(m.quantity * cost),
          stock: stock === null ? '—' : qtyText(stock, unit),
          stockValue: stock === null ? '—' : moneyText(stock * cost),
        })
      }

      const category = item.category || 'other'
        ; (groups[category] ||= []).push({ item_id: item.item_id, item_name: item.item_name, rows })
    }

    ledger.value = {
      groups: Object.keys(groups)
        .sort()
        .map((category) => ({
          category,
          items: groups[category].sort((a, b) => a.item_name.localeCompare(b.item_name)),
        })),
    }
  } catch (err) {
    ledgerError.value = err.response?.data?.message || t('stayview.ledgerError')
  } finally {
    ledgerBusy.value = false
  }
}

/** Escapes a value for safe interpolation into the printable HTML. */
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Prints the generated ledger in a clean A4 landscape document that mirrors
 * the classic layout: hotel header, filter line, grouped item rows and a
 * "Printed By" footer.
 */
async function printLedger() {
  if (!ledger.value) return
  const now = new Date()
  const stamp = `${isoKey(now)} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
  const head = `
    <div class="rpt-hotel">${esc(hotelName.value)}</div>
    <div class="rpt-title">${esc(t('stayview.stockLedger'))}</div>
    <div class="rpt-meta">
      ${esc(t('stayview.date'))}: ${esc(ledgerForm.value.from)} To ${esc(ledgerForm.value.to)};
      ${esc(t('stayview.category'))}: ${esc(ledgerForm.value.category || t('stayview.allCategories'))};
      ${esc(t('stayview.ignoreZero'))}: ${ledgerForm.value.ignoreZero ? 'True' : 'False'}
    </div>`
  const cols = [
    t('stayview.date'),
    t('stayview.tranType'),
    t('stayview.refNo'),
    t('stayview.stockIn'),
    t('stayview.stockOut'),
    t('stayview.costPerUnit'),
    t('stayview.value'),
    t('stayview.stock'),
    t('stayview.stockValue'),
  ]
  const body = ledger.value.groups
    .map((group) => {
      const items = group.items
        .map((item) => {
          const rows = item.rows
            .map(
              (r) => `<tr>
                <td>${esc(r.date)}</td><td>${esc(r.type)}</td><td>${esc(r.ref)}</td>
                <td class="num">${esc(r.stockIn)}</td><td class="num">${esc(r.stockOut)}</td>
                <td class="num">${esc(r.cost)}</td><td class="num">${esc(r.value)}</td>
                <td class="num">${esc(r.stock)}</td><td class="num">${esc(r.stockValue)}</td>
              </tr>`,
            )
            .join('')
          return `<tr class="item"><td colspan="9">${esc(item.item_name)}</td></tr>${rows}`
        })
        .join('')
      return `<tr class="cat"><td colspan="9">${esc(group.category.toUpperCase())}</td></tr>${items}`
    })
    .join('')
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(t('stayview.stockLedger'))}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #111; margin: 0; }
  .rpt-hotel { text-align: center; font-size: 16px; font-weight: 700; }
  .rpt-title { text-align: center; font-size: 13px; font-weight: 700; margin-top: 2px; }
  .rpt-meta { text-align: center; font-size: 10px; color: #444; margin: 4px 0 10px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #999; padding: 3px 6px; text-align: left; }
  th { background: #eee; font-size: 10px; text-transform: uppercase; }
  td.num, th.num { text-align: right; }
  tr.cat td { background: #e8e8e8; font-weight: 700; letter-spacing: .05em; }
  tr.item td { font-weight: 700; border-bottom: none; }
  .rpt-foot { margin-top: 12px; font-size: 10px; color: #444; }

/* Larger modal for group/multi-room booking */
.sv-modal-lg {
  width: 720px;
  max-width: 96vw;
}
</style></head><body>
${head}
<table>
  <thead><tr>${cols.map((c, i) => `<th class="${i >= 3 ? 'num' : ''}">${esc(c)}</th>`).join('')}</tr></thead>
  <tbody>${body}</tbody>
</table>
<div class="rpt-foot">${esc(t('stayview.printedBy'))} : ${esc(printedBy.value)} at ${esc(stamp)}</div>
 <script>window.onload = function () { window.print() }</${'script'}>
 </body></html>`
  printReceptionDocument(html)
}

/* ---------------- New booking modal ---------------- */

const bookingModal = ref(false)
const bookingForm = ref({})
const bookingErrors = ref({})
const bookingTouched = ref(false)
const bookingSnapshot = ref({})
const bookingGuestLookup = ref({ loading: false, found: null, matches: [] })

let bookingPhoneTimer
let bookingNameTimer

function guestProfileMatchesTypedName(profile) {
  const normalize = (value) => String(value || '').trim().toLowerCase()
  const first = normalize(bookingForm.value.first_name)
  const last = normalize(bookingForm.value.last_name)
  if (!first && !last) return true
  return (!first || first === normalize(profile.first_name))
    && (!last || last === normalize(profile.last_name))
}

function applyGuestToBooking(g) {
  if (!g) return
  bookingGuestLookup.value = { loading: false, found: g, matches: [] }
  bookingForm.value.first_name = g.first_name || ''
  bookingForm.value.last_name = g.last_name || ''
  if (g.phone) bookingForm.value.guest_phone = g.phone
  if (g.email) bookingForm.value.guest_email = g.email
  if (g.guest_id) bookingForm.value.guest_id = g.guest_id
  if (g.country_code) bookingForm.value.country_code = g.country_code
  if (g.city) bookingForm.value.city = g.city
  if (g.nationality) bookingForm.value.nationality = g.nationality
  if (g.id_type) bookingForm.value.id_type = g.id_type
  if (g.id_number) bookingForm.value.id_number = g.id_number
}

watch(
  () => [bookingForm.value.guest_phone, bookingForm.value.country_code],
  () => {
    clearTimeout(bookingPhoneTimer)
    bookingPhoneTimer = setTimeout(async () => {
      const digits = String(bookingForm.value.guest_phone || '').replace(/\D/g, '')
      if (digits.length < 8) {
        bookingGuestLookup.value = { loading: false, found: null, matches: [] }
        return
      }
      bookingGuestLookup.value = { loading: true, found: null, matches: [] }
      try {
        const phone = formatPhoneNational(bookingForm.value.guest_phone, bookingForm.value.country_code || 'TZ')
        const res = await guestApi.lookup(phone || digits)
        const matches = res.data.guests || res.data.data || []
        if (Array.isArray(matches) && matches.length === 1) {
          const g = matches[0]
          // A phone lookup alone is not proof of identity. Only adopt the
          // profile when the typed name agrees; otherwise leave the entered
          // guest details untouched so one phone number cannot turn every
          // different booking into the same guest.
          if (guestProfileMatchesTypedName(g)) {
            applyGuestToBooking(g)
          } else {
            bookingGuestLookup.value = { loading: false, found: null, matches: [] }
          }
        } else if (Array.isArray(matches) && matches.length > 1) {
          bookingGuestLookup.value = { loading: false, found: null, matches }
        } else {
          bookingGuestLookup.value = { loading: false, found: null, matches: [] }
        }
      } catch {
        bookingGuestLookup.value = { loading: false, found: null, matches: [] }
      }
    }, 400)
  },
)

watch(
  () => [bookingForm.value.first_name, bookingForm.value.last_name],
  () => {
    clearTimeout(bookingNameTimer)
    bookingNameTimer = setTimeout(async () => {
      const first = String(bookingForm.value.first_name || '').trim()
      const last = String(bookingForm.value.last_name || '').trim()
      if (first.length < 2 && last.length < 2) {
        if (bookingGuestLookup.value.found) {
          // If user cleared name after selecting, don't auto-clear full form; just clear matches
        }
        bookingGuestLookup.value = { loading: false, found: null, matches: [], _filter: '' }
        return
      }
      // Don't override if phone lookup already found a match
      if (bookingGuestLookup.value.found || bookingGuestLookup.value.loading) return
      try {
        const term = `${first} ${last}`.trim()
        const res = await guestApi.lookup(term)
        const matches = res.data.guests || res.data.data || []
        if (Array.isArray(matches) && matches.length > 0) {
          bookingGuestLookup.value = { loading: false, found: null, matches, _filter: '' }
        } else {
          bookingGuestLookup.value = { loading: false, found: null, matches: [], _filter: '' }
        }
      } catch {
        bookingGuestLookup.value = { loading: false, found: null, matches: [], _filter: '' }
      }
    }, 300)
  },
)

const roomSelectionsArray = ref([])
const roomPickerOpen = ref(false)
// Order of the room checkboxes in the New Booking modal.
const roomSort = ref('room')

/** User-edited booking fields (the suggested total auto-updates separately). */
function bookingSnapshotKeys(form) {
  return ['first_name', 'last_name', 'guest_phone', 'country_code', 'booking_type', 'room_id', 'check_in_date', 'check_out_date', 'advance_payment', 'advance_payment_method', 'advance_payment_provider', 'advance_payment_date', 'company_name', 'business_source'].map(
    (key) => form[key],
  )
}

/** Providers (M-Pesa, CRDB, …) valid for the selected advance method. */
const bookingAdvanceProviderOptions = computed(() =>
  dedupeMobileAliases(
    providersFor(bookingForm.value.advance_payment_method, authStore.user?.tenant?.payment_accounts),
    bookingForm.value.advance_payment_method,
    { selected: bookingForm.value.advance_payment_provider, accounts: authStore.user?.tenant?.payment_accounts },
  ).map((provider) => ({
    value: provider,
    label: accountLabel(provider, authStore.user?.tenant?.payment_accounts) || paymentProviderLabel(provider),
  })),
)

/** Booking-source dropdown mirroring the backend enum (walk_in … ota). */
const bookingSourceOptions = computed(() => [
  { value: 'walk_in', label: t('reservations.sourceWalkIn') },
  { value: 'phone', label: t('reservations.sourcePhone') },
  { value: 'email', label: t('reservations.sourceEmail') },
  { value: 'website', label: t('reservations.sourceWebsite') },
  { value: 'agent', label: t('reservations.sourceAgent') },
  { value: 'ota', label: t('reservations.sourceOta') },
])

/** Implements a fresh booking form with today → tomorrow defaults. */
function resetBookingForm() {
  const today = businessTodayKey()
  const tomorrow = isoKey(addDays(businessToday(), 1))
  bookingForm.value = {
    first_name: '',
    last_name: '',
    guest_phone: '',
    guest_email: '',
    country_code: 'TZ',
    city: '',
    booking_type: 'single',
    // No room pre-picked: the desk chooses one and the list then narrows to
    // that room's type, so the start of the pick shows every sellable room.
    room_id: null,
    room_selections: [],
    primary_room_id: null,
    check_in_date: today,
    check_out_date: tomorrow,
    total_amount: null,
    advance_payment: 0,
    advance_payment_method: '',
    advance_payment_provider: '',
    advance_payment_account: '',
    advance_payment_date: today,
    company_name: '',
    business_source: 'walk_in',
    nationality: getCountryName('TZ'),
    id_type: '',
    id_number: '',
    vip_status: false,
    guest_id: null,
  }
  bookingErrors.value = {}
  bookingTouched.value = false
  bookingSnapshot.value = { ...bookingForm.value }
  roomSelectionsArray.value = []
  roomPickerOpen.value = false
  bookingGuestLookup.value = { loading: false, found: null, matches: [] }
}

/**
 * A room opened from the dashboard stays selected when the desk switches the
 * booking to a group, instead of silently disappearing from the party.
 */
watch(
  () => bookingForm.value.booking_type,
  (type) => {
    if (type !== 'group' || roomSelectionsArray.value.length || !bookingForm.value.room_id) return
    const room = rooms.value.find((r) => r.room_id === bookingForm.value.room_id)
    if (!room) return
    roomSelectionsArray.value.push({
      room_id: room.room_id,
      room_number: room.room_number,
      room_type: room.room_type,
      price_per_night: room.price_per_night,
    })
    bookingForm.value.primary_room_id = room.room_id
  },
)

/** Keep the advance vendor field in step with the selected means of payment. */
watch(
  () => bookingForm.value.advance_payment_method,
  (method) => {
    if (!requiresProvider(method)) {
      bookingForm.value.advance_payment_provider = ''
      bookingForm.value.advance_payment_account = ''
    }
  },
)
watch(
  () => bookingForm.value.advance_payment_provider,
  (provider) => {
    bookingForm.value.advance_payment_account = configuredAccountLabel(provider, authStore.user?.tenant?.payment_accounts)
  },
)

/** Nights between the selected arrival and departure dates. */
const bookingNights = computed(() => {
  const f = bookingForm.value
  if (!f.check_in_date || !f.check_out_date) return 0
  const days = diffDays(parseDate(f.check_in_date), parseDate(f.check_out_date))
  return Number.isFinite(days) && days > 0 ? days : 0
})

/** Nightly rate of the selected room (0 when none selected). */
const bookingRate = computed(() => {
  const room = rooms.value.find((r) => r.room_id === bookingForm.value.room_id)
  return Number(room?.price_per_night) || 0
})

/** Suggested total based on nights × rate. */
const bookingTotal = computed(() => bookingNights.value * bookingRate.value)

function openRoomPicker() {
  roomPickerOpen.value = true
}

function keepPrimaryRoomValid() {
  const selected = roomSelectionsArray.value.some((r) => r.room_id === bookingForm.value.primary_room_id)
  if (!selected) {
    bookingForm.value.primary_room_id = roomSelectionsArray.value[0]?.room_id || null
  }
}

/** Remove room from selection */
function removeRoomFromSelection(idx) {
  if (idx < 0 || idx >= roomSelectionsArray.value.length) return
  roomSelectionsArray.value.splice(idx, 1)
  keepPrimaryRoomValid()
}

/** Set as primary room */
function setPrimaryRoom(roomId) {
  bookingForm.value.primary_room_id = roomId
}

function toggleRoomSelection(opt) {
  const roomId = opt.value
  const existsIdx = roomSelectionsArray.value.findIndex((r) => r.room_id === roomId)
  if (existsIdx >= 0) {
    roomSelectionsArray.value.splice(existsIdx, 1)
  } else {
    const room = rooms.value.find((r) => r.room_id === roomId)
    if (!room) return
    roomSelectionsArray.value.push({
      room_id: room.room_id,
      room_number: room.room_number,
      room_type: room.room_type,
      price_per_night: room.price_per_night,
    })
  }
  keepPrimaryRoomValid()
}

/**
 * A walk-in implies an immediate check-in, so it only exists on the current
 * business date. Every other arrival can only be saved as a reservation.
 */
const bookingOnBusinessDate = computed(
  () => bookingForm.value.check_in_date === businessDateStore.current,
)

/** Whether a room is sellable for a date range: not under maintenance and not
 *  already covered by a blocking stay that overlaps [check-in, check-out). */
function roomAvailableForRange(room, checkInIso, checkOutIso, excludeReservationId = null) {
  if (!room || room.status === 'maintenance') return false
  // A dirty/cleaning room cannot be sold until housekeeping releases it.
  if (['dirty', 'cleaning'].includes(room.status)) return false
  // A room under STOP SELL is blocked for sale: it must not be offered in the
  // new-booking or walk-in pickers (review: "when a room is set at STOP SELL
  // it should appear on the receptionist dashboard that the room is blocked").
  if (room.stop_sell) return false
  if (!checkInIso || !checkOutIso) return true
  const inDate = parseDate(checkInIso)
  const outDate = parseDate(checkOutIso)
  if (!inDate || !outDate || outDate <= inDate) return true
  return !tapeReservations.value.some((r) => {
    if (excludeReservationId && r.reservation_id === excludeReservationId) return false
    if (['cancelled', 'no_show', 'checked_out'].includes(r.status)) return false
    if (String(reservationRoomId(r)) !== String(room.room_id)) return false
    const { arrival, departure } = reservationDates(r)
    return arrival && departure && arrival < outDate && departure > inDate
  })
}

/** Booking room dropdown: once a room is picked, only available rooms of the
 *  SAME room type are offered (review: suite → only suites). Before any pick,
 *  every available room is offered so the type can be chosen freely. */
const bookingRoomOptions = computed(() => {
  const f = bookingForm.value
  const selected = f.booking_type === 'group' ? null : rooms.value.find((r) => r.room_id === f.room_id)
  const type = selected?.room_type
  const list = rooms.value
    .filter((room) => (!type || room.room_type === type) && roomAvailableForRange(room, f.check_in_date, f.check_out_date))
    .map((room) => ({
      value: room.room_id,
      room_number: room.room_number,
      room_type: room.room_type,
      price: Number(room.price_per_night) || 0,
      label: `${room.room_number} · ${roomTypeLabel(room.room_type)} · ${curCode()} ${formatPrice(room.price_per_night)}`,
    }))
  // Never drop the current selection from its own list, even if it just became
  // unavailable, so the picker keeps showing what is selected.
  if (selected && !list.some((o) => o.value === selected.room_id)) {
    list.unshift({
      value: selected.room_id,
      room_number: selected.room_number,
      room_type: selected.room_type,
      price: Number(selected.price_per_night) || 0,
      label: `${selected.room_number} · ${roomTypeLabel(selected.room_type)} · ${curCode()} ${formatPrice(selected.price_per_night)}`,
    })
  }
  return list
})

/** Sort keys offered above the booking room checkboxes. */
const roomSortOptions = computed(() => [
  { value: 'room', label: t('stayview.sortByRoom') },
  { value: 'type', label: t('stayview.sortByType') },
  { value: 'price-asc', label: t('stayview.sortByPriceLow') },
  { value: 'price-desc', label: t('stayview.sortByPriceHigh') },
])

/** Compare two room options by room number, treating numbers numerically. */
function byRoomNumber(a, b) {
  return String(a.room_number ?? '').localeCompare(String(b.room_number ?? ''), undefined, { numeric: true, sensitivity: 'base' })
}

/** Orders a room-option list by the chosen key (number, type, or price). */
function sortRoomOptions(list, key) {
  const copy = [...list]
  if (key === 'type') {
    copy.sort((a, b) => String(a.room_type ?? '').localeCompare(String(b.room_type ?? '')) || byRoomNumber(a, b))
  } else if (key === 'price-asc') {
    copy.sort((a, b) => (a.price ?? 0) - (b.price ?? 0) || byRoomNumber(a, b))
  } else if (key === 'price-desc') {
    copy.sort((a, b) => (b.price ?? 0) - (a.price ?? 0) || byRoomNumber(a, b))
  } else {
    copy.sort(byRoomNumber)
  }
  return copy
}

/** Room checkboxes in the New Booking modal, ordered by the desk's choice. */
const bookingRoomOptionsSorted = computed(() => sortRoomOptions(bookingRoomOptions.value, roomSort.value))

/** Keep the total in step with the dates and room, so it is automatic. Whenever
 *  the room or the stay dates change, the total recomputes to nights × rate —
 *  the desk can still type a different price afterwards, but changing the dates
 *  always re-seeds it so a 2-night stay can never carry a 1-night total. */
watch(
  [() => bookingForm.value.room_id, () => bookingForm.value.check_in_date, () => bookingForm.value.check_out_date],
  () => {
    bookingForm.value.total_amount = bookingTotal.value
  },
)

/** Whether a room has no booking covering both halves of the given day cell.
 *  A departing guest's bar only fills the FIRST half of its checkout day, so
 *  that day stays bookable: the arriving guest takes the other half below. */
function isVacantCell(room, iso) {
  // Maintenance rooms are never bookable from the chart.
  if (room?.status === 'maintenance') return false
  // A stop-sell block freezes the room: it is shown but not bookable.
  if (room?.stop_sell) return false
  const idx = days.value.findIndex((d) => d.iso === iso)
  if (idx < 0) return false
  // While reservations are still being paginated in, the bar track is empty, so
  // *every* cell would look vacant. That phantom vacancy is what made the front
  // desk (and the e2e) tap an occupied room. Rooms are only bookable once the
  // stay tape is fully painted — until then no cell may claim to be vacant.
  if (loading.value) return false
  const dayStart = idx * 2
  const bars = barsByRoom.value[room.room_id] || []
  return !bars.some((b) => b.halfStart <= dayStart && b.halfEnd >= dayStart + 1)
}

/** Clicking a vacant day opens the booking form with that arrival date. */
function bookVacantDay(room, iso) {
  if (room?.status === 'maintenance' || room?.stop_sell) return
  const arrival = parseDate(iso)
  const today = businessToday()
  if (arrival < today) return
  // Start from a clean form so details typed for a previous room never leak
  // into this one, then seed the clicked room and arrival.
  resetBookingForm()
  bookingForm.value.room_id = room.room_id
  bookingForm.value.check_in_date = iso
  bookingForm.value.check_out_date = isoKey(addDays(arrival, 1))
  bookingSnapshot.value = { ...bookingForm.value }
  bookingModal.value = true
}

/** Closes the booking modal and discards whatever was typed, so cancelling
 *  with the X (or the backdrop) never leaves stale details for the next room. */
function closeBookingModal() {
  bookingModal.value = false
  resetBookingForm()
}

/** Opens the booking form with sensible defaults (today → tomorrow). */
function openNewBooking() {
  resetBookingForm()
  actionError.value = ''
  bookingModal.value = true
}

/** Creates the reservation and refreshes the chart. */
function bookingRules() {
  return [
    { field: 'first_name', check: required(t) },
    { field: 'last_name', check: required(t) },
    { field: 'guest_phone', check: required(t) },
    { field: 'guest_phone', check: phone(t) },
    { field: 'booking_type', check: required(t) },
    // A room is required only for a single-room booking; a group/multi-room
    // booking supplies `room_selections` instead and leaves `room_id` empty.
    {
      field: 'room_id',
      check: (v, form) => {
        if (roomSelectionsArray.value.length > 0) return ''
        return form.booking_type === 'group'
          ? t('stayview.selectAtLeastOneRoom')
          : required(t)(v)
      },
    },
    { field: 'check_in_date', check: required(t) },
    { field: 'check_out_date', check: required(t) },
    { field: 'check_out_date', check: after(t, 'check_in_date') },
    { field: 'advance_payment', check: nonNegative(t) },
    // An advance amount is only trustworthy on the bill when it carries its
    // payment account too — without a method the date is dropped server-side
    // and the advance would show with no recorded date.
    { field: 'advance_payment_method', check: (v, form) => (Number(form.advance_payment || 0) > 0 && isBlank(v) ? t('validations.fieldRequired') : '') },
    // Mobile-money and bank advances are incomplete without the vendor that
    // received the funds (M-Pesa, CRDB, ...), which is shown on the folio.
    { field: 'advance_payment_provider', check: (v, form) => (requiresProvider(form.advance_payment_method) && isBlank(v) ? t('validations.fieldRequired') : '') },
  ]
}
async function submitBooking(mode = 'reservation') {
  const f = bookingForm.value
  bookingTouched.value = true
  const errors = collectErrors(f, bookingRules())
  if (Object.keys(errors).length) {
    bookingErrors.value = errors
    return
  }
  const phoneCheck = validatePhoneNumber(f.guest_phone, f.country_code || 'TZ')
  await runAction(async () => {
    let payload = { ...f }
    if (!payload.advance_payment_method) {
      delete payload.advance_payment_method
      delete payload.advance_payment_provider
      delete payload.advance_payment_account
      delete payload.advance_payment_date
    } else if (!requiresProvider(payload.advance_payment_method)) {
      delete payload.advance_payment_provider
      delete payload.advance_payment_account
    }
    // total_amount is a live two-way binding seeded from bookingTotal (see the
    // watch below), so it always reflects nights × rate unless the desk typed an
    // override. As a final safety net, if it is somehow still empty while a real
    // nights × rate total exists, submit that — a 2-night stay must never persist
    // the 1-night fallback the backend uses when total_amount arrives as null/0.
    if (!(Number(payload.total_amount) > 0) && bookingTotal.value > 0) {
      payload.total_amount = bookingTotal.value
    }
    payload.guest_phone = phoneCheck.number

    // Build multi-room payload if we have selections or group
    const hasSelections = roomSelectionsArray.value.length > 0
    if (hasSelections) {
      payload.room_selections = roomSelectionsArray.value.map((r, i) => ({
        room_id: r.room_id,
        room_number: r.room_number,
        // First selected room is the party's primary by default.
        primary: i === 0,
      }))
      payload.primary_room_id = payload.primary_room_id || roomSelectionsArray.value[0]?.room_id
      delete payload.room_id
    } else {
      // A single-room booking must NOT carry the empty `room_selections` array
      // seeded on the form: the API validates it as "at least 1 item" and would
      // reject every plain booking with a room_selections error.
      delete payload.room_selections
      delete payload.primary_room_id
    }

    // Create as confirmed first (the API only accepts pending/confirmed here),
    // then immediately admit a walk-in so the room turns green on the tape.
    const created = await reservationApi.store({ ...payload, status: 'confirmed' })
    if (mode === 'walk_in') {
      // A group walk-in checks in every room of the party, not just the primary.
      const groupRooms = created?.data?.group?.rooms
      const ids = Array.isArray(groupRooms) && groupRooms.length
        ? groupRooms.map((r) => r.reservation_id).filter(Boolean)
        : [created?.data?.reservation?.reservation_id].filter(Boolean)
      if (!ids.length) throw new Error('Reservation was created but could not be checked in.')
      for (const id of ids) {
        await reservationApi.checkIn(id, {})
      }
    }
  })
  if (!actionError.value) {
    bookingModal.value = false
    // Start the next booking from a clean slate — the previous guest's name
    // and phone must never leak into a fresh reservation.
    resetBookingForm()
  }
}
bindBlurValidation(
  watch,
  () => bookingForm.value,
  bookingSnapshot,
  bookingTouched,
  bookingErrors,
  bookingRules,
  bookingSnapshotKeys,
)

/* ---------------- Guest registration modal ---------------- */

const guestModal = ref(false)
const guestForm = ref({})
// Nationality follows the country picked for the guest's phone/address.
watch(
  () => guestForm.value.country_code,
  (code) => {
    if (code) guestForm.value.nationality = getCountryName(code)
  },
)
const guestErrors = ref({})
const guestTouched = ref(false)
const guestSnapshot = ref({})

/** Opens the guest registration form. */
function openGuestModal() {
  guestForm.value = {
    first_name: '',
    last_name: '',
    phone: '',
    country_code: 'TZ',
    email: '',
    nationality: getCountryName('TZ'),
    id_type: '',
    id_number: '',
    vip_status: false,
  }
  guestErrors.value = {}
  guestTouched.value = false
  guestSnapshot.value = { ...guestForm.value }
  actionError.value = ''
  guestModal.value = true
}
function guestRules() {
  return [
    { field: 'first_name', check: required(t) },
    { field: 'last_name', check: required(t) },
    { field: 'phone', check: required(t) },
    { field: 'phone', check: phone(t) },
    { field: 'email', check: email(t) },
  ]
}
/** Saves the guest record. */
async function submitGuest() {
  guestTouched.value = true
  const errors = collectErrors(guestForm.value, guestRules())
  if (Object.keys(errors).length) {
    guestErrors.value = errors
    return
  }
  const phoneCheck = validatePhoneNumber(guestForm.value.phone, guestForm.value.country_code || 'TZ')
  await runAction(() =>
    guestApi.store({ ...guestForm.value, phone: phoneCheck.number, country_code: guestForm.value.country_code }),
  )
  if (!actionError.value) guestModal.value = false
}
bindBlurValidation(watch, () => guestForm.value, guestSnapshot, guestTouched, guestErrors, guestRules)

/* ---------------- Housekeeping modal ---------------- */

const tasksModal = ref(false)
const tasks = ref([])

/** Opens the housekeeping panel and loads open tasks. */
async function openTasksModal(roomId = null) {
  actionError.value = ''
  tasksModal.value = true
  try {
    const res = await housekeepingApi.index({
      per_page: 50,
      ...(roomId ? { room_id: roomId } : {}),
    })
    const p = res.data
    tasks.value = (Array.isArray(p) ? p : p?.data || []).filter((task) => task.status !== 'completed')
  } catch {
    tasks.value = []
  }
}

/* ---------------- Room status modal ---------------- */

const roomModal = ref(null)
/** Opens the room details / status panel for the clicked room cell. */
function openRoomModal(room, event = null) {
  if (isHousekeepingStaff.value) {
    if (event) showHkTip(event, room, true)
    else {
      clearHkHideTimer()
      hkTip.value = {
        room,
        tasks: (hkByRoom.value[room.room_id] || []).slice(),
        laundry: hkLaundryFor(room),
        pinned: true,
        left: 12,
        top: 12,
      }
    }
    return
  }
  actionError.value = ''
  roomModal.value = room
}

/**
 * Automatic base status of a room. Occupancy comes from the stays (a checked-in
 * guest still occupies the room after their departure time until check-out),
 * stop-sell/maintenance is the blocked state, and a future booking reserves it.
 */
function roomBaseStatus(room) {
  if (!room) return 'vacant'
  if (room.status === 'maintenance') return 'blocked'
  const today = businessToday()
  const inRoom = (reservations.value || []).filter((r) => reservationRoomId(r) === room.room_id)
  const staying = inRoom.find((r) => {
    const { arrival, departure } = reservationDates(r)
    return r.status === 'checked_in' && arrival && arrival <= today && (!departure || departure > today)
  })
  if (staying) return 'occupied'
  const dueOut = inRoom.find((r) => {
    const { arrival, departure } = reservationDates(r)
    return r.status === 'checked_in' && arrival && arrival <= today && departure && departure <= today
  })
  if (dueOut) return 'due_out'
  const reserved = inRoom.find((r) => {
    const { arrival } = reservationDates(r)
    return ['pending', 'confirmed'].includes(r.status) && arrival && arrival >= today
  })
  return reserved ? 'reserved' : 'vacant'
}

const roomBaseStatusOptions = computed(() => [
  { key: 'occupied', label: t('stayview.occupied') },
  { key: 'vacant', label: t('stayview.vacant') },
  { key: 'due_out', label: t('stayview.dueOut') },
  { key: 'reserved', label: t('stayview.reserved') },
  { key: 'occupied', label: t('stayview.occupied') },
  { key: 'vacant', label: t('stayview.vacant') },
  { key: 'due_out', label: t('stayview.dueOut') },
  { key: 'reserved', label: t('stayview.reserved') },
  { key: 'blocked', label: t('stayview.blocked') },

  { key: 'blocked', label: t('stayview.blocked') },
])

function roomIsDirty(room) {
  return ['dirty', 'cleaning'].includes(room?.status)
}

/** Marks the room clean: occupied rooms stay occupied, vacant ones go available. */
async function setRoomClean() {
  if (!roomModal.value) return
  const base = roomBaseStatus(roomModal.value)
  const status = ['occupied', 'due_out'].includes(base) ? 'occupied' : 'available'
  if (roomModal.value.status === status) return
  await runAction(() => roomApi.updateStatus(roomModal.value.room_id, { status }))
  if (!actionError.value) roomModal.value = { ...roomModal.value, status }
}

/** Marks the room dirty without touching the automatic base status. */
async function setRoomDirty() {
  if (!roomModal.value || roomIsDirty(roomModal.value)) return
  await runAction(() => roomApi.updateStatus(roomModal.value.room_id, { status: 'dirty' }))
  if (!actionError.value) roomModal.value = { ...roomModal.value, status: 'dirty' }
}

/** Blocks/unblocks a room for maintenance. */
async function toggleRoomBlocked() {
  if (!roomModal.value) return
  const status = roomModal.value.status === 'maintenance' ? 'available' : 'maintenance'
  await runAction(() => roomApi.updateStatus(roomModal.value.room_id, { status }))
  if (!actionError.value) roomModal.value = { ...roomModal.value, status }
}

/** Translates a room type with a graceful fallback to the raw value. */
function roomTypeLabel(type) {
  const key = `common.roomTypes.${type}`
  return te(key) ? t(key) : type
}

/** Formats a nightly rate with thousands separators. */
function formatPrice(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

// Background refresh keeps the stay view current without a spinner flash.
let refreshTimer = null

/**
 * Night Audit's "Go to Stayview" / due-out links land here with the stay to
 * resolve in the query string. The board loads asynchronously, so retry until
 * the bar is on the tape, then open that exact stay instead of dumping the user
 * on today's board to search for it again.
 */
async function focusReservationFromQuery(attempt = 0) {
  const q = route?.query || {}
  const targetId = q.reservation_id || q.res_id
  const hasTarget = targetId || q.room_id || q.room || q.guest_id
  if (!hasTarget) return
  const list = Object.values(barsByRoom.value).flat()
  let found = null
  // Prefer the reservation itself so a shared room never opens the wrong stay.
  if (targetId) found = list.find((b) => String(b.id) === String(targetId))
  if (!found && q.guest_id) found = list.find((b) => String(b.guest_id) === String(q.guest_id))
  if (!found && !targetId && q.room_id) {
    found = list.find((b) => String(b.roomId) === String(q.room_id))
  }
  if (!found && !targetId && q.room) {
    found = list.find((b) => String(b.room_number) === String(q.room))
  }
  if (found) {
    openBarModal(found)
    return
  }
  if (attempt < 12) {
    setTimeout(() => focusReservationFromQuery(attempt + 1), 200)
    return
  }
  // The stay may sit outside the current 14-day window (an overdue or stale
  // arrival). Fetch it directly so the link still opens the right guest.
  if (!targetId || attempt > 12) return
  try {
    const resp = await reservationApi.show(targetId)
    const r = resp?.data?.reservation
    if (r) openBarModal({ ...toPanelBar(r), halfStart: 0, halfEnd: 1, start: 2, span: 1, lane: 1 })
  } catch {
    /* leave the user on the board */
  }
}

onMounted(async () => {
  wireLogoAccent()
  // Resolve the hotel's business date before the first paint of the window,
  // then re-centre if the user hasn't panned away.
  await businessDateStore.ensureLoaded()
  if (!windowPinned) windowStart.value = defaultWindowStart()
  load()
  focusReservationFromQuery()
  refreshTimer = setInterval(() => {
    businessDateStore.reload().then(() => {
      if (!windowPinned) windowStart.value = defaultWindowStart()
      load(true)
    })
  }, 30000)
  roomTasksPollTimer = setInterval(() => {
    if (activeBar.value && stayTab.value === 'tasks' && !roomTasksLoading.value) loadRoomTasks()
  }, 8000)
})

onUnmounted(() => {
  clearInterval(refreshTimer)
  clearInterval(roomTasksPollTimer)
})
</script>


<style scoped>
:root {
  /* Board accent — recolorable at runtime from the hotel logo (overrides default). */
  --sv-accent: #005eb8;
  --sv-accent-soft: rgba(0, 94, 184, 0.14);
}

/* Folio switcher: pick which folio of the stay you are looking at. */
.sv-folio-ref {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  padding: 8px 12px;
  background: #f4f0ff;
  border: 1px solid #ddd3f6;
  border-radius: 10px;
  font-size: 13px;
  color: #4b318c
}

.sv-folio-ref i {
  color: #8b5cf6
}

.sv-folio-ref strong {
  font-variant-numeric: tabular-nums;
  color: #3a256b
}

.sv-folio-guest {
  color: #7c6aa8
}

.sv-folio-switch {
  margin: 0 0 12px
}

.sv-folio-switch-label {
  display: block;
  margin: 0 0 6px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: .03em;
  text-transform: uppercase;
  color: #8b5cf6
}

.sv-folio-switch-table-wrap {
  border: 1px solid #e2dcf5;
  border-radius: 10px;
  overflow: hidden
}

.sv-folio-table-switch {
  width: 100%;
  border-collapse: collapse;
  background: #fff;
  font-size: 13px
}

.sv-folio-table-switch th {
  padding: 7px 10px;
  background: #f3effc;
  color: #4b318c;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: .03em;
  text-align: left;
  border-bottom: 1px solid #e2dcf5
}

.sv-folio-table-switch td {
  padding: 7px 10px;
  border-bottom: 1px solid #f0ecfc;
  vertical-align: middle
}

.sv-folio-table-switch tbody tr:last-child td {
  border-bottom: 0
}

.sv-folio-table-switch tbody tr:hover td {
  background: #faf8ff
}

.sv-folio-row-active td {
  background: #f0ebfe !important
}

.sv-folio-row-active td:first-child {
  border-left: 3px solid #8b5cf6
}

.sv-folio-col-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap
}

.sv-folio-col-view {
  text-align: right;
  white-space: nowrap
}

.sv-folio-code-part {
  color: #3a256b
}

.sv-folio-mod-since {
  display: block;
  font-size: 11px;
  color: #a89cc9
}

.sv-folio-row-type {
  display: block;
  font-size: 11px;
  color: #a89cc9
}

.sv-folio-view-btn {
  display: inline-block;
  padding: 5px 12px;
  background: #8b5cf6;
  color: #fff;
  border: 0;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background .15s
}

.sv-folio-print-btn {
  display: inline-block;
  padding: 5px 12px;
  margin-right: 4px;
  background: #fff;
  color: #4b318c;
  border: 1px solid #cbbff0;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all .15s
}

.sv-folio-print-btn:hover {
  background: #f3effc;
  color: #3a256b
}

.sv-folio-view-btn:hover {
  background: #6d3ef0
}

.sv-folio-view-btn:disabled,
.sv-folio-print-btn:disabled {
  background: #cbbff0;
  color: #fff;
  cursor: default
}

/* 'Now viewing another folio' strip under the reference bar. */
.sv-folio-now-viewing {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 10px;
  padding: 8px 12px;
  background: #fffbeb;
  border: 1px solid #f3e2ae;
  border-radius: 10px;
  font-size: 13px;
  color: #7a5c14
}

.sv-folio-now-viewing i {
  color: #d97c0b
}

.sv-folio-now-viewing strong {
  color: #5c4408
}

.sv-folio-return {
  margin-left: auto;
  padding: 5px 12px;
  background: #fff;
  color: #8b5cf6;
  border: 1px solid #8b5cf6;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all .15s
}

.sv-folio-return:hover {
  background: #8b5cf6;
  color: #fff
}

.sv-folio-return:disabled {
  border-color: #cbbff0;
  color: #cbbff0;
  cursor: default;
  background: #fff
}

/* Payment edit affordance inside the folio ledger. */
.sv-folio-edit-note {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  padding: 0;
  background: none;
  border: 0;
  font: inherit;
  font-size: 11px;
  color: #9c8fc9
}

.sv-folio-history-trigger {
  cursor: pointer
}

.sv-folio-history-trigger:hover {
  color: #6d5aa8;
  text-decoration: underline
}

.sv-pay-edit-description-choice {
  gap: 6px
}

.sv-check-line {
  display: inline-flex;
  align-items: center;
  gap: 8px
}

.sv-payment-history {
  display: grid;
  gap: 10px
}

.sv-payment-history-item {
  border: 1px solid #e5e0f2;
  border-radius: 10px;
  padding: 10px 12px;
  background: #fbfaff
}

.sv-payment-history-item.is-current {
  border-color: #99d6cf;
  background: #f0fbfa
}

.sv-payment-history-item header {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
  font-size: 12px
}

.sv-payment-history-item header span {
  color: #777
}

.sv-payment-history-change {
  display: grid;
  grid-template-columns: 110px 1fr 18px 1fr;
  align-items: center;
  gap: 6px;
  font-size: 12px
}

.sv-payment-history-field {
  font-weight: 600
}

.sv-payment-history-from {
  color: #a04747
}

.sv-payment-history-to {
  color: #0f766e
}

.sv-folio-payment-edit {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  background: #fff;
  color: #0f766e;
  border: 1px solid #99d6cf;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all .15s
}

.sv-folio-payment-edit:hover {
  background: #0f766e;
  color: #fff
}

.sv-folio-payment-edit:disabled {
  border-color: #bfe0dc;
  color: #9cc8c3;
  cursor: default;
  background: #fff
}

.sv-pay-edit-page {
  width: 100%;
  max-height: 72vh;
  overflow-y: auto
}

/* Print breakdown preview modal. */
.sv-print-breakdown {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px
}

.sv-print-breakdown th,
.sv-print-breakdown td {
  padding: 8px 10px;
  border-bottom: 1px solid #ece8fb;
  text-align: left
}

.sv-print-breakdown th {
  background: #f6f3fe;
  color: #4b318c;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: .03em
}

.sv-print-breakdown td.num {
  text-align: right;
  font-variant-numeric: tabular-nums
}

.sv-print-breakdown tfoot td {
  padding-top: 10px;
  font-weight: 700
}

.sv-refund-pos {
  color: #b45309
}

.stayview-page {
  padding: 0;
  width: 100%;
  max-width: none;
  margin: 0;
  align-self: stretch;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* Toolbar: status pills + search + assign-room */
.sv-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 14px;
  flex: none;
}

.session-chip {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 14px 6px 6px;
  border-radius: 999px;
  background: #0b1f33;
  color: #fff;
}

.session-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #ffb400;
  color: #0b1f33;
  font-weight: 800;
  font-size: 15px;
}

.session-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.2;
}

.session-name {
  font-size: 12px;
  font-weight: 600;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* The circle now carries the in-house guest total instead of a name. */
.session-name.session-count {
  font-size: 15px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.session-sub {
  font-size: 10px;
  font-weight: 500;
  opacity: 0.75;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  line-height: 1.2;
}

.session-avatar i {
  font-size: 15px;
}

.sv-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.sv-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 13px;
  background: #f1f3f5;
  color: #333;
}

.sv-pill strong {
  font-weight: 700;
}

.sv-pill.vacant {
  background: #e7f6ec;
  color: #1e7e34;
}

.sv-pill.occupied {
  background: #fde8e8;
  color: #c0392b;
}

.sv-pill.reserved {
  background: #fff3cd;
  color: #856404;
}

.sv-pill.blocked {
  background: #e2e3e5;
  color: #383d41;
}

.sv-pill.dueout {
  background: #ede9fe;
  color: #6d28d9;
}

.sv-pill.dirty {
  background: #f8d7da;
  color: #721c24;
}

.sv-toolbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.sv-search {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 8px 12px;
  background: #fff;
  min-width: 260px;
  color: #757575;
}

.sv-search input {
  border: none;
  outline: none;
  flex: 1;
  font-size: 14px;
  background: transparent;
}

/* Live results under the toolbar search: stays and rooms, click to open. */
.sv-search-results {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 40;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.14);
  padding: 6px;
  max-height: 320px;
  overflow-y: auto;
  color: #1f2937;
}

.sv-search-hit {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  border: none;
  background: transparent;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
}

.sv-search-hit:hover {
  background: #f1f5f9;
}

.sv-search-hit i {
  color: #64748b;
  width: 16px;
}

.sv-hit-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.sv-hit-main {
  font-weight: 600;
  font-size: 13px;
  color: #0f172a;
}

.sv-hit-sub {
  font-size: 12px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sv-search-empty {
  margin: 0;
  padding: 10px;
  font-size: 13px;
  color: #94a3b8;
}

.sv-assign {
  white-space: nowrap;
}

/* Tape chart: fills the viewport below the toolbar and scrolls both ways
   internally, so the arrow + Today navigation stays pinned on top. */
.sv-chart {
  overflow: auto;
  flex: 1 1 auto;
  min-height: 0;
  margin-bottom: 16px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
}

.sv-grid {
  display: grid;
  min-width: 100%;
}

.sv-corner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px;
  border-bottom: 1px solid #e5e7eb;
  border-right: 1px solid #e5e7eb;
  position: sticky;
  left: 0;
  top: 0;
  background: #fff;
  z-index: 4;
  min-width: 0;
}

.sv-nav-btn,
.sv-today-btn {
  border: 1px solid #ddd;
  background: #fff;
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
  color: #333;
}

/* Keep the day-stepping arrows at a fixed size so the date pill absorbs
   any width pressure instead of the controls colliding with the day
   columns beside them. */
.sv-corner>.sv-nav-btn {
  flex: none;
  padding: 4px 8px;
}

.sv-nav-btn:hover,
.sv-today-btn:hover {
  border-color: #005eb8;
  color: #005eb8;
}

/* The business-date figure rendered as a pill, matching the status pills it
   sits among (panel review: "edit the black rectangle to match the sizes of
   its peers VACANT | OCCUPIED | RESERVED"). */
.sv-bizdate-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  border-color: #ddd;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  color: #1e293b;
  min-width: 0;
}

/* The date figure truncates rather than pushing the nav arrows out of the
   column (see the .sv-corner note above). */
.sv-bizdate-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.sv-bizdate-btn i {
  font-size: 12px;
  color: #005eb8;
  flex: none;
}

.sv-bizdate-btn.active {
  border-color: #005eb8;
  background: #eaf3fb;
  color: #005eb8;
}

/* Quick "back to business date" shown once the chevrons have stepped the
   window off the hotel's real business date. */
.sv-bizdate-back {
  border: 1px solid #ddd;
  background: #fff;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 12px;
  cursor: pointer;
  color: #005eb8;
  flex: none;
}

.sv-bizdate-back:hover {
  border-color: #005eb8;
  background: #eaf3fb;
}

/* Click-away layer for the corner calendar. */
.sv-cal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
}

.sv-cal {
  position: fixed;
  z-index: 91;
  width: 256px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
  padding: 10px;
}

.sv-cal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 8px;
}

.sv-cal-title {
  font-size: 13px;
  font-weight: 700;
  color: #1e293b;
  text-transform: capitalize;
}

.sv-cal-head .sv-nav-btn {
  padding: 2px 8px;
}

.sv-cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}

.sv-cal-dow {
  text-align: center;
  font-size: 10px;
  font-weight: 700;
  color: #94a3b8;
  padding: 4px 0;
}

.sv-cal-day {
  height: 28px;
  border: none;
  border-radius: 6px;
  background: none;
  font-size: 12px;
  color: #334155;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;
}

.sv-cal-day:hover:not(.blank):not(:disabled) {
  background: #eaf3fb;
  color: #005eb8;
}

.sv-cal-day.business {
  background: #005eb8;
  color: #fff;
  font-weight: 700;
}

.sv-cal-day.weekend:not(.business) {
  color: #b45309;
}

.sv-cal-day.blank {
  visibility: hidden;
}

.sv-cal-foot {
  border-top: 1px solid #f1f5f9;
  margin-top: 8px;
  padding-top: 8px;
  display: flex;
  justify-content: center;
}

.sv-cal-reset {
  border: none;
  background: none;
  color: #005eb8;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px;
}

.sv-cal-reset:hover {
  text-decoration: underline;
}

.sv-day-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 5px 4px;
  border-bottom: 1px solid #e5e7eb;
  border-right: 1px solid #f0f0f0;
  font-size: 12px;
  position: sticky;
  top: 0;
  background: #fff;
  z-index: 2;
}

.sv-day-head .dow {
  font-size: 11px;
  letter-spacing: 0.05em;
  color: #757575;
}

.sv-day-head .dom {
  font-weight: 600;
}

.sv-day-head.today {
  background: #eaf3fb;
  z-index: 2;
  color: #005eb8;
}

.sv-day-head.weekend:not(.today) {
  background: #fafafa;
}


/* Room-type rate row */
.sv-type-cell {
  display: flex;
  align-items: center;
  padding: 5px 12px;
  font-weight: 600;
  font-size: 13px;
  text-transform: capitalize;
  border-bottom: 1px solid #f0f0f0;
  border-right: 1px solid #e5e7eb;
  position: sticky;
  left: 0;
  background: #fff;
  z-index: 2;
}

.sv-rate-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 4px;
  border-bottom: 1px solid #f0f0f0;
  border-right: 1px solid #f5f5f5;
  font-size: 12px;
}

.sv-rate-cell.today,
.sv-cell-bg.today,
.sv-footer-day.today {
  background: #f4f9fd;
}

.sv-rate-cell.weekend:not(.today),
.sv-cell-bg.weekend:not(.today),
.sv-footer-day.weekend:not(.today) {
  background: #fbfbfb;
}

.sv-avail-pill {
  min-width: 22px;
  text-align: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: #fff3cd;
  color: #856404;
  font-weight: 600;
  font-size: 11px;
}

.sv-avail-pill.zero {
  background: #f8d7da;
  color: #721c24;
}

.sv-price {
  color: #555;
  font-variant-numeric: tabular-nums;
}

/* Room rows */
.sv-room-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 12px;
  border-bottom: 1px solid #f0f0f0;
  border-right: 1px solid #e5e7eb;
  position: sticky;
  left: 0;
  background: #fff;
  z-index: 2;
  min-height: 26px;
}

.sv-room-number {
  font-weight: 600;
  font-size: 13px;
}

.sv-room-flag {
  color: #9e9e9e;
  font-size: 12px;
}

/* Stop-sell: the room is frozen for sale, so the flag reads as a red ban. */
.sv-room-flag-stop {
  color: #dc2626;
}

/* Housekeeping task badge on the room cell (opens the floating card). */
.sv-hk-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  padding: 1px 7px;
  border: none;
  border-radius: 999px;
  background: #005eb8;
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  line-height: 18px;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
  transition: transform 0.12s ease, background 0.12s ease;
}

.sv-hk-badge i {
  font-size: 10px;
}

.sv-hk-badge:hover {
  background: #004d97;
  transform: translateY(-1px);
}

.sv-hk-badge.active {
  background: #dc3545;
}

/* Laundry orders get their own badge color so laundry-only rooms stand out. */
.sv-hk-badge-laundry {
  background: #0e9434;
}

.sv-hk-badge-laundry:hover {
  background: #0b7a2b;
}

.sv-hk-badge-laundry.active {
  background: #dc3545;
}

/* Floating housekeeping task card (pinned or hover) near the room bar. */
.sv-hk-card {
  position: fixed;
  z-index: 1001;
  width: 300px;
  max-height: 70vh;
  overflow-y: auto;
  background: #fff;
  border: 1px solid #dbe2ea;
  border-top: 3px solid #005eb8;
  border-radius: 10px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18);
  padding: 12px;
}

.sv-hk-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.sv-hk-card-room {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.sv-hk-card-room strong {
  font-size: 16px;
  color: #0b1f33;
}

.sv-hk-card-guest {
  font-size: 12px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sv-hk-card-close {
  flex: none;
  border: none;
  background: none;
  color: #94a3b8;
  font-size: 13px;
  cursor: pointer;
  padding: 2px 4px;
}

.sv-hk-card-close:hover {
  color: #dc3545;
}

.sv-hk-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sv-hk-item {
  border: 1px solid #e8edf3;
  border-left: 3px solid #94a3b8;
  border-radius: 8px;
  padding: 8px 10px;
  background: #fbfdff;
}

.sv-hk-item.urgent {
  border-left-color: #dc3545;
}

.sv-hk-item.high {
  border-left-color: #fd7e14;
}

.sv-hk-item.normal {
  border-left-color: #0d6efd;
}

.sv-hk-item.low {
  border-left-color: #adb5bd;
}

.sv-hk-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 5px;
}

.sv-hk-task-type {
  font-size: 12px;
  font-weight: 800;
  color: #0b1f33;
}

.sv-hk-status {
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  border-radius: 999px;
  padding: 2px 8px;
  background: #e2e8f0;
  color: #334155;
  white-space: nowrap;
}

.sv-hk-status.dirty,
.sv-hk-status.confirmed {
  background: #fde2e2;
  color: #b91c1c;
}

.sv-hk-status.in_progress {
  background: #fff3cd;
  color: #92400e;
}

.sv-hk-status.verified,
.sv-hk-status.completed {
  background: #dcfce7;
  color: #166534;
}

.sv-hk-item-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: 11px;
  color: #64748b;
}

.sv-hk-notes {
  margin: 6px 0 0;
  font-size: 11px;
  color: #475569;
  font-style: italic;
}

.sv-hk-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #e2e8f0;
}

.sv-hk-btn {
  flex: 1;
  min-width: 96px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 6px 10px;
  border: 1px solid #dbe2ea;
  border-radius: 7px;
  background: #f8fafc;
  color: #0b1f33;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.12s ease, transform 0.12s ease;
}

.sv-hk-btn:hover {
  background: #eef2f7;
  transform: translateY(-1px);
}

.sv-hk-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

.sv-hk-btn svg,
.sv-hk-btn i {
  font-size: 12px;
}

.sv-hk-btn-primary {
  border-color: #005eb8;
  background: #005eb8;
  color: #fff;
}

.sv-hk-btn-primary:hover {
  background: #004d97;
}

.sv-hk-btn-success {
  border-color: #198754;
  background: #198754;
  color: #fff;
}

.sv-hk-btn-success:hover {
  background: #157347;
}

.sv-hk-btn-danger {
  border-color: #b02a37;
  background: #b02a37;
  color: #fff;
}

.sv-hk-btn-danger:hover {
  background: #981f2c;
}

.sv-hk-section {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 0;
  padding-top: 8px;
  border-top: 1px solid #e2e8f0;
}

.sv-hk-section-title {
  font-size: 12px;
  font-weight: 700;
  color: #0b1f33;
  letter-spacing: 0.02em;
}

.sv-hk-section-count {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #005eb8;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
}

.sv-hk-empty {
  margin: 4px 0 2px;
  padding: 14px 10px;
  border: 1px dashed #dbe2ea;
  border-radius: 8px;
  text-align: center;
  font-size: 12px;
  color: #94a3b8;
}

@media (max-width: 640px) {
  .sv-hk-card {
    left: 10px !important;
    right: 10px;
    width: auto;
    max-height: 46vh;
    top: auto !important;
    bottom: 10px;
  }
}

.sv-room-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.sv-room-dot.available {
  background: #28a745;
}

.sv-room-dot.occupied {
  background: #dc3545;
}

.sv-room-dot.cleaning {
  background: #005eb8;
}

.sv-room-dot.dirty {
  background: #e0a800;
}

.sv-room-dot.maintenance {
  background: #7f8c8d;
}

/* All dots share the same size — the occupied (red) dot stays a ~10px circle
   exactly like the green available one. The guest name lives in the dot
   tooltip and on the housekeeping card, never inside the dot itself. */

.sv-room-track {
  grid-column: 2 / -1;
  display: grid;
  grid-template-columns: repeat(28, 1fr);
  grid-template-rows: 1fr;
  border-bottom: 1px solid #f6f8fa;
  min-height: 38px;
  height: 100%;
  position: relative;
  align-items: stretch;
}

.sv-cell-bg {
  height: 100%;
  border-right: 1px dotted #e8edf2;
  grid-row: 1 / -1;
}

.sv-cell-bg.vacant {
  cursor: pointer;
}

.sv-cell-bg.vacant:hover {
  background: #f2f8ff;
  box-shadow: inset 0 0 0 1px #cfe2ff;
  z-index: 1;
}

/* Divider at the vertical midpoint of every day cell — the departing guest's
   bar ends here and the arriving guest's bar starts here on the lane below. */
.sv-day-mid {
  grid-row: 1 / -1;
  border-left: 1px dotted #f1f4f7;
  pointer-events: none;
  z-index: 0;
}

.sv-auto {
  color: #1e7e34;
  font-style: normal;
  font-weight: 400;
  opacity: 0.85;
}

/* Booking bars */
.sv-bar {
  grid-row: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 2px 2px;
  padding: 2px 8px;
  border-radius: 6px;
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  cursor: pointer;
  overflow: hidden;
  white-space: nowrap;
  z-index: 1;
  animation: sv-bar-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) backwards;
  transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
  height: calc(100% - 6px);
  align-self: stretch;
  grid-row: 1 / -1;
  margin: 3px 2px;
}

.sv-bar:hover {
  transform: translateY(-1px) scale(1.015);
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.22);
  filter: brightness(1.06);
  z-index: 2;
}

/* Bars slide in with a gentle staggered pop when the chart renders. */
@keyframes sv-bar-in {
  from {
    opacity: 0;
    transform: translateX(-10px) scaleX(0.85);
  }

  to {
    opacity: 1;
    transform: translateX(0) scaleX(1);
  }
}

.sv-bar-label {
  overflow: hidden;
  text-overflow: ellipsis;
}

.sv-bar.bar-green {
  background: #28c76f;
}

.sv-bar.bar-purple {
  background: #9f7aea;
}

.sv-bar.bar-red {
  background: #ff6b6b;
}

.sv-bar.bar-blue {
  background: #3b82f6;
}

.sv-bar:hover {
  filter: brightness(0.92);
}

/* Footer rows */
.sv-footer-cell {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 600;
  color: #555;
  border-top: 1px solid #e5e7eb;
  border-right: 1px solid #e5e7eb;
  position: sticky;
  left: 0;
  background: #fafafa;
  z-index: 2;
}

.sv-footer-day {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px 4px;
  font-size: 13px;
  border-top: 1px solid #e5e7eb;
  border-right: 1px solid #f5f5f5;
  background: #fafafa;
}

.sv-occ {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 0 6px;
}

.sv-occ-bar {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: #e5e7eb;
  overflow: hidden;
}

.sv-occ-bar span {
  display: block;
  height: 100%;
  background: #28c76f;
  border-radius: 999px;
}

/* Sticky footer rows: availability sits above the occupancy row */
.sv-sticky-avail {
  position: sticky;
  bottom: 37px;
  z-index: 2;
}

.sv-sticky-occ {
  position: sticky;
  bottom: 0;
  z-index: 2;
}

.sv-footer-cell.sv-sticky-avail,
.sv-footer-cell.sv-sticky-occ {
  z-index: 3;
}

/* Booking-bar hover popover */
.sv-popover {
  position: fixed;
  z-index: 1000;
  width: 280px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.16);
  padding: 14px;
  pointer-events: none;
  font-size: 13px;
  color: #333;
}

.sv-popover-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.sv-popover-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  background: #eef4fb;
  color: #005eb8;
  font-size: 18px;
  flex-shrink: 0;
}

.sv-popover-name {
  font-weight: 700;
  font-size: 14px;
  letter-spacing: 0.02em;
}

.sv-popover-badge {
  display: inline-block;
  margin-top: 3px;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: #fff;
  text-transform: capitalize;
}

.sv-popover-badge.bar-green {
  background: #28c76f;
}

.sv-popover-badge.bar-purple {
  background: #9f7aea;
}

.sv-popover-badge.bar-red {
  background: #ff6b6b;
}

.sv-popover-badge.bar-blue {
  background: #3b82f6;
}

.sv-popover-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  border-top: 1px solid #f3f4f6;
  color: #555;
}

.sv-popover-row i {
  width: 16px;
  text-align: center;
  color: #9ca3af;
}

.sv-popover-row.pay-pending {
  color: #c0392b;
}

.sv-popover-row.pay-pending i {
  color: #c0392b;
}

.sv-popover-row.pay-ok {
  color: #1e7e34;
}

.sv-popover-row.pay-ok i {
  color: #1e7e34;
}

/* Reservation click modal */
.sv-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.45);
  padding: 20px;
}

.sv-modal {
  width: 400px;
  max-width: 100%;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  background: #fff;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.25);
}

.sv-modal-compact {
  max-height: 70vh;
}

.sv-modal-action {
  max-height: 46vh;
}

.sv-modal-action .sv-modal-body {
  padding: 12px 16px;
}

.sv-modal-body {
  overflow-y: auto;
}

/* Wide variant for the stock ledger report */
.sv-modal-wide {
  width: 900px;
}

.sv-check {
  flex-direction: row !important;
  align-items: center;
  gap: 8px;
  align-self: end;
  padding-bottom: 8px;
}

.sv-ledger-preview {
  margin-top: 14px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  overflow: auto;
  max-height: 50vh;
}

.sv-ledger-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 12px;
  border-bottom: 1px solid #e5e7eb;
  position: sticky;
  top: 0;
  background: #fff;
  z-index: 1;
}

.sv-ledger-head strong {
  font-size: 15px;
}

.sv-ledger-head small {
  color: #6b7280;
}

.sv-ledger-table {
  width: 100%;
  min-width: 860px;
  border-collapse: collapse;
  font-size: 12px;
}

.sv-ledger-table th,
.sv-ledger-table td {
  border: 1px solid #e5e7eb;
  padding: 4px 8px;
  text-align: left;
  white-space: nowrap;
}

.sv-ledger-table th {
  background: #f3f4f6;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  position: sticky;
  top: 0;
}

.sv-ledger-table .num {
  text-align: right;
}

.sv-ledger-table .cat-row td {
  background: #eef2f7;
  font-weight: 700;
  letter-spacing: 0.05em;
}

.sv-ledger-table .item-row td {
  font-weight: 700;
  border-bottom: none;
}

.sv-modal-section {
  margin: 12px 0 4px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #005eb8;
}

.sv-modal-section:first-child {
  margin-top: 0;
}

.sv-cap {
  text-transform: capitalize;
}

.sv-modal-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  color: #fff;
}

.sv-modal-head.bar-green {
  background: linear-gradient(135deg, #28c76f, #1e9e57);
}

.sv-modal-head.bar-purple {
  background: linear-gradient(135deg, #9f7aea, #7b5cd6);
}

.sv-modal-head.bar-red {
  background: linear-gradient(135deg, #ff6b6b, #e04b4b);
}

.sv-modal-head.bar-blue {
  background: linear-gradient(135deg, #3b82f6, #2563eb);
}

.sv-modal-head-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.2);
  font-size: 20px;
  flex-shrink: 0;
}

.sv-modal-head-text {
  flex: 1;
  min-width: 0;
}

.sv-modal-head-text h3 {
  margin: 0;
  font-size: 16px;
  letter-spacing: 0.02em;
}

.sv-modal-status {
  font-size: 12px;
  opacity: 0.9;
  text-transform: capitalize;
}

.sv-modal-close {
  border: none;
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  cursor: pointer;
  flex-shrink: 0;
}

.sv-modal-close:hover {
  background: rgba(255, 255, 255, 0.35);
}

.sv-modal-body {
  padding: 14px 16px;
}

.sv-modal-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  font-size: 14px;
  color: #444;
  border-bottom: 1px solid #f3f4f6;
}

.sv-modal-row:last-child {
  border-bottom: none;
}

.sv-modal-row .sv-row-line {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sv-modal-row strong {
  white-space: nowrap;
}

.sv-modal-row i {
  width: 18px;
  text-align: center;
  color: #9ca3af;
}

.sv-modal-row.pay-pending {
  color: #c0392b;
}

.sv-modal-row.pay-pending i {
  color: #c0392b;
}

.sv-modal-row.pay-ok {
  color: #1e7e34;
}

.sv-modal-row.pay-ok i {
  color: #1e7e34;
}

.sv-modal-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 0 16px 16px;
}

.sv-modal-actions .sv-modal-manage {
  margin-left: auto;
}

.sv-modal-manage {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

/* Split CREATE BOOKING footer: WALK IN (green) | RESERVATION (red) share the row. */
.sv-modal-actions .sv-btn-walkin,
.sv-modal-actions .sv-btn-split {
  flex: 1;
  margin-left: 0;
}

.sv-btn-walkin {
  background: #16a34a;
  border: 1px solid #15803d;
  color: #fff;
}

.sv-btn-walkin:hover {
  background: #15803d;
}

/* Toolbar secondary action buttons */
.sv-tool-btn {
  white-space: nowrap;
  background: #fff;
  border: 1px solid #d1d5db;
  color: #374151;
}

.sv-tool-btn:hover {
  border-color: #005eb8;
  color: #005eb8;
}

/* Clickable room cells */
.sv-room-cell {
  cursor: pointer;
}

.sv-room-cell:hover {
  background: #f0f6fc;
}

/* Lifecycle action buttons inside the reservation modal */
.sv-modal-danger {
  width: 100%;
  margin-top: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: #fff;
  border: 1px solid #f3c2c2;
  color: #c0392b;
}

.sv-modal-danger:hover {
  background: #fde8e8;
  border-color: #c0392b;
}

.sv-action-error {
  margin: 0 0 8px;
  font-size: 13px;
  color: #c0392b;
}

/* Add-payment mode toggle + company credit panel. */
.sv-seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 14px;
  padding: 4px;
  background: #eef1f6;
  border-radius: 10px;
}

.sv-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 10px;
  font-size: 13px;
  font-weight: 600;
  color: #5b6472;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.sv-seg-btn.is-active {
  color: #fff;
  background: #0e5b8f;
}

.sv-seg-btn:not(.is-active):hover {
  background: rgba(14, 91, 143, 0.08);
}

.sv-credit-panel {
  margin-top: 4px;
  padding: 10px 12px;
  background: #f7f9fc;
  border: 1px solid #e3e8ef;
  border-radius: 8px;
}

.sv-credit-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
  font-size: 13px;
}

.sv-credit-row.sv-credit-over strong {
  color: #c0392b;
}

.sv-credit-alert {
  margin: 6px 0 0;
  font-size: 13px;
  color: #c0392b;
}

/* Per-field client-side validation: red border + inline message. */
.sv-input-error {
  border-color: #dc2626 !important;
}

.sv-field-msg {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  font-size: 11.5px;
  line-height: 1.35;
  color: #dc2626;
}

.sv-room-picker-shell {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sv-room-picker-trigger {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
}

.sv-room-picker-trigger-main {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.sv-room-picker-count {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  border-radius: 999px;
  background: #e0f2fe;
  color: #0369a1;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 700;
}

.sv-room-picker-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.sv-room-picker-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid #cfe2ff;
  background: #f8fbff;
  color: #0f172a;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 600;
}

.sv-room-picker-chip.primary {
  border-color: #005eb8;
  background: #eaf4ff;
}

.sv-room-picker-chip-primary {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: .3px;
  text-transform: uppercase;
  color: #005eb8;
}

.sv-room-picker-backdrop {
  z-index: 1300;
}

.sv-room-picker-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.sv-room-picker-sort {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #555;
}

.sv-room-picker-sort .input {
  max-width: 190px;
  padding: 2px 6px;
  font-size: 12px;
}

.sv-room-picker-modal .sv-group-rooms {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
}

.sv-room-picker-modal .sv-group-col {
  flex: 1;
  min-width: 0;
}

.sv-room-picker-modal .sv-group-col-head {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 4px;
  color: #005eb8;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .4px;
  text-transform: uppercase;
}

.sv-room-picker-modal .sv-group-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 52vh;
  overflow: auto;
  padding-right: 2px;
}

.sv-room-picker-modal .sv-group-item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
  background: #fff;
  cursor: pointer;
  font-size: 12px;
}

.sv-room-picker-modal .sv-group-item.selected {
  border-color: #005eb8;
  background: #eaf4ff;
}

.sv-group-primary-mark {
  color: #005eb8;
  font-weight: 700;
}

.sv-room-picker-modal .sv-group-selected {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid #cfe2ff;
  border-radius: 4px;
  background: #f8fbff;
}

.sv-group-selected-name {
  font-weight: 600;
}

.sv-group-selected-price {
  font-size: 11px;
}

.sv-room-picker-modal .sv-group-empty {
  padding: 8px;
  font-size: 12px;
}

/* Summary of rooms picked for a multi-room / group booking */
.sv-room-summary {
  margin-top: 8px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #f8fafc;
  padding: 6px 8px;
}

.sv-room-summary-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .4px;
  color: #005eb8;
  margin-bottom: 4px;
}

.sv-room-summary ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  max-height: 130px;
  overflow: auto;
}

.sv-room-picker-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-height: 140px;
  overflow: auto;
  padding: 4px;
  border: 1px solid #eee;
  border-radius: 4px;
  background: #fff;
}

.sv-room-picker-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 12px;
  background: #fff;
}

.sv-room-picker-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.sv-room-focus {
  border: 0;
  background: transparent;
  color: #005eb8;
  cursor: pointer;
  font-size: 11px;
  padding: 0;
}

.sv-room-focus:hover {
  color: #003f78;
  text-decoration: underline;
}

.sv-tag-released {
  background: #fee2e2;
  color: #b91c1c;
  border-radius: 4px;
  padding: 1px 6px;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
}

.sv-room-summary li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: #334155;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  padding: 3px 6px;
}

.sv-room-summary-tags {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.sv-tag-primary {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  color: #fff;
  background: #005eb8;
  border-radius: 999px;
  padding: 1px 7px;
}

.sv-room-summary-x {
  border: 0;
  background: transparent;
  color: #dc2626;
  cursor: pointer;
  line-height: 1;
  padding: 2px;
}

.sv-room-summary-x:hover {
  color: #991b1b;
}

/* Form fields used by the booking/guest/task modals */
.sv-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 10px;
  flex: 1;
  font-size: 13px;
  color: #444;
}

.sv-field>span {
  font-weight: 600;
}

.sv-field-row {
  display: flex;
  gap: 10px;
}

/* Housekeeping task list rows */
.sv-task-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px solid #f3f4f6;
  font-size: 13px;
}

.sv-task-room {
  font-weight: 700;
  min-width: 48px;
}

.sv-task-type {
  flex: 1;
  color: #555;
}

.sv-task-status {
  font-size: 12px;
  color: #856404;
  background: #fff3cd;
  padding: 2px 10px;
  border-radius: 999px;
  white-space: nowrap;
}

.sv-task-actions {
  display: inline-flex;
  gap: 6px;
  margin-left: 8px;
}

.sv-muted {
  color: #9ca3af;
  font-size: 13px;
  margin: 4px 0 10px;
}

/* Room status picker grid */
.sv-status-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.sv-status-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fff;
  font-size: 13px;
  cursor: pointer;
  color: #374151;
}

.sv-status-btn:hover {
  border-color: #005eb8;
}

.sv-status-static {
  cursor: default;
  pointer-events: none;
}

.sv-status-static:hover {
  border-color: #e5e7eb;
}

.sv-status-btn.active {
  border-color: #005eb8;
  background: #eaf3fb;
  font-weight: 600;
}

/* Dot-rule checklist (dot-why modal + room modal) */
.sv-dot-rules-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 10px 0 4px;
  padding: 10px 12px;
  background: #eaf3fb;
  border: 1px solid #d0e2f5;
  border-radius: 8px;
}

.sv-dot-rules-head>i {
  font-size: 16px;
  margin-top: 2px;
  color: #005eb8;
}

.sv-dot-rules-head h4 {
  margin: 0;
  font-size: 13px;
  font-weight: 800;
  color: #062a52;
}

.sv-dot-rules-head p {
  margin: 2px 0 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: #475569;
}

.sv-dot-rules {
  list-style: none;
  margin: 4px 0 0;
  padding: 10px 12px;
  background: #f8fafc;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  display: grid;
  gap: 6px;
}

.sv-dot-rule {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: #374151;
}

.sv-dot-rule i {
  width: 14px;
  font-size: 12px;
}

.sv-dot-rule.ok i {
  color: #15803d;
}

.sv-dot-rule.no i {
  color: #9ca3af;
}

/* Modal open/close transition */
.sv-modal-enter-active,
.sv-modal-leave-active {
  transition: opacity 0.2s ease;
}

.sv-modal-enter-active .sv-modal,
.sv-modal-leave-active .sv-modal {
  transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease;
}

.sv-modal-enter-from,
.sv-modal-leave-to {
  opacity: 0;
}

.sv-modal-enter-from .sv-modal,
.sv-modal-leave-to .sv-modal {
  transform: translateY(14px) scale(0.96);
  opacity: 0;
}

.sv-empty {
  padding: 40px;
  text-align: center;
  color: #757575;
}

@media (max-width: 768px) {
  .stayview-page {
    padding: 0;
  }

  .sv-toolbar {
    flex-wrap: wrap;
    gap: 8px;
  }

  .sv-toolbar-right {
    flex: 1 1 100%;
    justify-content: flex-end;
    flex-wrap: wrap;
  }

  .sv-search {
    min-width: 0;
    flex: 1 1 200px;
  }

  .sv-assign {
    white-space: nowrap;
  }

  .sv-pills {
    order: 3;
    flex-basis: 100%;
  }
}

/* ---- Stay-view tabs (reference panel layout) ---- */

/* The folio-operation modal (transfer / split / cut / new folio) shares the
   wide layout of the stay-view folio modal so its two panels don't squeeze
   guest and folio names. Uses the higher-specificity matched class pair so
   the generic .sv-modal-sm width (420px) never overrides it. */
.sv-modal-tabs,
.sv-modal-sm.sv-modal-op {
  width: 1120px;
}

/* Desktop footer: five action buttons on one row, wrapping when tight. */
.sv-modal-tabs .sv-modal-actions {
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.sv-modal-tabs .sv-modal-actions .sv-modal-manage,
.sv-modal-tabs .sv-modal-actions .sv-modal-danger {
  width: auto;
  margin: 0;
  white-space: nowrap;
}

/* Small sub-modals (add payment / amend / void). */
.sv-modal-sm {
  width: 420px;
}

/* Room-posting receipt view is wider than the plain entry detail. */
.sv-modal-receipt {
  width: 560px;
  max-width: 94vw;
}

/* Compact header strip under the modal title. */
.sv-stay-strip {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
  padding: 10px;
  margin: 0 0 12px;
  background: #f8fafc;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
}

.sv-stay-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.sv-stay-item span {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #9ca3af;
}

.sv-stay-item strong {
  font-size: 13px;
  color: #1f2937;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Tab strip. */
.sv-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding-bottom: 10px;
  margin-bottom: 6px;
  border-bottom: 1px solid #f0f2f5;
}

.sv-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  font-size: 12.5px;
  color: #6b7280;
  cursor: pointer;
  white-space: nowrap;
}

.sv-tab:hover {
  background: #f3f6f9;
  color: #005eb8;
}

.sv-tab.active {
  background: #eaf3fb;
  border-color: #005eb8;
  color: #005eb8;
  font-weight: 600;
}

.sv-tab i {
  font-size: 12px;
}

/* Panel + section primitives. */
.sv-tab-panel {
  min-height: 120px;
}

.sv-tab-section {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #9ca3af;
  margin: 12px 0 6px;
}

.sv-tab-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sv-tab-head .sv-tab-section {
  margin: 0;
}

/* Summary cards used by the Folio Operations and Room Charges tabs. */
.sv-panel-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 8px;
}

.sv-panel-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  background: #f8fafc;
  border: 1px solid #eef0f3;
  border-radius: 10px;
}

.sv-panel-card span {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #9ca3af;
}

.sv-panel-card strong {
  font-size: 15px;
  color: #1f2937;
  white-space: nowrap;
}

.sv-panel-card.pay-pending strong {
  color: #c0392b;
}

.sv-panel-card.pay-ok strong {
  color: #1e7e34;
}

/* Folio reference (code) line above the summary cards. */
.sv-folio-ref {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  padding: 8px 12px;
  background: #fbf7ff;
  border: 1px dashed #d6c8f5;
  border-radius: 10px;
  font-size: 12.5px;
  color: #6b7280;
}

.sv-folio-ref i {
  color: #8b5cf6;
}

.sv-folio-ref strong {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  color: #5b21b6;
  letter-spacing: 0.04em;
}

/* Two-panel split/transfer/cut/new-folio layout. */
.sv-move-switch {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.sv-split-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 10px;
  align-items: stretch;
  margin-bottom: 10px;
}

.sv-split-side {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
  padding: 8px;
  max-height: 320px;
}

.sv-split-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
  color: #374151;
}

.sv-split-any {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  white-space: nowrap;
}

.sv-split-ops {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
  min-height: 0;
}

.sv-split-op {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid #eef0f3;
  border-radius: 8px;
  background: #fafbfc;
  cursor: pointer;
}

.sv-split-op:hover {
  border-color: #c7d2fe;
  background: #f5f7ff;
}

.sv-split-op input[type='checkbox'],
.sv-split-op input[type='radio'] {
  accent-color: #6d28d9;
  flex: none;
}

.sv-split-op-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.sv-split-op-text span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sv-split-op .num {
  flex: none;
  font-size: 12px;
  white-space: nowrap;
}

.sv-split-op.locked {
  opacity: 0.55;
  cursor: not-allowed;
}

.sv-split-target.checked {
  border-color: #8b5cf6;
  background: #f6f1ff;
}

.sv-split-search {
  display: flex;
  gap: 6px;
}

.sv-split-search .input {
  flex: 1;
  min-width: 0;
}

.sv-new-folio-btn {
  align-self: flex-start;
}

.sv-split-arrow {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.sv-move-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 8px;
  padding: 8px 12px;
  background: #fefce8;
  border: 1px solid #fde68a;
  border-radius: 8px;
  font-size: 13px;
  color: #713f12;
}

.sv-move-summary i {
  font-size: 11px;
}

.sv-split-arrow-bar {
  width: 2px;
  flex: 1;
  min-height: 10px;
  background: #e5e7eb;
  border-radius: 2px;
}

.sv-arrow-btn {
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 50%;
  background: #6d28d9;
  color: #fff;
  font-size: 15px;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(109, 40, 217, 0.35);
  transition: transform 0.15s ease, background 0.15s ease;
}

.sv-arrow-btn:disabled {
  background: #d1d5db;
  box-shadow: none;
  cursor: not-allowed;
}

.sv-arrow-btn:not(:disabled):hover {
  background: #5b21b6;
  transform: translateX(2px);
}

/* Label/value grid used by Booking and Guest details tabs. */
.sv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.sv-grid-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  background: #f8fafc;
  border: 1px solid #eef0f3;
  border-radius: 8px;
  min-width: 0;
}

.sv-grid-item span {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #9ca3af;
}

.sv-grid-item strong {
  font-size: 13px;
  color: #374151;
  word-break: break-word;
}

/* Compact tables (room charges, audit trail). */
.sv-table-wrap {
  overflow-x: auto;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.sv-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}

.sv-table th,
.sv-table td {
  padding: 7px 10px;
  border-bottom: 1px solid #f0f2f5;
  text-align: left;
}

.sv-table th {
  background: #f8fafc;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #6b7280;
}

.sv-table .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.sv-table tfoot td {
  border-bottom: none;
  font-weight: 600;
  background: #f8fafc;
}

.sv-folio-table .sv-folio-total td {
  border-top: 1px solid #1f2937;
  color: #1f2937;
}

/* Folio ledger: credit rows (payments) read as accepted money, charge rows as
   amounts owed. The balance footer is emphasized as the settled figure. */
.sv-folio-table .sv-particular {
  font-weight: 600;
  white-space: nowrap;
}

.sv-folio-table .row-charge td {
  color: #1f2937;
}

.sv-folio-table .row-credit td {
  color: #1e7e34;
}

.sv-folio-table .row-muted td {
  color: #9ca3af;
}

.sv-folio-table .sv-muted-cell {
  text-align: center;
  color: #9ca3af;
  padding: 14px 10px;
}

.sv-folio-table .sv-folio-balance td {
  background: #f0fdf4;
  color: #1e7e34;
  border-top: 1px solid #e5e7eb;
}

/* Overpaid folios: the balance figure reads negative per Folio Operations. */
.sv-balance-negative {
  color: #b91c1c !important;
}

/* Folio Operations hint: explains the '−' on credit rows and a negative balance. */
.sv-folio-hint {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 8px 2px 0;
  font-size: 11px;
  line-height: 1.45;
  color: #64748b;
}

.sv-folio-hint i {
  margin-top: 2px;
  color: #005EB8;
}

/* Ledger actions column: download / void / remove, always inline and quiet. */
.sv-folio-table .sv-cell-actions {
  width: 96px;
  text-align: center;
  white-space: nowrap;
}

.sv-folio-table .sv-icon-link {
  display: inline-block;
  padding: 2px 5px;
  border: none;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
  font-size: 12px;
}

/* Read-only folio entry view modal. */
.sv-detail-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sv-detail-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.sv-detail-row .sv-cap {
  min-width: 96px;
}

.sv-detail-row strong {
  text-align: right;
  font-size: 13px;
}

.sv-amount-charge {
  color: #b45309;
}

.sv-amount-credit {
  color: #0e6b3a;
}

.sv-receipt {
  padding: 0 2px;
}

.sv-receipt-head {
  text-align: center;
  margin-bottom: 12px;
}

.sv-receipt-head .sv-receipt-hotel {
  font-size: 14px;
  font-weight: 800;
  color: #062a52;
  letter-spacing: .5px;
}

.sv-receipt-head .sv-receipt-line {
  display: block;
  font-size: 11px;
  color: #475569;
}

.sv-receipt-meta {
  margin-bottom: 12px;
  border: 1px solid #dbe4ef;
  border-radius: 4px;
  overflow: hidden;
}

.sv-receipt-meta-row {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr 1fr;
}

.sv-receipt-meta-row> :nth-child(n+1) {
  padding: 4px 8px;
  border: 1px solid #dbe4ef;
}

.sv-receipt-key {
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
  background: #f8fafc;
}

.sv-receipt-val {
  font-size: 12px;
  font-weight: 600;
}

.sv-receipt-items {
  width: 100%;
  border-collapse: collapse;
  margin: 0 0 10px;
  font-size: 12px;
}

.sv-receipt-items th {
  background: #062a52;
  color: #fff;
  text-transform: uppercase;
  font-size: 10px;
  padding: 6px 8px;
  text-align: left;
}

.sv-receipt-items th.num {
  text-align: right;
}

.sv-receipt-items td {
  padding: 6px 8px;
  border-bottom: 1px solid #e5e7eb;
}

.sv-receipt-items td.num {
  text-align: right;
}

.sv-receipt-totals {
  border-top: 1px solid #cbd5e1;
  padding-top: 8px;
}

.sv-receipt-total-row {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  padding: 3px 0;
  color: #374151;
}

.sv-receipt-total-pay {
  font-size: 14px;
  font-weight: 800;
  color: #062a52;
  border-top: 2px solid #062a52;
  padding-top: 6px;
  margin-top: 4px;
}

.sv-folio-table .sv-icon-link:hover {
  color: #b91c1c;
}

.sv-moved-from {
  color: #1d4ed8;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
}

.sv-folio-table .sv-icon-link:disabled {
  color: #d1d5db;
  cursor: default;
}

/* Uploaded files list inside the folio-op modal. */
.sv-file-list {
  margin: 6px 2px 0;
  padding: 0;
  list-style: none;
}

.sv-file-list li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  color: #374151;
  padding: 4px 0;
  border-bottom: 1px dashed #e5e7eb;
}

/* Fits the folio ledger into the stay-view modal without a horizontal scroll. */
@media (max-width: 720px) {
  .sv-folio-table table {
    min-width: 520px;
  }
}

.sv-note {
  margin: 8px 2px 0;
  font-size: 12px;
}

/* Folio tab action buttons under the postings. */
.sv-panel-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.sv-panel-actions .btn {
  flex: 1;
}

/* Empty state (credit card tab). */
.sv-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 34px 16px;
  text-align: center;
  color: #9ca3af;
}

.sv-empty-state i {
  font-size: 28px;
  color: #cbd5e1;
}

.sv-empty-state p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  max-width: 320px;
}

/* Task icon + main block in the Tasks tab. */
.sv-task-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: #f0f6fc;
  color: #005eb8;
  font-size: 13px;
  flex-shrink: 0;
}

.sv-task-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sv-task-status {
  text-transform: capitalize;
}

/* Per-row three-dot action menu (teleported so the table can never clip it). */
.sv-row-menu-layer {
  position: fixed;
  inset: 0;
  z-index: 1200;
}

.sv-row-menu {
  position: fixed;
  min-width: 220px;
  padding: 6px;
  margin: 0;
  list-style: none;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.18);
}

.sv-row-menu li {
  margin: 0;
  padding: 0;
}

.sv-row-menu li button,
.sv-row-menu li a {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 10px;
  border: none;
  background: transparent;
  border-radius: 7px;
  font-size: 13px;
  color: #374151;
  cursor: pointer;
  text-align: left;
  text-decoration: none;
}

.sv-row-menu li button i,
.sv-row-menu li a i {
  width: 16px;
  text-align: center;
  color: #6b7280;
}

.sv-row-menu li button:hover,
.sv-row-menu li a:hover {
  background: #f0f6fc;
  color: #005eb8;
}

.sv-row-menu li button.danger {
  color: #c0392b;
}

.sv-row-menu li button.danger i {
  color: #c0392b;
}

.sv-row-menu li button.danger:hover {
  background: #fdecec;
  color: #c0392b;
}

/* More actions dropdown. */
.sv-dropdown {
  position: relative;
}

.sv-dropdown-menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 6px);
  z-index: 30;
  min-width: 220px;
  padding: 6px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.14);
  list-style: none;
}

.sv-dropdown-menu li {
  margin: 0;
  padding: 0;
}

.sv-dropdown-menu li button {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 10px;
  border: none;
  background: transparent;
  border-radius: 7px;
  font-size: 13px;
  color: #374151;
  cursor: pointer;
  text-align: left;
}

.sv-dropdown-menu li button i {
  width: 16px;
  text-align: center;
  color: #6b7280;
}

.sv-dropdown-menu li button:hover {
  background: #f0f6fc;
  color: #005eb8;
}

.sv-dropdown-menu li button.danger {
  color: #c0392b;
}

.sv-dropdown-menu li button.danger:hover {
  background: #fdecec;
  color: #c0392b;
}

.sv-dropdown-menu li button.danger i {
  color: #c0392b;
}

/* Pop transition for the More dropdown. */
.sv-pop-enter-active,
.sv-pop-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.sv-pop-enter-from,
.sv-pop-leave-to {
  opacity: 0;
  transform: translateY(4px);
}

/* Void confirmation hint. */
.sv-void-hint {
  margin: 0 0 10px;
  font-size: 13px;
  color: #6b7280;
  line-height: 1.5;
}

/* Small buttons used inside tabs. */
.btn-sm {
  padding: 4px 10px;
  font-size: 12px;
}

/* VIEW highlight on a folio row. */
.sv-table tr.row-viewed td {
  background: #f6f1ff;
  animation: svRowFlash 1.6s ease;
}

@keyframes svRowFlash {
  0% {
    background: #d6c8f5;
  }

  100% {
    background: #f6f1ff;
  }
}

/* ---- Stay-view modal & content responsive rules ---- */

@media (max-width: 1180px) {

  .sv-modal-tabs,
  .sv-modal-sm.sv-modal-op {
    width: calc(100vw - 32px);
  }
}

@media (max-width: 768px) {
  .sv-modal-backdrop {
    padding: 10px;
    align-items: stretch;
  }

  .sv-modal-tabs {
    width: 100%;
    max-height: calc(100vh - 20px);
  }

  .sv-modal-tabs .sv-modal-actions {
    justify-content: stretch;
  }

  .sv-modal-tabs .sv-modal-actions .sv-modal-manage,
  .sv-modal-tabs .sv-modal-actions .sv-modal-danger {
    flex: 1 1 auto;
  }

  .sv-modal-tabs .sv-dropdown {
    flex: 1 1 auto;
  }

  .sv-modal-tabs .sv-dropdown>.btn {
    width: 100%;
  }

  /* Compact header strip becomes a two-column wrap on phones. */
  .sv-stay-strip {
    grid-template-columns: repeat(2, 1fr);
  }

  .sv-stay-strip .sv-stay-item:first-child {
    grid-column: 1 / -1;
  }

  /* Two-panel split becomes a vertical stack. */
  .sv-split-panel {
    grid-template-columns: minmax(0, 1fr);
  }

  .sv-split-arrow {
    flex-direction: row;
  }

  .sv-split-arrow-bar {
    width: auto;
    height: 2px;
    min-width: 12px;
    min-height: 0;
    flex: 1;
  }

  .sv-split-side {
    max-height: none;
  }

  /* Summary cards drop to two columns, then one on very small screens. */
  .sv-panel-cards {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 640px) {
  .sv-room-picker-modal .sv-group-rooms {
    flex-direction: column;
  }

  .sv-room-picker-modal .sv-group-list {
    max-height: 32vh;
  }
}

@media (max-width: 480px) {
  .sv-panel-cards {
    grid-template-columns: 1fr;
  }

  .sv-grid {
    grid-template-columns: 1fr;
  }

  .sv-modal-tabs .sv-modal-actions {
    flex-direction: column;
  }

  .sv-modal-tabs .sv-modal-actions .sv-modal-manage,
  .sv-modal-tabs .sv-modal-actions .sv-modal-danger,
  .sv-modal-tabs .sv-dropdown,
  .sv-modal-tabs .sv-dropdown>.btn {
    width: 100%;
    flex: none;
  }
}

/* Larger modal for group/multi-room booking */
.sv-modal-lg {
  width: 720px;
  max-width: 96vw;
}
</style>
