import { useRef, useState } from 'react'
import { CandidateList } from '../components/CandidateList'
import { Disclaimer } from '../components/Disclaimer'
import { Header } from '../components/Header'
import { OcrReview, type OcrStatus } from '../components/OcrReview'
import { PrescriptionInput } from '../components/PrescriptionInput'
import { InteractionOverview } from '../components/InteractionOverview'
import { ReportPanel } from '../components/ReportPanel'
import { StepProgress } from '../components/StepProgress'
import { validateFile } from '../lib/fileValidation'
import { findingKey, medicinePairKey } from '../lib/findings'
import { checkDrugInteractions, explainFinding, extractPrescriptionText } from '../services/api'
import type { OcrExtractResponse } from '../types/ocr'
import type {
  AnalysisMedicineInput,
  AnalysisReport,
  ExplainFindingResponse,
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
  const [explanations, setExplanations] = useState<Record<string, ExplainFindingResponse>>({})
  const [explanationLoading, setExplanationLoading] = useState<Record<string, boolean>>({})
  const [explanationErrors, setExplanationErrors] = useState<Record<string, string>>({})
  const [focusedFindingKey, setFocusedFindingKey] = useState<string | null>(null)
  const nextCandidateId = useRef(1)

  function invalidateAnalysis() {
    setConfirmed(false)
    setReport(null)
    setAnalysisError(null)
    setExplanations({})
    setExplanationLoading({})
    setExplanationErrors({})
    setFocusedFindingKey(null)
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
    setExplanations({})
    setExplanationLoading({})
    setExplanationErrors({})
    setFocusedFindingKey(null)
  }

  async function handleCheckInteractions() {
    if (analysisLoading || !confirmed || candidates.length < 2) {
      return
    }

    setAnalysisLoading(true)
    setAnalysisError(null)
    setExplanations({})
    setExplanationErrors({})
    setFocusedFindingKey(null)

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

  async function handleExplain(medicineA: string, medicineB: string) {
    const key = medicinePairKey(medicineA, medicineB)
    if (explanationLoading[key]) return
    setExplanationLoading((previous) => ({ ...previous, [key]: true }))
    setExplanationErrors((previous) => ({ ...previous, [key]: '' }))
    try {
      const result = await explainFinding(medicineA, medicineB)
      setExplanations((previous) => ({ ...previous, [key]: result }))
    } catch (error) {
      setExplanationErrors((previous) => ({
        ...previous,
        [key]: error instanceof Error ? error.message : 'Could not retrieve FDA evidence.',
      }))
    } finally {
      setExplanationLoading((previous) => ({ ...previous, [key]: false }))
    }
  }

  function handleNodeSelect(medicine: string) {
    const relatedFinding = report?.findings.find(
      (finding) => finding.matchedA === medicine || finding.matchedB === medicine,
    )
    if (relatedFinding) {
      setFocusedFindingKey(findingKey(relatedFinding))
    }
  }

  return (
    <div className="min-h-screen">
      <a href="#workflow" className="skip-link">
        Skip to the review steps
      </a>
      <Header />

      <main
        id="workflow"
        className="mx-auto w-full max-w-6xl px-4 pb-24 pt-10 sm:px-6 sm:pt-14 lg:px-8"
      >
        <div className="relative isolate animate-fade-up">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 left-1/2 -z-10 h-72 w-[46rem] max-w-full -translate-x-1/2 rounded-full bg-teal-200/25 blur-3xl"
          />
          <p className="inline-flex items-center gap-2 rounded-full border border-teal-700/15 bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-teal-800 shadow-sm backdrop-blur">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-teal-500" />
            Medication review, step by step
          </p>
          <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
            Review a prescription for possible drug interactions
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Add a prescription, check the text the computer read, confirm the medicine list, then
            read the report. Nothing is checked until you confirm the list yourself.
          </p>
          <ul className="mt-6 flex flex-wrap gap-2 text-sm">
            <li className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/5 bg-white/80 px-3 py-1.5 text-slate-600 shadow-sm backdrop-blur">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-teal-500" />
              Partial local DDInter dataset
            </li>
            <li className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/5 bg-white/80 px-3 py-1.5 text-slate-600 shadow-sm backdrop-blur">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Synthetic prescriptions only
            </li>
            <li className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/5 bg-white/80 px-3 py-1.5 text-slate-600 shadow-sm backdrop-blur">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-slate-400" />
              Research prototype, not a medical device
            </li>
          </ul>
        </div>

        <div className="mt-8 animate-fade-up" style={{ animationDelay: '80ms' }}>
          <StepProgress
            hasFile={selectedFile !== null}
            hasOcrText={ocrResult !== null}
            isConfirmed={confirmed}
            hasReport={report !== null}
          />
        </div>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-12 lg:gap-7">
          <div
            className="min-w-0 animate-fade-up space-y-6 lg:col-span-5"
            style={{ animationDelay: '140ms' }}
          >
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

          <div
            className="min-w-0 animate-fade-up lg:col-span-7"
            style={{ animationDelay: '200ms' }}
          >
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
          </div>
        </div>

        <div
          className="mt-10 animate-fade-up space-y-6"
          style={{ animationDelay: '260ms' }}
        >
          <ReportPanel
            confirmedCount={confirmed ? candidates.length : 0}
            report={report}
            loading={analysisLoading}
            error={analysisError}
            onCheck={handleCheckInteractions}
            onApplySuggestion={handleApplySuggestion}
            explanations={explanations}
            explanationLoading={explanationLoading}
            explanationErrors={explanationErrors}
            onExplain={handleExplain}
            focusedFindingKey={focusedFindingKey}
          />

          <InteractionOverview
            report={report}
            focusedFindingKey={focusedFindingKey}
            onFindingFocus={setFocusedFindingKey}
            onNodeSelect={handleNodeSelect}
          />
        </div>

        <Disclaimer />
      </main>
    </div>
  )
}
