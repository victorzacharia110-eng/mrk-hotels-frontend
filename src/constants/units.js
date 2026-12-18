export const SI_UNITS = ['KG', 'G', 'MG', 'L', 'ML', 'CM', 'M', 'TON']

export function normalizeSiUnit(value) {
  return String(value || '').trim().toUpperCase()
}

export function isSiUnit(value) {
  return SI_UNITS.includes(normalizeSiUnit(value))
}
