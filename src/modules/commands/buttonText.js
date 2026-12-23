import { language } from '../../i18n/i18n'
import { isMacPlatform } from '../shortcuts/shortcuts'
import { titleCase } from './titleCase'

/**
 * The words of a button or menu item: written in sentence case, shown in Title Case in English on
 * a Mac (Selkeä, as the HIG asks). Finnish has no Title Case.
 */
export function buttonText(text, mac = isMacPlatform()) {
  return mac && language() === 'en' ? titleCase(text) : text
}
