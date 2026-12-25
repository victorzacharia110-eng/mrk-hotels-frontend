<!-- StoreUnitsPage — built-in SI units (read-only). Inventory units are managed on item pages. -->
<template>
  <div class="sm-page">
    <div class="sm-toolbar">
      <div class="sm-search">
        <i class="fas fa-magnifying-glass"></i>
        <input v-model="search" type="text" :placeholder="$t('common.search')" />
      </div>
      <span class="spacer"></span>
      <span class="chip">{{ $t('storeManager.units.builtIn') }}</span>
    </div>

    <section class="panel">
      <div class="table-scroll">
        <table class="sm-table" v-if="filtered.length">
          <thead>
            <tr>
              <th>{{ $t('storeManager.units.unit') }}</th>
              <th>{{ $t('storeManager.units.group') }}</th>
              <th>{{ $t('common.status') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="unit in filtered" :key="unit.unit">
              <td><strong>{{ unit.unit }}</strong></td>
              <td><span class="chip">{{ humanizeValue(unit.category) }}</span></td>
              <td><span class="chip">{{ $t('common.active') }}</span></td>
            </tr>
          </tbody>
        </table>
        <p v-else class="empty">{{ $t('storeManager.units.empty') }}</p>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { humanizeValue } from '@/utils/numbers'
import '@/pages/store/store-shared.css'

const SI_UNITS = [
  { unit: 'KG', category: 'MASS' },
  { unit: 'G', category: 'MASS' },
  { unit: 'MG', category: 'MASS' },
  { unit: 'TON', category: 'MASS' },
  { unit: 'L', category: 'VOLUME' },
  { unit: 'ML', category: 'VOLUME' },
  { unit: 'M', category: 'LENGTH' },
  { unit: 'CM', category: 'LENGTH' },
]

const search = ref('')
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return SI_UNITS
  return SI_UNITS.filter((u) => u.unit.toLowerCase().includes(q) || u.category.toLowerCase().includes(q))
})
</script>
