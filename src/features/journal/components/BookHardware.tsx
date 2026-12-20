/** Book hardware: four brass corners and a leather clasp on the right edge. Decorative, hidden from screen readers. */

function Corner({ position }: { position: 'tl' | 'tr' | 'bl' | 'br' }) {
  return (
    <span className={`book__corner book__corner--${position}`} aria-hidden="true">
      <svg viewBox="0 0 58 58">
        <defs>
          <linearGradient id={`brass-${position}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f3d98a" />
            <stop offset="0.45" stopColor="#c99a3c" />
            <stop offset="1" stopColor="#7d5a1c" />
          </linearGradient>
        </defs>
        <path d="M0 0H58L50 8Q30 10 12 28 10 44 8 50L0 58Z" fill={`url(#brass-${position})`} stroke="#5a3d10" strokeWidth="1" />
        <path d="M7 7H44Q26 12 12 26 8 38 7 44Z" fill="none" stroke="#fff3c4" strokeOpacity="0.6" strokeWidth="1" />
        <circle cx="15" cy="15" r="3" fill="#f7e3a0" stroke="#5a3d10" strokeWidth="0.8" />
      </svg>
    </span>
  )
}

/** Decorative book corners and clasp. */
export function BookHardware() {
  return (
    <>
      <Corner position="tl" />
      <Corner position="tr" />
      <Corner position="bl" />
      <Corner position="br" />
      <span className="book__strap" aria-hidden="true">
        <svg viewBox="0 0 46 92">
          <defs>
            <linearGradient id="strap-brass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f3d98a" />
              <stop offset="0.5" stopColor="#c99a3c" />
              <stop offset="1" stopColor="#6d4c14" />
            </linearGradient>
            <linearGradient id="strap-leather" x1="0" x2="1">
              <stop offset="0" stopColor="#5a161f" />
              <stop offset="0.5" stopColor="#7d2430" />
              <stop offset="1" stopColor="#4a1018" />
            </linearGradient>
          </defs>
          <path d="M0 18H34V74H0Z" fill="url(#strap-leather)" stroke="#2e0a0f" strokeWidth="1" />
          <path d="M3 22H30M3 70H30" stroke="#d9b36a" strokeOpacity="0.5" strokeDasharray="3 3" />
          <rect x="22" y="30" width="20" height="32" rx="5" fill="url(#strap-brass)" stroke="#4a320c" strokeWidth="1.2" />
          <rect x="27" y="36" width="10" height="20" rx="3" fill="#3a0c12" stroke="#4a320c" />
          <circle cx="32" cy="46" r="3" fill="#e9c768" stroke="#4a320c" strokeWidth="0.8" />
        </svg>
      </span>
    </>
  )
}
