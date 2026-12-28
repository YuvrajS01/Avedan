import { useEffect, useMemo, useRef, useState } from 'react'
import { DropZone } from '../../components/DropZone'
import { BusyNote, ErrorNote } from '../../components/Notices'
import { RequirementsPanel } from '../../components/RequirementsPanel'
import { useHashRoute } from '../../hooks/useHashRoute'
import { useRequirements } from '../../hooks/useRequirements'
import { imageTypeOf, isSupportedImageType } from '../../processing/decode'
import { downloadUrl } from '../../utils/download'
import { revokeObjectUrl } from '../photo/processPhoto'
import { createZipBlob, blobToUint8Array } from '../../utils/zip'
import { processBatch, type BatchItem } from './batchProcess'
import { FileNamingField } from '../../components/FileNamingField'
import {
  getNamingTemplate,
  renderFileName,
  dedupeFileNames,
} from '../../domain/naming/fileNaming'
import { parseCSV, matchDatasetToFiles, type ParsedCSV } from '../../domain/dataset/csv'

type Kind = 'photo' | 'signature' | 'thumb'

const KIND_LABEL: Record<Kind, { one: string; many: string; hint: string }> = {
  photo: { one: 'photo', many: 'photos', hint: 'One person per photo, roughly centred' },
  signature: { one: 'signature', many: 'signatures', hint: 'Dark pen on plain paper' },
  thumb: { one: 'thumb impression', many: 'thumb impressions', hint: 'Dark ink on white paper' },
}

function releaseItems(items: BatchItem[]): void {
  for (const item of items) revokeObjectUrl(item.asset?.url ?? '')
}

export function BatchView() {
  const { presetId, navigate } = useHashRoute()
  const [batchKind, setBatchKind] = useState<Kind>('photo')
  const requirements = useRequirements(batchKind, presetId)
  const { profile, issues } = requirements
  const [files, setFiles] = useState<File[]>([])
  const [results, setResults] = useState<BatchItem[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [packaging, setPackaging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [zip, setZip] = useState<{ url: string; name: string } | null>(null)
  const [namingTemplate, setNamingTemplate] = useState(() => getNamingTemplate(presetId))
  const [dataset, setDataset] = useState<ParsedCSV | null>(null)
  const [datasetError, setDatasetError] = useState<string | null>(null)
  const datasetInputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const { one: kindLabel, many: kindPlural, hint: kindHint } = KIND_LABEL[batchKind]
  const processing = progress !== null
  const busy = processing || packaging

  const datasetMatch = useMemo(() => {
    if (!dataset || dataset.rows.length === 0 || files.length === 0) return null
    return matchDatasetToFiles(files, dataset.rows)
  }, [dataset, files])

  useEffect(() => {
    setNamingTemplate(getNamingTemplate(presetId))
  }, [presetId])

  // Results and ZIP are released independently: packaging a ZIP must not
  // invalidate the per-file downloads that are still on screen.
  useEffect(() => () => releaseItems(results), [results])
  useEffect(() => () => revokeObjectUrl(zip?.url ?? ''), [zip])
  useEffect(
    () => () => {
      abortRef.current?.abort()
      abortRef.current = null
    },
    [],
  )

  const discardResults = () => {
    setResults([])
    setZip(null)
  }

  const handleFiles = (incoming: File[]) => {
    const accepted = incoming.filter((file) => isSupportedImageType(imageTypeOf(file)))
    const skipped = incoming.length - accepted.length
    setError(
      skipped > 0
        ? `Some files were not JPG, PNG or WebP images and were skipped (${skipped}).`
        : null,
    )
    if (accepted.length === 0) return
    setFiles((current) => [...current, ...accepted])
    discardResults()
  }

  const removeFile = (index: number) => {
    setFiles((current) => current.filter((_, i) => i !== index))
    discardResults()
  }

  const handleDatasetFile = async (file: File | undefined) => {
    if (!file) return
    setDatasetError(null)
    try {
      let text: string
      if (typeof (file as unknown as { text?: () => Promise<string> }).text === 'function') {
        text = await (file as unknown as { text: () => Promise<string> }).text()
      } else {
        text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as string)
          reader.onerror = () => reject(reader.error)
          reader.readAsText(file)
        })
      }
      const parsed = parseCSV(text)
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setDatasetError('CSV appears empty or has no valid headers.')
        setDataset(null)
        return
      }
      setDataset(parsed)
    } catch (cause) {
      setDatasetError(cause instanceof Error ? cause.message : 'Could not parse CSV.')
      setDataset(null)
    }
  }

  const handleClearDataset = () => {
    setDataset(null)
    setDatasetError(null)
    if (datasetInputRef.current) datasetInputRef.current.value = ''
  }

  const handleProcess = async () => {
    if (issues.length > 0) {
      setError(issues[0])
      return
    }
    const controller = new AbortController()
    abortRef.current = controller
    setError(null)
    discardResults()
    setProgress({ done: 0, total: files.length })
    try {
      const items = await processBatch(
        files,
        batchKind,
        profile,
        (index, total, item) => {
          if (controller.signal.aborted) return
          setProgress({ done: item.status === 'processing' ? index : index + 1, total })
        },
        controller.signal,
      )
      if (abortRef.current === controller) setResults(items)
      else releaseItems(items)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Batch processing failed.')
    } finally {
      setProgress(null)
    }
  }

  const handleClear = () => {
    setFiles([])
    setError(null)
    discardResults()
  }

  const handleDownloadZip = async () => {
    const successful = results.filter((item) => item.status === 'done' && item.asset)
    if (successful.length === 0) {
      setError(`No successful ${kindPlural} to ZIP yet.`)
      return
    }
    setPackaging(true)
    setError(null)
    try {
      const template = namingTemplate || getNamingTemplate(presetId)
      const rawNames: string[] = []
      const entries: { name: string; data: Uint8Array }[] = []
      for (let index = 0; index < successful.length; index++) {
        const item = successful[index]
        const asset = item.asset!
        const originalBase = item.file.name.replace(/\.[^.]+$/, '') || kindLabel
        const ext = (asset.fileName.split('.').pop() ?? asset.format ?? 'jpg').replace(/^\.+/, '')
        const csvRow = datasetMatch?.matched.find((match) => match.file === item.file)?.row
        const rendered = renderFileName(template, {
          original: originalBase,
          index: index + 1,
          kind: batchKind,
          preset: presetId ?? 'manual',
          ext,
          csv: csvRow,
        })
        rawNames.push(rendered)
      }
      const deduped = dedupeFileNames(rawNames)
      for (let index = 0; index < successful.length; index++) {
        const asset = successful[index].asset!
        const data = await blobToUint8Array(asset.blob)
        entries.push({ name: deduped[index], data })
      }
      const zipBlob = createZipBlob(entries, new Date())
      const url = URL.createObjectURL(zipBlob)
      const name = `${presetId ?? 'batch'}-${batchKind}-${successful.length}.zip`
      setZip({ url, name })
      downloadUrl(url, name)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The ZIP could not be created.')
    } finally {
      setPackaging(false)
    }
  }

  const done = results.filter((item) => item.status === 'done' && item.asset)
  const passed = done.filter((item) => item.asset?.validation.status === 'pass').length
  const attention = done.length - passed
  const failed = results.filter((item) => item.status === 'error').length
  const skipped = results.filter((item) => item.status === 'queued').length
  const tally = [
    `${passed} of ${results.length} passed`,
    attention > 0 && `${attention} need attention`,
    failed > 0 && `${failed} failed`,
    skipped > 0 && `${skipped} not processed`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section className="view" aria-labelledby="batch-title">
      <h1 id="batch-title">Batch {kindPlural}</h1>
      <p className="lede">
        Prepare many {kindPlural} at once with the same settings.{' '}
        {batchKind === 'photo'
          ? 'Each one is centre-cropped, resized, compressed and checked in your browser.'
          : 'Each one is trimmed, fitted, compressed and checked in your browser.'}
      </p>

      <RequirementsPanel
        requirements={requirements}
        onClearPreset={() => navigate('batch')}
        showCleanPaper
      >
        <label className="field">
          <span>Asset kind</span>
          <select
            value={batchKind}
            disabled={busy}
            onChange={(event) => {
              setBatchKind(event.target.value as Kind)
              discardResults()
            }}
            aria-label="Batch asset kind"
          >
            <option value="photo">Photo</option>
            <option value="signature">Signature</option>
            <option value="thumb">Thumb impression</option>
          </select>
        </label>
      </RequirementsPanel>

      <details className="advanced-fields" style={{ marginBottom: '1rem' }}>
        <summary>Import dataset (CSV) — optional</summary>
        <div className="card" style={{ padding: '1rem', marginTop: '0.5rem' }}>
          <p className="profile-note">
            Local CSV parsed in this browser — never uploaded. Columns like <code>id</code>, <code>name</code>,{' '}
            <code>photo</code> are matched to files by filename (case-insensitive). First 5 rows previewed.
          </p>
          <input
            ref={datasetInputRef}
            type="file"
            accept=".csv,text/csv"
            aria-label="Import dataset CSV"
            onChange={(event) => {
              handleDatasetFile(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          {datasetError && (
            <p className="error-note" role="alert" style={{ marginTop: '0.5rem' }}>
              {datasetError}
            </p>
          )}
          {dataset && (
            <>
              <p className="profile-note" style={{ marginTop: '0.5rem' }}>
                {dataset.rows.length} rows, columns: {dataset.headers.join(', ')}
              </p>
              <div style={{ overflowX: 'auto', marginTop: '0.5rem' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      {dataset.headers.slice(0, 5).map((header) => (
                        <th key={header}>
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dataset.rows.slice(0, 5).map((row, index) => (
                      <tr key={index}>
                        {dataset.headers.slice(0, 5).map((header) => (
                          <td key={header}>
                            {row[header]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {dataset.rows.length > 5 && (
                <p className="profile-note">Showing 5 of {dataset.rows.length} rows.</p>
              )}
              <div className="step-actions" style={{ marginTop: '0.5rem' }}>
                <button type="button" className="button button-ghost" onClick={handleClearDataset}>
                  Clear dataset
                </button>
              </div>
            </>
          )}
          {datasetMatch && (
            <p className="profile-note" style={{ marginTop: '0.5rem' }}>
              <strong>
                {datasetMatch.matched.length} of {files.length} files matched
              </strong>{' '}
              · {datasetMatch.unmatchedFiles.length} unmatched files · {datasetMatch.unmatchedRows.length} unmatched
              rows
              {datasetMatch.matched.length > 0 && (
                <> — e.g. {datasetMatch.matched[0].file.name} ↔ {Object.values(datasetMatch.matched[0].row)[0]}</>
              )}
            </p>
          )}
          {dataset && files.length === 0 && (
            <p className="profile-note">Add files to see matching.</p>
          )}
        </div>
      </details>

      <DropZone
        title={`Drop your ${kindPlural} here`}
        buttonLabel={`Add ${kindPlural}`}
        inputLabel={`Upload batch ${kindPlural}`}
        hint={kindHint}
        multiple
        disabled={busy}
        onFiles={handleFiles}
      />

      {files.length > 0 && (
        <div className="card" style={{ marginTop: '1rem', padding: '1rem' }}>
          <p className="profile-note">
            {files.length} files queued —{' '}
            {batchKind === 'photo'
              ? 'each photo will be centre-cropped to the target shape.'
              : 'empty margins will be trimmed from each file.'}
          </p>
          <ul className="queue-list" aria-label="Queued files">
            {files.map((file, index) => (
              <li key={`${file.name}-${index}`} className="queue-row">
                <span className="queue-name">
                  {file.name} · {(file.size / 1024).toFixed(1)} KB
                </span>
                <button
                  type="button"
                  className="button button-ghost button-small"
                  aria-label={`Remove ${file.name}`}
                  disabled={busy}
                  onClick={() => removeFile(index)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <div className="step-actions">
            <button type="button" className="button button-secondary" onClick={handleClear} disabled={busy}>
              Clear
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={handleProcess}
              disabled={busy || files.length === 0}
            >
              {processing ? 'Processing…' : `Process ${files.length} ${kindPlural}`}
            </button>
          </div>
        </div>
      )}

      {progress && (
        <div className="batch-progress">
          <BusyNote>
            Processing {Math.min(progress.done + 1, progress.total)} of {progress.total}…
          </BusyNote>
          <progress value={progress.done} max={progress.total} aria-label="Batch progress" />
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={() => abortRef.current?.abort()}
          >
            Stop
          </button>
        </div>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}

      {results.length > 0 && (
        <>
          <div className="card" style={{ marginTop: '1rem', padding: '1rem' }}>
            <p
              className={
                passed === results.length ? 'validation-banner pass' : 'validation-banner attention'
              }
              role="status"
            >
              {tally}
            </p>
            <p className="profile-note">
              {batchKind === 'photo' ? 'Photos were centre-cropped automatically' : 'Empty margins were trimmed'} — check thumbnails
              before submitting.
            </p>
          </div>

          <ul className="preset-list" aria-label="Batch results">
            {results.map((item) => (
              <li key={item.id}>
                <div className="card preset-card">
                  <div className="preset-main">
                    <span className="preset-name">{item.file.name}</span>
                    {item.status === 'processing' && <span className="action-hint">Processing…</span>}
                    {item.status === 'done' && item.asset && (
                      <>
                        <span className="preset-line">
                          {item.asset.width} × {item.asset.height} px · {item.asset.format?.toUpperCase()} ·{' '}
                          {(item.asset.sizeBytes / 1024).toFixed(1)} KB
                        </span>
                        <span
                          className={item.asset.validation.status === 'pass' ? 'badge badge-verified' : 'badge badge-stale'}
                        >
                          {item.asset.validation.status === 'pass' ? 'Passed' : 'Needs attention'}
                        </span>
                        {item.asset.validation.status === 'attention' && (
                          <span className="profile-note">
                            {item.asset.validation.checks
                              .filter((check) => check.status === 'attention')
                              .map((check) => check.label)
                              .join(' · ')}
                          </span>
                        )}
                      </>
                    )}
                    {item.status === 'error' && <span className="error-note">{item.error}</span>}
                    {item.status === 'queued' && <span className="action-hint">Not processed</span>}
                  </div>
                  <div className="preset-actions">
                    {item.status === 'done' && item.asset && (
                      <>
                        {item.asset.url && (
                          <img
                            src={item.asset.url}
                            alt={`${item.file.name} preview`}
                            className="batch-thumb"
                          />
                        )}
                        <a className="button button-ghost" href={item.asset.url} download={item.asset.fileName}>
                          Download
                        </a>
                      </>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="card" style={{ marginTop: '1rem', padding: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem' }}>Download all</h3>
            <p className="profile-note">
              One ZIP with every finished file, built in your browser. File names follow your naming template.
            </p>
            <FileNamingField presetId={presetId} onChange={setNamingTemplate} />
            <div className="step-actions" style={{ marginTop: '0.75rem' }}>
              <button
                type="button"
                className="button button-primary"
                onClick={handleDownloadZip}
                disabled={busy || done.length === 0}
              >
                {packaging ? 'Packaging…' : `Download ZIP (${done.length} files)`}
              </button>
              {zip && (
                <a className="button button-ghost" href={zip.url} download={zip.name}>
                  Re-download ZIP
                </a>
              )}
              <button type="button" className="button button-secondary" onClick={handleClear} disabled={busy}>
                Clear batch
              </button>
            </div>
          </div>
        </>
      )}

      <p className="privacy-note" style={{ marginTop: '1rem' }}>
        Your images stay on this device — nothing is uploaded. Results are gone when you leave this page,
        so download them first.
      </p>
    </section>
  )
}
