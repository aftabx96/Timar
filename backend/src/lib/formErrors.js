import { z } from 'zod'

/*
  Plain messages for form checks that have no message of their own, naming the field:
  "Seedlings must be a whole number." instead of zod's "Expected integer, received float".
  A message written on a schema (like 'Use a plot code like KD-014.') still wins.
*/

// plantedOn -> "Planted on", lat -> "Latitude"
const NAMES = { lat: 'Latitude', lng: 'Longitude', qty: 'Quantity', id: 'Number', plantedOn: 'Planting date', price_pkr: 'Price' }
export const label = (path) => {
  const key = [...path].reverse().find((k) => typeof k === 'string')
  if (!key) return 'This value'
  if (NAMES[key]) return NAMES[key]
  const words = key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words[0].toUpperCase() + words.slice(1)
}

const KIND = { string: 'text', number: 'a number', integer: 'a whole number', array: 'a list', object: 'a set of details', boolean: 'yes or no', date: 'a date' }
const fmt = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : n)

z.setErrorMap((issue, ctx) => {
  const name = label(issue.path)
  switch (issue.code) {
    case 'invalid_type':
      if (issue.received === 'undefined' || issue.received === 'null') return { message: `${name} is required.` }
      if (issue.received === 'nan') return { message: `${name} must be a number.` }
      return { message: `${name} must be ${KIND[issue.expected] ?? issue.expected}.` }
    case 'too_small':
      if (issue.type === 'string') return { message: issue.minimum === 1 ? `${name} cannot be empty.` : `${name} must be at least ${issue.minimum} characters.` }
      if (issue.type === 'array') return { message: `${name} needs at least ${issue.minimum} ${issue.minimum === 1 ? 'item' : 'items'}.` }
      return { message: `${name} must be ${issue.inclusive ? 'at least' : 'more than'} ${fmt(issue.minimum)}.` }
    case 'too_big':
      if (issue.type === 'string') return { message: `${name} must be at most ${issue.maximum} characters (it has more).` }
      if (issue.type === 'array') return { message: `${name} can have at most ${issue.maximum} items.` }
      return { message: `${name} must be ${issue.inclusive ? 'at most' : 'less than'} ${fmt(issue.maximum)}.` }
    case 'invalid_enum_value':
      return { message: `${name} must be one of: ${issue.options.join(', ')}. "${issue.received}" is not one of them.` }
    case 'invalid_string':
      if (issue.validation === 'email') return { message: `${name} must be an email address, like name@example.com.` }
      if (issue.validation === 'url') return { message: `${name} must be a web address starting with https://.` }
      return { message: `${name} is not in the right format.` }
    case 'not_multiple_of':
      return { message: `${name} must be a multiple of ${issue.multipleOf}.` }
    case 'unrecognized_keys':
      return { message: `These fields are not expected here: ${issue.keys.join(', ')}.` }
    default:
      return { message: ctx.defaultError }
  }
})
