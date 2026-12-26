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

import { welcomeWidth } from './mode.ts'

test('welcome art fits compact screens and leaves room for larger text', () => {
  assert.ok(welcomeWidth(320, 568, 1) <= 220)
  assert.equal(welcomeWidth(402, 874, 1), 314)
  assert.ok(welcomeWidth(402, 874, 2) < welcomeWidth(402, 874, 1))
  assert.equal(welcomeWidth(1024, 1366, 1), 340)
})
