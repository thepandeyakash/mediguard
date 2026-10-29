import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Dashboard } from './Dashboard'
import { ANALYSIS_IDLE_MESSAGE, type AnalysisReport } from '../types/analysis'
import type { OcrExtractResponse } from '../types/ocr'
import { MAX_UPLOAD_BYTES } from '../lib/fileValidation'

const OCR_RESPONSE: OcrExtractResponse = {
  status: 'success',
  text: 'Amoxicillin 500 mg\nParacetamol 650 mg\nTake twice daily after food',
  lines: [
    'Amoxicillin 500 mg',
    'Paracetamol 650 mg',
    'Take twice daily after food',
  ],
  page_count: 1,
  failed_page_count: 0,
  processing_time_ms: 1234,
  provider: 'ocr.space',
  warning: null,
}

const SUCCESSFUL_ANALYSIS_REPORT: AnalysisReport = {
  status: 'completed',
  dataset: {
    source: 'DDInter 2.0 bulk CSV dataset (local copy)',
    url: 'https://ddinter2.scbdd.com/',
    filesLoaded: 8,
    filesExpected: 8,
    filesMissing: [],
    fileErrorCount: 0,
    rowsLoaded: 220000,
    invalidRows: 50,
    duplicateRowsCollapsed: 60000,
    uniqueDrugs: 1939,
    uniquePairs: 160235,
    partial: false,
  },
  medicines: [
    {
      rawName: 'Warfarin',
      lookupName: 'Warfarin',
      rxnormRxcui: '11289',
      rxnormName: 'warfarin',
      ingredientName: 'warfarin',
      ddinterName: 'Warfarin',
      ddinterId: 'DDInter11289',
      status: 'resolved',
      method: 'rxnorm_ingredient',
      note: 'Matched through an unambiguous RxNorm ingredient',
      suggestions: [],
    },
    {
      rawName: 'Ibuprofen',
      lookupName: 'Ibuprofen',
      rxnormRxcui: '5640',
      rxnormName: 'ibuprofen',
      ingredientName: 'ibuprofen',
      ddinterName: 'Ibuprofen',
      ddinterId: 'DDInter5640',
      status: 'resolved',
      method: 'rxnorm_ingredient',
      note: 'Matched through an unambiguous RxNorm ingredient',
      suggestions: [],
    },
  ],
  findings: [
    {
      medicineA: 'Warfarin',
      medicineB: 'Ibuprofen',
      matchedA: 'Warfarin',
      matchedB: 'Ibuprofen',
      severity: 'Major',
      severityRaw: 'Major',
      severityDefinition:
        'DDInter category definition: life-threatening and/or requiring medical treatment to minimise severe adverse effects.',
      sourceDescription: null,
      evidence: [
        {
          source: 'DDInter 2.0 bulk CSV dataset (local copy)',
          url: 'https://ddinter2.scbdd.com/',
          identifier: 'DDInter11289/DDInter5640',
          files: ['ddinter_downloads_code_B.csv'],
        },
      ],
    },
  ],
  unresolved: [],
  pairsChecked: 1,
  pairsWithoutRecords: 0,
  noMatchMessage: 'No interaction found in the available DDInter dataset.',
  limitations: [
    'The local DDInter bulk export is a partial dataset covering ATC groups A, B, D, H, L, P, R, and V.',
    'No patient-specific factors, doses, allergies, diagnoses, or alternative medicines are evaluated.',
  ],
  explanationStatus: 'not_available_no_source_text',
  explanationNote:
    'The local DDInter bulk export contains no interaction descriptions, mechanisms, or citations.',
  disclaimer:
    'MediGuard is a research prototype. Findings reflect records in a partial third-party dataset and are not medical advice.',
}

const PARTIAL_UNRESOLVED_REPORT: AnalysisReport = {
  status: 'partial',
  dataset: {
    source: 'DDInter 2.0 bulk CSV dataset (local copy)',
    url: 'https://ddinter2.scbdd.com/',
    filesLoaded: 8,
    filesExpected: 8,
    filesMissing: [],
    fileErrorCount: 0,
    rowsLoaded: 220000,
    invalidRows: 50,
    duplicateRowsCollapsed: 60000,
    uniqueDrugs: 1939,
    uniquePairs: 160235,
    partial: false,
  },
  medicines: [
    {
      rawName: 'Dolo 650',
      lookupName: 'Dolo 650',
      status: 'unresolved',
      note: 'No RxNorm match was found. Select a DDInter name manually if you can identify the correct source entry.',
      suggestions: [{ name: 'Acetaminophen', ddinterId: 'DDInter161' }],
    },
    {
      rawName: 'Warfarin',
      lookupName: 'Warfarin',
      rxnormRxcui: '11289',
      ingredientName: 'warfarin',
      ddinterName: 'Warfarin',
      ddinterId: 'DDInter11289',
      status: 'resolved',
      suggestions: [],
    },
  ],
  findings: [],
  unresolved: [
    {
      rawName: 'Dolo 650',
      lookupName: 'Dolo 650',
      status: 'unresolved',
      note: 'No RxNorm match was found. Select a DDInter name manually if you can identify the correct source entry.',
      suggestions: [{ name: 'Acetaminophen', ddinterId: 'DDInter161' }],
    },
  ],
  pairsChecked: 0,
  pairsWithoutRecords: 0,
  noMatchMessage: 'No interaction found in the available DDInter dataset.',
  limitations: [
    '1 medicine name(s) could not be resolved and were excluded from pair checks.',
  ],
  explanationStatus: 'not_available_no_source_text',
  explanationNote: 'The local DDInter bulk export contains no interaction descriptions.',
  disclaimer: 'MediGuard is a research prototype.',
}

const EXPLAIN_RESPONSE = {
  ddinterEdge: {
    medicineA: 'Warfarin',
    medicineB: 'Ibuprofen',
    severityRaw: 'Major',
    sourceIds: ['DDInter11289/DDInter5640'],
    sourceFiles: ['ddinter_downloads_code_B.csv'],
    partialDataset: false,
  },
  fdaEvidence: {
    retrievalStatus: 'available',
    evidenceStatus: 'supporting_label_evidence_found',
    retrievalReason: null,
    ambiguousLabelCount: 0,
    excerpts: [
      {
        excerptId: 'fda-warfarin-1',
        labelId: 'set-warfarin',
        sourceLink: 'https://api.fda.gov/drug/label.json',
        section: 'drug_interactions',
        text: 'Warfarin and ibuprofen are named in this label excerpt.',
        explicitlyNamesPartner: true,
      },
    ],
  },
  aiExplanation: {
    status: 'available',
    message: 'AI-generated summary — may be incomplete.',
    summary: 'The supplied label excerpt names both medicines.',
    excerptIds: ['fda-warfarin-1'],
  },
  disclaimer: 'MediGuard is a research prototype.',
}

function makePngFile(name = 'prescription.png'): File {
  return new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, {
    type: 'image/png',
  })
}

async function uploadFile(file: File) {
  const user = userEvent.setup({ delay: null })
  const input = screen.getByLabelText('Upload prescription file')
  await user.upload(input, file)
  return user
}

function stubFetchJson(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('Dashboard', () => {
  it('renders the research prototype dashboard and all workflow sections', () => {
    render(<Dashboard />)

    expect(screen.getByRole('heading', { level: 1, name: 'MediGuard' })).toBeInTheDocument()
    expect(
      screen.getByText('Prescription review and drug-interaction research.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Research prototype — not for clinical decision-making.'),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('region', { name: 'Prescription input' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'OCR text review' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Reviewed medicines' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Interaction report' })).toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: 'Interaction overview' }),
    ).toBeInTheDocument()

    expect(screen.queryByText(/Stage 2/)).not.toBeInTheDocument()
    expect(screen.getByText(ANALYSIS_IDLE_MESSAGE)).toBeInTheDocument()
    expect(screen.getByText(/not a substitute for advice/i)).toBeInTheDocument()
    expect(screen.getByText(/third-party service, for text extraction/i)).toBeInTheDocument()
    expect(
      screen.getByText(/Findings reflect a partial DDInter dataset/i),
    ).toBeInTheDocument()
  })

  it('shows a validation error for unsupported files', () => {
    render(<Dashboard />)
    fireEvent.change(screen.getByLabelText('Upload prescription file'), {
      target: { files: [new File(['text'], 'notes.txt', { type: 'text/plain' })] },
    })

    expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported file type/i)
    expect(screen.queryByText('notes.txt')).not.toBeInTheDocument()
  })

  it('shows a validation error for oversized files', async () => {
    render(<Dashboard />)
    const oversized = new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'large.png', {
      type: 'image/png',
    })

    await uploadFile(oversized)

    expect(screen.getByRole('alert')).toHaveTextContent(/File is too large/i)
  })

  it('shows a loading state while OCR is running', async () => {
    render(<Dashboard />)
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
    const user = await uploadFile(makePngFile())

    await user.click(screen.getByRole('button', { name: 'Extract text with OCR' }))

    expect(screen.getByRole('status')).toHaveTextContent(
      /Extracting text from your prescription/i,
    )
    expect(screen.getByRole('button', { name: /Extracting text/i })).toBeDisabled()
  })

  it('displays successful OCR text and lets the user add a review line', async () => {
    render(<Dashboard />)
    const fetchMock = stubFetchJson(OCR_RESPONSE)
    const user = await uploadFile(makePngFile())

    await user.click(screen.getByRole('button', { name: 'Extract text with OCR' }))

    expect(await screen.findByLabelText('Extracted text (editable)')).toHaveValue(
      OCR_RESPONSE.text,
    )
    expect(screen.getByText('1 page')).toBeInTheDocument()
    expect(screen.getByText('1234 ms')).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Add line 1 as a candidate medicine' }),
    )

    expect(screen.getByLabelText('Candidate medicine 1')).toHaveValue('Amoxicillin 500 mg')
    expect(
      screen.getByRole('button', { name: 'Add line 1 as a candidate medicine' }),
    ).toBeDisabled()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toContain('/ocr/extract')
    expect(screen.getByText(ANALYSIS_IDLE_MESSAGE)).toBeInTheDocument()
  })

  it('supports manual candidate entry, editing, removal, and confirmation', async () => {
    render(<Dashboard />)
    const user = userEvent.setup({ delay: null })

    await user.type(screen.getByLabelText('Medicine name'), 'Ibuprofen 400 mg')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    const candidateInput = screen.getByLabelText('Candidate medicine 1')
    expect(candidateInput).toHaveValue('Ibuprofen 400 mg')
    expect(screen.getByText('Manual entry')).toBeInTheDocument()

    await user.clear(candidateInput)
    await user.type(candidateInput, 'Ibuprofen 200 mg')
    expect(candidateInput).toHaveValue('Ibuprofen 200 mg')

    await user.click(screen.getByRole('button', { name: 'Confirm medicine list' }))
    expect(screen.getByText(/Entries confirmed for interaction checking/i)).toBeInTheDocument()
    expect(screen.getByText(/1 reviewed entry is marked ready/i)).toBeInTheDocument()
    expect(screen.getByText(ANALYSIS_IDLE_MESSAGE)).toBeInTheDocument()

    // Editing after confirmation reopens the list.
    await user.clear(candidateInput)
    await user.type(candidateInput, 'Ibuprofen 200 mg revised')
    expect(
      screen.queryByText(/Entries confirmed for interaction checking/i),
    ).not.toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Remove Ibuprofen 200 mg revised' }),
    )
    expect(screen.getByText('No candidate medicines yet')).toBeInTheDocument()
  })

  it('prevents confirming a list with a blank medicine name', async () => {
    render(<Dashboard />)
    const user = userEvent.setup({ delay: null })

    await user.type(screen.getByLabelText('Medicine name'), 'Aspirin')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.clear(screen.getByLabelText('Candidate medicine 1'))

    expect(screen.getByText(/Medicine name cannot be blank/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm medicine list' })).toBeDisabled()
  })

  it('shows API errors without crashing and recovers the interface', async () => {
    render(<Dashboard />)
    stubFetchJson(
      {
        error: {
          code: 'ocr_provider_error',
          message: 'The OCR service rejected the request. Please check the file and try again.',
        },
      },
      502,
    )
    const user = await uploadFile(makePngFile())

    await user.click(screen.getByRole('button', { name: 'Extract text with OCR' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The OCR service rejected the request. Please check the file and try again.',
    )
    expect(screen.getByRole('button', { name: 'Extract text with OCR' })).toBeEnabled()
    expect(screen.getByRole('heading', { level: 1, name: 'MediGuard' })).toBeInTheDocument()
  })

  it('shows a connectivity message when the backend is unreachable', async () => {
    render(<Dashboard />)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const user = await uploadFile(makePngFile())

    await user.click(screen.getByRole('button', { name: 'Extract text with OCR' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Could not reach the MediGuard backend/i,
    )
  })

  it('removes the selected file and clears OCR state', async () => {
    render(<Dashboard />)
    stubFetchJson(OCR_RESPONSE)
    const user = await uploadFile(makePngFile())

    expect(screen.getByText('prescription.png')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Extract text with OCR' }))
    await screen.findByLabelText('Extracted text (editable)')

    await user.click(screen.getByRole('button', { name: 'Remove selected file' }))

    expect(screen.queryByText('prescription.png')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Extracted text (editable)')).not.toBeInTheDocument()
    expect(screen.getByText('No OCR text yet')).toBeInTheDocument()
  })

  it('allows correcting OCR text before selecting a line', async () => {
    render(<Dashboard />)
    stubFetchJson({
      ...OCR_RESPONSE,
      text: 'Amoxicilin 500 mg',
      lines: ['Amoxicilin 500 mg'],
    })
    const user = await uploadFile(makePngFile())
    await user.click(screen.getByRole('button', { name: 'Extract text with OCR' }))

    const textarea = await screen.findByLabelText('Extracted text (editable)')
    await user.clear(textarea)
    await user.type(textarea, 'Amoxicillin 500 mg')

    await user.click(
      screen.getByRole('button', { name: 'Add line 1 as a candidate medicine' }),
    )

    expect(screen.getByLabelText('Candidate medicine 1')).toHaveValue('Amoxicillin 500 mg')
    expect(screen.getByRole('button', { name: 'Reset to raw OCR text' })).toBeInTheDocument()
  })

  it('checks drug interactions for confirmed medicines and displays findings, severity, evidence, and limitations', async () => {
    render(<Dashboard />)
    const user = userEvent.setup({ delay: null })

    await user.type(screen.getByLabelText('Medicine name'), 'Warfarin')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.type(screen.getByLabelText('Medicine name'), 'Ibuprofen')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.click(screen.getByRole('button', { name: 'Confirm medicine list' }))

    const fetchMock = stubFetchJson(SUCCESSFUL_ANALYSIS_REPORT)
    const checkButton = screen.getByRole('button', { name: 'Check drug interactions' })
    expect(checkButton).toBeEnabled()

    await user.click(checkButton)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toContain('/analysis/check')
    expect(fetchMock.mock.calls[0][1].body).toContain('Warfarin')
    expect(fetchMock.mock.calls[0][1].body).toContain('Ibuprofen')

    expect(await screen.findByText('Analysis completed')).toBeInTheDocument()
    expect(screen.getByText('Warfarin + Ibuprofen')).toBeInTheDocument()
    expect(screen.getAllByText('Major').length).toBeGreaterThan(0)
    expect(screen.getByRole('group', { name: /Interaction graph/i })).toBeInTheDocument()
    expect(screen.getByText(/ddinter_downloads_code_B.csv/i)).toBeInTheDocument()
    expect(screen.getByText(/ATC groups A, B, D, H, L, P, R, and V/i)).toBeInTheDocument()
    expect(screen.getByText(/Findings reflect records in a partial third-party dataset/i)).toBeInTheDocument()

    const findingCard = screen.getByText('Warfarin + Ibuprofen').closest('li')
    expect(findingCard).not.toHaveClass('ring-2')

    await user.click(
      screen.getByRole('button', {
        name: /Select finding: Warfarin and Ibuprofen/i,
      }),
    )

    expect(findingCard).toHaveClass('ring-2')
  })

  it('handles unresolved medicines and allows selecting a DDInter suggestion', async () => {
    render(<Dashboard />)
    const user = userEvent.setup({ delay: null })

    await user.type(screen.getByLabelText('Medicine name'), 'Dolo 650')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.type(screen.getByLabelText('Medicine name'), 'Warfarin')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.click(screen.getByRole('button', { name: 'Confirm medicine list' }))

    stubFetchJson(PARTIAL_UNRESOLVED_REPORT)
    await user.click(screen.getByRole('button', { name: 'Check drug interactions' }))

    expect(await screen.findByText('Partial analysis')).toBeInTheDocument()
    expect(screen.getByText('Names needing review (1)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Use Acetaminophen' })).toBeInTheDocument()

    // Applying suggestion sets DDInter name on Dolo 650 candidate and resets confirmation
    await user.click(screen.getByRole('button', { name: 'Use Acetaminophen' }))

    expect(screen.getByText('DDInter name: Acetaminophen')).toBeInTheDocument()
    expect(screen.queryByText('Partial analysis')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm medicine list' })).toBeEnabled()
  })

  it('loads FDA evidence per finding and clears it when the report becomes stale', async () => {
    render(<Dashboard />)
    const user = userEvent.setup({ delay: null })
    await user.type(screen.getByLabelText('Medicine name'), 'Warfarin')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.type(screen.getByLabelText('Medicine name'), 'Ibuprofen')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.click(screen.getByRole('button', { name: 'Confirm medicine list' }))
    stubFetchJson(SUCCESSFUL_ANALYSIS_REPORT)
    await user.click(screen.getByRole('button', { name: 'Check drug interactions' }))
    await screen.findByText('Analysis completed')

    stubFetchJson(EXPLAIN_RESPONSE)
    await user.click(screen.getByRole('button', { name: 'Explain with FDA evidence' }))
    expect(await screen.findByText(/AI-generated summary — may be incomplete/i)).toBeInTheDocument()
    expect(screen.getByText(/Warfarin and ibuprofen are named/i)).toBeInTheDocument()

    const fdaDisclosure = screen
      .getByText('FDA evidence and details')
      .closest('details')
    expect(fdaDisclosure).not.toHaveAttribute('open')
    await user.click(screen.getByText('FDA evidence and details'))
    expect(fdaDisclosure).toHaveAttribute('open')

    await user.clear(screen.getByLabelText('Candidate medicine 1'))
    await user.type(screen.getByLabelText('Candidate medicine 1'), 'Warfarin Sodium')
    expect(screen.queryByText(/Warfarin and ibuprofen are named/i)).not.toBeInTheDocument()
  })

  it('displays API error when interaction check fails and recovers', async () => {
    render(<Dashboard />)
    const user = userEvent.setup({ delay: null })

    await user.type(screen.getByLabelText('Medicine name'), 'Warfarin')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.type(screen.getByLabelText('Medicine name'), 'Ibuprofen')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.click(screen.getByRole('button', { name: 'Confirm medicine list' }))

    stubFetchJson(
      {
        error: {
          code: 'dataset_unavailable',
          message: 'The local DDInter dataset is unavailable.',
        },
      },
      503,
    )

    await user.click(screen.getByRole('button', { name: 'Check drug interactions' }))

    expect(await screen.findByText('The local DDInter dataset is unavailable.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check drug interactions' })).toBeEnabled()
  })

  it('editing a candidate invalidates confirmed state and previous analysis report', async () => {
    render(<Dashboard />)
    const user = userEvent.setup({ delay: null })

    await user.type(screen.getByLabelText('Medicine name'), 'Warfarin')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.type(screen.getByLabelText('Medicine name'), 'Ibuprofen')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await user.click(screen.getByRole('button', { name: 'Confirm medicine list' }))

    stubFetchJson(SUCCESSFUL_ANALYSIS_REPORT)
    await user.click(screen.getByRole('button', { name: 'Check drug interactions' }))

    expect(await screen.findByText('Analysis completed')).toBeInTheDocument()

    // Editing candidate 1 clears the report and reopens review
    const candidateInput = screen.getByLabelText('Candidate medicine 1')
    await user.clear(candidateInput)
    await user.type(candidateInput, 'Warfarin Sodium')

    expect(screen.queryByText('Analysis completed')).not.toBeInTheDocument()
    expect(screen.getByText(ANALYSIS_IDLE_MESSAGE)).toBeInTheDocument()
  })

  it('supports DDInter name autocomplete search inside candidate card', async () => {
    render(<Dashboard />)
    const user = userEvent.setup({ delay: null })

    await user.type(screen.getByLabelText('Medicine name'), 'Crocin')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    // Open autocomplete
    await user.click(screen.getByText('Search DDInter names (optional)'))

    const searchInput = screen.getByLabelText('DDInter drug name search for candidate 1')
    stubFetchJson({
      query: 'acet',
      suggestions: [{ name: 'Acetaminophen', ddinterId: 'DDInter161' }],
    })

    await user.type(searchInput, 'acet')

    expect(await screen.findByRole('button', { name: /Acetaminophen/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Acetaminophen/ }))
    expect(screen.getByText('DDInter name: Acetaminophen')).toBeInTheDocument()

    // Can clear DDInter name
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.queryByText('DDInter name: Acetaminophen')).not.toBeInTheDocument()
  })
})

