import { sessions } from '../keychain'
import { Expired } from '../session'
import { deviceDrafts, petFormKey, removePhoto } from '../deviceDrafts'
import { availableInDemo, validUsername } from '../profile'
import { useEffect, useState } from 'react'
import { Alert, Text, View } from 'react-native'
import { blank, PetForm, type Pet } from '../Pet'
import Dashboard from '../Dashboard'
import Vets from '../Vets'
import VetChat from '../VetChat'
import Feed from '../Feed'
import Observation from '../Observation'
import CommunityScreen from '../CommunityScreen'
import { demoCommunity } from '../community'
import Recorder from '../Recorder'
import { clearAbandonedRecordings } from '../localSound'
import SignIn, { demoMode, type Session, type Provider } from '../SignIn'
import { Button, Field, Page, s } from '../ui'

type Account = { username: string, pets: Pet[] }
const taken = 'That username is taken. Try another one.'
const demos = new Map<Provider, Account>()
const localCommunity = demoMode ? demoCommunity() : undefined
const api = process.env.EXPO_PUBLIC_API_URL

export default function Home() {
  useEffect(() => {
    try { clearAbandonedRecordings() } catch {
      Alert.alert('Temporary audio', 'Could not clear an earlier recording. Restart the app to retry.')
    }
  }, [])
  const [session, set] = useState<Session>()
  const [checking, check] = useState(!demoMode)
  const [unavailable, warn] = useState(false)
  async function restore() {
    check(true)
    warn(false)
    try { set(await sessions.restore()) }
    catch { warn(true) }
    finally { check(false) }
  }
  useEffect(() => { if (!demoMode) void restore() }, [])
  async function logout() {
    if (!demoMode) {
      try { await sessions.logout() }
      catch { Alert.alert('Could not remove saved sign-in', 'Unlock your device and try again.'); return }
    }
    set(undefined)
    warn(false)
  }
  if (checking) return <Page><Text style={s.copy}>Opening PawSense…</Text></Page>
  if (unavailable) return <Page>
    <Text style={s.heading}>Can’t reconnect right now</Text>
    <Text style={s.copy}>Your drafts are still on this device.</Text>
    <Button label="Try again" onPress={restore} />
    <Button label="Sign out" variant="ghost" onPress={logout} />
  </Page>
  if (!session) return <SignIn enter={set} />
  return <Profiles {...session} exit={logout} />
}

function Profiles({ token, owner, provider, exit }: Session & { exit: () => void }) {
  const demo = demoMode ? demos.get(provider) : undefined
  const [username, identify] = useState(demo?.username ?? '')
  const drafts = deviceDrafts(owner)
  const [name, type] = useState(() => drafts.read<string>('username') ?? '')
  const [stored, savedDraft] = useState(true)
  function changeName(value: string) {
    type(value)
    fail('')
    savedDraft(value && value !== username ? drafts.save('username', value) : drafts.clear('username'))
  }
  const [pets, update] = useState<Pet[]>(demo?.pets ?? [])
  const [selected, select] = useState<Pet | undefined>(demo?.pets[0])
  const [draft, edit] = useState<Pet | undefined>(demo && !demo.pets.length ? blank : undefined)
  const [video, observe] = useState(false)
  const [care, setCare] = useState<'vets'|'chat'>()
  const [community, connect] = useState(false)
  const [recording, record] = useState(false)
  const [busy, wait] = useState(!!token)
  const [error, fail] = useState('')

  async function request(path: string, method: string, data?: unknown) {
    if (!token || !api) throw Error()
    const send = (token: string) => fetch(api + '/v1/' + path, {
      method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(/\/(observations|vet-chat)$/.test(path) ? 28000 : 12000),
    })
    let response: Response
    try {
      response = await send(await sessions.bearer(owner))
      if (response.status === 401) response = await send(await sessions.bearer(owner, true))
    } catch (error) {
      if (error instanceof Expired) exit()
      throw error
    }
    if (response.status === 401) exit()
    if (path === 'account' && method === 'PUT' && response.status === 403) return null
    if (path === 'account' && response.status === 409) throw Error(taken)
    if (response.status === 429) throw Error('limit')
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
    if (username || !validUsername(next)) return
    if (demoMode) {
      if (!availableInDemo(demos, provider, next)) throw Error(taken)
      demos.set(provider, { username: next, pets })
    } else {
      await request('account', 'PUT', { username: next })
    }
    if (!drafts.clear('username')) Alert.alert('Username saved', 'Could not clear the local draft.')
    if (!demoMode) {
      return load()
    }
    identify(next)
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
    const key = petFormKey(pet.id)
    try {
      if (!drafts.clear(key)) throw Error()
      removePhoto(owner, key)
    } catch { Alert.alert('Profile updated', 'Could not clear the local draft.') }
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

  const post = (path: string, body: unknown) => request(path, 'POST', body)
  if (care === 'vets') return <Vets post={post} back={() => setCare(undefined)} />
  if (care === 'chat' && selected) return <VetChat key={selected.id} post={post} pet={selected} back={() => setCare(undefined)} />
  if (selected && video) return <Observation name={selected.name} species={selected.species} back={() => observe(false)}
    findVet={token ? () => setCare('vets') : undefined}
    analyze={token ? body => request('pets/' + selected.id + '/observations', 'POST', body) : undefined} />
  if (selected && community && localCommunity) return <CommunityScreen data={localCommunity}
    owner={provider} pet={selected} back={() => connect(false)} />
  if (selected && recording) return <Recorder key={owner + selected.id} pet={selected.name} species={selected.species} back={() => record(false)} />
  if (!username) return <Page title="Set up account" back={busy ? undefined : exit}>
    {busy ? <Text style={s.copy}>Loading account…</Text> : <>
      <Text style={s.heading}>Choose a unique username</Text>
      <Field label="Username" placeholder="Sammy" value={name} change={changeName} limit={24} autoCapitalize="none" />
      <Text style={s.hint}>Use 3–24 letters, numbers or underscores. Start with a letter or number. You can’t change your username after saving.</Text>
      {!stored ? <Text style={s.error}>Draft couldn’t be saved on this device.</Text> :
        !!name && name !== username && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={s.hint}>Draft saved on this device</Text>
          <Button variant="ghost" label="Discard" onPress={() => { changeName(''); type(username) }} />
        </View>}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <Button label="Continue" disabled={!validUsername(name)} onPress={() => run(createAccount)} />
      {!!error && error !== taken && <Button label="Retry loading account" variant="ghost" onPress={() => run(load)} />}
    </>}
  </Page>

  if (draft) return <PetForm key={petFormKey(draft.id)} owner={owner} initial={draft} first={pets.length ? undefined : username} busy={busy} error={error}
    close={pets.length ? () => edit(undefined) : exit}
    save={pet => run(() => sync(pet.id ? 'PUT' : 'POST', pet))}
    remove={() => Alert.alert('Delete ' + draft.name + '?', 'This permanently removes this pet profile.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => sync('DELETE', draft)) },
    ])} />
  if (!selected) return <Page><Button label="Add pet" onPress={() => edit(blank)} /></Page>
  const pending = {
    add: !!drafts.read('new'),
    edit: !!drafts.read(petFormKey(selected.id)),
  }
  return <Dashboard pending={pending} {...{ username, provider, pets, select, exit }} pet={selected}
    care={token ? setCare : undefined}
    observe={() => observe(true)}
    feed={localCommunity && <Feed key={selected.id} data={localCommunity} owner={provider} pet={selected}
      pets={pets} select={select} community={() => connect(true)} />}
    community={localCommunity ? () => connect(true) : undefined}
    add={() => { fail(''); edit(blank) }} edit={() => { fail(''); edit(selected) }} record={() => record(true)}
    />
}
