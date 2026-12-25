export function review(ms: number) {
  return ms >= 5000 && ms <= 30000 ? 'inconclusive' : 'retry'
}
