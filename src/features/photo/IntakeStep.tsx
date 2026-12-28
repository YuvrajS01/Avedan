import type { ReactNode } from 'react'
import { DropZone } from '../../components/DropZone'
import { FlowSteps } from '../../components/FlowSteps'
import { BusyNote, ErrorNote } from '../../components/Notices'

interface IntakeStepProps {
  busy: boolean
  error: string | null
  cameraAvailable?: boolean
  onFile: (file: File) => void
  onCamera: () => void
  children?: ReactNode
}

export function IntakeStep({
  busy,
  error,
  cameraAvailable = false,
  onFile,
  onCamera,
  children,
}: IntakeStepProps) {
  return (
    <section className="view" aria-labelledby="photo-title">
      <FlowSteps current="add" />
      <h1 id="photo-title">Prepare a photo</h1>
      <p className="lede">
        Choose a photo from this device. It is opened locally and never uploaded.
      </p>
      {children}
      <DropZone
        title="Drop your photo here"
        buttonLabel="Upload photo"
        inputLabel="Upload photo"
        inputId="photo-file-input"
        disabled={busy}
        onFiles={([file]) => onFile(file)}
      >
        {cameraAvailable && (
          <>
            <div className="intake-divider" aria-hidden="true">
              or
            </div>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={onCamera}
            >
              Take a photo
            </button>
          </>
        )}
      </DropZone>
      {busy && <BusyNote>Opening your photo…</BusyNote>}
      {error && <ErrorNote>{error}</ErrorNote>}
    </section>
  )
}
