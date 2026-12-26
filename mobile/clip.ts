export function review(ms: number) {
  return Number.isInteger(ms) && ms >= 5000 && ms <= 30000 ? 'inconclusive' : 'retry'
}

// Native adapters supply scores, never labels or user-facing interpretations.
type Interval = { startMs: number, endMs: number }
type Window = Interval & { bark: number, speech: number }
export type Assessment =
  | { kind: 'bark', intervals: Interval[] }
  | { kind: 'unsupported' | 'retry' | 'unclear' | 'speech' | 'unavailable' }

function validWindow(value: unknown, duration: number): value is Window {
  if (!value || typeof value !== 'object') return false
  const { startMs, endMs, bark, speech } = value as Window
  return Number.isInteger(startMs) && Number.isInteger(endMs) &&
    startMs >= 0 && endMs > startMs && endMs <= duration &&
    [bark, speech].every(score => Number.isFinite(score) && score >= 0 && score <= 1)
}

export function classifySound(species: string, duration: number, input: unknown): Assessment {
  if (species !== 'dog') return { kind: 'unsupported' }
  if (review(duration) === 'retry') return { kind: 'retry' }
  if (!Array.isArray(input) || input.length > 128) return { kind: 'unavailable' }

  const intervals: Interval[] = []
  let previous = -1
  let voices = false
  for (const window of input) {
    if (!validWindow(window, duration) || window.startMs <= previous) return { kind: 'unavailable' }
    previous = window.startMs
    // Conservative pilot thresholds. Scores are not probabilities of a pet's intent.
    voices ||= window.speech >= 0.25
    if (window.bark < 0.75) continue
    const last = intervals.at(-1)
    if (last && window.startMs <= last.endMs) last.endMs = Math.max(last.endMs, window.endMs)
    else intervals.push({ startMs: window.startMs, endMs: window.endMs })
  }
  if (voices) return { kind: 'speech' }
  return intervals.length ? { kind: 'bark', intervals } : { kind: 'unclear' }
}
