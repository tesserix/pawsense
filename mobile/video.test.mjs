import test from 'node:test'
import assert from 'node:assert/strict'
import { times } from './video.ts'

test('sample six ordered moments within a real clip up to 30 seconds', () => {
  assert.deepEqual(times(30000), [2.5, 7.5, 12.5, 17.5, 22.5, 27.5])
  for (const bad of [0, -1, 30001, NaN, Infinity]) assert.throws(() => times(bad))
})

import { progressLabel } from './video.ts'
test('distinguishes preparing a local preview from analyzing submitted frames', () => {
  assert.equal(progressLabel('preview'), 'Preparing preview…')
  assert.equal(progressLabel('analysis'), 'Analyzing…')
})
