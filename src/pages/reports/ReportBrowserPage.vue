<!--
  ReportBrowserPage — the classic PMS report browser (route /app/reports).
  Uses ReportBrowserLayout for the shell: collapsible category tree on the
  left, and a filter toolbar + printable paper + Help Guide on the right.

  Every report opens with its own filter form (mirroring the reference
  screenshots) — as-on-date / currency for front office, stay date / status
  for reservations, from-to / user for audit, etc. — plus a "Report Template"
  dropdown and Search / Reset / Export actions. A Help Guide accordion sits
  below every report. The Front Office → Night Audit report is the wired
  pilot reading real backend data; the rest show a "not wired" body while
  still presenting their filters and help text.
-->
<template>
  <ReportBrowserLayout
    :categories="categories"
    :active="activeReport"
    :title="$t('reportBrowser.title')"
    :subtitle="$t('reportBrowser.subtitle')"
    :exporting="exporting"
    @select="selectReport"
    @print="printPaper"
    @open-window="openReportWindow"
    @export="exportCsv"
    @search="onSearch"
  >
    <!-- ══ Dynamic filter toolbar per report ══ -->
    <template #toolbar>
      <div class="rb-toolbar">
        <div v-for="f in activeFields" :key="f.key" class="rb-toolbar-field">
          <label>{{ f.label }}</label>
          <input
            v-if="f.type === 'date'"
            type="date"
            v-model="filterValues[f.key]"
            class="rb-input"
            @change="runReport"
          />
          <input
            v-else-if="f.type === 'text'"
            type="text"
            v-model="filterValues[f.key]"
            class="rb-input"
            :placeholder="f.placeholder || ''"
          />
          <select
            v-else-if="f.type === 'select'"
            v-model="filterValues[f.key]"
            class="rb-input rb-select"
          >
            <option v-if="!f.required" value="">{{ f.allLabel || '—' }}</option>
            <option v-for="o in f.options" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </div>

        <div class="rb-toolbar-field">
          <label>{{ $t('reportBrowser.template') }}</label>
          <select v-model="templateName" class="rb-input rb-select rb-template">
            <option value="default">{{ $t('reportBrowser.templateDefault') }}</option>
            <option value="export">{{ $t('reportBrowser.templateExport') }}</option>
          </select>
        </div>

        <div class="rb-toolbar-field rb-toolbar-field-end">
          <label>&nbsp;</label>
          <div class="rb-toolbar-actions">
            <button class="rb-btn" type="button" @click="runReport">
              <i class="fas fa-magnifying-glass" aria-hidden="true"></i>
              {{ $t('reportBrowser.search') }}
            </button>
            <button class="rb-btn rb-btn-ghost" type="button" @click="resetFilters">
              <i class="fas fa-rotate-left" aria-hidden="true"></i>{{ $t('reportBrowser.reset') }}
            </button>
            <button class="rb-btn rb-btn-ghost" type="button" @click="exportCsv">
              <i v-if="exporting" class="fas fa-spinner fa-spin" aria-hidden="true"></i>
              <i v-else class="fas fa-download" aria-hidden="true"></i>
              {{ $t('reportBrowser.export') }}
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- ══ Report body ══ -->
    <!-- Print-only branded head (Night Audit renders its own dedicated
         sheet; every other report gets this header on paper). -->
    <div class="print-brand">
      <div class="print-brand-row">
        <img v-if="reportLogo" :src="reportLogo" class="print-logo" alt="" />
        <div>
          <div class="print-hotel">{{ reportHotel }}</div>
          <h2 class="print-title">{{ activeLabel }}</h2>
        </div>
      </div>
      <div class="print-meta">
        <span v-if="printPeriod">{{ $t('reportBrowser.period') }}: <b>{{ printPeriod }}</b></span>
        <span>{{ $t('staffDashboard.printedOn', { at: printedAt }) }}</span>
        <span>{{ $t('staffDashboard.printedBy', { name: userName }) }}</span>
      </div>
    </div>

    <template v-if="activeConfig?.wired">
      <div v-if="loading" class="rb-loading">
        <i class="fas fa-spinner fa-spin" aria-hidden="true"></i> {{ $t('reportBrowser.loading') }}
      </div>
      <div v-else-if="error" class="rb-error">{{ error }}</div>

      <template v-else-if="report && activeReport === 'night-audit'">
        <div class="rb-report-card">
          <div class="rb-report-head">
            <h2>{{ activeLabel }}</h2>
            <span class="rb-date">{{ prettyDate(filterValues[activeConfig.dateKey] || todayIso()) }}</span>
            <span v-if="report.closed" class="rb-closed">
              <i class="fas fa-lock" aria-hidden="true"></i> {{ $t('nightAudit.closed') }}
            </span>
          </div>

          <p v-if="!report.sheet" class="rb-empty">{{ $t('nightAudit.noSheet') }}</p>

          <NightAuditSheet
            v-else
            :sheet="report.sheet"
            variant="screen"
            :hotel-name="reportHotel"
            :logo-url="reportLogo"
            :title="activeLabel"
            :date-label="prettyDate(filterValues[activeConfig.dateKey] || todayIso())"
            :printed-on="printedAt"
            :printed-by="userName"
            :closed="report.closed"
            :show-brand="false"
          />

          <button v-if="!report.closed" type="button" class="rb-btn rb-btn-primary" :disabled="saving" @click="showCloseModal = true">
            <i class="fas fa-lock" aria-hidden="true"></i> {{ $t('nightAudit.closeDay') }}
          </button>
        </div>
      </template>

      <template v-else-if="report && activeReport === 'guest-list'">
        <div class="rb-report-card">
          <div class="rb-report-head">
            <h2>{{ activeLabel }}</h2>
            <span class="rb-date">{{ prettyDate(filterValues.stayDate || todayIso()) }}</span>
          </div>

          <p class="rb-count">{{ $t('reportBrowser.totalRows', { count: report.count || 0 }) }}</p>

          <div class="table-scroll">
          <table class="rb-table rb-table-wide">
            <thead>
              <tr>
                <th>{{ $t('reportBrowser.guestName') }}</th>
                <th>{{ $t('reportBrowser.room') }}</th>
                <th>{{ $t('reportBrowser.arrival') }}</th>
                <th>{{ $t('reportBrowser.departure') }}</th>
                <th class="num">{{ $t('reportBrowser.pax') }}</th>
                <th>{{ $t('reportBrowser.rateType') }}</th>
                <th class="num">{{ $t('reportBrowser.balance') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in report.rows" :key="i">
                <td>
                  {{ row.guest_name }}
                  <span v-if="row.due_out" class="rb-badge rb-badge-due"><i class="fas fa-hourglass-half"></i> {{ $t('reportBrowser.dueOut') }}</span>
                </td>
                <td>{{ row.room }}</td>
                <td>{{ prettyDate(row.arrival) }}</td>
                <td>{{ prettyDate(row.departure) }}</td>
                <td class="num">{{ row.pax }}</td>
                <td>{{ row.rate_type }}</td>
                <td class="num">{{ money(row.balance) }}</td>
              </tr>
              <tr v-if="!report.rows || !report.rows.length">
                <td colspan="7" class="rb-empty">{{ $t('reportBrowser.noRows') }}</td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>
      </template>

      <template v-else-if="report && activeReport === 'arrival-list'">
        <div class="rb-report-card">
          <div class="rb-report-head">
            <h2>{{ activeLabel }}</h2>
            <span class="rb-date">{{ prettyDate(filterValues.from) }} → {{ prettyDate(filterValues.to) }}</span>
          </div>

          <div class="rb-numcols">
            <div class="rb-report-row">
              <span class="rb-report-row-label">{{ $t('reportBrowser.totalExpected') }}</span>
              <strong>{{ report.total }}</strong>
            </div>
            <div class="rb-report-row">
              <span class="rb-report-row-label">{{ $t('reportBrowser.arrivals') }}</span>
              <strong :class="{ 'text-green': report.arrived > 0 }">{{ report.arrived }}</strong>
            </div>
            <div class="rb-report-row">
              <span class="rb-report-row-label">{{ $t('reportBrowser.overdueArrivals') }}</span>
              <strong :class="{ 'text-red': report.overdue > 0 }">{{ report.overdue }}</strong>
            </div>
          </div>

          <h3 class="rb-section-title">
            <i class="fas fa-calendar-day" aria-hidden="true"></i> {{ $t('reportBrowser.byArrivalDay') }}
          </h3>
          <div class="table-scroll">
          <table class="rb-table">
            <thead>
              <tr>
                <th>{{ $t('reportBrowser.date') }}</th>
                <th class="num">{{ $t('reportBrowser.expected') }}</th>
                <th class="num">{{ $t('reportBrowser.arrivals') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(day, i) in report.by_date" :key="'d' + i">
                <td>{{ prettyDate(day.date) }}</td>
                <td class="num">{{ day.expected }}</td>
                <td class="num">{{ day.rows.filter((r) => r.arrived).length }}</td>
              </tr>
              <tr v-if="!report.by_date?.length">
                <td colspan="3" class="rb-empty">{{ $t('reportBrowser.noRows') }}</td>
              </tr>
            </tbody>
          </table>
          </div>

          <h3 class="rb-section-title">
            <i class="fas fa-door-open" aria-hidden="true"></i> {{ $t('reportBrowser.arrivalDetails') }}
          </h3>
          <div class="table-scroll">
          <table class="rb-table rb-table-wide">
            <thead>
              <tr>
                <th>{{ $t('reportBrowser.arrival') }}</th>
                <th>{{ $t('reportBrowser.departure') }}</th>
                <th>{{ $t('reportBrowser.guestName') }}</th>
                <th>{{ $t('reportBrowser.room') }}</th>
                <th class="num">{{ $t('reportBrowser.pax') }}</th>
                <th>{{ $t('reportBrowser.resNo') }}</th>
                <th>{{ $t('reportBrowser.status') }}</th>
                <th class="num">{{ $t('reportBrowser.balance') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(r, i) in report.rows"
                :key="'r' + i"
                :class="{ 'row-overdue': r.overdue, 'row-arrived': r.arrived }"
              >
                <td>{{ prettyDate(r.check_in_date) }}</td>
                <td>{{ prettyDate(r.check_out_date) }}</td>
                <td>{{ r.guest_name }}<span v-if="r.company_name" class="cap"> · {{ r.company_name }}</span></td>
                <td>{{ r.room }}<span v-if="r.room_type" class="cap"> · {{ humanizeValue(r.room_type) }}</span></td>
                <td class="num">{{ r.pax }}</td>
                <td>{{ displayBookingReference(r.booking_reference) }}</td>
                <td>
                  <span v-if="r.overdue" class="rb-badge rb-badge-red">{{ $t('reportBrowser.overdue') }}</span>
                  <span v-else-if="r.arrived" class="rb-badge rb-badge-green">{{ $t('reportBrowser.arrived') }}</span>
                  <span v-else class="rb-badge">{{ $t('reportBrowser.expected') }}</span>
                </td>
                <td class="num">{{ money(r.balance) }}</td>
              </tr>
              <tr v-if="!report.rows?.length">
                <td colspan="8" class="rb-empty">{{ $t('reportBrowser.noRows') }}</td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>
      </template>

      <template v-else-if="report && activeReport === 'room-status'">
        <div class="rb-report-card">
          <div class="rb-report-head">
            <h2>{{ activeLabel }}</h2>
          </div>

          <p class="rb-count">{{ $t('reportBrowser.totalRooms', { count: report.total || 0 }) }}</p>

          <h3 class="rb-section-title">
            <i class="fas fa-door-open" aria-hidden="true"></i> {{ $t('reportBrowser.byStatus') }}
          </h3>
          <div class="table-scroll">
          <table class="rb-table rb-table-wide">
            <thead>
              <tr>
                <th>{{ $t('reportBrowser.status') }}</th>
                <th class="num">{{ $t('reportBrowser.countRooms') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(count, statusKey) in report.by_status" :key="statusKey">
                <td class="capitalize">{{ statusLabel(statusKey) }}</td>
                <td class="num">{{ formatNumber(count) }}</td>
              </tr>
              <tr v-if="!Object.keys(report.by_status || {}).length">
                <td colspan="2" class="rb-empty">{{ $t('reportBrowser.noRows') }}</td>
              </tr>
            </tbody>
          </table>
          </div>

          <h3 class="rb-section-title">
            <i class="fas fa-bed" aria-hidden="true"></i> {{ $t('reportBrowser.byRoomType') }}
          </h3>
          <div class="table-scroll">
          <table class="rb-table rb-table-wide">
            <thead>
              <tr>
                <th>{{ $t('reportBrowser.roomType') }}</th>
                <th class="num">{{ $t('reportBrowser.countRooms') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(count, type) in report.by_type" :key="type">
                <td>{{ humanizeValue(type) }}</td>
                <td class="num">{{ formatNumber(count) }}</td>
              </tr>
              <tr v-if="!Object.keys(report.by_type || {}).length">
                <td colspan="2" class="rb-empty">{{ $t('reportBrowser.noRows') }}</td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>
      </template>

      <template v-else-if="report && activeReport === 'occupancy'">
        <div class="rb-report-card">
          <div class="rb-report-head">
            <h2>{{ activeLabel }}</h2>
            <span class="rb-date">{{ prettyDate(filterValues.from) }} → {{ prettyDate(filterValues.to) }}</span>
          </div>

          <p class="rb-count">{{ $t('reportBrowser.totalDays', { count: report.occupancy.length || 0 }) }}</p>

          <div class="table-scroll">
          <table class="rb-table rb-table-wide">
            <thead>
              <tr>
                <th>{{ $t('reportBrowser.date') }}</th>
                <th class="num">{{ $t('reportBrowser.occupiedRooms') }}</th>
                <th class="num">{{ $t('reportBrowser.occupancyRate') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(day, i) in report.occupancy" :key="i">
                <td>{{ prettyDate(day.date) }}</td>
                <td class="num">{{ day.occupied_rooms }}</td>
                <td class="num">{{ day.occupancy_rate }}%</td>
              </tr>
              <tr v-if="!report.occupancy.length">
                <td colspan="3" class="rb-empty">{{ $t('reportBrowser.noRows') }}</td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>
      </template>
    </template>

    <!-- ══ Generic wired engine report (served by GET /reports/wired/{key}) ══ -->
    <template v-else-if="engine">
      <div v-if="loading" class="rb-loading">
        <i class="fas fa-spinner fa-spin" aria-hidden="true"></i> {{ $t('reportBrowser.loading') }}
      </div>
      <div v-else-if="error" class="rb-error">{{ error }}</div>

      <template v-else>
        <div class="rb-report-card">
          <div class="rb-report-head">
            <h2>{{ activeLabel }}</h2>
            <button
              v-if="engine.columns?.length"
              type="button"
              class="rb-chart-toggle"
              :aria-pressed="showEngineCharts"
              @click="showEngineCharts = !showEngineCharts"
            >
              <i class="fas fa-chart-bar" aria-hidden="true"></i>
              {{ showEngineCharts ? $t('reportBrowser.chartsHide') : $t('reportBrowser.chartsShow') }}
            </button>
          </div>

          <p v-if="engine.legend" class="rb-legend">
            <i class="fas fa-circle-info" aria-hidden="true"></i> {{ engine.legend }}
          </p>

          <ReportCharts
            v-if="showEngineCharts"
            :columns="engine.columns"
            :rows="engine.rows"
            :format-money="money"
          />

          <div v-if="engine.summary?.length" class="rb-kpi-grid">
            <div v-for="(kpi, i) in engine.summary" :key="i" class="rb-kpi">
              <span class="rb-kpi-value">{{ engineSummaryValue(kpi.value, kpi.key) }}</span>
              <span class="rb-kpi-label">{{ kpi.label }}</span>
            </div>
          </div>

          <div v-if="engine.columns?.length" class="table-scroll">
            <table class="rb-table">
              <thead>
                <tr>
                  <th v-for="col in engine.columns" :key="col.key">{{ engineColumnLabel(col.key, col.label) }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, i) in engine.rows" :key="i">
                  <td
                    v-for="col in engine.columns"
                    :key="col.key"
                    :class="{ num: col.format === 'money' || col.format === 'pct' }"
                  >
                    {{ formatEngineCell(row[col.key], col.key, col.format) }}
                  </td>
                </tr>
                <tr v-if="!engine.rows.length">
                  <td :colspan="engine.columns.length" class="rb-empty">{{ $t('reportBrowser.noRows') }}</td>
                </tr>
              </tbody>
              <tfoot v-if="engine.totals?.length">
                <tr>
                  <td v-for="col in engine.columns" :key="col.key">
                    <template v-if="engineTotalFor(col.key, col.format) && engineTotalFor(col.key, col.format).value !== null">
                      <span v-if="engineTotalFor(col.key, col.format).label" class="rb-total-label">{{ engineTotalFor(col.key, col.format).label }}: </span>
                      <strong>{{ engineTotalFor(col.key, col.format).value }}</strong>
                    </template>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </template>
    </template>

    <!-- ══ Placeholder for reports not yet wired to data ══ -->
    <template v-else>
      <div class="rb-placeholder">
        <i class="fas fa-file-lines rb-placeholder-icon" aria-hidden="true"></i>
        <h3>{{ activeLabel }}</h3>
        <p>{{ $t('reportBrowser.notWired') }}</p>
      </div>
    </template>

    <!-- ══ Help Guide (shown for every report) ══ -->
    <details class="rb-help" :open="helpOpen">
      <summary @click="helpOpen = !helpOpen">
        <i class="fas fa-circle-question" aria-hidden="true"></i>
        {{ $t('reportBrowser.helpGuide') }}
      </summary>
      <div class="rb-help-body">
        <p>{{ activeConfig?.helpIntro || $t('reportBrowser.helpGeneric') }}</p>

    <ConfirmModal
      :show="showCloseModal"
      :title="$t('nightAudit.closeDay')"
      :body="$t('nightAudit.closeConfirm')"
      :busy="saving"
      @confirm="confirmCloseDay"
      @cancel="showCloseModal = false"
    />
    <ConfirmModal
      :show="printChartPrompt"
      :title="$t('reportBrowser.printChartsTitle')"
      :body="$t('reportBrowser.printChartsBody')"
      :confirm-label="$t('reportBrowser.printWithCharts')"
      :cancel-label="$t('reportBrowser.printWithoutCharts')"
      @confirm="resolvePrintChoice(true)"
      @cancel="resolvePrintChoice(false)"
    />

        <h4 v-if="activeConfig?.compare?.length"><i class="fas fa-diagram-project"></i> {{ $t('reportBrowser.howCompare') }}</h4>
        <ul v-if="activeConfig?.compare?.length">
          <li v-for="(tip, i) in activeConfig.compare" :key="i">{{ tip }}</li>
        </ul>

        <h4 v-if="activeConfig?.columns?.length"><i class="fas fa-table-list"></i> {{ $t('reportBrowser.columnExplanation') }}</h4>
        <div class="table-scroll">
        <table v-if="activeConfig?.columns?.length" class="rb-help-table">
          <tbody>
            <tr v-for="c in activeConfig.columns" :key="c.column">
              <td>{{ c.column }}</td>
              <td>{{ c.desc }}</td>
            </tr>
          </tbody>
        </table>
        </div>
      </div>
    </details>

    <div class="print-foot">
      <span>{{ reportHotel }}</span>
      <span>·</span>
      <span>{{ activeLabel }}</span>
      <span v-if="printPeriod">·</span>
      <span v-if="printPeriod">{{ printPeriod }}</span>
      <span>·</span>
      <span>{{ $t('staffDashboard.printedOn', { at: printedAt }) }}</span>
    </div>
  </ReportBrowserLayout>

  <!-- ══ Print-only Night Audit document ══
       Hidden on screen; the browser print build strips every piece of app
       chrome and renders this structured sheet on A4 landscape. -->
  <div v-if="activeReport === 'night-audit' && report && report.sheet" class="na-sheet-wrap">
    <NightAuditSheet
      :sheet="report.sheet"
      variant="print"
      :hotel-name="reportHotel"
      :logo-url="reportLogo"
      :title="activeLabel"
      :date-label="prettyDate(filterValues.businessDate || todayIso())"
      :printed-on="printedAt"
      :printed-by="userName"
      :closed="report.closed"
    />
  </div>
</template>

<script setup>
import { ref, computed, reactive, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import ReportBrowserLayout from '@/components/reports/ReportBrowserLayout.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import ReportCharts from '@/components/reports/ReportCharts.vue'
import NightAuditSheet from '@/components/reports/NightAuditSheet.vue'
import { useAuthStore } from '@/stores/auth'
import { useWorkingDateStore } from '@/stores/workingDate'
import { currencyCode } from '@/utils/currency'
import { displayBookingReference } from '@/utils/bookingReference'
import { formatNumber, humanizeValue, isIdentifierKey } from '@/utils/numbers'
import { nightAuditApi, guestReportApi, reportApi, hotelSettingsApi } from '@/api'
import { exportCSV } from '@/utils/export'
import { usePrintSettingsStore } from '@/stores/printSettings'
import { printHtmlSilently } from '@/utils/reportPrint'

const { t, te } = useI18n()
const authStore = useAuthStore()
const workingDateStore = useWorkingDateStore()
const printStore = usePrintSettingsStore()

/* ── Report catalogue (matches the reference screenshot tree) ── */
const categories = [
  {
    key: 'reservation',
    label: 'reportBrowser.catReservation',
    icon: 'fas fa-calendar-check',
    reports: [
      { key: 'arrival-list', label: 'reportBrowser.rArrivalList' },
      { key: 'cancelled-reservations', label: 'reportBrowser.rCancelled' },
      { key: 'country-wise-statistics', label: 'reportBrowser.rCountryWise' },
      { key: 'departure-list', label: 'reportBrowser.rDepartureList' },
      { key: 'no-show-reservations', label: 'reportBrowser.rNoShow' },
      { key: 'release-reservation', label: 'reportBrowser.rReleaseReservation' },
      { key: 'reservation-activity', label: 'reportBrowser.rReservationActivity' },
      { key: 'void-reservation', label: 'reportBrowser.rVoid' },
    ],
  },
  {
    key: 'front-office',
    label: 'reportBrowser.catFrontOffice',
    icon: 'fas fa-bell-concierge',
    reports: [
      { key: 'guest-checked-in', label: 'reportBrowser.rGuestIn' },
      { key: 'guest-checked-out', label: 'reportBrowser.rGuestOut' },
      { key: 'guest-list', label: 'reportBrowser.rGuestList' },
      { key: 'guest-message', label: 'reportBrowser.rGuestMessage' },
      { key: 'inclusion', label: 'reportBrowser.rInclusion' },
      { key: 'inventory-by-room-type', label: 'reportBrowser.rInvByRoomType' },
      { key: 'invoice-breakdown', label: 'reportBrowser.rInvoiceBreakdown' },
      { key: 'night-audit', label: 'reportBrowser.rNightAudit' },
      { key: 'pickup-dropoff', label: 'reportBrowser.rPickupDropoff' },
      { key: 'room-availability', label: 'reportBrowser.rRoomAvailability' },
      { key: 'room-status', label: 'reportBrowser.rRoomStatus' },
      { key: 'task-list', label: 'reportBrowser.rTaskList' },
    ],
  },
  {
    key: 'back-office',
    label: 'reportBrowser.catBackOffice',
    icon: 'fas fa-vault',
    reports: [
      { key: 'advance-deposit-ledger', label: 'reportBrowser.rAdvanceDeposit' },
      { key: 'ageing-debtors-detail', label: 'reportBrowser.rAgeingDetail' },
      { key: 'ageing-debtors-summary', label: 'reportBrowser.rAgeingSummary' },
      { key: 'cashier-sales', label: 'reportBrowser.rCashierSales' },
      { key: 'city-ledger-detail', label: 'reportBrowser.rCityLedgerDetail' },
      { key: 'city-ledger-summary', label: 'reportBrowser.rCityLedgerSummary' },
      { key: 'complementary-room', label: 'reportBrowser.rComplementary' },
      { key: 'credit-card-process', label: 'reportBrowser.rCreditCard' },
      { key: 'daily-extra-charge', label: 'reportBrowser.rDailyExtraCharge' },
      { key: 'daily-receipt-detail', label: 'reportBrowser.rDailyReceiptDetail' },
      { key: 'daily-receipt-summary', label: 'reportBrowser.rDailyReceiptSummary' },
      { key: 'daily-refund', label: 'reportBrowser.rDailyRefund' },
      { key: 'daily-revenue', label: 'reportBrowser.rDailyRevenue' },
      { key: 'detail-discount', label: 'reportBrowser.rDetailDiscount' },
      { key: 'detail-revenue', label: 'reportBrowser.rDetailRevenue' },
      { key: 'expense-voucher', label: 'reportBrowser.rExpenseVoucher' },
      { key: 'folio-list', label: 'reportBrowser.rFolioList' },
      { key: 'guest-ledger', label: 'reportBrowser.rGuestLedger' },
      { key: 'house-status', label: 'reportBrowser.rHouseStatus' },
      { key: 'housekeeping-summary', label: 'reportBrowser.rHousekeepingSummary' },
      { key: 'maintenance-block', label: 'reportBrowser.rMaintenanceBlock' },
      { key: 'manager-report', label: 'reportBrowser.rManagerReport' },
      { key: 'meal-plan', label: 'reportBrowser.rMealPlan' },
      { key: 'meal-planner', label: 'reportBrowser.rMealPlanner' },
      { key: 'owner-statement', label: 'reportBrowser.rOwnerStatement' },
      { key: 'rate-card', label: 'reportBrowser.rRateCard' },
      { key: 'revenue-by-rate-type', label: 'reportBrowser.rRevenueRateType' },
      { key: 'revenue-by-room-type', label: 'reportBrowser.rRevenueRoomType' },
      { key: 'room-typewise-daily-revenue', label: 'reportBrowser.rRoomTypewiseDaily' },
      { key: 'transaction-detail', label: 'reportBrowser.rTransactionDetail' },
      { key: 'travel-agent-commission-detail', label: 'reportBrowser.rTravelAgentDetail' },
      { key: 'travel-agent-commission-summary', label: 'reportBrowser.rTravelAgentSummary' },
      { key: 'weekly-manager', label: 'reportBrowser.rWeeklyManager' },
      { key: 'weekly-meal-plan', label: 'reportBrowser.rWeeklyMealPlan' },
      { key: 'work-order-list', label: 'reportBrowser.rWorkOrderList' },
    ],
  },
  {
    key: 'audit',
    label: 'reportBrowser.catAudit',
    icon: 'fas fa-shield-halved',
    reports: [
      { key: 'audit-trails', label: 'reportBrowser.rAuditTrails' },
      { key: 'ip-report', label: 'reportBrowser.rIpReport' },
      { key: 'keycard-activities', label: 'reportBrowser.rKeycard' },
      { key: 'void-charge', label: 'reportBrowser.rVoidCharge' },
      { key: 'void-payment', label: 'reportBrowser.rVoidPayment' },
      { key: 'void-transaction', label: 'reportBrowser.rVoidTransaction' },
    ],
  },
  {
    key: 'statistical',
    label: 'reportBrowser.catStatistical',
    icon: 'fas fa-chart-pie',
    reports: [
      { key: 'business-analysis', label: 'reportBrowser.rBusinessAnalysis' },
      { key: 'contribution-analysis', label: 'reportBrowser.rContributionAnalysis' },
      { key: 'monthly-country-pax', label: 'reportBrowser.rMonthlyCountryPax' },
      { key: 'monthly-revenue-stream', label: 'reportBrowser.rMonthlyRevenueStream' },
      { key: 'occupancy', label: 'reportBrowser.rOccupancy' },
      { key: 'monthly-room-tax', label: 'reportBrowser.rMonthlyRoomTax' },
      { key: 'monthly-statistics', label: 'reportBrowser.rMonthlyStatistics' },
      { key: 'monthly-summary', label: 'reportBrowser.rMonthlySummary' },
      { key: 'room-sale-statistics', label: 'reportBrowser.rRoomSaleStatistics' },
      { key: 'room-statistics', label: 'reportBrowser.rRoomStatistics' },
      { key: 'rooms-on-books', label: 'reportBrowser.rRoomsOnBooks' },
      { key: 'yearly-statistics', label: 'reportBrowser.rYearlyStatistics' },
      { key: 'booking-source-statistics', label: 'reportBrowser.rBookingSource' },
      { key: 'mobile-desktop-statistics', label: 'reportBrowser.rMobileDesktop' },
      { key: 'ota-monthly-breakdown', label: 'reportBrowser.rOtaMonthly' },
      { key: 'performance-analysis', label: 'reportBrowser.rPerformanceAnalysis' },
      { key: 'revenue-analysis', label: 'reportBrowser.rRevenueAnalysis' },
      { key: 'sourcewise-revenue', label: 'reportBrowser.rSourcewiseRevenue' },
    ],
  },
  {
    key: 'graphs',
    label: 'reportBrowser.catGraphs',
    icon: 'fas fa-chart-column',
    reports: [{ key: 'graphs-and-charts', label: 'reportBrowser.rGraphsCharts' }],
  },
]

const allReports = categories.flatMap((c) => c.reports.map((r) => ({ ...r, category: c.key })))

const activeReport = ref('night-audit')

const activeConfig = computed(() => REPORTS[activeReport.value] || null)

const activeFields = computed(() => activeConfig.value?.fields || [])

const activeLabel = computed(() => {
  const found = allReports.find((r) => r.key === activeReport.value)
  return found ? t(found.label) : activeReport.value
})

/* ── Per-report UI configuration ──
   fields: filter inputs rendered in the toolbar.
   dateKey: which field carries the "as on" date, for the report header. */
const templateName = ref('default')
const helpOpen = ref(true)

const filterValues = reactive({})

/* Human period label for the print header, per report semantics:
   single dateKey → that date; from+to range → "from → to"; else → blank. */
const printPeriod = computed(() => {
  const cfg = activeConfig.value
  const v = filterValues
  const dk = cfg?.dateKey
  if (dk) {
    if (dk === 'from' && v.from && v.to) return `${prettyDate(v.from)} → ${prettyDate(v.to)}`
    if (v[dk]) return prettyDate(v[dk])
  }
  if (v.from && v.to) return `${prettyDate(v.from)} → ${prettyDate(v.to)}`
  if (v.businessDate) return prettyDate(v.businessDate)
  if (v.stayDate) return prettyDate(v.stayDate)
  return ''
})

const REPORTS = {
  'night-audit': {
    wired: true,
    dateKey: 'businessDate',
    fields: [
      { key: 'businessDate', label: t('reportBrowser.asOnDate'), type: 'date' },
      {
        key: 'currency',
        label: t('reportBrowser.currency'),
        type: 'select',
        options: [
          { value: 'TZS', label: 'TSh' },
          { value: 'USD', label: 'USD' },
          { value: 'EUR', label: 'EUR' },
        ],
      },
    ],
    helpIntro: t('reportBrowser.nightAuditHelp1'),
    compare: [t('reportBrowser.nightAuditHelp2'), t('reportBrowser.nightAuditHelp3')],
    columns: [
      { column: t('nightAudit.rooms'), desc: t('reportBrowser.colRooms') },
      { column: t('nightAudit.fnb'), desc: t('reportBrowser.colFnb') },
      { column: t('nightAudit.laundry'), desc: t('reportBrowser.colLaundry') },
      { column: t('nightAudit.funGames'), desc: t('reportBrowser.colFunGames') },
    ],
  },
  'guest-list': {
    wired: true,
    dateKey: 'stayDate',
    fields: [
      { key: 'stayDate', label: t('reportBrowser.stayDate'), type: 'date' },
      {
        key: 'reservationStatus',
        label: t('reportBrowser.reservationStatus'),
        type: 'select',
        required: false,
        allLabel: t('reportBrowser.select'),
        options: [
          { value: 'reserved', label: t('reportBrowser.statusReserved') },
          { value: 'checked_in', label: t('reportBrowser.statusCheckedIn') },
          { value: 'checked_out', label: t('reportBrowser.statusCheckedOut') },
          { value: 'cancelled', label: t('reportBrowser.statusCancelled') },
          { value: 'no_show', label: t('reportBrowser.statusNoShow') },
        ],
      },
    ],
    helpIntro: t('reportBrowser.guestListHelp1'),
    compare: [t('reportBrowser.guestListHelp2'), t('reportBrowser.guestListHelp3'), t('reportBrowser.guestListHelp4')],
    columns: [
      { column: t('reportBrowser.guestName'), desc: t('reportBrowser.colGuestName') },
      { column: t('reportBrowser.room'), desc: t('reportBrowser.colRoom') },
      { column: t('reportBrowser.arrival'), desc: t('reportBrowser.colArrival') },
      { column: t('reportBrowser.departure'), desc: t('reportBrowser.colDeparture') },
      { column: t('reportBrowser.pax'), desc: t('reportBrowser.colPax') },
    ],
  },
  'guest-checked-in': {
    fields: [
      { key: 'from', label: t('reportBrowser.checkedInFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'roomType', label: t('reportBrowser.roomType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'rateType', label: t('reportBrowser.rateType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.guestInHelp1'),
    compare: [t('reportBrowser.guestInHelp2'), t('reportBrowser.guestInHelp3')],
    columns: [
      { column: t('reportBrowser.guestName'), desc: t('reportBrowser.colGuestName') },
      { column: t('reportBrowser.room'), desc: t('reportBrowser.colRoom') },
      { column: t('reportBrowser.arrival'), desc: t('reportBrowser.colArrival') },
      { column: t('reportBrowser.pax'), desc: t('reportBrowser.colPax') },
    ],
  },
  'guest-checked-out': {
    fields: [
      { key: 'from', label: t('reportBrowser.checkedOutFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'bookingWise', label: t('reportBrowser.bookingWise'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.guestOutHelp1'),
    compare: [t('reportBrowser.guestOutHelp2'), t('reportBrowser.guestOutHelp3')],
    columns: [
      { column: t('reportBrowser.guestName'), desc: t('reportBrowser.colGuestName') },
      { column: t('reportBrowser.room'), desc: t('reportBrowser.colRoom') },
      { column: t('reportBrowser.departure'), desc: t('reportBrowser.colDeparture') },
      { column: t('reportBrowser.balance'), desc: t('reportBrowser.colBalance') },
    ],
  },
  'departure-list': {
    fields: [
      { key: 'from', label: t('reportBrowser.departure'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'reservationType', label: t('reportBrowser.reservationType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'user', label: t('reportBrowser.user'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'roomType', label: t('reportBrowser.roomType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'rateType', label: t('reportBrowser.rateType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'rateFrom', label: t('reportBrowser.rateFrom'), type: 'text', placeholder: t('reportBrowser.rateFromPh') },
      { key: 'rateTo', label: t('reportBrowser.rateTo'), type: 'text', placeholder: t('reportBrowser.rateToPh') },
      { key: 'marketSegment', label: t('reportBrowser.marketSegment'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'travelAgent', label: t('reportBrowser.travelAgent'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'businessSource', label: t('reportBrowser.businessSource'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'company', label: t('reportBrowser.company'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.departureListHelp1'),
    columns: [
      { column: t('reportBrowser.guestName'), desc: t('reportBrowser.colDepartureGuest') },
      { column: t('reportBrowser.room'), desc: t('reportBrowser.colDepartureRoom') },
      { column: t('reportBrowser.user'), desc: t('reportBrowser.colUser') },
    ],
  },
  'audit-trails': {
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'user', label: t('reportBrowser.user'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'operation', label: t('reportBrowser.operation'), type: 'select', allLabel: t('reportBrowser.operationAll'), options: [] },
    ],
    helpIntro: t('reportBrowser.auditTrailsHelp1'),
  },
  'daily-revenue': {
    fields: [
      { key: 'postingDate', label: t('reportBrowser.asOnDate'), type: 'date' },
      { key: 'revenueAccount', label: t('reportBrowser.dailyRevenueBy'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.dailyRevenueHelp1'),
    compare: [t('reportBrowser.dailyRevenueHelp2'), t('reportBrowser.dailyRevenueHelp3')],
    columns: [
      { column: t('reportBrowser.guestName'), desc: t('reportBrowser.colGuestName') },
      { column: t('reportBrowser.room'), desc: t('reportBrowser.colRoom') },
      { column: t('reportBrowser.rateType'), desc: t('reportBrowser.colRateType') },
      { column: t('reportBrowser.roomCharges'), desc: t('reportBrowser.colRoomCharges') },
    ],
  },
  'ip-report': {
    fields: [
      { key: 'from', label: t('reportBrowser.openedFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'user', label: t('reportBrowser.openedBy'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.ipReportHelp1'),
  },

  /* ── Reservation reports ── */
  'arrival-list': {
    wired: true,
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.arrival'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'company', label: t('reportBrowser.company'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'roomType', label: t('reportBrowser.roomType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'rateType', label: t('reportBrowser.rateType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'businessSource', label: t('reportBrowser.businessSource'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'rateFrom', label: t('reportBrowser.rateFrom'), type: 'text', placeholder: t('reportBrowser.rateFromPh') },
      { key: 'rateTo', label: t('reportBrowser.rateTo'), type: 'text', placeholder: t('reportBrowser.rateToPh') },
      { key: 'user', label: t('reportBrowser.user'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.arrivalListHelp1'),
    columns: [
      { column: t('reportBrowser.guestName'), desc: t('reportBrowser.colGuestName') },
      { column: t('reportBrowser.room'), desc: t('reportBrowser.colRoom') },
      { column: t('reportBrowser.arrival'), desc: t('reportBrowser.colArrival') },
      { column: t('reportBrowser.pax'), desc: t('reportBrowser.colPax') },
    ],
  },
  'cancelled-reservations': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.cancelledFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'roomType', label: t('reportBrowser.roomType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'rateType', label: t('reportBrowser.rateType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'cancelledBy', label: t('reportBrowser.cancelledBy'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'businessSource', label: t('reportBrowser.businessSource'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'travelAgent', label: t('reportBrowser.travelAgent'), type: 'select', allLabel: t('reportBrowser.travelAgentAll'), options: [] },
    ],
    helpIntro: t('reportBrowser.cancelledHelp1'),
    columns: [
      { column: t('reportBrowser.resNo'), desc: t('reportBrowser.colResNo') },
      { column: t('reportBrowser.guestName'), desc: t('reportBrowser.colGuestName') },
      { column: t('reportBrowser.room'), desc: t('reportBrowser.colRoom') },
      { column: t('reportBrowser.arrival'), desc: t('reportBrowser.colArrival') },
    ],
  },
  'country-wise-statistics': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.arrival'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'country', label: t('reportBrowser.country'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.countryWiseHelp1'),
  },
  'no-show-reservations': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.noShowFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.noShowHelp1'),
    columns: [
      { column: t('reportBrowser.resNo'), desc: t('reportBrowser.colResNo') },
      { column: t('reportBrowser.guestName'), desc: t('reportBrowser.colGuestName') },
      { column: t('reportBrowser.arrival'), desc: t('reportBrowser.colArrival') },
    ],
  },
  'release-reservation': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'user', label: t('reportBrowser.user'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.releaseHelp1'),
  },
  'reservation-activity': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'user', label: t('reportBrowser.user'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.reservationActivityHelp1'),
  },

  /* ── Front Office reports ── */
  'room-availability': {
    dateKey: 'stayDate',
    fields: [
      { key: 'stayDate', label: t('reportBrowser.stayDateFrom'), type: 'date' },
      { key: 'roomType', label: t('reportBrowser.roomType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    note: t('reportBrowser.roomAvailabilityNote'),
    helpIntro: t('reportBrowser.roomAvailabilityHelp1'),
  },
  'room-status': {
    wired: true,
    dateKey: 'businessDate',
    fields: [{ key: 'businessDate', label: t('reportBrowser.asOnDate'), type: 'date' }],
    helpIntro: t('reportBrowser.roomStatusHelp1'),
  },
  'task-list': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.dueDate'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'taskFor', label: t('reportBrowser.taskFor'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'alert', label: t('reportBrowser.alert'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'status', label: t('reportBrowser.status'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.taskListHelp1'),
  },
  'inclusion': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.inclusionDate'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'extraCharge', label: t('reportBrowser.extraCharge'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.inclusionHelp1'),
  },
  'inventory-by-room-type': {
    dateKey: 'businessDate',
    fields: [
      { key: 'businessDate', label: t('reportBrowser.date'), type: 'date' },
      { key: 'roomType', label: t('reportBrowser.roomType'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.inventoryByRoomTypeHelp1'),
  },
  'invoice-breakdown': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.invoiceBreakdownHelp1'),
  },
  'guest-message': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'user', label: t('reportBrowser.user'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.guestMessageHelp1'),
  },
  'pickup-dropoff': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.pickupFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.pickupHelp1'),
  },

  /* ── Audit reports ── */
  'keycard-activities': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.stayDate'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.keycardHelp1'),
  },
  'void-charge': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.voidFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'voidBy', label: t('reportBrowser.voidBy'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'charge', label: t('reportBrowser.charge'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.voidChargeHelp1'),
  },
  'void-payment': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.voidFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'voidBy', label: t('reportBrowser.voidBy'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.voidPaymentHelp1'),
  },
  'void-transaction': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.voidFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'voidBy', label: t('reportBrowser.voidBy'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.voidTransactionHelp1'),
  },
  'void-reservation': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.voidFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'voidBy', label: t('reportBrowser.voidBy'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.voidReservationHelp1'),
  },

  /* ── Statistical reports ── */
  'monthly-statistics': {
    fields: [
      { key: 'month', label: t('reportBrowser.month'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'year', label: t('reportBrowser.year'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.monthlyStatsHelp1'),
  },
  'monthly-summary': {
    fields: [
      { key: 'month', label: t('reportBrowser.month'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'year', label: t('reportBrowser.year'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'by', label: t('reportBrowser.by'), type: 'select', allLabel: t('reportBrowser.businessSource'), options: [] },
    ],
    helpIntro: t('reportBrowser.monthlySummaryHelp1'),
  },
  'business-analysis': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.arrivalDateFrom'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
      { key: 'by', label: t('reportBrowser.by'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.businessAnalysisHelp1'),
  },
  'monthly-country-pax': {
    fields: [
      { key: 'month', label: t('reportBrowser.month'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'year', label: t('reportBrowser.year'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'by', label: t('reportBrowser.by'), type: 'select', allLabel: t('reportBrowser.countryWise'), options: [] },
    ],
    helpIntro: t('reportBrowser.monthlyCountryPaxHelp1'),
  },
  'monthly-revenue-stream': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.monthlyRevenueStreamHelp1'),
  },
  'mobile-desktop-statistics': {
    fields: [
      { key: 'month', label: t('reportBrowser.month'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'year', label: t('reportBrowser.year'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.mobileDesktopHelp1'),
  },
  'sourcewise-revenue': {
    fields: [
      { key: 'from', label: t('reportBrowser.fromDate'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.sourcewiseHelp1'),
  },
  'yearly-statistics': {
    fields: [
      { key: 'year', label: t('reportBrowser.selectYear'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.yearlyHelp1'),
  },
  'rooms-on-books': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.roomsOnBooksHelp1'),
  },
  'occupancy': {
    wired: true,
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.occupancyHelp1'),
    compare: [t('reportBrowser.occupancyHelp2')],
    columns: [
      { column: t('reportBrowser.date'), desc: t('reportBrowser.colDate') },
      { column: t('reportBrowser.occupiedRooms'), desc: t('reportBrowser.colOccupied') },
      { column: t('reportBrowser.occupancyRate'), desc: t('reportBrowser.colOccupancyRate') },
    ],
  },
  'room-statistics': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.roomStatisticsHelp1'),
  },
  'room-sale-statistics': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.roomSaleHelp1'),
  },
  'contribution-analysis': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.contributionHelp1'),
  },
  'monthly-room-tax': {
    fields: [
      { key: 'month', label: t('reportBrowser.month'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'year', label: t('reportBrowser.year'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.monthlyRoomTaxHelp1'),
  },
  'booking-source-statistics': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.bookingSourceHelp1'),
  },
  'ota-monthly-breakdown': {
    fields: [
      { key: 'month', label: t('reportBrowser.month'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
      { key: 'year', label: t('reportBrowser.year'), type: 'select', allLabel: t('reportBrowser.select'), options: [] },
    ],
    helpIntro: t('reportBrowser.otaHelp1'),
  },
  'performance-analysis': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.performanceHelp1'),
  },
  'revenue-analysis': {
    dateKey: 'from',
    fields: [
      { key: 'from', label: t('reportBrowser.from'), type: 'date' },
      { key: 'to', label: t('reportBrowser.to'), type: 'date' },
    ],
    helpIntro: t('reportBrowser.revenueAnalysisHelp1'),
  },

  /* ── Back Office reports (misc, date-range based) ── */
  'advance-deposit-ledger': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'ageing-debtors-detail': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'ageing-debtors-summary': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'cashier-sales': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }, { key: 'user', label: t('reportBrowser.user'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'city-ledger-detail': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'city-ledger-summary': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'complementary-room': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'daily-receipt-detail': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.receiptFrom'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }, { key: 'receivedBy', label: t('reportBrowser.receivedBy'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }, { key: 'paymentMethod', label: t('reportBrowser.paymentMethod'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }, { key: 'currency', label: t('reportBrowser.currency'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }, { key: 'paymentFor', label: t('reportBrowser.paymentFor'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }], helpIntro: t('reportBrowser.dailyReceiptHelp1') },
  'daily-receipt-summary': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.paymentFrom'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }, { key: 'user', label: t('reportBrowser.user'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }, { key: 'paymentFor', label: t('reportBrowser.paymentFor'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }], helpIntro: t('reportBrowser.dailyReceiptHelp1') },
  'daily-refund': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'detail-discount': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'detail-revenue': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'expense-voucher': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'folio-list': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'guest-ledger': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'housekeeping-summary': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'house-status': { dateKey: 'businessDate', fields: [{ key: 'businessDate', label: t('reportBrowser.asOnDate'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'maintenance-block': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'manager-report': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'meal-plan': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'meal-planner': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'owner-statement': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'rate-card': { dateKey: 'businessDate', fields: [{ key: 'businessDate', label: t('reportBrowser.asOnDate'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'revenue-by-rate-type': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'revenue-by-room-type': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'room-typewise-daily-revenue': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'transaction-detail': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.transactionDetailHelp1') },
  'travel-agent-commission-detail': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'travel-agent-commission-summary': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'weekly-manager': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'weekly-meal-plan': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'work-order-list': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.backDateRangeHelp') },
  'credit-card-process': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.processFrom'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }, { key: 'type', label: t('reportBrowser.type'), type: 'select', allLabel: t('reportBrowser.typeAll'), options: [] }], helpIntro: t('reportBrowser.creditCardHelp1') },
  'daily-extra-charge': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.transactionDate'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }, { key: 'receivedBy', label: t('reportBrowser.receivedBy'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }, { key: 'extraCharge', label: t('reportBrowser.extraCharge'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }, { key: 'room', label: t('reportBrowser.room'), type: 'select', allLabel: t('reportBrowser.select'), options: [] }], helpIntro: t('reportBrowser.dailyExtraChargeHelp1') },
  'graphs-and-charts': { dateKey: 'from', fields: [{ key: 'from', label: t('reportBrowser.from'), type: 'date' }, { key: 'to', label: t('reportBrowser.to'), type: 'date' }], helpIntro: t('reportBrowser.graphsHelp1') },
}

const defaultField = { key: 'businessDate', label: t('reportBrowser.asOnDate'), type: 'date' }

function reportHasConfig(key) {
  return !!REPORTS[key]
}

/* ── State ── */
const businessDate = ref(new Date().toISOString().slice(0, 10))
const currency = ref(currencyCode(useAuthStore()))

/* ── Branding for the printable Night Audit document ── */
const reportHotel = computed(() => authStore.user?.tenant?.hotel_name || 'MRK Hotels')
const userName = computed(() => authStore.user?.full_name || '—')
const reportLogo = ref('')
const printedAt = ref('')

// Fetch the hotel logo once so the printed Night Audit sheet can show it.
async function loadReportLogo() {
  try {
    const res = await hotelSettingsApi.show()
    reportLogo.value = res?.data?.hotel?.logo_url || ''
  } catch {
    reportLogo.value = ''
  }
}
const report = ref(null)
const engine = ref(null)
const loading = ref(false)
// Charts sit above the table and can be dismissed.
const showEngineCharts = ref(true)
const saving = ref(false)
const exporting = ref(false)
const error = ref('')

// "Today" is the hotel's local calendar day, not UTC: in a timezone ahead of
// UTC the plain toISOString() slice lands on yesterday and reports would
// quietly exclude the current day. Shift by the local offset like the shared
// utils/dates.todayISO helper so the default ranges always reach today.
function browserDateIso() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function todayIso() {
  return workingDateStore.workingDate || businessDate.value || browserDateIso()
}

function daysAgoIso(days) {
  const base = new Date(`${todayIso()}T00:00:00`)
  base.setDate(base.getDate() - days)
  return new Date(base.getTime() - base.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

const money = (v) => {
  const num = Number(v || 0)
  const symbol = currency.value === 'USD' ? '$' : currency.value === 'EUR' ? '€' : 'TSh '
  return `${symbol} ${num.toLocaleString('en', { maximumFractionDigits: 2 })}`
}

function prettyDate(iso) {
  if (!iso) return '—'
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  const [y, m, d] = parts
  return `${d}/${m}/${y}`
}

function selectReport(key) {
  activeReport.value = key
  if (reportHasConfig(key)) {
    if (!(activeConfig.value?.dateKey in filterValues)) initFilters(key)
    runReport()
  }
}

function initFilters(key) {
  const cfg = REPORTS[key] || { fields: [defaultField] }
  for (const f of cfg.fields) {
    if (!(f.key in filterValues)) {
      if (f.type === 'date') filterValues[f.key] = f.key === 'from' ? daysAgoIso(30) : todayIso()
      else filterValues[f.key] = ''
    }
  }
}

function syncDateDefaultsToBusinessDate() {
  const biz = todayIso()
  businessDate.value = biz
  const cfg = activeConfig.value || { fields: [defaultField] }
  for (const f of (cfg.fields || [])) {
    if (f.type !== 'date') continue
    const current = filterValues[f.key]
    if (!current || current === browserDateIso()) {
      filterValues[f.key] = f.key === 'from' ? daysAgoIso(30) : biz
    }
  }
  if (!filterValues.businessDate || filterValues.businessDate === browserDateIso()) {
    filterValues.businessDate = biz
  }
}

function resetFilters() {
  for (const key of Object.keys(filterValues)) delete filterValues[key]
  initFilters(activeReport.value)
  runReport()
}

async function runReport() {
  initFilters(activeReport.value)
  if (activeReport.value === 'night-audit') {
    loadNightAudit()
  } else if (activeReport.value === 'guest-list') {
    loadGuestList()
  } else if (activeReport.value === 'arrival-list') {
    loadArrivalReport()
  } else if (activeReport.value === 'room-status') {
    loadRoomStatus()
  } else if (activeReport.value === 'occupancy') {
    loadOccupancy()
  } else {
    loadEngine()
  }
}

async function loadEngine() {
  loading.value = true
  error.value = ''
  engine.value = null
  try {
    const params = { ...filterValues, date: filterValues.businessDate || undefined }
    const res = await reportApi.wired(activeReport.value, params)
    engine.value = res.data.data
  } catch (err) {
    error.value = err.response?.data?.message || t('common.loadError')
  } finally {
    loading.value = false
  }
}

function engineColumnLabel(key, fallback) {
  if (te(`reportColumns.${key}`)) return t(`reportColumns.${key}`)
  if (fallback) return humanizeValue(String(fallback))
  return humanizeValue(String(key))
}

function formatEngineCell(value, key, format) {
  if (value === null || value === undefined || value === '') return '—'
  if (key === 'booking_reference') return displayBookingReference(value) || '—'
  if (format === 'money' && typeof value === 'number') return money(value)
  if (format === 'pct') return `${value}%`
  if (typeof value === 'number') return formatNumber(value, key)
  if (typeof value === 'string' && !isIdentifierKey(key)) {
    const n = Number(value)
    if (value.trim() !== '' && Number.isFinite(n) && /^-?\d+(\.\d+)?$/.test(value.trim())) return formatNumber(n, key)
  }
  if (Array.isArray(value)) return value.map((v) => humanizeValue(String(v ?? ''))).join(', ') || '—'
  if (typeof value === 'string') return humanizeValue(value)
  return String(value)
}

function engineTotalFor(key, format) {
  const total = (engine.value?.totals || []).find((t) => t.key === key)
  if (!total) return null
  return { label: total.label || null, value: formatEngineCell(total.value, key, format) }
}

function engineSummaryValue(value, key) {
  if (key === 'booking_reference') return displayBookingReference(value) || '—'
  if (typeof value === 'number') {
    if (isIdentifierKey(key)) return String(value)
    return Number.isInteger(value) ? formatNumber(value, key) : money(value)
  }
  if (typeof value === 'string' && !isIdentifierKey(key)) {
    const n = Number(value)
    if (value.trim() !== '' && Number.isFinite(n) && /^-?\d+(\.\d+)?$/.test(value.trim())) return formatNumber(n, key)
  }
  if (typeof value === 'string') return humanizeValue(value)
  return value === null || value === undefined ? '—' : humanizeValue(String(value))
}

async function loadGuestList() {
  loading.value = true
  error.value = ''
  try {
    const res = await guestReportApi.guestList({
      stay_date: filterValues.stayDate || undefined,
      status: filterValues.reservationStatus || undefined,
    })
    report.value = res.data
  } catch (err) {
    error.value = err.response?.data?.message || t('common.loadError')
  } finally {
    loading.value = false
  }
}

async function loadNightAudit() {
  loading.value = true
  error.value = ''
  try {
    const res = await nightAuditApi.report({ date: filterValues.businessDate || businessDate.value })
    report.value = res.data.report
    report.value.sheet = res.data.sheet
    report.value.closed = res.data.closed
  } catch (err) {
    error.value = err.response?.data?.message || t('common.loadError')
  } finally {
    loading.value = false
  }
}

async function loadArrivalReport() {
  loading.value = true
  error.value = ''
  try {
    const res = await reportApi.arrivals({
      from: filterValues.from || todayIso(),
      to: filterValues.to || todayIso(),
    })
    report.value = res.data
  } catch (err) {
    error.value = err.response?.data?.message || t('common.loadError')
  } finally {
    loading.value = false
  }
}

async function loadRoomStatus() {
  loading.value = true
  error.value = ''
  try {
    const res = await reportApi.roomStatus()
    report.value = res.data
  } catch (err) {
    error.value = err.response?.data?.message || t('common.loadError')
  } finally {
    loading.value = false
  }
}

async function loadOccupancy() {
  loading.value = true
  error.value = ''
  try {
    const res = await reportApi.occupancy({
      from: filterValues.from || todayIso(),
      to: filterValues.to || todayIso(),
    })
    report.value = res.data
  } catch (err) {
    error.value = err.response?.data?.message || t('common.loadError')
  } finally {
    loading.value = false
  }
}

/** Human label for a room status key, reusing the analytics status labels. */
function statusLabel(status) {
  const keys = {
    available: 'reports.statusAvailable',
    occupied: 'reports.statusOccupied',
    cleaning: 'reports.statusCleaning',
    maintenance: 'reports.statusMaintenance',
    dirty: 'reports.statusDirty',
  }
  const key = keys[status]
  return key && te(key) ? t(key) : humanizeValue(status)
}

const showCloseModal = ref(false)


async function confirmCloseDay() {
  showCloseModal.value = false
  saving.value = true
  error.value = ''
  try {
    await nightAuditApi.close({ date: filterValues.businessDate || businessDate.value })
    await loadNightAudit()
  } catch (err) {
    error.value = err.response?.data?.message || t('common.actionFailed')
  } finally {
    saving.value = false
  }
}

const printChartPrompt = ref(false)
const pendingPrintKind = ref('paper')

function hasPrintableCharts() {
  const paper = document.querySelector('.rb-paper')
  return !!paper?.querySelector('.rbc canvas')
}

function requestPrint(kind = 'paper') {
  printedAt.value = new Date().toLocaleString()
  pendingPrintKind.value = kind
  if (hasPrintableCharts()) {
    printChartPrompt.value = true
    return
  }
  runPrint(kind, true)
}

function resolvePrintChoice(includeCharts) {
  printChartPrompt.value = false
  runPrint(pendingPrintKind.value, includeCharts)
}

function buildPrintableHtml(includeCharts) {
  const paper = document.querySelector('.rb-paper')
  if (!paper || !paper.innerText.trim()) return ''
  const clone = paper.cloneNode(true)
  const srcCanvases = paper.querySelectorAll('canvas')
  const dstCanvases = clone.querySelectorAll('canvas')
  srcCanvases.forEach((canvas, i) => {
    const dst = dstCanvases[i]
    if (!dst) return
    try {
      const img = document.createElement('img')
      img.src = canvas.toDataURL('image/png')
      img.alt = canvas.getAttribute('aria-label') || 'Chart'
      const rect = canvas.getBoundingClientRect()
      img.style.width = rect.width ? `${Math.round(rect.width)}px` : '100%'
      img.style.maxWidth = '100%'
      img.style.height = 'auto'
      img.style.display = 'block'
      dst.replaceWith(img)
    } catch { /* leave canvas; window.print fallback may still show original page */ }
  })
  if (!includeCharts) clone.querySelectorAll('.rbc').forEach((n) => n.remove())
  return buildReportDocument(clone.innerHTML)
}

function runPrint(kind, includeCharts) {
  const html = buildPrintableHtml(includeCharts)
  if (!html) { error.value = t('reportBrowser.openWindowEmpty'); return }
  if (kind === 'window') {
    const win = window.open('', '_blank')
    if (!win) { error.value = t('reportBrowser.openWindowBlocked'); return }
    win.opener = null
    win.document.open()
    win.document.write(html)
    win.document.close()
    return
  }
  printHtmlSilently(html, {
    printer: printStore.resolveTillPrinter(),
    landscape: true,
  }).then((ok) => {
    if (ok) return
    const win = window.open('', '_blank')
    if (!win) { window.print(); return }
    win.opener = null
    win.document.open()
    win.document.write(html)
    win.document.close()
    win.addEventListener('afterprint', () => win.close())
    setTimeout(() => { win.focus(); win.print(); setTimeout(() => win.close(), 5000) }, 250)
  })
}

function printPaper() {
  requestPrint('paper')
}

/** Opens a clean, print-ready copy of the current report in a second window.
 *  Only the report body is copied across — never the app chrome, filter
 *  toolbar, help guide or editor controls — plus a purpose-built stylesheet,
 *  so the printed sheet shows just the report, laid out professionally. */
function openReportWindow() {
  requestPrint('window')
}

/** Escapes text from the API so it can't break the standalone report window. */
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Keeps only the report's own content: drops the screen-only brand head and
 *  help guide, and any interactive controls that belong to the editor rather
 *  than the printed document. */
function reportBodyHtml(inner) {
  const div = document.createElement('div')
  div.innerHTML = inner
  div.querySelectorAll('.print-brand, .rb-help, button, a, input, select').forEach((n) => n.remove())
  return div.innerHTML
}

/** Renders the current report as a self-contained, professionally styled
 *  A4-landscape sheet with a branded header, structured tables and a footer. */
function buildReportDocument(inner) {
  const title = activeLabel.value
  const period = printPeriod.value
  const hotel = reportHotel.value
  const logo = reportLogo.value ? `<img class="brand-logo" src="${esc(reportLogo.value)}" alt="" />` : ''
  const stamp = printedAt.value || new Date().toLocaleString()
  const by = userName.value || '—'
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm 9mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.45; color: #111; background: #fff; }
  .rpt-bar { position: sticky; top: 0; display: flex; justify-content: flex-end; gap: 8px; padding: 8px 12px; background: #eef1f6; z-index: 5; }
  .rpt-bar button { border: 1px solid #062a52; background: #062a52; color: #fff; border-radius: 5px; padding: 8px 16px; font-size: 13px; font-weight: 700; cursor: pointer; }
  .rpt-bar button:hover { background: #005eb8; }
  .sheet { padding: 4px 10px 10px; }
  .brand { display: flex; align-items: center; gap: 14px; border-bottom: 3px double #062a52; padding-bottom: 10px; margin-bottom: 14px; page-break-inside: avoid; }
  .brand .brand-logo { max-height: 54px; max-width: 130px; object-fit: contain; }
  .brand-mid { flex: 1; }
  .brand-mid .hotel { font-size: 13px; font-weight: 700; letter-spacing: .4px; color: #062a52; }
  .brand-mid h1 { margin: 2px 0; font-size: 18px; color: #062a52; text-transform: uppercase; letter-spacing: 1px; }
  .brand-mid .period { font-size: 12px; color: #444; }
  .brand-meta { font-size: 10.5px; color: #555; text-align: right; white-space: nowrap; }
  .rb-report-head h2, h2 { font-size: 14px; color: #062a52; margin: 14px 0 4px; }
  .rb-report-head .rb-date { font-size: 12px; color: #555; }
  .rb-numcols { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 14px; }
  .rb-report-row { flex: 1 1 200px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; background: #f8fafc; }
  .rb-report-row .rb-report-row-label { display: block; font-size: 10.5px; text-transform: uppercase; letter-spacing: .5px; color: #475569; }
  .rb-report-row strong { font-size: 17px; color: #062a52; }
  .text-red { color: #b91c1c; }
  .text-green { color: #15803d; }
  .rb-section-title { font-size: 12.5px; text-transform: uppercase; letter-spacing: .8px; color: #062a52; border-bottom: 2px solid #062a52; padding-bottom: 3px; margin: 18px 0 8px; page-break-after: avoid; }
  .table-scroll { overflow: visible !important; margin: 0 0 14px; }
  table { width: 100%; border-collapse: collapse; margin: 0 0 16px; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 7px; vertical-align: top; }
  th { background: #062a52; color: #fff; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; text-align: left; }
  td { font-size: 11px; }
  tbody tr:nth-child(even) td { background: #f1f5f9; }
  .num { text-align: right !important; }
  .capitalize { text-transform: capitalize; }
  .cap { color: #64748b; font-size: 10px; }
  .rb-badge { display: inline-block; border-radius: 999px; padding: 1px 9px; font-size: 10px; font-weight: 700; background: #e2e8f0; color: #334155; }
  .rb-badge-green { background: #dcfce7; color: #15803d; }
  .rb-badge-red { background: #fee2e2; color: #b91c1c; }
  .row-arrived td { background: #f0fdf4; }
  .row-overdue td { background: #fef2f2; }
  .rb-empty { color: #94a3b8; font-style: italic; text-align: center !important; }
  .rb-count { color: #475569; font-size: 12px; }
  .foot { margin-top: 10px; border-top: 1px solid #cbd5e1; padding-top: 6px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
  .na-sheet .na-brand { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px double #062a52; padding-bottom: 8px; margin-bottom: 10px; page-break-inside: avoid; }
  .na-sheet .na-brand-left { display: flex; align-items: center; gap: 12px; }
  .na-sheet .na-logo { max-height: 50px; }
  .na-sheet .na-hotel { font-size: 13px; font-weight: 700; color: #062a52; }
  .na-sheet .na-title { font-size: 15px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #062a52; }
  .na-sheet .na-closed { color: #15803d; font-weight: 700; }
  .na-sheet .na-meta { font-size: 10.5px; color: #555; display: flex; gap: 14px; margin-bottom: 10px; }
  .na-sheet .na-kpi th, .na-sheet .na-kpi td { text-align: right; }
  .na-sheet .na-neg { color: #b91c1c; }
  .na-sheet .na-cols { display: flex; gap: 14px; align-items: flex-start; }
  .na-sheet .na-sec { flex: 1; }
  .na-sheet .na-total td { background: #dbeafe; font-weight: 700; }
  .na-sheet .na-cap { text-transform: capitalize; }
  .rbc { margin: 0 0 12px; border: 1px solid #d7dee8; border-radius: 4px; padding: 10px 12px; background: #fcfdff; page-break-inside: avoid; }
  .rbc-head, .rbc-title { display: flex; align-items: center; gap: 8px; }
  .rbc-title { margin: 0 0 8px; font-size: 11px; text-transform: uppercase; letter-spacing: .6px; color: #062a52; }
  .rbc-controls, .rbc-types, .rbc-figures, .rb-chart-toggle { display: none !important; }
  .rbc-summary { display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px; }
  .rbc-total-value { font-size: 18px; font-weight: 800; color: #062a52; }
  .rbc-total-label { font-size: 10px; color: #64748b; text-transform: uppercase; letter-spacing: .4px; }
  .rbc-canvas { width: 100%; }
  .rbc-canvas img, .rbc-canvas canvas { width: 100% !important; max-width: 100%; height: auto !important; display: block; }
  @media print {
    .rpt-bar { display: none !important; }
    .sheet { padding: 0; }
  }
</style></head>
<body>
  <div class="rpt-bar">
    <button onclick="window.print()">${t('common.print')}</button>
    <button onclick="window.close()">${t('common.close')}</button>
  </div>
  <div class="sheet">
    <header class="brand">
      ${logo}
      <div class="brand-mid">
        <div class="hotel">${esc(hotel)}</div>
        <h1>${esc(title)}</h1>
        ${period ? `<div class="period">${esc(period)}</div>` : ''}
      </div>
      <div class="brand-meta">
        <div>${esc(t('staffDashboard.printedOn', { at: stamp }))}</div>
        <div>${esc(t('staffDashboard.printedBy', { name: by }))}</div>
      </div>
    </header>
    ${reportBodyHtml(inner)}
    <footer class="foot">
      <span>${esc(hotel)}</span>
      <span>${esc(t('staffDashboard.printedBy', { name: by }))} · ${esc(stamp)}</span>
    </footer>
  </div>
 <script>window.onload = function () { setTimeout(function () { window.print() }, 350) }</${'script'}>
</body></html>`
}

async function exportCsv() {
  exporting.value = true
  try {
    if (activeReport.value === 'night-audit' && report.value) {
      const rows = [
        { section: 'Revenue', item: t('nightAudit.rooms'), value: report.value.revenue.rooms },
        { section: 'Revenue', item: t('nightAudit.fnb'), value: report.value.revenue.fnb },
        { section: 'Revenue', item: t('nightAudit.laundry'), value: report.value.revenue.laundry },
        { section: 'Revenue', item: t('nightAudit.funGames'), value: report.value.revenue.fun_games },
        { section: 'Revenue', item: t('nightAudit.totalRevenue'), value: report.value.revenue.total },
        ...Object.entries(report.value.collections.by_method).map(([m, v]) => ({
          section: 'Collections',
          item: humanizeValue(m),
          value: v,
        })),
        { section: 'Collections', item: t('nightAudit.totalCollected'), value: report.value.collections.total },
      ]
      exportCSV('night-audit', rows, [
        { key: 'section', label: 'Section' },
        { key: 'item', label: 'Item' },
        { key: 'value', label: 'Value' },
      ])
    } else if (activeReport.value === 'guest-list' && report.value) {
      const cols = [
        { key: 'guest_name', label: t('reportBrowser.guestName') },
        { key: 'room', label: t('reportBrowser.room') },
        { key: 'arrival', label: t('reportBrowser.arrival') },
        { key: 'departure', label: t('reportBrowser.departure') },
        { key: 'pax', label: t('reportBrowser.pax') },
        { key: 'rate_type', label: t('reportBrowser.rateType') },
        { key: 'due_out', label: t('reportBrowser.dueOut') },
        { key: 'balance', label: t('reportBrowser.balance') },
      ]
      exportCSV('guest-list', report.value.rows || [], cols)
    } else if (activeReport.value === 'arrival-list' && report.value) {
      exportCSV('arrival-list', report.value.rows || [], [
        { key: 'check_in_date', label: t('reportBrowser.arrival') },
        { key: 'check_out_date', label: t('reportBrowser.departure') },
        { key: 'guest_name', label: t('reportBrowser.guestName') },
        { key: 'room', label: t('reportBrowser.room') },
        { key: 'pax', label: t('reportBrowser.pax') },
        { key: 'booking_reference', label: t('reportBrowser.resNo') },
        { key: 'booking_source', label: t('reportBrowser.businessSource') },
        { key: 'status', label: t('reportBrowser.status') },
        { key: 'balance', label: t('reportBrowser.balance') },
      ])
    } else if (activeReport.value === 'room-status' && report.value) {
      const rows = Object.entries(report.value.by_status || {}).map(([statusKey, count]) => ({
        status: statusLabel(statusKey),
        count,
      }))
      exportCSV('room-status', rows, [
        { key: 'status', label: t('reportBrowser.status') },
        { key: 'count', label: t('reportBrowser.countRooms') },
      ])
    } else if (activeReport.value === 'occupancy' && report.value) {
      exportCSV('occupancy', report.value.occupancy || [], [
        { key: 'date', label: t('reportBrowser.date') },
        { key: 'occupied_rooms', label: t('reportBrowser.occupiedRooms') },
        { key: 'occupancy_rate', label: t('reportBrowser.occupancyRate') },
      ])
    } else if (engine.value) {
      exportCSV(activeReport.value, engine.value.rows || [], engine.value.columns || [])
    }
  } finally {
    exporting.value = false
  }
}

function onSearch(term) {
  // Future: filter the report tree by label.
  void term
}

onMounted(async () => {
  printedAt.value = new Date().toLocaleString()
  initFilters('night-audit')
  await workingDateStore.ensureLoaded()
  syncDateDefaultsToBusinessDate()
  loadNightAudit()
  loadReportLogo()
})
</script>

<style scoped>
/* Toolbar: mirrors the reference filter row. */
.rb-toolbar {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  align-items: flex-end;
  background: #fff;
  padding: 12px 14px;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(16, 42, 67, 0.12);
}
.rb-toolbar-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 130px;
}
.rb-toolbar-field label {
  font-size: 12px;
  font-weight: 600;
  color: #475569;
}
.rb-toolbar-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.rb-input {
  padding: 7px 10px;
  border: 1px solid #cdd6e2;
  border-radius: 6px;
  font-size: 13px;
  background: #fff;
  color: #1e293b;
}
.rb-select {
  min-width: 120px;
  cursor: pointer;
}
.rb-template {
  min-width: 140px;
}
.rb-btn {
  padding: 7px 14px;
  border: 1px solid var(--mrk-blue, #005eb8);
  background: var(--mrk-blue, #005eb8);
  color: #fff;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.rb-btn-ghost {
  background: #fff;
  color: var(--mrk-blue, #005eb8);
}
.rb-btn-primary {
  margin-top: 14px;
}
.rb-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* Paper content. */
.rb-loading,
.rb-error {
  padding: 24px;
  text-align: center;
  color: #64748b;
}
.rb-error {
  color: #dc2626;
}
.rb-report-head {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.rb-report-head h2 {
  margin: 0;
  font-size: 18px;
  color: var(--mrk-dark, #062a52);
}
/* The toggle sits opposite the report title, so the head pushes it right. */
.rb-report-head h2 { margin-right: auto; }
.rb-chart-toggle {
  border: 1px solid #d7e0ec;
  background: #fff;
  color: #475569;
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.rb-chart-toggle:hover { border-color: #9db4d0; color: var(--mrk-dark, #062a52); }
@media print { .rb-chart-toggle { display: none !important; } }
.rb-count {
  color: #64748b;
  font-size: 12px;
  margin: 0 0 10px;
}
.rb-pct {
  color: #64748b;
  font-size: 12px;
}
.rb-empty {
  text-align: center;
  color: #94a3b8;
  padding: 20px;
}
.rb-date {
  color: #64748b;
  font-size: 13px;
}
.rb-legend {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  background: #f7fafd;
  border: 1px solid #e6ebf2;
  border-left: 3px solid var(--mrk-blue, #005eb8);
  color: #475569;
  font-size: 13px;
  padding: 10px 14px;
  border-radius: 6px;
  margin: 0 0 16px;
}
.rb-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}
.rb-kpi {
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: #f7fafd;
  border: 1px solid #e6ebf2;
  padding: 10px 14px;
  border-radius: 8px;
}
.rb-kpi-value {
  font-size: 17px;
  font-weight: 700;
  color: var(--mrk-dark, #062a52);
}
.rb-kpi-label {
  font-size: 11px;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
.rb-total-label {
  font-weight: 600;
  color: #64748b;
}
.rb-closed {
  background: #dcfce7;
  color: #166534;
  font-weight: 600;
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 999px;
}
.rb-badge {
  background: #e2e8f0;
  color: #334155;
  font-size: 11px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 999px;
  white-space: nowrap;
}
.rb-badge-green {
  background: #dcfce7;
  color: #166534;
}
.rb-badge-red {
  background: #fee2e2;
  color: #b91c1c;
}
.rb-badge-due {
  background: #fef3c7;
  color: #92400e;
  margin-left: 6px;
}
.rb-table .row-overdue td {
  background: #fef2f2;
}
.rb-table .row-arrived td {
  color: #166534;
}
.cap {
  font-size: 12px;
  color: #64748b;
}
.text-green {
  color: #16a34a;
}
.text-red {
  color: #dc2626;
}
.rb-numcols {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.rb-report-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: #f7fafd;
  border: 1px solid #e6ebf2;
  padding: 10px 14px;
  border-radius: 8px;
}
.rb-report-row-label {
  font-size: 11px;
  color: #64748b;
}
.rb-report-row strong {
  font-size: 17px;
  color: var(--mrk-dark, #062a52);
}
.rb-section-title {
  margin: 20px 0 8px;
  font-size: 14px;
  color: var(--mrk-blue, #005eb8);
  display: flex;
  align-items: center;
  gap: 8px;
}
.rb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.rb-table-wide {
  min-width: 680px;
}
.rb-table th {
  text-align: left;
  padding: 8px 10px;
  background: var(--mrk-pale, #e8f1fa);
  color: var(--mrk-dark, #062a52);
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  border: 1px solid #dbe4ef;
}
.rb-table td {
  padding: 8px 10px;
  border: 1px solid #e6ebf2;
}
.rb-table .num,
.rb-table th.num {
  text-align: right;
}
.rb-total td {
  font-weight: 700;
  background: #f7fafd;
  color: var(--mrk-dark, #062a52);
}
.text-red {
  color: #dc2626 !important;
}
.text-green {
  color: #16a34a !important;
}
.capitalize {
  text-transform: capitalize;
}

/* Help guide accordion (reference UI). */
.rb-help {
  margin-top: 18px;
  border: 1px solid #dbe4ef;
  border-radius: 8px;
  background: #fbfcfe;
}
.rb-help summary {
  cursor: pointer;
  padding: 10px 14px;
  font-weight: 600;
  font-size: 13px;
  color: var(--mrk-blue, #005eb8);
  display: flex;
  align-items: center;
  gap: 8px;
  list-style: none;
  user-select: none;
}
.rb-help summary::-webkit-details-marker {
  display: none;
}
.rb-help-body {
  padding: 0 14px 14px;
  font-size: 13px;
  color: #475569;
  line-height: 1.5;
}
.rb-help-body h4 {
  margin: 12px 0 4px;
  font-size: 13px;
  color: var(--mrk-dark, #062a52);
  display: flex;
  align-items: center;
  gap: 6px;
}
.rb-help-body h4 i {
  color: var(--mrk-blue, #005eb8);
}
.rb-help-body ul {
  margin: 6px 0 0;
  padding-left: 18px;
}
.rb-help-table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 6px;
  font-size: 12.5px;
}
.rb-help-table td {
  border: 1px solid #e6ebf2;
  padding: 6px 8px;
  vertical-align: top;
}
.rb-help-table td:first-child {
  font-weight: 600;
  width: 180px;
  color: var(--mrk-dark, #062a52);
}

/* Placeholder for unwired reports. */
.rb-placeholder {
  text-align: center;
  padding: 60px 20px;
  color: #94a3b8;
}
.rb-placeholder-icon {
  font-size: 42px;
  margin-bottom: 12px;
  opacity: 0.5;
}
.rb-placeholder h3 {
  color: #64748b;
  margin: 0 0 6px;
}

@media print {
  .rb-tree,
  .rb-header,
  .rb-toolbar {
    display: none !important;
  }
  .rb-content {
    padding: 0;
    overflow: visible;
  }
  .rb-paper {
    box-shadow: none;
    border-radius: 0;
    padding: 0;
  }
}
</style>

<!--
  Global (non-scoped) stylesheet for the Night Audit document.

  The on-screen report shares its classes with the ReportBrowserLayout shell,
  so scoped @media rules could never reach across components. These rules are
  global on purpose: when the `.na-sheet` is mounted (Night Audit with data
  loaded) the print build collapses the app chrome and prints the sheet as a
  flowing A4-landscape document — tables repeat their headers and wrap across
  pages like the reference PDF. Every other report keeps its own printing.
-->
<style>
.na-sheet {
  display: none;
}

@page {
  size: A4 landscape;
  margin: 12mm;
}

@media print {
  .na-sheet {
    display: block;
    width: 100%;
    margin: 0;
    padding: 0;
    background: #fff;
    color: #111;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 12px;
    line-height: 1.4;
  }
}

.na-brand {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 3px double #062a52;
  padding-bottom: 8px;
  margin-bottom: 8px;
}

.na-brand-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.na-logo {
  max-height: 42px;
  max-width: 150px;
  object-fit: contain;
}

.na-hotel {
  font-size: 16px;
  font-weight: 800;
  color: #062a52;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.na-title {
  font-size: 11px;
  color: #475569;
}

.na-closed {
  border: 1px solid #062a52;
  color: #062a52;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1px;
  padding: 4px 12px;
  border-radius: 4px;
}

.na-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 28px;
  font-size: 11.5px;
  color: #475569;
  margin-bottom: 10px;
}

.na-meta b {
  color: #111;
}

.na-kpi {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 14px;
  break-inside: avoid;
}

.na-kpi th {
  background: #062a52;
  color: #fff;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  text-align: left;
  padding: 8px 10px;
  border: 1px solid #062a52;
}

.na-kpi td {
  border: 1px solid #cbd5e1;
  padding: 10px;
}

.na-kpi-val {
  font-weight: 800;
}

.na-neg {
  color: #b91c1c;
}

.na-cols {
  display: flex;
  gap: 14px;
  align-items: stretch;
  break-inside: avoid;
}

.na-sec {
  flex: 1;
  min-width: 0;
  break-inside: avoid;
}

.na-sec h3 {
  margin: 0 0 6px;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #062a52;
  border-bottom: 1px solid #062a52;
  padding-bottom: 4px;
}

.na-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.na-table th {
  background: #e8f1fa;
  color: #062a52;
  text-align: left;
  text-transform: uppercase;
  font-size: 10.5px;
  letter-spacing: 0.3px;
  padding: 6px 8px;
  border: 1px solid #dbe4ef;
}

.na-table td {
  padding: 6px 8px;
  border: 1px solid #e2e8f0;
}

.na-table .num {
  text-align: right;
}

.na-total td {
  font-weight: 800;
  background: #f1f5f9;
  border-top: 2px solid #062a52;
}

.na-cap {
  text-transform: capitalize;
}

.na-sign {
  display: flex;
  gap: 32px;
  margin-top: 34px;
  break-inside: avoid;
}

.na-sign > div {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.na-sign-label {
  font-size: 11px;
  color: #475569;
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

.na-sign-line {
  border-bottom: 1px solid #94a3b8;
  height: 4px;
}

.na-foot {
  margin-top: 18px;
  text-align: center;
  font-size: 10.5px;
  color: #94a3b8;
  letter-spacing: 0.4px;
  border-top: 1px solid #e2e8f0;
  padding-top: 8px;
}

/* ── NightAuditSheet component ──
   The on-screen preview is a paper-like block inside the report card; the
   printed copy uses the same classes so both look identical. */
.na-screen {
  padding: 2px;
  max-width: 100%;
  overflow-x: auto;
}

.na-sec-block {
  margin-bottom: 14px;
}

.na-sec-title {
  margin: 16px 0 6px;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #062a52;
  border-bottom: 1px solid #062a52;
  padding-bottom: 4px;
  page-break-after: avoid;
}

.na-table {
  font-size: 11.5px;
}

.na-table thead {
  display: table-header-group;
}

.na-table tr {
  break-inside: avoid;
}

.na-pay-method {
  margin: 10px 0 4px;
  font-size: 11.5px;
  color: #062a52;
}

.na-grand-total {
  margin-top: 10px;
  font-size: 12.5px;
  color: #111;
}

/* The whole sheet is one frame table: its head carries the brand and repeats
   on every printed page (the reference document repeats the head on each
   page), while the meta + sections live in the body and flow across pages. */
.na-frame {
  width: 100%;
  border-collapse: collapse;
}

.na-frame thead {
  display: table-header-group;
}

.na-frame-head {
  padding: 0;
  border: none;
  background: none;
  text-align: left;
}

.na-rows-count {
  margin-top: 6px;
  font-size: 11.5px;
  color: #475569;
  text-align: right;
  font-weight: 700;
}

.na-empty {
  text-align: center;
  color: #94a3b8;
  font-style: italic;
  padding: 10px !important;
}

/* ── Every other report: print only the paper content, no app chrome ──
   The header / category tree / filter toolbar live in the ReportBrowserLayout
   child component, so scoped rules could never reach them; these rules are
   global and only act while this page is mounted (gated on .rb-paper). */
@media print {
  body:has(.rb-paper) .rb-header,
  body:has(.rb-paper) .rb-tree,
  body:has(.rb-paper) .rb-toolbar,
  body:has(.rb-paper) .rb-help,
  body:has(.rb-paper) .site-header {
    display: none !important;
  }

  body:has(.rb-paper) .rb-root,
  body:has(.rb-paper) .rb-body,
  body:has(.rb-paper) .rb-content {
    display: block;
    height: auto;
    min-height: 0;
    overflow: visible;
    padding: 0;
  }

  body:has(.rb-paper) .rb-paper {
    display: block;
    position: static;
    margin: 0;
    padding: 16px 20px;
    box-shadow: none;
    border-radius: 0;
    overflow: visible;
    height: auto;
    font-size: 12px;
  }

  /* Let wide report tables span the full landscape page instead of clipping. */
  body:has(.rb-paper) .table-scroll {
    overflow-x: visible !important;
  }
}

/* ── Branded print head/foot for every non-Night-Audit report ── */
.print-brand,
.print-foot {
  display: none;
}

@media print {
  body:has(.rb-paper) .print-brand,
  body:has(.rb-paper) .print-foot {
    display: flex;
  }
}

.print-brand {
  border-bottom: 3px double #062a52;
  padding-bottom: 8px;
  margin-bottom: 12px;
}

.print-brand-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.print-logo {
  max-height: 38px;
  max-width: 150px;
  object-fit: contain;
}

.print-hotel {
  font-size: 14px;
  font-weight: 800;
  color: #062a52;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.print-title {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: #475569;
}

.print-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  margin-top: 8px;
  font-size: 11px;
  color: #475569;
}

.print-meta b {
  color: #111;
}

.print-foot {
  margin-top: 18px;
  padding-top: 8px;
  border-top: 1px solid #e2e8f0;
  font-size: 10.5px;
  color: #94a3b8;
  letter-spacing: 0.4px;
  justify-content: center;
  gap: 6px;
}

/* ── Night Audit print: paginate the sheet in normal document flow ──
   The reference sheet runs several pages and must keep flowing across page
   breaks (repeating table headers, rows wrapping to the next page). The old
   approach pinned the sheet with `position: absolute`, which some browsers
   clip to a single printed page. Here we collapse every piece of app chrome
   and let the sheet paginate naturally from its slot inside `.rb-paper`. */
@media print {
  body:has(.na-sheet) .rb-header,
  body:has(.na-sheet) .rb-tree,
  body:has(.na-sheet) .rb-toolbar,
  body:has(.na-sheet) .rb-help,
  body:has(.na-sheet) .site-header,
  body:has(.na-sheet) .print-brand,
  body:has(.na-sheet) .print-foot {
    display: none !important;
  }

  body:has(.na-sheet) .rb-root,
  body:has(.na-sheet) .rb-body,
  body:has(.na-sheet) .rb-content {
    display: block;
    height: auto;
    min-height: 0;
    overflow: visible;
    padding: 0;
  }

  /* Keep the paper container (it holds the print sheet) but strip its frame. */
  body:has(.na-sheet) .rb-paper {
    display: block !important;
    position: static;
    margin: 0;
    padding: 0;
    box-shadow: none;
    border-radius: 0;
    overflow: visible;
    height: auto;
  }

  /* The on-screen preview card (and transient states) must not duplicate the print sheet. */
  body:has(.na-sheet) .rb-report-card,
  body:has(.na-sheet) .rb-loading,
  body:has(.na-sheet) .rb-error {
    display: none !important;
  }

  body:has(.na-sheet) .na-sheet-wrap {
    display: block;
  }
}
</style>
