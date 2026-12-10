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
  if (!modules.value) return true // fail-open until loaded to avoid flicker for existing owners
  return modules.value.includes(feature)
}
