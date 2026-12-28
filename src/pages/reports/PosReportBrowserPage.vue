<!--
  PosReportBrowserPage — the IPOS-style Food & Beverage Report Browser.

  Recreates the client's reference layout (WhatsApp screenshot, Sept 2026):
  a left tree grouped under the EZEE-ABSOLUTE buckets (Menu Item Sales / Sales
  / No Charge / Back Office / Inventory / Stock / Audit), and a right content
  area showing Mandatory Fields (dates + outlet), Filter Options (User,
  Terminal, Category, Sub Category, Order Type, Include No Charge), a
  custom-report builder and the generic wired-engine renderer.

  Every report maps to a live backend builder under GET /reports/wired/{key}.
-->
<template>
  <ReportBrowserLayout
    :categories="browserCategories"
    :active="activeReport"
    :title="isInventoryScope ? $t('storeManager.nav.reports') : $t('posReports.title')"
    :subtitle="isInventoryScope ? $t('storeManager.reports.subtitle') : windowLabel"
    :exporting="exporting"
    :pos-print="['sales', 'sales-detail', 'cashier-sales-summary', 'cashier-sales-detail', 'cashier-sales-report-sheet'].includes(activeReport)"
    @select="selectReport"
    @print="printReport"
    @pos-print="printPosReceipt"
    @open-window="openReportWindow"
    @export="exportTable"
  >
    <template #toolbar>
      <div class="posr-toolbar">
        <div class="posr-block">
          <div class="posr-block-title">
            <i class="fas fa-key" aria-hidden="true"></i> {{ $t('posReports.mandatoryFields') }}
          </div>
          <div class="posr-grid">
            <label class="posr-field">
              <span>{{ $t('posReports.fromDate') }}</span>
              <input v-model="filterValues.from" type="date" class="rb-input" @change="onDateFilterChange('from')" />
            </label>
            <label class="posr-field">
              <span>{{ $t('posReports.toDate') }}</span>
              <input v-model="filterValues.to" type="date" class="rb-input" @change="onDateFilterChange('to')" />
            </label>
            <label class="posr-field">
              <span>{{ $t('posReports.outlet') }}</span>
              <SearchableSelect
                v-model="filterValues.outlet_id"
                :options="searchableVenueOptions"
                :empty-label="$t('posReports.all')"
                :multiple="!isInventoryScope"
                force-search
                @update:modelValue="onVenueFilterChange"
              />
            </label>
          </div>
        </div>

        <div class="posr-block">
          <div class="posr-block-title">
            <i class="fas fa-sliders" aria-hidden="true"></i> {{ $t('posReports.filterOptions') }}
          </div>
          <div class="posr-grid">
            <template v-if="!isInventoryScope || !usesDepartments">
              <label class="posr-field">
                <span>{{ $t('posReports.user') }}</span>
                <SearchableSelect
                  v-model="filterValues.user_id"
                  :options="userOptions.map(u => ({ value: u.user_id, label: u.full_name }))"
                  :empty-label="$t('posReports.all')"
                  :multiple="true"
                  force-search
                  @update:modelValue="onFilterChange"
                />
              </label>
              <label class="posr-field">
                <span>{{ $t('posReports.terminal') }}</span>
                <SearchableSelect
                  v-model="filterValues.terminal_id"
                  :options="terminalOptions"
                  :empty-label="$t('posReports.all')"
                  :multiple="true"
                  force-search
                  @update:modelValue="onFilterChange"
                />
              </label>
              <label class="posr-field">
                <span>{{ $t('posReports.orderType') }}</span>
                <SearchableSelect
                  v-model="filterValues.business_source"
                  :options="Object.entries(businessSources).map(([value,label]) => ({ value, label }))"
                  :empty-label="$t('posReports.all')"
                  :multiple="true"
                  force-search
                  @update:modelValue="onFilterChange"
                />
              </label>
            </template>
            <template v-if="usesProductFilter || ['cashier-sales-summary','cashier-sales-detail','cashier-sales-report-sheet'].includes(activeReport)">
              <label class="posr-field">
                <span>{{ $t('posReports.menuItem') }}</span>
                <SearchableSelect
                  v-model="filterValues.menu_item"
                  :options="menuItemOptions"
                  :empty-label="$t('posReports.all')"
                  :multiple="true"
                  force-search
                  @update:modelValue="onFilterChange"
                />
              </label>
            </template>
            <template v-if="['cashier-sales-summary','cashier-sales-detail','cashier-sales-report-sheet'].includes(activeReport)">
              <label class="posr-field">
                <span>{{ $t('posReports.tax') }}</span>
                <input v-model="filterValues.tax" type="text" class="rb-input" placeholder="VAT" @input="onTextFilterInput" />
              </label>
              <label class="posr-field">
                <span>{{ $t('posReports.discount') }}</span>
                <input v-model="filterValues.discount" type="text" class="rb-input" placeholder="yes / no" @input="onTextFilterInput" />
              </label>
              <label class="posr-field">
                <span>{{ $t('posReports.payment') }}</span>
                <input v-model="filterValues.payment" type="text" class="rb-input" placeholder="Cash / M-pesa" @input="onTextFilterInput" />
              </label>
              <label class="posr-field">
                <span>{{ $t('posReports.waiterWiseSales') }}</span>
                <input v-model="filterValues.waiter_wise_sales" type="text" class="rb-input" :placeholder="$t('posReports.user')" @input="onTextFilterInput" />
              </label>
            </template>
            <template v-if="activeReport === 'cashier-sales-report-sheet'">
              <div class="posr-field posr-field-full">
                <span>{{ $t('posReports.sheetSections') }}</span>
                <div class="posr-sheet-checks">
                  <label v-for="opt in cashierSheetSectionOptions" :key="opt.key" class="posr-check posr-check-inline">
                    <input type="checkbox" class="rb-check" :checked="filterValues[opt.key]" @change="filterValues[opt.key] = $event.target.checked; onFilterChange()" />
                    <span>{{ $t(opt.label) }}</span>
                  </label>
                </div>
              </div>
            </template>
            <template v-if="activeReport === 'cashier-report' || activeReport === 'settlement-detail' || activeReport === 'settlement-summary'">
              <label class="posr-field">
                <span>{{ $t('posReports.payment') }}</span>
                <select v-model="filterValues.payment" class="rb-input rb-select" @change="onFilterChange">
                  <option value="">{{ $t('posReports.all') }}</option>
                  <option v-for="m in paymentOptions" :key="m" :value="m">{{ $t(`posReports.paymentMethods.${m}`) }}</option>
                </select>
              </label>
              <label class="posr-field">
                <span>{{ $t('posReports.provider') }}</span>
                <SearchableSelect
                  v-model="filterValues.provider"
                  :options="providerOptions"
                  :empty-label="$t('posReports.all')"
                  :multiple="true"
                  force-search
                  @update:modelValue="onFilterChange"
                />
              </label>
              <label v-if="activeReport !== 'cashier-report'" class="posr-field">
                <span>{{ $t('posReports.orderedBy') }}</span>
                <SearchableSelect
                  v-model="filterValues.ordered_by"
                  :options="userOptions.map(u => ({ value: u.user_id, label: u.full_name }))"
                  :empty-label="$t('posReports.all')"
                  :multiple="true"
                  force-search
                  @update:modelValue="onFilterChange"
                />
              </label>
              <label v-if="activeReport !== 'cashier-report'" class="posr-field">
                <span>{{ $t('posReports.settledBy') }}</span>
                <SearchableSelect
                  v-model="filterValues.settled_by"
                  :options="userOptions.map(u => ({ value: u.user_id, label: u.full_name }))"
                  :empty-label="$t('posReports.all')"
                  :multiple="true"
                  force-search
                  @update:modelValue="onFilterChange"
                />
              </label>
            </template>
            <template v-if="activeReport === 'cashier-report'">
              <label class="posr-field">
                <span>{{ $t('posReports.expenseVoucher') }}</span>
                <select v-model="filterValues.voucher" class="rb-input rb-select" @change="onFilterChange">
                  <option value="">{{ $t('posReports.all') }}</option>
                  <option v-for="c in voucherOptions" :key="c" :value="c">{{ c }}</option>
                </select>
              </label>
            </template>
            <label v-if="usesNoChargeAccount" class="posr-field">
              <span>{{ $t('posReports.noChargeAccount') }}</span>
              <SearchableSelect
                v-model="filterValues.no_charge_account"
                :options="noChargeAccountOptions"
                :empty-label="$t('posReports.all')"
                :multiple="true"
                force-search
                @update:modelValue="onFilterChange"
              />
            </label>
            <label v-if="usesShiftSession" class="posr-field">
              <span>{{ $t('posReports.shiftSession') }}</span>
              <input v-model="filterValues.shift_session" type="text" class="rb-input" :placeholder="$t('posReports.shiftSession')" @input="onTextFilterInput" />
            </label>
            <label v-if="usesSupplier" class="posr-field">
              <span>{{ $t('posReports.supplier') }}</span>
              <SearchableSelect
                v-model="filterValues.supplier_id"
                :options="supplierOptions"
                :empty-label="$t('posReports.all')"
                :disabled="inventoryOptionsLoading"
                force-search
                required
                @update:modelValue="onFilterChange"
              />
            </label>
            <label v-if="usesVoidUser" class="posr-field">
              <span>{{ $t('posReports.voidUser') }}</span>
              <SearchableSelect
                v-model="filterValues.void_user"
                :options="voidUserOptions"
                :empty-label="$t('posReports.all')"
                force-search
                @update:modelValue="onFilterChange"
              />
            </label>
            <label v-if="usesOutletTo" class="posr-field">
              <span>{{ $t('posReports.outletTo') }}</span>
              <SearchableSelect
                v-model="filterValues.outlet_to"
                :options="searchableVenueOptions"
                :empty-label="$t('posReports.all')"
                force-search
                @update:modelValue="onFilterChange"
              />
            </label>
            <label v-if="usesAdjustmentType" class="posr-field">
              <span>{{ $t('posReports.adjustmentType') }}</span>
              <select v-model="filterValues.adjustment_type" class="rb-input rb-select" @change="onFilterChange">
                <option value="">{{ $t('posReports.all') }}</option>
                <option v-for="type in adjustmentTypeOptions" :key="type.value" :value="type.value">{{ type.label }}</option>
              </select>
            </label>
            <label v-if="usesInventoryItem" class="posr-field">
              <span>{{ $t('posReports.inventoryItem') }}</span>
              <SearchableSelect
                v-model="filterValues.item_id"
                :options="inventoryItemOptions"
                :empty-label="$t('posReports.all')"
                :disabled="inventoryOptionsLoading"
                force-search
                @update:modelValue="onFilterChange"
              />
            </label>
            <label v-if="usesIgnoreZero" class="posr-field posr-check">
              <span>{{ $t('posReports.ignoreZero') }}</span>
              <input v-model="filterValues.ignore_zero" type="checkbox" class="rb-check" @change="onFilterChange" />
            </label>
            <label v-if="usesDepartments" class="posr-field">
              <span>{{ $t('posReports.category') }}</span>
              <SearchableSelect
                v-model="filterValues.category_id"
                :options="searchableCategoryOptions"
                :empty-label="$t('posReports.all')"
                force-search
                @update:modelValue="onFilterChange"
              />
            </label>
            <label v-else class="posr-field">
              <span>{{ $t('posReports.category') }}</span>
              <SearchableSelect
                v-model="filterValues.category_id"
                :options="searchableCategoryOptions"
                :empty-label="$t('posReports.all')"
                :multiple="true"
                force-search
                @update:modelValue="onFilterChange"
              />
            </label>
            <label v-if="usesDepartmentFilter" class="posr-field">
              <span>{{ $t('posReports.department') }}</span>
              <select v-model="filterValues.department" class="rb-input rb-select" @change="onFilterChange">
                <option value="">{{ $t('posReports.all') }}</option>
                <option v-for="d in departmentOptions" :key="d" :value="d">{{ departmentLabel(d) }}</option>
              </select>
            </label>
            <template v-if="!isInventoryScope || !usesDepartments">
              <label class="posr-field">
                <span>{{ $t('posReports.subCategory') }}</span>
                <SearchableSelect
                  v-model="filterValues.sub_category"
                  :options="subCategoryOptions.map(c => ({ value: c, label: c }))"
                  :empty-label="$t('posReports.all')"
                  :multiple="true"
                  force-search
                  @update:modelValue="onFilterChange"
                />
              </label>
              <label v-if="showIncludeNoCharge" class="posr-field posr-check">
                <span>{{ $t('posReports.includeNoCharge') }}</span>
                <input v-model="filterValues.include_no_charge" type="checkbox" class="rb-check" @change="onFilterChange" />
              </label>
              <label v-if="usesMetric" class="posr-field">
                <span>{{ $t('posReports.metric') }}</span>
                <select v-model="filterValues.metric" class="rb-input rb-select" @change="onFilterChange">
                  <option value="qty">{{ $t('posReports.byQuantity') }}</option>
                  <option value="amount">{{ $t('posReports.byValue') }}</option>
                </select>
              </label>
            </template>
          </div>
        </div>

        <div class="posr-run">
          <button type="button" class="rb-btn rb-btn-reset" @click="resetFilters">
            <i class="fas fa-rotate-left" aria-hidden="true"></i> {{ $t('posReports.reset') }}
          </button>
          <button type="button" class="rb-btn rb-btn-primary" :disabled="loading || (activeReport === 'custom' && !customSource)" @click="run">
            <i v-if="loading" class="fas fa-spinner fa-spin" aria-hidden="true"></i>
            <i v-else class="fas fa-play" aria-hidden="true"></i>
            {{ $t('posReports.run') }}
          </button>
        </div>
      </div>
    </template>

    <!-- ── Custom Report builder (pick a source, trim its columns) ── -->
    <div v-if="activeReport === 'custom'" class="posr-builder">
      <div class="posr-block-title">
        <i class="fas fa-wand-magic-sparkles" aria-hidden="true"></i> {{ $t('posReports.customBuilder') }}
      </div>
      <div class="posr-builder-row">
        <label class="posr-field posr-source">
          <span>{{ $t('posReports.dataSource') }}</span>
          <select v-model="customSource" class="rb-input rb-select" :disabled="loading">
            <option value="" disabled>{{ $t('posReports.chooseSource') }}</option>
            <option v-for="s in customSources" :key="s.key" :value="s.key">{{ $t(s.label) }}</option>
          </select>
        </label>
        <div v-if="engine?.columns?.length" class="posr-cols">
          <span class="posr-col-caption">
            <i class="fas fa-table-columns" aria-hidden="true"></i> {{ $t('posReports.columns') }}
          </span>
          <label v-for="col in engine.columns" :key="col.key" class="posr-col">
            <input type="checkbox" :checked="customCols.includes(col.key)" @change="toggleColumn(col.key)" />
            {{ columnLabel(col.key, col.label) }}
          </label>
        </div>
      </div>
    </div>

    <!-- ── Generic wired engine output for every report type ── -->
    <div v-if="loading" class="rb-loading">
      <i class="fas fa-spinner fa-spin" aria-hidden="true"></i> {{ $t('reportBrowser.loading') }}
    </div>
    <div v-else-if="error" class="rb-error">{{ error }}</div>

    <template v-else>
      <div class="rb-report-card">
        <div class="rb-report-head">
          <h2>{{ activeLabel }}</h2>
          <div class="rb-report-head-actions">
            <button
              v-if="engine?.wired !== false && engine?.columns?.length"
              type="button"
              class="rb-chart-toggle"
              :aria-pressed="editTemplateOpen"
              @click="editTemplateOpen = !editTemplateOpen"
            >
              <i class="fas fa-table-columns" aria-hidden="true"></i>
              {{ $t('posReports.editTemplate') }}
            </button>
            <button
              v-if="engine?.wired !== false && engine?.columns?.length"
              type="button"
              class="rb-chart-toggle"
              :aria-pressed="showCharts"
              @click="showCharts = !showCharts"
            >
              <i class="fas fa-chart-bar" aria-hidden="true"></i>
              {{ showCharts ? $t('reportBrowser.chartsHide') : $t('reportBrowser.chartsShow') }}
            </button>
          </div>
        </div>

        <div v-if="editTemplateOpen && engine?.columns?.length" class="posr-template">
          <div class="posr-template-head">
            <span>{{ $t('posReports.editTemplateHint') }}</span>
            <div class="posr-template-actions">
              <button type="button" class="rb-btn rb-btn-run posr-template-save" @click="saveCurrentTemplate">
                <i class="fas fa-save" aria-hidden="true"></i> {{ $t('common.save') }}
              </button>
              <button type="button" class="rb-btn rb-btn-reset posr-template-reset" @click="resetColumnTemplate">
                {{ $t('posReports.reset') }}
              </button>
            </div>
          </div>
          <div class="posr-cols">
            <label v-for="col in engine.columns" :key="col.key" class="posr-col">
              <input type="checkbox" :checked="visibleColumnKeys.includes(col.key)" @change="toggleTemplateColumn(col.key)" />
              {{ columnLabel(col.key, col.label) }}
            </label>
          </div>
        </div>

        <!-- The report's `legend` is an internal note about how the query was
             built ("... mirroring the EZEE layout"). The review asked for
             these banners to be removed from the report view, so it is no
             longer printed above the figures. -->

        <!-- ── Stock Ledger: the Ezee per-item ledger with category bands ── -->
        <div v-if="isStockLedger && stockLedger?.items?.length" class="ledger-area">
          <div class="rb-kpi-grid">
            <div class="rb-kpi">
              <span class="rb-kpi-value">{{ stockLedger.items.length }}</span>
              <span class="rb-kpi-label">{{ $t('posReports.items') }}</span>
            </div>
            <div class="rb-kpi">
              <span class="rb-kpi-value">{{ fmtLedgerMoney(stockLedger.totals?.opening_value) }}</span>
              <span class="rb-kpi-label">{{ $t('reports.totalOpeningValue') }}</span>
            </div>
            <div class="rb-kpi">
              <span class="rb-kpi-value">{{ fmtLedgerMoney(stockLedger.totals?.closing_value) }}</span>
              <span class="rb-kpi-label">{{ $t('reports.totalClosingValue') }}</span>
            </div>
            <div class="rb-kpi">
              <span class="rb-kpi-value">{{ stockLedgerRowCount }}</span>
              <span class="rb-kpi-label">{{ $t('posReports.rows') }}</span>
            </div>
          </div>

          <template v-for="group in ledgerGroups" :key="group.key">
            <h3 class="ledger-band-head">{{ group.label }}</h3>
            <article v-for="item in group.items" :key="item.item_id" class="ledger-item">
              <header class="ledger-item-head">
                <strong>{{ item.item_name }}</strong><small v-if="item.unit"> ({{ item.unit }})</small>
                <span class="ledger-item-balance">
                  {{ $t('reports.openingStock') }}: {{ fmtQty(item.opening_stock) }}{{ unitSuffix(item) }}
                  → {{ $t('reports.closingStock') }}: {{ fmtQty(item.closing_stock) }}{{ unitSuffix(item) }}
                </span>
              </header>
              <table v-if="item.movements?.length" class="ledger-table">
                <thead>
                  <tr>
                    <th>{{ $t('reports.date') }}</th>
                    <th>{{ $t('reports.ledgerTranType') }}</th>
                    <th>{{ $t('reports.ledgerRefNo') }}</th>
                    <th>{{ $t('common.document', 'Document') }}</th>
                    <th class="num">{{ $t('reports.ledgerStockIn') }}</th>
                    <th class="num">{{ $t('reports.ledgerStockOut') }}</th>
                    <th class="num">{{ $t('reports.ledgerCostPerUnit') }}</th>
                    <th class="num">{{ $t('reports.value') }}</th>
                    <th class="num">{{ $t('reports.stockCol') }}</th>
                    <th class="num">{{ $t('reports.stockValueCol') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr class="opening-row">
                    <td>{{ stockLedger.from || filterValues.from }}</td>
                    <td>{{ ledgerTypeLabel('opening', t) }}</td>
                    <td></td>
                    <td></td>
                    <td class="num">{{ fmtQty(item.opening_stock) }}{{ unitSuffix(item) }}</td>
                    <td></td>
                    <td></td>
                    <td></td>
                    <td class="num">{{ fmtQty(item.opening_stock) }}{{ unitSuffix(item) }}</td>
                    <td class="num">{{ fmtLedgerMoney(item.opening_value) }}</td>
                  </tr>
                  <tr v-for="(m, idx) in item.movements" :key="idx"
                      :class="{ 'movement-in': m.in !== null, 'movement-out': m.out !== null }">
                    <td>{{ fmtLedgerDateTime(m.date) }}</td>
                    <td>{{ ledgerTypeLabel(m.type, t) }}</td>
                    <td class="mono">{{ m.reference || m.ref || '' }}</td>
                    <td>
                      <a v-if="m.document?.url" :href="m.document.url" target="_blank" rel="noopener" class="doc-link">{{ m.document.name || $t('common.document', 'Document') }}</a>
                      <span v-else>—</span>
                    </td>
                    <td class="num">{{ m.in != null ? fmtQty(m.in) + unitSuffix(item) : '' }}</td>
                    <td class="num">{{ m.out != null ? fmtQty(m.out) + unitSuffix(item) : '' }}</td>
                    <td class="num">{{ fmtLedgerMoney(m.unit_cost) }}</td>
                    <td class="num">{{ fmtLedgerMoney(m.value) }}</td>
                    <td class="num">{{ fmtQty(m.stock) }}{{ unitSuffix(item) }}</td>
                    <td class="num">{{ fmtLedgerMoney(m.stock_value) }}</td>
                  </tr>
                </tbody>
              </table>
              <p v-else class="rb-empty">{{ $t('reports.noStockData') }}</p>
            </article>
          </template>
        </div>
        <div v-else-if="isStockLedger && !loading" class="rb-empty">
          <i class="fas fa-info-circle" aria-hidden="true"></i> {{ $t('reports.noStockData') }}
        </div>

        <div v-if="engine?.summary?.length" class="rb-kpi-grid">
          <div v-for="(kpi, i) in engine.summary" :key="i" class="rb-kpi">
            <span class="rb-kpi-value">{{ summaryValue(kpi.value, kpi.key) }}</span>
            <span class="rb-kpi-label">{{ columnLabel(kpi.label, kpi.label) }}</span>
          </div>
        </div>

        <template v-if="engine?.wired !== false">
          <ReportCharts
            v-if="showCharts && engine?.columns?.length"
            :columns="engine.columns"
            :rows="engine.rows"
            :format-money="money"
          />

          <div v-if="displayColumns.length" class="table-scroll">
            <table class="rb-table rb-table-wide">
              <thead>
                <tr>
                  <th v-for="col in displayColumns" :key="col.key">{{ columnLabel(col.key, col.label) }}</th>
                </tr>
              </thead>
              <tbody>
                <template v-if="groupedModel.length">
                  <template v-for="(group, gi) in groupedModel" :key="gi">
                    <tr class="rb-group-head">
                      <td :colspan="displayColumns.length">
                        <i class="fas fa-utensils" aria-hidden="true"></i>
                        {{ departmentLabel(group.name) }}
                      </td>
                    </tr>
                    <tr v-for="(row, i) in group.items" :key="gi + '-' + i">
                      <td
                        v-for="col in displayColumns"
                        :key="col.key"
                        :class="{ num: col.format === 'money' || col.format === 'pct' }"
                      >
                        {{ formatCell(row[col.key], col.format, col.key) }}
                      </td>
                    </tr>
                    <tr class="rb-group-foot">
                      <td class="rb-subtotal-label">{{ $t('posReports.subTotal') }}</td>
                      <td v-for="col in groupCols.filter((c) => visibleColumnKeys.includes(c.key) || !visibleColumnKeys.length)" :key="col.key" class="rb-subtotal-value">
                        {{ groupCellTotal(group, col) }}
                      </td>
                    </tr>
                  </template>
                </template>
                <template v-else>
                  <tr v-for="(row, i) in engine.rows" :key="i" :class="rowBandClass(row)">
                    <td
                      v-if="row.band === 'category' || row.band === 'subcategory' || row.band === 'date'"
                      :colspan="displayColumns.length"
                      class="rb-band-cell"
                    >
                      <template v-if="row.band === 'category'">
                        <i class="fas fa-tag" aria-hidden="true"></i>
                      </template>
                      <template v-else-if="row.band === 'date'">
                        <i class="fas fa-calendar-day" aria-hidden="true"></i>
                      </template>
                      {{ formatCell(row.item || row.ordered_date || row.date) }}
                    </td>
                    <template v-else>
                      <td
                        v-for="col in displayColumns"
                        :key="col.key"
                        :class="{ num: col.format === 'money' || col.format === 'pct' }"
                      >
                        {{ formatCell(row[col.key], col.format, col.key) }}
                      </td>
                    </template>
                  </tr>
                  <tr v-if="!engine.rows.length">
                    <td :colspan="displayColumns.length" class="rb-empty">{{ $t('reportBrowser.noRows') }}</td>
                  </tr>
                </template>
              </tbody>
              <tfoot v-if="engine.totals?.length">
                <tr>
                  <td v-for="col in displayColumns" :key="col.key">
                    <template v-if="totalFor(col.key, col.format)">
                      <span v-if="totalFor(col.key, col.format).label" class="rb-total-label">
                        {{ totalFor(col.key, col.format).label }}:
                      </span>
                      <strong>{{ totalFor(col.key, col.format).value }}</strong>
                    </template>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </template>

        <div v-else class="rb-empty">
          <i class="fas fa-info-circle" aria-hidden="true"></i> {{ $t('posReports.noDataYet') }}
        </div>
      </div>
    </template>
  </ReportBrowserLayout>
</template>

<script setup>
import { ref, computed, reactive, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import Swal from 'sweetalert2'
import ReportBrowserLayout from '@/components/reports/ReportBrowserLayout.vue'
import ReportCharts from '@/components/reports/ReportCharts.vue'
import { reportApi, outletApi, departmentApi, hotelSettingsApi, supplierApi } from '@/api'
import { exportCSV } from '@/utils/export'
import { useAuthStore } from '@/stores/auth'
import { usePrintSettingsStore } from '@/stores/printSettings'
import { printHtmlSilently } from '@/utils/reportPrint'
import ConfirmModal from '@/components/ConfirmModal.vue'
import { selectedOutlet } from '@/composables/useOutletContext'
import { formatNumber, humanizeValue, isIdentifierKey } from '@/utils/numbers'
import { fmtLedgerMoney, fmtQty, unitSuffix, fmtLedgerDateTime, ledgerTypeLabel, buildLedgerGroups, INVENTORY_CATEGORIES } from '@/utils/ezeeLedger'
import SearchableSelect from '@/components/SearchableSelect.vue'
import { useWorkingDateStore } from '@/stores/workingDate'
import { fetchAllInventoryItems } from '@/utils/inventoryItems'

const props = defineProps({
  scope: { type: String, default: 'pos' },
})

const isInventoryScope = computed(() => props.scope === 'inventory')
const { t, te } = useI18n()

/* ── Branding for the printable A4 document ── */
const authStore = useAuthStore()
const printStore = usePrintSettingsStore()
const workingDateStore = useWorkingDateStore()
const reportHotel = computed(() => authStore.user?.tenant?.hotel_name || 'MRK Hotels')
const userName = computed(() => authStore.user?.full_name || '—')
const reportAddress = computed(() => {
  const ten = authStore.user?.tenant || {}
  return [ten.address, ten.city, ten.country].filter(Boolean).join(', ')
})
const reportTax = computed(() => {
  const ten = authStore.user?.tenant || {}
  return [ten.tin, ten.vrn].filter(Boolean).join(' ')
})
const reportLogo = ref('')

// The night-audit sheet shows the hotel logo; failure just omits the artwork.
async function loadReportLogo() {
  try {
    const res = await hotelSettingsApi.show()
    reportLogo.value = res?.data?.hotel?.logo_url || ''
  } catch {
    reportLogo.value = ''
  }
}

const REPORTS = [
  { key: 'menu-item-sales', label: 'posReports.menuItemSalesSummary' },
  { key: 'menu-items-sales-detail', label: 'posReports.menuItemsSalesDetail' },
  { key: 'menu-item-cost-detail', label: 'posReports.menuItemCostDetail' },
  { key: 'menu-item-cost-summary', label: 'posReports.menuItemCostSummary' },
  { key: 'sales', label: 'posReports.salesSummary' },
  { key: 'sales-detail', label: 'posReports.salesDetail' },
  { key: 'top-selling-item', label: 'posReports.topSellingItem' },
  { key: 'least-selling-item', label: 'posReports.leastSellingItem' },
  { key: 'hourly-sales', label: 'posReports.hourlySales' },
  { key: 'cashier-sales-report-sheet', label: 'posReports.cashierSalesReportSheet' },
  { key: 'cashier-sales-summary', label: 'posReports.cashierSalesSummary' },
  { key: 'cashier-sales-detail', label: 'posReports.cashierSalesDetail' },
  { key: 'shift-manager-timing', label: 'posReports.shiftManagerTiming' },
  { key: 'no-charge', label: 'posReports.noChargesSalesSummary' },
  { key: 'no-charge-menu-item-sales-summary', label: 'posReports.noChargeMenuItemSalesSummary' },
  { key: 'no-charge-menu-item-sales-detail', label: 'posReports.noChargeMenuItemSalesDetail' },
  { key: 'no-charge-sales-detail', label: 'posReports.noChargeSalesDetail' },
  { key: 'payment-summary', label: 'posReports.paymentSummary' },
  { key: 'payment-detail', label: 'posReports.paymentDetail' },
  { key: 'settlement-detail', label: 'posReports.settlementDetail' },
  { key: 'settlement-summary', label: 'posReports.settlementSummary' },
  { key: 'tax-collection', label: 'posReports.taxCollection' },
  { key: 'tax-analysis', label: 'posReports.taxAnalysis' },
  { key: 'creditors-summary', label: 'posReports.creditorsSummary' },
  { key: 'creditors-details', label: 'posReports.creditorsDetails' },
  { key: 'supplier-detail', label: 'posReports.pdfSupplierDetail' },
  { key: 'supplier-summary', label: 'posReports.pdfSupplierSummary' },
  { key: 'driver-efficiency', label: 'posReports.driverEfficiency' },
  { key: 'driver-deliveries', label: 'posReports.driverDeliveries' },
  { key: 'expense-income-detail', label: 'posReports.expenseIncomeDetail' },
  { key: 'expense-income-summary', label: 'posReports.expenseIncomeSummary' },
  { key: 'discount-detail', label: 'posReports.discountDetail' },
  { key: 'back-office', label: 'posReports.backOfficeSummary' },
  { key: 'purchase-order-detail', label: 'posReports.purchaseOrderDetail' },
  { key: 'purchase-order-register', label: 'posReports.purchaseOrderRegister' },
  { key: 'stock-adjustment-detail', label: 'posReports.stockAdjustmentDetail' },
  { key: 'physical-stock-detail', label: 'posReports.physicalStockDetail' },
  { key: 'stock-transfer-detail', label: 'posReports.stockTransferDetail' },
  { key: 'stock-transfer-summary', label: 'posReports.stockTransferSummary' },
  { key: 'goods-received-detail', label: 'posReports.goodsReceivedDetail' },
  { key: 'goods-received-register', label: 'posReports.goodsReceivedRegister' },
  { key: 'goods-return-detail', label: 'posReports.goodsReturnDetail' },
  { key: 'requisition-detail', label: 'posReports.pdfRequisitionDetail' },
  { key: 'requisition-summary', label: 'posReports.pdfRequisitionSummary' },
  { key: 'indent-forward-detail', label: 'posReports.pdfIndentForwardDetail' },
  { key: 'indent-forward-summary', label: 'posReports.pdfIndentForwardSummary' },
  { key: 'inventory', label: 'posReports.inventoryMovements' },
  { key: 'stock-ledger', label: 'posReports.stockLedger' },
  { key: 'stock-ledger-summary', label: 'posReports.stockLedgerSummary' },
  { key: 'closing-stock', label: 'posReports.closingStock' },
  { key: 'stock-movement-detail', label: 'posReports.stockMovementDetail' },
  { key: 'low-stock', label: 'posReports.lowStock' },
  { key: 'physical-stock-taking', label: 'posReports.physicalStockTaking' },
  { key: 'stock', label: 'posReports.currentStock' },
  { key: 'audit-void-purchase-order', label: 'posReports.auditVoidPurchaseOrder' },
  { key: 'audit-void-goods-received', label: 'posReports.auditVoidGoodsReceived' },
  { key: 'audit-void-physical-stock', label: 'posReports.auditVoidPhysicalStock' },
  { key: 'audit-void-requisitions', label: 'posReports.auditVoidRequisitions' },
  { key: 'audit-void-purchase-order-summary', label: 'posReports.pdfVoidPurchaseOrderSummary' },
  { key: 'audit-void-goods-received-summary', label: 'posReports.pdfVoidGoodsReceivedSummary' },
  { key: 'audit-void-physical-stock-summary', label: 'posReports.pdfVoidStockCountSummary' },
  { key: 'audit-void-stock-adjustment-summary', label: 'posReports.pdfVoidAdjustmentSummary' },
  { key: 'audit-void-stock-transfer-summary', label: 'posReports.pdfVoidStockTransferSummary' },
  { key: 'audit-void-indent-forward-detail', label: 'posReports.pdfVoidIndentForwardDetail' },
  { key: 'audit-void-indent-forward-summary', label: 'posReports.pdfVoidIndentForwardSummary' },
  { key: 'audit-void-stock-adjustment-detail', label: 'posReports.auditVoidStockAdjustmentDetail' },
  { key: 'audit-void-stock-transfer-detail', label: 'posReports.auditVoidStockTransferDetail' },
  { key: 'audit-void-items', label: 'posReports.auditVoidItems' },
  { key: 'audit-void-charges', label: 'posReports.auditVoidCharges' },
  { key: 'audit-void-order', label: 'posReports.auditVoidOrder' },
  { key: 'audit-void-payments', label: 'posReports.auditVoidPayments' },
  { key: 'audit-void-expense-income-voucher', label: 'posReports.auditVoidExpenseIncomeVoucher' },
  { key: 'audit-trail', label: 'posReports.auditTrail' },
  { key: 'audit', label: 'posReports.orderEvents' },
  { key: 'statistical', label: 'posReports.statistical' },
  { key: 'user-terminal', label: 'posReports.userTerminal' },
  { key: 'custom', label: 'posReports.custom' },
]

const categories = [
  {
    key: 'menu-item-sales',
    label: 'posReports.catMenuItemSales',
    icon: 'fas fa-burger',
    reports: [
      { key: 'menu-item-sales', label: 'posReports.menuItemSalesSummary', icon: 'fas fa-burger' },
      { key: 'menu-items-sales-detail', label: 'posReports.menuItemsSalesDetail', icon: 'fas fa-list-ul' },
      { key: 'menu-item-cost-detail', label: 'posReports.menuItemCostDetail', icon: 'fas fa-coins' },
      { key: 'menu-item-cost-summary', label: 'posReports.menuItemCostSummary', icon: 'fas fa-chart-simple' },
    ],
  },
  {
    key: 'sales',
    label: 'posReports.catSales',
    icon: 'fas fa-cash-register',
    reports: [
      { key: 'sales', label: 'posReports.salesSummary', icon: 'fas fa-chart-simple' },
      { key: 'sales-detail', label: 'posReports.salesDetail', icon: 'fas fa-list-ul' },
      { key: 'top-selling-item', label: 'posReports.topSellingItem', icon: 'fas fa-arrow-trend-up' },
      { key: 'least-selling-item', label: 'posReports.leastSellingItem', icon: 'fas fa-arrow-trend-down' },
      { key: 'hourly-sales', label: 'posReports.hourlySales', icon: 'fas fa-clock' },
      { key: 'discount-detail', label: 'posReports.discountDetail', icon: 'fas fa-tag' },
      { key: 'cashier-sales-report-sheet', label: 'posReports.cashierSalesReportSheet', icon: 'fas fa-receipt' },
      { key: 'cashier-sales-summary', label: 'posReports.cashierSalesSummary', icon: 'fas fa-user-tie' },
      { key: 'cashier-sales-detail', label: 'posReports.cashierSalesDetail', icon: 'fas fa-user-tie' },
      { key: 'shift-manager-timing', label: 'posReports.shiftManagerTiming', icon: 'fas fa-stopwatch' },
    ],
  },
  {
    key: 'no-charge',
    label: 'posReports.catNoCharge',
    icon: 'fas fa-shirt',
    reports: [
      { key: 'no-charge', label: 'posReports.noChargesSalesSummary', icon: 'fas fa-shirt' },
      { key: 'no-charge-menu-item-sales-summary', label: 'posReports.noChargeMenuItemSalesSummary', icon: 'fas fa-burger' },
      { key: 'no-charge-menu-item-sales-detail', label: 'posReports.noChargeMenuItemSalesDetail', icon: 'fas fa-list-ul' },
      { key: 'no-charge-sales-detail', label: 'posReports.noChargeSalesDetail', icon: 'fas fa-receipt' },
    ],
  },
  {
    key: 'back-office',
    label: 'posReports.catBackOffice',
    icon: 'fas fa-briefcase',
    reports: [
      { key: 'payment-summary', label: 'posReports.paymentSummary', icon: 'fas fa-money-bill-transfer' },
      { key: 'payment-detail', label: 'posReports.paymentDetail', icon: 'fas fa-list-ul' },
      { key: 'settlement-detail', label: 'posReports.settlementDetail', icon: 'fas fa-file-invoice-dollar' },
      { key: 'settlement-summary', label: 'posReports.settlementSummary', icon: 'fas fa-money-bill-1-wave' },
      { key: 'tax-collection', label: 'posReports.taxCollection', icon: 'fas fa-percent' },
      { key: 'tax-analysis', label: 'posReports.taxAnalysis', icon: 'fas fa-magnifying-glass-chart' },
      { key: 'creditors-summary', label: 'posReports.creditorsSummary', icon: 'fas fa-people-group' },
      { key: 'creditors-details', label: 'posReports.creditorsDetails', icon: 'fas fa-address-book' },
      { key: 'driver-efficiency', label: 'posReports.driverEfficiency', icon: 'fas fa-gauge-high' },
      { key: 'driver-deliveries', label: 'posReports.driverDeliveries', icon: 'fas fa-truck-fast' },
      { key: 'expense-income-detail', label: 'posReports.expenseIncomeDetail', icon: 'fas fa-list-ul' },
      { key: 'expense-income-summary', label: 'posReports.expenseIncomeSummary', icon: 'fas fa-chart-pie' },
      { key: 'back-office', label: 'posReports.backOfficeSummary', icon: 'fas fa-briefcase' },
    ],
  },
  {
    key: 'inventory',
    label: 'posReports.catInventory',
    icon: 'fas fa-boxes-stacked',
    reports: [
      { key: 'stock-adjustment-detail', label: 'posReports.stockAdjustmentDetail', icon: 'fas fa-pen-to-square' },
      { key: 'physical-stock-detail', label: 'posReports.physicalStockDetail', icon: 'fas fa-clipboard-list' },
      { key: 'stock-transfer-detail', label: 'posReports.stockTransferDetail', icon: 'fas fa-right-left' },
      { key: 'stock-transfer-summary', label: 'posReports.stockTransferSummary', icon: 'fas fa-chart-simple' },
    ],
  },
  {
    key: 'stock',
    label: 'posReports.catStock',
    icon: 'fas fa-warehouse',
    reports: [
      { key: 'stock-ledger', label: 'posReports.stockLedger', icon: 'fas fa-book' },
      { key: 'stock-ledger-summary', label: 'posReports.stockLedgerSummary', icon: 'fas fa-book-bookmark' },
      { key: 'closing-stock', label: 'posReports.closingStock', icon: 'fas fa-boxes-stacked' },
      { key: 'stock-movement-detail', label: 'posReports.stockMovementDetail', icon: 'fas fa-arrow-right-arrow-left' },
      { key: 'low-stock', label: 'posReports.lowStock', icon: 'fas fa-triangle-exclamation' },
      { key: 'physical-stock-taking', label: 'posReports.physicalStockTaking', icon: 'fas fa-clipboard-check' },
      { key: 'stock', label: 'posReports.currentStock', icon: 'fas fa-warehouse' },
    ],
  },
  {
    key: 'audit',
    label: 'posReports.catAudit',
    icon: 'fas fa-file-pen',
    reports: [
      { key: 'audit-void-physical-stock', label: 'posReports.auditVoidPhysicalStock', icon: 'fas fa-clipboard-list' },
      { key: 'audit-void-requisitions', label: 'posReports.auditVoidRequisitions', icon: 'fas fa-file-lines' },
      { key: 'audit-void-stock-adjustment-detail', label: 'posReports.auditVoidStockAdjustmentDetail', icon: 'fas fa-pen-to-square' },
      { key: 'audit-void-stock-transfer-detail', label: 'posReports.auditVoidStockTransferDetail', icon: 'fas fa-right-left' },
      { key: 'audit-void-items', label: 'posReports.auditVoidItems', icon: 'fas fa-boxes-stacked' },
      { key: 'audit-void-order', label: 'posReports.auditVoidOrder', icon: 'fas fa-receipt' },
      { key: 'audit-void-payments', label: 'posReports.auditVoidPayments', icon: 'fas fa-money-bill-transfer' },
      { key: 'audit-trail', label: 'posReports.auditTrail', icon: 'fas fa-list-check' },
    ],
  },
]

const PDF_INVENTORY_CATEGORIES = [
  {
    key: 'menu-item-sales',
    label: 'posReports.catProductSales',
    icon: 'fas fa-burger',
    reports: [
      { key: 'menu-item-cost-detail', label: 'posReports.pdfProductSalesCostDetail', icon: 'fas fa-list-ul' },
      { key: 'menu-item-cost-summary', label: 'posReports.pdfProductSalesSummary', icon: 'fas fa-chart-simple' },
    ],
  },
  {
    key: 'back-office',
    label: 'posReports.catBackOffice',
    icon: 'fas fa-briefcase',
    reports: [
      { key: 'supplier-detail', label: 'posReports.pdfSupplierDetail', icon: 'fas fa-file-invoice' },
      { key: 'supplier-summary', label: 'posReports.pdfSupplierSummary', icon: 'fas fa-chart-simple' },
    ],
  },
  {
    key: 'inventory',
    label: 'posReports.catInventory',
    icon: 'fas fa-boxes-stacked',
    reports: [
      { key: 'purchase-order-register', label: 'posReports.pdfPurchaseOrderSummary', icon: 'fas fa-file-signature' },
      { key: 'purchase-order-detail', label: 'posReports.pdfPurchaseOrderDetail', icon: 'fas fa-file-invoice' },
      { key: 'goods-received-detail', label: 'posReports.pdfGoodsReceivedDetail', icon: 'fas fa-box-open' },
      { key: 'goods-received-register', label: 'posReports.pdfGoodsReceivedSummary', icon: 'fas fa-box' },
      { key: 'physical-stock-detail', label: 'posReports.pdfStockCountDetail', icon: 'fas fa-clipboard-list' },
      { key: 'stock-adjustment-detail', label: 'posReports.pdfStockAdjustmentDetail', icon: 'fas fa-pen-to-square' },
      { key: 'stock-transfer-detail', label: 'posReports.pdfStockTransferDetail', icon: 'fas fa-right-left' },
      { key: 'stock-transfer-summary', label: 'posReports.pdfStockTransferSummary', icon: 'fas fa-chart-simple' },
      { key: 'requisition-detail', label: 'posReports.pdfRequisitionDetail', icon: 'fas fa-file-lines' },
      { key: 'requisition-summary', label: 'posReports.pdfRequisitionSummary', icon: 'fas fa-chart-simple' },
      { key: 'indent-forward-detail', label: 'posReports.pdfIndentForwardDetail', icon: 'fas fa-arrow-right-arrow-left' },
      { key: 'indent-forward-summary', label: 'posReports.pdfIndentForwardSummary', icon: 'fas fa-chart-simple' },
    ],
  },
  {
    key: 'stock',
    label: 'posReports.catStock',
    icon: 'fas fa-warehouse',
    reports: [
      { key: 'stock-ledger', label: 'posReports.pdfStockLedgerDetail', icon: 'fas fa-book' },
      { key: 'stock-ledger-summary', label: 'posReports.pdfStockLedgerSummary', icon: 'fas fa-book-bookmark' },
      { key: 'closing-stock', label: 'posReports.pdfClosingStock', icon: 'fas fa-boxes-stacked' },
      { key: 'low-stock', label: 'posReports.pdfLowStock', icon: 'fas fa-triangle-exclamation' },
    ],
  },
  {
    key: 'audit',
    label: 'posReports.catAudit',
    icon: 'fas fa-file-pen',
    reports: [
      { key: 'audit-void-purchase-order-summary', label: 'posReports.pdfVoidPurchaseOrderSummary', icon: 'fas fa-file-invoice' },
      { key: 'audit-void-purchase-order', label: 'posReports.pdfVoidPurchaseOrderDetail', icon: 'fas fa-file-circle-xmark' },
      { key: 'audit-void-goods-received-summary', label: 'posReports.pdfVoidGoodsReceivedSummary', icon: 'fas fa-box-open' },
      { key: 'audit-void-goods-received', label: 'posReports.pdfVoidGoodsReceivedDetail', icon: 'fas fa-box' },
      { key: 'audit-void-physical-stock-summary', label: 'posReports.pdfVoidStockCountSummary', icon: 'fas fa-clipboard-list' },
      { key: 'audit-void-physical-stock', label: 'posReports.pdfVoidStockCountDetail', icon: 'fas fa-clipboard-check' },
      { key: 'audit-void-stock-adjustment-summary', label: 'posReports.pdfVoidAdjustmentSummary', icon: 'fas fa-pen-to-square' },
      { key: 'audit-void-stock-adjustment-detail', label: 'posReports.pdfVoidAdjustmentDetail', icon: 'fas fa-pen' },
      { key: 'audit-void-stock-transfer-summary', label: 'posReports.pdfVoidStockTransferSummary', icon: 'fas fa-right-left' },
      { key: 'audit-void-stock-transfer-detail', label: 'posReports.pdfVoidStockTransferDetail', icon: 'fas fa-arrow-right-arrow-left' },
      { key: 'audit-void-indent-forward-summary', label: 'posReports.pdfVoidIndentForwardSummary', icon: 'fas fa-file-lines' },
      { key: 'audit-void-indent-forward-detail', label: 'posReports.pdfVoidIndentForwardDetail', icon: 'fas fa-file-circle-xmark' },
    ],
  },
]
const browserCategories = computed(() => isInventoryScope.value
  ? PDF_INVENTORY_CATEGORIES
  : categories)
const customSources = computed(() => (isInventoryScope.value
  ? REPORTS.filter((r) => browserCategories.value.some((c) => c.reports.some((cr) => cr.key === r.key)))
  : REPORTS).filter((r) => r.key !== 'custom'))

// The whole NO CHARGE group lists no-charge tickets by definition, so the
// include flag is forced on for these codes (mirrored in the backend builders).
const NO_CHARGE_REPORTS = new Set([
  'no-charge',
  'no-charge-menu-item-sales-summary',
  'no-charge-menu-item-sales-detail',
  'no-charge-sales-detail',
])

const activeReport = ref(isInventoryScope.value ? 'menu-item-cost-detail' : 'menu-item-sales')
const customSource = ref('menu-item-sales')
const customCols = ref([])

const engine = ref(null)
const loading = ref(false)
// Charts sit above the table and can be dismissed; they are screen-only.
const showCharts = ref(true)
const editTemplateOpen = ref(false)
const visibleColumnKeys = ref([])
const templateStorageKey = (key) => `mrk-report-cols:${key}`

function loadColumnTemplate(reportKey) {
  try {
    const raw = localStorage.getItem(templateStorageKey(reportKey))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((k) => typeof k === 'string') : null
  } catch {
    return null
  }
}

function saveColumnTemplate(reportKey, keys) {
  try {
    localStorage.setItem(templateStorageKey(reportKey), JSON.stringify(keys))
  } catch { /* ignore */ }
}

function applyColumnTemplate(reportKey, columns) {
  const cols = Array.isArray(columns) ? columns : []
  const allKeys = cols.map((c) => c.key)
  const defaultKeys = cols.filter((c) => !c.optional).map((c) => c.key)
  const saved = loadColumnTemplate(reportKey)
  if (saved && saved.length) {
    const valid = saved.filter((k) => allKeys.includes(k))
    visibleColumnKeys.value = valid.length ? valid : defaultKeys
  } else {
    visibleColumnKeys.value = defaultKeys.length ? defaultKeys : allKeys
  }
}

function toggleTemplateColumn(key) {
  const allKeys = (engine.value?.columns || []).map((c) => c.key)
  if (visibleColumnKeys.value.includes(key)) {
    if (visibleColumnKeys.value.length <= 1) return
    visibleColumnKeys.value = visibleColumnKeys.value.filter((k) => k !== key)
  } else {
    visibleColumnKeys.value = allKeys.filter((k) => visibleColumnKeys.value.includes(k) || k === key)
  }
  saveColumnTemplate(activeReport.value, visibleColumnKeys.value)
}

function resetColumnTemplate() {
  const cols = engine.value?.columns || []
  const defaultKeys = cols.filter((c) => !c.optional).map((c) => c.key)
  const allKeys = cols.map((c) => c.key)
  visibleColumnKeys.value = defaultKeys.length ? defaultKeys : allKeys
  try { localStorage.removeItem(templateStorageKey(activeReport.value)) } catch { /* ignore */ }
}

function saveCurrentTemplate() {
  saveColumnTemplate(activeReport.value, visibleColumnKeys.value)
  Swal.fire({ icon: 'success', title: t('common.saved'), timer: 1200, showConfirmButton: false })
}
const exporting = ref(false)
const error = ref('')

/** The stock-ledger report renders the classic per-item Ezee ledger instead of
 * the generic wired table: category bands, openings, movements and closing. */
const stockLedger = ref(null)
const isStockLedger = computed(() => activeReport.value === 'stock-ledger')
const ledgerGroups = computed(() => buildLedgerGroups(stockLedger.value?.items))
const stockLedgerCostMethod = computed(() =>
  !stockLedger.value?.cost_method || stockLedger.value.cost_method === 'configured_purchase_rate'
    ? t('reports.configuredPurchaseRate')
    : humanizeValue(String(stockLedger.value.cost_method)),
)
const stockLedgerRowCount = computed(() => {
  let count = 0
  for (const item of stockLedger.value?.items || []) count += 1 + (item.movements?.length || 0)
  return count
})

const outlets = ref([])
const outletsLoading = ref(false)
const departments = ref([])
const departmentsLoading = ref(false)
const suppliers = ref([])
const inventoryItems = ref([])
const inventoryOptionsLoading = ref(false)
const venuesLoading = computed(() => outletsLoading.value || departmentsLoading.value)

const filterValues = reactive({
  from: todayIso(),
  to: todayIso(),
  outlet_id: [],
  terminal_id: [],
  user_id: [],
  business_source: [],
  category_id: [],
  sub_category: [],
  department: '',
  include_no_charge: false,
  payment: '',
  provider: [],
  voucher: '',
  menu_item: [],
  tax: '',
  discount: '',
  waiter_wise_sales: '',
  no_charge_account: [],
  shift_session: '',
  ordered_by: [],
  settled_by: [],
  item_id: '',
  ignore_zero: false,
  void_user: '',
  supplier_id: '',
  outlet_to: '',
  adjustment_type: '',
  metric: 'qty',
})

function firstFilterValue(value) {
  if (Array.isArray(value)) return value.length ? String(value[0] || '') : ''
  return value == null ? '' : String(value)
}

let runTimer = null
let runRequest = 0
function scheduleRun(delay = 350) {
  clearTimeout(runTimer)
  runTimer = setTimeout(() => run(), delay)
}
function cancelScheduledRun() {
  clearTimeout(runTimer)
  runTimer = null
}
function runNow() {
  cancelScheduledRun()
  run()
}
function onDateFilterChange(changed) {
  syncDateRange(changed)
  runNow()
}
function normalizeCategoryFilter() {
  if (usesDepartments.value) {
    const first = firstFilterValue(filterValues.category_id)
    filterValues.category_id = first || ''
    return
  }
  if (!Array.isArray(filterValues.category_id)) {
    filterValues.category_id = filterValues.category_id ? [String(filterValues.category_id)] : []
  }
}
function onVenueFilterChange() {
  runNow()
}
function onFilterChange() {
  normalizeCategoryFilter()
  runNow()
}
function onTextFilterInput() {
  scheduleRun(450)
}

const activeLabel = computed(() => {
  for (const category of browserCategories.value) {
    const match = category.reports.find((r) => r.key === activeReport.value)
    if (match) return t(match.label)
  }
  const cfg = REPORTS.find((r) => r.key === activeReport.value)
  return cfg ? t(cfg.label) : ''
})

const windowLabel = computed(() => {
  const from = prettyDate(filterValues.from)
  const to = prettyDate(filterValues.to)
  return `${activeLabel.value} · ${from} → ${to}`
})
const displayColumns = computed(() => {
  const cols = engine.value?.columns || []
  if (!visibleColumnKeys.value.length) return cols
  const set = new Set(visibleColumnKeys.value)
  const filtered = cols.filter((c) => set.has(c.key))
  return filtered.length ? filtered : cols
})

/** Staff members offered by the wired engine's filter options. */
const userOptions = computed(() => engine.value?.filters?.users || [])
const voidUserOptions = computed(() => userOptions.value.map((u) => ({
  value: u.user_id,
  label: u.full_name,
})))
const supplierOptions = computed(() => suppliers.value.map((s) => ({
  value: s.supplier_id,
  label: s.supplier_name || '—',
})))
const inventoryItemOptions = computed(() => inventoryItems.value.map((item) => ({
  value: item.item_id,
  label: item.item_name || '—',
})))
const adjustmentTypeOptions = computed(() => [
  { value: 'adjustment', label: t('posReports.adjustment') },
  { value: 'wastage', label: t('posReports.wastage') },
])

/** Inventory & store reports scope by physical department — the role EZEE's
 * outlet plays for these reports. F&B reports keep scoping by POS outlet. */
const INVENTORY_REPORTS = new Set([
  'supplier-detail', 'supplier-summary', 'purchase-order-detail', 'purchase-order-register',
  'stock-adjustment-detail', 'physical-stock-detail', 'stock-transfer-detail', 'stock-transfer-summary',
  'goods-received-detail', 'goods-received-register', 'requisition-detail', 'requisition-summary',
  'indent-forward-detail', 'indent-forward-summary', 'stock-ledger', 'stock-ledger-summary',
  'closing-stock', 'low-stock', 'audit-void-purchase-order', 'audit-void-purchase-order-summary',
  'audit-void-goods-received', 'audit-void-goods-received-summary', 'audit-void-physical-stock',
  'audit-void-physical-stock-summary', 'audit-void-stock-adjustment-detail',
  'audit-void-stock-adjustment-summary', 'audit-void-stock-transfer-detail',
  'audit-void-stock-transfer-summary', 'audit-void-indent-forward-detail',
  'audit-void-indent-forward-summary',
])

const usesDepartments = computed(() => INVENTORY_REPORTS.has(activeReport.value))
const usesMetric = computed(() => ['top-selling-item', 'least-selling-item'].includes(activeReport.value))
const usesStoreOutletPicker = computed(() => isInventoryScope.value && usesDepartments.value)
const usesSellingOutletPicker = computed(() => isInventoryScope.value && !usesDepartments.value)
const PRODUCT_SALES_REPORTS = new Set(['menu-item-sales', 'menu-items-sales-detail', 'menu-item-cost-detail', 'menu-item-cost-summary', 'no-charge-menu-item-sales-summary', 'no-charge-menu-item-sales-detail'])
const usesProductFilter = computed(() => PRODUCT_SALES_REPORTS.has(activeReport.value) || isInventoryScope.value && PRODUCT_SALES_REPORTS.has(activeReport.value))
const usesNoChargeAccount = computed(() => ['no-charge', 'no-charge-menu-item-sales-summary', 'no-charge-menu-item-sales-detail', 'no-charge-sales-detail'].includes(activeReport.value))
const usesShiftSession = computed(() => ['no-charge-menu-item-sales-summary', 'settlement-detail', 'settlement-summary'].includes(activeReport.value))
const showIncludeNoCharge = computed(() => !NO_CHARGE_REPORTS.has(activeReport.value) && !isInventoryScope.value)
const providerOptions = computed(() => (engine.value?.filters?.payment_providers || paymentOptions.value || []).map((p) => typeof p === 'string' ? ({ value: p, label: p }) : p))
const noChargeAccountOptions = computed(() => (engine.value?.filters?.no_charge_accounts || []).map((a) => ({ value: a, label: a })))
const menuItemOptions = computed(() => (engine.value?.filters?.menu_items || []).map((m) => ({ value: String(m.menu_item_id || m.value || m.item_name), label: m.item_name || m.label || String(m) })))
const terminalOptions = computed(() => {
  const terminals = engine.value?.filters?.terminals || []
  if (terminals.length) return terminals.map((t) => ({ value: String(t.id || t.value), label: t.name || t.label || String(t.id) }))
  return searchableVenueOptions.value
})
const usesIgnoreZero = computed(() => isInventoryScope.value && [
  'supplier-detail', 'supplier-summary', 'purchase-order-register', 'purchase-order-detail',
  'goods-received-detail', 'goods-received-register', 'stock-ledger', 'stock-ledger-summary',
  'closing-stock', 'low-stock',
].includes(activeReport.value))
const usesInventoryItem = computed(() => isInventoryScope.value && [
  'purchase-order-detail', 'goods-received-detail', 'physical-stock-detail',
  'stock-adjustment-detail', 'stock-transfer-detail', 'stock-transfer-summary',
  'requisition-detail', 'indent-forward-detail', 'stock-ledger', 'stock-ledger-summary',
  'closing-stock', 'audit-void-purchase-order', 'audit-void-goods-received',
  'audit-void-physical-stock', 'audit-void-stock-adjustment-detail',
  'audit-void-stock-transfer-detail', 'audit-void-indent-forward-detail',
].includes(activeReport.value))
const usesSupplier = computed(() => isInventoryScope.value && [
  'supplier-detail', 'supplier-summary', 'purchase-order-register', 'goods-received-detail',
  'goods-received-register', 'audit-void-purchase-order', 'audit-void-purchase-order-summary',
  'audit-void-goods-received', 'audit-void-goods-received-summary',
].includes(activeReport.value))
const usesVoidUser = computed(() => isInventoryScope.value && activeReport.value.startsWith('audit-void-'))
const usesOutletTo = computed(() => isInventoryScope.value && [
  'stock-transfer-detail', 'stock-transfer-summary', 'indent-forward-detail',
  'indent-forward-summary', 'audit-void-stock-transfer-detail',
  'audit-void-stock-transfer-summary', 'audit-void-indent-forward-detail',
  'audit-void-indent-forward-summary',
].includes(activeReport.value))
const usesAdjustmentType = computed(() => isInventoryScope.value && [
  'stock-adjustment-detail', 'audit-void-stock-adjustment-detail',
  'audit-void-stock-adjustment-summary',
].includes(activeReport.value))

const selectedShelfId = computed(
  () => selectedOutlet.value?.stock_department?.department_id || '',
)

const storeVenueOptions = computed(() => outlets.value
  .filter((outlet) => String(outlet.type || '').toLowerCase() === 'store')
  .map((outlet) => ({
    id: String(outlet.stock_department?.department_id || outlet.outlet_id),
    label: outlet.name || '—',
  })))

const sellingVenueOptions = computed(() => outlets.value
  .filter((outlet) => String(outlet.type || '').toLowerCase() !== 'store')
  .map((outlet) => ({
    id: String(outlet.outlet_id),
    label: outlet.name || outlet.outlet_name || '—',
  })))

const scopedVenueId = computed(() => {
  if (!isInventoryScope.value) {
    return usesDepartments.value ? selectedShelfId.value : (selectedOutlet.value?.outlet_id || '')
  }
  if (usesStoreOutletPicker.value) {
    return ''
  }
  if (usesSellingOutletPicker.value) {
    const preferred = String(selectedOutlet.value?.outlet_id || '')
    return sellingVenueOptions.value.some((o) => o.id === preferred)
      ? preferred
      : (sellingVenueOptions.value[0]?.id || '')
  }
  return ''
})

function applySelectedVenue() {
  filterValues.outlet_id = scopedVenueId.value ? [scopedVenueId.value] : []
  filterValues.terminal_id = ''
}

function applyReportVenue() {
  if (isInventoryScope.value && usesDepartments.value) {
    filterValues.outlet_id = []
    filterValues.terminal_id = ''
    return
  }
  applySelectedVenue()
}

const venueOptions = computed(() => {
  if (isInventoryScope.value) {
    return usesStoreOutletPicker.value ? storeVenueOptions.value : sellingVenueOptions.value
  }
  const items = usesDepartments.value ? departments.value : outlets.value
  return (Array.isArray(items) ? items : []).map((item) => ({
    id: String(item.department_id || item.outlet_id),
    label: item.name || item.outlet_name,
  }))
})

/** Managed menu categories for the CATEGORY filter; inventory categories for
 * the inventory & store reports (the backend folds it into the category enum). */
const categoryOptions = computed(() => {
  if (usesDepartments.value) {
    const cats = engine.value?.filters?.categories || []
    return (Array.isArray(cats) ? cats : []).map((c) => ({
      category_id: c,
      category_name: c,
    }))
  }
  return engine.value?.filters?.menu_categories || []
})

const searchableVenueOptions = computed(() => venueOptions.value.map((o) => ({ value: o.id, label: o.label })))
const searchableCategoryOptions = computed(() => categoryOptions.value.map((c) => ({
  value: c.category_id,
  label: humanizeValue(String(c.category_name || c.category_id || '')),
})))

/** Settlement methods offered by the Cashier Report PAYMENT filter. */
const paymentOptions = computed(() => engine.value?.filters?.payment_options || [])

/** Expense/income voucher categories for the Cashier Report VOUCHER filter. */
const voucherOptions = computed(() => engine.value?.filters?.voucher_options || [])

const subCategoryOptions = computed(() => {
  if (activeReport.value !== 'menu-item-sales') return []
  return engine.value?.filters?.categories || []
})

/* ---------------- Filter availability + plain-language explainers --------- */
// Every report renders the shared filter grid, but not every filter applies to
// every report. A control whose list is empty for the active report is left
// clickable so the user can find out WHY in plain words instead of it seeming
// broken. The lists only count once a report has actually run (engine loaded).
const filterListsLoaded = computed(
  () => engine.value !== null && !loading.value,
)

/** Reports whose backend returns a staff list but never applies it — the Staff
 *  dropdown looks alive but the selection changes nothing (aggregate position,
 *  ranking and stock reports, not staff-split sales). */
const USER_FILTER_IGNORED = new Set([
  'menu-item-cost-summary',
  'shift-manager-timing', 'closing-stock', 'low-stock',
  'physical-stock-taking', 'stock', 'inventory',
])

const userFilterReady = computed(
  () => filterListsLoaded.value
    && !USER_FILTER_IGNORED.has(activeReport.value)
    && Array.isArray(userOptions.value) && userOptions.value.length > 0,
)

const categoryFilterReady = computed(
  () => filterListsLoaded.value && Array.isArray(categoryOptions.value) && categoryOptions.value.length > 0,
)

const subCategoryFilterReady = computed(
  () => filterListsLoaded.value && Array.isArray(subCategoryOptions.value) && subCategoryOptions.value.length > 0,
)

/** Explains in non-technical words why a filter is empty on the active report. */
function alertFilterUnavailable(field) {
  if (!filterListsLoaded.value) return
  if (field === 'user' && userFilterReady.value) return
  if (field === 'category' && categoryFilterReady.value) return
  if (field === 'sub_category' && subCategoryFilterReady.value) return

  const copy = {
    user: {
      title: t('posReports.filterUnavailableStaffTitle'),
      body: t('posReports.filterUnavailableStaffBody'),
    },
    category: {
      title: t('posReports.filterUnavailableCategoryTitle'),
      body: t('posReports.filterUnavailableCategoryBody'),
    },
    sub_category: {
      title: t('posReports.filterUnavailableSubCategoryTitle'),
      body: t('posReports.filterUnavailableSubCategoryBody'),
    },
  }[field]

  Swal.fire({
    icon: 'info',
    title: copy?.title || t('posReports.filterUnavailableTitle'),
    html: copy?.body || '',
    confirmButtonText: t('posReports.gotIt'),
    confirmButtonColor: '#6366f1',
  })
}

/** F&B department filter for the MENU ITEM SALES reports. */
const MENU_ITEM_REPORTS = new Set(['menu-item-sales', 'menu-items-sales-detail'])
const usesDepartmentFilter = computed(
  () => MENU_ITEM_REPORTS.has(activeReport.value) && (Array.isArray(engine.value?.filters?.departments) ? engine.value.filters.departments.length > 0 : false),
)
const departmentOptions = computed(() => engine.value?.filters?.departments || [])
function departmentLabel(name) {
  const key = String(name || '').toLowerCase()
  if (te(`posReports.departments.${key}`)) return t(`posReports.departments.${key}`)
  return name || '—'
}

const groupedModel = computed(() => {
  // Legacy grouped rendering disabled for redesigned product reports.
  return []
})

/** Columns that carry numbers on a grouped SUB TOTAL row: everything except
 *  the identifying/grouping labels. */
const groupCols = computed(() => {
  const skip = new Set(['order_no', 'receipt_no', 'ordered_time', 'item', 'department', 'category'])
  const visible = new Set(displayColumns.value.map((c) => c.key))
  return (engine.value?.columns || []).filter((c) => !skip.has(c.key) && visible.has(c.key))
})

function cellNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const n = parseFloat(String(value).replace(/,/g, ''))
    return Number.isNaN(n) ? null : n
  }
  return null
}

function groupCellTotal(group, col) {
  const nums = group.items.map((r) => cellNumber(r[col.key])).filter((n) => n !== null)
  if (!nums.length) return '—'
  const sum = nums.reduce((a, b) => a + b, 0)
  const sample = group.items[0][col.key]
  const isMoney = typeof sample === 'string' && /^\d[\d,]*\.\d{2}$/.test(String(sample))
  if (isMoney) {
    return sum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }
  return String(Math.round(sum * 100) / 100)
}

const businessSources = computed(() => ({
  dine_in: t('posReports.orderTypes.dine_in'),
  hotel_menu: t('posReports.orderTypes.hotel_menu'),
  takeaway: t('posReports.orderTypes.takeaway'),
  room_service: t('posReports.orderTypes.room_service'),
  delivery: t('posReports.orderTypes.delivery'),
  no_charge: t('posReports.orderTypes.no_charge'),
}))

function columnLabel(key, fallback) {
  if (te(`reportColumns.${key}`)) return t(`reportColumns.${key}`)
  if (te(`posReports.columns.${String(key).replace(/-/g, '_')}`)) return t(`posReports.columns.${String(key).replace(/-/g, '_')}`)
  if (fallback) return humanizeValue(String(fallback))
  return humanizeValue(String(key))
}

/** Rows carrying a `band` marker render as stacked band/header/footer rows. */
function rowBandClass(row) {
  if (!row || !row.band) return ''
  if (row.band === 'category' || row.band === 'date') return 'rb-group-head'
  if (row.band === 'subcategory') return 'rb-group-sub'
  if (row.band === 'grandtotal') return 'rb-group-grand'
  return 'rb-group-foot'
}

function formatCell(value, format, key = null) {
  if (value === null || value === undefined || value === '') return '—'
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

function totalFor(key, format) {
  const total = (engine.value?.totals || []).find((tt) => tt.key === key)
  if (!total) return null
  return { label: total.label || null, value: formatCell(total.value, format, key) }
}

function summaryValue(value, key) {
  if (typeof value === 'number') {
    if (isIdentifierKey(key)) return String(value)
    return Number.isInteger(value) ? formatNumber(value, key) : money(value)
  }
  if (typeof value === 'string') return humanizeValue(value)
  if (Array.isArray(value)) return value.map((v) => humanizeValue(String(v ?? ''))).join(', ') || '—'
  return value === null || value === undefined ? '—' : String(value)
}

function toggleColumn(key) {
  if (customCols.value.includes(key)) {
    customCols.value = customCols.value.filter((c) => c !== key)
  } else {
    customCols.value = [...customCols.value, key]
  }
  run()
}

function selectReport(key) {
  const wasDepartments = usesDepartments.value
  activeReport.value = key
  engine.value = null
  error.value = ''
  editTemplateOpen.value = false
  if (key === 'custom') {
    customSource.value = 'menu-item-sales'
    customCols.value = []
  }
  // Switching between F&B and stock reports changes the meaning of the
  // venue id, so re-apply the report default in its new form before running.
  if (wasDepartments !== usesDepartments.value) applyReportVenue()
  normalizeCategoryFilter()
  run()
}

function syncDateRange(changed) {
  if (filterValues.from && filterValues.to && filterValues.to < filterValues.from) {
    if (changed === 'to') filterValues.from = filterValues.to
    else filterValues.to = filterValues.from
  }
  // PDF parity: B (to) moving to previous date should pull A (from) to same date if A is after B.
  if (changed === 'to' && filterValues.from && filterValues.to && filterValues.from > filterValues.to) {
    filterValues.from = filterValues.to
  }
}

function resetFilters() {
  filterValues.from = todayIso()
  filterValues.to = todayIso()
  applyReportVenue()
  filterValues.terminal_id = []
  filterValues.user_id = []
  filterValues.business_source = []
  filterValues.category_id = []
  filterValues.sub_category = []
  filterValues.department = ''
  filterValues.payment = ''
  filterValues.provider = []
  filterValues.voucher = ''
  filterValues.menu_item = []
  filterValues.tax = ''
  filterValues.discount = ''
  filterValues.waiter_wise_sales = ''
  filterValues.no_charge_account = []
  filterValues.shift_session = ''
  filterValues.ordered_by = []
  filterValues.settled_by = []
  filterValues.include_no_charge = false
  filterValues.sheet_order_type = true
  filterValues.sheet_category = false
  filterValues.sheet_sub_category = false
  filterValues.sheet_product_item = false
  filterValues.sheet_tax = false
  filterValues.sheet_payment = false
  filterValues.sheet_user_wise_sales = false
  filterValues.sheet_include_no_charge = false
  filterValues.item_id = ''
  filterValues.ignore_zero = false
  filterValues.void_user = ''
  filterValues.supplier_id = ''
  filterValues.outlet_to = ''
  filterValues.adjustment_type = ''
  run()
}

async function run() {
  if (isInventoryScope.value && usesSupplier.value && !filterValues.supplier_id && activeReport.value !== 'goods-received-detail') {
    error.value = t('posReports.supplierRequired')
    return
  }
  const request = ++runRequest
  loading.value = true
  error.value = ''
  engine.value = null
  try {
    const csv = (v) => Array.isArray(v) ? (v.length ? v.join(',') : undefined) : (v || undefined)
    const params = {
      from: filterValues.from || undefined,
      to: filterValues.to || undefined,
      outlet_id: csv(filterValues.outlet_id),
      terminal_id: csv(filterValues.terminal_id),
      business_source: csv(filterValues.business_source),
      order_type: csv(filterValues.business_source),
      user_id: csv(filterValues.user_id || (usesVoidUser.value ? filterValues.void_user : '')),
      created_by: csv(filterValues.user_id || (usesVoidUser.value ? filterValues.void_user : '')),
      category_id: csv(filterValues.category_id),
      sub_category: csv(filterValues.sub_category),
      department: csv(filterValues.department),
      payment: filterValues.payment || undefined,
      provider: csv(filterValues.provider),
      voucher: filterValues.voucher || undefined,
      menu_item: filterValues.menu_item || undefined,
      tax: filterValues.tax || undefined,
      discount: filterValues.discount || undefined,
      waiter_wise_sales: filterValues.waiter_wise_sales || undefined,
      no_charge_account: csv(filterValues.no_charge_account),
      shift_session: filterValues.shift_session || undefined,
      ordered_by: csv(filterValues.ordered_by),
      settled_by: csv(filterValues.settled_by),
      department_id: isInventoryScope.value && usesDepartments.value ? csv(filterValues.outlet_id) : undefined,
      item_id: isInventoryScope.value ? (filterValues.item_id || undefined) : undefined,
      ignore_zero: isInventoryScope.value && filterValues.ignore_zero ? '1' : undefined,
      void_user: isInventoryScope.value ? csv(filterValues.void_user) : undefined,
      supplier_id: isInventoryScope.value ? (filterValues.supplier_id || undefined) : undefined,
      outlet_to: isInventoryScope.value ? (filterValues.outlet_to || undefined) : undefined,
      adjustment_type: isInventoryScope.value ? (filterValues.adjustment_type || undefined) : undefined,
      metric: usesMetric.value ? (filterValues.metric || 'qty') : undefined,
      include_no_charge: NO_CHARGE_REPORTS.has(activeReport.value) || filterValues.include_no_charge || filterValues.sheet_include_no_charge ? '1' : '0',
      sheet_order_type: filterValues.sheet_order_type ? '1' : '0',
      sheet_category: filterValues.sheet_category ? '1' : '0',
      sheet_sub_category: filterValues.sheet_sub_category ? '1' : '0',
      sheet_product_item: filterValues.sheet_product_item ? '1' : '0',
      sheet_tax: filterValues.sheet_tax ? '1' : '0',
      sheet_payment: filterValues.sheet_payment ? '1' : '0',
      sheet_user_wise_sales: filterValues.sheet_user_wise_sales ? '1' : '0',
      sheet_include_no_charge: filterValues.sheet_include_no_charge ? '1' : '0',
    }
    if (usesDepartments.value) {
      const normalizedCategory = firstFilterValue(filterValues.category_id).trim().toLowerCase()
      if (normalizedCategory) params.category = normalizedCategory
      params.department_id = firstFilterValue(filterValues.outlet_id) || undefined
    }
    const isCustom = activeReport.value === 'custom'
    let res
    if (isStockLedger.value) {
      // The browser's stock-ledger entry prints the same Ezee ledger as the
      // classic Reports → Stock Ledger: the detailed per-movement payload.
      const departmentId = firstFilterValue(filterValues.outlet_id)
      const rawCategory = firstFilterValue(filterValues.category_id)
      const normalizedCategory = rawCategory.trim().toLowerCase()
      const category = INVENTORY_CATEGORIES.has(normalizedCategory) ? normalizedCategory : (rawCategory || undefined)
      res = await reportApi.stockLedger({
        from: params.from,
        to: params.to,
        category: category || undefined,
        department_id: departmentId || undefined,
        item_id: isInventoryScope.value && filterValues.item_id ? filterValues.item_id : undefined,
        ignore_zero: filterValues.ignore_zero ? 1 : 0,
      })
      if (request !== runRequest) return
      stockLedger.value = res.data
      const cats = []
      for (const item of res.data?.items || []) {
        const c = String(item.category || '').trim()
        if (c && !cats.includes(c)) cats.push(c)
      }
      const previousCats = engine.value?.filters?.categories || []
      const nextCats = cats.length ? cats : previousCats
      engine.value = { filters: { categories: nextCats, users: engine.value?.filters?.users || [] } }
      return
    }
    stockLedger.value = null
    if (isCustom) {
      params.source = customSource.value
      if (customCols.value.length) params.cols = customCols.value.join(',')
    }
    res = await reportApi.wired(isCustom ? 'custom' : activeReport.value, params)
    if (request !== runRequest) return
    engine.value = res.data.data
    applyColumnTemplate(activeReport.value, res.data.data?.columns || [])
    if (isCustom && res.data.data?.columns?.length) {
      customCols.value = res.data.data.columns.map((c) => c.key)
    }
  } catch (err) {
    if (request === runRequest) error.value = err.response?.data?.message || t('common.loadError')
  } finally {
    if (request === runRequest) loading.value = false
  }
}

const printChartPrompt = ref(false)
const pendingPrintKind = ref('silent')

function hasPrintableCharts() {
  const paper = document.querySelector('.rb-paper')
  return !!paper?.querySelector('.rbc canvas')
}

function requestPrint(kind = 'silent') {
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

function runPrint(kind, includeCharts) {
  const html = buildPosReportDocument({ includeCharts })
  if (!html) return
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

function printReport() {
  requestPrint('silent')
}

/** The old behaviour: open a print window and let the browser dialog handle it. */
function printReportViaWindow() {
  requestPrint('window')
}

/**
 * POS-thermal receipt for cashier sales reports — receipt/POS sheet style.
 */
const cashierSheetSectionOptions = [
  { key: 'sheet_order_type', label: 'posReports.sheetOrderType' },
  { key: 'sheet_category', label: 'posReports.sheetCategory' },
  { key: 'sheet_sub_category', label: 'posReports.sheetSubCategory' },
  { key: 'sheet_product_item', label: 'posReports.sheetProductItem' },
  { key: 'sheet_tax', label: 'posReports.sheetTax' },
  { key: 'sheet_payment', label: 'posReports.sheetPayment' },
  { key: 'sheet_user_wise_sales', label: 'posReports.sheetUserWiseSales' },
  { key: 'sheet_include_no_charge', label: 'posReports.sheetIncludeNoCharge' },
]

const activeFilterSummary = () => {
  const parts = []
  const push = (label, value) => { if (value && value !== '—' && value !== '' && !(Array.isArray(value) && !value.length)) parts.push({ label, value: Array.isArray(value) ? value.join(', ') : value }) }
  push(t('posReports.fromDate'), filterValues.from)
  push(t('posReports.toDate'), filterValues.to)
  if (filterValues.outlet_id?.length) push(t('posReports.outlet'), filterValues.outlet_id.map(id => venueOptions.value.find(v=>v.id===id)?.label || id).join(', '))
  if (filterValues.user_id?.length) push(t('posReports.user'), filterValues.user_id.map(id => (engine.value?.filters?.users||[]).find(u=>String(u.user_id)===String(id))?.full_name || id).join(', '))
  if (filterValues.terminal_id?.length) push(t('posReports.terminal'), filterValues.terminal_id.join(', '))
  return parts
}

function printPosReceipt() {
  if (isStockLedger.value) return
  const data = engine.value
  if (!data || data.wired === false || !data.rows?.length) {
    error.value = t('reportBrowser.openWindowEmpty')
    return
  }
  if (activeReport.value === 'cashier-sales-report-sheet') return printCashierSalesReportSheet(data)
  const cols = displayColumns.value.length ? displayColumns.value : (data.columns || [])
  const hotel = (reportHotel.value || 'MRK HOTELS').toUpperCase()
  const lines = []
  lines.push(hotel)
  lines.push(activeLabel.value)
  lines.push(`Period: ${prettyDate(filterValues.from)} - ${prettyDate(filterValues.to)}`)
  for (const f of activeFilterSummary()) lines.push(`${f.label}: ${f.value}`)
  lines.push('--------------------------------')
  for (const row of data.rows) {
    if (row.band === 'date' || row.band === 'category' || row.band === 'subcategory') {
      lines.push('')
      lines.push(String(row.item || row.ordered_date || row.date || '').toUpperCase())
      lines.push('--------------------------------')
      continue
    }
    if (row.band === 'subtotal' || row.band === 'grandtotal') {
      lines.push('--------------------------------')
    }
    for (const col of cols) {
      const val = formatCell(row[col.key], col.format, col.key)
      if (val === '' || val == null) continue
      lines.push(`${columnLabel(col.key, col.label)}: ${val}`)
    }
    lines.push('')
  }
  const totals = (data.totals || []).map((tt) => `${tt.label}: ${formatCell(tt.value, tt.format || 'money', tt.key)}`)
  if (totals.length) {
    lines.push('--------------------------------')
    totals.forEach((l) => lines.push(l))
  }
  lines.push('--------------------------------')
  lines.push(`Generated: ${new Date().toLocaleString()}`)
  const body = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()

  const rawLines = body.split('\n').map((line) => [line])
  printStore.print(rawLines).then((sent) => {
    if (!sent) writePosReceiptWindow(body)
  })
}

function printCashierSalesReportSheet(data) {
  const hotel = (reportHotel.value || 'MRK HOTELS').toUpperCase()
  const lines = []
  lines.push(hotel)
  lines.push('CASHIER SALES REPORT SHEET')
  lines.push(`Period: ${prettyDate(filterValues.from)} - ${prettyDate(filterValues.to)}`)
  for (const f of activeFilterSummary()) lines.push(`${f.label}: ${f.value}`)
  const selected = cashierSheetSectionOptions.filter(o => filterValues[o.key]).map(o => t(o.label))
  if (selected.length) lines.push(`Sections: ${selected.join(', ')}`)
  lines.push('================================')
  for (const row of data.rows || []) {
    if (row.band === 'category') {
      lines.push('')
      lines.push(String(row.label || row.section || '').toUpperCase())
      lines.push('--------------------------------')
      continue
    }
    if (row.band === 'subtotal' || row.band === 'grandtotal') {
      lines.push('--------------------------------')
    }
    const label = String(row.label ?? '')
    const sales = row.sales !== '' && row.sales != null ? formatCell(row.sales, 'money', 'sales') : ''
    if (row.band === 'grandtotal' || row.band === 'subtotal') {
      lines.push(`${label}: ${sales}`)
    } else {
      const qty = row.qty !== '' && row.qty != null ? ` x${row.qty}` : ''
      lines.push(`${label}${qty}`)
      if (sales) lines.push(`  Sales: ${sales}`)
      if (row.collected !== '' && row.collected != null) lines.push(`  Collected: ${formatCell(row.collected,'money','collected')}`)
      if (row.outstanding !== '' && row.outstanding != null) lines.push(`  Outstanding: ${formatCell(row.outstanding,'money','outstanding')}`)
    }
  }
  lines.push('================================')
  lines.push(`Generated: ${new Date().toLocaleString()}`)
  const body = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  printStore.print(body.split('\n').map(l => [l])).then((sent) => { if (!sent) writePosReceiptWindow(body) })
}

/** Opens the 80mm receipt in a window for the browser print dialog (fallback). */
function writePosReceiptWindow(body) {
  const win = window.open('', '_blank')
  if (!win) {
    error.value = t('reportBrowser.openWindowBlocked')
    return
  }
  win.opener = null
  win.document.open()
  win.document.write(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(activeLabel.value)}</title>
<style>
  @page { size: 80mm auto; margin: 2mm; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; }
  body { font-family: 'Courier New', Courier, monospace; font-size: 11px; width: 76mm; }
  .bar { position: sticky; top: 0; display: flex; justify-content: flex-end; padding: 6px; background: #eef1f6; }
  .bar button { border: 1px solid #062a52; background: #062a52; color: #fff; border-radius: 4px; padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer; }
  @media print { .bar { display: none !important; } body { width: auto; } }
  pre { margin: 0; padding: 4px 2px; white-space: pre-wrap; word-break: break-word; line-height: 1.35; }
</style></head><body>
  <div class="bar"><button type="button" onclick="window.print()">${esc(t('reportBrowser.print'))}</button></div>
  <pre>${esc(body)}</pre>
</body></html>`,
  )
  win.document.close()
  win.focus()
  setTimeout(() => win.print(), 350)
}

/** Escapes API text so it can't break the standalone report window's markup. */
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Keeps only the report body: drops screen-only chrome and interactive bits,
 *  plus any selector the printed letterhead replaces (e.g. the on-screen
 *  report title, which the document header already shows). */
function reportBodyHtml(inner, prune = '') {
  const div = document.createElement('div')
  div.innerHTML = inner
  div.querySelectorAll('button, a, input, select').forEach((n) => n.remove())
  if (prune) div.querySelectorAll(prune).forEach((n) => n.remove())
  return div.innerHTML
}

/**
 * Opens a clean, print-ready A4 document of the current POS report.
 * Only the report body inside `.rb-paper` is carried across, wrapped in a
 * purpose-built letterhead — hotel name/logo, report title, the exact filters
 * that produced it (Period, Outlet, User, Category, …), generated-by stamp,
 * KPI summary boxes, a wide professional table and a repeating footer — so
 * the printed sheet reads like a business report, not a web-page copy.
 */
/** Builds the standalone A4 report document (or null when there is nothing to
 *  print), so it can be sent silently through QZ Tray or written into a
 *  print window. */
function buildPosReportDocument({ includeCharts = true } = {}) {
  const paper = document.querySelector('.rb-paper')
  if (!paper || !paper.innerText.trim()) {
    error.value = t('reportBrowser.openWindowEmpty')
    return null
  }

  const clone = paper.cloneNode(true)
  const srcCanvases = paper.querySelectorAll('canvas')
  const dstCanvases = clone.querySelectorAll('canvas')
  srcCanvases.forEach((canvas, i) => {
    const dst = dstCanvases[i]
    if (!dst) return
    try {
      const img = document.createElement('img')
      img.src = canvas.toDataURL('image/png')
      img.alt = 'Chart'
      const rect = canvas.getBoundingClientRect()
      img.style.width = rect.width ? `${Math.round(rect.width)}px` : '100%'
      img.style.maxWidth = '100%'
      img.style.height = 'auto'
      img.style.display = 'block'
      dst.replaceWith(img)
    } catch { /* keep canvas */ }
  })
  if (!includeCharts) clone.querySelectorAll('.rbc').forEach((n) => n.remove())

  const meta = printMetaPairs()
    .map(([k, v]) => (v ? `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>` : ''))
    .join('')
  const period = `${esc(prettyDate(filterValues.from))} — ${esc(prettyDate(filterValues.to))}`
  const logo = reportLogo.value
    ? `<img class="doc-logo" src="${esc(reportLogo.value)}" alt="" />`
    : '<span class="doc-logo-fallback"><i class="fad fa-hotel"></i></span>'
  const address = esc(reportAddress.value)
  const tax = esc(reportTax.value)
  const hotel = esc(reportHotel.value)
  const title = esc(activeLabel.value)
  const madeBy = esc(userName.value)
  const madeAt = esc(new Date().toLocaleString())
  const rowCount = isStockLedger.value ? stockLedgerRowCount.value : (engine.value?.rows?.length ?? 0)
  const body = reportBodyHtml(clone.innerHTML, '.rb-report-head')

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${title} — ${hotel}</title>
<style>
  @page { size: A4 landscape; margin: 13mm 10mm 16mm 10mm; }
  @page { @bottom-left { content: "${hotel} — ${title}"; font-family: Helvetica, Arial, sans-serif; font-size: 8.5pt; color: #64748b; }
           @bottom-right { content: "Page " counter(page) " of " counter(pages); font-family: Helvetica, Arial, sans-serif; font-size: 8.5pt; color: #64748b; } }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: Helvetica, Arial, sans-serif; font-size: 11px; line-height: 1.45; color: #1e293b; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .rpt-bar { position: sticky; top: 0; z-index: 9; display: flex; justify-content: flex-end; gap: 8px; padding: 8px 12px; background: #eef1f6; }
  .rpt-bar button { border: 1px solid #062a52; background: #062a52; color: #fff; border-radius: 5px; padding: 8px 16px; font-size: 13px; font-weight: 700; cursor: pointer; }
  @media print { .rpt-bar { display: none !important; } }
  .sheet { padding: 0 6px 40px; }

  /* ── Letterhead ── */
  .letterhead { display: flex; align-items: center; gap: 16px; padding-bottom: 10px; border-bottom: 2.5px solid #062a52; }
  .doc-logo { height: 56px; max-width: 180px; object-fit: contain; }
  .doc-logo-fallback { display: none; }
  .letterhead-mid { flex: 1; }
  .hotel-name { font-size: 22px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px; color: #062a52; }
  .hotel-tag { font-size: 12px; color: #475569; margin-top: 2px; }
  .letterhead-end { text-align: right; font-size: 9.5px; color: #475569; line-height: 1.5; }
  .letterhead-end b { display: block; color: #062a52; font-size: 10px; }

  /* ── Title block ── */
  .title-row { display: flex; align-items: flex-end; justify-content: space-between; margin: 14px 0 10px; }
  .doc-kicker { font-size: 9.5px; text-transform: uppercase; letter-spacing: 2px; color: #64748b; font-weight: 700; }
  .doc-title { font-size: 21px; font-weight: 800; color: #062a52; margin: 2px 0 0; }
  .doc-stamp { text-align: right; font-size: 10px; color: #475569; line-height: 1.55; }
  .doc-stamp b { color: #1e293b; }

  /* ── Filters that produced this report ── */
  .meta { width: 100%; border-collapse: collapse; margin: 0 0 12px; border: 1px solid #d7dee8; }
  .meta tr { page-break-inside: avoid; }
  .meta th { text-align: left; width: 150px; padding: 3.5px 10px; background: #f1f5f9; color: #475569; font-size: 9.5px; text-transform: uppercase; letter-spacing: .5px; border: 1px solid #e2e8f0; }
  .meta td { padding: 3.5px 10px; border: 1px solid #e2e8f0; font-size: 10.5px; }

  /* ── KPI summary ── */
  .rb-kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 0 0 12px; }
  .rb-kpi { border: 1px solid #d7dee8; border-left: 4px solid #062a52; border-radius: 4px; padding: 6px 12px; background: #f8fafc; }
  .rb-kpi-value { display: block; font-size: 17px; font-weight: 800; color: #062a52; }
  .rb-kpi-label { display: block; font-size: 8.5px; text-transform: uppercase; letter-spacing: .6px; color: #64748b; margin-top: 1px; }

  /* ── The report table ── */
  .table-scroll { overflow: visible !important; margin: 0; }
  table.rb-table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tbody tr, tfoot tr, tbody tr.rb-group-head, tbody tr.rb-group-foot { page-break-inside: avoid; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 7px; vertical-align: top; }
  th { background: #062a52; color: #fff; font-size: 9.5px; text-transform: uppercase; letter-spacing: .4px; text-align: left; }
  td { font-size: 10px; }
  tbody tr:nth-child(even) td { background: #f1f5f9; }
  tbody tr.rb-group-head td { background: #e8eef6; color: #062a52; font-weight: 800; font-size: 10px; text-transform: uppercase; }
  tbody tr.rb-group-sub td { background: #f4f7fb; color: #0f2f4f; font-weight: 700; font-size: 9.5px; text-transform: uppercase; }
  tbody tr.rb-group-grand td { background: #062a52; color: #fff; font-weight: 800; }
  tbody tr.rb-group-foot td { background: #f4f6fa; font-weight: 700; }
  .rb-subtotal-label { color: #475569; }
  .rb-subtotal-value { text-align: right; }
  tfoot td { font-weight: 700; background: #eef2f7; border-top: 2px solid #062a52; }
  .num { text-align: right !important; }
  .rb-empty { color: #64748b; font-style: italic; text-align: center !important; }
  .rbc { margin: 0 0 12px; border: 1px solid #d7dee8; border-radius: 4px; padding: 10px 12px; background: #fcfdff; page-break-inside: avoid; }
  .rbc-head, .rbc-title { display: flex; align-items: center; gap: 8px; }
  .rbc-title { margin: 0 0 8px; font-size: 11px; text-transform: uppercase; letter-spacing: .6px; color: #062a52; }
  .rbc-controls, .rbc-types, .rbc-figures, .rb-chart-toggle { display: none !important; }
  .rbc-summary { display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px; }
  .rbc-total-value { font-size: 18px; font-weight: 800; color: #062a52; }
  .rbc-total-label { font-size: 10px; color: #64748b; text-transform: uppercase; letter-spacing: .4px; }
  .rbc-canvas { width: 100%; }
  .rbc-canvas img, .rbc-canvas canvas { width: 100% !important; max-width: 100%; height: auto !important; display: block; }

  /* ── Ezee stock ledger (the stock-ledger report) ── */
  .ledger-area { margin-top: 2px; }
  .ledger-band { margin: 0 0 14px; }
  .ledger-band-head { background: #e8eef6; color: #062a52; font-weight: 800; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; padding: 5px 8px; margin: 0 0 6px; border: 1px solid #cbd5e1; border-left: 4px solid #062a52; page-break-after: avoid; }
  .ledger-item { margin: 0 0 12px; page-break-inside: avoid; }
  .ledger-item-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 2px 2px 4px; }
  .ledger-item-head strong { font-size: 11px; color: #062a52; }
  .ledger-item-head small { color: #64748b; font-weight: 400; }
  .ledger-item-balance { color: #475569; font-size: 9.5px; white-space: nowrap; }
  .ledger-table { width: 100%; border-collapse: collapse; }
  .ledger-table th, .ledger-table td { border: 1px solid #cbd5e1; padding: 3px 6px; font-size: 9px; }
  .ledger-table th { background: #062a52; color: #fff; font-size: 8.5px; text-transform: uppercase; letter-spacing: .3px; text-align: left; }
  .ledger-table th.num, .ledger-table td.num { text-align: right; }
  .ledger-table tbody tr.movement-in td { background: #f0f9f0; }
  .ledger-table tbody tr.movement-out td { background: #fdf3f3; }
  .ledger-table tbody tr.opening-row td { background: #eef2f7; font-weight: 700; }
  .ledger-table tbody tr:nth-child(even) td { background: transparent; }
  .ledger-table td.mono { font-family: 'Courier New', monospace; }

  /* ── Repeating page footer (browser that lacks @page margin boxes) ── */
  .page-foot { display: none; }
  @media print { .page-foot { display: flex; position: fixed; bottom: 0; left: 0; right: 0; justify-content: space-between; border-top: 1px solid #d7dee8; padding: 5px 2px 0; font-size: 8.5px; color: #64748b; } }
</style>
</head><body>
  <div class="rpt-bar"><button type="button" onclick="window.print()">${esc(t('reportBrowser.print'))}</button></div>
  <div class="sheet">
    <div class="letterhead">
      ${logo}
      <div class="letterhead-mid">
        <div class="hotel-name">${hotel}</div>
        <div class="hotel-tag">${address || 'Food &amp; Beverage Operations'}</div>
      </div>
      ${tax ? `<div class="letterhead-end">${tax.split(' · ').map(p => esc(p)).join(' · ')}</div>` : ''}
    </div>

    <div class="title-row">
      <div>
        <div class="doc-kicker">${esc(t('posReports.docTitle'))}</div>
        <h1 class="doc-title">${title}</h1>
      </div>
      <div class="doc-stamp">
        <div><b>${esc(t('posReports.docPeriod'))}:</b> ${period}</div>
        <div><b>${esc(t('posReports.docPreparedBy'))}:</b> ${madeBy}</div>
        <div><b>${esc(t('posReports.docGeneratedAt'))}:</b> ${madeAt} · ${rowCount} ${esc(t('posReports.docRows'))}</div>
      </div>
    </div>

    <table class="meta"><tbody>${meta}</tbody></table>
    ${body}

    <div class="page-foot"><span>${hotel} — ${title} · ${period}</span><span>${madeBy}</span></div>
  </div>
</body></html>`
}

function openReportWindow() {
  const html = buildPosReportDocument()
  if (!html) return null
  const win = window.open('', '_blank')
  if (!win) {
    error.value = t('reportBrowser.openWindowBlocked')
    return null
  }
  win.opener = null
  win.document.open()
  win.document.write(html)
  win.document.close()
  return win
}

/** Builds the "filters that produced this report" pairs for the print sheet. */
function printMetaPairs() {
  const pairs = []
  const add = (key, value) => {
    if (value === '' || value === null || value === undefined) return
    if (typeof value === 'boolean') value = value ? t('posReports.yes') : t('posReports.no')
    pairs.push([t(key), String(value)])
  }
  add('posReports.docPeriod', `${prettyDate(filterValues.from)} — ${prettyDate(filterValues.to)}`)
  const venueId = String(filterValues.terminal_id || filterValues.outlet_id || '')
  const venue = venueId ? venueOptions.value.find((v) => v.id === venueId)?.label || '' : ''
  add('posReports.outlet', venue)
  const csv = (v) => Array.isArray(v) ? v.join(', ') : v
  const userNames = (Array.isArray(filterValues.user_id)?filterValues.user_id:[filterValues.user_id]).filter(Boolean).map(id => userOptions.value.find(u=>String(u.user_id)===String(id))?.full_name || id)
  if (userNames.length) add('posReports.user', userNames.join(', '))
  const src = (Array.isArray(filterValues.business_source)?filterValues.business_source:[filterValues.business_source]).filter(Boolean).map(v=>businessSources.value[v]||v)
  add('posReports.orderType', src.join(', '))
  const catNames = (Array.isArray(filterValues.category_id)?filterValues.category_id:[filterValues.category_id]).filter(Boolean).map(id => categoryOptions.value.find(c=>String(c.category_id)===String(id))?.category_name || id)
  if (catNames.length) add('posReports.category', catNames.join(', '))
  if (isStockLedger.value) {
    add('posReports.costMethod', stockLedgerCostMethod.value)
    add('posReports.ignoreZeroStock', t('posReports.no'))
  }
  add('posReports.subCategory', csv(filterValues.sub_category))
  add('posReports.department', filterValues.department ? (departmentOptions.value.find((d) => d === filterValues.department) || filterValues.department) : '')
  add('posReports.includeNoCharge', filterValues.include_no_charge === true ? t('posReports.yes') : '')
  add('posReports.menuItem', Array.isArray(filterValues.menu_item) ? filterValues.menu_item.map(id => menuItemOptions.value.find(m=>String(m.value)===String(id))?.label || id).join(', ') : filterValues.menu_item)
  add('posReports.tax', filterValues.tax)
  add('posReports.discount', filterValues.discount)
  add('posReports.payment', filterValues.payment)
  add('posReports.provider', csv(filterValues.provider))
  add('posReports.waiterWiseSales', filterValues.waiter_wise_sales)
  add('posReports.noChargeAccount', csv(filterValues.no_charge_account))
  add('posReports.shiftSession', filterValues.shift_session)
  add('posReports.orderedBy', csv((Array.isArray(filterValues.ordered_by)?filterValues.ordered_by:[filterValues.ordered_by]).filter(Boolean).map(id=>userOptions.value.find(u=>String(u.user_id)===String(id))?.full_name||id)))
  add('posReports.settledBy', csv((Array.isArray(filterValues.settled_by)?filterValues.settled_by:[filterValues.settled_by]).filter(Boolean).map(id=>userOptions.value.find(u=>String(u.user_id)===String(id))?.full_name||id)))
  add('posReports.expenseVoucher', filterValues.voucher)
  return pairs
}

async function exportTable() {
  if (!displayColumns.value.length) {
    error.value = t('reportBrowser.openWindowEmpty')
    return
  }
  exporting.value = true
  error.value = ''
  try {
    await new Promise((r) => setTimeout(r, 250))
    exportCSV(activeReport.value, engine.value.rows || [], displayColumns.value)
  } catch (err) {
    error.value = err?.message || t('common.loadError')
  } finally {
    exporting.value = false
  }
}

async function loadOutlets() {
  outletsLoading.value = true
  try {
    const res = await outletApi.index()
    const raw = res.data?.outlets ?? res.data?.data ?? res.data ?? []
    outlets.value = Array.isArray(raw) ? raw : []
  } catch {
    outlets.value = []
  } finally {
    outletsLoading.value = false
  }
}

async function loadDepartments() {
  departmentsLoading.value = true
  try {
    const res = await departmentApi.index()
    const raw = res.data?.departments ?? res.data?.data ?? res.data ?? []
    departments.value = Array.isArray(raw) ? raw : []
  } catch {
    departments.value = []
  } finally {
    departmentsLoading.value = false
  }
}

async function loadInventoryOptions() {
  inventoryOptionsLoading.value = true
  try {
    const [supplierRes, itemRes] = await Promise.allSettled([
      supplierApi.index({ per_page: 100 }),
      fetchAllInventoryItems(),
    ])
    const supplierRaw = supplierRes.status === 'fulfilled'
      ? (supplierRes.value.data?.data || supplierRes.value.data || [])
      : []
    suppliers.value = Array.isArray(supplierRaw) ? supplierRaw : []
    inventoryItems.value = itemRes.status === 'fulfilled' && Array.isArray(itemRes.value) ? itemRes.value : []
  } finally {
    inventoryOptionsLoading.value = false
  }
}

watch(activeReport, () => {
  filterValues.sub_category = ''
  filterValues.category_id = ''
  filterValues.payment = ''
  filterValues.voucher = ''
  filterValues.item_id = ''
  filterValues.ignore_zero = false
  filterValues.void_user = ''
  filterValues.supplier_id = ''
  filterValues.outlet_to = ''
  filterValues.adjustment_type = ''
  normalizeCategoryFilter()
})

watch(usesDepartments, (now, before) => {
  if (before !== undefined && now !== before) applyReportVenue()
})

watch(() => selectedOutlet.value?.outlet_id, () => {
  applyReportVenue()
  run()
})

watch(outlets, () => {
  if (isInventoryScope.value) applyReportVenue()
})

onMounted(async () => {
  await workingDateStore.ensureLoaded()
  const wd = workingDateStore.workingDate || todayIso()
  filterValues.from = wd
  filterValues.to = wd
  loadReportLogo()
  if (isInventoryScope.value) {
    loadInventoryOptions()
    loadOutlets().then(() => {
      applyReportVenue()
      run()
    })
  } else {
    loadOutlets()
    loadDepartments()
    applySelectedVenue()
    run()
  }
})

function todayIso() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function prettyDate(iso) {
  if (!iso) return '—'
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  const [y, m, d] = parts
  return `${d}/${m}/${y}`
}

const money = (v) => {
  const num = Number(v || 0)
  return `TSh ${num.toLocaleString('en', { maximumFractionDigits: 2 })}`
}
</script>

<style scoped>
/* Reference toolbar: Mandatory Fields + Filter Options cards. */
.posr-toolbar {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  align-items: flex-start;
}
.posr-block {
  flex: 1 1 240px;
  background: #fff;
  border: 1px solid #dbe4ef;
  border-radius: 8px;
  padding: 12px 14px;
  box-shadow: 0 1px 3px rgba(16, 42, 67, 0.08);
}
.posr-block-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--mrk-blue, #005eb8);
  margin-bottom: 10px;
}
.posr-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.posr-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.posr-field > span,
.posr-col-caption {
  font-size: 12px;
  font-weight: 600;
  color: #475569;
}
.posr-check {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.posr-check input[type="checkbox"] {
  width: 16px;
  height: 16px;
  accent-color: var(--mrk-blue, #005eb8);
}
.rb-filter-block {
  position: relative;
  display: flex;
  align-items: center;
}
.rb-filter-block .rb-input {
  width: 100%;
}
.rb-filter-block.rb-off {
  cursor: pointer;
}
.rb-filter-block.rb-off .rb-input {
  opacity: 0.55;
  cursor: pointer;
  /* Disabled selects swallow clicks; let presses fall through to the block so
     the explanation modal opens instead of a dead control. */
  pointer-events: none;
}
.rb-filter-block.rb-off .fa-circle-info {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  color: #6366f1;
  pointer-events: none;
  z-index: 1;
}
.posr-run {
  display: flex;
  align-items: flex-end;
  align-self: stretch;
  gap: 8px;
}
/* Custom report builder. */
.posr-builder {
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: #fff;
  border: 1px solid #dbe4ef;
  border-left: 3px solid var(--mrk-blue, #005eb8);
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 16px;
  box-shadow: 0 1px 3px rgba(16, 42, 67, 0.08);
}
.posr-builder-row {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  align-items: flex-start;
}
.posr-source {
  min-width: 220px;
}
.posr-cols {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  flex: 1 1 260px;
}
.posr-col {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: #334155;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  padding: 3px 10px;
  cursor: pointer;
  user-select: none;
}
.posr-col input {
  accent-color: var(--mrk-blue, #005eb8);
}
/* Engine output (match the PMS Report Browser paper). */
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
.rb-report-head-actions { margin-left: auto; display: inline-flex; gap: 8px; flex-wrap: wrap; }
.rb-chart-toggle {
  border: 1px solid #d7e0ec;
  background: #fff;
  color: #475569;
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.rb-chart-toggle:hover { border-color: #9db4d0; color: var(--mrk-dark, #062a52); }
.posr-template { border: 1px solid #e6ebf2; background: #f8fafc; border-radius: 10px; padding: 12px; margin-bottom: 14px; }
.posr-template-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; font-size: 13px; color: #475569; }
.posr-template-reset { padding: 4px 10px; font-size: 12px; }
@media print { .rb-chart-toggle, .posr-template { display: none !important; } }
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
.rb-loading,
.rb-error,
.rb-empty {
  padding: 24px;
  text-align: center;
  color: #64748b;
}
.rb-error {
  color: #dc2626;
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
.rb-btn-reset {
  background: #fff;
  color: var(--mrk-blue, #005eb8);
}
.rb-btn-primary {
  align-self: flex-end;
}
.rb-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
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
.rb-table .num {
  text-align: right;
}
.rb-total-label {
  font-weight: 600;
  color: #64748b;
}
.rb-table tfoot td {
  font-weight: 700;
  background: #f7fafd;
}
.rb-group-head td {
  background: #062a52;
  color: #fff;
  font-weight: 700;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  padding: 7px 10px;
}
.rb-group-head td i { margin-right: 6px; color: #b0cde9; }
.rb-group-sub td {
  background: #e8eef6;
  color: #0f2f4f;
  font-weight: 700;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  padding: 6px 10px 6px 22px;
}
.rb-group-grand td {
  background: #062a52;
  color: #fff;
  font-weight: 800;
  padding: 6px 10px;
}
.rb-group-foot td {
  background: #eef4fb;
  font-weight: 700;
  color: #1e3a5f;
  padding: 6px 10px;
}
.rb-subtotal-label { text-transform: uppercase; font-size: 11px; letter-spacing: 0.03em; }
.rb-subtotal-value { text-align: right; white-space: nowrap; }
.table-scroll {
  overflow-x: auto;
}

/* ── Ezee stock ledger (the stock-ledger report) ── */
.ledger-band { margin: 0 0 16px; }
.ledger-band-head {
  background: #062a52;
  color: #fff;
  font-weight: 800;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  padding: 7px 10px;
  margin: 0 0 10px;
}
.ledger-item { margin: 0 0 14px; }
.ledger-item-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  padding: 2px 2px 6px;
}
.ledger-item-head strong { font-size: 13px; color: #062a52; }
.ledger-item-head small { color: #64748b; font-weight: 400; }
.ledger-item-balance { color: #475569; font-size: 12px; white-space: nowrap; }
.ledger-table { width: 100%; border-collapse: collapse; }
.ledger-table th, .ledger-table td { border: 1px solid #d7dee8; padding: 5px 8px; }
.ledger-table th {
  background: #062a52;
  color: #fff;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  text-align: left;
}
.ledger-table th.num, .ledger-table td.num { text-align: right; }
.ledger-table tbody tr.movement-in td { background: #f0f9f0; }
.ledger-table tbody tr.movement-out td { background: #fdf3f3; }
.ledger-table tbody tr.opening-row td { background: #eef2f7; font-weight: 700; }
.ledger-table td.mono { font-family: 'Courier New', monospace; font-size: 11px; }
</style>