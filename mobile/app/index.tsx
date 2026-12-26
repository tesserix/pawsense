import { availableInDemo, validUsername } from '../profile'
import { useEffect, useState } from 'react'
import { Alert, Text, View } from 'react-native'
import { blank, PetForm, type Pet } from '../Pet'
import Dashboard from '../Dashboard'
import Feed from '../Feed'
import Observation from '../Observation'
import CommunityScreen from '../CommunityScreen'
import { demoCommunity } from '../community'
import Recorder from '../Recorder'
import SignIn, { demoMode, type Session, type Provider } from '../SignIn'
import { Button, Field, Page, s } from '../ui'

type Account = { username: string, pets: Pet[] }
const taken = 'That username is taken. Try another one.'
const demos = new Map<Provider, Account>()
const localCommunity = demoMode ? demoCommunity() : undefined
const api = process.env.EXPO_PUBLIC_API_URL

export default function Home() {
  const [session, set] = useState<Session>()
  if (!session) return <SignIn enter={set} />
  return <Profiles {...session} exit={() => set(undefined)} />
}

function Profiles({ token, provider, exit }: Session & { exit: () => void }) {
  const demo = demoMode ? demos.get(provider) : undefined
  const [username, identify] = useState(demo?.username ?? '')
  const [editing, setEditing] = useState(false)
  const [name, type] = useState('')
  const [pets, update] = useState<Pet[]>(demo?.pets ?? [])
  const [selected, select] = useState<Pet | undefined>(demo?.pets[0])
  const [draft, edit] = useState<Pet | undefined>(demo && !demo.pets.length ? blank : undefined)
  const [video, observe] = useState(false)
  const [community, connect] = useState(false)
  const [recording, record] = useState(false)
  const [busy, wait] = useState(!!token)
  const [error, fail] = useState('')

  async function request(path: string, method: string, data?: unknown) {
    if (!token || !api) throw Error()
    const response = await fetch(api + '/v1/' + path, {
      method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(path.endsWith('/observations') ? 28000 : 12000),
    })
    if (response.status === 401) exit()
    if (path === 'account' && response.status === 409) throw Error(taken)
    if (!response.ok) throw Error()
    return response.status === 204 ? null : response.json()
  }

  async function run(action: () => Promise<void>) {
    wait(true)
    fail('')
    try {
      await action()
    } catch (e) {
      fail(e instanceof Error && e.message === taken ? taken : 'Could not save or load your account. Check your connection and try again.')
    } finally {
      wait(false)
    }
  }

  async function load() {
    const account = await request('account', 'GET')
    if (!account) return
    const rows: Pet[] = await request('pets', 'GET')
    identify(account.username)
    update(rows)
    select(rows[0])
    edit(rows.length ? undefined : blank)
  }

  useEffect(() => { if (token) void run(load) }, [])

  async function createAccount() {
    const next = name.trim()
    if (!validUsername(next)) return
    if (demoMode) {
      if (!availableInDemo(demos, provider, next)) throw Error(taken)
      demos.set(provider, { username: next, pets })
    } else {
      await request('account', 'PUT', { username: next })
      if (!username) return load()
    }
    identify(next)
    setEditing(false)
    if (!pets.length) edit(blank)
  }

  async function sync(method: 'POST' | 'PUT' | 'DELETE', pet: Pet) {
    let result = pet
    if (demoMode) {
      if (!pet.id) result = { ...pet, id: String(Date.now()) }
    } else {
      const path = pet.id ? 'pets/' + pet.id : 'pets'
      const saved = await request(path, method, method === 'DELETE' ? undefined : { ...pet, id: undefined, photo: undefined })
      if (saved) result = { ...saved, photo: pet.photo }
    }
    const next = method === 'DELETE' ? pets.filter(p => p.id !== pet.id) :
      method === 'POST' ? [...pets, result] : pets.map(p => p.id === pet.id ? result : p)
    if (demoMode) {
      demos.set(provider, { username, pets: next })
      if (method === 'DELETE' && localCommunity?.mine(provider, pet.id)) localCommunity.hide(provider, pet.id)
    }
    update(next)
    select(method === 'DELETE' ? next[0] : result)
    edit(next.length ? undefined : blank)
  }

  if (selected && video) return <Observation name={selected.name} back={() => observe(false)}
    analyze={token ? body => request('pets/' + selected.id + '/observations', 'POST', body) : undefined} />
  if (selected && community && localCommunity) return <CommunityScreen data={localCommunity}
    owner={provider} pet={selected} back={() => connect(false)} />
  if (selected && recording) return <Recorder pet={selected.name} back={() => record(false)} />
  if (!username || editing) return <Page title={editing ? "Edit account" : "Set up account"} back={busy ? undefined : editing ? () => setEditing(false) : exit}>
    {busy ? <Text style={s.copy}>Loading account…</Text> : <>
      <Text style={s.heading}>Choose a unique username</Text>
      <Field label="Username" placeholder="Sammy" value={name} change={value => { type(value); fail('') }} limit={24} autoCapitalize="none" />
      <Text style={s.hint}>Use 3–24 letters, numbers or underscores. Start with a letter or number. Uppercase and lowercase count as the same username.</Text>
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <Button label={editing ? "Save changes" : "Continue"} disabled={!validUsername(name)} onPress={() => run(createAccount)} />
      {!!error && error !== taken && <Button label="Retry loading account" variant="ghost" onPress={() => run(load)} />}
    </>}
  </Page>

  if (draft) return <PetForm initial={draft} first={pets.length ? undefined : username} busy={busy} error={error}
    close={pets.length ? () => edit(undefined) : exit}
    save={pet => run(() => sync(pet.id ? 'PUT' : 'POST', pet))}
    remove={() => Alert.alert('Delete ' + draft.name + '?', 'This permanently removes this pet profile.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => sync('DELETE', draft)) },
    ])} />
  if (!selected) return <Page><Button label="Add pet" onPress={() => edit(blank)} /></Page>
  return <Dashboard {...{ username, provider, pets, select, exit }} pet={selected}
    observe={() => observe(true)}
    feed={localCommunity && <Feed key={selected.id} data={localCommunity} owner={provider} pet={selected}
      pets={pets} select={select} community={() => connect(true)} />}
    community={localCommunity ? () => connect(true) : undefined}
    add={() => edit(blank)} edit={() => edit(selected)} record={() => record(true)}
    account={() => { type(username); setEditing(true) }} />
}
