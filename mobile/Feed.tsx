import { useState } from 'react'
import { Alert, Image, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native'
import { BookOpen, Camera, Lightbulb, MessageCircle, Share2, Trash2, Users } from 'lucide-react-native'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { launchImageLibraryAsync } from 'expo-image-picker'
import * as Sharing from 'expo-sharing'
import { type Community, type Draft } from './community'
import { type Pet, Portrait } from './Pet'
import { customerColors as c } from './theme'
import { Button, Field, s } from './ui'

async function external(data: Community, owner: string, id: number, image: boolean) {
  try {
    const post = data.share(owner, id)
    if (image && post.image) {
      if (!(await Sharing.isAvailableAsync())) throw Error()
      await Sharing.shareAsync(post.image, { mimeType: 'image/jpeg', UTI: 'public.jpeg' })
    } else {
      const message = [post.title, post.text, '— ' + post.author.name + ' on PawSense'].filter(Boolean).join('\n\n')
      await Share.share({ message })
    }
  } catch { Alert.alert('Sharing unavailable', 'Check that you have a compatible app installed.') }
}

export default function Feed({ data, owner, pet, pets, select, community }: {
  data: Community, owner: string, pet: Pet, pets: Pet[], select: (pet: Pet) => void, community: () => void
}) {
  const [draft, compose] = useState<Draft>()
  const [busy, wait] = useState(false)
  const [reply, respond] = useState<number>()
  const [message, type] = useState('')
  const [, refresh] = useState(0)
  const shared = data.mine(owner, pet.id)
  const posts = data.feed(owner, pet.id)
  const kinds = ['Photo','Tip','Blog'] as const

  async function photo() {
    wait(true)
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 })
      if (result.canceled) return
      const asset = result.assets[0]
      const ctx = ImageManipulator.manipulate(asset.uri)
      if (Math.max(asset.width, asset.height) > 1440) ctx.resize(asset.width > asset.height ? { width: 1440 } : { height: 1440 })
      const file = await (await ctx.renderAsync()).saveAsync({ compress: 0.82, format: SaveFormat.JPEG })
      compose(current => current && { ...current, image: file.uri })
    } catch { Alert.alert('Could not open photo', 'Please choose another image.') }
    finally { wait(false) }
  }

  function publish() {
    if (!draft) return
    try {
      data.post(owner, pet.id, draft)
      compose(undefined)
    } catch (error) { Alert.alert('Check your post', error instanceof Error ? error.message : 'Try again.') }
  }

  return <View style={{ gap: 16, padding: 16 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text accessibilityRole="header" style={[s.display, { fontSize: 26 }]}>PawSense</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Find friends" onPress={community} style={s.back}>
        <Users size={21} color={c.charcoal.DEFAULT} />
      </Pressable>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
      {pets.map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: item.id === pet.id }}
        accessibilityLabel={item.name} disabled={!!draft} onPress={() => select(item)} style={{ alignItems: 'center', gap: 4 }}>
        <View style={{ borderWidth: 2, padding: 2, borderRadius: 32, borderColor: item.id === pet.id ? c.coral.DEFAULT : c.hairline }}>
          <Portrait pet={item} size={48} />
        </View>
        <Text numberOfLines={1} style={[s.label, { maxWidth: 96 }]}>{item.name}</Text>
      </Pressable>)}
    </ScrollView>
    <Text style={s.heading}>{pet.name}’s feed</Text>
    {!shared ? <View style={{ backgroundColor: c.coral.tint, padding: 16, gap: 12, borderRadius: 12 }}>
      <Text style={s.name}>Start with friends</Text>
      <Text style={s.copy}>Share {pet.name}’s name, illustration, breed and personality in local discovery. Photos and posts stay private until you post to accepted friends.</Text>
      <Button label="Join friends feed" onPress={() => { data.publish(owner, pet); refresh(i => i + 1) }} />
    </View> : !draft ? <View style={{ flexDirection: 'row', gap: 8 }}>
      {kinds.map((kind, index) => {
        const Icon = [Camera, Lightbulb, BookOpen][index]
        return <Pressable key={kind} accessibilityRole="button" accessibilityLabel={kind} onPress={() => compose({ kind, text: '' })}
          style={{ flex: 1, minHeight: 60, borderRadius: 12, gap: 6, backgroundColor: c.surface.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon color={c.charcoal.DEFAULT} size={18} /><Text style={s.label}>{kind}</Text>
        </Pressable>
      })}
    </View> : <View style={{ gap: 12 }}>
      <Text style={s.label}>{draft.kind} · {pet.name}’s friends only</Text>
      {draft.kind === 'Blog' && <Field label="Title" placeholder="Give your story a title" value={draft.title ?? ''}
        change={title => compose({ ...draft, title })} limit={100} />}
      {draft.image && <Image source={{ uri: draft.image }} style={{ height: 180, borderRadius: 12 }} />}
      <TextInput accessibilityLabel="Post text" testID="post-text" multiline maxLength={draft.kind === 'Blog' ? 8000 : 600}
        style={[s.input, { minHeight: 112, paddingTop: 12, textAlignVertical: 'top' }]} value={draft.text}
        onChangeText={text => compose({ ...draft, text })} placeholder={draft.kind === 'Tip' ? 'What worked for your pet?' : 'Tell your friends about today…'} />
      <Button variant="secondary" label={draft.image ? 'Change photo' : 'Choose photo'} loading={busy} onPress={photo} />
      <Button label="Post to friends" onPress={publish} disabled={busy} />
      <Button label="Cancel" variant="ghost" onPress={() => compose(undefined)} />
    </View>}
    {shared && !posts.length && !draft && <>
      <Text style={s.copy}>Share a moment from today or meet other pets. Only accepted friends can read your posts.</Text>
      <Button label="Find pet friends" variant="secondary" onPress={community} />
    </>}
    {posts.map(post => <View key={post.id} style={{ gap: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.hairline }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Portrait pet={post.author} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{post.author.name}</Text>
          <Text style={s.hint}>{post.kind} · {new Date(post.created).toLocaleDateString()} · Friends</Text>
        </View>
        {post.author.owner === owner && <Pressable accessibilityLabel="Delete post" accessibilityRole="button" style={s.back}
          onPress={() => Alert.alert('Delete this post?', 'The post and replies will disappear from the feed.', [
            { text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { data.removePost(owner, post.id); refresh(i => i + 1) } },
          ])}><Trash2 size={17} color={c.charcoal.soft} /></Pressable>}
      </View>
      {!!post.title && <Text style={s.heading}>{post.title}</Text>}
      {post.image && <Image accessibilityLabel={'Photo from ' + post.author.name} source={{ uri: post.image }} style={{ aspectRatio: 1, borderRadius: 12 }} />}
      {!!post.text && <Text selectable style={[s.copy, { color: c.charcoal.DEFAULT }]}>{post.text}</Text>}
      {post.replies.map((item, i) => <Text key={i} style={s.copy}><Text style={s.name}>{item.author.name}  </Text>{item.text}</Text>)}
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Pressable accessibilityRole="button" onPress={() => { respond(post.id); type('') }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
          <MessageCircle color={c.charcoal.soft} size={17} /><Text style={s.label}>Reply</Text>
        </Pressable>
        {post.author.owner === owner && <Pressable accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
          onPress={() => Alert.alert('Share outside PawSense?', 'Anyone with the shared copy may pass it on. Only your content is included.', [
            ...(post.image ? [{ text: 'Share photo', onPress: () => external(data, owner, post.id, true) }] : []),
            ...(post.text ? [{ text: 'Share text', onPress: () => external(data, owner, post.id, false) }] : []),
            { text: 'Cancel', style: 'cancel' },
          ])}><Share2 color={c.charcoal.soft} size={17} /><Text style={s.label}>Share</Text>
        </Pressable>}
      </View>
      {reply === post.id && <>
        <Field label="Reply" value={message} change={type} placeholder="Add a suggestion" limit={500} />
        <Button label="Send reply" disabled={!message.trim()} onPress={() => { data.reply(owner, pet.id, post.id, message); respond(undefined) }} />
      </>}
    </View>)}
    <Text style={s.hint}>Local demo · Posts reset when the app reloads. Tips are owner experiences, not veterinary advice.</Text>
  </View>
}
