export function useDemoAccounts(debug: boolean, mode?: string) {
  return debug && mode === undefined
}

export function appleAvailable(demo: boolean, enabled?: string) {
  return demo || enabled === 'true'
}

export function welcomeWidth(width: number, height: number, fontScale: number) {
  return Math.max(0, Math.min(340, width - 88, height * 0.38 / Math.max(1, fontScale)))
}
