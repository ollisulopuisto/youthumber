/**
 * Classes for a button on an item of a list. At rest an ordinary item shows none (Selkeä, "A
 * budget for marks on the content"); they appear on the item pointed at, focused or selected.
 */
export function quietUnless(selected) {
  return selected ? '' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
}
