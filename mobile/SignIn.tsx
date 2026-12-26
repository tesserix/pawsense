import { appleAvailable, useDemoAccounts, welcomeWidth } from './mode'
import { exchangeCodeAsync, useAuthRequest } from 'expo-auth-session'
import { useState } from 'react'
import { ActivityIndicator, Image, Pressable, Text, useWindowDimensions, View } from 'react-native'
import { ProviderMark } from './ProviderMark'
import { Page, s } from './ui'
import { customerColors as c } from './theme'

export type Provider = 'Google' | 'SignInWithApple'
export type Session = { provider: Provider, owner: string, token?: string }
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
    if (demoMode) return enter({ provider, owner: 'demo-' + provider })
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
      const identity = await fetch(host + '/oauth2/userInfo', {
        headers: { Authorization: 'Bearer ' + response.accessToken },
        signal: AbortSignal.timeout(10000),
      })
      if (!identity.ok) throw Error()
      const { sub } = await identity.json()
      if (typeof sub !== 'string' || !/^[0-9a-f-]{36}$/i.test(sub)) throw Error()
      enter({ provider, owner: sub, token: response.accessToken })
    } catch {
      setError(true)
    } finally {
      setPending()
    }
  }
  const apple = provider === 'SignInWithApple'
  const unavailable = apple && !appleAvailable(demoMode, process.env.EXPO_PUBLIC_APPLE_ENABLED)
  const disabled = unavailable || !!pending || (!demoMode && (!configured || !request))
  return <View style={{ alignItems: 'center', gap: 8 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={apple ? 'Continue with Apple' : 'Continue with Google'}
      accessibilityState={{ disabled, busy: pending === provider }} disabled={disabled} onPress={login}
      style={({ pressed }) => ({
        width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center',
        backgroundColor: apple ? '#000' : c.canvas, borderWidth: 1, borderColor: apple ? '#000' : '#DADCE0',
        opacity: pressed ? 0.7 : 1,
      })}>
      {pending === provider ? <ActivityIndicator color={apple ? c.canvas : c.charcoal.DEFAULT} /> : <ProviderMark apple={apple} />}
    </Pressable>
    <Text style={s.hint}>{unavailable ? 'Apple · Soon' : apple ? 'Apple' : 'Google'}</Text>
    {error && <Text style={s.error}>Try again</Text>}
  </View>
}

export default function SignIn({ enter }: { enter: (session: Session) => void }) {
  const [pending, setPending] = useState<Provider>()
  const { width, height, fontScale } = useWindowDimensions()
  const portraitWidth = welcomeWidth(width, height, fontScale)
  return <Page>
    <View style={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 16 }}>
      <Image source={require('./assets/welcome-pets.png')} resizeMode="contain" accessible={false}
        style={{ width: portraitWidth, height: portraitWidth / 1.5, marginBottom: 20 }} />
      <Text accessibilityRole="header" style={[s.display, { textAlign: 'center', fontSize: 30 }]}>PawSense</Text>
      <Text style={[s.copy, { textAlign: 'center', maxWidth: 288, marginTop: 8, fontSize: 15, lineHeight: 22 }]}>Create a profile for each pet and spot body language cues in short videos.</Text>
      <View style={{ flexDirection: 'row', gap: 28, marginTop: 28 }}>
        {(['Google', 'SignInWithApple'] as const).map(provider =>
          <ProviderButton key={provider} {...{ provider, enter, pending, setPending }} />)}
      </View>
      {demoMode && <Text style={s.hint}>Local test · Demo accounts only</Text>}
      {!demoMode && !configured && <Text style={s.error}>Sign-in is unavailable. Please try again later.</Text>}
    </View>
  </Page>
}
