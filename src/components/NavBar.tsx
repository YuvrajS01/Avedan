import { useEffect, useRef } from 'react'
import { ROUTES, type Route } from '../app/routes'
import { ROUTE_INFO } from '../app/tools'

export function NavIcon({ route }: { route: Route }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none' as const,
    stroke: 'currentColor' as const,
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    className: 'nav-icon',
  }
  switch (route) {
    case 'home':
      return (
        <svg {...common}>
          <path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5Z" />
        </svg>
      )
    case 'photo':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="13" rx="2" />
          <circle cx="12" cy="11.5" r="3" />
          <path d="M8 5 9.5 3h5L16 5" />
        </svg>
      )
    case 'signature':
      return (
        <svg {...common}>
          <path d="M12 19 5 12l3-3 7 7-3 3Z" />
          <path d="M14 6 18 2l2 2-4 4Z" />
          <path d="M5 19h7" />
        </svg>
      )
    case 'forms':
      return (
        <svg {...common}>
          <path d="M7 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5H7Z" />
          <path d="M12 3v5h5" />
        </svg>
      )
    case 'thumb':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="7" rx="5" ry="4" />
          <path d="M8.5 10.5c-1 1.5-1.5 3.5-1 6" />
          <path d="M15.5 10.5c1 1.5 1.5 3.5 1 6" />
          <path d="M10 13c0 1.2 0.9 2 2 2s2-0.8 2-2" />
        </svg>
      )
    case 'kit':
      return (
        <svg {...common}>
          <rect x="4" y="3" width="10" height="14" rx="1.5" />
          <path d="M8 7h6" />
          <path d="M8 11h6" />
          <path d="M14 3v4h4" />
        </svg>
      )
    case 'batch':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="7" height="7" rx="1" />
          <rect x="13" y="4" width="7" height="7" rx="1" />
          <rect x="4" y="13" width="7" height="7" rx="1" />
          <rect x="13" y="13" width="7" height="7" rx="1" />
        </svg>
      )
    case 'document':
      return (
        <svg {...common}>
          <rect x="5" y="3" width="14" height="18" rx="1.5" />
          <path d="M9 8h6" />
          <path d="M9 12h6" />
          <path d="M9 16h6" />
          <path d="M14 3v4h4" />
        </svg>
      )
  }
}

interface NavBarProps {
  active: Route
  onNavigate: (route: Route) => void
}

export function NavBar({ active, onNavigate }: NavBarProps) {
  const listRef = useRef<HTMLUListElement>(null)

  // On phones the bar scrolls sideways; keep the current section visible.
  useEffect(() => {
    const list = listRef.current
    const current = list?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!list || !current) return
    list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2
  }, [active])

  return (
    <nav className="shell-nav" aria-label="Primary">
      <ul className="nav-list" ref={listRef}>
        {ROUTES.map((route) => (
          <li key={route}>
            <button
              type="button"
              className={route === active ? 'nav-link is-active' : 'nav-link'}
              aria-current={route === active ? 'page' : undefined}
              onClick={() => onNavigate(route)}
            >
              <NavIcon route={route} />
              {ROUTE_INFO[route].label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
