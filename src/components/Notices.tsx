import type { ReactNode } from 'react'

export function BusyNote({ children }: { children: ReactNode }) {
  return (
    <p className="busy-note" role="status">
      <span className="spinner" aria-hidden="true" />
      {children}
    </p>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className="error-note" role="alert">
      {children}
    </p>
  )
}
