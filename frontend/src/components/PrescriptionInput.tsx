import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import { ACCEPT_ATTRIBUTE, MAX_UPLOAD_BYTES, formatFileSize } from '../lib/fileValidation'
import { Alert } from './Alert'
import { CloseIcon, FileIcon, PlusIcon, SpinnerIcon, UploadIcon } from './Icons'
import { SectionCard } from './SectionCard'

interface PrescriptionInputProps {
  file: File | null
  fileError: string | null
  ocrLoading: boolean
  onFileSelected: (file: File) => void
  onRemoveFile: () => void
  onExtract: () => void
  onAddManual: (name: string) => void
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 ' +
  'placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 ' +
  'focus:ring-teal-600/20'

export function PrescriptionInput({
  file,
  fileError,
  ocrLoading,
  onFileSelected,
  onRemoveFile,
  onExtract,
  onAddManual,
}: PrescriptionInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const manualInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [manualName, setManualName] = useState('')
  const [manualError, setManualError] = useState<string | null>(null)

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    setIsDragging(false)
    const dropped = event.dataTransfer.files?.[0]
    if (dropped) {
      onFileSelected(dropped)
    }
  }

  function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = manualName.trim()
    if (!name) {
      setManualError('Enter a medicine name before adding it.')
      return
    }
    if (name.length > 120) {
      setManualError('Medicine names must be 120 characters or fewer.')
      return
    }
    onAddManual(name)
    setManualName('')
    setManualError(null)
    manualInputRef.current?.focus()
  }

  return (
    <SectionCard
      id="prescription-input"
      step="1"
      title="Prescription input"
      description="Upload a prescription image or PDF for OCR, or type medicine names yourself."
    >
      <input
        ref={fileInputRef}
        id="prescription-file"
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        aria-label="Upload prescription file"
        className="sr-only"
        disabled={ocrLoading}
        onChange={(event) => {
          const selected = event.target.files?.[0]
          if (selected) {
            onFileSelected(selected)
          }
          // Allow selecting the same file again after a removal.
          event.target.value = ''
        }}
      />

      <button
        type="button"
        disabled={ocrLoading}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault()
          if (!ocrLoading) {
            setIsDragging(true)
          }
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-7 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
          isDragging
            ? 'border-teal-600 bg-teal-50'
            : 'border-slate-300 bg-slate-50/70 hover:border-teal-500 hover:bg-teal-50/40'
        }`}
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-teal-700 ring-1 ring-slate-200">
          <UploadIcon className="h-5 w-5" />
        </span>
        <span className="text-sm font-medium text-slate-800">
          Drag and drop a prescription, or click to browse
        </span>
        <span className="text-xs text-slate-500">
          PNG, JPG, JPEG, or PDF · up to {formatFileSize(MAX_UPLOAD_BYTES)}
        </span>
        <span className="text-xs text-slate-500">
          Use synthetic or anonymized documents only.
        </span>
      </button>

      {fileError ? (
        <Alert variant="error" title="File not accepted" className="mt-3">
          {fileError}
        </Alert>
      ) : null}

      {file ? (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-200">
              <FileIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900" title={file.name}>
                {file.name}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatFileSize(file.size)} · {file.type || 'unknown type'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRemoveFile}
              disabled={ocrLoading}
              aria-label="Remove selected file"
              className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onExtract}
            disabled={ocrLoading}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {ocrLoading ? (
              <>
                <SpinnerIcon className="h-4 w-4 animate-spin" />
                Extracting text…
              </>
            ) : (
              'Extract text with OCR'
            )}
          </button>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            The selected file is transmitted to OCR.space, a third-party service, for text
            extraction.
          </p>
        </div>
      ) : null}

      <div className="mt-5 border-t border-slate-200 pt-5">
        <p className="text-sm font-medium text-slate-800">Or enter a medicine manually</p>
        <p className="mt-0.5 text-xs text-slate-500">
          Manual entries are added as candidates. They are not verified or analyzed.
        </p>
        <form onSubmit={handleManualSubmit} className="mt-3 flex gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="manual-medicine" className="sr-only">
              Medicine name
            </label>
            <input
              ref={manualInputRef}
              id="manual-medicine"
              type="text"
              value={manualName}
              maxLength={120}
              placeholder="e.g. Amoxicillin 500 mg"
              onChange={(event) => {
                setManualName(event.target.value)
                if (manualError) {
                  setManualError(null)
                }
              }}
              aria-invalid={manualError ? true : undefined}
              aria-describedby={manualError ? 'manual-medicine-error' : undefined}
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            <PlusIcon className="h-4 w-4" />
            Add
          </button>
        </form>
        {manualError ? (
          <p id="manual-medicine-error" role="alert" className="mt-2 text-xs text-rose-700">
            {manualError}
          </p>
        ) : null}
      </div>
    </SectionCard>
  )
}
