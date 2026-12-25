import { useEffect, useState } from 'react'
import { Alert, Text, View } from 'react-native'
import { Mic, Plus } from 'lucide-react-native'
import Recorder from '../Recorder'
import SignIn, { type Session, type Provider } from '../SignIn'
import { customerColors as c } from '../theme'
import { Button, Choice, Field, Page, s } from '../ui'

type Pet = { id: string, name: string, species: string, breed?: string }
type Account = { firstName: string, pets: Pet[] }
const demos = new Map<Provider, Account>()
const blank = { id: '', name: '', species: 'dog' }
const api = process.env.EXPO_PUBLIC_API_URL

export default function Home() {
  const [session, set] = useState<Session>()
  if (!session) return <SignIn enter={set} />
  return <Profiles {...session} exit={() => set(undefined)} />
}

function Profiles({ token, provider, exit }: Session & { exit: () => void }) {
  const demo = __DEV__ ? demos.get(provider) : undefined
  const [firstName, identify] = useState(demo?.firstName ?? '')
  const [name, type] = useState('')
  const [pets, update] = useState<Pet[]>(demo?.pets ?? [])
  const [selected, select] = useState<Pet | undefined>(demo?.pets[0])
  const [draft, edit] = useState<Pet | undefined>(demo && !demo.pets.length ? blank : undefined)
  const [recording, record] = useState(false)
  const [busy, wait] = useState(!!token)
  const [error, fail] = useState('')

  async function request(path: string, method: string, data?: unknown) {
    if (!token || !api) throw Error()
    const response = await fetch(api + '/v1/' + path, {
      method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(12000),
    })
    if (response.status === 401) exit()
    if (!response.ok) throw Error()
    return response.status === 204 ? null : response.json()
  }

  async function run(action: () => Promise<void>) {
    wait(true)
    fail('')
    try {
      await action()
    } catch {
      fail('Could not save or load your account. Check your connection and try again.')
    } finally {
      wait(false)
    }
  }

  async function load() {
    const account = await request('account', 'GET')
    if (!account) return
    const rows: Pet[] = await request('pets', 'GET')
    identify(account.first_name)
    update(rows)
    select(rows[0])
    edit(rows.length ? undefined : blank)
  }

  useEffect(() => { if (token) void run(load) }, [])

  async function createAccount() {
    const first = name.trim()
    if (!first) return
    if (__DEV__) demos.set(provider, { firstName: first, pets: [] })
    else await request('account', 'PUT', { first_name: first })
    identify(first)
    edit(blank)
  }

  async function sync(method: 'POST' | 'PUT' | 'DELETE', pet: Pet) {
    let result = pet
    if (__DEV__) {
      if (!pet.id) result = { ...pet, id: String(Date.now()) }
    } else {
      const path = pet.id ? 'pets/' + pet.id : 'pets'
      const saved = await request(path, method, method === 'DELETE' ? undefined : { ...pet, id: undefined })
      if (saved) result = saved
    }
    const next = method === 'DELETE' ? pets.filter(p => p.id !== pet.id) :
      method === 'POST' ? [...pets, result] : pets.map(p => p.id === pet.id ? result : p)
    if (__DEV__) demos.set(provider, { firstName, pets: next })
    update(next)
    select(method === 'DELETE' ? next[0] : result)
    edit(next.length ? undefined : blank)
  }

  if (selected && recording) return <Recorder pet={selected.name} back={() => record(false)} />
  if (!firstName) return <Page title="Set up account" back={busy ? undefined : exit}>
    {busy ? <Text style={s.copy}>Loading account…</Text> : <>
      <Text style={s.heading}>What should we call you?</Text>
      <Field label="First name" placeholder="Enter your first name" value={name} change={type} limit={50} />
      <Button label="Continue" disabled={!name.trim()} onPress={() => run(createAccount)} />
      {!!error && <><Text style={s.error}>{error}</Text><Button label="Try again" variant="ghost" onPress={() => run(load)} /></>}
    </>}
  </Page>

  return <Page title={draft ? draft.id ? 'Edit profile' : 'Add pet' : 'My pets'}
    back={draft && pets.length && !busy ? () => edit(undefined) : undefined}>
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {draft ? <>
      {!pets.length && <Text style={s.copy}>Hi {firstName}, let’s add your first pet.</Text>}
      <Text style={s.label}>Pet type</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 12 }}>
        {['dog','cat'].map(species => <View key={species} style={{ flex: 1 }}>
          <Choice name={species === 'dog' ? 'Dog' : 'Cat'} active={draft.species === species}
            choose={() => edit({ ...draft, species })} />
        </View>)}
      </View>
      <Field label="Pet name" placeholder="Enter your pet’s name" value={draft.name} change={name => edit({ ...draft, name })} />
      <Field label="Breed (optional)" placeholder="Enter breed" value={draft.breed ?? ''} change={breed => edit({ ...draft, breed })} />
      <Button label={draft.id ? 'Save changes' : 'Save pet'} loading={busy} disabled={!draft.name.trim()}
        onPress={() => run(() => sync(draft.id ? 'PUT' : 'POST', { ...draft, name: draft.name.trim() }))} />
      {draft.id && <Button label="Delete pet" variant="delete" disabled={busy} onPress={() => Alert.alert(
        'Delete ' + selected?.name + '?', 'This permanently removes this pet profile.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => sync('DELETE', draft)) },
        ])} />}
    </> : selected && <>
      <Text style={s.copy}>Hi {firstName}, choose a pet to record.</Text>
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        {pets.map(p => <Choice key={p.id} name={p.name} active={selected.id === p.id} choose={() => select(p)}
          detail={[p.species === 'cat' ? 'Cat' : 'Dog', p.breed].filter(Boolean).join(' · ')} />)}
      </View>
      <Button label="Add pet" variant="ghost" icon={<Plus size={18} color={c.coral.pressed} />} onPress={() => edit(blank)} />
      <Button label={'Record ' + selected.name} icon={<Mic color={c.canvas} size={18} />} onPress={() => record(true)} />
      <Button label="Edit profile" variant="secondary" onPress={() => edit(selected)} />
    </>}
    {(!draft || !pets.length) && <Button label="Sign out" variant="ghost" disabled={busy} onPress={exit} />}
  </Page>
}
