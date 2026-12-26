import test from 'node:test'
import assert from 'node:assert/strict'
import { classifySound } from './clip.ts'

const frame = (startMs, bark = 0.92, speech = 0.01) =>
  ({ startMs, endMs: startMs + 960, bark, speech })
const sample = [frame(0), frame(480), frame(1440, 0), frame(2400)]
const listen = (frames, duration = 5000, species = 'dog') =>
  classifySound(species, duration, frames)

test('overlapping windows represent a single interval, never a bark count', () => {
  assert.deepEqual(listen(sample), { kind: 'bark', intervals: [
    { startMs: 0, endMs: 1440 }, { startMs: 2400, endMs: 3360 },
  ] })
  assert.equal(listen([frame(0), frame(480)]).kind, 'bark')
})
test('abstain on speech anywhere, weak evidence, unsupported species or empty input', () => {
  assert.equal(listen([...sample, frame(3600, 0, 0.8)]).kind, 'speech')
  assert.equal(listen([frame(0, 0.39)]).kind, 'unclear')
  assert.equal(listen([]).kind, 'unclear')
  for (const species of ['cat', 'bird', 'unknown']) assert.equal(listen(sample, 5000, species).kind, 'unsupported')
})
test('reject malformed results without trusting native boundaries', () => {
  for (const input of [undefined, {}, [null], [frame(-1)], [frame(4900)], [frame(0, NaN)],
    [frame(1, 1.1)], [frame(1, 1, -1)], [frame(0, 0, Infinity)], [frame(0.5)],
    [frame(10), frame(0)], [{...frame(2),endMs:2}], Array(129).fill(frame(0))]) {
    assert.equal(listen(input).kind, 'unavailable')
  }
  for (const ms of [0, NaN, 4999, 30001]) assert.equal(listen(sample, ms).kind, 'retry')
})
