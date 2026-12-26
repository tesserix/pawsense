export function guard(stage, account, env) {
  if (stage !== 'production' || !/^\d{12}$/.test(account) ||
      account !== env.PRODUCTION_ACCOUNT || env.AWS_REGION !== 'ap-south-1') {
    throw Error('Unexpected PawSense deployment target')
  }
}

export function target(stage, account, env) {
  guard(stage, account, env)
  const required = (key, pattern) => {
    if (!env[key] || !pattern.test(env[key])) throw Error('Invalid ' + key)
    return env[key]
  }
  const digest = required('IMAGE_DIGEST', /^sha256:[a-f0-9]{64}$/)
  const subnets = required('APP_SUBNETS', /^subnet-[a-f0-9]+,subnet-[a-f0-9]+$/).split(',')
  if (subnets[0] === subnets[1]) throw Error('Two private subnets required')
  const pool = required('POOL_ID', /^ap-south-1_[a-zA-Z0-9]+$/)
  return {
    image: account + '.dkr.ecr.ap-south-1.amazonaws.com/pawsense-production/api@' + digest,
    subnets, vpc: required('VPC_ID', /^vpc-[a-f0-9]+$/), group: required('API_GROUP', /^sg-[a-f0-9]+$/),
    environment: {
      COGNITO_ISSUER: 'https://cognito-idp.ap-south-1.amazonaws.com/' + pool,
      COGNITO_CLIENT_ID: required('CLIENT_ID', /^[a-zA-Z0-9]+$/),
      BAO_ADDR: required('BAO_ADDR', /^https:\/\/[a-z0-9.-]+$/),
      PAWSENSE_TOKEN_URL: required('TOKEN_URL', /^https:\/\/[a-z0-9.-]+\/oauth2\/token$/),
    },
  }
}
