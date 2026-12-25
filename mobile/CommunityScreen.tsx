import { useState } from 'react'
import { Alert, Pressable, Text, View } from 'react-native'
import { type Community } from './community'
import { Portrait, type Pet } from './Pet'
import { Button, Field, Page, s } from './ui'

const pages = ['Discover', 'For sale', 'Inbox', 'Share'] as const
type Section = typeof pages[number]

export default function CommunityScreen({ data, owner, pet, back }: {
  data: Community, owner: string, pet: Pet, back: () => void
}) {
  const [page, show] = useState<Section>('Discover')
  const [notice, setNotice] = useState('')
  const [offer, setOffer] = useState('')
  const [target, choose] = useState('')
  const [notes, setNotes] = useState<Record<number, string>>({})
  const mine = data.mine(owner, pet.id)
  const [price, setPrice] = useState(mine?.price?.toString() ?? '')
  const connections = data.inbox(owner)
  const listings = data.discover(owner).filter(item => page !== 'For sale' || item.price)
  const [, refresh] = useState(0)

  function change(action: () => void, success: string, next?: Section) {
    try {
      action()
      setNotice(success)
      refresh(i => i + 1)
      if (next) show(next)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Please try again.')
    }
  }
  const money = (input: string) => /^\d{1,6}$/.test(input.trim()) ? Number(input) : NaN

  return <Page title="Community" back={back}>
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <Portrait pet={pet} size={44} />
      <View style={{ flex: 1 }}>
        <Text style={s.name}>{pet.name} · {mine ? 'Shared' : 'Private'}</Text>
        <Text style={s.hint}>Local demo · No real ads, sales or payments.</Text>
      </View>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {pages.map(label => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: label === page }}
        onPress={() => { show(label); setNotice(''); choose('') }}
        style={[s.row, { padding: 8, minHeight: 44 }, page === label && s.selected]}>
        <Text style={s.label}>{label}</Text>
      </Pressable>)}
    </View>
    {!!notice && <Text accessibilityLiveRegion="polite" style={s.copy}>{notice}</Text>}
    {page === 'Share' ? <>
      <Text style={s.heading}>Share {pet.name}’s profile</Text>
      <Text style={s.copy}>Other demo accounts can see the name, illustration, species, breed, personality and any asking price. Photos, birthdays and favorite things stay private.</Text>
      <Field label="Asking price in AUD (optional)" value={price} change={setPrice} placeholder="Leave empty for friendship only" limit={6} />
      <Button label={price.trim() ? 'List for sale' : 'Share for friendship'} onPress={() => change(
        () => data.publish(owner, pet, price.trim() ? money(price) : undefined),
        'Profile shared. Switch demo accounts to see it.', 'Discover')} />
      {mine && <Button label="Make private" variant="delete" onPress={() => Alert.alert('Make private?',
        'This removes the shared profile, related connections, offers and messages for both demo accounts.', [
          { text: 'Cancel' }, { text: 'Make private', style: 'destructive', onPress: () =>
            change(() => data.hide(owner, pet.id), 'Profile is private.', 'Discover') },
        ])} />}
    </> : page === 'Inbox' ? <>
      {!connections.length && <Text style={s.copy}>No requests yet. Discover other pets or share your pet to receive requests.</Text>}
      {connections.map(link => {
        const received = link.to.owner === owner
        const other = received ? link.from : link.to
        return <View key={link.id} style={[s.row, { alignItems: 'stretch', flexDirection: 'column' }]}>
          <Text style={s.name}>{link.from.name} → {link.to.name}</Text>
          <Text style={s.label}>{link.amount ? 'Offer · A$' + link.amount : 'Friend request'} · {link.status}</Text>
          {link.status === 'pending' && received && <>
            <Button label={link.amount ? 'Accept offer to chat' : 'Accept friend request'}
              onPress={() => change(() => data.decide(owner, link.id, true), 'You can now share tips.')} />
            <Button variant="secondary" label="Decline" onPress={() => change(() => data.decide(owner, link.id, false), 'Declined.')} />
          </>}
          {link.status === 'accepted' && <>
            <Text style={s.hint}>Share experiences with {other.name}’s owner. Keep contact and payment details private.</Text>
            {link.notes.map((note, i) => <Text key={i} style={s.copy}>{note.owner === owner ? 'You' : other.name + '’s owner'} · {note.text}</Text>)}
            <Field label="Message" placeholder="Share a tip or ask a question" limit={500}
              value={notes[link.id] ?? ''} change={text => setNotes({ ...notes, [link.id]: text })} />
            <Button label="Send message" disabled={!notes[link.id]?.trim()} onPress={() => change(() => {
              data.note(owner, link.id, notes[link.id])
              setNotes({ ...notes, [link.id]: '' })
            }, 'Message sent.')} />
          </>}
          {!(received && link.status === 'pending') && <Button variant="ghost"
            label={link.status === 'pending' ? 'Withdraw' : 'Remove connection'}
            onPress={() => change(() => data.disconnect(owner, link.id), 'Removed for both demo accounts.')} />}
        </View>
      })}
    </> : <>
      {!mine && <Button variant="secondary" label={'Share ' + pet.name + ' to connect'} onPress={() => show('Share')} />}
      {listings.map(item => <View key={item.id} style={[s.row, { alignItems: 'stretch', flexDirection: 'column' }]}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Portrait pet={item} size={58} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.name}>{item.name}{item.price ? ' · A$' + item.price : ''}</Text>
            <Text style={s.hint}>{[item.breed || item.species, item.characteristics].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
        {item.owner.startsWith('sample-') && <Text style={s.hint}>Sample listing · This owner cannot reply.</Text>}
        {mine && <Button variant="secondary" label={'Add ' + item.name + ' as a friend'} onPress={() => change(
          () => data.send(owner, pet.id, item.id), 'Request sent. The other owner must accept.', 'Inbox')} />}
        {mine && !!item.price && (target !== item.id ?
          <Button label="Make an offer" onPress={() => { choose(item.id); setOffer('') }} /> :
          <>
            <Field label="Your offer in AUD" value={offer} change={setOffer} placeholder="Whole dollars" limit={6} />
            <Button label="Send private offer" disabled={!offer} onPress={() => change(
              () => data.send(owner, pet.id, item.id, money(offer)), 'Demo offer sent.', 'Inbox')} />
          </>)}
      </View>)}
    </>}
  </Page>
}
