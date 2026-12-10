<template>
  <div class="owner-module-page">
    <div class="dash-header">
      <div>
        <h1><i :class="icon"></i> {{ title }}</h1>
        <p class="muted">{{ $t('owner.moduleManagedBySuperadmin') }}</p>
      </div>
    </div>
    <div class="card empty-card">
      <i :class="icon + ' empty-icon'"></i>
      <h2>{{ title }}</h2>
      <p class="muted">{{ $t('owner.moduleComingSoon') }}</p>
    </div>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: '' },
  icon: { type: String, default: 'fas fa-layer-group' },
})
</script>

<style scoped>
.owner-module-page { display:flex; flex-direction:column; gap:16px; }
.dash-header h1 { margin:0; font-size:1.4rem; display:flex; gap:10px; align-items:center; }
.muted { color:#64748b; }
.empty-card { padding:40px 24px; text-align:center; }
.empty-icon { font-size:2rem; color:#94a3b8; margin-bottom:10px; display:block; }
.empty-card h2 { margin:0 0 8px; }
</style>
