import { describe, it, expect, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import StoreDashboardPage from '@/pages/store/StoreDashboardPage.vue'
import i18n from '@/locales/i18n'

const api = vi.hoisted(() => {
  const mk = () =>
    new Proxy({}, {
      get(target, prop) {
        if (typeof prop !== 'string') return undefined
        if (!(prop in target)) target[prop] = vi.fn().mockResolvedValue({ data: { data: [], meta: {} } })
        return target[prop]
      },
    })
  return { inventoryApi: mk(), inventoryOpsApi: mk(), goodsReceivedNoteApi: mk() }
})

vi.mock('@/api', () => ({
  inventoryApi: api.inventoryApi,
  inventoryOpsApi: api.inventoryOpsApi,
  goodsReceivedNoteApi: api.goodsReceivedNoteApi,
}))

vi.mock('@/composables/useStockRealtime', () => ({
  useStockRealtime: () => ({ stop: vi.fn() }),
}))

async function mountPage() {
  setActivePinia(createPinia())
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/store', name: 'store-dashboard', component: { template: '<div />' } },
      { path: '/store/items', name: 'store-items', component: { template: '<div />' } },
      { path: '/store/low-stock', name: 'store-low-stock', component: { template: '<div />' } },
      { path: '/store/requisitions', name: 'store-requisitions', component: { template: '<div />' } },
      { path: '/store/indents', name: 'store-indents', component: { template: '<div />' } },
      { path: '/store/purchase-orders', name: 'store-purchase-orders', component: { template: '<div />' } },
      { path: '/store/goods-received', name: 'store-goods-received', component: { template: '<div />' } },
      { path: '/store/suppliers', name: 'store-suppliers', component: { template: '<div />' } },
    ],
  })
  await router.push('/store')
  await router.isReady()
  return mount(StoreDashboardPage, { global: { plugins: [i18n, router] } })
}

describe('StoreDashboardPage KPI counts', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('reports the real server totals and loads low-stock rows from the API', async () => {
    api.inventoryApi.index.mockImplementation((params = {}) => {
      if (params.low_stock) {
        return Promise.resolve({
          data: {
            data: [
              { item_id: 1, item_name: 'Rice', category: 'Food', unit: 'KG', quantity_in_stock: 2, reorder_level: 5 },
            ],
            meta: { total: 7 },
          },
        })
      }
      return Promise.resolve({ data: { data: [], meta: { total: 42 } } })
    })
    api.inventoryOpsApi.indents.mockResolvedValue({ data: { data: [], meta: { total: 3 } } })
    api.goodsReceivedNoteApi.index.mockResolvedValue({ data: { data: [], meta: { total: 0 } } })

    const wrapper = await mountPage()
    await flushPromises()

    const cards = wrapper.findAll('.kpi-card')
    expect(cards[0].text()).toContain('42')
    expect(cards[1].text()).toContain('7')
    expect(cards[2].text()).toContain('3')
    expect(api.inventoryApi.index).toHaveBeenCalledWith({ per_page: 1 })
    expect(api.inventoryApi.index).toHaveBeenCalledWith(expect.objectContaining({ low_stock: 1, per_page: 5, sort: 'item_name', order: 'asc' }))
    expect(api.inventoryOpsApi.indents).toHaveBeenCalledWith(expect.objectContaining({ mine: 0, status: 'pending', per_page: 8 }))
    expect(cards[2].attributes('href')).toBe('/store/indents')
    expect(wrapper.findAll('.panel-link')[1].attributes('href')).toBe('/store/indents')
  })

  it('separates the SI unit from qty and reorder in the low-stock table', async () => {
    api.inventoryApi.index.mockImplementation((params = {}) => {
      if (params.low_stock) {
        return Promise.resolve({
          data: {
            data: [
              { item_id: 1, item_name: 'Rice', category: 'Food', unit: 'KG', quantity_in_stock: 2, reorder_level: 5 },
            ],
            meta: { total: 1 },
          },
        })
      }
      return Promise.resolve({ data: { data: [], meta: { total: 1 } } })
    })
    api.inventoryOpsApi.indents.mockResolvedValue({ data: { data: [], meta: {} } })
    api.goodsReceivedNoteApi.index.mockResolvedValue({ data: { data: [], meta: {} } })

    const wrapper = await mountPage()
    await flushPromises()

    const lowStockTable = wrapper.findAll('.sm-table')[0]
    expect(lowStockTable.findAll('thead th').map((th) => th.text()))
      .toEqual(['Item name *', 'SI Unit', 'Category', 'In stock', 'Reorder Level'])
    expect(lowStockTable.findAll('tbody td').map((td) => td.text()))
      .toEqual(['Rice', 'KG', 'Food', '2', '5'])
  })

  it('falls back to the derived count when the API omits a total', async () => {
    api.inventoryApi.index.mockImplementation((params = {}) => {
      if (params.low_stock) {
        return Promise.resolve({
          data: {
            data: [
              { item_id: 1, item_name: 'Rice', quantity_in_stock: 1, reorder_level: 5 },
              { item_id: 2, item_name: 'Sugar', quantity_in_stock: 0, reorder_level: 2 },
            ],
            meta: {},
          },
        })
      }
      return Promise.resolve({ data: { data: [{ item_id: 1 }, { item_id: 2 }], meta: {} } })
    })
    api.inventoryOpsApi.indents.mockResolvedValue({ data: { data: [], meta: {} } })
    api.goodsReceivedNoteApi.index.mockResolvedValue({ data: { data: [] } })

    const wrapper = await mountPage()
    await flushPromises()

    const cards = wrapper.findAll('.kpi-card')
    expect(cards[0].text()).toContain('2')
    expect(cards[1].text()).toContain('2')
  })
})
