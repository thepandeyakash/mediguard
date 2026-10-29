import type { InteractionFinding } from '../types/analysis'

/**
 * Stable key for a checked medicine pair. Matches the key used for
 * explanation caching so graph selection and report cards stay in sync.
 */
export function medicinePairKey(medicineA: string, medicineB: string): string {
  return `${medicineA}\u0000${medicineB}`
}

export function findingKey(
  finding: Pick<InteractionFinding, 'matchedA' | 'matchedB'>,
): string {
  return medicinePairKey(finding.matchedA, finding.matchedB)
}
