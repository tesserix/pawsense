import { File, Paths } from 'expo-file-system'
import { deviceDrafts, draftPhoto, petFormKey, removePhoto } from './deviceDrafts'
import ProfilePicker from './ProfilePicker'
import { breedsFor, countryCode, countryName, countryNames, regionsFor, pairFields } from './profile'
import { useState } from 'react'
import { Alert, Image, Pressable, Text, useWindowDimensions, View } from 'react-native'
import { Check, Camera } from 'lucide-react-native'
import Svg, { Circle, Ellipse, Path } from 'react-native-svg'
import { Button, Choice, Field, Page, s } from './ui'
import { customerColors as c } from './theme'

export const colors = { rose: '#FFE8EC', honey: '#FFEAC6', mint: '#DDF4E8', sky: '#E3EFFF', lilac: '#EDE6FF' }
export type Pet = {
  id: string, name: string, species: string, breed?: string, country?: string, region?: string, birth_date?: string | null,
  color?: keyof typeof colors, favorite?: string, characteristics?: string, photo?: string
}
export const blank: Pet = { id: '', name: '', species: 'dog', color: 'rose' }

export function Portrait({ pet, size }: { pet: Pet, size: number }) {
  const dog = pet.species === 'dog'
  const style = { width: size, height: size, borderRadius: size / 2 }
  if (pet.photo) return <Image style={style} source={{ uri: pet.photo }} />
  if (pet.species === 'bird') return <View style={{ ...style, backgroundColor: colors[pet.color ?? 'sky'] }}>
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path d="M18 79 Q23 65 23 44 A28 28 0 1 1 79 44 Q79 91 18 79" fill="#288779" />
      <Ellipse cx="39" cy="57" rx="19" ry="13" fill="#8CD5BD" />
      <Path d="M72 40 Q90 38 91 54 L70 51Z" fill="#E98937" />
      <Circle cx="59" cy="36" r="8" fill="white" />
      <Circle cx="61" cy="36" r="5" fill="#252529" />
    </Svg>
  </View>
  return <View style={{ ...style, backgroundColor: colors[pet.color ?? 'rose'], overflow: 'hidden' }}>
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Ellipse cx="50" cy="98" rx="29" ry="27" fill={dog ? '#B56839' : '#69758A'} />
      {!dog && <Path d="M18 50 L17 14 Q18 9 39 29 H61 Q82 9 83 14 L82 50" fill="#69758A" />}
      <Ellipse cx="50" cy="53" rx="34" ry="30" fill={dog ? '#ECAC68' : '#8996AA'} />
      {dog ? <>
        <Path d="M34 27Q13 18 7 57Q9 71 21 64Z M66 27Q87 18 93 57Q91 71 79 64Z" fill="#904B30" />
        <Path d="M46 24Q50 22 54 24L59 60H41Z" fill="#FFE3BD" />
      </> : <Path d="M38 26L42 37M50 24V36M62 26L58 37" stroke="#59667A" strokeWidth={4} strokeLinecap="round" />}
      <Ellipse cx="50" cy="66" rx="19" ry="14" fill="#FFF5E5" />
      {[35,65].map(x => <ViewEye key={x} x={x} />)}
      <Path d="M45 60Q50 57 55 60Q56 63 50 66Q44 63 45 60" fill="#382C2C" />
      <Path d="M50 65Q48 72 42 68M50 65Q52 72 58 68" stroke="#382C2C" strokeWidth={1.8} fill="none" strokeLinecap="round" />
      {!dog && <Path d="M11 58L31 62M12 69L31 66M89 58L69 62M88 69L69 66" stroke="#354153" strokeWidth={1.6} />}
      <Path d="M30 82Q50 89 70 82" stroke={c.coral.DEFAULT} strokeWidth={6} fill="none" />
      <Circle cx="50" cy="89" r="5" fill="#FFD580" />
    </Svg>
  </View>
}

function ViewEye({ x }: { x: number }) {
  return <>
    <Circle cx={x} cy="50" r="4.6" fill="#302324" />
    <Circle cx={x+1.5} cy="48.5" r="1.6" fill="white" />
  </>
}

export function PetForm({ owner, initial, first, busy, error, close, save, remove }: {
  owner: string, initial: Pet, first?: string, busy: boolean, error: string, close: () => void,
  save: (p: Pet) => void, remove: () => void
}) {
  const { width, fontScale } = useWindowDimensions()
  const paired = pairFields(width, fontScale)
  const pair = { flexDirection: paired ? 'row' as const : 'column' as const, gap: 12 }
  const column = paired ? { flex: 1 } : undefined
  const drafts = deviceDrafts(owner)
  const form = petFormKey(initial.id)
  const [restored] = useState(() => drafts.read<{ pet: Pet, date: string, hasPhoto: boolean }>(form))
  const [pet, change] = useState<Pet>(() => {
    if (!restored) return initial
    const image = draftPhoto(owner, form)
    return { ...restored.pet, id: initial.id, photo: restored.hasPhoto && image.exists ? image.uri : undefined }
  })
  const [dirty, mark] = useState(!!restored)
  const [stored, saved] = useState(true)
  const [warning, warn] = useState('')
  const originalDate = initial.birth_date?.split('-').reverse().join('/') ?? ''
  const [date, setDate] = useState(restored?.date ?? originalDate)
  const traits = pet.characteristics?.split(', ').filter(Boolean) ?? []
  function patch(values: Partial<Pet>, birthday = date) {
    const next = { ...pet, ...values }
    change(next)
    setDate(birthday)
    mark(true)
    warn('')
    try {
      const image = draftPhoto(owner, form)
      if (next.photo && next.photo !== image.uri && (values.photo || !image.exists)) {
        new File(next.photo).copySync(image, { overwrite: true })
      }
      if (!next.photo && image.exists) image.delete()
      saved(drafts.save(form, { pet: { ...next, photo: undefined }, date: birthday, hasPhoto: !!next.photo }))
    } catch { saved(false) }
  }
  function discard() {
    Alert.alert('Discard this draft?', 'Your saved profile will stay unchanged.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => {
        try {
          if (!drafts.clear(form)) throw Error()
          removePhoto(owner, form)
          change(initial)
          setDate(originalDate)
          mark(false)
          saved(true)
          warn('')
        } catch { warn('Could not discard the draft. Try again.') }
      } },
    ])
  }
  async function photo() {
    try {
      const picker = await import('expo-image-picker')
      const result = await picker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1,1], quality: 0.7 })
      if (!result.canceled) patch({ photo: result.assets[0].uri })
    } catch { warn('Could not open photos. Try again or keep the illustration.') }
  }
  function submit() {
    const birth = date.trim().split('/').reverse().join('-')
    if (birth && (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || !Number.isFinite(Date.parse(birth)) ||
      new Date(birth).toISOString().slice(0,10) !== birth || Date.parse(birth) > Date.now())) {
      warn('Enter a valid birthday in DD/MM/YYYY format, no later than today.')
      return
    }
    warn('')
    let photo = pet.photo
    if (photo && photo === draftPhoto(owner, form).uri) {
      try {
        const temp = new File(Paths.cache, 'portrait-' + Date.now() + '.jpg')
        new File(photo).copySync(temp)
        photo = temp.uri
      } catch { warn('Could not restore the photo. Choose it again.'); return }
    }
    save({ ...pet, photo, name: pet.name.trim(), birth_date: birth || null })
  }
  return <Page title={pet.id ? 'Edit profile' : 'Add pet'} back={first || busy ? undefined : close}>
    {dirty && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={[stored ? s.hint : s.error, { flex: 1 }]}>{stored ? 'Draft saved on this device' : 'Couldn’t save draft. Keep this form open.'}</Text>
      <Button label="Discard draft" variant="ghost" onPress={discard} disabled={busy} />
    </View>}
    <View style={{ flexDirection: width < 350 ? 'column' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={pet.photo ? 'Change photo' : 'Add photo'} onPress={photo}>
        <Portrait pet={pet} size={62} />
        <View style={{ position: 'absolute', bottom: 0, right: -2, borderRadius: 13, backgroundColor: c.charcoal.DEFAULT, padding: 5, borderWidth: 2, borderColor: c.canvas }}>
          <Camera size={13} color={c.canvas} />
        </View>
      </Pressable>
      <View style={{ alignItems: 'center' }}>
        <Text style={s.hint}>Profile color</Text>
        <View style={{ flexDirection: 'row' }} accessibilityRole="radiogroup">
        {(Object.keys(colors) as (keyof typeof colors)[]).map(color =>
          <Pressable key={color} accessibilityRole="radio" accessibilityLabel={color} accessibilityState={{ checked: pet.color === color }}
            style={s.back} onPress={() => patch({ color })}>
            <View style={{ backgroundColor: colors[color], borderRadius: 12, height: 24, width: 24, alignItems: 'center', justifyContent: 'center' }}>
              {pet.color === color && <Check size={16} color={c.charcoal.DEFAULT} />}
            </View>
          </Pressable>)}
        </View>
      </View>
    </View>
    {!!pet.photo && <Button variant="ghost" label="Use illustration" onPress={() => patch({ photo: undefined })} />}
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 12 }}>
      {['dog','cat','bird'].map(species => <View key={species} style={{ flex: 1 }}>
        <Choice name={species[0].toUpperCase() + species.slice(1)} active={pet.species === species} choose={() => { if (species !== pet.species) patch({ species, breed: undefined }) }} />
      </View>)}
    </View>
    <View style={pair}>
      <View style={column}><Field label="Pet name" placeholder="Name" value={pet.name} change={name => patch({ name })} /></View>
      <View style={column}><Field label="Birthday" placeholder="DD/MM/YYYY" value={date} change={value => patch({}, value)} limit={10} /></View>
    </View>
    <ProfilePicker label={pet.species === 'bird' ? 'Bird type' : 'Breed'} value={pet.breed} options={breedsFor(pet.species)} custom select={breed => patch({ breed })} />
    <View style={pair}>
      <View style={column}><ProfilePicker label="Country of origin" value={countryName(pet.country)} options={countryNames}
        select={name => {
          const country = countryCode(name)
          if (pet.country !== country) patch({ country, region: undefined })
        }} /></View>
      {!!regionsFor(pet.country).length && <View style={column}><ProfilePicker label="State or region" value={pet.region}
        options={regionsFor(pet.country)} select={region => patch({ region })} /></View>}
    </View>
    <Text style={s.label}>What’s {pet.name.trim() || 'your pet'} like?</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {['Playful','Gentle','Curious','Shy','Chatty','Cuddly'].map(trait => {
        const on = traits.includes(trait)
        return <Pressable key={trait} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
          style={[s.row, { minWidth: paired ? '30%' : undefined, flexGrow: 1, justifyContent: 'center', paddingHorizontal: 8 }, on && s.selected]}
          onPress={() => patch({ characteristics: (on ? traits.filter(t => t !== trait) : [...traits, trait]).join(', ') })}>
          <Text style={s.label}>{trait}</Text>
        </Pressable>
      })}
    </View>
    <Field label="Favorite things" placeholder="A well-loved toy, sunny naps…" value={pet.favorite ?? ''} change={favorite => patch({ favorite })} limit={160} />
    {!!(warning || error) && <Text accessibilityRole="alert" style={s.error}>{warning || error}</Text>}
    <Text style={s.hint}>Only a pet name is required. Photos stay on this device.</Text>
    <Button label={pet.id ? 'Save changes' : 'Save pet'} loading={busy} disabled={!pet.name.trim()} onPress={submit} />
    {!!pet.id && <Button label="Delete pet" variant="delete" disabled={busy} onPress={remove} />}
    {dirty && <Button label="Save draft and exit" variant="secondary" onPress={close} disabled={busy || !stored} />}
    {!!first && !dirty && <Button label="Sign out" variant="ghost" onPress={close} disabled={busy} />}
  </Page>
}
