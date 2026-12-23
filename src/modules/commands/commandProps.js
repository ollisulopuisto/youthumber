import { ariaKeyShortcuts } from '../shortcuts/shortcuts'
import { commandForId, commandTooltip } from './commands'

/**
 * What ties a button to the command it runs: the tooltip with the command's name, key and hint,
 * and the key for assistive tech. `label` names the button's own state where it differs.
 */
export function commandProps(id, label) {
  const command = commandForId(id)
  return {
    'data-command': id,
    title: commandTooltip(command, label),
    'aria-keyshortcuts': command.shortcutId ? ariaKeyShortcuts(command.shortcutId) : undefined,
  }
}
