import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import RequisitionPage from '@/pages/requisitions/RequisitionPage.vue'
import i18n from '@/locales/i18n'

/**
 * The requisition picker stays department-scoped: it offers the requester's
 * own shelf plus shared store stock, and hides items registered only to other
 * departments. The shelf figure on each option is the requester's balance.
 */

const api = vi.hoisted(() => {
  const mk = () =>
    new Proxy(
      {},
      {
        get(target, prop) {
          if (typeof prop !== 'string') return undefined
          if (!(prop in target)) target[prop] = vi.fn().mockResolvedValue({ data: {} })
          return target[prop]
        },
      },
    )
  return { inventoryOpsApi: mk(), outletApi: mk() }
})

vi.mock('@/api', () => ({ inventoryOpsApi: api.inventoryOpsApi, outletApi: api.outletApi }))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    user: {
      user_role: 'cashier',
      department_id: 'bar-1',
      department: 'Bar',
      full_name: 'Cashier',
    },
    can: () => true,
  }),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

vi.mock('@/utils/reportPrint', () => ({
  printElementSilently: vi.fn().mockResolvedValue(false),
}))

const stubs = {
  CalendarInput: { template: '<div />', props: ['modelValue', 'placeholder', 'min'] },
  SearchableSelect: { template: '<div />', props: ['modelValue', 'options', 'placeholder', 'searchPlaceholder', 'emptyLabel', 'required'] },
  'router-link': { template: '<a><slot /></a>' },
}

function mountPage() {
  setActivePinia(createPinia())
  return mount(RequisitionPage, {
    global: { plugins: [i18n], stubs },
  })
}

describe('RequisitionPage catalogue', () => {
  afterEach(() => vi.clearAllMocks())

  it('trusts server-scoped requisition items for restricted roles', async () => {
    api.inventoryOpsApi.requisitionItems.mockResolvedValue({
      data: {
        data: [
          {
            item_id: 'bar-1',
            item_name: 'Vodka',
            unit: 'BTL',
            quantity_in_stock: 10,
            shelf_quantity_in_stock: 10,
            department_id: 'bar-1',
            departments: [{ department_id: 'bar-1', name: 'Bar' }],
          },
          {
            item_id: 'out-1',
            item_name: 'Lime Juice',
            unit: 'BTL',
            quantity_in_stock: 0,
            shelf_quantity_in_stock: 0,
            reorder_level: 2,
            shelf_status: 'out_of_stock',
            department_id: 'bar-1',
            departments: [{ department_id: 'bar-1', name: 'Bar' }],
          },
          {
            item_id: 'shared-1',
            item_name: 'Mineral Water',
            unit: 'BTL',
            quantity_in_stock: 40,
            shelf_quantity_in_stock: 40,
            department_id: null,
            departments: [],
          },
        ],
        last_page: 1,
      },
    })
    api.inventoryOpsApi.departments.mockResolvedValue({
      data: {
        departments: [
          { department_id: 'bar-1', name: 'Bar' },
          { department_id: 'rest-1', name: 'Restaurant' },
        ],
      },
    })
    api.inventoryOpsApi.indents.mockResolvedValue({ data: { indents: [] } })

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.vm.restricted).toBe(true)
    expect(wrapper.vm.itemOptions.map((option) => option.value)).toEqual(['bar-1', 'out-1', 'shared-1'])
    expect(wrapper.vm.itemOptions.find((option) => option.value === 'bar-1').label).toContain('10 BTL')
    expect(wrapper.vm.itemOptions.find((option) => option.value === 'shared-1').label).toContain('40 BTL')

    const empty = wrapper.vm.itemOptions.find((option) => option.value === 'out-1')
    expect(empty.status).toBe('out_of_stock')
    expect(empty.label).toContain('Out of Stock')
  })

  it('loads every catalogue page instead of stopping at a fixed page cap', async () => {
    const totalPages = 30
    api.inventoryOpsApi.requisitionItems.mockReset()
    api.inventoryOpsApi.requisitionItems.mockImplementation(({ page }) => Promise.resolve({
      data: {
        data: [{
          item_id: `item-${page}`,
          item_name: `Item ${page}`,
          unit: 'PCS',
          quantity_in_stock: 5,
          shelf_quantity_in_stock: 5,
          department_id: 'bar-1',
          departments: [{ department_id: 'bar-1', name: 'Bar' }],
        }],
        last_page: totalPages,
      },
    }))
    api.inventoryOpsApi.departments.mockResolvedValue({
      data: { departments: [{ department_id: 'bar-1', name: 'Bar' }] },
    })
    api.inventoryOpsApi.indents.mockResolvedValue({ data: { indents: [], meta: { total: 0, last_page: 1 } } })

    const wrapper = mountPage()
    await flushPromises()

    expect(api.inventoryOpsApi.requisitionItems).toHaveBeenCalledTimes(totalPages)
    expect(api.inventoryOpsApi.requisitionItems).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: totalPages }),
    )
    expect(wrapper.vm.itemOptions).toHaveLength(totalPages)
  })

  it('shows loading, not the empty-department claim, while the catalogue is still loading', async () => {
    let resolveItems
    api.inventoryOpsApi.requisitionItems.mockReset()
    api.inventoryOpsApi.requisitionItems.mockReturnValue(new Promise((resolve) => { resolveItems = resolve }))
    api.inventoryOpsApi.departments.mockResolvedValue({ data: { departments: [] } })
    api.inventoryOpsApi.indents.mockResolvedValue({ data: { indents: [], meta: { total: 0, last_page: 1 } } })

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.vm.itemsLoading).toBe(true)
    expect(wrapper.vm.itemEmptyLabel).toBe(i18n.global.t('common.loading'))
    expect(wrapper.vm.itemEmptyLabel).not.toBe(i18n.global.t('requisitionPanel.noDeptItems'))

    resolveItems({ data: { data: [], last_page: 1 } })
    await flushPromises()

    expect(wrapper.vm.itemsLoading).toBe(false)
    expect(wrapper.vm.itemEmptyLabel).toBe(i18n.global.t('requisitionPanel.noDeptItems'))
  })

  it('shows the fetch error instead of claiming the department has no items', async () => {
    api.inventoryOpsApi.requisitionItems.mockReset()
    api.inventoryOpsApi.requisitionItems.mockRejectedValue(new Error('offline'))
    api.inventoryOpsApi.departments.mockResolvedValue({ data: { departments: [] } })
    api.inventoryOpsApi.indents.mockResolvedValue({ data: { indents: [], meta: { total: 0, last_page: 1 } } })

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.vm.itemsError).toBe(i18n.global.t('requisitionPanel.failed'))
    expect(wrapper.vm.itemEmptyLabel).toBe(i18n.global.t('requisitionPanel.failed'))
  })

  it('drops the search bar and business-date column but shows the date count', async () => {
    api.inventoryOpsApi.requisitionItems.mockResolvedValue({ data: { data: [], last_page: 1 } })
    api.inventoryOpsApi.departments.mockResolvedValue({ data: { departments: [] } })
    api.inventoryOpsApi.indents.mockResolvedValue({
      data: {
        indents: [{
          indent_id: 'indent-1',
          indent_number: 'RQ-2026-0001',
          status: 'pending',
          department_name: 'Bar',
          outlet_name: 'Main Bar',
          cost_value: 1000,
        }],
        meta: { total: 1, last_page: 1 },
      },
    })

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('.rq-search').exists()).toBe(false)
    const headings = wrapper.findAll('th').map((th) => th.text())
    expect(headings).not.toContain(i18n.global.t('requisitionPanel.businessDate'))
    expect(headings).toEqual([
      i18n.global.t('requisitionPanel.sn'),
      i18n.global.t('requisitionPanel.department'),
      i18n.global.t('requisitionPanel.outlet'),
      i18n.global.t('requisitionPanel.costValue'),
    ])
    expect(wrapper.find('.rq-count').exists()).toBe(true)
  })

  it('reads stock from the supplying store shelf for the selected store', async () => {
    api.outletApi.index.mockResolvedValue({
      data: {
        outlets: [
          {
            outlet_id: 'store-1',
            name: 'Main Store',
            type: 'store',
            stock_department: { department_id: 'shelf-main', name: 'Main Store' },
          },
          {
            outlet_id: 'store-2',
            name: 'Annex Store',
            type: 'store',
            stock_department: { department_id: 'shelf-annex', name: 'Annex Store' },
          },
        ],
      },
    })
    api.inventoryOpsApi.requisitionItems.mockResolvedValue({
      data: {
        data: [{
          item_id: 'vodka-1',
          item_name: 'Vodka',
          unit: 'BTL',
          quantity_in_stock: 18,
          shelf_quantity_in_stock: 13,
          department_id: 'bar-1',
          departments: [{ department_id: 'bar-1', name: 'Bar' }],
        }],
        last_page: 1,
      },
    })
    api.inventoryOpsApi.departments.mockResolvedValue({ data: { departments: [] } })
    api.inventoryOpsApi.indents.mockResolvedValue({ data: { indents: [], meta: { total: 0, last_page: 1 } } })
    api.inventoryOpsApi.storeIndent.mockResolvedValue({ data: { indent: { indent_id: 'i-1' } } })

    const wrapper = mountPage()
    await flushPromises()

    expect(api.inventoryOpsApi.requisitionItems).toHaveBeenCalledWith(
      expect.objectContaining({ source_department_id: 'shelf-annex' }),
    )
    expect(wrapper.vm.itemOptions[0].quantity).toBe(13)
    expect(wrapper.vm.supplyStoreName).toBe('Annex Store')

    wrapper.vm.form.source_department_id = 'shelf-main'
    await flushPromises()

    expect(api.inventoryOpsApi.requisitionItems).toHaveBeenLastCalledWith(
      expect.objectContaining({ source_department_id: 'shelf-main' }),
    )
    expect(wrapper.vm.supplyStoreName).toBe('Main Store')
  })
})
