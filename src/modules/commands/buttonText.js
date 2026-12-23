import { isMacPlatform } from '../shortcuts/shortcuts'
import { titleCase } from './titleCase'

/** A button's words: written in sentence case, shown in Title Case on a Mac (Selkeä, as the HIG asks). */
export function buttonText(text, mac = isMacPlatform()) {
  return mac ? titleCase(text) : text
}
