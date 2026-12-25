export function times(duration: number) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > 30000) {
    throw Error('Choose a clip up to 30 seconds long.')
  }
  return Array.from({ length: 6 }, (_, i) => (i + 0.5) * duration / 6000)
}
