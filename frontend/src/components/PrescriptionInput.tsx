import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import { ACCEPT_ATTRIBUTE, MAX_UPLOAD_BYTES, formatFileSize } from '../lib/fileValidation'
import { Alert } from './Alert'
import { CloseIcon, FileIcon, LockIcon, PlusIcon, SpinnerIcon, UploadIcon } from './Icons'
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
  'w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-3 text-base text-slate-900 ' +
  'shadow-[inset_0_1px_2px_rgb(15_23_42/0.04)] placeholder:text-slate-400 ' +
  'focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15'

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
      eyebrow="Upload or type"
      title="Prescription input"
      description="Upload a photo or PDF and let the computer read it, or type the medicine names yourself."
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
        className={`group/drop flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-5 py-9 text-center transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
          isDragging
            ? 'scale-[0.995] border-teal-600 bg-teal-50 shadow-inner'
            : 'border-slate-300 bg-slate-50/60 hover:border-teal-500 hover:bg-teal-50/40'
        }`}
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-teal-700 shadow-sm ring-1 ring-slate-900/5 transition-transform duration-200 group-hover/drop:-translate-y-0.5">
          <UploadIcon className="h-7 w-7" />
        </span>
        <span className="mt-1 text-base font-semibold text-slate-800">
          Drag and drop a prescription, or click to browse
        </span>
        <span className="text-sm text-slate-500">
          PNG, JPG, JPEG, or PDF · up to {formatFileSize(MAX_UPLOAD_BYTES)}
        </span>
        <span className="text-sm text-slate-500">
          Use synthetic or anonymized documents only.
        </span>
      </button>

      {fileError ? (
        <Alert variant="error" title="File not accepted" className="mt-3">
          {fileError}
        </Alert>
      ) : null}

      {file ? (
        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-900/5 bg-white shadow-soft">
          <div className="flex items-start gap-3 p-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-700/10">
              <FileIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-medium text-slate-900" title={file.name}>
                {file.name}
              </p>
              <p className="mt-0.5 text-sm text-slate-500">
                {formatFileSize(file.size)} · {file.type || 'unknown type'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRemoveFile}
              disabled={ocrLoading}
              aria-label="Remove selected file"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CloseIcon className="h-4 w-4" />
              Remove
            </button>
          </div>

          <div className="border-t border-slate-900/5 bg-slate-50/70 p-3.5">
            <button
              type="button"
              onClick={onExtract}
              disabled={ocrLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-teal-600 to-teal-700 px-4 py-3 text-base font-semibold text-white shadow-md shadow-teal-900/20 ring-1 ring-inset ring-white/10 hover:from-teal-700 hover:to-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {ocrLoading ? (
                <>
                  <SpinnerIcon className="h-5 w-5 animate-spin" />
                  Extracting text…
                </>
              ) : (
                'Extract text with OCR'
              )}
            </button>
            <p className="mt-2.5 flex items-start gap-1.5 text-sm leading-relaxed text-slate-500">
              <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>
                The selected file is transmitted to OCR.space, a third-party service, for text
                extraction.
              </span>
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-5 rounded-2xl border border-slate-900/5 bg-slate-50/60 p-4">
        <p className="text-base font-semibold text-slate-900">Or enter a medicine manually</p>
        <p className="mt-1 text-sm leading-relaxed text-slate-500">
          Manual entries are added as candidates. They are not verified or analyzed.
        </p>
        <form onSubmit={handleManualSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="manual-medicine"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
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
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-800 shadow-sm hover:border-teal-400 hover:bg-teal-50 hover:text-teal-900"
          >
            <PlusIcon className="h-4 w-4" />
            Add
          </button>
        </form>
        {manualError ? (
          <p id="manual-medicine-error" role="alert" className="mt-2 text-sm text-rose-700">
            {manualError}
          </p>
        ) : null}
      </div>
    </SectionCard>
  )
}
