import type { Pet } from './Pet'

type Listing = Pick<Pet, 'id' | 'name' | 'breed' | 'species' | 'color' | 'characteristics'> & {
  owner: string
  price?: number
}

export type Draft = { kind: 'Photo' | 'Tip' | 'Blog', title?: string, text: string, image?: string }
type Post = Draft & { id: number, author: Listing, created: number,
  replies: { author: Listing, text: string }[] }

type Connection = {
  id: number
  from: Listing
  to: Listing
  amount?: number
  status: 'pending' | 'accepted' | 'declined'
  notes: { owner: string, text: string }[]
}

export function dollars(value: number) {
  return Number.isSafeInteger(value) && value > 0 && value <= 999999
}

// Development fixture only. Production must derive ownership from the authenticated API.
export class Community {
  private listings = new Map<string, Listing>()
  private connections = new Map<number, Connection>()
  private next = 1
  private posts = new Map<number, Post>()

  private friends(source: string, target: string) {
    return [...this.connections.values()].some(link => !link.amount && link.status === 'accepted' &&
      ((link.from.id === source && link.to.id === target) || (link.to.id === source && link.from.id === target)))
  }

  post(owner: string, source: string, draft: Draft) {
    const author = this.mine(owner, source)
    if (!author) throw Error('Share your pet profile first.')
    const text = draft.text.trim()
    const title = draft.title?.trim()
    if (draft.kind === 'Photo' && !draft.image) throw Error('Choose a photo.')
    if (draft.kind === 'Blog' && !title) throw Error('Add a title.')
    if (!text && !draft.image) throw Error('Write something to share.')
    if (text.length > 8000 || (title?.length ?? 0) > 100) throw Error('Post is too long.')
    const id = this.next++
    this.posts.set(id, { ...draft, id, author, text, title, created: Date.now(), replies: [] })
    return id
  }

  feed(owner: string, source: string) {
    if (!this.mine(owner, source)) return []
    return [...this.posts.values()].reverse().filter(post =>
      post.author.id === source || this.friends(source, post.author.id))
  }

  reply(owner: string, source: string, id: number, text: string) {
    const author = this.mine(owner, source)
    const post = this.feed(owner, source).find(item => item.id === id)
    if (!author || !post || !text.trim() || text.length > 500) throw Error('Cannot send reply.')
    post.replies.push({ author, text: text.trim() })
  }

  share(owner: string, id: number) {
    const post = this.posts.get(id)
    if (post?.author.owner !== owner) throw Error('Only the author can share this post.')
    return post
  }

  removePost(owner: string, id: number) {
    this.share(owner, id)
    this.posts.delete(id)
  }

  publish(owner: string, pet: Pet, price?: number) {
    const old = this.listings.get(pet.id)
    if (old && old.owner !== owner) throw Error('This profile belongs to another account.')
    if (price !== undefined && !dollars(price)) throw Error('Enter an asking price in whole Australian dollars.')
    const { id, name, species, breed, color, characteristics } = pet
    this.listings.set(id, { owner, id, name, species, breed, color, characteristics, price })
    for (const link of this.connections.values()) {
      if (link.to.id === id && link.amount && old?.price !== price && link.status === 'pending') {
        link.status = 'declined'
      }
    }
  }

  mine(owner: string, id: string) {
    const pet = this.listings.get(id)
    return pet?.owner === owner ? pet : undefined
  }

  discover(owner: string) {
    return [...this.listings.values()].filter(p => p.owner !== owner)
  }

  inbox(owner: string) {
    return [...this.connections.values()].filter(c => c.from.owner === owner || c.to.owner === owner)
  }

  hide(owner: string, id: string) {
    if (!this.mine(owner, id)) throw Error('Profile unavailable.')
    this.listings.delete(id)
    for (const post of this.posts.values()) {
      if (post.author.id === id) this.posts.delete(post.id)
      else post.replies = post.replies.filter(reply => reply.author.id !== id)
    }
    for (const link of this.inbox(owner)) {
      if (link.from.id === id || link.to.id === id) this.connections.delete(link.id)
    }
  }

  send(owner: string, source: string, target: string, amount?: number) {
    const from = this.mine(owner, source)
    const to = this.listings.get(target)
    if (!from || !to || to.owner === owner) throw Error('Choose a shared pet from another account.')
    if (amount !== undefined && (!to.price || !dollars(amount))) throw Error('Enter a valid offer on an active listing.')
    for (const link of this.inbox(owner)) {
      if (link.status === 'declined' || Boolean(amount) !== Boolean(link.amount)) continue
      const pair = [link.from.id, link.to.id]
      if (pair.includes(source) && pair.includes(target)) throw Error('Already connected or waiting for a reply. Check Inbox.')
    }
    const id = this.next++
    this.connections.set(id, { id, from, to, amount, status: 'pending', notes: [] })
    return id
  }

  decide(owner: string, id: number, accept: boolean) {
    const link = this.connections.get(id)
    if (!link || link.to.owner !== owner || link.status !== 'pending') throw Error('Request unavailable.')
    link.status = accept ? 'accepted' : 'declined'
  }

  note(owner: string, id: number, text: string) {
    const link = this.inbox(owner).find(item => item.id === id)
    if (link?.status !== 'accepted' || !text.trim() || text.length > 500) throw Error('Cannot send this note.')
    link.notes.push({ owner, text: text.trim() })
  }

  disconnect(owner: string, id: number) {
    if (!this.inbox(owner).some(item => item.id === id)) throw Error('Connection unavailable.')
    this.connections.delete(id)
  }
}

export function demoCommunity() {
  const c = new Community()
  c.publish('sample-1', { id: 'luna', name: 'Luna', species: 'cat', breed: 'Ragdoll', color: 'lilac', characteristics: 'Gentle, Cuddly' }, 450)
  c.publish('sample-2', { id: 'milo', name: 'Milo', species: 'dog', breed: 'Beagle', color: 'honey', characteristics: 'Curious, Playful' })
  return c
}
