export function useDemoAccounts(debug: boolean, mode?: string) {
  return debug && mode === undefined
}

export function appleAvailable(demo: boolean, enabled?: string) {
  return demo || enabled === 'true'
}
