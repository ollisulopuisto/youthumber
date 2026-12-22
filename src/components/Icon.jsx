// Icons from the Selkeä design system: 24 px grid, 2 px round stroke, drawn in currentColor so
// they take the text colour of their control, disabled included. Paths are copied from Selkeä
// unchanged (one SVG file per icon there); do not edit them here. `eye-off` is not in Selkeä yet: it is
// eye.svg with a slash on the same grid, offered to Selkeä.
const PATHS = {
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  close: 'M6 6l12 12M18 6 6 18',
  alert: 'M12 3.5 2.5 20h19ZM12 10v4.5M12 17.5h.01',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  // eye.svg plus a slash from the top left to the bottom right, broken where it crosses the
  // outline of the eye.
  'eye-off': 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 3l3.5 3.5M8.5 8.5l7 7M17.5 17.5L21 21',
}

export default function Icon({ name, size = 16 }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
