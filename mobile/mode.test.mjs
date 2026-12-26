import test from 'node:test'
import assert from 'node:assert/strict'
import { useDemoAccounts } from './mode.ts'

test('connected simulator and release builds never use demo accounts', () => {
  assert.equal(useDemoAccounts(true, undefined), true)
  assert.equal(useDemoAccounts(true, 'connected'), false)
  assert.equal(useDemoAccounts(true, 'typo'), false)
  assert.equal(useDemoAccounts(false, undefined), false)
})

import { appleAvailable } from './mode.ts'

test('Apple requires an enabled provider outside the demo', () => {
  assert.equal(appleAvailable(false, undefined), false)
  assert.equal(appleAvailable(false, 'false'), false)
  assert.equal(appleAvailable(false, 'true'), true)
  assert.equal(appleAvailable(true, undefined), true)
})
