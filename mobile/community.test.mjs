import assert from 'node:assert/strict'
import test from 'node:test'
import { Community } from './community.ts'

const buddy = { id: '1', name: 'Buddy', species: 'dog', photo: 'file:///private', favorite: 'private note' }
const mia = { id: '2', name: 'Mia', species: 'cat' }
function fixture() {
  const c = new Community()
  c.publish('a', buddy)
  c.publish('b', mia, 250)
  return c
}

test('discovery is opt-in and does not leak private photos or favorites', () => {
  const c = fixture()
  assert.equal(c.discover('b').length, 1)
  const pet = c.discover('b')[0]
  assert.equal(pet.photo, undefined)
  assert.equal(pet.favorite, undefined)
  c.hide('a', buddy.id)
  assert.equal(c.discover('b').length, 0)
})

test('friendship needs both owners, then either can share a tip or disconnect', () => {
  const c = fixture()
  const id = c.send('a', buddy.id, mia.id)
  assert.throws(() => c.decide('a', id, true))
  assert.throws(() => c.send('b', mia.id, buddy.id))
  assert.throws(() => c.note('a', id, 'Before acceptance'))
  c.decide('b', id, true)
  assert.throws(() => c.note('c', id, 'Private'))
  c.note('a', id, 'Buddy enjoys a puzzle feeder')
  assert.equal(c.inbox('b')[0].notes.length, 1)
  assert.deepEqual(c.inbox('c'), [])
  c.disconnect('b', id)
  assert.deepEqual(c.inbox('a'), [])
})

test('offers require a listing, stay private and cannot be self-approved', () => {
  const c = fixture()
  assert.throws(() => c.send('a', mia.id, buddy.id))
  assert.throws(() => c.send('a', buddy.id, buddy.id))
  assert.throws(() => c.send('b', mia.id, buddy.id, 200))
  assert.throws(() => c.send('a', buddy.id, mia.id, -10))
  const id = c.send('a', buddy.id, mia.id, 200)
  assert.throws(() => c.decide('a', id, true))
  c.decide('b', id, false)
  assert.equal(c.inbox('a')[0].status, 'declined')
  assert.throws(() => c.decide('b', id, true))
  c.hide('b', mia.id)
  assert.deepEqual(c.inbox('a'), [])
})

test('only accepted pet friends can see or reply to shared stories', () => {
  const c = fixture()
  const id = c.send('a', '1', '2')
  const post = c.post('a', '1', { kind: 'Blog', title: 'A morning walk', text: 'Beach day' })
  assert.deepEqual(c.feed('b', '2'), [])
  assert.throws(() => c.reply('b', '2', post, 'hello'))
  c.decide('b', id, true)
  c.publish('b', { ...mia, id: '3' })
  assert.deepEqual(c.feed('b', '3'), [])
  assert.equal(c.feed('b', '2')[0].title, 'A morning walk')
  assert.throws(() => c.share('b', post))
  assert.throws(() => c.removePost('b', post))
  c.reply('b', '2', post, 'Love the beach')
  assert.equal(c.feed('a', '1')[0].replies.length, 1)
  c.disconnect('a', id)
  assert.deepEqual(c.feed('b', '2'), [])
  assert.throws(() => c.reply('b', '2', post, 'after removal'))
  c.removePost('a', post)
  assert.deepEqual(c.feed('a', '1'), [])
})

test('an accepted sale offer never provides social access', () => {
  const c = fixture()
  const offer = c.send('a', '1', '2', 200)
  c.decide('b', offer, true)
  assert.throws(() => c.post('b', '1', { kind: 'Tip', text: 'impersonation' }))
  assert.throws(() => c.post('a', '1', { kind: 'Photo', text: 'missing picture' }))
  const post = c.post('a', '1', { kind: 'Tip', text: 'Bring water' })
  assert.equal(c.share('a', post).text, 'Bring water')
  assert.deepEqual(c.feed('b', '2'), [])
  c.hide('a', '1')
  assert.throws(() => c.share('a', post))
})
