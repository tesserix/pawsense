import ProfilePicker from './ProfilePicker'
import { breedsFor, countryCode, countryName, countryNames, regionsFor } from './profile'
import { useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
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

export function PetForm({ initial, first, busy, error, close, save, remove }: {
  initial: Pet, first?: string, busy: boolean, error: string, close: () => void,
  save: (p: Pet) => void, remove: () => void
}) {
  const [pet, change] = useState(initial)
  const [warning, warn] = useState('')
  const [date, setDate] = useState(initial.birth_date?.split('-').reverse().join('/') ?? '')
  const traits = pet.characteristics?.split(', ').filter(Boolean) ?? []
  function patch(values: Partial<Pet>) { change(p => ({ ...p, ...values })) }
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
    save({ ...pet, name: pet.name.trim(), birth_date: birth || null })
  }
  return <Page title={pet.id ? 'Edit profile' : 'Add pet'} back={first || busy ? undefined : close}>
    {first && <Text style={s.copy}>Hi {first}, let’s meet your first pet.</Text>}
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Portrait pet={pet} size={88} />
      <Pressable accessibilityRole="button" onPress={photo} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Camera size={16} color={c.coral.pressed} /><Text style={[s.label, { color: c.coral.pressed }]}>{pet.photo ? 'Change photo' : 'Add photo'}</Text>
      </Pressable>
      {pet.photo && <Button variant="ghost" label="Use illustration" onPress={() => patch({ photo: undefined })} />}
      <Text style={s.hint}>Photos stay on this device for this session.</Text>
      <View style={{ flexDirection: 'row' }} accessibilityRole="radiogroup">
        {(Object.keys(colors) as (keyof typeof colors)[]).map(color =>
          <Pressable key={color} accessibilityRole="radio" accessibilityLabel={color} accessibilityState={{ checked: pet.color === color }}
            style={s.back} onPress={() => patch({ color })}>
            <View style={{ backgroundColor: colors[color], borderRadius: 15, height: 30, width: 30, alignItems: 'center', justifyContent: 'center' }}>
              {pet.color === color && <Check size={16} color={c.charcoal.DEFAULT} />}
            </View>
          </Pressable>)}
      </View>
    </View>
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 12 }}>
      {['dog','cat'].map(species => <View key={species} style={{ flex: 1 }}>
        <Choice name={species === 'dog' ? 'Dog' : 'Cat'} active={pet.species === species} choose={() => { if (species !== pet.species) patch({ species, breed: undefined }) }} />
      </View>)}
    </View>
    <Field label="Pet name" placeholder="Enter your pet’s name" value={pet.name} change={name => patch({ name })} />
    <ProfilePicker label="Breed" value={pet.breed} options={breedsFor(pet.species)} custom select={breed => patch({ breed })} />
    <ProfilePicker label="Country of origin" value={countryName(pet.country)} options={countryNames}
      select={name => {
        const country = countryCode(name)
        if (pet.country !== country) patch({ country, region: undefined })
      }} />
    {!!regionsFor(pet.country).length && <ProfilePicker label="State or region" value={pet.region}
      options={regionsFor(pet.country)} select={region => patch({ region })} />}
    <Field label="Birthday (optional)" placeholder="DD/MM/YYYY" value={date} change={setDate} limit={10} />
    <Text style={s.label}>What’s {pet.name.trim() || 'your pet'} like?</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {['Playful','Gentle','Curious','Shy','Chatty','Cuddly'].map(trait => {
        const on = traits.includes(trait)
        return <Pressable key={trait} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
          style={[s.row, { minHeight: 44, paddingVertical: 8 }, on && s.selected]}
          onPress={() => patch({ characteristics: (on ? traits.filter(t => t !== trait) : [...traits, trait]).join(', ') })}>
          <Text style={s.label}>{trait}</Text>
        </Pressable>
      })}
    </View>
    <Field label="Favorite things (optional)" placeholder="A well-loved toy, sunny naps…" value={pet.favorite ?? ''} change={favorite => patch({ favorite })} limit={160} />
    {!!(warning || error) && <Text accessibilityRole="alert" style={s.error}>{warning || error}</Text>}
    <Button label={pet.id ? 'Save changes' : 'Save pet'} loading={busy} disabled={!pet.name.trim()} onPress={submit} />
    {!!pet.id && <Button label="Delete pet" variant="delete" disabled={busy} onPress={remove} />}
    {!!first && <Button label="Sign out" variant="ghost" onPress={close} disabled={busy} />}
  </Page>
}
