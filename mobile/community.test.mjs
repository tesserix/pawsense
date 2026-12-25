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
