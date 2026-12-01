/**
 * Solderless's mark: a breadboard with one wire routed across it - the board
 * on the left is where every sketch starts. Nine sockets under a single jumper,
 * drawn on a 32 px grid so it stays legible at favicon size.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="30" height="30" rx="8.5" fill="var(--accent)" />
      <g fill="#fffdf9" opacity="0.45">
        <circle cx="10.5" cy="10.5" r="1.5" />
        <circle cx="16" cy="10.5" r="1.5" />
        <circle cx="21.5" cy="10.5" r="1.5" />
        <circle cx="10.5" cy="16" r="1.5" />
        <circle cx="16" cy="16" r="1.5" />
        <circle cx="21.5" cy="16" r="1.5" />
        <circle cx="10.5" cy="21.5" r="1.5" />
        <circle cx="16" cy="21.5" r="1.5" />
        <circle cx="21.5" cy="21.5" r="1.5" />
      </g>
      <path
        d="M10.5 21.5 16 16 21.5 10.5"
        fill="none"
        stroke="#fffdf9"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="10.5" cy="21.5" r="2.2" fill="#fffdf9" />
      <circle cx="21.5" cy="10.5" r="2.2" fill="#fffdf9" />
    </svg>
  )
}
