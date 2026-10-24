import { useRef, useState } from 'react'
import { CandidateList } from '../components/CandidateList'
import { Disclaimer } from '../components/Disclaimer'
import { Header } from '../components/Header'
import { OcrReview, type OcrStatus } from '../components/OcrReview'
import { PrescriptionInput } from '../components/PrescriptionInput'
import { ReportPanel } from '../components/ReportPanel'
import { validateFile } from '../lib/fileValidation'
import { checkDrugInteractions, extractPrescriptionText } from '../services/api'
import type { OcrExtractResponse } from '../types/ocr'
import type {
  AnalysisMedicineInput,
  AnalysisReport,
  ReviewedMedicine,
} from '../types/analysis'

export function Dashboard() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)

  const [ocrResult, setOcrResult] = useState<OcrExtractResponse | null>(null)
  const [ocrText, setOcrText] = useState('')
  const [ocrStatus, setOcrStatus] = useState<OcrStatus>('idle')
  const [ocrError, setOcrError] = useState<string | null>(null)

  const [candidates, setCandidates] = useState<ReviewedMedicine[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const [report, setReport] = useState<AnalysisReport | null>(null)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const nextCandidateId = useRef(1)

  function invalidateAnalysis() {
    setConfirmed(false)
    setReport(null)
    setAnalysisError(null)
  }

  function clearOcrState() {
    setOcrResult(null)
    setOcrText('')
    setOcrStatus('idle')
    setOcrError(null)
  }

  function handleFileSelected(file: File) {
    const validationError = validateFile(file)
    setFileError(validationError)
    setSelectedFile(validationError ? null : file)
    clearOcrState()
  }

  function handleRemoveFile() {
    setSelectedFile(null)
    setFileError(null)
    clearOcrState()
  }

  async function handleExtract() {
    if (!selectedFile || ocrStatus === 'loading') {
      return
    }

    setOcrStatus('loading')
    setOcrError(null)
    setOcrResult(null)
    setOcrText('')

    try {
      const result = await extractPrescriptionText(selectedFile)
      setOcrResult(result)
      setOcrText(result.text)
      setOcrStatus('idle')
    } catch (error) {
      setOcrStatus('error')
      setOcrError(
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred while extracting text. Please try again.',
      )
    }
  }

  function addCandidate(name: string, source: ReviewedMedicine['source']) {
    const trimmed = name.trim()
    if (!trimmed) {
      return
    }
    setCandidates((previous) => [
      ...previous,
      {
        id: `candidate-${nextCandidateId.current++}`,
        name: trimmed,
        source,
      },
    ])
    invalidateAnalysis()
  }

  function handleSelectLine(line: string) {
    const trimmed = line.trim()
    const alreadyAdded = candidates.some(
      (candidate) => candidate.name.trim().toLowerCase() === trimmed.toLowerCase(),
    )
    if (!trimmed || alreadyAdded) {
      return
    }
    addCandidate(trimmed, 'ocr')
  }

  function handleUpdateCandidate(id: string, name: string) {
    setCandidates((previous) =>
      previous.map((candidate) => (candidate.id === id ? { ...candidate, name } : candidate)),
    )
    invalidateAnalysis()
  }

  function handleRemoveCandidate(id: string) {
    setCandidates((previous) => previous.filter((candidate) => candidate.id !== id))
    invalidateAnalysis()
  }

  function handleClearCandidates() {
    setCandidates([])
    invalidateAnalysis()
  }

  function handleSetDdinterName(id: string, name: string | null) {
    setCandidates((previous) =>
      previous.map((candidate) =>
        candidate.id === id
          ? { ...candidate, ddinterName: name ?? undefined }
          : candidate,
      ),
    )
    invalidateAnalysis()
  }

  function handleApplySuggestion(rawName: string, ddinterName: string) {
    setCandidates((previous) =>
      previous.map((candidate) =>
        candidate.name.trim().toLowerCase() === rawName.trim().toLowerCase()
          ? { ...candidate, ddinterName }
          : candidate,
      ),
    )
    invalidateAnalysis()
  }

  function handleConfirm() {
    const allNamed = candidates.every((candidate) => candidate.name.trim().length > 0)
    if (candidates.length === 0 || !allNamed) {
      return
    }
    setConfirmed(true)
    setReport(null)
    setAnalysisError(null)
  }

  async function handleCheckInteractions() {
    if (analysisLoading || !confirmed || candidates.length < 2) {
      return
    }

    setAnalysisLoading(true)
    setAnalysisError(null)

    const payload: AnalysisMedicineInput[] = candidates.map((candidate) => ({
      rawName: candidate.name.trim(),
      ...(candidate.ddinterName ? { ddinterName: candidate.ddinterName } : {}),
    }))

    try {
      const result = await checkDrugInteractions(payload)
      setReport(result)
    } catch (error) {
      setAnalysisError(
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred while checking drug interactions. Please try again.',
      )
    } finally {
      setAnalysisLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />

      <main className="mx-auto w-full max-w-6xl px-4 pb-10 pt-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-teal-950">
              Stage 2 — Prescription intake and drug-interaction check
            </p>
            <p className="mt-0.5 text-sm leading-relaxed text-teal-900/80">
              Extract text, confirm medicines, and check pairwise interactions against a local DDInter
              dataset with conservative RxNorm normalization. Not medical advice.
            </p>
          </div>
          <span className="shrink-0 self-start rounded-full border border-teal-300 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 sm:self-auto">
            Local DDInter lookup
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          <div className="space-y-6 lg:col-span-3">
            <PrescriptionInput
              file={selectedFile}
              fileError={fileError}
              ocrLoading={ocrStatus === 'loading'}
              onFileSelected={handleFileSelected}
              onRemoveFile={handleRemoveFile}
              onExtract={handleExtract}
              onAddManual={(name) => addCandidate(name, 'manual')}
            />

            <OcrReview
              result={ocrResult}
              text={ocrText}
              status={ocrStatus}
              error={ocrError}
              candidates={candidates}
              onTextChange={setOcrText}
              onResetText={() => setOcrText(ocrResult?.text ?? '')}
              onSelectLine={handleSelectLine}
            />
          </div>

          <div className="space-y-6 lg:col-span-2">
            <CandidateList
              candidates={candidates}
              confirmed={confirmed}
              resolutions={report?.medicines ?? []}
              onUpdate={handleUpdateCandidate}
              onRemove={handleRemoveCandidate}
              onClear={handleClearCandidates}
              onConfirm={handleConfirm}
              onSetDdinterName={handleSetDdinterName}
            />

            <ReportPanel
              confirmedCount={confirmed ? candidates.length : 0}
              report={report}
              loading={analysisLoading}
              error={analysisError}
              onCheck={handleCheckInteractions}
              onApplySuggestion={handleApplySuggestion}
            />
          </div>
        </div>

        <Disclaimer />
      </main>
    </div>
  )
}
