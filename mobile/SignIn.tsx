import { useDemoAccounts } from './mode'
import { exchangeCodeAsync, useAuthRequest } from 'expo-auth-session'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { PawPrint } from 'lucide-react-native'
import { Button, Page, s } from './ui'
import { customerColors as c } from './theme'

export type Provider = 'Google' | 'SignInWithApple'
export type Session = { provider: Provider, token?: string }
export const demoMode = useDemoAccounts(__DEV__, process.env.EXPO_PUBLIC_MODE)
const host = process.env.EXPO_PUBLIC_COGNITO_DOMAIN
const discovery = { authorizationEndpoint: host + '/oauth2/authorize', tokenEndpoint: host + '/oauth2/token' }
const clientId = process.env.EXPO_PUBLIC_CLIENT_ID
const redirectUri = 'pawsense://callback'
const configured = host?.startsWith('https://') && clientId && process.env.EXPO_PUBLIC_API_URL?.startsWith('https://')

function ProviderButton({ provider, enter, pending, setPending }: {
  provider: Provider, enter: (session: Session) => void, pending?: Provider, setPending: (provider?: Provider) => void
}) {
  const [error, setError] = useState(false)
  const [request, , prompt] = useAuthRequest({
    clientId: clientId || 'local', redirectUri, scopes: ['openid'], usePKCE: true,
    extraParams: { identity_provider: provider, prompt: 'login' },
  }, configured ? discovery : null)
  async function login() {
    if (demoMode) return enter({ provider })
    if (!configured || !request?.codeVerifier || pending || !clientId) return
    setPending(provider)
    setError(false)
    try {
      const result = await prompt()
      if (result.type === 'cancel' || result.type === 'dismiss') return
      if (result.type !== 'success') throw Error()
      const response = await exchangeCodeAsync({
        clientId, redirectUri, code: result.params.code, extraParams: { code_verifier: request.codeVerifier },
      }, discovery)
      if (!response.accessToken) throw Error()
      enter({ provider, token: response.accessToken })
    } catch {
      setError(true)
    } finally {
      setPending()
    }
  }
  const apple = provider === 'SignInWithApple'
  return <>
    <Button label={apple ? 'Continue with Apple' : 'Continue with Google'} variant={apple ? 'apple' : 'primary'}
      disabled={!demoMode && (!configured || !request || (!!pending && pending !== provider))}
      loading={pending === provider} onPress={login} />
    {error && <Text style={s.error}>Sign-in failed. Please try again.</Text>}
  </>
}

export default function SignIn({ enter }: { enter: (session: Session) => void }) {
  const [pending, setPending] = useState<Provider>()
  return <Page>
    <View style={{ flex: 1, justifyContent: 'center', gap: 16, padding: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20 }}>
        <PawPrint size={28} color={c.coral.DEFAULT} fill={c.coral.tint} />
        <Text style={s.heading}>PawSense</Text>
      </View>
      <Text accessibilityRole="header" style={s.display}>Welcome to PawSense</Text>
      <Text style={[s.copy, { marginBottom: 16 }]}>Sign in to create and manage your pets’ profiles.</Text>
      {(['SignInWithApple','Google'] as const).filter(provider => demoMode || provider === 'Google' || process.env.EXPO_PUBLIC_APPLE_ENABLED === 'true').map(provider =>
        <ProviderButton key={provider} {...{ provider, enter, pending, setPending }} />)}
      <Text style={s.hint}>{demoMode ? 'Local test · Both buttons use demo accounts. No personal sign-in is required.' :
        configured ? 'You’ll return here after signing in.' : 'Sign-in is unavailable. Please try again later.'}</Text>
    </View>
  </Page>
}
