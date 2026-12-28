import { useEffect, type ComponentType } from 'react'
import type { Route } from './routes'
import { ROUTE_INFO } from './tools'
import { useHashRoute } from '../hooks/useHashRoute'
import { NavBar } from '../components/NavBar'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { ThemeToggle } from '../components/ThemeToggle'
import { useStepFocus } from '../hooks/useStepFocus'
import { HomeView } from '../features/home/HomeView'
import { PhotoView } from '../features/photo/PhotoView'
import { SignatureView } from '../features/signature/SignatureView'
import { ThumbView } from '../features/thumb/ThumbView'
import { KitView } from '../features/kit/KitView'
import { BatchView } from '../features/batch/BatchView'
import { DocumentView } from '../features/document/DocumentView'
import { FormsView } from '../features/forms/FormsView'

const VIEWS: Record<Route, ComponentType> = {
  home: HomeView,
  photo: PhotoView,
  signature: SignatureView,
  thumb: ThumbView,
  kit: KitView,
  batch: BatchView,
  document: DocumentView,
  forms: FormsView,
}

export function App() {
  const { route, navigate } = useHashRoute()
  const View = VIEWS[route]
  useStepFocus(route)

  useEffect(() => {
    const { title } = ROUTE_INFO[route]
    document.title = route === 'home' ? `Avedan — ${title}` : `${title} — Avedan`
  }, [route])

  return (
    <div className="app-shell">
      <button
        type="button"
        className="skip-link"
        // A normal #anchor would be read as a route by the hash router.
        onClick={() => document.getElementById('main')?.focus()}
      >
        Skip to content
      </button>
      <div className="app-sidebar">
        <div className="sidebar-top">
          <a className="brand" href="#/">
            <span className="brand-mark" aria-hidden="true">
              A
            </span>
            <span className="brand-name">Avedan</span>
          </a>
          <ThemeToggle />
        </div>
        <NavBar active={route} onNavigate={navigate} />
        <div className="sidebar-bottom">
          <p>Your image stays on this device — nothing is uploaded.</p>
          <p>Avedan works offline after its first load.</p>
        </div>
      </div>

      <div className="app-main">
        <main id="main" className="shell-main" tabIndex={-1}>
          <ErrorBoundary key={route}>
            <View />
          </ErrorBoundary>
        </main>
        <footer className="shell-footer">
          <p>
            Your image stays on this device while you process it — nothing is
            uploaded, and Avedan works offline after its first load.
          </p>
        </footer>
      </div>
    </div>
  )
}
