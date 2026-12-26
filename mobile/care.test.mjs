import test from 'node:test'
import assert from 'node:assert/strict'
import { distance, routeUrl, emergency, nearest } from './care.ts'

test('distances are great-circle km and unrated clinics remain visible', () => {
  const origin = {latitude:0, longitude:0}
  assert.ok(Math.abs(distance(origin,{latitude:0,longitude:1}) - 111.195) < .01)
  const vets = nearest([{id:'far',rating:5,location:{latitude:1,longitude:1}},
    {id:'near',location:origin}], origin)
  assert.equal(vets[0].id,'near')
  assert.equal(vets[0].km,0)
  assert.match(routeUrl({id:'abc',location:origin}), /destination_place_id=abc/)
})

test('urgent symptoms bypass the model', () => {
  for (const text of ["Can’t breathe", "bleeding heavily", "swallowed poison", "unable to perch", "cannot pee"])
    assert.ok(emergency(text))
  assert.ok(!emergency('My dog is scratching his ear'))
})
