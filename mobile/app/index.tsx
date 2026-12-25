import { useEffect, useRef, useState } from 'react'
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio'
import { File } from 'expo-file-system'
import { customerColors as c, radius, spacing } from '../theme'
import { review } from '../clip'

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

export default function Observe() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const state = useAudioRecorderState(recorder, 100)
  const [pet, select] = useState('Dog')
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

  return <SafeAreaView style={s.page}>
    <ScrollView contentContainerStyle={s.body}>
      <Text style={s.brand}>PawSense</Text>
      <Text accessibilityRole="header" style={s.heading}>Who’s making{ '\n' }that sound?</Text>
      <View style={s.row}>
        {['Dog', 'Cat'].map(name => <Pressable key={name} accessibilityRole="radio"
          accessibilityState={{ checked: pet === name }} disabled={active}
          onPress={() => { select(name); setPhase('ready') }}
          style={[s.choice, name === pet && s.selected]}>
          <Text style={s.bold}>{name}</Text>
        </Pressable>)}
      </View>
      <View style={s.panel}>
        <Text style={s.label}>{recording ? '●  RECORDING' : 'MICROPHONE TEST'}</Text>
        <Text style={s.time}>{recording ? (state.durationMillis / 1000).toFixed(1) + ' s' :
          phase === 'inconclusive' ? (duration / 1000).toFixed(1) + ' s' : '5–30 s'}</Text>
        <Text accessibilityLiveRegion="polite" style={s.copy}>{message[phase]}</Text>
      </View>
      <Text style={s.copy}>Audio stays on this device. PawSense deletes the temporary clip when you stop. No uploads or training. Avoid recording people.</Text>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} disabled={active}
        style={s.row} onPress={() => agree(!consent)}>
        <Text style={s.bold}>{consent ? '☑' : '☐'}  I agree to record my pet</Text>
      </Pressable>
      {phase === 'denied' && <Pressable accessibilityRole="button" style={s.choice} onPress={() => Linking.openSettings()}>
        <Text style={s.bold}>Open settings</Text>
      </Pressable>}
      <Pressable accessibilityRole="button" disabled={!consent || busy} onPress={toggle}
        style={({pressed}) => [s.action, (pressed || recording) && s.stop, (!consent || busy) && s.disabled]}>
        <Text style={[s.bold, { color: c.canvas }]}>{recording ? 'Stop' : busy ? 'Please wait…' : 'Record ' + pet.toLowerCase() + ' sound'}</Text>
      </Pressable>
    </ScrollView>
  </SafeAreaView>
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  body: { padding: spacing[6], gap: spacing[5] },
  brand: { fontWeight: '800', fontSize: 21, color: c.coral.pressed },
  heading: { fontWeight: '700', fontSize: 36, letterSpacing: -1, color: c.charcoal.DEFAULT },
  row: { flexDirection: 'row', gap: spacing[3], alignItems: 'center', minHeight: 48 },
  choice: { flex: 1, padding: spacing[4], alignItems: 'center', borderWidth: 1, borderColor: c.hairline, borderRadius: radius.md },
  selected: { borderColor: c.coral.DEFAULT, backgroundColor: c.coral.tint },
  panel: { backgroundColor: c.surface.soft, borderRadius: radius.lg, padding: spacing[6], gap: spacing[3] },
  label: { fontSize: 12, letterSpacing: 1.5, fontWeight: '700', color: c.charcoal.soft },
  time: { fontSize: 44, fontVariant: ['tabular-nums'], fontWeight: '600', color: c.charcoal.DEFAULT },
  copy: { fontSize: 16, lineHeight: 23, color: c.charcoal.soft },
  bold: { fontSize: 17, fontWeight: '600', color: c.charcoal.DEFAULT, flexShrink: 1 },
  action: { padding: spacing[5], alignItems: 'center', borderRadius: radius.md, backgroundColor: c.charcoal.DEFAULT },
  stop: { backgroundColor: c.coral.pressed },
  disabled: { backgroundColor: c.charcoal.soft },
})
