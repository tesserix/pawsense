export function emergencyAdvice(species: string) {
  const sign = species === 'bird' ? 'inability to perch' : species === 'cat'
    ? 'straining with little or no urine' : 'repeated retching with a swollen belly'
  return 'For breathing trouble, collapse, heavy bleeding or ' + sign + ', call an emergency vet now. Don’t wait for analysis.'
}

export function times(duration: number) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > 30000) {
    throw Error('Choose a clip up to 30 seconds long.')
  }
  return Array.from({ length: 6 }, (_, i) => (i + 0.5) * duration / 6000)
}

export function progressLabel(step: 'preview' | 'analysis') {
  return step === 'analysis' ? 'Analyzing…' : 'Preparing preview…'
}
