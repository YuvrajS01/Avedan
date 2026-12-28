import { DropZone } from '../../components/DropZone'
import { InkFlow } from '../shared/InkFlow'
import { DrawCanvas } from './DrawCanvas'
import { processSignature } from './processSignature'

export function SignatureView() {
  return (
    <InkFlow
      kind="signature"
      noun="signature"
      title="Prepare a signature"
      lede="Upload a photo of a signed paper, or draw a new signature."
      process={processSignature}
      renderIntake={({ busy, openFile, startDrawing }) => (
        <DropZone
          title="Drop your signature here"
          buttonLabel="Upload signature"
          inputLabel="Upload signature image"
          hint="Dark pen on plain, unlined paper works best"
          disabled={busy}
          onFiles={([file]) => openFile(file)}
        >
          <div className="intake-divider" aria-hidden="true">
            or
          </div>
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={startDrawing}
          >
            Draw signature
          </button>
        </DropZone>
      )}
      renderDraw={({ busy, finish, cancel }) => (
        <DrawCanvas busy={busy} onFinish={finish} onCancel={cancel} />
      )}
    />
  )
}
