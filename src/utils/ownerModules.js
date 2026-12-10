import { ref } from 'vue'

const modules = ref(null)
const loaded = ref(false)

export function useOwnerModules() {
  return { ownerModules: modules, ownerModulesLoaded: loaded }
}
export function setOwnerModules(list) {
  modules.value = Array.isArray(list) ? list : null
  loaded.value = true
}
export function ownerCan(feature) {
  if (!loaded.value) return true // fail-open until loaded
  if (!Array.isArray(modules.value)) return true // missing config => legacy/all enabled
  if (modules.value.length === 0) return true // avoid accidental lockout from empty payload
  return modules.value.includes(feature)
}
