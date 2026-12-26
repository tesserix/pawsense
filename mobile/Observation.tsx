import { useState } from 'react'
import { ActivityIndicator, Image, Share, Text, View } from 'react-native'
import { launchImageLibraryAsync } from 'expo-image-picker'
import { createVideoPlayer } from 'expo-video'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { File } from 'expo-file-system'
import { Button, Page, s } from './ui'
import { emergencyAdvice, progressLabel, times } from './video'

type Clip = { frames: string[], duration_ms: number }
type Result = { observation: string, interpretation: string, alternative: string, next_step: string }

async function sample() {
  const pick = await launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: 30 })
  if (pick.canceled) return
  const asset = pick.assets[0]
  if (!asset.duration) throw Error('This clip has no readable duration.')
  const moments = times(asset.duration)
  const player = createVideoPlayer(null)
  try {
    await player.replaceAsync(asset.uri)
    const images = await player.generateThumbnailsAsync(moments, { maxWidth: 384, maxHeight: 384 })
    if (images.length !== 6) throw Error('Choose a clearer video.')
    const frames: string[] = []
    for (const image of images) {
      const context = ImageManipulator.manipulate(image)
      const rendered = await context.renderAsync()
      const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.65, base64: true })
      try {
        if (!saved.base64 || saved.base64.length > 110000) throw Error('Could not prepare this clip.')
        frames.push(saved.base64)
      } finally {
        new File(saved.uri).delete()
        rendered.release()
        context.release()
        image.release()
      }
    }
    return { duration_ms: Math.round(asset.duration), frames }
  } finally { player.release() }
}

export default function Observation({ name, species, back, analyze, findVet }: {
  findVet?: () => void
  species: string
  name: string, back: () => void, analyze?: (body: Clip & { consent: true, processing: 'india-v1' }) => Promise<Result>
}) {
  const [clip, choose] = useState<Clip>()
  const [result, show] = useState<Result>()
  const [step, wait] = useState<'preview' | 'analysis'>()
  const busy = !!step
  const [problem, fail] = useState('')
  async function run(send: boolean) {
    if (step) return
    wait(send ? 'analysis' : 'preview')
    fail('')
    try {
      if (send && analyze && clip) {
        const answer = await analyze({ ...clip, consent: true, processing: 'india-v1' })
        show(answer)
        choose(undefined)
      } else {
        const next = await sample()
        if (next) { choose(next); show(undefined) }
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'limit') {
        fail('Analysis limit reached. Try again later. You can still find a vet.')
        return
      }
      fail(send ? 'Analysis unavailable. No conclusion was drawn. Try again later.' :
        'Choose a readable video up to 30 seconds. Make sure the pet is clearly visible.')
    } finally { wait(undefined) }
  }
  const summary = result && [result.observation, result.interpretation, result.alternative, result.next_step,
    'Visual clues only. This cannot establish intent or diagnose illness.'].join('\n\n')
  return <Page title="Body language" back={busy ? undefined : back}>
    <Text style={s.heading}>What is {name} doing?</Text>
    <View style={{ padding: 10, backgroundColor: '#FFF3EE', borderRadius: 10 }}>
      <Text style={[s.hint, { color: '#823619' }]}>{emergencyAdvice(species)}</Text>
    </View>
    {!clip && !result && !step && <Text style={s.copy}>Choose a video up to 30 seconds. Keep your whole pet in view and avoid people or personal details.</Text>}
    {clip && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {clip.frames.map((frame,i) => <Image resizeMode="contain" key={i} accessibilityLabel={'Moment ' + (i+1)}
        source={{ uri: 'data:image/jpeg;base64,' + frame }} style={{ width: '32%', height: 100, backgroundColor: '#eee', borderRadius: 8 }} />)}
    </View>}
    {!!problem && <Text style={s.error}>{problem}</Text>}
    {step && <View accessibilityRole="progressbar" accessibilityLiveRegion="polite" accessibilityLabel={progressLabel(step)}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, gap: 8 }}>
      <ActivityIndicator size="small" />
      <Text style={s.name}>{progressLabel(step)}</Text>
    </View>}
    {clip && !step && (analyze ? <>
      <Text style={s.hint}>Only these six images and your pet’s species are sent for analysis.</Text>
      <Button label="Analyze" onPress={() => run(true)} />
    </> : <Text style={s.copy}>Local preview only. No frames were sent. AI requires a connected account.</Text>)}
    {summary && result && <>
      <Text style={s.heading}>Visible cues</Text><Text style={s.copy}>{result.observation}</Text>
      <Text style={s.heading}>Possible explanation</Text><Text style={s.copy}>{result.interpretation}</Text>
      <Text style={s.copy}>{result.alternative}</Text>
      <Text style={s.heading}>What to do next</Text><Text style={s.copy}>{result.next_step}</Text>
      <Text style={s.hint}>Visual clues only. This cannot establish intent or diagnose illness.</Text>
      <Button label="Share summary" onPress={() => Share.share({ message: summary })} />
    </>}
    {!busy && <Button variant={clip || result ? 'secondary' : 'primary'} label={clip || result ? 'Choose another clip' : 'Choose video'}
      onPress={() => run(false)} />}
    {clip && !busy && <Button label="Discard frames" variant="ghost" onPress={() => { choose(undefined); fail('') }} />}
    {findVet && <Button label="Vets near me" variant="secondary" onPress={findVet} />}
  </Page>
}
