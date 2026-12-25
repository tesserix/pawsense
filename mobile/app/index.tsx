import { useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import Recorder from '../Recorder'
import { customerColors as c, radius, spacing } from '../theme'

const api = process.env.EXPO_PUBLIC_API_URL
const configured = api?.startsWith('https://') && process.env.EXPO_PUBLIC_CLIENT_ID &&
  process.env.EXPO_PUBLIC_COGNITO_DOMAIN?.startsWith('https://')
const SignIn = configured ? require('../SignIn').default : null

type Pet = { id: string, name: string, species: string, breed?: string }
type Session = { token?: string }

function Button({ title, onPress, primary, disabled }: {
  title: string, onPress: () => void, primary?: boolean, disabled?: boolean
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, primary && s.primary, (pressed || disabled) && { opacity: 0.55 }]}>
    <Text style={[s.buttonText, primary && { color: c.canvas }]}>{title}</Text>
  </Pressable>
}

export default function Home() {
  const [session, set] = useState<Session>()
  if (session) return <Profiles token={session.token} exit={() => set(undefined)} />
  return <SafeAreaView style={s.page}><ScrollView contentContainerStyle={s.body}>
    <Text style={s.brand}>PawSense</Text>
    <View style={s.hero}>
      <Text style={s.kicker}>DOGS  /  CATS</Text>
      <Text style={s.heading}>A space for{ '\n' }each of your pets.</Text>
      <Text style={s.copy}>Create a profile for each dog or cat. Pick a pet to test a short sound recording.</Text>
    </View>
    {SignIn && <SignIn enter={(token: string) => set({ token })} />}
    <Button title="Try on this device" primary={!configured} onPress={() => set({})} />
    <Text style={s.copy}>Preview profiles disappear when you end the preview. Sound analysis is still in research.</Text>
  </ScrollView></SafeAreaView>
}

function Profiles({ token, exit }: Session & { exit: () => void }) {
  const [pets, update] = useState<Pet[]>([])
  const [selected, select] = useState<Pet>()
  const [draft, edit] = useState<Pet>()
  const [recording, record] = useState(false)
  const [busy, wait] = useState(!!token)
  const [error, fail] = useState('')
  const blank = { id: '', name: '', species: 'dog' }

  async function sync(method: 'GET' | 'POST' | 'PUT' | 'DELETE', pet?: Pet) {
    wait(true)
    fail('')
    try {
      let result = pet
      if (token) {
        const url = api + '/v1/pets' + (pet?.id ? '/' + pet.id : '')
        const response = await fetch(url, {
          method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: pet && method !== 'DELETE' ? JSON.stringify({ ...pet, id: undefined }) : undefined,
          signal: AbortSignal.timeout(12000),
        })
        if (response.status === 401) return exit()
        if (!response.ok) throw Error()
        if (method === 'GET') {
          const rows: Pet[] = await response.json()
          update(rows)
          select(rows[0])
          if (!rows.length) edit(blank)
          return
        }
        if (method !== 'DELETE') result = await response.json()
      } else if (pet && !pet.id) result = { ...pet, id: String(Date.now()) }
      if (!result) return
      const remaining = pets.filter(p => p.id !== result.id)
      const next = method === 'DELETE' ? remaining : [...remaining, result]
      update(next)
      select(method === 'DELETE' ? next[0] : result)
      edit(next.length ? undefined : blank)
    } catch {
      fail('Could not sync your pets. Check your connection and try again.')
    } finally {
      wait(false)
    }
  }

  useEffect(() => {
    if (token) void sync('GET')
    else edit(blank)
  }, [])

  if (selected && recording) return <Recorder pet={selected.name} back={() => record(false)} />
  return <SafeAreaView style={s.page}><KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
      <Text style={s.brand}>{token ? 'PawSense' : 'PawSense  /  Preview'}</Text>
      <Text style={s.heading}>{draft ? draft.id ? 'Edit pet' : 'Meet your pet' : 'My pets'}</Text>
      {busy && <Text>Syncing…</Text>}
      {!!error && <Text accessibilityRole="alert">{error}</Text>}
      {error && !draft && <Button title="Reload pets" onPress={() => sync('GET')} />}
      {draft ? <>
        <View style={s.row}>{['dog','cat'].map(species => <Button key={species}
          title={species === 'dog' ? 'Dog' : 'Cat'} primary={draft.species === species}
          onPress={() => edit({ ...draft, species })} />)}</View>
        <TextInput style={s.input} accessibilityLabel="Pet name" placeholder="Pet name" maxLength={80}
          value={draft.name} onChangeText={name => edit({ ...draft, name })} />
        <TextInput style={s.input} accessibilityLabel="Breed" placeholder="Breed (optional)" maxLength={80}
          value={draft.breed ?? ''} onChangeText={breed => edit({ ...draft, breed })} />
        <Button title={draft.id ? 'Save changes' : 'Add pet'} primary disabled={busy || !draft.name.trim()}
          onPress={() => sync(draft.id ? 'PUT' : 'POST', { ...draft, name: draft.name.trim() })} />
        {!!pets.length && <Button title="Cancel" disabled={busy} onPress={() => edit(undefined)} />}
      </> : selected && <>
        {pets.map(p => <Button key={p.id} title={p.name} primary={selected.id === p.id} onPress={() => select(p)} />)}
        <Button title="New pet" onPress={() => edit(blank)} />
        <View style={s.hero}>
          <Text style={s.kicker}>{selected.species.toUpperCase()}  {selected.breed}</Text>
          <Button title={'Record ' + selected.name} primary onPress={() => record(true)} />
          <Button title="Edit profile" onPress={() => edit(selected)} />
          <Button title="Delete pet" disabled={busy} onPress={() => Alert.alert('Delete ' + selected.name + '?', 'This removes this profile permanently.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => sync('DELETE', selected) },
          ])} />
        </View>
      </>}
      <Button title={token ? 'Sign out' : 'End preview'} onPress={exit} />
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  body: { padding: spacing[6], gap: spacing[4] },
  brand: { color: c.coral.pressed, fontSize: 22, fontWeight: '800', marginVertical: spacing[4] },
  hero: { backgroundColor: c.coral.tint, padding: spacing[6], borderRadius: radius.lg, gap: spacing[4] },
  kicker: { color: c.charcoal.DEFAULT, fontWeight: '700', letterSpacing: 2 },
  heading: { fontSize: 34, letterSpacing: -1, fontWeight: '700', color: c.charcoal.DEFAULT },
  copy: { color: c.charcoal.DEFAULT, fontSize: 17, lineHeight: 25 },
  row: { flexDirection: 'row', gap: spacing[3] },
  input: { fontSize: 17, borderWidth: 1, borderColor: c.charcoal.soft, padding: spacing[4], borderRadius: radius.md },
  button: { flexGrow: 1, backgroundColor: c.surface.soft, padding: spacing[4], borderRadius: radius.md, alignItems: 'center' },
  primary: { backgroundColor: c.charcoal.DEFAULT },
  buttonText: { color: c.charcoal.DEFAULT, fontSize: 17, fontWeight: '600' },
})
