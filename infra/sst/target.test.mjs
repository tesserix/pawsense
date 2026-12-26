import test from 'node:test'
import assert from 'node:assert/strict'
import { target } from './target.mjs'

const account = '123456789012'
const env = { AWS_REGION: 'ap-south-1', PRODUCTION_ACCOUNT: account,
  IMAGE_DIGEST: 'sha256:' + 'b'.repeat(64), VPC_ID: 'vpc-a',
  APP_SUBNETS: 'subnet-1,subnet-2', API_GROUP: 'sg-a',
  POOL_ID: 'ap-south-1_abc', CLIENT_ID: 'abc', DB_HOST: 'pawsense-production.abc.ap-south-1.rds.amazonaws.com' }
test('only an immutable PawSense production image in the expected account', () => {
  assert.match(target('production', account, env).image, /pawsense-production\/api@sha256:/)
  assert.throws(() => target('dev', account, env))
  assert.throws(() => target('production', '999999999999', env))
  for (const change of [{ IMAGE_DIGEST: 'latest' }, { APP_SUBNETS: 'subnet-1,subnet-1' },
    { AWS_REGION: 'us-east-1' }, { DB_HOST: 'other.example.org' }, { CLIENT_ID: '' }]) {
    assert.throws(() => target('production', account, { ...env, ...change }))
  }
})
