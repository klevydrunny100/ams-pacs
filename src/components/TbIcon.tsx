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
    case 'whatsapp':
      return (
        <svg width={24} height={24} viewBox="0 0 24 24" aria-hidden>
          <path
            fill="#25D366"
            d="M12.04 2C6.58 2 2.15 6.4 2.15 11.84c0 1.99.59 3.84 1.6 5.4L2 22l4.93-1.62a9.86 9.86 0 0 0 5.11 1.4h.01c5.46 0 9.89-4.4 9.89-9.84C21.94 6.4 17.5 2 12.04 2z"
          />
          <path
            fill="#fff"
            d="M17.3 14.55c-.27-.14-1.6-.79-1.85-.88-.25-.09-.43-.14-.61.14-.18.27-.7.88-.86 1.06-.16.18-.32.2-.59.07-.27-.14-1.14-.42-2.17-1.34-.8-.71-1.34-1.59-1.5-1.86-.16-.27-.02-.41.12-.54.12-.12.27-.32.41-.48.14-.16.18-.27.27-.45.09-.18.05-.34-.02-.48-.07-.14-.61-1.47-.84-2.01-.22-.53-.45-.46-.61-.46h-.52c-.18 0-.48.07-.73.34-.25.27-.96.94-.96 2.29s.98 2.65 1.12 2.83c.14.18 1.93 2.95 4.68 4.14.65.28 1.16.45 1.56.58.65.21 1.25.18 1.72.11.52-.08 1.6-.65 1.83-1.28.23-.63.23-1.17.16-1.28-.07-.11-.25-.18-.52-.32z"
          />
        </svg>
      )
    case 'gmail':
      return (
        <svg width={24} height={24} viewBox="0 0 24 24" aria-hidden>
          <path fill="#EA4335" d="M3 6.5v11A1.5 1.5 0 0 0 4.5 19H7V9.2l5 3.75L17 9.2V19h2.5A1.5 1.5 0 0 0 21 17.5v-11L12 12.5 3 6.5z" />
          <path fill="#FBBC04" d="M21 6.5V5a1.5 1.5 0 0 0-1.5-1.5H17L12 7.25 7 3.5H4.5A1.5 1.5 0 0 0 3 5v1.5l9 6 9-6z" />
          <path fill="#34A853" d="M3 6.5 7 9.2V19H4.5A1.5 1.5 0 0 1 3 17.5v-11z" />
          <path fill="#4285F4" d="M21 6.5v11a1.5 1.5 0 0 1-1.5 1.5H17V9.2l4-2.7z" />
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
