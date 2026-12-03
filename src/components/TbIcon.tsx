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
    case 'folder':
      return (
        <svg {...common}>
          <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5v-10z" />
        </svg>
      )
    case 'orthanc':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M8 8h8M8 12h8M8 16h5" />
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
    case 'pdf':
      return (
        <svg {...common}>
          <path d="M7 3h7l4 4v14H7z" />
          <path d="M14 3v4h4" />
          <path d="M9 13h6M9 17h4" />
          <path d="M9 9h2" />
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
    case 'cobb':
      return (
        <svg {...common}>
          <path d="M4 8h8M12 16h8" />
          <path d="M7 5v6M17 13v6" />
          <path d="M10 10c2 1 2 3 0 4" />
        </svg>
      )
    case 'polyline':
      return (
        <svg {...common}>
          <path d="M4 18 9 8l5 6 6-10" />
          <circle cx="4" cy="18" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="9" cy="8" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="14" cy="14" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="20" cy="4" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'polygon':
      return (
        <svg {...common}>
          <path d="M12 3 20 9l-3 11H7L4 9z" />
        </svg>
      )
    case 'ctr':
      return (
        <svg {...common}>
          <path d="M4 10h16M6 16h12" />
          <path d="M4 8v4M20 8v4M6 14v4M18 14v4" />
        </svg>
      )
    case 'height':
      return (
        <svg {...common}>
          <path d="M6 5v14M6 5l3 3M6 19l3-3M12 7h8M12 17h8M14 7v10" />
        </svg>
      )
    case 'hline':
      return (
        <svg {...common}>
          <path d="M3 12h18M6 9v6M18 9v6" />
        </svg>
      )
    case 'arrow':
      return (
        <svg {...common}>
          <path d="M5 19 19 5M19 5h-6M19 5v6" />
        </svg>
      )
    case 'pencil':
      return (
        <svg {...common}>
          <path d="M4 20h4L18 10l-4-4L4 16v4z" />
          <path d="m12 8 4 4" />
        </svg>
      )
    case 'calibrate':
      return (
        <svg {...common}>
          <path d="M4 16 16 4M6 14l-2 2M14 6l2-2" />
          <path d="M8 18h2M12 18h2" />
        </svg>
      )
    case 'mask':
      return (
        <svg {...common}>
          <rect x="4" y="5" width="16" height="14" rx="1.5" />
          <rect x="8" y="9" width="8" height="6" fill="currentColor" opacity="0.45" stroke="none" />
        </svg>
      )
    case 'intensity':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
        </svg>
      )
    case 'copy':
      return (
        <svg {...common}>
          <rect x="8" y="8" width="11" height="11" rx="1.5" />
          <path d="M6 16V5.5A1.5 1.5 0 0 1 7.5 4H16" />
        </svg>
      )
    case 'mip':
      return (
        <svg {...common}>
          <rect x="4" y="5" width="16" height="14" rx="1.5" />
          <path d="M7 15V9l3 4 3-4v6M15 9v6" />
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
