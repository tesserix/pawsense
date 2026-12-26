import test from 'node:test'
import assert from 'node:assert/strict'
import { review } from './clip.ts'

test('only accepts 5–30 seconds of finished audio', () => {
  for (const ms of [4999, 5000.5, 30001, NaN, Infinity, -1]) assert.equal(review(ms), 'retry')
  for (const ms of [5000, 13000, 30000]) assert.equal(review(ms), 'inconclusive')
})
