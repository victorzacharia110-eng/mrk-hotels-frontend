<!--
  CashierOrderSummaryPage — the working day's ticket list.
  Filter tabs for Running / Settled / Voided with search. There is no per-row
  action column: every action (view, settle, freeze/unfreeze, recall, reprint
  receipt/KOT, void) lives in the action bar above the table and runs on the
  orders ticked through the row checkboxes (or the header's select-all box).
-->

<template>
  <div class="sm-page">
    <div class="sm-toolbar">
      <div class="status-tabs">
        <button v-for="tab in filterTabs" :key="tab.key" class="status-tab" :class="{ active: activeTab === tab.key }"
          @click="activeTab = tab.key">
          {{ tab.label }} <span class="n">{{ tab.count }}</span>
        </button>
      </div>
      <span class="spacer"></span>
      <label class="sm-inline-label" for="sum-date">{{ $t('cashier.summary.workingDate') }}</label>
      <OrderDateNav input-id="sum-date" v-model="date" :today="workingDateStore.workingDate"
        :today-label="$t('cashier.takeAway.today')" @change="load" />
      <label class="sm-inline-label" for="sum-type">{{ $t('cashier.summary.orderType') }}</label>
      <select id="sum-type" v-model="typeFilter" class="sm-select sm">
        <option value="">{{ $t('cashier.summary.allTypes') }}</option>
        <option v-for="type in orderTypeOptions" :key="type" :value="type">{{ typeLabel(type) }}</option>
      </select>
      <div class="sm-search">
        <i class="fas fa-search" aria-hidden="true"></i>
        <input v-model="search" type="search" :placeholder="$t('cashier.summary.searchWaiter')" />
      </div>
    </div>

    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <div v-if="supported && !printerState.connected" class="printer-banner">
      <i class="fas fa-plug-circle-xmark" aria-hidden="true"></i>
      <span>{{ printerState.reason || $t('cashier.summary.printerNotConnected') }}</span>
      <button class="sm-btn sm primary" :disabled="connecting" @click="connectFromPage">
        <i class="fas fa-plug"></i> {{ connecting ? $t('common.saving') : $t('cashier.summary.connectPrinter') }}
      </button>
    </div>

    <section class="panel">
      <!--
        Action bar: every order action lives here at the top of the table.
        Tick one order's checkbox (or the header's select-all box) to enable
        the buttons — single-ticket actions need exactly one ticked order,
        void-selected works on every ticked order this role may void.
      -->
      <div class="table-actions">
        <button type="button" class="sm-btn sm ghost" :disabled="!selectedRunningOrders.length"
          :title="$t('cashier.summary.settle')" @click="openSettleSelected">
          <i class="fas fa-money-bill" aria-hidden="true"></i> {{ $t('cashier.summary.settle') }}<template
            v-if="selectedRunningOrders.length > 1"> ({{ selectedRunningOrders.length }})</template>
        </button>
        <button type="button" class="sm-btn sm" :disabled="!canFreezeSelected" :title="$t('storeManager.common.freeze')"
          @click="actOnSingle(freeze)">
          <i class="fas fa-snowflake" aria-hidden="true"></i> {{ $t('storeManager.common.freeze') }}
        </button>
        <button type="button" class="sm-btn sm ghost" :disabled="!singleSelected"
          :title="$t('cashier.summary.reprintReceipt')" @click="actOnSingle(reprint)">
          <i class="fas fa-print" aria-hidden="true"></i> {{ $t('cashier.summary.reprintReceipt') }}
        </button>
        <button type="button" class="sm-btn sm ghost" :disabled="!singleSelected"
          :title="$t('cashier.summary.reprintKot')" @click="actOnSingle(reprintKot)">
          <i class="fas fa-utensils" aria-hidden="true"></i> {{ $t('cashier.summary.reprintKot') }}
        </button>
        <span class="spacer"></span>
        <button type="button" class="sm-btn sm danger-ghost" :disabled="!selectedOrders.length"
          :title="$t('cashier.summary.voidSelected')" @click="openSelectedVoid">
          <i class="fas fa-ban" aria-hidden="true"></i> {{ $t('cashier.summary.void') }}<template
            v-if="selectedOrders.length"> ({{ selectedOrders.length }})</template>
        </button>
      </div>
      <p v-if="!selected.length && !loading" class="table-actions-hint">
        <i class="fas fa-circle-info" aria-hidden="true"></i> {{ $t('cashier.summary.selectToAct') }}
      </p>
      <div class="table-scroll">
        <SkeletonLoader v-if="loading" variant="table" :count="8" :cols="7" />
        <table class="sm-table" v-else>
          <thead>
            <tr>
              <th class="col-check">
                <input type="checkbox" :checked="allPageSelected" :indeterminate.prop="somePageSelected"
                  :disabled="!pagedOrders.length" :aria-label="$t('cashier.summary.selectAll')"
                  :title="$t('cashier.summary.selectAll')" @change="toggleSelectAll" />
              </th>
              <th>{{ $t('cashier.summary.order') }}</th>
              <th>{{ $t('cashier.summary.waiter') }}</th>
              <th>{{ $t('cashier.summary.time') }}</th>
              <th>{{ $t('cashier.summary.table') }}</th>
              <th>{{ $t('cashier.summary.type') }}</th>
              <th>{{ $t('common.status') }}</th>
              <th>{{ $t('cashier.summary.amount') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in pagedOrders" :key="order.order_id" :class="{ 'row-frozen': order.is_frozen }">
              <td class="col-check">
                <input type="checkbox" :value="order.order_id" v-model="selected"
                  :aria-label="$t('cashier.summary.selectOrder')" />
              </td>
              <td>
                <button type="button" class="order-link" @click="openDrawer(order)"
                  :title="$t('cashier.summary.viewOrder')">
                  <strong>{{ order.order_number }}</strong>
                  <i class="fas fa-book-open" aria-hidden="true"></i>
                </button>
                <span v-if="order.is_frozen" class="frozen-tag"><i class="fas fa-snowflake" aria-hidden="true"></i> {{
                  $t('storeManager.common.frozen') }}</span>
                <span v-if="order.is_no_charge" class="nc-tag">{{ $t('cashier.noCharge.tag') }}</span>
                <span v-if="order.status === 'cancelled' && order.void_reason" class="void-reason">
                  <i class="fas fa-circle-exclamation" aria-hidden="true"></i>
                  {{ $t('storeManager.common.reason') }}: {{ order.void_reason }}
                </span>
              </td>
              <td>{{ order.waiter_name || '—' }}</td>
              <td>{{ timeOf(order) }}</td>
              <td>{{ order.table_number || order.room_number || '—' }}</td>
              <td>{{ typeLabel(order.order_type) }}</td>
              <td><span class="chip" :class="chipFor(order)">{{ statusLabel(order) }}</span></td>
              <td>{{ money(order.total_amount) }}</td>
            </tr>
            <tr v-if="!filteredOrders.length">
              <td colspan="8" class="empty"><i class="fas fa-circle-info" aria-hidden="true"></i> {{
                $t('cashier.summary.none') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <PaginationBar :page="page" :last-page="lastPage" @change="page = $event" />
    </section>

    <!-- Order detail drawer: items, total, and settle/edit/void actions -->
    <div v-if="drawerOpen" class="drawer-overlay" @click.self="closeDrawer">
      <aside class="drawer" role="dialog" aria-modal="true" :aria-label="$t('cashier.summary.drawerTitle')">
        <div v-if="drawerOrder" class="drawer-head">
          <div>
            <h2>{{ drawerOrder.order_number }}</h2>
            <p class="drawer-meta">
              <span v-if="drawerOrder.table_number || drawerOrder.room_number"><i class="fas fa-table"
                  aria-hidden="true"></i> {{ drawerOrder.table_number || drawerOrder.room_number }}</span>
              <span v-if="drawerOrder.waiter_name"><i class="fas fa-user" aria-hidden="true"></i> {{
                drawerOrder.waiter_name
                }}</span>
              <span v-if="drawerOrder.guest_name"><i class="fas fa-users" aria-hidden="true"></i> {{
                drawerOrder.guest_name
                }}</span>
              <span v-if="drawerOrder.created_at"><i class="fas fa-clock" aria-hidden="true"></i> {{
                dateTimeOf(drawerOrder)
                }}</span>
            </p>
          </div>
          <button type="button" class="drawer-close" aria-label="Close" @click="closeDrawer">
            <i class="fas fa-xmark"></i>
          </button>
        </div>

        <p v-if="drawerError" class="alert alert-error">{{ drawerError }}</p>

        <div class="drawer-items">
          <div class="drawer-items-head">
            <h3>{{ $t('cashier.summary.itemsTitle') }}</h3>
            <div v-if="isRunning(drawerOrder)" class="drawer-items-tools">
              <button type="button" class="sm-btn sm ghost" :title="$t('cashier.summary.editItems')"
                :aria-label="$t('cashier.summary.editItems')" @click="editing = !editing">
                <i class="fas" :class="editing ? 'fa-check' : 'fa-pen'" aria-hidden="true"></i>
              </button>
              <button type="button" class="sm-btn sm ghost" :title="$t('cashier.summary.addItems')"
                :aria-label="$t('cashier.summary.addItems')" @click="addItems">
                <i class="fas fa-plus" aria-hidden="true"></i>
              </button>
            </div>
          </div>

          <ul v-if="drawerOrder.items?.length" class="drawer-item-list">
            <li v-for="line in drawerOrder.items" :key="line.order_item_id" class="drawer-item"
              :class="{ 'split-selected': splitting && splitLines.includes(line.order_item_id) }">
              <label class="drawer-item-check" v-if="splitting">
                <input type="checkbox" :value="line.order_item_id" v-model="splitLines" :disabled="savingSplit" />
              </label>
              <div class="drawer-item-main">
                <span class="drawer-item-name">{{ line.item_name }}</span>
                <span class="drawer-item-price">{{ money(line.unit_price) }} × {{ line.quantity }}</span>
              </div>
              <div class="drawer-item-right">
                <template v-if="editing">
                  <div class="qty-stepper">
                    <button type="button" class="qty-btn" @click="changeQty(line, -1)" :disabled="savingItem">−</button>
                    <span class="qty-val">{{ line.quantity }}</span>
                    <button type="button" class="qty-btn" @click="changeQty(line, 1)" :disabled="savingItem">+</button>
                  </div>
                  <button type="button" class="sm-btn sm danger-ghost" @click="removeLine(line)" :disabled="savingItem">
                    <i class="fas fa-trash" aria-hidden="true"></i>
                  </button>
                </template>
                <span v-else class="drawer-item-total">{{ money(line.subtotal ?? line.unit_price * line.quantity)
                  }}</span>
              </div>
            </li>
          </ul>
          <p v-else class="drawer-empty"><i class="fas fa-circle-info" aria-hidden="true"></i> {{
            $t('cashier.summary.none')
            }}</p>
        </div>

        <div v-if="splitting" class="drawer-split">
          <p class="drawer-split-hint"><i class="fas fa-scissors" aria-hidden="true"></i> {{
            $t('cashier.summary.splitHint')
            }}</p>
          <div class="drawer-void-actions">
            <button type="button" class="sm-btn sm ghost" :disabled="savingSplit" @click="splitting = false">{{
              $t('common.cancel') }}</button>
            <button type="button" class="sm-btn sm primary" :disabled="savingSplit || !splitLines.length"
              @click="confirmSplit">
              <i class="fas fa-scissors" aria-hidden="true"></i> {{ savingSplit ? $t('common.saving') :
                $t('cashier.summary.splitToNewTicket') }}
            </button>
          </div>
        </div>

        <div v-if="transferring" class="drawer-transfer">
          <label :for="transferTargetId">{{ transferTargetLabel }}</label>
          <SearchableSelect v-if="isRoomTransfer" :id="transferTargetId" v-model="transferTarget"
            :options="transferRoomOptions" :placeholder="$t('cashier.summary.transferRoomPlaceholder')"
            :empty-label="$t('cashier.summary.transferRoomEmpty')" empty-as-hint :disabled="savingTransfer" />
          <!-- Review: "When ORDER TYPE is of a table no the standard procedure
               to transfer to another table should follow that of the DINE IN
               open order page" — so this is the same searchable table picker,
               not a free-text box that accepted any string. -->
          <SearchableSelect v-else :id="transferTargetId" v-model="transferTarget" :options="transferTableOptions"
            :placeholder="$t('cashier.summary.transferPlaceholder')"
            :empty-label="$t('cashier.summary.transferTableEmpty')" :empty-as-hint="true" :force-search="true"
            :disabled="savingTransfer" />
          <p class="drawer-split-hint"><i class="fas fa-right-left" aria-hidden="true"></i> {{ transferHint }}</p>
          <div class="drawer-void-actions">
            <button type="button" class="sm-btn sm ghost" :disabled="savingTransfer" @click="transferring = false">
              {{ $t('common.cancel') }}
            </button>
            <button type="button" class="sm-btn sm primary" :disabled="savingTransfer || !transferTarget"
              @click="confirmTransfer">
              <i class="fas fa-right-left" aria-hidden="true"></i> {{ savingTransfer ? $t('common.saving') :
                $t('cashier.summary.moveTicket') }}
            </button>
          </div>
        </div>

        <div class="drawer-total">
          <span>{{ $t('cashier.summary.total') }}</span>
          <strong>{{ money(drawerOrder?.total_amount ?? 0) }}</strong>
        </div>

        <div v-if="drawerOrder && drawerOrder.status === 'cancelled'" class="drawer-void-info">
          <div><strong>{{ $t('storeManager.common.reason') }}:</strong> {{ drawerOrder.void_reason || '—' }}</div>
          <div v-if="drawerOrder.voided_by_name"><strong>{{ $t('common.by') }}:</strong> {{ drawerOrder.voided_by_name
            }}
          </div>
          <div v-if="drawerOrder.voided_at"><strong>{{ $t('common.at') }}:</strong> {{
            formatDateTime(drawerOrder.voided_at)
            }}</div>
        </div>

        <div v-if="drawerOrder && drawerOrder.status !== 'cancelled' && voidConfirming" class="drawer-void">
          <label :for="voidReasonId">{{ $t('storeManager.common.reason') }}</label>
          <input :id="voidReasonId" v-model.trim="voidReason" type="text" maxlength="255" :disabled="savingVoid"
            :placeholder="$t('storeManager.common.reasonTitle')" />
          <div class="drawer-void-actions">
            <button type="button" class="sm-btn sm ghost" :disabled="savingVoid" @click="voidConfirming = false">{{
              $t('common.cancel') }}</button>
            <button type="button" class="sm-btn sm danger" :disabled="savingVoid || !voidReason" @click="confirmVoid">
              <i class="fas fa-ban" aria-hidden="true"></i> {{ savingVoid ? $t('common.saving') :
                $t('cashier.summary.voidOrder') }}
            </button>
          </div>
        </div>

        <div v-if="drawerOrder && drawerOrder.status !== 'cancelled'" class="drawer-actions">
          <template v-if="!splitting && !transferring && !voidConfirming">
            <button v-if="canVoid(drawerOrder)" type="button" class="sm-btn sm ghost" @click="promptVoid">
              <i class="fas fa-ban" aria-hidden="true"></i> {{ $t('cashier.summary.voidOrder') }}
            </button>
            <!-- Transfer / split only make sense for a bill sitting on a table:
                 a take-away or delivery ticket leaves with the customer. -->
            <template v-if="canMoveBill(drawerOrder)">
              <button type="button" class="sm-btn sm ghost" @click="promptTransfer">
                <i class="fas fa-right-left" aria-hidden="true"></i> {{ $t('cashier.summary.transfer') }}
              </button>
              <button type="button" class="sm-btn sm ghost" @click="promptSplit">
                <i class="fas fa-scissors" aria-hidden="true"></i> {{ $t('cashier.summary.split') }}
              </button>
            </template>
          </template>
          <button v-if="isRunning(drawerOrder)" type="button" class="sm-btn sm primary"
            :disabled="splitting || transferring || voidConfirming" @click="settleFromDrawer">
            <i class="fas fa-money-bill" aria-hidden="true"></i> {{ $t('cashier.summary.settle') }}
          </button>
        </div>
      </aside>
    </div>

    <!-- Settle payment modal: pick cash, a mobile-money wallet or a bank. -->
    <div v-if="payOpen" class="pay-modal-overlay" @click.self="closePay">
      <div class="pay-modal" role="dialog" aria-modal="true">
        <div class="pay-modal-head">
          <h2><i class="fas fa-money-bill-wave" aria-hidden="true"></i> {{ $t('cashier.summary.settleTitle') }}</h2>
          <button type="button" class="pay-modal-close" aria-label="Close" @click="closePay">
            <i class="fas fa-xmark"></i>
          </button>
        </div>

        <p v-if="payError" class="alert alert-error">{{ payError }}</p>

        <div class="pay-summary-card">
          <p v-if="payingOrders.length === 1" class="pay-order-line">
            <strong>{{ payingOrder.order_number }}</strong>
            <span> — {{ payingOrder.table_number || payingOrder.room_number || '—' }}</span>
          </p>
          <template v-else-if="payingOrders.length > 1">
            <p class="pay-order-line">
              {{ $t('cashier.summary.settleSelectedSummary', { count: payingOrders.length }) }}
            </p>
            <p class="void-order-list">
              <span v-for="order in payingOrders" :key="order.order_id" class="void-order-chip">{{ order.order_number
                }}</span>
            </p>
          </template>
          <p class="pay-amount-label">{{ $t('cashier.summary.settleAmount') }}</p>
          <p class="pay-amount">{{ money(payTotal) }}</p>
        </div>

        <form @submit.prevent="confirmPay">
          <!-- Collect cash/mobile/bank, or post the ticket to an in-house room. -->
          <div class="settle-mode" role="tablist" :aria-label="$t('cashier.summary.settleModeLabel')">
            <button type="button" class="mode-btn" :class="{ active: settleMode === 'collect' }" :disabled="savingPay"
              @click="switchMode('collect')">
              <i class="fas fa-money-bill-wave" aria-hidden="true"></i> {{ $t('cashier.summary.settleModeCollect') }}
            </button>
            <button type="button" class="mode-btn" :class="{ active: settleMode === 'room' }" :disabled="savingPay"
              @click="switchMode('room')">
              <i class="fas fa-bed" aria-hidden="true"></i> {{ $t('cashier.summary.settleModeRoom') }}
            </button>
            <button type="button" class="mode-btn" :class="{ active: settleMode === 'creditor' }" :disabled="savingPay"
              @click="switchMode('creditor')">
              <i class="fas fa-file-invoice-dollar" aria-hidden="true"></i> {{ $t('cashier.summary.settleModeCreditor')
                ||
              'CREDITORS' }}
            </button>
            <button type="button" class="mode-btn" :class="{ active: settleMode === 'nocharge' }" :disabled="savingPay"
              @click="switchMode('nocharge')">
              <i class="fas fa-gift" aria-hidden="true"></i> {{ $t('cashier.summary.settleModeNoCharge') || 'NO CHARGES'
              }}
            </button>
          </div>

          <template v-if="settleMode === 'room'">
            <div class="pay-room">
              <label :for="roomPickId">{{ $t('cashier.summary.roomSelectLabel') }}</label>
              <SearchableSelect :id="roomPickId" v-model="postRoom" :options="roomOptions"
                :placeholder="$t('cashier.summary.roomPlaceholder')" :empty-label="$t('cashier.summary.roomNone')"
                :disabled="savingPay" required />
              <p class="room-post-hint"><i class="fas fa-circle-info" aria-hidden="true"></i> {{
                $t('cashier.summary.roomPostHint') }}</p>
            </div>
          </template>
          <template v-else-if="settleMode === 'creditor'">
            <div class="pay-room">
              <label>{{ $t('cashier.summary.creditorAccount') || 'Credit Account' }}</label>
              <select v-model="selectedCreditAccountId" class="sm-input" :disabled="savingPay" required>
                <option value="">{{ $t('common.select') }}</option>
                <option v-for="acc in activeCreditorAccounts" :key="acc.credit_account_id"
                  :value="acc.credit_account_id">
                  {{ acc.name }}
                </option>
              </select>
              <p v-if="!activeCreditorAccounts.length" class="pay-account-hint">
                <i class="fas fa-circle-info" aria-hidden="true"></i>
                {{ $t('cashier.summary.noCreditorAccounts') }}
              </p>
            </div>
          </template>
          <template v-else-if="settleMode === 'nocharge'">
            <div class="pay-room">
              <label>{{ $t('cashier.summary.noChargeAccount') || 'No Charge Account' }}</label>
              <select v-model="selectedCreditAccountId" class="sm-input" :disabled="savingPay" required>
                <option value="">{{ $t('common.select') }}</option>
                <option v-for="acc in activeNoChargeAccounts" :key="acc.credit_account_id"
                  :value="acc.credit_account_id">
                  {{ acc.name }}
                </option>
              </select>
              <p v-if="!activeNoChargeAccounts.length" class="pay-account-hint">
                <i class="fas fa-circle-info" aria-hidden="true"></i>
                {{ $t('cashier.summary.noNoChargeAccounts') }}
              </p>
            </div>
          </template>
          <template v-else>
            <PaymentMethodSelect v-model:method="payMethod" v-model:provider="payProvider" v-model:account="payAccount"
              :methods="PAYMENT_METHODS" :disabled="savingPay" />
            <div v-if="needsRef" class="pay-ref">
              <label :for="payRefId">{{ $t('cashier.summary.refLabel') }}</label>
              <input :id="payRefId" v-model.trim="payRef" type="text"
                :placeholder="$t('cashier.summary.refPlaceholder')" :disabled="savingPay" maxlength="50" />
            </div>
          </template>

          <div class="pay-modal-foot">
            <button type="button" class="btn btn-secondary" :disabled="savingPay" @click="closePay">
              {{ $t('common.cancel') }}
            </button>
            <button type="submit" class="btn btn-primary"
              :disabled="savingPay || (settleMode === 'collect' && needsRef && !payRef) || (settleMode === 'room' && !postRoom) || ((settleMode === 'creditor' || settleMode === 'nocharge') && !selectedCreditAccountId)">
              <i class="fas fa-check"></i>
              {{ savingPay ? $t('common.saving') : settleMode === 'room' ? $t('cashier.summary.roomPostConfirm') :
                (settleMode === 'creditor' || settleMode === 'nocharge') ? ($t('cashier.summary.postToAccount') ||
                  $t('common.confirm')) : $t('cashier.summary.settleConfirm') }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Void only the tickets ticked with the row checkboxes. -->
    <div v-if="selectedVoidOpen" class="pay-modal-overlay" @click.self="closeSelectedVoid">
      <div class="pay-modal" role="dialog" aria-modal="true" :aria-label="$t('cashier.summary.voidSelectedTitle')">
        <div class="pay-modal-head">
          <h2><i class="fas fa-ban" aria-hidden="true"></i> {{ $t('cashier.summary.voidSelectedTitle') }}</h2>
          <button type="button" class="pay-modal-close" aria-label="Close" @click="closeSelectedVoid">
            <i class="fas fa-xmark"></i>
          </button>
        </div>

        <p v-if="selectedVoidError" class="alert alert-error">{{ selectedVoidError }}</p>
        <p class="pay-order-line">
          {{ $t('cashier.summary.voidAllSummary', { count: selectedOrders.length, total: money(selectedVoidTotal) }) }}
        </p>
        <p class="void-order-list" v-if="selectedOrders.length">
          <span v-for="order in selectedOrders" :key="order.order_id" class="void-order-chip">{{ order.order_number
            }}</span>
        </p>

        <div class="pay-ref">
          <label :for="selectedVoidReasonId">{{ $t('storeManager.common.reason') }}</label>
          <input :id="selectedVoidReasonId" v-model.trim="selectedVoidReason" type="text" maxlength="255"
            :disabled="savingSelectedVoid" :placeholder="$t('storeManager.common.reasonTitle')" />
        </div>

        <div class="pay-modal-foot">
          <button type="button" class="btn btn-secondary" :disabled="savingSelectedVoid" @click="closeSelectedVoid">
            {{ $t('common.cancel') }}
          </button>
          <button type="button" class="btn btn-primary" :disabled="savingSelectedVoid || !selectedVoidReason"
            @click="confirmSelectedVoid">
            <i class="fas fa-ban" aria-hidden="true"></i>
            {{ savingSelectedVoid ? $t('common.saving') : $t('cashier.summary.voidAllConfirm', {
              count:
                selectedOrders.length }) }}
          </button>
        </div>
      </div>
    </div>

    <!-- Silent till printing; no browser print dialog. -->
    <div ref="printArea" class="receipt-print"></div>
  </div>
</template>

<script setup>
import '@/pages/cashier/cashier-shared.css'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { cashierApi, orderApi, hotelSettingsApi, tableApi } from '@/api'
import { selectedOutlet } from '@/composables/useOutletContext'
import OrderDateNav from '@/components/cashier/OrderDateNav.vue'
import PaginationBar from '@/components/store/PaginationBar.vue'
import PaymentMethodSelect from '@/components/PaymentMethodSelect.vue'
import SearchableSelect from '@/components/SearchableSelect.vue'
import SkeletonLoader from '@/components/SkeletonLoader.vue'
import { useAuthStore } from '@/stores/auth'
import { useWorkingDateStore } from '@/stores/workingDate'
import { useOrderRealtime } from '@/composables/useOrderRealtime'
import { normalizeCreditAccounts, PAYMENT_METHODS } from '@/utils/payments'
import { creditAccountApi } from '@/api'
import { restorePrinter, printerState, printerSupported } from '@/utils/printer'
import { usePrintSettingsStore } from '@/stores/printSettings'
import { orderPrintLines } from '@/utils/orderPrint'
import { hasPrintableLines } from '@/utils/receipts'
import { formatDateTime, formatOrderDateTime, formatTime } from '@/utils/dates'
import { toast } from '@/utils/toast'

const { t, te } = useI18n()
const authStore = useAuthStore()
const printStore = usePrintSettingsStore()

/** Hotel logo shown on receipts (per-hotel if set, else the generic mark). */
const logoUrl = ref('')
async function loadLogo() {
  try {
    const { data } = await hotelSettingsApi.show()
    logoUrl.value = data?.hotel?.logo_url || ''
  } catch {
    logoUrl.value = ''
  }
}

const orders = ref([])
const loading = ref(true)
const error = ref('')
/** Working date in the hotel's local timezone (not UTC, so night-shift tickets
 *  created just after midnight still land on "today"). The panel defaults to
 *  the Day Close open business date. */
const workingDateStore = useWorkingDateStore()
const date = ref(workingDateStore.workingDate)
const route = useRoute()
const router = useRouter()
const search = ref('')
const typeFilter = ref('')
const activeTab = ref('running')
const printArea = ref(null)
const supported = computed(() => printerSupported() && !!printStore.resolveTillPrinter())
const connecting = ref(false)

const payOpen = ref(false)
const payingOrders = ref([])
const payingOrder = computed(() => payingOrders.value[0] || null)
const payTotal = computed(() => payingOrders.value.reduce((sum, order) => sum + Number(order.total_amount || 0), 0))
const payMethod = ref('cash')
const payProvider = ref('')
const payAccount = ref('')
const payRef = ref('')
const payRefId = `pay-ref-${Date.now()}`
const savingPay = ref(false)
const payError = ref('')

/** Order detail drawer: items list with edit-in-place qty/void/settle actions. */
const drawerOpen = ref(false)
const drawerOrder = ref(null)
const editing = ref(false)
const drawerError = ref('')
const savingItem = ref(false)
const voidConfirming = ref(false)
const voidReason = ref('')
const voidReasonId = `void-reason-${Date.now()}`
const savingVoid = ref(false)

/** Bill split / transfer of a ticket to another table. */
const splitting = ref(false)
const splitLines = ref([])
const savingSplit = ref(false)
const transferring = ref(false)
const transferTarget = ref('')
const transferTargetId = `transfer-target-${Date.now()}`
const savingTransfer = ref(false)

// A room-service ticket moves between rooms; every other bill moves between
// tables (take-away / delivery tickets cannot be moved at all).
const isRoomTransfer = computed(() => drawerOrder.value?.order_type === 'room_service')
const transferRoomOptions = computed(() => roomOptions.value)
const transferTargetLabel = computed(() =>
  isRoomTransfer.value ? t('cashier.summary.transferRoomLabel') : t('cashier.summary.transferPlaceholder'),
)
const transferHint = computed(() =>
  isRoomTransfer.value ? t('cashier.summary.transferRoomHint') : t('cashier.summary.transferHint'),
)

/** "collect" takes cash/mobile/bank; "room" posts the ticket to a folio. */
const settleMode = ref('collect')
const rooms = ref([])
const creditAccounts = ref([])
const activeCreditorAccounts = computed(() =>
  creditAccounts.value.filter((account) => account.type === 'creditor' && account.is_active !== false),
)
const activeNoChargeAccounts = computed(() =>
  creditAccounts.value.filter((account) => account.type === 'no_charge' && account.is_active !== false),
)
const selectedCreditAccountId = ref('')
const postRoom = ref('')
const roomPickId = `room-pick-${Date.now()}`
const roomOptions = computed(() =>
  rooms.value.map((room) => ({
    value: room.room_number,
    label: `${room.room_number} — ${room.guest_name || ''}`,
  })),
)

/** Active tables, loaded for the transfer picker. */
const tables = ref([])

/** Tables held by a live (running, unpaid) ticket in the list being shown —
 *  the same "occupied" map the Dine-In board builds from its own orders. */
const occupiedTables = computed(() => {
  const map = new Map()
  for (const order of orders.value) {
    if (!order.table_number) continue
    if (!isRunning(order)) continue
    const key = String(order.table_number)
    if (!map.has(key)) map.set(key, order.waiter_name || t('orderTaker.otherWaiter'))
  }
  return map
})

async function loadTables() {
  try {
    const res = await tableApi.index({ is_active: 1 })
    const d = res.data
    tables.value = Array.isArray(d) ? d : d?.data || []
  } catch {
    tables.value = []
  }
}

/**
 * Tables a bill can be moved to, built the way the Dine-In board builds its
 * picker: every active table, with the ones held by another live order marked
 * occupied so they cannot be picked by mistake. The bill's own table stays
 * selectable (the board does the same for the waiter holding it).
 */
const transferTableOptions = computed(() => {
  // A free table, or one held by this same waiter, is a valid destination.
  // Comparing against the current TABLE name (as this used to) disabled every
  // occupied table, including the ones this user owns.
  const mine = String(drawerOrder.value?.waiter_name || '').trim().toLowerCase()
  return tables.value.map((table) => {
    const name = String(table.table_name)
    const occupant = occupiedTables.value.get(name)
    const isMine = !occupant || String(occupant).trim().toLowerCase() === mine
    const label = table.section ? `${name} · ${table.section}` : name
    return {
      value: name,
      label: occupant && !isMine ? `${label} — ${t('orderTaker.occupiedBy', { waiter: occupant })}` : label,
      disabled: !isMine,
    }
  })
})

/** A bank transfer needs the statement reference to be recorded on the till. */
const needsRef = computed(() => payMethod.value === 'bank')

// Settled = paid (any method) / billed-to-room / completed.  Voided = cancelled.
// Merged = the emptied source of a merge; it carries no bill of its own, so it
// is neither running (never shows on the floor) nor voided (never a VOID).
// Running = everything else (unpaid, not closed, not yet settled).
const isSettled = (order) => order.status === 'completed' || order.payment_status !== 'unpaid'
const isRunning = (order) => !['cancelled', 'merged'].includes(order.status) && !isSettled(order)

// Only management and the counter roles (cashier / bartender) may void a
// settled / closed bill — the reversal rewrites the day's numbers. Waiters keep
// voiding running tickets only. This mirrors the backend voidOrder policy.
const canVoidSettled = computed(() =>
  ['hotel_admin', 'manager', 'cashier', 'bartender'].includes(authStore.user?.user_role),
)

// Void is available on any running ticket, and on settled/closed bills for the
// counter roles above — exactly the authority the cashier & bartender panels ask.
const canVoid = (order) => order && order.status !== 'cancelled' && (isRunning(order) || canVoidSettled.value)

// Transfer / split apply to a bill that lives somewhere: a table, a room, or a
// bar counter. Take-away and delivery tickets are not placeable, so the panel
// hides those actions for them.
const NON_PLACEABLE_TYPES = ['takeaway', 'delivery']
const canMoveBill = (order) =>
  !!order && !['cancelled', 'merged'].includes(order.status) && !NON_PLACEABLE_TYPES.includes(order.order_type)

const ORDER_TYPE_FILTERS = ['dine_in', 'at_bar', 'room_service', 'delivery', 'no_charge', 'takeaway']
const orderTypeOptions = computed(() => {
  const present = orders.value
    .map((order) => order.order_type)
    .filter(Boolean)
  return [...new Set([...ORDER_TYPE_FILTERS, ...present])]
})

const visibleOrders = computed(() => orders.value)

const filteredOrders = computed(() => {
  const term = search.value.trim().toLowerCase()
  return visibleOrders.value.filter((order) => {
    if (activeTab.value === 'running' && !isRunning(order)) return false
    if (activeTab.value === 'settled' && !isSettled(order)) return false
    if (activeTab.value === 'voided' && order.status !== 'cancelled') return false
    if (typeFilter.value && order.order_type !== typeFilter.value) return false
    if (term && !(order.waiter_name || '').toLowerCase().includes(term)) return false
    return true
  })
})

const page = ref(1)
const PAGE_SIZE = 15
const lastPage = computed(() => Math.max(1, Math.ceil(filteredOrders.value.length / PAGE_SIZE)))
const pagedOrders = computed(() => {
  const p = Math.min(page.value, lastPage.value)
  return filteredOrders.value.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE)
})
watch([search, typeFilter, activeTab], () => {
  page.value = 1
  selected.value = []
})

const filterTabs = computed(() => [
  { key: 'running', label: t('cashier.summary.tabRunning') || 'RUNNING', count: visibleOrders.value.filter(isRunning).length },
  {
    key: 'settled',
    label: t('cashier.summary.tabSettled') || 'SETTLED',
    count: visibleOrders.value.filter(isSettled).length,
  },
  { key: 'voided', label: t('cashier.summary.tabVoided') || 'VOID', count: visibleOrders.value.filter((o) => o.status === 'cancelled').length },
])

function chipFor(order) {
  if (order.status === 'cancelled') return 'cancelled'
  if (isSettled(order)) return 'approved'
  if (order.is_frozen) return 'partial'
  return 'pending'
}

function statusLabel(order) {
  const key = `cashier.delivery.status.${order.status}`
  return te(key) ? t(key) : order.status
}

const TYPE_LABEL_KEYS = {
  dine_in: 'cashier.orderTypes.dineIn',
  at_bar: 'cashier.orderTypes.atBar',
  takeaway: 'cashier.orderTypes.takeAway',
  room_service: 'cashier.orderTypes.roomService',
  delivery: 'cashier.orderTypes.delivery',
  no_charge: 'cashier.orderTypes.noCharge',
}
function typeLabel(type) {
  const key = TYPE_LABEL_KEYS[type] || `cashier.types.${type}`
  return te(key) ? t(key) : type
}

/** Human-readable date + time for the row (the board can show older dates). */
function dateTimeOf(order) {
  return formatOrderDateTime(order.created_at || order.order_date)
}

function timeOf(order) {
  return formatTime(order.created_at || order.order_date)
}

/** Pencil edits in place; + hands the ticket to the New Order screen so the
 *  cashier can add fresh menu lines to the existing bill. */
function addItems() {
  if (!drawerOrder.value) return
  const target = drawerOrder.value
  closeDrawer()
  const routeByType = {
    dine_in: 'cashier-dine-in',
    takeaway: 'cashier-take-away',
    room_service: 'cashier-room-service',
    delivery: 'cashier-delivery',
    no_charge: 'cashier-no-charge',
  }
  const name = routeByType[target.order_type] || 'cashier-dine-in'
  const query = { addToOrder: target.order_id }
  if (target.table_number) query.table = target.table_number
  router.push({ name, query })
}

function money(value) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value ?? 0)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const base = { per_page: 100, outlet_id: selectedOutlet.value?.outlet_id || undefined }

    const fetchAll = async (params) => {
      const all = []
      let pageNo = 1
      for (;;) {
        const { data } = await orderApi.index({ ...params, page: pageNo })
        const rows = data.data || []
        all.push(...rows)
        const info = data.meta || data.pagination || {}
        const last = Number(info.last_page) || (rows.length === params.per_page ? pageNo + 1 : pageNo)
        if (pageNo >= last) break
        pageNo += 1
      }
      return all
    }

    const dated = date.value ? await fetchAll({ ...base, date: date.value }) : await fetchAll(base)
    // Carry-over running tickets from other dates must stay visible so occupied
    // dine-in tables (including billed-to-room/unpaid) can be found and handled.
    const [unpaid, billedToRoom] = await Promise.all([
      fetchAll({ ...base, payment_status: 'unpaid' }),
      fetchAll({ ...base, payment_status: 'billed_to_room' }),
    ])
    const byId = new Map()
    for (const o of [...dated, ...unpaid, ...billedToRoom]) byId.set(o.order_id, o)
    orders.value = [...byId.values()].sort((a, b) => {
      const da = new Date(a.created_at || a.order_date || 0).getTime()
      const db = new Date(b.created_at || b.order_date || 0).getTime()
      return db - da
    })
    // Drop any ticked ids that are no longer on the board (the checkboxes now
    // drive every action, not just void, so any listed status stays tickable).
    selected.value = selected.value.filter((id) =>
      orders.value.some((o) => o.order_id === id),
    )
  } catch (err) {
    error.value = err.response?.data?.message || t('common.loadError')
    orders.value = []
  } finally {
    loading.value = false
  }
}

async function freeze(order) {
  await cashierApi.freeze(order.order_id)
  await load()
}

function resetPayForm() {
  payError.value = ''
  payMethod.value = 'cash'
  payProvider.value = ''
  payAccount.value = ''
  payRef.value = ''
  settleMode.value = 'collect'
  postRoom.value = ''
  selectedCreditAccountId.value = ''
}

/** Opens the payment modal for a running ticket. */
function settle(order) {
  resetPayForm()
  payingOrders.value = [order]
  payOpen.value = true
}

function openSettleSelected() {
  if (!selectedRunningOrders.value.length) return
  resetPayForm()
  payingOrders.value = [...selectedRunningOrders.value]
  payOpen.value = true
}

/**
 * Drawer: lazy-loads the ticket's items the first time it is opened so the
 * list view stays light while the drawer always shows live lines.
 */
async function openDrawer(order) {
  drawerError.value = ''
  editing.value = false
  voidConfirming.value = false
  voidReason.value = ''
  splitting.value = false
  splitLines.value = []
  transferring.value = false
  transferTarget.value = ''
  drawerOrder.value = order
  if (!order.items?.length) {
    try {
      const { data } = await orderApi.show(order.order_id)
      drawerOrder.value = data.order
    } catch (err) {
      drawerError.value = err.response?.data?.message || t('common.loadError')
    }
  }
  drawerOpen.value = true
}

function closeDrawer() {
  if (savingItem.value || savingVoid.value) return
  drawerOpen.value = false
  drawerOrder.value = null
}

/** Settling from the drawer reuses the existing payment modal. */
function settleFromDrawer() {
  const order = drawerOrder.value
  closeDrawer()
  settle(order)
}

/** Steps a line's quantity up/down (minimum 1); stock adjusts live. */
async function changeQty(line, delta) {
  const next = (line.quantity || 1) + delta
  if (next < 1 || !drawerOrder.value || savingItem.value) return
  savingItem.value = true
  drawerError.value = ''
  try {
    const { data } = await orderApi.updateOrderItem(drawerOrder.value.order_id, line.order_item_id, { quantity: next })
    mergeIntoDrawer(data.order)
    toast(t('cashier.summary.itemUpdated'), 'success')
  } catch (err) {
    drawerError.value = err.response?.data?.message || t('common.actionFailed')
  } finally {
    savingItem.value = false
  }
}

/** Removes a line; the item's stock is refunded automatically. */
async function removeLine(line) {
  if (!drawerOrder.value || savingItem.value) return
  savingItem.value = true
  drawerError.value = ''
  try {
    const { data } = await orderApi.removeOrderItem(drawerOrder.value.order_id, line.order_item_id)
    mergeIntoDrawer(data.order)
    toast(t('cashier.summary.itemRemoved'), 'success')
  } catch (err) {
    drawerError.value = err.response?.data?.message || t('common.actionFailed')
  } finally {
    savingItem.value = false
  }
}

/** Replaces the drawer ticket with the fresh response and refreshes the list. */
async function mergeIntoDrawer(order) {
  drawerOrder.value = order
  await load()
}

function promptVoid() {
  voidConfirming.value = true
  splitting.value = false
  transferring.value = false
  voidReason.value = ''
}

/** Voids the ticket with the entered reason; stock is returned. */
async function confirmVoid() {
  if (!drawerOrder.value || !voidReason.value.trim()) {
    drawerError.value = t('cashier.summary.voidReasonRequired')
    return
  }
  savingVoid.value = true
  drawerError.value = ''
  try {
    await orderApi.voidOrder(drawerOrder.value.order_id, {
      reason: voidReason.value.trim(),
      ...(canVoidSettled.value ? { override: true } : {}),
    })
    // closeDrawer refuses while a save is in flight, so release the guard
    // first — otherwise the void succeeds but leaves the stale drawer open.
    savingVoid.value = false
    closeDrawer()
    await load()
    toast(t('cashier.summary.voided'), 'success')
  } catch (err) {
    drawerError.value = err.response?.data?.message || t('common.actionFailed')
  } finally {
    savingVoid.value = false
  }
}

/**
 * Multi-select void: tick the running/unpaid tickets this role may void on the
 * list, then clear just those. Like void-all it honours the active tab + search
 * (the ids are intersected with `filteredOrders`), but it lets the counter pick
 * a subset instead of clearing the whole board.
 */
const selected = ref([])
const selectedVoidOpen = ref(false)
const selectedVoidReason = ref('')
const selectedVoidReasonId = `selected-void-reason-${Date.now()}`
const savingSelectedVoid = ref(false)
const selectedVoidError = ref('')

const selectedOrders = computed(() =>
  filteredOrders.value.filter((order) => selected.value.includes(order.order_id) && canVoid(order)),
)
const selectedVoidTotal = computed(() =>
  selectedOrders.value.reduce((sum, order) => sum + Number(order.total_amount || 0), 0),
)

/* ---------------- Checkbox-driven table actions ----------------
 * The table carries no action column: every button sits in the action bar
 * above it and runs on the ticked orders. Single-ticket actions (view,
 * freeze/unfreeze, recall, reprints) arm only when exactly one listed order
 * is ticked; settle and void-selected work on every ticked running/voidable
 * order. */
const pickedOrders = computed(() =>
  filteredOrders.value.filter((order) => selected.value.includes(order.order_id)),
)
const selectedRunningOrders = computed(() => pickedOrders.value.filter(isRunning))
const singleSelected = computed(() => (pickedOrders.value.length === 1 ? pickedOrders.value[0] : null))
const canFreezeSelected = computed(() => !!singleSelected.value && isRunning(singleSelected.value) && !singleSelected.value.is_frozen)
/** Runs a single-ticket action from the action bar on the one ticked order. */
function actOnSingle(action) {
  if (singleSelected.value) action(singleSelected.value)
}

// Header select-all: ticks (or unticks) every order on the current page.
const allPageSelected = computed(() =>
  pagedOrders.value.length > 0 && pagedOrders.value.every((order) => selected.value.includes(order.order_id)),
)
const somePageSelected = computed(() =>
  !allPageSelected.value && pagedOrders.value.some((order) => selected.value.includes(order.order_id)),
)

function toggleSelectAll() {
  if (allPageSelected.value) {
    const pageIds = new Set(pagedOrders.value.map((order) => order.order_id))
    selected.value = selected.value.filter((id) => !pageIds.has(id))
  } else {
    selected.value = [...new Set([...selected.value, ...pagedOrders.value.map((order) => order.order_id)])]
  }
}

function openSelectedVoid() {
  if (!selectedOrders.value.length) return
  selectedVoidOpen.value = true
  selectedVoidReason.value = ''
  selectedVoidError.value = ''
}

function closeSelectedVoid() {
  if (savingSelectedVoid.value) return
  selectedVoidOpen.value = false
}

async function confirmSelectedVoid() {
  if (savingSelectedVoid.value) return
  if (!selectedVoidReason.value.trim()) {
    selectedVoidError.value = t('cashier.summary.voidReasonRequired')
    return
  }
  const targets = selectedOrders.value
  if (!targets.length) {
    selectedVoidOpen.value = false
    return
  }
  savingSelectedVoid.value = true
  selectedVoidError.value = ''
  const reason = selectedVoidReason.value.trim()
  const override = canVoidSettled.value ? { override: true } : {}
  let done = 0
  let failed = 0
  for (const order of targets) {
    try {
      await orderApi.voidOrder(order.order_id, { reason, ...override })
      done += 1
    } catch {
      failed += 1
    }
  }
  savingSelectedVoid.value = false
  selectedVoidOpen.value = false
  selected.value = []
  await load()
  if (failed) toast(t('cashier.summary.voidAllPartial', { done, total: targets.length, failed }), 'error')
  else toast(t('cashier.summary.voidAllDone', { count: done }), 'success')
}

/** Asks for the target table and moves the whole ticket onto it. */
function promptTransfer() {
  transferring.value = true
  voidConfirming.value = false
  splitting.value = false
  transferTarget.value = ''
}

async function confirmTransfer() {
  if (!drawerOrder.value || !transferTarget.value.trim()) return
  savingTransfer.value = true
  drawerError.value = ''
  try {
    // Room service moves to another room; everything else moves to a table.
    const payload = isRoomTransfer.value
      ? { room_number: transferTarget.value.trim() }
      : { table_number: transferTarget.value.trim() }
    await orderApi.transferOrder(drawerOrder.value.order_id, payload)
    closeDrawer()
    await load()
    toast(t('cashier.summary.transferred'), 'success')
  } catch (err) {
    drawerError.value = err.response?.data?.message || t('common.actionFailed')
  } finally {
    savingTransfer.value = false
  }
}

/** Arms split mode: line checkboxes + a confirmation bar. */
function promptSplit() {
  splitting.value = true
  voidConfirming.value = false
  transferring.value = false
  splitLines.value = []
}

/** Splits the ticked lines onto a fresh ticket on the same table. */
async function confirmSplit() {
  if (!drawerOrder.value || !splitLines.value.length) return
  savingSplit.value = true
  drawerError.value = ''
  try {
    await orderApi.splitOrder(drawerOrder.value.order_id, {
      lines: splitLines.value.map((id) => ({ order_item_id: id })),
    })
    closeDrawer()
    await load()
    toast(t('cashier.summary.splitDone'), 'success')
  } catch (err) {
    drawerError.value = err.response?.data?.message || t('common.actionFailed')
  } finally {
    savingSplit.value = false
  }
}

/**
 * Switches between collecting cash/mobile/bank and posting to a room,
 * lazy-loading the in-house rooms the first time the room mode is opened.
 */
function switchMode(mode) {
  if (mode === 'room' && !rooms.value.length) loadRooms()
  if ((mode === 'creditor' || mode === 'nocharge') && !creditAccounts.value.length) loadCreditAccounts()
  settleMode.value = mode
  selectedCreditAccountId.value = ''
  payError.value = ''
}

/** Loads the in-house rooms the Room Service list uses (occupied rooms). */
async function loadRooms() {
  try {
    const { data } = await orderApi.formOptions()
    rooms.value = data.in_house_guests || []
  } catch {
    rooms.value = []
  }
}

async function loadCreditAccounts() {
  try {
    const { data } = await creditAccountApi.index()
    creditAccounts.value = normalizeCreditAccounts(data)
  } catch {
    creditAccounts.value = []
  }
}

function closePay() {
  if (savingPay.value) return
  payOpen.value = false
  payingOrders.value = []
}

async function finalizeBatchSettle(targets, done, failed, settledOrders, successMessage) {
  savingPay.value = false
  if (done) {
    const settledIds = new Set(settledOrders.map((o) => o.order_id))
    selected.value = selected.value.filter((id) => !settledIds.has(id))
  }
  if (failed) {
    payOpen.value = false
    payingOrders.value = []
    postRoom.value = ''
    await load()
    toast(t('cashier.summary.settlePartial', { done, total: targets.length, failed }), 'error')
    return
  }
  payOpen.value = false
  payingOrders.value = []
  postRoom.value = ''
  if (printStore.printOnSettle) {
    for (const settled of settledOrders) await doPrint(settled, 'receipt')
  }
  await load()
  toast(successMessage, 'success')
}

/**
 * Settles tickets: either posts them to an in-house room folio, or collects
 * payment with the chosen method, then prints receipts for settled tickets.
 */
async function confirmPay() {
  if (!payingOrders.value.length) return
  if (settleMode.value === 'room') return confirmRoomPost()
  if (settleMode.value === 'creditor' || settleMode.value === 'nocharge') return confirmAccountSettle()
  payError.value = ''
  savingPay.value = true
  const targets = [...payingOrders.value]
  let done = 0
  let failed = 0
  const settledOrders = []
  for (const order of targets) {
    try {
      const { data } = await orderApi.pay(order.order_id, {
        method: payMethod.value,
        provider: payProvider.value || null,
        account: payAccount.value || null,
        transaction_reference: payRef.value || null,
      })
      const settled = data.order
      settled._payment = data.payment
      if (!settled.items?.length) {
        const { data: detail } = await orderApi.show(settled.order_id)
        settled.items = detail.order.items
      }
      settledOrders.push(settled)
      done += 1
    } catch {
      failed += 1
    }
  }
  await finalizeBatchSettle(
    targets,
    done,
    failed,
    settledOrders,
    t('cashier.summary.settleDone', { count: done }),
  )
}

async function confirmAccountSettle() {
  if (!payingOrders.value.length || !selectedCreditAccountId.value) return
  payError.value = ''
  savingPay.value = true
  const targets = [...payingOrders.value]
  let done = 0
  let failed = 0
  const settledOrders = []
  for (const order of targets) {
    try {
      const { data } = await orderApi.settleCreditAccount(order.order_id, {
        credit_account_id: selectedCreditAccountId.value,
      })
      const settled = data.order
      if (!settled.items?.length) {
        const { data: detail } = await orderApi.show(settled.order_id)
        settled.items = detail.order.items
      }
      settledOrders.push(settled)
      done += 1
    } catch {
      failed += 1
    }
  }
  await finalizeBatchSettle(
    targets,
    done,
    failed,
    settledOrders,
    t('cashier.summary.settleDone', { count: done }),
  )
}

/** Posts tickets to the chosen in-house room; the charges land on the folio. */
async function confirmRoomPost() {
  if (!payingOrders.value.length || !postRoom.value) return
  payError.value = ''
  savingPay.value = true
  const targets = [...payingOrders.value]
  let done = 0
  let failed = 0
  const settledOrders = []
  for (const order of targets) {
    try {
      const { data } = await orderApi.billToRoom(order.order_id, {
        room_number: postRoom.value,
      })
      const billed = data.order
      if (!billed.items?.length) {
        const { data: detail } = await orderApi.show(billed.order_id)
        billed.items = detail.order.items
      }
      settledOrders.push(billed)
      done += 1
    } catch {
      failed += 1
    }
  }
  await finalizeBatchSettle(
    targets,
    done,
    failed,
    settledOrders,
    failed ? t('cashier.summary.roomPosted') : (targets.length > 1 ? t('cashier.summary.settleDone', { count: done }) : t('cashier.summary.roomPosted')),
  )
}

async function doPrint(order, kind) {
  const hotel = authStore.user?.tenant?.hotel_name || 'MRK HOTELS'
  // KOTs printed here are reprints by definition — the kitchen saw the ticket
  // when the order was sent — so the paper carries the REPRINTED watermark.
  // A CLOSED order's KOT additionally stamps CLOSED ORDER so the kitchen never
  // treats the reprinted ticket as live work.
  const closed = ['completed', 'cancelled'].includes(order.status)
  const opts = kind === 'kot' ? { hotel, reprinted: true, closed } : { hotel }
  if (kind === 'kot') {
    // A reprint of a mixed order has to reach both passes, and a reprint of an
    // order whose lines are all switched off has nothing to reprint, so it is
    // not treated as a printer failure.
    const { failed } = await printStore.printFoodTicketsByStation(
      (station) => orderPrintLines(order, 'kot', { ...opts, station }),
      order.department,
      { logo: logoUrl.value, hasLinesFor: (station) => hasPrintableLines(order, 'kot', { station }) },
    )
    if (failed.length > 0) toast(printerState.reason || t('printer.noPrinter'), 'error')
    return
  }
  // 192 dots = 24mm, half the old 48mm default, so the brand no longer dominates
  // the paper a guest is handed.
  const sent = await printStore.print(await orderPrintLines(order, kind, opts), { logo: logoUrl.value, logoWidth: 192 })
  if (!sent) toast(printerState.reason || t('printer.noPrinter'), 'error')
}

async function connectFromPage() {
  connecting.value = true
  try {
    // Printing goes through QZ Tray, so "Connect" asks it for the printer list
    // and confirms the configured till printer is actually present.
    const ok = await printStore.probePrinter()
    if (ok) toast(t('cashier.summary.printerConnected'), 'success')
    else toast(printerState.reason || t('cashier.summary.connectFailed'), 'error')
  } finally {
    connecting.value = false
  }
}

async function reprint(order) {
  if (!order.items?.length) {
    const { data } = await orderApi.show(order.order_id)
    order = data.order
  }
  doPrint(order, 'receipt')
}

async function reprintKot(order) {
  if (!order.items?.length) {
    const { data } = await orderApi.show(order.order_id)
    order = data.order
  }
  doPrint(order, 'kot')
}

// Real-time refresh: tickets pushed from the floor (new orders, item
// readiness, settlements...) reload the list instantly over the WebSocket.
const { stop: stopOrderUpdates } = useOrderRealtime(() => {
  if (!loading.value && !drawerOpen.value && !payOpen.value) load()
})

watch(() => selectedOutlet.value?.outlet_id, () => {
  load()
}, { immediate: false })

onMounted(async () => {
  await workingDateStore.ensureLoaded()
  const queryDate = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date
  date.value = queryDate || workingDateStore.workingDate
  await load()
  loadTables()
  loadLogo()
  // Refresh state from an already-open QZ Tray session without prompting:
  // connecting here would fire the "Allow this site" dialog on every load.
  restorePrinter()

  const focusId = [route.query.order, route.query.focus].flat().find(Boolean)
  if (!focusId) return
  let target = orders.value.find((o) => o.order_id === focusId)
  if (!target) {
    try {
      const { data } = await orderApi.show(focusId)
      target = data?.order || null
    } catch {
      target = null
    }
  }
  if (!target) return
  if (target.status === 'cancelled') activeTab.value = 'voided'
  else if (isSettled(target)) activeTab.value = 'settled'
  else activeTab.value = 'running'
  await openDrawer(target)
})

onUnmounted(() => {
  stopOrderUpdates()
})
</script>


<style scoped>
.row-frozen td {
  background: #f8fafc;
}

.order-link {
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  color: #00468c;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  font-size: 14px;
}

.order-link:hover {
  color: #00264f;
  text-decoration: underline;
}

.order-link i {
  font-size: 12px;
  opacity: 0.7;
}

.frozen-tag {
  margin-left: 8px;
  font-size: 11px;
  color: #00468c;
  background: #e8f1fa;
  border-radius: 999px;
  padding: 2px 8px;
  font-weight: 700;
}

.nc-tag {
  margin-left: 6px;
  font-size: 11px;
  color: #333333;
  background: #ececec;
  border-radius: 999px;
  padding: 2px 8px;
  font-weight: 700;
}

.void-reason {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  color: #b91c1c;
  line-height: 1.35;
}

.void-reason i {
  margin-right: 4px;
}

.sm-inline-label {
  font-size: 13px;
  color: #475569;
  font-weight: 600;
}

/* Action bar above the table: every order action runs on the ticked rows. */
.table-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid #e2e8f0;
}

.table-actions .spacer {
  flex: 1;
}

.table-actions-hint {
  margin: 0;
  padding: 8px 12px;
  font-size: 12px;
  color: #64748b;
  border-bottom: 1px solid #e2e8f0;
}

.table-actions-hint i {
  margin-right: 6px;
}

/* Multi-select void: row tick boxes + the confirm modal's order list. */
.col-check {
  width: 36px;
  text-align: center;
}

.col-check input {
  width: 16px;
  height: 16px;
  accent-color: #b91c1c;
  cursor: pointer;
}

.col-check input:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.void-order-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0 4px;
}

.void-order-chip {
  font-size: 12px;
  font-weight: 700;
  color: #991b1b;
  background: #fee2e2;
  border-radius: 999px;
  padding: 2px 10px;
}

.sm-toolbar input[type="date"] {
  width: auto;
  flex: 0 0 auto;
  min-width: 170px;
}

.drawer-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 1000;
  display: flex;
  justify-content: flex-end;
}

.drawer {
  width: 100%;
  max-width: 420px;
  height: 100%;
  background: #fff;
  box-shadow: -12px 0 40px rgba(0, 0, 0, 0.18);
  display: flex;
  flex-direction: column;
  padding: 20px 22px;
  gap: 14px;
  overflow-y: auto;
}

.drawer-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.drawer-head h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  color: #0f172a;
}

.drawer-meta {
  margin: 6px 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 13px;
  color: #475569;
}

.drawer-meta span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.drawer-meta i {
  color: #94a3b8;
}

.drawer-close {
  background: none;
  border: none;
  font-size: 18px;
  color: #64748b;
  cursor: pointer;
  padding: 4px;
}

.drawer-items {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.drawer-items-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.drawer-items-head h3 {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

.drawer-items-tools {
  display: flex;
  gap: 6px;
}

.drawer-item-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
}

.drawer-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid #eef2f7;
}

.drawer-item:last-child {
  border-bottom: none;
}

.drawer-item-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.drawer-item-name {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
}

.drawer-item-price {
  font-size: 12px;
  color: #94a3b8;
}

.drawer-item-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.drawer-item-total {
  font-size: 14px;
  font-weight: 700;
  color: #0f172a;
}

.qty-stepper {
  display: inline-flex;
  align-items: center;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  overflow: hidden;
}

.qty-btn {
  width: 28px;
  height: 28px;
  background: #f8fafc;
  border: none;
  cursor: pointer;
  font-size: 15px;
  font-weight: 700;
  color: #334155;
}

.qty-btn:hover:not(:disabled) {
  background: #e2e8f0;
}

.qty-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.qty-val {
  min-width: 34px;
  text-align: center;
  font-weight: 700;
  font-size: 14px;
}

.drawer-empty {
  padding: 14px;
  text-align: center;
  color: #94a3b8;
  font-size: 13px;
  border: 1px dashed #cbd5e1;
  border-radius: 8px;
}

.drawer-total {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 0;
  border-top: 2px solid #0f172a;
  font-size: 15px;
  font-weight: 700;
  color: #0f172a;
}

.drawer-total strong {
  font-size: 20px;
}

.drawer-void {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.drawer-void label {
  font-size: 12px;
  font-weight: 700;
  color: #b91c1c;
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

.drawer-void input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #fca5a5;
  border-radius: 6px;
  font-size: 14px;
}

.drawer-void-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.drawer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.drawer-split,
.drawer-transfer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.drawer-split-hint {
  margin: 0;
  font-size: 12px;
  color: #475569;
  display: flex;
  align-items: center;
  gap: 6px;
}

.drawer-transfer label {
  font-size: 12px;
  font-weight: 700;
  color: #00468c;
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

.drawer-transfer input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #93c5fd;
  border-radius: 6px;
  font-size: 14px;
}

.drawer-item {
  transition: background 0.15s ease;
}

.drawer-item.split-selected {
  background: #eef2ff;
}

.drawer-item-check {
  display: inline-flex;
}

.drawer-item-check input {
  width: 16px;
  height: 16px;
  accent-color: #00468c;
}

.printer-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  margin-bottom: 16px;
  background: #fef3c7;
  border: 1px solid #fde68a;
  border-radius: 8px;
  font-size: 13px;
  color: #92400e;
}

.printer-banner i {
  font-size: 16px;
  color: #d97706;
}

.printer-banner span {
  flex: 1;
}

.pay-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  z-index: 1000;
  padding: 20px;
  overflow-y: auto;
}

.pay-modal {
  background: #fff;
  border-radius: 8px;
  width: 100%;
  max-width: 520px;
  max-height: calc(100vh - 40px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);
}

.pay-modal>form {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 0 24px 24px;
}

.pay-modal-head {
  flex: 0 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 24px 24px 0;
  margin-bottom: 8px;
}

.pay-modal-head h2 {
  font-size: 20px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
}

.pay-modal-head h2 i {
  color: #1e7e34;
}

.pay-modal-close {
  background: none;
  border: none;
  font-size: 18px;
  color: #757575;
  cursor: pointer;
  padding: 4px;
}

.pay-summary-card {
  margin: 12px 0 16px;
  padding: 16px 18px;
  background: #f8fafc;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
}

.pay-order-line {
  margin: 0 0 10px;
  color: #334155;
  font-size: 14px;
  line-height: 1.5;
  word-break: break-word;
}

.pay-amount-label {
  margin: 0;
  font-size: 12px;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  font-weight: 700;
}

.pay-amount {
  margin: 6px 0 0;
  font-size: 32px;
  font-weight: 800;
  color: #0f172a;
  line-height: 1.2;
}

.pay-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 8px;
}

.pay-ref {
  margin-top: 14px;
}

.pay-ref label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: #424242;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  margin-bottom: 6px;
}

.pay-ref input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #d4d4d4;
  border-radius: 6px;
  font-size: 14px;
}

.pay-ref input:focus {
  outline: none;
  border-color: #1e7e34;
  box-shadow: 0 0 0 3px rgba(30, 126, 52, 0.12);
}

.settle-mode {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 16px;
}

.mode-btn {
  width: 100%;
  min-width: 0;
  min-height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 8px;
  border: 1px solid #d4d4d4;
  border-radius: 6px;
  background: #fff;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  overflow-wrap: anywhere;
  color: #424242;
  cursor: pointer;
}

.mode-btn:hover {
  border-color: #1e7e34;
}

.mode-btn.active {
  background: #eafaf1;
  border-color: #1e7e34;
  color: #1e7e34;
}

.mode-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.pay-room {
  margin-top: 14px;
}

.pay-room label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: #424242;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  margin-bottom: 6px;
}

.room-post-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: #757575;
  display: flex;
  align-items: center;
  gap: 6px;
}

.pay-account-hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: #a15c00;
  display: flex;
  align-items: center;
  gap: 6px;
}

@media (max-width: 520px) {
  .pay-modal-overlay {
    padding: 10px;
  }

  .pay-modal {
    max-height: calc(100vh - 20px);
  }

  .pay-modal-head {
    padding: 18px 16px 0;
  }

  .pay-modal>form {
    padding: 0 16px 18px;
  }

  .pay-modal-head h2 {
    font-size: 18px;
  }

  .settle-mode {
    grid-template-columns: 1fr;
  }

  .pay-amount {
    font-size: 28px;
  }
}
</style>
