import { useEffect, useState } from 'react'
import { fetchDrugNames } from '../services/api'
import type { DrugNameSuggestion } from '../types/analysis'
import { DDINTER_MATCH_NOTE } from '../types/analysis'

interface DrugNameAutocompleteProps {
  label: string
  onSelect: (name: string) => void
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 ' +
  'placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 ' +
  'focus:ring-teal-600/20'

export function DrugNameAutocomplete({ label, onSelect }: DrugNameAutocompleteProps) {
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<DrugNameSuggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const trimmed = query.trim()

  function handleQueryChange(value: string) {
    setQuery(value)
    if (value.trim().length < 2) {
      setSuggestions([])
      setLoading(false)
      setError(null)
    }
  }

  useEffect(() => {
    if (trimmed.length < 2) {
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      fetchDrugNames(trimmed, controller.signal)
        .then((results) => {
          if (!controller.signal.aborted) {
            setSuggestions(results)
          }
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) {
            return
          }
          setSuggestions([])
          setError(
            caught instanceof Error
              ? caught.message
              : 'Could not load DDInter name suggestions.',
          )
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false)
          }
        })
    }, 250)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [trimmed])

  function handleSelect(name: string) {
    onSelect(name)
    setQuery('')
    setSuggestions([])
    setLoading(false)
    setError(null)
  }

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5">
      <label className="block text-xs font-medium text-slate-700">
        {label}
        <input
          type="text"
          value={query}
          maxLength={100}
          onChange={(event) => handleQueryChange(event.target.value)}
          placeholder="Type at least 2 characters"
          className={`mt-1 ${inputClass}`}
        />
      </label>

      {loading ? (
        <p className="mt-1.5 text-xs text-slate-500">Searching DDInter names…</p>
      ) : null}

      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-rose-700">
          {error}
        </p>
      ) : null}

      {suggestions.length > 0 ? (
        <ul aria-label="DDInter name suggestions" className="mt-1.5 space-y-1">
          {suggestions.map((suggestion) => (
            <li key={`${suggestion.name}-${suggestion.ddinterId}`}>
              <button
                type="button"
                onClick={() => handleSelect(suggestion.name)}
                className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-200 px-2 py-1.5 text-left text-xs text-slate-800 hover:border-teal-300 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <span className="font-medium">{suggestion.name}</span>
                <span className="shrink-0 text-[10px] text-slate-400">
                  {suggestion.ddinterId}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {trimmed.length >= 2 && !loading && !error && suggestions.length === 0 ? (
        <p className="mt-1.5 text-xs text-slate-500">
          No matching name in the loaded DDInter list.
        </p>
      ) : null}

      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
        Suggestions come from the real loaded DDInter name list. {DDINTER_MATCH_NOTE}
      </p>
    </div>
  )
}
