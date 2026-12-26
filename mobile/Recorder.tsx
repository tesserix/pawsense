import { useEffect, useRef, useState } from 'react'
import { AppState, Linking, Pressable, Text, View } from 'react-native'
import { Button, Page, s } from './ui'
import { Check } from 'lucide-react-native'
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio'
import { detect, discardRecording, listenEnabled } from './localSound'
import { customerColors as c } from './theme'
import { review, type Assessment } from './clip'
import { emergencyAdvice } from './video'

type Phase = 'ready' | 'starting' | 'recording' | 'saving' | 'denied' | 'retry' | 'error' | 'inconclusive' | 'cancelled' | Assessment['kind']

const message = {
  ready: 'Choose a quiet moment. Let your pet make a sound naturally.',
  starting: 'Getting the microphone ready…',
  recording: 'Recording now. Stay here and tap Stop when you’re done.',
  saving: 'Checking the recording on this device…',
  cancelled: 'Recording interrupted. Start again when you’re ready.',
  speech: 'I heard a possible voice. Try again away from conversations.',
  unclear: 'No clear bark detected. Try a quieter spot with just one dog nearby.',
  unsupported: 'Sound recognition is currently available for dogs only.',
  unavailable: 'Sound recognition is unavailable on this device. The clip was not uploaded.',
  bark: 'I heard a bark-like sound. Sound alone can’t tell us which dog barked or why.',
  denied: 'Allow microphone access in Settings, then try again.',
  retry: 'That clip was outside the 5–30 second range. Try again.',
  error: 'Recording or cleanup failed. Check microphone access and try again.',
  inconclusive: 'Clip length accepted. This test checks recording only. No behaviour was inferred.',
}

const options = { ...RecordingPresets.HIGH_QUALITY, sampleRate: 16000, numberOfChannels: 1, bitRate: 64000 }

export default function Observe({ pet, species, back }: { pet: string, species: string, back: () => void }) {
  const [name] = useState(() => 'paw-' + Date.now() + '-' + Math.floor(Math.random() * 1e9))
  const listening = listenEnabled && species === 'dog'
  const recorder = useAudioRecorder({ ...(listening ? options : RecordingPresets.HIGH_QUALITY), fileName: name })
  const [reading, show] = useState<Assessment>()
  const mounted = useRef(true)
  const interrupted = useRef(false)
  const state = useAudioRecorderState(recorder, 200)

  const [phase, setPhase] = useState<Phase>('ready')
  const [consent, agree] = useState(false)
  const [duration, setDuration] = useState(0)
  const lock = useRef(false)
  const recording = phase === 'recording'
  const busy = phase === 'starting' || phase === 'saving'
  const active = busy || recording

  async function finish(cancel = false) {
    interrupted.current ||= cancel
    if (lock.current) return
    lock.current = true
    setPhase('saving')
    let next: Phase = 'error'
    let result: Assessment | undefined
    try {
      const ms = Math.round(recorder.currentTime * 1000)
      if (recorder.isRecording) await recorder.stop()
      else interrupted.current = true
      await setAudioModeAsync({ allowsRecording: false })
      if (mounted.current && !interrupted.current) {
        setDuration(ms)
        next = review(ms)
        if (listening && next === 'inconclusive') {
          result = await detect(name, species, ms).catch(() => ({ kind: 'unavailable' as const }))
          next = result.kind
        }
      }
    } catch {
      next = 'error'
    } finally {
      try { discardRecording(name) } catch { next = 'error' }
      if (next === 'error') await setAudioModeAsync({ allowsRecording: false }).catch(() => {})
      if (mounted.current) {
        if (next === 'error' || interrupted.current) result = undefined
        show(result)
        setPhase(next !== 'error' && interrupted.current ? 'cancelled' : next)
      }
      lock.current = false
    }
  }

  async function start() {
    if (lock.current || !consent) return
    lock.current = true
    interrupted.current = false
    show(undefined)
    setPhase('starting')
    try {
      if (!(await requestRecordingPermissionsAsync()).granted) {
        if (mounted.current) setPhase('denied')
        return
      }
      if (!mounted.current || AppState.currentState !== 'active') throw Error()
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      await recorder.prepareToRecordAsync()
      if (!mounted.current || AppState.currentState !== 'active') throw Error()
      recorder.record({ forDuration: 30 })
      setPhase('recording')
    } catch {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {})
      try { discardRecording(name) } catch { /* Retry on next launch. */ }
      if (mounted.current) setPhase('error')
    } finally {
      lock.current = false
    }
  }

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      interrupted.current = true
      try { discardRecording(name) } catch { /* Retry on next launch. */ }
    }
  }, [name])

  useEffect(() => {
    if (!recording && phase !== 'saving') return
    const subscription = AppState.addEventListener('change', next => {
      if (next !== 'active') void finish(true)
    })
    const limit = recording ? setTimeout(() => void finish(), 29500) : undefined
    return () => { clearTimeout(limit); subscription.remove() }
  }, [recording, phase])

  return <Page title={listening ? 'Listen' : 'Record sound'} back={active ? undefined : back}>
    <Text style={s.heading}>{pet}</Text>
    {listening && <Text style={s.hint}>{emergencyAdvice(species)}</Text>}
    <View style={{ backgroundColor: c.surface.soft, borderRadius: 16, padding: 16, gap: 8 }}>
      <Text style={s.label}>{recording ? 'Recording' : listening ? 'On-device bark detection · Preview' : 'Microphone test'}</Text>
      <Text style={[s.display, { fontVariant: ['tabular-nums'] }]}>{recording ? (state.durationMillis / 1000).toFixed(1) + ' s' :
        phase === 'inconclusive' || reading ? (duration / 1000).toFixed(1) + ' s' : '5–30 s'}</Text>
      <Text accessibilityLiveRegion="polite" style={s.copy}>{message[phase]}</Text>
      {reading?.kind === 'bark' && <>
        <Text style={s.label}>When I heard it</Text>
        <Text style={s.copy}>{reading.intervals.slice(0, 4).map(({startMs, endMs}) =>
          (startMs / 1000).toFixed(1) + '–' + (endMs / 1000).toFixed(1) + ' s'
        ).join(' · ')}{reading.intervals.length > 4 ? ' …' : ''}</Text>
        <Text style={s.copy}>What happened just before the sound? Look at {pet}’s posture from a safe distance. Give space if they stiffen or move away.</Text>
      </>}
    </View>
    <Text style={s.hint}>Audio stays on this device. PawSense removes the temporary clip when you stop. No uploads or training. Avoid recording people.</Text>
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} disabled={active}
      style={[s.row, consent && s.selected]} onPress={() => agree(!consent)}>
      <View style={[s.radio, { borderRadius: 5 }, consent && { backgroundColor: c.coral.DEFAULT, borderColor: c.coral.DEFAULT }]}>
        {consent && <Check size={12} color={c.canvas} />}
      </View>
      <Text style={[s.name, { flexShrink: 1 }]}>I agree to record my pet</Text>
    </Pressable>
    {phase === 'denied' && <Button label="Open settings" variant="secondary" onPress={() => Linking.openSettings()} />}
    <Button label={recording ? 'Stop recording' : 'Record ' + pet} disabled={!consent} loading={busy} onPress={() => recording ? void finish() : void start()} />
  </Page>
}
