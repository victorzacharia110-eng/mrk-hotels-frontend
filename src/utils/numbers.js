/**
 * Number formatting helpers for report tables.
 *
 * The wired report engine sends plain numbers for counts and quantities
 * (rows, payments, pax, night counts, ...) alongside money columns. Money is
 * formatted by the caller's currency helper, but everything else used to be
 * dropped through `String(value)`, so 1500 read as "1500" instead of "1,500".
 * These helpers add the thousands separators while leaving identifier-style
 * values (room numbers, references, years) untouched.
 */

// Column keys that hold an identifier, not a countable amount. Grouping a room
// number ("1,205") or a year ("2,026") would be wrong, so they are exempt.
const IDENTIFIER_KEYS = new Set(['room', 'year', 'id', 'booking_reference', 'reference', 'ip', 'contact', 'phone'])

/**
 * True when a column key holds an identifier rather than a countable amount.
 * @param {string|null|undefined} key - Column key.
 * @returns {boolean}
 */
export function isIdentifierKey(key) {
  if (!key) return false
  const k = String(key).toLowerCase()
  return (
    IDENTIFIER_KEYS.has(k) ||
    k.endsWith('_id') ||
    k.endsWith('_ref') ||
    k.endsWith('_reference') ||
    k.endsWith('_number') ||
    k.includes('phone') ||
    k.includes('contact')
  )
}

/**
 * Formats a plain (non-money) number with thousands separators, e.g.
 * 1500 => "1,500" and 1234.5 => "1,234.5". Non-numbers and identifier keys
 * are returned unchanged as a string.
 * @param {*} value - Raw cell value.
 * @param {string|null} [key] - Column key, used to skip identifiers.
 * @returns {string}
 */
export function formatNumber(value, key = null) {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : NaN
  if (!Number.isFinite(n)) return String(value)
  if (isIdentifierKey(key)) return String(value)
  if (typeof value === 'string' && !/^-?\d+(\.\d+)?$/.test(value.trim())) return String(value)
  return n.toLocaleString('en', { maximumFractionDigits: 2 })
}

const ACRONYMS = { id: 'ID', vat: 'VAT', tin: 'TIN', pin: 'PIN', pos: 'POS', ota: 'OTA', usd: 'USD', tzs: 'TZS' }

/**
 * Turns a machine-style value like "national_id" into "National ID".
 * Leaves normal text unchanged.
 * @param {*} value
 * @returns {string}
 */
export function humanizeValue(value) {
  if (typeof value !== 'string') return String(value ?? '')
  if (!value.includes('_')) return value
  if (/\s/.test(value)) return value
  if (!/^[A-Za-z0-9_]+$/.test(value)) return value
  return value
    .split('_')
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase()
      if (ACRONYMS[lower]) return ACRONYMS[lower]
      if (/^\d+$/.test(word)) return word
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}
