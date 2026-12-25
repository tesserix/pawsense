import { useEffect, useRef, useState } from 'react'
import { AppState, Linking, Pressable, Text, View } from 'react-native'
import { Button, Page, s } from './ui'
import { Check } from 'lucide-react-native'
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio'
import { File } from 'expo-file-system'
import { customerColors as c } from './theme'
import { review } from './clip'

type Phase = 'ready' | 'starting' | 'recording' | 'saving' | 'denied' | 'retry' | 'error' | 'inconclusive'

const message = {
  ready: 'Choose a quiet moment. Let your pet make a sound naturally.',
  starting: 'Getting the microphone ready…',
  recording: 'Recording now. Stay here and tap Stop when you’re done.',
  saving: 'Checking the length and removing the clip…',
  denied: 'Allow microphone access in Settings, then try again.',
  retry: 'That clip was outside the 5–30 second range. Try again.',
  error: 'Recording or cleanup failed. Check microphone access and try again.',
  inconclusive: 'Clip length accepted. This test checks recording only. No behaviour was inferred.',
}

export default function Observe({ pet, back }: { pet: string, back: () => void }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const state = useAudioRecorderState(recorder, 100)

  const [phase, setPhase] = useState<Phase>('ready')
  const [consent, agree] = useState(false)
  const [duration, setDuration] = useState(0)
  const lock = useRef(false)
  const recording = phase === 'recording'
  const busy = phase === 'starting' || phase === 'saving'
  const active = busy || recording

  async function cleanup() {
    try {
      if (recorder.isRecording) await recorder.stop()
      if (recorder.uri) {
        const file = new File(recorder.uri)
        if (file.exists) file.delete()
      }
    } finally {
      await setAudioModeAsync({ allowsRecording: false })
    }
  }

  async function toggle() {
    if (lock.current || !consent) return
    lock.current = true
    try {
      if (recording) {
        setPhase('saving')
        const ms = Math.round(recorder.currentTime * 1000)
        await cleanup()
        setDuration(ms)
        setPhase(review(ms))
      } else {
        setPhase('starting')
        if (!(await requestRecordingPermissionsAsync()).granted) {
          setPhase('denied')
          return
        }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
        await recorder.prepareToRecordAsync()
        if (AppState.currentState !== 'active') throw Error()
        recorder.record({ forDuration: 30 })
        setPhase('recording')
      }
    } catch {
      await cleanup().catch(() => {})
      setPhase('error')
    } finally {
      lock.current = false
    }
  }

  useEffect(() => {
    if (!recording) return
    const subscription = AppState.addEventListener('change', next => {
      if (next !== 'active') void toggle()
    })
    const limit = setTimeout(toggle, 29500)
    return () => { clearTimeout(limit); subscription.remove() }
  }, [recording])

  return <Page title="Record sound" back={active ? undefined : back}>
    <Text style={s.heading}>{pet}</Text>
    <View style={{ backgroundColor: c.surface.soft, borderRadius: 16, padding: 24, gap: 12 }}>
      <Text style={s.label}>{recording ? 'Recording' : 'Microphone test'}</Text>
      <Text style={[s.display, { fontVariant: ['tabular-nums'] }]}>{recording ? (state.durationMillis / 1000).toFixed(1) + ' s' :
        phase === 'inconclusive' ? (duration / 1000).toFixed(1) + ' s' : '5–30 s'}</Text>
      <Text accessibilityLiveRegion="polite" style={s.copy}>{message[phase]}</Text>
    </View>
    <Text style={s.copy}>Audio stays on this device. PawSense removes the temporary clip when you stop. No uploads or training. Avoid recording people.</Text>
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} disabled={active}
      style={[s.row, consent && s.selected]} onPress={() => agree(!consent)}>
      <View style={[s.radio, { borderRadius: 5 }, consent && { backgroundColor: c.coral.DEFAULT, borderColor: c.coral.DEFAULT }]}>
        {consent && <Check size={12} color={c.canvas} />}
      </View>
      <Text style={[s.name, { flexShrink: 1 }]}>I agree to record my pet</Text>
    </Pressable>
    {phase === 'denied' && <Button label="Open settings" variant="secondary" onPress={() => Linking.openSettings()} />}
    <Button label={recording ? 'Stop recording' : 'Record ' + pet} disabled={!consent} loading={busy} onPress={toggle} />
  </Page>
}
