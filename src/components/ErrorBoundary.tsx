import { Component, type ReactNode } from 'react'

/** Keeps one broken screen from blanking the whole app. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="view" aria-labelledby="crash-title">
        <h1 id="crash-title">Something went wrong</h1>
        <p className="lede">
          This screen stopped working. Your files are still on your device and nothing was sent
          anywhere. Reload to start again.
        </p>
        <button
          type="button"
          className="button button-primary"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </section>
    )
  }
}
