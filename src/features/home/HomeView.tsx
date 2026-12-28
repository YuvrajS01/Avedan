import { useHashRoute } from '../../hooks/useHashRoute'
import type { Route } from '../../app/routes'
import { ROUTE_INFO } from '../../app/tools'
import { NavIcon } from '../../components/NavBar'

const PRIMARY: Route[] = ['photo', 'signature', 'forms']
const MORE: Route[] = ['thumb', 'document', 'batch', 'kit']

function ShieldIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

function ArrowIcon() {
  return (
    <svg className="index-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m13 5 7 7-7 7" />
    </svg>
  )
}

export function HomeView() {
  const { navigate } = useHashRoute()

  return (
    <section className="view" aria-labelledby="home-title">
      <h1 id="home-title">Make your photo and signature form&#8209;ready.</h1>
      <p className="lede">
        Crop, resize, compress and validate to the exact requirements of your
        application form. No uploads, no tracking — everything runs in your
        browser.
      </p>
      <ul className="index-list">
        {PRIMARY.map((route, index) => (
          <li key={route}>
            <button
              type="button"
              className="index-row"
              onClick={() => navigate(route)}
            >
              <span className="index-num" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="index-label">{ROUTE_INFO[route].label}</span>
              <ArrowIcon />
              <span className="index-hint">{ROUTE_INFO[route].hint}</span>
            </button>
          </li>
        ))}
      </ul>
      <h2 className="section-label">More tools</h2>
      <ul className="tool-grid">
        {MORE.map((route) => (
          <li key={route}>
            <button type="button" className="tool-tile" onClick={() => navigate(route)}>
              <NavIcon route={route} />
              <span>
                <span className="tool-name">{ROUTE_INFO[route].title}</span>
                <span className="tool-hint">{ROUTE_INFO[route].hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="privacy-note">
        <ShieldIcon />
        Processed on your device, never uploaded. Works offline after the first visit.
      </p>
    </section>
  )
}
