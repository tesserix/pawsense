type Storage = {
  get: (key: string) => string | undefined
  put: (key: string, data: string) => void
  remove: (key: string) => void
}

export function draftKey(owner: string, form: string) {
  if (![owner, form].every(id => /^[A-Za-z0-9_-]+$/.test(id))) throw Error('Invalid draft scope')
  return `pawsense-v1.${owner}.${form}`
}

export function draftStore(storage: Storage, owner: string) {
  return {
    read<T>(form: string): T | undefined {
      try {
        const value = storage.get(draftKey(owner, form))
        return value === undefined ? undefined : JSON.parse(value)
      } catch { return undefined }
    },
    save(form: string, value: unknown) {
      try {
        storage.put(draftKey(owner, form), JSON.stringify(value))
        return true
      } catch { return false }
    },
    clear(form: string) {
      try {
        storage.remove(draftKey(owner, form))
        return true
      } catch { return false }
    },
  }
}
