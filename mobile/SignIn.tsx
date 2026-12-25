import { exchangeCodeAsync, useAuthRequest } from 'expo-auth-session'
import { useState } from 'react'
import { Pressable, Text } from 'react-native'

const host = process.env.EXPO_PUBLIC_COGNITO_DOMAIN
const discovery = { authorizationEndpoint: host + '/oauth2/authorize', tokenEndpoint: host + '/oauth2/token' }
const clientId = process.env.EXPO_PUBLIC_CLIENT_ID!
const redirectUri = 'pawsense://callback'

export default function SignIn({ enter }: { enter: (token: string) => void }) {
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [request, , prompt] = useAuthRequest({ clientId, redirectUri, scopes: ['openid'], usePKCE: true }, discovery)
  async function login() {
    if (!request?.codeVerifier || busy) return
    setBusy(true)
    setError(false)
    try {
      const result = await prompt()
      if (result.type === 'cancel' || result.type === 'dismiss') return
      if (result.type !== 'success') throw Error()
      const response = await exchangeCodeAsync({
        clientId, redirectUri, code: result.params.code, extraParams: { code_verifier: request.codeVerifier },
      }, discovery)
      enter(response.accessToken)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return <>
    <Pressable disabled={busy || !request} accessibilityRole="button" onPress={login}
      style={{ padding: 18, backgroundColor: '#222222', borderRadius: 12 }}>
      <Text style={{ color: 'white', textAlign: 'center', fontWeight: '600' }}>{busy ? 'Signing in…' : 'Sign in'}</Text>
    </Pressable>
    {error && <Text>Sign-in failed. Please try again.</Text>}
  </>
}
