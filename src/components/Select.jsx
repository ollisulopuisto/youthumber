import Icon from './Icon'

/**
 * A drop-down list. The closed control is the app's own: left to itself macOS draws it in its own
 * look and height. The open list is the system's. `className` is for the box, such as its width.
 */
export default function Select({ className = '', children, ...props }) {
  return (
    <span className={`relative inline-flex ${className}`}>
      <select
        {...props}
        className="w-full appearance-none truncate rounded-sm border border-line bg-surface-sunken pl-2 pr-7 text-ink hover:bg-surface-hover"
      >
        {children}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-ink-secondary">
        <Icon name="older" size={14} />
      </span>
    </span>
  )
}
