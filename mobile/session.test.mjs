import { randomUUID } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { sessionManager, Expired } from './session.ts'

const refreshGrant = randomUUID()
const renewedAccess = randomUUID()

function setup(renew) {
  let item
  const vault = {
    read: async () => item,
    save: async data => { item = data },
    clear: async () => { item = undefined },
  }
  return { open: () => sessionManager(vault, renew), vault }
}

test('relaunch restores only the refresh grant and checks the same owner', async () => {
  const { open, vault } = setup(async grant => ({ owner: grant.owner, token: renewedAccess, expires: Date.now()+300000 }))
  await open().login('Google', { token: randomUUID(), owner: 'a', refresh: refreshGrant, expires: 123 })
  assert.deepEqual(await vault.read(), { provider: 'Google', owner: 'a', refresh: refreshGrant })
  const next = open()
  assert.equal((await next.restore()).token, renewedAccess)
  await next.logout()
  assert.equal(await open().restore(), undefined)
})

test('temporary failures keep the session, invalid grants or mismatched owners clear it', async () => {
  for (const result of [new Error('offline'), new Expired(), { owner: 'b', token: randomUUID(), expires: 1 }]) {
    const { open, vault } = setup(async () => {
      if (result instanceof Error) throw result
      return result
    })
    await open().login('SignInWithApple', { token: randomUUID(), owner: 'a', refresh: refreshGrant, expires: 1 })
    if (result instanceof Error && !(result instanceof Expired)) {
      await assert.rejects(open().restore())
      assert.ok(await vault.read())
    } else {
      assert.equal(await open().restore(), undefined)
      assert.equal(await vault.read(), undefined)
    }
  }
})

test('concurrent renewals share a request and logout prevents a late restore', async () => {
  let finish
  let calls = 0
  const { open, vault } = setup(() => new Promise(resolve => { calls++; finish = resolve }))
  const manager = open()
  await manager.login('Google', { owner: 'a', token: randomUUID(), refresh: refreshGrant, expires: 1 })
  const requests = [manager.restore(), manager.restore()]
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls, 1)
  await manager.logout()
  finish({ owner: 'a', token: randomUUID(), refresh: randomUUID(), expires: 500 })
  assert.deepEqual(await Promise.all(requests), [undefined, undefined])
  assert.equal(await vault.read(), undefined)
})

test('renews an expiring access token on demand and rejects other owners', async () => {
  let calls = 0
  const { open } = setup(async () => {
    calls++
    return { owner: 'a', token: renewedAccess, expires: Date.now()+300000 }
  })
  const manager = open()
  await manager.login('Google', { owner: 'a', token: randomUUID(), refresh: refreshGrant, expires: 1 })
  await assert.rejects(manager.bearer('b'), Expired)
  assert.equal(await manager.bearer('a'), renewedAccess)
  assert.equal(await manager.bearer('a'), renewedAccess)
  assert.equal(calls, 1)
})
