import { File, Paths } from 'expo-file-system'
import { draftKey, draftStore } from './drafts'

function file(key: string) {
  return new File(Paths.document, key + '.json')
}

export function deviceDrafts(owner: string) {
  return draftStore({
    get(key) {
      const source = file(key)
      return source.exists ? source.textSync() : undefined
    },
    put(key, value) {
      const temp = file(key + '.pending')
      temp.writeSync(value)
      temp.moveSync(file(key), { overwrite: true })
    },
    remove(key) {
      const source = file(key)
      if (source.exists) source.delete()
    },
  }, owner)
}

export const petFormKey = (id: string) => id ? 'edit-' + id : 'new'

export function draftPhoto(owner: string, form: string) {
  return new File(Paths.document, draftKey(owner, form) + '.jpg')
}

export function removePhoto(owner: string, form: string) {
  const photo = draftPhoto(owner, form)
  if (photo.exists) photo.delete()
}
