<!--
  SearchableSelect — custom dropdown replacement for <select>.
  Live-searches large option sets, positions its panel with `position: fixed`
  (flipping above the trigger near the viewport bottom), offers an `option`
  slot for custom rows, and keeps a hidden native <select> so HTML5 form
  validation (required) still runs.
-->

<template>
  <div class="ss" ref="rootEl">
    <!-- Trigger button showing the current selection (or the placeholder). -->
    <button type="button" class="ss-trigger" :class="{ 'is-empty': !selectedLabel, 'is-disabled': disabled }"
      :disabled="disabled" :aria-haspopup="'listbox'" :aria-expanded="open" @click="toggle"
      @keydown.down.prevent="openPanel(true)" @keydown.up.prevent="openPanel(true, true)">
      <span class="ss-trigger-label">{{ selectedLabel || placeholder }}</span>
    </button>

    <!--
      Dropdown panel: search box, loading/empty states and the option list.
      Teleported to <body> so a transformed modal ancestor cannot become the
      containing block for `position: fixed` and clip or offset the panel.
    -->
    <Teleport to="body">
      <div v-if="open" ref="panelEl" class="ss-panel" :style="panelStyle">
        <input v-if="showSearch" v-model="query" type="search" class="input ss-search"
          :placeholder="resolvedSearchPlaceholder" autocomplete="off" :aria-label="resolvedSearchPlaceholder"
          @keydown.esc="close" @input="onSearchInput" />
        <ul class="ss-list" role="listbox" :aria-label="resolvedListboxLabel" @keydown="onListKeydown">
          <li v-if="!isMulti && (emptyAsHint ? (!searching && !options.length) : (emptyLabel !== null && emptyLabel !== undefined))"
            role="option" tabindex="-1" data-value="" class="ss-option"
            :class="{ 'is-active': !modelValue, 'ss-muted': emptyAsHint }" :aria-selected="!modelValue ? 'true' : 'false'"
            @click="emptyAsHint ? null : pick('')">
            {{ emptyLabel }}
          </li>
          <li v-if="searching" class="ss-option ss-muted">
            <i class="fas fa-spinner fa-spin" aria-hidden="true" /> {{ resolvedLoadingLabel }}
          </li>
          <li v-for="o in filteredOptions" v-else :key="o.value" :data-value="o.value" role="option" tabindex="-1"
            class="ss-option" :class="{ 'is-active': isSelected(o.value), 'is-disabled': o.disabled }"
            :aria-selected="isSelected(o.value) ? 'true' : 'false'"
            :aria-disabled="o.disabled ? 'true' : 'false'" @click="pick(o.value)">
            <slot name="option" :option="o" :active="isSelected(o.value)">
              <span v-if="isMulti" class="ss-check" aria-hidden="true"><i v-if="isSelected(o.value)" class="fas fa-check"></i></span>
              {{ o.label }}
            </slot>
          </li>
          <li v-if="!searching && !filteredOptions.length" class="ss-option ss-muted">
            {{ resolvedNoResultsLabel }}
          </li>
        </ul>
      </div>
    </Teleport>

    <!--
      Invisible twin select so HTML5 constraint validation (e.g. `required`)
      still runs when this control sits inside a <form>.
    -->
    <select class="ss-native" tabindex="-1" aria-hidden="true" :required="required" :disabled="disabled"
      :value="modelValue" @change="pick($event.target.value)">
      <option v-for="o in options" :key="o.value" :value="o.value" :disabled="o.disabled" />
    </select>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

// Props: the bound value, options, and a set of presentation/label
// overrides plus form flags. Emits model updates, change and search events.
const props = defineProps({
  modelValue: { type: [String, Number, Boolean, Array], default: '' },
  options: { type: Array, default: () => [] },
  emptyLabel: { type: String, default: null },
  placeholder: { type: String, default: '' },
  searchPlaceholder: { type: String, default: '' },
  loadingLabel: { type: String, default: '' },
  noResultsLabel: { type: String, default: '' },
  required: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  searchable: { type: Boolean, default: true },
  forceSearch: { type: Boolean, default: false },
  searching: { type: Boolean, default: false },
  multiple: { type: Boolean, default: false },
  // Renders emptyLabel as a non-selectable hint (never a pickable "option")
  // and only while there are genuinely no options to choose from.
  emptyAsHint: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'change', 'search'])

const { t } = useI18n()

// Dropdown UI state: root element ref, open flag, search query and the
// fixed-position panel geometry (anchored to the trigger).
const rootEl = ref(null)
const panelEl = ref(null)
const open = ref(false)
const query = ref('')
const panelStyle = ref({ top: '0px', left: '0px', width: '200px' })

// Fall back to generic i18n labels when the caller does not supply one.
const resolvedSearchPlaceholder = computed(() => props.searchPlaceholder || t('common.search'))
const resolvedLoadingLabel = computed(() => props.loadingLabel || t('common.loading'))
const resolvedNoResultsLabel = computed(() => props.noResultsLabel || t('common.noResults'))
const resolvedListboxLabel = computed(
  () => props.placeholder || props.searchPlaceholder || t('common.search'),
)

// A tiny list does not need a search box, unless the caller forces one.
const showSearch = computed(
  () => props.searchable && (props.options.length >= 0 || props.forceSearch),
)

// The panel scrolls internally, so every loaded option is rendered. Slicing
// the list here made anything past the first slice unreachable by scrolling,
// which is what hid later-alphabet stock items (e.g. "Zanzi 250ml") in the
// requisition and sync-to-stock pickers.
const filteredOptions = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return props.options
  return props.options.filter((option) =>
    String(option.label || '')
      .toLowerCase()
      .includes(q),
  )
})

const isMulti = computed(() => props.multiple)
const selectedValues = computed(() => Array.isArray(props.modelValue) ? props.modelValue.map(String) : [])

/**
 * The label currently shown on the trigger button.
 */
const selectedLabel = computed(() => {
  if (isMulti.value) {
    const labels = props.options.filter((o) => selectedValues.value.includes(String(o.value))).map((o) => o.label)
    if (!labels.length) return props.emptyLabel || ''
    if (labels.length <= 2) return labels.join(', ')
    return `${labels.length} selected`
  }
  const found = props.options.find((option) => String(option.value) === String(props.modelValue))
  if (found) return found.label
  if (!props.modelValue && props.emptyLabel) return props.emptyLabel
  return ''
})

function isSelected(value) {
  if (isMulti.value) return selectedValues.value.includes(String(value))
  return String(props.modelValue) === String(value)
}

/**
 * Toggles the dropdown between open and closed based on its current state.
 */
function toggle() {
  // A mobile "ghost click" shortly after a pick can land on the trigger and
  // instantly reopen the dropdown, making it look like it never vanished.
  // Flatten any open-attempt in the ~400 ms following a selection.
  if (Date.now() - lastPickAt < 400) return
  if (open.value) {
    close()
  } else {
    openPanel()
  }
}

// The panel is positioned with `position: fixed` so it is never clipped by an
// ancestor with `overflow: hidden` (e.g. `.card`). Anchor it to the trigger.
//
// The height is measured from the real panel rather than assumed to be a fixed
// 250px: a short list (e.g. two categories) must be allowed to open *below* its
// trigger even near the bottom of a tall modal, otherwise a fixed-height flip
// throws it up over the fields above it (the Department box in the item form).
const PANEL_MAX = 250
const PANEL_MIN = 120
const PANEL_GAP = 4
const VIEWPORT_MARGIN = 8
const PANEL_CHROME = 16 // panel padding (8px top + bottom)
const SEARCH_CHROME = 46 // search input height + its margin

/**
 * Positions the fixed-position panel next to the trigger, preferring the space
 * below, flipping above only when the panel truly does not fit, and clamping
 * its height so it never runs off the viewport.
 */
function positionPanel() {
  const trigger = rootEl.value?.querySelector('.ss-trigger')
  if (!trigger) return
  const panel = panelEl.value
  const rect = trigger.getBoundingClientRect()

  // Natural (unclamped) height; scrollHeight ignores any max-height we applied.
  const measured = Boolean(panel)
  const natural = measured ? Math.min(panel.scrollHeight || PANEL_MAX, PANEL_MAX) : PANEL_MAX
  const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN
  const spaceAbove = rect.top - VIEWPORT_MARGIN

  let openBelow
  if (!measured) {
    // Before the panel has rendered we cannot know its height; anchor it below
    // so there is no jump, then the next tick refines this with the real size.
    openBelow = true
  } else if (spaceBelow >= natural) {
    openBelow = true
  } else if (spaceAbove >= natural) {
    openBelow = false
  } else {
    // Neither side fits the whole panel: use the roomier one and scroll inside.
    openBelow = spaceBelow >= spaceAbove
  }

  const available = Math.max(PANEL_MIN, (openBelow ? spaceBelow : spaceAbove) - PANEL_GAP)
  const height = Math.min(natural, available)
  const top = openBelow ? rect.bottom + PANEL_GAP : rect.top - height - PANEL_GAP

  // Keep the panel inside the viewport horizontally too.
  let left = rect.left
  if (left + rect.width > window.innerWidth - VIEWPORT_MARGIN) {
    left = Math.max(VIEWPORT_MARGIN, window.innerWidth - VIEWPORT_MARGIN - rect.width)
  }

  panelStyle.value = {
    top: `${Math.max(VIEWPORT_MARGIN, top)}px`,
    left: `${left}px`,
    width: `${rect.width}px`,
    maxHeight: `${height}px`,
    '--ss-list-max': `${Math.max(48, height - PANEL_CHROME - (showSearch.value ? SEARCH_CHROME : 0))}px`,
  }
}

/**
 * Re-anchors the open panel when the page scrolls or the window resizes.
 */
function onViewportChange() {
  if (open.value) positionPanel()
}

/**
 * Emits the current query so the parent can run remote searches.
 */
function onSearchInput() {
  emit('search', query.value)
}

/**
 * Opens the dropdown: resets the query, positions the panel and focuses the
 * search field (or the first/last option when opened with the arrow keys).
 *
 * @param {boolean} focusFirst - Move focus to the first option instead.
 * @param {boolean} focusLast - Move focus to the last option instead.
 */
function openPanel(focusFirst = false, focusLast = false) {
  open.value = true
  query.value = ''
  emit('search', '')
  // The panel is only in the DOM once Vue has rendered it; position it on the
  // next tick so its real height is known (see positionPanel).
  nextTick(positionPanel)
  requestAnimationFrame(() => {
    if (focusFirst || focusLast) {
      const items = panelEl.value?.querySelectorAll('[role="option"]')
      if (items?.length) items[focusLast ? items.length - 1 : 0].focus()
    } else {
      panelEl.value?.querySelector('.ss-search')?.focus()
    }
  })
}

/** Closes the dropdown. */
function close() {
  open.value = false
}

function closeAllOthers() {
  try {
    document.querySelectorAll('.ss').forEach((el) => {
      if (el === rootEl.value) return
      el.dispatchEvent(new CustomEvent('ss:force-close'))
    })
  } catch {
    // Best-effort broadcast — one select failing to dispatch must not stop this
    // one from closing.
  }
}

/** Focuses the next or previous option in the list (roving tabindex). */
function moveOption(dir) {
  const items = Array.from(panelEl.value?.querySelectorAll('[role="option"]') || [])
  if (!items.length) return
  const current = items.findIndex((el) => el === document.activeElement)
  const next =
    current === -1
      ? dir === 1
        ? 0
        : items.length - 1
      : (current + dir + items.length) % items.length
  items[next].focus()
}

/**
 * Handles arrow-key navigation and selection inside the option list.
 *
 * @param {KeyboardEvent} event - The keydown event on the list.
 */
function onListKeydown(event) {
  if (event.key === 'Escape') {
    close()
    rootEl.value?.querySelector('.ss-trigger')?.focus()
  } else if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveOption(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveOption(-1)
  } else if (event.key === 'Home') {
    event.preventDefault()
    const items = panelEl.value?.querySelectorAll('[role="option"]')
    items?.[0]?.focus()
  } else if (event.key === 'End') {
    event.preventDefault()
    const items = panelEl.value?.querySelectorAll('[role="option"]')
    items?.[items.length - 1]?.focus()
  } else if (event.key === 'Enter' || event.key === ' ') {
    const value = document.activeElement?.dataset?.value
    if (value !== undefined) {
      event.preventDefault()
      pick(value)
    }
  }
}

// Timestamp of the last pick. Used to flatten the mobile ghost-click that
// otherwise reopens the panel right after a selection.
let lastPickAt = 0

/**
 * Selects an option: emits the model update and change events (unless
 * disabled) and closes the dropdown.
 *
 * @param {string|number|boolean} value - Value of the chosen option.
 */
function pick(value) {
  if (props.disabled) return
  if (props.emptyAsHint && (value === '' || value === null || value === undefined)) return
  const target = props.options.find((option) => String(option.value) === String(value))
  if (target?.disabled) return
  if (isMulti.value) {
    const current = selectedValues.value.slice()
    const idx = current.indexOf(String(value))
    if (idx >= 0) current.splice(idx, 1)
    else current.push(String(value))
    emit('update:modelValue', current)
    emit('change', current)
    return
  }
  emit('update:modelValue', value)
  emit('change', target || { value })
  close()
  closeAllOthers()
  lastPickAt = Date.now()
  if (typeof window !== 'undefined') {
    window.__ss_last_pick = Date.now()
    window.__ss_last_pick_root = rootEl.value
  }
  try { document.activeElement?.blur() } catch { /* ignored */ }
  nextTick(() => {
    if (open.value) close()
  })
}

/**
 * Closes the dropdown when a click lands outside the component.
 *
 * @param {MouseEvent} event - The captured mousedown event.
 */
function onDocumentClick(event) {
  if (!open.value) return
  if (rootEl.value?.contains(event.target)) return
  if (panelEl.value?.contains(event.target)) return
  close()
}

// A model change from the parent collapses the dropdown.
watch(
  () => props.modelValue,
  () => {
    if (open.value) close()
  },
)

// Filtering (typing in the search box or a parent reloading options) changes
// the list height, so re-anchor the panel to keep it flush against the trigger.
watch(
  () => filteredOptions.value.length,
  () => {
    if (open.value) nextTick(positionPanel)
  },
)

/** Registers the document/scroll/resize listeners used by the dropdown. */
onMounted(() => {
  document.addEventListener('mousedown', onDocumentClick)
  window.addEventListener('scroll', onViewportChange, true)
  window.addEventListener('resize', onViewportChange)
  // The root ref can be absent when the component is rendered headlessly.
  try { rootEl.value?.addEventListener('ss:force-close', close) } catch { /* ignored */ }
})
/** Removes the document/scroll/resize listeners on teardown. */
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentClick)
  window.removeEventListener('scroll', onViewportChange, true)
  window.removeEventListener('resize', onViewportChange)
  try { rootEl.value?.removeEventListener('ss:force-close', close) } catch { /* ignored */ }
})
</script>

<style scoped>
.ss {
  position: relative;
}

.ss-trigger {
  width: 100%;
  padding: 10px 14px;
  border: 1px solid #858585;
  border-radius: 4px;
  background: #fff;
  font: inherit;
  font-size: 14px;
  text-align: left;
  color: #1c2733;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ss-trigger:hover {
  border-color: #005eb8;
}

.ss-trigger:focus {
  outline: none;
  border-color: #005eb8;
  box-shadow: 0 0 0 3px rgba(0, 94, 184, 0.15);
}

.ss-trigger.is-empty {
  color: #757575;
}

.ss-trigger.is-disabled {
  background: #f2f2f2;
  color: #aaa;
  cursor: not-allowed;
}

.ss-trigger::after {
  content: '';
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  border-right: 2px solid #666;
  border-bottom: 2px solid #666;
  transform: translateY(-2px) rotate(45deg);
  pointer-events: none;
}

.ss-panel {
  position: fixed;
  /* Above app modals (up to 10000) because the panel is teleported to <body>. */
  z-index: 10001;
  padding: 8px;
  background: #fff;
  border: 1px solid #ddd;
  border-radius: 4px;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.12);
  overflow: hidden;
}

.ss-search {
  margin-bottom: 8px;
}

.ss-list {
  max-height: var(--ss-list-max, 220px);
  overflow-y: auto;
  list-style: none;
  margin: 0;
  padding: 0;
}

.ss-option {
  padding: 8px 10px;
  border-radius: 4px;
  cursor: pointer;
}

.ss-option:hover,
.ss-option.is-active {
  background: #f2f6fa;
}

.ss-option.is-disabled {
  color: #b0b0b0;
  cursor: not-allowed;
  background: #f7f7f7;
}

.ss-option.is-disabled:hover {
  background: #f7f7f7;
}

.ss-option.ss-muted {
  color: #757575;
  cursor: default;
  display: flex;
  align-items: center;
  gap: 8px;
}
.ss-check { width: 14px; display: inline-flex; justify-content: center; color: #005eb8; font-size: 11px; }

.ss-native {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
  border: 0;
  padding: 0;
}
</style>
