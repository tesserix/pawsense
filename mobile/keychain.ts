import * as SecureStore from 'expo-secure-store'
import { refreshAsync, TokenError, type TokenResponse } from 'expo-auth-session'
import { sessionManager, Expired, type Grant } from './session'

const host = process.env.EXPO_PUBLIC_COGNITO_DOMAIN
const clientId = process.env.EXPO_PUBLIC_CLIENT_ID
const key = 'pawsense.session.v1.' + clientId
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }

export async function verifiedAccess(response: TokenResponse) {
  if (!host?.startsWith('https://') || !response.accessToken) throw new Expired()
  const identity = await fetch(host + '/oauth2/userInfo', {
    headers: { Authorization: 'Bearer ' + response.accessToken },
    signal: AbortSignal.timeout(10000),
  })
  if (identity.status === 401) throw new Expired()
  if (!identity.ok) throw Error()
  const { sub } = await identity.json()
  if (typeof sub !== 'string' || !/^[0-9a-f-]{36}$/i.test(sub)) throw new Expired()
  return {
    owner: sub, token: response.accessToken, refresh: response.refreshToken,
    expires: Date.now() + (response.expiresIn ?? 1800) * 1000,
  }
}

export const sessions = sessionManager({
  async read() {
    const raw = await SecureStore.getItemAsync(key, options)
    if (!raw) return
    return JSON.parse(raw) as Grant
  },
  save: grant => SecureStore.setItemAsync(key, JSON.stringify(grant), options),
  clear: () => SecureStore.deleteItemAsync(key, options),
}, async grant => {
  if (!clientId || !host?.startsWith('https://')) throw Error()
  try {
    const response = await refreshAsync({ clientId, refreshToken: grant.refresh },
      { tokenEndpoint: host + '/oauth2/token' })
    return await verifiedAccess(response)
  } catch (error) {
    if (error instanceof TokenError && error.params.error === 'invalid_grant') throw new Expired()
    throw error
  }
})
