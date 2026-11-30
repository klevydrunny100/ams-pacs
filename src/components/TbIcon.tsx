import type { MouseEvent } from 'react'

/** Compact SVG icons for MedDream-style toolbar buttons. */
export function TbIcon({ name }: { name: string }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }

  switch (name) {
    case 'import':
      return (
        <svg {...common}>
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M4 19h16" />
        </svg>
      )
    case 'export':
      return (
        <svg {...common}>
          <path d="M12 21V9" />
          <path d="m7 14 5-5 5 5" />
          <path d="M4 5h16" />
        </svg>
      )
    case 'share':
      return (
        <svg {...common}>
          <circle cx="18" cy="5" r="2.5" />
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="18" cy="19" r="2.5" />
          <path d="m8.2 10.8 7.6-4.6M8.2 13.2l7.6 4.6" />
        </svg>
      )
    case 'report':
      return (
        <svg {...common}>
          <path d="M7 3h7l4 4v14H7z" />
          <path d="M14 3v4h4M9 12h6M9 16h6M9 8h2" />
        </svg>
      )
    case 'demo3d':
      return (
        <svg {...common}>
          <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3z" />
          <path d="M12 12 4 7.5M12 12l8-4.5M12 12v9" />
        </svg>
      )
    case 'wl':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4v16" />
          <path d="M12 4a8 8 0 0 1 0 16" fill="currentColor" opacity="0.35" stroke="none" />
        </svg>
      )
    case 'zoom':
      return (
        <svg {...common}>
          <circle cx="10.5" cy="10.5" r="5.5" />
          <path d="m15 15 5 5M8.5 10.5h4M10.5 8.5v4" />
        </svg>
      )
    case 'pan':
      return (
        <svg {...common}>
          <path d="M12 3v18M3 12h18M7 7l5-4 5 4M7 17l5 4 5-4M7 7l-4 5 4 5M17 7l4 5-4 5" />
        </svg>
      )
    case 'scroll':
      return (
        <svg {...common}>
          <rect x="8" y="3" width="8" height="18" rx="3" />
          <path d="M12 7v4" />
        </svg>
      )
    case 'length':
      return (
        <svg {...common}>
          <path d="M4 18 18 4M6 16l-2 2M16 6l2-2M8 18h2M14 18h2" />
        </svg>
      )
    case 'rotate':
      return (
        <svg {...common}>
          <path d="M20 12a8 8 0 1 1-2.2-5.5" />
          <path d="M20 4v5h-5" />
        </svg>
      )
    case 'magnifier':
      return (
        <svg {...common}>
          <circle cx="10.5" cy="10.5" r="5.5" />
          <path d="m15 15 5 5" />
        </svg>
      )
    case 'crosshair':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
        </svg>
      )
    case 'cine':
      return (
        <svg {...common}>
          <rect x="4" y="5" width="16" height="14" rx="2" />
          <path d="m10 9 6 3-6 3z" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'angle':
      return (
        <svg {...common}>
          <path d="M5 19V6M5 19h14M5 19l10-10" />
        </svg>
      )
    case 'ellipse':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="12" rx="8" ry="5.5" />
        </svg>
      )
    case 'rectangle':
      return (
        <svg {...common}>
          <rect x="5" y="6" width="14" height="12" rx="1" />
        </svg>
      )
    case 'probe':
      return (
        <svg {...common}>
          <path d="M12 4v10" />
          <circle cx="12" cy="17" r="2.5" />
          <path d="M8 8h8" />
        </svg>
      )
    case 'annotate':
      return (
        <svg {...common}>
          <path d="M5 19h14" />
          <path d="m8 15 8-10 3 2-8 10H8z" />
        </svg>
      )
    case 'measure':
      return (
        <svg {...common}>
          <path d="M3 21 21 3" />
          <path d="M14 3h7v7M10 21H3v-7" />
        </svg>
      )
    case 'more':
      return (
        <svg {...common}>
          <circle cx="6" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="18" cy="12" r="1.6" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'mpr':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="8" height="8" />
          <rect x="13" y="3" width="8" height="8" />
          <rect x="3" y="13" width="8" height="8" />
          <rect x="13" y="13" width="8" height="8" />
          <path d="M7 3v18M3 7h18" opacity="0.7" />
        </svg>
      )
    case 'layout':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="1.5" />
          <path d="M12 3v18M3 12h18" />
        </svg>
      )
    case 'sync':
      return (
        <svg {...common}>
          <path d="M4 12a8 8 0 0 1 13.5-5.5L20 9" />
          <path d="M20 4v5h-5M20 12a8 8 0 0 1-13.5 5.5L4 15" />
          <path d="M4 20v-5h5" />
        </svg>
      )
    case 'reset':
      return (
        <svg {...common}>
          <path d="M3 12a9 9 0 1 0 3-6.7" />
          <path d="M3 4v5h5" />
        </svg>
      )
    case 'presets':
      return (
        <svg {...common}>
          <path d="M4 7h16M4 12h10M4 17h13" />
          <circle cx="18" cy="12" r="2" />
          <circle cx="15" cy="17" r="2" />
        </svg>
      )
    case 'panels':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="6" height="16" rx="1" />
          <rect x="11" y="4" width="10" height="16" rx="1" />
        </svg>
      )
    case 'transform':
      return (
        <svg {...common}>
          <path d="M4 12h16M12 4v16M7 9l-3 3 3 3M17 9l3 3-3 3" />
        </svg>
      )
    case 'invert':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7" />
        </svg>
      )
  }
}

export function IconBtn({
  icon,
  label,
  title,
  onClick,
  disabled,
  active,
  className = '',
  caret,
}: {
  icon: string
  label: string
  title?: string
  onClick?: (e: MouseEvent) => void
  disabled?: boolean
  active?: boolean
  className?: string
  caret?: boolean
}) {
  return (
    <button
      type="button"
      className={`tb-icon-btn ${active ? 'on' : ''} ${className}`}
      title={title || label}
      disabled={disabled}
      onClick={onClick}
    >
      <TbIcon name={icon} />
      <span className="tb-icon-label">
        {label}
        {caret ? <i className="tb-mini-caret">▾</i> : null}
      </span>
    </button>
  )
}
