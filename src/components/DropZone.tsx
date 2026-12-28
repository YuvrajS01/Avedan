import { useEffect, useRef, useState, type ReactNode } from 'react'

interface DropZoneProps {
  title: string
  buttonLabel: string
  /** Accessible name of the file input. */
  inputLabel: string
  inputId?: string
  hint?: string
  multiple?: boolean
  disabled?: boolean
  onFiles: (files: File[]) => void
  children?: ReactNode
}

/** File intake by button, drag and drop, or clipboard paste. */
export function DropZone({
  title,
  buttonLabel,
  inputLabel,
  inputId,
  hint,
  multiple = false,
  disabled = false,
  onFiles,
  children,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const emit = (list: FileList | null | undefined) => {
    const files = Array.from(list ?? [])
    if (disabled || files.length === 0) return
    onFiles(multiple ? files : files.slice(0, 1))
  }
  const emitRef = useRef(emit)
  useEffect(() => {
    emitRef.current = emit
  })

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (!event.clipboardData?.files.length) return
      event.preventDefault()
      emitRef.current(event.clipboardData.files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  return (
    <div
      className={dragging ? 'intake-zone is-dragging' : 'intake-zone'}
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(event) => {
        // Moving onto a child also fires dragleave on the zone.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        emit(event.dataTransfer.files)
      }}
    >
      <p className="intake-title">{title}</p>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={multiple}
        aria-label={inputLabel}
        tabIndex={-1}
        className="visually-hidden"
        onChange={(event) => {
          emit(event.target.files)
          event.target.value = ''
        }}
      />
      <button
        type="button"
        className="button button-primary"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        {buttonLabel}
      </button>
      <p className="intake-alt">
        {multiple ? 'or drop or paste images here' : 'or drop or paste an image here'}
      </p>
      {hint && <p className="option-hint">{hint}</p>}
      {children}
    </div>
  )
}
