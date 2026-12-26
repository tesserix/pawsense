import { requireOptionalNativeModule } from 'expo'
import { Directory, File, Paths } from 'expo-file-system'
import { Platform } from 'react-native'
import { classifySound, type Assessment } from './clip'

type Detector = { analyze(name: string, durationMs: number): Promise<unknown> }
const detector = requireOptionalNativeModule<Detector>('PetSound')
export const listenEnabled = process.env.EXPO_PUBLIC_LOCAL_LISTEN === 'true'

export async function detect(name: string, species: string, ms: number): Promise<Assessment> {
  if (!detector || !listenEnabled) return { kind: 'unavailable' }
  if (species !== 'dog') return { kind: 'unsupported' }
  return classifySound(species, ms, await detector.analyze(name, ms))
}

function audioCache() {
  return new Directory(Paths.cache, Platform.OS === 'ios' ? 'ExpoAudio' : 'Audio')
}

export function discardRecording(name: string) {
  const clip = new File(audioCache(), name + '.m4a')
  if (clip.exists) clip.delete()
}

// Only our own temporary recorder names. Never sweep a gallery or other Expo recordings.
export function clearAbandonedRecordings() {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return
  const cache = audioCache()
  if (!cache.exists) return
  for (const file of cache.list()) {
    if (file instanceof File && /^paw-[0-9]+-[0-9]+\.m4a$/.test(file.name)) file.delete()
  }
}
