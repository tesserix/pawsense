export type Provider = 'Google' | 'SignInWithApple'
export type Grant = { owner: string, refresh: string, provider: Provider }
type Access = { owner: string, token: string, expires: number, refresh?: string }
type Active = Omit<Access, 'refresh'> & { provider: Provider }
type Vault = {
  read: () => Promise<Grant | undefined>
  save: (grant: Grant) => Promise<void>
  clear: () => Promise<void>
}

export class Expired extends Error {}

export function sessionManager(vault: Vault, renew: (grant: Grant) => Promise<Access>) {
  let generation = 0
  let pending: Promise<Active | undefined> | undefined
  let current: Active | undefined

  async function logout() {
    generation++
    current = undefined
    pending = undefined
    await vault.clear()
  }

  async function login(provider: Provider, access: Access) {
    const version = ++generation
    const { owner, token, expires, refresh } = access
    if (refresh) await vault.save({ owner, provider, refresh })
    else await vault.clear()
    if (version !== generation) throw new Expired()
    current = { owner, provider, token, expires }
    return current
  }

  async function resume(version: number) {
    const grant = await vault.read()
    if (!grant || version !== generation) return
    try {
      const access = await renew(grant)
      if (version !== generation) return
      if (grant.owner !== access.owner) throw new Expired()
      if (access.refresh && access.refresh !== grant.refresh) {
        await vault.save({ ...grant, refresh: access.refresh })
      }
      if (version !== generation) return
      current = { provider: grant.provider, owner: grant.owner, token: access.token, expires: access.expires }
      return current
    } catch (error) {
      if (version !== generation) return
      if (!(error instanceof Expired)) throw error
      await logout()
    }
  }

  function restore() {
    if (!pending) {
      const version = generation
      pending = resume(version).finally(() => {
        if (generation === version) pending = undefined
      })
    }
    return pending
  }

  async function bearer(owner: string, force = false) {
    if (!current || current.owner !== owner) throw new Expired()
    if (!force && current.expires > Date.now() + 60000) return current.token
    const next = await restore()
    if (!next || next.owner !== owner) throw new Expired()
    return next.token
  }

  return { login, logout, restore, bearer }
}
