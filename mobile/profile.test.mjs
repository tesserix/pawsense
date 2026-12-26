import test from 'node:test'
import assert from 'node:assert/strict'
import { validUsername, availableInDemo, breedsFor, matchesSearch, regionsFor } from './profile.ts'

test('usernames ignore outer spaces and case when checking other owners', () => {
  for (const name of ['ab', '_sammy', 'Sam my', 'Sam!', 'x'.repeat(25)]) assert.equal(validUsername(name), false)
  assert.ok(validUsername(' Sammy_1 '))
  const owners = new Map([['Google', { username: 'Sammy' }]])
  assert.equal(availableInDemo(owners, 'Google', 'Sammy'), true)
  assert.equal(availableInDemo(owners, 'Google', 'SAMMY'), false)
  assert.equal(availableInDemo(owners, 'Google', 'new_name'), false)
  assert.equal(availableInDemo(owners, 'SignInWithApple', ' sammy '), false)
})

test('breed choices respect species and support accent-insensitive search', () => {
  assert.ok(breedsFor('dog').includes('Golden Retriever'))
  assert.ok(!breedsFor('cat').includes('Golden Retriever'))
  assert.ok(breedsFor('cat').includes('Ragdoll'))
  assert.ok(breedsFor('bird').includes('Cockatiel'))
  assert.ok(!breedsFor('bird').includes('Golden Retriever'))
  assert.ok(matchesSearch('Bichon Frisé', 'frise'))
})

test('only regions in the selected country are offered', () => {
  assert.ok(regionsFor('AU').includes('Victoria'))
  assert.ok(!regionsFor('AU').includes('California'))
  assert.ok(regionsFor('US').includes('California'))
  assert.deepEqual(regionsFor(undefined), [])
})

import { pairFields } from './profile.ts'
test('pair fields only when both labels fit comfortably', () => {
  assert.equal(pairFields(402, 1), true)
  assert.equal(pairFields(320, 1), false)
  assert.equal(pairFields(402, 1.35), false)
})
