import { InfoIcon, LockIcon } from './Icons'

export function Disclaimer() {
  return (
    <footer className="mt-6 space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Important limitations</h2>
        <div className="mt-3 grid gap-5 md:grid-cols-2">
          <div className="flex gap-3">
            <InfoIcon className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
            <div>
              <h3 className="text-sm font-semibold text-slate-800">Medical disclaimer</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                MediGuard is a research prototype and is not a substitute for advice from a
                qualified physician or pharmacist. Do not use it to make medication decisions.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <LockIcon className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                Privacy and external evidence services
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Prescription images and PDFs are uploaded to OCR.space, a third-party service, for
                text extraction. The MediGuard backend processes uploads in memory and does not
                persist prescription files to disk, but OCR.space processes the file independently
                under its own terms. We cannot promise that third-party processing is confidential
                or compliant with any medical privacy regulation.
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                When you request an explanation, resolved medicine identities and relevant FDA
                label evidence may be sent to openFDA and Gemini. Prescription images and raw OCR
                text are not sent to either service.
              </p>
              <p className="mt-2 text-sm font-medium text-slate-700">
                Use synthetic or anonymized prescriptions only. Do not upload real patient data.
              </p>
            </div>
          </div>
        </div>
      </div>

      <p className="pb-2 text-center text-xs leading-relaxed text-slate-500">
        MediGuard is a research prototype, not a medical device. Findings reflect a partial DDInter
        dataset and are not medical advice.
      </p>
    </footer>
  )
}
