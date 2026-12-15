import { InfoIcon, LockIcon } from './Icons'

export function Disclaimer() {
  return (
    <footer className="mt-12 space-y-5">
      <div className="rounded-3xl border border-slate-900/5 bg-white/80 p-5 shadow-soft backdrop-blur sm:p-7">
        <h2 className="text-lg font-semibold text-slate-900">Important limitations</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="flex gap-3.5 rounded-2xl bg-slate-50/70 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-teal-700 shadow-sm ring-1 ring-slate-900/5">
              <InfoIcon className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Medical disclaimer</h3>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed text-slate-600">
                MediGuard is a research prototype and is not a substitute for advice from a
                qualified physician or pharmacist. Do not use it to make medication decisions.
              </p>
            </div>
          </div>

          <div className="flex gap-3.5 rounded-2xl bg-slate-50/70 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-teal-700 shadow-sm ring-1 ring-slate-900/5">
              <LockIcon className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Privacy and external evidence services
              </h3>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed text-slate-600">
                Prescription images and PDFs are uploaded to OCR.space, a third-party service, for
                text extraction. The MediGuard backend processes uploads in memory and does not
                persist prescription files to disk, but OCR.space processes the file independently
                under its own terms. We cannot promise that third-party processing is confidential
                or compliant with any medical privacy regulation.
              </p>
              <p className="mt-2.5 text-[0.95rem] leading-relaxed text-slate-600">
                When you request an explanation, resolved medicine identities and relevant FDA
                label evidence may be sent to openFDA and Gemini. Prescription images and raw OCR
                text are not sent to either service.
              </p>
              <p className="mt-2.5 text-[0.95rem] font-semibold text-slate-900">
                Use synthetic or anonymized prescriptions only. Do not upload real patient data.
              </p>
            </div>
          </div>
        </div>
      </div>

      <p className="px-2 pb-2 text-center text-sm leading-relaxed text-slate-500">
        MediGuard is a research prototype, not a medical device. Findings reflect a partial DDInter
        dataset and are not medical advice.
      </p>
    </footer>
  )
}
