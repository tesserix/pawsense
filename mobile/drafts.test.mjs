import test from 'node:test'
import assert from 'node:assert/strict'
import { draftKey, draftStore } from './drafts.ts'

test('account, new pet and each edit survive reopening and stay separate by owner', () => {
  const files = new Map()
  const storage = {
    get: key => files.get(key),
    put: (key, value) => files.set(key, value),
    remove: key => files.delete(key),
  }
  const store = draftStore(storage, 'owner-a')
  const form = { pet: { name: 'Yoda', species: 'dog', country: 'AU', region: 'Victoria' }, date: '02/0' }
  store.save('new', form)
  store.save('username', 'Sammy')
  store.save('edit-1', { ...form, date: '01/01/2020' })
  const resumed = draftStore(storage, 'owner-a')
  assert.deepEqual(resumed.read('new'), form)
  assert.equal(resumed.read('username'), 'Sammy')
  assert.equal(resumed.read('edit-2'), undefined)
  assert.equal(draftStore(storage, 'owner-b').read('new'), undefined)
  resumed.clear('new')
  assert.equal(store.read('new'), undefined)
  assert.equal(store.read('edit-1').date, '01/01/2020')
  assert.throws(() => draftKey('', 'new'))
  assert.throws(() => draftKey('owner-a', '../other'))
})

test('storage failures report unsaved state and keep the previous draft', () => {
  const store = draftStore({
    get: () => '"Sammy"',
    put: () => { throw Error('disk full') },
    remove: () => { throw Error('no access') },
  }, 'owner-a')
  assert.equal(store.save('username', 'Sammy2'), false)
  assert.equal(store.read('username'), 'Sammy')
  assert.equal(store.clear('username'), false)
})
