<!--
  MenuListPage.vue
  Admin list of restaurant/bar menu items with price, cost and margin display.
  Features: department/category/availability filters, search-as-you-type,
  create/edit modal, availability toggle and delete (edit actions are
  permission-gated via canEdit). Authenticated back-office route.
-->

<template>
  <div class="dashboard-page container">
    <!-- Page header: refresh plus permission-gated "new item" button -->
    <div class="page-head">
      <div>
        <h1>{{ $t('menu.title') }}</h1>
        <p class="muted">{{ $t('menu.subtitle') }}</p>
      </div>
      <div class="head-actions">
        <router-link to="/app" class="btn btn-secondary">
          <i class="fas fa-gauge-high"></i> {{ $t('nav.dashboard') }}
        </router-link>
        <button class="btn btn-secondary" @click="load">
          <i class="fas fa-rotate"></i> {{ $t('menu.refresh') }}
        </button>
        <button v-if="canEdit" class="btn btn-secondary" @click="openCategories">
          <i class="fas fa-tags"></i> {{ $t('menu.manageCategories') }}
        </button>
        <button v-if="canEdit" class="btn btn-secondary" @click="openAccompaniments">
          <i class="fas fa-utensils"></i> {{ $t('menu.manageAccompaniments') }}
        </button>
        <button
          v-if="canEdit && bulk.selectedCount > 0"
          class="btn btn-danger"
          @click="showBulkDelete = true"
        >
          <i class="fas fa-trash"></i> {{ $t('common.deleteSelected') }} ({{ bulk.selectedCount }})
        </button>
        <button v-if="canEdit" class="btn btn-primary" @click="openCreate">
          <i class="fas fa-plus"></i> {{ $t('menu.newItem') }}
        </button>
        <TableExportButton filename="menu" :load-all="loadAllMenuItems" />
      </div>
    </div>

    <!-- Global success / error feedback banners -->
    <div v-if="success" class="alert alert-success">{{ success }}</div>
    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <!-- Filter bar: department, category, availability and free-text search -->
    <div class="card filter-bar">
      <div class="filter-grid">
        <div class="form-group">
          <label>{{ $t('common.department') }}</label>
          <SearchableSelect
            v-model="filters.department"
            :options="departmentOptions"
            :empty-label="$t('common.all')"
            @change="load"
          />
        </div>
        <div class="form-group">
          <label>{{ $t('menu.category') }}</label>
          <SearchableSelect
            v-model="filters.category"
            :options="filtersCategoryOptions"
            :empty-label="$t('common.all')"
            force-search
            @change="load"
          />
        </div>
        <div class="form-group">
          <label>{{ $t('menu.available') }}</label>
          <SearchableSelect
            v-model="filters.is_available"
            :options="availabilityOptions"
            :empty-label="$t('common.all')"
            @change="load"
          />
        </div>
        <div class="form-group">
          <label>{{ $t('common.search') }}</label>
          <input
            v-model="filters.search"
            type="text"
            class="input"
            :placeholder="$t('menu.itemNamePlaceholder')"
            @input="triggerSearch"
          />
        </div>
        <div class="filter-actions">
          <button class="btn btn-secondary btn-sm" @click="clearFilters">
            <i class="fas fa-filter-circle-xmark"></i> {{ $t('common.clear') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Loading indicator shown while the list request is in flight -->
    <div v-if="loading" class="alert alert-info">{{ $t('menu.loading') }}</div>

    <!-- Menu items table: name, category, department, price/cost/margin and status -->
    <div v-else class="table-scroll">
      <table class="table">
        <thead>
          <tr>
            <th scope="col" class="bulk-col">
              <input
                v-if="canEdit"
                type="checkbox"
                :checked="bulk.allSelected"
                :indeterminate.prop="bulk.someSelected && !bulk.allSelected"
                :aria-label="$t('common.selectAll')"
                @change="bulk.toggleAll()"
              />
            </th>
            <th scope="col">{{ $t('menu.tableItem') }}</th>
            <th scope="col">{{ $t('menu.category') }}</th>
            <th scope="col">{{ $t('common.department') }}</th>
            <th scope="col">{{ $t('menu.price') }}</th>
            <th scope="col">{{ $t('menu.tableCost') }}</th>
            <th scope="col">{{ $t('menu.margin') }}</th>
            <th scope="col">{{ $t('common.status') }}</th>
            <th scope="col">{{ $t('common.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.menu_item_id">
            <td class="bulk-col">
              <input
                v-if="canEdit"
                type="checkbox"
                :checked="bulk.isSelected(item.menu_item_id)"
                @change="bulk.toggle(item.menu_item_id)"
              />
            </td>
            <td>
              <strong>{{ item.item_name }}</strong>
              <div v-if="item.description" class="muted">{{ item.description }}</div>
              <div v-if="item.linked_item_name" class="muted sync-note">
                {{ $t('menu.syncedTo') }} {{ item.linked_item_name }}
              </div>
            </td>
            <td>{{ humanizeValue(item.category || '-') }}</td>
            <td class="capitalize">{{ humanizeValue(item.department) }}</td>
            <td>
              <span class="price">{{ curCode() }} {{ Number(item.price).toLocaleString() }}</span>
            </td>
            <td>{{ curCode() }} {{ Number(item.cost || 0).toLocaleString() }}</td>
            <td>
              <span v-if="Number(item.cost) > 0">{{ margin(item) }}%</span>
              <span v-else>-</span>
            </td>
            <td>
              <span class="badge" :class="item.is_available ? 'badge-green' : 'badge-red'">
                {{ item.is_available ? $t('menu.available') : $t('menu.unavailable') }}
              </span>
              <span
                v-if="item.is_in_stock === false"
                class="badge badge-red stock-out-badge"
              >
                {{ $t('menu.outOfStock') }}
              </span>
            </td>
            <td>
              <!-- Row actions (availability toggle, edit, delete) only for users with edit rights -->
              <div class="actions">
                <template v-if="canEdit">
                  <button class="btn btn-sm btn-secondary" @click="toggleAvailability(item)">
                    {{ item.is_available ? $t('menu.disable') : $t('menu.enable') }}
                  </button>
                  <button class="btn btn-sm btn-secondary" @click="openHistory(item)"
                    :title="$t('menuAudit.history')" :aria-label="$t('menuAudit.history')">
                    <i class="fas fa-clock-rotate-left"></i>
                  </button>
                  <button class="btn btn-sm btn-secondary" @click="openEdit(item)">
                    <i class="fas fa-pen"></i>
                  </button>
                  <button class="btn btn-sm btn-danger" @click="remove(item)">
                    <i class="fas fa-trash"></i>
                  </button>
                </template>
                <span v-else class="muted">-</span>
              </div>
            </td>
          </tr>
          <tr v-if="!items.length && !loading">
            <td colspan="9" class="muted">{{ $t('menu.empty') }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Server-side pagination controls -->
    <div v-if="meta.total > meta.per_page" class="pagination">
      <button
        class="btn btn-sm btn-secondary"
        :disabled="!meta.prev_page_url"
        @click="goPage(meta.current_page - 1)"
      >
        {{ $t('common.previous') }}
      </button>
      <span class="muted">{{
        $t('common.pageXOfY', { current: meta.current_page, total: meta.last_page })
      }}</span>
      <button
        class="btn btn-sm btn-secondary"
        :disabled="!meta.next_page_url"
        @click="goPage(meta.current_page + 1)"
      >
        {{ $t('common.next') }}
      </button>
    </div>

    <!-- Create / edit menu item modal -->
    <div v-if="showModal" class="modal-overlay" @click.self="closeModal">
      <div class="modal">
        <div class="modal-head">
          <h2>
            <i class="fas fa-book-open"></i>
            {{ editing ? $t('menu.editItem') : $t('menu.newItem') }}
          </h2>
          <button class="modal-close" @click="closeModal"><i class="fas fa-xmark"></i></button>
        </div>

        <div v-if="modalError" class="alert alert-error">{{ modalError }}</div>

        <form @submit.prevent="save">
          <div class="form-grid">
            <div class="form-group form-full">
              <label>{{ $t('menu.itemName') }}</label>
              <input v-model="form.item_name" type="text" class="input" required />
            </div>
            <div class="form-group form-full">
              <label>{{ $t('menu.itemNameSw') }}</label>
              <input
                v-model="form.item_name_sw"
                type="text"
                class="input"
                :placeholder="$t('menu.itemNameSwPlaceholder')"
              />
              <p class="muted">{{ $t('menu.translationHint') }}</p>
            </div>
            <div class="form-group">
              <label>{{ $t('common.department') }} *</label>
              <SearchableSelect v-model="form.department" :options="departmentOptions" @change="onFormDepartmentChange" required />
            </div>
            <div class="form-group form-full">
              <label>{{ $t('menu.syncToStock') }}</label>
              <SearchableSelect
                v-model="form.inventory_item_id"
                :options="inventoryOptions"
                :empty-label="$t('menu.none')"
                :placeholder="$t('menu.searchItems')"
                :searching="inventorySearching"
                force-search
                @search="searchInventory"
              >
                <template #option="{ option }">
                  <span>{{ option.item_name }}</span>
                  <span class="muted">
                    · {{ option.category || $t('inventory.noCategory') }}
                    <template v-if="option.unit"> ({{ option.unit }})</template>
                  </span>
                </template>
              </SearchableSelect>
              <p class="muted">{{ $t('menu.syncToStockHint') }}</p>
            </div>
            <div class="form-group">
              <label>{{ $t('menu.category') }} *</label>
              <SearchableSelect
                v-model="form.category"
                :options="formCategoryOptions"
                :placeholder="$t('menu.namePlaceholder')"
                force-search
              />
              <p class="muted">{{ $t('menu.categoryRequiredHint') }}</p>
            </div>
            <div class="form-group">
              <label>{{ $t('menu.subCategory') }} *</label>
              <SearchableSelect
                v-model="form.sub_category_id"
                :options="formSubCategoryOptions"
                :empty-label="form.category ? $t('menu.pickSubCategory') : $t('menu.pickCategoryFirst')"
                :disabled="!form.category"
                @change="onFormSubCategoryChange"
              />
              <p class="muted">{{ $t('menu.subCategoryRequiredHint') }}</p>
              <!--
                The sub-category used to be reachable only from the "Manage
                categories" button in the page header, which is what made it look
                like the second level did not exist. This puts the way to create
                one directly under the box that needs it: pick a category, and
                the button becomes the next step rather than a hunt.
              -->
              <button
                type="button"
                class="btn btn-link sub-add-inline"
                :disabled="!form.category"
                :title="form.category ? '' : $t('menu.pickCategoryFirst')"
                @click="openCategoriesFromItemForm"
              >
                <i class="fas fa-plus"></i> {{ $t('menu.addSubCategory') }}
              </button>
            </div>
            <div class="form-group">
              <label>{{ $t('menu.priceTzs', { currency: curCode() }) }}</label>
              <input
                v-model.number="form.price"
                type="number"
                min="0"
                step="0.01"
                class="input"
                required
              />
            </div>
            <div class="form-group">
              <label>{{ $t('menu.cost', { currency: curCode() }) }}</label>
              <!--
                A synced item's cost is the inventory record's unit cost: that
                number is maintained on the inventory panel and is not editable
                anywhere else, so this box becomes read-only instead of being a
                second place to change the same figure.
              -->
              <input
                v-model.number="form.cost"
                type="number"
                min="0"
                step="0.01"
                class="input"
                :disabled="syncedToStock"
                :title="syncedToStock ? $t('menu.costSyncedHint') : ''"
              />
              <p v-if="syncedToStock" class="muted">
                <i class="fas fa-link" aria-hidden="true"></i> {{ $t('menu.costSyncedHint') }}
              </p>
            </div>
            <div class="form-group">
              <label>{{ $t('menu.reorderLevel') }}</label>
              <input v-model.number="form.reorder_level" type="number" min="0" step="0.01" class="input" />
              <p class="muted">{{ $t('menu.reorderLevelHint') }}</p>
            </div>
            <div class="form-group">
              <label>{{ $t('menu.available') }}</label>
              <SearchableSelect v-model="form.is_available" :options="formAvailabilityOptions" />
            </div>
            <fieldset class="form-full printer-settings">
              <legend>{{ $t('menu.printerSettings') }}</legend>
              <p class="muted">{{ $t('menu.printerSettingsHint') }}</p>
              <label class="checkbox-row">
                <input v-model="form.print_on_receipt" type="checkbox" />
                <span>{{ $t('menu.printOnReceipt') }}</span>
              </label>
              <label class="checkbox-row">
                <input v-model="form.print_on_order" type="checkbox" />
                <span>{{ $t('menu.printOnOrder') }}</span>
              </label>
              <div class="form-group">
                <label>{{ $t('menu.printerStation') }}</label>
                <SearchableSelect
                  v-model="form.printer_station"
                  :options="printerStationOptions"
                  :disabled="!form.print_on_order"
                />
                <p v-if="!form.print_on_order" class="muted">{{ $t('menu.printerStationOffHint') }}</p>
              </div>
            </fieldset>
            <div class="form-group form-full">
              <label>{{ $t('menu.description') }}</label>
              <textarea v-model="form.description" rows="2" class="textarea"></textarea>
            </div>
            <div class="form-group form-full">
              <label>{{ $t('menu.descriptionSw') }}</label>
              <textarea
                v-model="form.description_sw"
                rows="2"
                class="textarea"
                :placeholder="$t('menu.descriptionSwPlaceholder')"
              ></textarea>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" @click="closeModal">
              {{ $t('common.cancel') }}
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              <i class="fas fa-check"></i> {{ saving ? $t('common.saving') : $t('menu.saveItem') }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Menu category manager modal: per-department tags with order, rename, hide and delete -->
    <div v-if="showCategoryModal" class="modal-overlay" @click.self="closeCategories">
      <div class="modal categories-modal">
        <div class="modal-head">
          <h2>
            <i class="fas fa-tags"></i>
            {{ $t('menu.manageCategories') }}
          </h2>
          <button class="modal-close" @click="closeCategories"><i class="fas fa-xmark"></i></button>
        </div>
        <p class="muted">{{ $t('menu.categoriesHint') }}</p>

        <div v-if="categoryError" class="alert alert-error">{{ categoryError }}</div>
        <div v-if="categoryNotice" class="alert alert-success">{{ categoryNotice }}</div>

        <div class="cat-dept-toggle" role="group">
          <button
            v-for="d in departmentOptions"
            :key="d.value"
            type="button"
            :class="{ active: catDept === d.value }"
            @click="switchCatDept(d.value)"
          >
            {{ d.label }}
          </button>
        </div>

        <form class="cat-add" @submit.prevent="addCategory">
          <input
            v-model="catForm.name"
            type="text"
            class="input"
            maxlength="100"
            :placeholder="$t('menu.namePlaceholder')"
            required
          />
          <button type="submit" class="btn btn-primary" :disabled="savingCategory">
            {{ savingCategory ? $t('common.saving') : $t('menu.addCategory') }}
          </button>
        </form>

        <ul v-if="categories.length" class="cat-list">
          <li
            v-for="(c, i) in categories"
            :key="c.category_id"
            class="cat-row"
            :class="{ 'cat-inactive': !c.is_active }"
          >
            <div class="cat-move">
              <button
                type="button"
                class="icon-btn"
                :disabled="i === 0"
                :title="$t('menu.moveUp')"
                @click="moveCategory(i, -1)"
              >
                <i class="fas fa-chevron-up"></i>
              </button>
              <button
                type="button"
                class="icon-btn"
                :disabled="i === categories.length - 1"
                :title="$t('menu.moveDown')"
                @click="moveCategory(i, 1)"
              >
                <i class="fas fa-chevron-down"></i>
              </button>
            </div>

            <form
              v-if="editingCategoryId === c.category_id"
              class="cat-edit-name"
              @submit.prevent="saveCategoryRename(c)"
            >
              <input v-model="catEditName" type="text" class="input" maxlength="100" autofocus />
            </form>
            <div v-else class="cat-name">
              <strong>{{ c.name }}</strong>
              <span class="muted">· {{ c.item_count }} {{ $t('menu.itemsCount') }}</span>
              <span v-if="c.sub_category_count" class="muted">
                · {{ c.sub_category_count }} {{ $t('menu.subCategoriesCount') }}
              </span>
            </div>

            <div class="cat-actions">
              <button
                v-if="editingCategoryId !== c.category_id"
                type="button"
                class="icon-btn"
                :title="$t('menu.renameCategory')"
                @click="startRename(c)"
              >
                <i class="fas fa-pen"></i>
              </button>
              <button
                v-else
                type="button"
                class="icon-btn"
                :title="$t('common.save')"
                @click="saveCategoryRename(c)"
              >
                <i class="fas fa-check"></i>
              </button>
              <button
                type="button"
                class="icon-btn"
                :class="{ 'is-open': expandedCategoryId === c.category_id }"
                :title="$t('menu.subCategories')"
                @click="toggleSubCategories(c)"
              >
                <i class="fas fa-layer-group"></i>
              </button>
              <button
                type="button"
                class="icon-btn"
                :title="c.is_active ? $t('menu.hideCategory') : $t('menu.showCategory')"
                @click="toggleCategory(c)"
              >
                <i class="fas" :class="c.is_active ? 'fa-eye' : 'fa-eye-slash'"></i>
              </button>
              <button
                type="button"
                class="icon-btn danger"
                :title="$t('menu.deleteCategory')"
                @click="removeCategory(c)"
              >
                <i class="fas fa-trash-can"></i>
              </button>
            </div>

            <!-- The second level: items inside this category. -->
            <div v-if="expandedCategoryId === c.category_id" class="sub-panel">
              <div class="sub-head">
                <strong>{{ $t('menu.subCategories') }}</strong>
                <span class="muted">{{ $t('menu.subCategoriesHint') }}</span>
              </div>

              <form class="sub-add" @submit.prevent="addSubCategory(c)">
                <input
                  v-model="subCategoryName"
                  type="text"
                  class="input"
                  maxlength="100"
                  :placeholder="$t('menu.subCategoryName')"
                />
                <button type="submit" class="btn btn-primary" :disabled="!subCategoryName.trim()">
                  <i class="fas fa-plus"></i> {{ $t('common.add') }}
                </button>
              </form>

              <ul v-if="subCategoriesFor(c.category_id).length" class="sub-list">
                <li v-for="sub in subCategoriesFor(c.category_id)" :key="sub.sub_category_id">
                  <form
                    v-if="editingSubCategoryId === sub.sub_category_id"
                    class="cat-edit-name"
                    @submit.prevent="saveSubCategoryRename(sub)"
                  >
                    <input v-model="subEditName" type="text" class="input" maxlength="100" autofocus />
                  </form>
                  <span v-else>
                    {{ sub.name }}
                    <span class="muted">· {{ sub.item_count }} {{ $t('menu.itemsCount') }}</span>
                  </span>
                  <button
                    v-if="editingSubCategoryId !== sub.sub_category_id"
                    type="button"
                    class="icon-btn"
                    :title="$t('menu.renameCategory')"
                    @click="startSubCategoryRename(sub)"
                  >
                    <i class="fas fa-pen"></i>
                  </button>
                  <button
                    v-else
                    type="button"
                    class="icon-btn"
                    :title="$t('common.save')"
                    @click="saveSubCategoryRename(sub)"
                  >
                    <i class="fas fa-check"></i>
                  </button>
                  <button
                    type="button"
                    class="icon-btn danger"
                    :title="$t('common.delete')"
                    @click="deleteSubCategory(sub)"
                  >
                    <i class="fas fa-trash"></i>
                  </button>
                </li>
              </ul>
              <p v-else class="muted">{{ $t('menu.subCategoriesEmpty') }}</p>
            </div>
          </li>
        </ul>
        <p v-else class="muted">{{ $t('menu.categoriesEmpty') }}</p>
      </div>
    </div>

    <!-- Accompaniment ("served with") registry: the side dishes the POS prompt offers -->
    <AccompanimentManager
      v-if="showAccompanimentModal"
      :department="'restaurant'"
      @close="showAccompanimentModal = false"
    />

    <!-- Confirmation modal for bulk deletion (type DELETE to confirm) -->
    <DeleteConfirmModal
      v-model="showBulkDelete"
      :count="bulk.selectedCount"
      :busy="deleting"
      @confirm="bulkDelete"
    />

    <!-- Who changed this dish, when, and what they changed -->
    <MenuHistoryDrawer
      v-model="showHistory"
      entity-type="menu_item"
      :entity-id="historyItemId"
      :title="historyItemName"
    />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { menuItemApi, menuCategoryApi, menuSubCategoryApi, inventoryApi } from '@/api'
import SearchableSelect from '@/components/SearchableSelect.vue'
import TableExportButton from '@/components/TableExportButton.vue'
import DeleteConfirmModal from '@/components/DeleteConfirmModal.vue'
import AccompanimentManager from '@/components/AccompanimentManager.vue'
import MenuHistoryDrawer from '@/components/MenuHistoryDrawer.vue'
import { useBulkSelection } from '@/composables/useBulkSelection'
import { collectAllRows } from '@/utils/export'

import { useTenantCurrency } from '@/utils/currency'

const { curCode } = useTenantCurrency()

const { t } = useI18n()
const authStore = useAuthStore()

// Permission gate. The reasoning behind the role list lives with it in
// utils/menuAccess.js, which the cashier panel also reads so its link can never
// point at a page this would refuse to open.
const canEdit = computed(() => {
  const role = authStore.user?.user_role
  return ['hotel_admin', 'manager'].includes(role)
})

// Options for the availability field in the create/edit form.
const formAvailabilityOptions = computed(() => [
  { value: true, label: t('menu.available') },
  { value: false, label: t('menu.unavailable') },
])

// List state: items, pagination, filters, and load flags/messages.
const items = ref([])
const page = ref(1)
const meta = ref({
  total: 0,
  per_page: 15,
  current_page: 1,
  last_page: 1,
  prev_page_url: null,
  next_page_url: null,
})
const filters = reactive({ department: '', category: '', is_available: '', search: '' })
const loading = ref(false)
const error = ref('')
const success = ref('')

const bulk = useBulkSelection(() => items.value, { idKey: 'menu_item_id' })
const showBulkDelete = ref(false)
const deleting = ref(false)

// Modal state: create/edit form fields.
const showModal = ref(false)
const editing = ref(false)
const editingId = ref(null)
const saving = ref(false)
const modalError = ref('')
const form = reactive({
  item_name: '',
  // The Kiswahili name and description. Optional, and deliberately separate
  // from the English pair rather than a single field with a language toggle:
  // the English text is the one that identifies the item on the receipt, the
  // stock report and the kitchen ticket, so it must never be a field that can
  // be switched away and lost. Blank Kiswahili falls back to English on read.
  item_name_sw: '',
  category: '',
  // The review requires a category AND a sub-category on every registered item,
  // so the sub-category is part of the form rather than only something the
  // category manager can set afterwards.
  sub_category_id: '',
  department: 'restaurant',
  inventory_item_id: null,
  price: null,
  cost: null,
  reorder_level: null,
  description: '',
  description_sw: '',
  is_available: true,
  // Manager review item 4, PRINTER SETTINGS. A and B are the two print
  // switches; C is which physical printer receives the order ticket. `printer_station`
  // is deliberately not derived from `department`: that is the free-text service
  // line (a spa or laundry service has one too), so it cannot answer which
  // printer. Defaults match every item's behaviour before the setting existed.
  print_on_receipt: true,
  print_on_order: true,
  printer_station: 'kitchen',
})

/** Printer destinations offered for a menu item's order ticket. */
const printerStationOptions = computed(() => [
  { value: 'kitchen', label: t('menu.printerKitchen') },
  { value: 'bar', label: t('menu.printerBar') },
])

// Registered inventory items offered in the "sync to stock" picker so a
// beverage menu item's live quantity can gate waiter orders (best-effort).
const inventoryItems = ref([])
const inventorySearching = ref(false)
const inventoryOptions = computed(() =>
  inventoryItems.value.map((item) => ({
    value: item.item_id,
    item_name: item.item_name,
    label: item.item_name,
    category: item.category || '',
    unit: item.unit || '',
  })),
)

/** Normalises the paginated / array shapes the inventory endpoint returns. */
function inventoryRows(res) {
  const body = res?.data
  if (Array.isArray(body)) return body
  return body?.data || []
}

/** The pagination block of an inventory response, when the endpoint sends one. */
function inventoryMeta(res) {
  return res?.data?.meta || null
}

// How many stock items the picker loads per request. The endpoint caps this at
// 100, so a larger catalogue is stitched together from several pages.
const INVENTORY_PAGE_SIZE = 100

/**
 * Loads the whole stock catalogue into the picker.
 *
 * The list endpoint pages at 100 rows, so loading a single page left every
 * item past the first hundred invisible — which is exactly what made newly
 * added stock seem "missing" from the sync-to-stock dropdown. This walks every
 * page and concatenates them, so the picker holds the full catalogue. A page
 * limit guards against an unbounded loop if the API ever misreports last_page.
 *
 * @param {object} [filters] - Extra query params (e.g. a `search` term).
 */
async function fetchAllInventory(filters = {}) {
  const all = []
  let page = 1
  const maxPages = 50

  while (page <= maxPages) {
    const res = await inventoryApi.index({ ...filters, per_page: INVENTORY_PAGE_SIZE, page })
    const rows = inventoryRows(res)
    all.push(...rows)

    const meta = inventoryMeta(res)
    const lastPage = meta?.last_page ?? 1
    if (page >= lastPage || !rows.length) break
    page += 1
  }

  return all
}

/**
 * Loads stock items for the picker. The whole catalogue is fetched (paged
 * under the hood) so nothing is hidden behind the first page.
 */
async function loadInventoryOptions() {
  try {
    inventoryItems.value = await fetchAllInventory()
  } catch {
    inventoryItems.value = []
  }
  syncCostFromInventory()
}

// Debounced so typing in the picker does not fire a request per keystroke.
let inventorySearchTimer
/**
 * Searches stock items by name as the manager types in the "sync to stock"
 * picker. An empty query restores the full catalogue.
 *
 * @param {string} query - The search text.
 */
function searchInventory(query) {
  clearTimeout(inventorySearchTimer)
  const q = String(query || '').trim()
  if (!q) {
    loadInventoryOptions()
    return
  }
  inventorySearchTimer = setTimeout(async () => {
    inventorySearching.value = true
    try {
      inventoryItems.value = await fetchAllInventory({ search: q })
    } catch {
      // Keep the current list if the search fails.
    } finally {
      inventorySearching.value = false
    }
  }, 350)
}

// The inventory record owns the cost: the unit cost is maintained on the
// inventory panel and cannot be edited from any other screen, so a synced
// item only ever displays it (read-only in the form, auto-filled on select).
const syncedToStock = computed(() => Boolean(form.inventory_item_id))

/**
 * Fills the read-only cost box from the linked stock record. Runs when the
 * sync link is picked and again once the option list has loaded, because an
 * edit modal opens before that request lands.
 */
async function syncCostFromInventory() {
  if (!form.inventory_item_id) return

  let stock = inventoryItems.value.find((item) => item.item_id === form.inventory_item_id)

  // The picker is capped at one page; a linked item beyond it still needs
  // its cost, so ask for that record directly rather than leaving the box
  // blank or holding the previous item's number.
  if (!stock) {
    try {
      const res = await inventoryApi.show(form.inventory_item_id)
      stock = res.data?.item || res.data?.data || res.data || null
    } catch {
      stock = null
    }
  }

  if (stock && stock.unit_cost !== undefined && stock.unit_cost !== null) {
    form.cost = Number(stock.unit_cost)
  }
}

watch(() => form.inventory_item_id, syncCostFromInventory)

// Static dropdown options for department and availability filters.
const departmentOptions = [
  { value: 'restaurant', label: t('common.departments.restaurant', 'Restaurant') },
  { value: 'bar', label: t('common.departments.bar', 'Bar') },
]

const availabilityOptions = [
  { value: 'true', label: t('menu.available') },
  { value: 'false', label: t('menu.unavailable') },
]

/** Fetches the paged menu item list using the current filters. */
async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await menuItemApi.index({
      department: filters.department,
      category: filters.category,
      is_available: filters.is_available || undefined,
      search: filters.search,
      page: page.value,
      per_page: 15,
    })
    items.value = res.data.data || []
    meta.value = res.data
  } catch (err) {
    error.value = err.response?.data?.message || t('menu.loadError')
  } finally {
    loading.value = false
  }
}

/** Computes the gross profit margin percentage for a menu item.
 * @returns {number} rounded margin percent, or 0 when price is missing
 */
function margin(item) {
  const price = Number(item.price)
  const cost = Number(item.cost)
  if (!price || price <= 0) return 0
  return Math.round(((price - cost) / price) * 100)
}

function loadAllMenuItems() {
  return collectAllRows((page, perPage) =>
    menuItemApi.index({
      department: filters.department,
      category: filters.category,
      is_available: filters.is_available || undefined,
      search: filters.search,
      page,
      per_page: perPage,
    }),
  )
}

/** Moves to the given page and reloads. */
function goPage(p) {
  page.value = p
  load()
}

/** Resets all filters and reloads from the first page. */
function clearFilters() {
  page.value = 1
  filters.department = ''
  filters.category = ''
  filters.is_available = ''
  filters.search = ''
  load()
}

/** Search as the user types: reset to page 1 and reload. */
function triggerSearch() {
  page.value = 1
  load()
}

/** Resets the create/edit form back to its empty defaults. */
function resetForm() {
  editing.value = false
  editingId.value = null
  form.item_name = ''
  form.item_name_sw = ''
  form.category = ''
  form.sub_category = ''
  form.sub_category_id = ''
  form.department = 'restaurant'
  form.inventory_item_id = null
  form.price = null
  form.cost = null
  form.reorder_level = null
  form.description = ''
  form.description_sw = ''
  form.is_available = true
  form.print_on_receipt = true
  form.print_on_order = true
  form.printer_station = 'kitchen'
}

function onFormDepartmentChange() {
  form.category = ''
  form.sub_category = ''
  form.sub_category_id = ''
  loadCategories(form.department)
  loadFormSubCategories()
}

/** Opens the create-item modal with a fresh form. */
function openCreate() {
  modalError.value = ''
  resetForm()
  showModal.value = true
  loadCategories(form.department)
  loadInventoryOptions()
  loadFormSubCategories()
}

// The history drawer reads its own record, so opening it needs nothing but the
// id -- a name is only for the heading.
const showHistory = ref(false)
const historyItemId = ref('')
const historyItemName = ref('')

/** Opens the "who changed this" panel for one item. */
function openHistory(item) {
  historyItemId.value = item.menu_item_id
  historyItemName.value = item.item_name
  showHistory.value = true
}

/** Opens the edit modal pre-filled with the selected item. */
function openEdit(item) {
  modalError.value = ''
  editing.value = true
  editingId.value = item.menu_item_id
  form.item_name = item.item_name
  form.item_name_sw = item.item_name_sw || ''
  form.category = item.category || ''
  form.sub_category = item.sub_category || ''
  form.sub_category_id = item.sub_category_id || ''
  form.department = item.department
  form.inventory_item_id = item.inventory_item_id || null
  form.price = item.price
  form.cost = item.cost
  form.reorder_level = item.reorder_level ?? null
  form.description = item.description || ''
  form.description_sw = item.description_sw || ''
  form.is_available = !!item.is_available
  // Older payloads predate the printer settings, so fall back to the same
  // defaults the columns carry rather than leaving the form blank.
  form.print_on_receipt = item.print_on_receipt !== false
  form.print_on_order = item.print_on_order !== false
  form.printer_station = item.printer_station || 'kitchen'
  showModal.value = true
  loadCategories(form.department)
  loadInventoryOptions()
  loadFormSubCategories()
}

/** Closes the create/edit modal. */
function closeModal() {
  showModal.value = false
}

/** Creates or updates the menu item depending on the editing flag. */
async function save() {
  modalError.value = ''
  saving.value = true
  try {
    const payload = {
      ...form,
      inventory_item_id: (form.inventory_item_id === '' || form.inventory_item_id === undefined) ? null : form.inventory_item_id,
      // An untouched translation goes over as null, not ''. The read path treats
      // blank as "fall back to English" either way, but a real NULL is what the
      // column is meant to hold and what a translation-gap report counts.
      item_name_sw: form.item_name_sw.trim() || null,
      description_sw: form.description_sw.trim() || null,
    }
    // The review makes these a must-select on registration. Checked here as well
    // as on the API so the manager is told what is missing while looking at the
    // form, rather than a field-level 422 far below it.
    if (!String(form.category).trim()) {
      modalError.value = t('menu.categoryRequired')
      return
    }
    if (!form.sub_category_id) {
      modalError.value = t('menu.subCategoryRequired')
      return
    }
    if (editing.value) {
      await menuItemApi.update(editingId.value, payload)
      success.value = t('menu.updated')
    } else {
      await menuItemApi.store(payload)
      success.value = t('menu.created')
    }
    showModal.value = false
    await load()
    await loadCategories(form.department)
  } catch (err) {
    modalError.value = flattenError(err)
  } finally {
    saving.value = false
  }
}

/** Flips the availability flag of a menu item. */
async function toggleAvailability(item) {
  error.value = ''
  try {
    await menuItemApi.update(item.menu_item_id, { ...item, is_available: !item.is_available })
    success.value = t('menu.toggled', {
      name: item.item_name,
      status: item.is_available ? t('menu.unavailable') : t('menu.available'),
    })
    await load()
  } catch (err) {
    error.value = flattenError(err)
  }
}

/** Deletes a menu item after confirmation. */
async function remove(item) {
  if (!window.confirm(t('menu.deleteMessage', { name: item.item_name }))) return
  error.value = ''
  try {
    await menuItemApi.destroy(item.menu_item_id)
    success.value = t('menu.deleted', { name: item.item_name })
    await load()
    await loadCategories()
  } catch (err) {
    error.value = flattenError(err)
  }
}

/**
 * Deletes every selected menu item; the typed-confirmation modal guards the action.
 */
async function bulkDelete() {
  error.value = ''
  deleting.value = true
  try {
    const { tried, failed } = await bulk.removeMany((id) => menuItemApi.destroy(id))
    if (failed > 0) {
      error.value = t('menu.bulkDeletePartial', { tried, failed })
    } else if (tried > 0) {
      success.value = t('menu.bulkDeleteSuccess', { count: tried })
    }
    bulk.clear()
    showBulkDelete.value = false
    await load()
    await loadCategories()
  } catch (err) {
    error.value = flattenError(err)
  } finally {
    deleting.value = false
  }
}

// ---- Managed menu categories -------------------------------------------------
// Categories are per-department tags the POS (waiter screen) uses as tappable
// buttons. Backend: GET/POST /menu-categories, PUT .../reorder, PUT/DELETE
// .../{category}. Free-text item categories are reconciled into these tags.

const categories = ref([])
const showCategoryModal = ref(false)
const catDept = ref('restaurant')
const catForm = ref({ name: '' })
const savingCategory = ref(false)
const categoryError = ref('')
const categoryNotice = ref('')
const editingCategoryId = ref(null)
const catEditName = ref('')

/** Category suggestions for the item form, matching its selected department. */
const categoryOptions = computed(() =>
  categories.value.filter((c) => c.department === form.department),
)

/** Category suggestions for the filter bar, any relevant department. */
const filterCategoryOptions = computed(() =>
  categories.value.filter((c) => !filters.department || c.department === filters.department),
)

/** Searchable-dropdown options for the item form (current department). */
const formCategoryOptions = computed(() =>
  categoryOptions.value.map((c) => ({ value: c.name, label: c.name })),
)

/**
 * Sub-categories offered for the category currently chosen on the form.
 *
 * A sub-category belongs to exactly one category, so the list is narrowed to
 * the chosen one. A typed-ahead category that does not exist yet has no
 * sub-categories, which is why the picker also accepts a new name: a manager
 * filing a first item under a brand-new category is not forced to leave.
 */
const formSubCategoryOptions = computed(() => {
  const category = categoryOptions.value.find((c) => c.name === form.category)
  if (!category) return []
  return subCategories.value
    .filter((sub) => sub.category_id === category.category_id)
    .map((sub) => ({ value: sub.sub_category_id, label: sub.name }))
})

/** Mirrors the chosen sub-category's name for the API's legacy text column. */
function onFormSubCategoryChange(id) {
  const sub = subCategories.value.find((s) => s.sub_category_id === id)
  form.sub_category = sub ? sub.name : ''
}

/** Searchable-dropdown options for the filter bar (any relevant department). */
const filtersCategoryOptions = computed(() =>
  filterCategoryOptions.value.map((c) => ({ value: c.name, label: c.name })),
)

/**
 * Pulls every sub-category so the item form's picker can narrow them to the
 * chosen category. Deliberately does not clobber an in-progress category edit:
 * on failure the previously loaded list stays usable.
 */
async function loadFormSubCategories() {
  try {
    const res = await menuSubCategoryApi.index()
    subCategories.value = res.data.data || res.data || []
  } catch {
    // Leave whatever is already loaded; the picker degrades to free text.
  }
}

/** Pulls the ordered category list for a department (best-effort). */
async function loadCategories(dept = catDept.value) {
  try {
    const res = await menuCategoryApi.index({ department: dept })
    categories.value = res.data.data || res.data || []
    categoryError.value = ''
  } catch {
    categories.value = []
  }
}

/** Opens the category manager modal for the field's current department. */
function openCategories() {
  categoryError.value = ''
  categoryNotice.value = ''
  editingCategoryId.value = null
  catDept.value = form.department
  catForm.value.name = ''
  showCategoryModal.value = true
  loadCategories(catDept.value)
}

/** Closes the category manager modal. */
function closeCategories() {
  showCategoryModal.value = false
  editingCategoryId.value = null
  // When the manager was opened from the add/edit item form, a sub-category may
  // have just been created behind it. Refresh that form's dropdown so the new
  // one can be picked straight away — otherwise the sub-category exists but the
  // box they are looking at does not offer it, which is the same "it does not
  // exist" confusion the inline button was added to remove.
  if (showModal.value) {
    loadFormSubCategories()
  }
}

/**
 * Opens the category manager from inside the add/edit item form.
 *
 * The item modal stays open behind it, and closing the manager returns the
 * manager to the form they came from rather than dumping them back on the list
 * with a half-filled item discarded.
 */
function openCategoriesFromItemForm() {
  openCategories()
}

/** Switches the manager's department tab and reloads its tags. */
function switchCatDept(dept) {
  catDept.value = dept
  catForm.value.name = ''
  editingCategoryId.value = null
  loadCategories(dept)
}

/** Creates a category via the free-text field. */
async function addCategory() {
  const name = catForm.value.name.trim()
  if (!name) return
  savingCategory.value = true
  categoryError.value = ''
  try {
    await menuCategoryApi.store({ department: catDept.value, name })
    catForm.value.name = ''
    categoryNotice.value = t('menu.categoryCreated')
    await loadCategories(catDept.value)
  } catch (err) {
    categoryError.value = flattenError(err)
  } finally {
    savingCategory.value = false
  }
}

/** Opens the inline rename input for a category. */
function startRename(c) {
  editingCategoryId.value = c.category_id
  catEditName.value = c.name
}

/** Persists an inline rename (renames propagate to all linked items). */
async function saveCategoryRename(c) {
  const name = catEditName.value.trim()
  if (!name || name === c.name) {
    editingCategoryId.value = null
    return
  }
  categoryError.value = ''
  try {
    await menuCategoryApi.update(c.category_id, { name })
    editingCategoryId.value = null
    categoryNotice.value = t('menu.categoryRenamed')
    await loadCategories(catDept.value)
    await load()
  } catch (err) {
    categoryError.value = flattenError(err)
  }
}

// ---- Sub-categories: the second level of the menu hierarchy ---------------
// A category is a service line and a sub-category is what sits inside it, so
// "Starters" can hold "Soup" and "Salads" instead of every item needing its
// own category. Loaded per expanded category rather than up front: most
// categories have none and there is no need to ask for them until someone
// actually looks.
const expandedCategoryId = ref(null)
const subCategories = ref([])
const subCategoryName = ref('')
// Sub-categories rename inline, exactly like categories do one level up.
const editingSubCategoryId = ref(null)
const subEditName = ref('')

/** The sub-categories of one category, for the open panel. */
function subCategoriesFor(categoryId) {
  return subCategories.value.filter((sub) => sub.category_id === categoryId)
}

/** Opens a category's sub-categories, or closes it if it is already open. */
async function toggleSubCategories(c) {
  if (expandedCategoryId.value === c.category_id) {
    expandedCategoryId.value = null
    return
  }

  expandedCategoryId.value = c.category_id
  subCategoryName.value = ''
  editingSubCategoryId.value = null

  try {
    const res = await menuSubCategoryApi.index({ category_id: c.category_id })
    subCategories.value = res.data.data || res.data || []
  } catch (err) {
    categoryError.value = flattenError(err)
  }
}

/** Creates a sub-category under the open category and clears the input. */
async function addSubCategory(c) {
  const name = subCategoryName.value.trim()
  if (!name) return

  categoryError.value = ''
  try {
    const res = await menuSubCategoryApi.store({ category_id: c.category_id, name })
    subCategories.value.push(res.data.sub_category)
    subCategoryName.value = ''
    // The category row shows a sub-category count, so refresh it.
    await loadCategories(catDept.value)
  } catch (err) {
    categoryError.value = flattenError(err)
  }
}

/** Starts an inline rename of a sub-category. */
function startSubCategoryRename(sub) {
  editingSubCategoryId.value = sub.sub_category_id
  subEditName.value = sub.name
}

/**
 * Persists an inline sub-category rename. The row is patched in place from the
 * API's own response rather than from the typed text, so a name the server
 * squished or rejected cannot drift from what is actually stored.
 */
async function saveSubCategoryRename(sub) {
  const name = subEditName.value.trim()
  if (!name || name === sub.name) {
    editingSubCategoryId.value = null
    return
  }

  categoryError.value = ''
  try {
    const res = await menuSubCategoryApi.update(sub.sub_category_id, { name })
    const saved = res.data?.sub_category
    if (saved) {
      const row = subCategories.value.find((s) => s.sub_category_id === sub.sub_category_id)
      if (row) Object.assign(row, saved)
    }
    editingSubCategoryId.value = null
    categoryNotice.value = t('menu.subCategoryRenamed')
  } catch (err) {
    // Stay in edit mode on failure so the typed name is not lost.
    categoryError.value = flattenError(err)
  }
}

/**
 * Deletes a sub-category. Its items stay on the menu and fall back to having no
 * sub-category, so nothing is lost by tidying the hierarchy.
 */
async function deleteSubCategory(sub) {
  categoryError.value = ''
  try {
    await menuSubCategoryApi.destroy(sub.sub_category_id)
    subCategories.value = subCategories.value.filter((s) => s.sub_category_id !== sub.sub_category_id)
  } catch (err) {
    categoryError.value = flattenError(err)
  }
}

/** Shows/hides a category (hidden tags stop appearing on the POS). */
async function toggleCategory(c) {
  categoryError.value = ''
  try {
    await menuCategoryApi.update(c.category_id, { is_active: !c.is_active })
    await loadCategories(catDept.value)
  } catch (err) {
    categoryError.value = flattenError(err)
  }
}

/** Swaps two categories and persists the new order. */
async function moveCategory(index, direction) {
  const target = index + direction
  if (target < 0 || target >= categories.value.length) return
  const moved = [...categories.value]
  ;[moved[index], moved[target]] = [moved[target], moved[index]]
  categories.value = moved
  try {
    await menuCategoryApi.reorder(
      catDept.value,
      categories.value.map((c) => c.category_id),
    )
  } catch (err) {
    categoryError.value = flattenError(err)
    await loadCategories(catDept.value)
  }
}

/** Deletes a category (linked items are ungrouped only, never removed). */
async function removeCategory(c) {
  if (
    !window.confirm(t('menu.deleteCategoryMessage', { name: c.name, count: c.item_count }))
  ) {
    return
  }
  categoryError.value = ''
  try {
    await menuCategoryApi.destroy(c.category_id)
    categoryNotice.value = t('menu.categoryDeleted')
    await loadCategories(catDept.value)
    await load()
  } catch (err) {
    categoryError.value = flattenError(err)
  }
}

/** Flattens Laravel-style validation errors into a single readable message. */
function flattenError(err) {
  const messages = err.response?.data?.errors
  return messages
    ? Object.values(messages).flat().join(' ')
    : err.response?.data?.message || t('common.actionFailed')
}

// ---- Registered "served with" accompaniments ---------------------------------
// The side dishes (wali, ugali, chips…) the POS offers next to grill-style
// mains, kept per department. Managed by the shared AccompanimentManager so the
// POS "served with" prompt and this page use one identical registry UI.

const showAccompanimentModal = ref(false)

/** Opens the accompaniment registry modal (admins/managers can switch sides). */
function openAccompaniments() {
  showAccompanimentModal.value = true
}

onMounted(load)
</script>

<style scoped>
.dashboard-page {
  padding: 32px 20px;
}

.page-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
}

.page-head h1 {
  font-size: 28px;
  font-weight: 800;
}

.head-actions {
  display: flex;
  gap: 10px;
}

/*
 * The inline "add a sub-category" control under the sub-category box.
 *
 * `btn-link` renders as bare underlined text, which disappears against the form
 * and reads as another hint rather than as the way to create a missing
 * sub-category. This gives it a real control shape: a bordered chip, aligned
 * left under its own field, and clearly disabled until a category is chosen so
 * the order of the two steps is obvious.
 */
.sub-add-inline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  padding: 6px 12px;
  border: 1px dashed #b4b4bc;
  border-radius: 8px;
  background: #f7f7f9;
  color: #005eb8;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.sub-add-inline:hover:not(:disabled) {
  border-color: #005eb8;
  background: #eef5fd;
  text-decoration: none;
}

.sub-add-inline:disabled {
  color: #9a9aa2;
  border-color: #dcdce1;
  background: #fbfbfc;
  cursor: not-allowed;
}

.filter-bar {
  margin-bottom: 16px;
  padding: 16px 20px;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr) auto;
  gap: 12px;
  align-items: end;
}

.filter-actions {
  display: flex;
  gap: 8px;
  padding-bottom: 1px;
}

.muted {
  color: #757575;
  font-size: 12px;
  margin-top: 2px;
}

.sync-note {
  color: #005eb8;
}

.stock-out-badge {
  margin-left: 6px;
}

.capitalize {
  text-transform: capitalize;
}

.bulk-col {
  width: 40px;
}

.bulk-col input[type='checkbox'] {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.price {
  font-weight: 700;
  color: #005eb8;
}

.actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin-top: 20px;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 20px;
}

.modal {
  background: #fff;
  border-radius: 8px;
  width: 100%;
  max-width: 640px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 28px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2);
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.modal-head h2 {
  font-size: 20px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 8px;
}

.modal-head h2 i {
  color: #005eb8;
}

.modal-close {
  background: none;
  border: none;
  font-size: 18px;
  color: #757575;
  cursor: pointer;
  padding: 4px;
}

.modal-close:hover {
  color: #333;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 16px;
}

.form-full {
  grid-column: 1 / -1;
}

/* Manager review item 4: the printer settings sit together because they are one
   decision — whether a ticket is produced, and which printer produces it. */
.printer-settings {
  border: 1px solid var(--border, #dfe3e8);
  border-radius: 6px;
  padding: 12px 14px 14px;
  margin: 4px 0 0;
}

.printer-settings legend {
  font-weight: 600;
  padding: 0 6px;
}

.printer-settings .form-group {
  margin-top: 12px;
  max-width: 320px;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  cursor: pointer;
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

.categories-modal {
  max-width: 560px;
}

.cat-dept-toggle {
  display: flex;
  gap: 8px;
  margin: 16px 0 12px;
}

.cat-dept-toggle button {
  padding: 6px 14px;
  border: 1px solid #ddd;
  border-radius: 20px;
  background: #fff;
  color: #555;
  font-weight: 600;
  cursor: pointer;
}

.cat-dept-toggle button.active {
  background: #005eb8;
  border-color: #005eb8;
  color: #fff;
}

.cat-add {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.cat-add .input {
  flex: 1;
}

.cat-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cat-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #e6e6e6;
  border-radius: 8px;
  background: #fafafa;
}

.cat-row.cat-inactive {
  opacity: 0.55;
}

/* The sub-category panel sits under its category row and spans its width. */
.sub-panel {
  margin: 6px 0 2px 34px;
  padding: 10px 12px;
  border: 1px dashed #d4d4d4;
  border-radius: 8px;
  background: #fff;
}

.sub-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
  font-size: 13px;
}

.sub-add {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}

.sub-add .input {
  flex: 1 1 auto;
  min-width: 0;
}

.sub-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.sub-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 0;
  border-top: 1px solid #f0f0f0;
  font-size: 14px;
}

/* The name (or its rename form) takes the slack so the pen and trash stay
   grouped at the right edge instead of drifting apart across the row. */
.sub-list li > span,
.sub-list li > .cat-edit-name {
  flex: 1;
  min-width: 0;
}

.icon-btn.is-open {
  background: #005eb8;
  color: #fff;
}

.cat-move {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.icon-btn {
  background: none;
  border: 1px solid transparent;
  border-radius: 6px;
  padding: 4px 6px;
  color: #555;
  cursor: pointer;
  font-size: 13px;
}

.icon-btn:hover:not(:disabled) {
  background: #eef3f8;
  border-color: #d8e3ee;
}

.icon-btn.danger:hover {
  background: #fdecea;
  border-color: #f5c6c0;
  color: #c0392b;
}

.icon-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.cat-name {
  flex: 1;
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cat-name .muted {
  font-size: 12px;
}

.cat-edit-name {
  flex: 1;
  margin: 0;
}

.cat-actions {
  display: flex;
  gap: 4px;
}

/* Tablets: 768px is the classic iPad portrait width, so the phone
   treatment below starts at 767px. Without this band a tablet drops
   straight from the full form to a single column. */
@media (min-width: 768px) and (max-width: 1024px) {
  .filter-grid,
  .form-grid {
    grid-template-columns: 1fr 1fr;
  }

  .page-head {
    flex-direction: row;
  }
}

@media (max-width: 767px) {
  .dashboard-page {
    padding: 20px 16px;
  }

  .page-head {
    flex-direction: column;
    align-items: flex-start;
  }

  .filter-grid {
    grid-template-columns: 1fr;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .form-full {
    grid-column: auto;
  }
}
</style>
