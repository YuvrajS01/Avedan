import { DropZone } from '../../components/DropZone'
import { InkFlow } from '../shared/InkFlow'
import { processThumb } from './processThumb'

export function ThumbView() {
  return (
    <InkFlow
      kind="thumb"
      noun="thumb impression"
      title="Prepare a thumb impression"
      lede="Upload a clear scan or photo of your thumb impression on white paper. The ink should be dark and the ridges visible."
      process={processThumb}
      renderIntake={({ busy, openFile }) => (
        <DropZone
          title="Drop your thumb impression here"
          buttonLabel="Upload thumb impression"
          inputLabel="Upload thumb impression image"
          hint="Dark ink on plain white paper works best"
          disabled={busy}
          onFiles={([file]) => openFile(file)}
        />
      )}
    />
  )
}
