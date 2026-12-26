import Vets from './Vets'
import { useState } from 'react'
import { Image, Keyboard, Linking, Share, Text, TextInput, View } from 'react-native'
import { launchImageLibraryAsync } from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { File } from 'expo-file-system'
import { Button, Page, s } from './ui'
import { emergency, type Post } from './care'
import { emergencyAdvice } from './video'
import type { Pet } from './Pet'

type Reply = {
  note?: string, sources?: {source:string, url:string}[]
  urgency: 'emergency'|'same_day'|'appointment', prompt: string, question: string, photo: boolean,
  explanation: string, action: string, warning: string, discussion: string
}
type Turn = { question: string, prompt: string, text: string }
const reminder = 'AI guidance only. Confirm care and medication with your vet.'
const titles = { emergency:'Call an emergency vet now', same_day:'Contact a vet today', appointment:'Arrange a vet appointment' }

async function choosePhoto() {
  const pick = await launchImageLibraryAsync({mediaTypes:['images'], selectionLimit:1})
  if (pick.canceled) return
  const asset = pick.assets[0]
  const context = ImageManipulator.manipulate(asset.uri)
  try {
    context.resize(asset.width > asset.height ? {width:384} : {height:384})
    const image = await context.renderAsync()
    try {
      const file = await image.saveAsync({format:SaveFormat.JPEG,compress:0.65,base64:true})
      try {
        if (!file.base64 || file.base64.length > 110000 || Math.min(file.width,file.height) < 16) throw Error()
        return file.base64
      } finally { new File(file.uri).delete() }
    } finally { image.release() }
  } finally { context.release() }
}

export default function VetChat({ pet, back, post }: {pet: Pet, back: () => void, post: Post}) {
  const [turns, setTurns] = useState<Turn[]>([])
  const [answer, reply] = useState<Reply>()
  const [text, input] = useState('')
  const [photo, attach] = useState<string>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [urgent, flag] = useState(false)
  const [directory, find] = useState(false)
  const immediate = urgent || emergency(text) || answer?.urgency === 'emergency'
  const done = answer?.question === 'finish'
  const prompt = answer?.prompt || 'What have you noticed about ' + pet.name + '?'
  const summary = [pet.name, ...turns.flatMap(t => [t.prompt,t.text]), answer && titles[answer.urgency],
    answer?.explanation, answer?.action, answer?.warning, answer?.discussion, answer?.note,
    ...(answer?.sources?.map(item => item.source+' '+item.url) ?? []), reminder].filter(Boolean).join('\n\n')
  async function send() {
    if (!text.trim() || busy) return
    Keyboard.dismiss()
    const next = [...turns,{question:answer?.question ?? 'start',prompt,text:text.trim().replace(/[\u0000-\u001f\u007f]/g,' ')}]
    if (emergency(text)) { flag(true); attach(undefined); return }
    wait(true)
    fail('')
    try {
      const response = await post('pets/'+pet.id+'/vet-chat', {
        answers: next.map(({question,text}) => ({question,text})), photo, consent:true,
      })
      setTurns(next)
      reply(response)
      input('')
    } catch(e) {
      fail(e instanceof Error && e.message === 'limit' ? 'Chat limit reached. Contact a local vet for advice.' :
        'Could not assess this concern. Contact a vet if you’re unsure. Your message is still here.')
    } finally { wait(false) }
  }
  function reset() {
    setTurns([]); reply(undefined); flag(false); input(''); attach(undefined); fail('')
  }
  if (directory) return <Vets post={post} urgent={immediate} back={() => find(false)} />
  return <Page title="Vet AI" back={back} follow>
    <Text style={s.name}>{pet.name} · {pet.species}</Text>
    {!done && !urgent && <Text style={s.error}>{emergencyAdvice(pet.species)}</Text>}
    <Button label="Vets near me" variant="secondary" onPress={() => find(true)} />
    {turns.map((turn,index) => <View key={index} style={{gap:8}}>
      <Text style={s.copy}>{turn.prompt}</Text>
      <View style={{alignSelf:'flex-end',maxWidth:'90%',padding:12,backgroundColor:'#FFE8EC',borderRadius:14}}>
        <Text style={s.label}>{turn.text}</Text>
      </View>
    </View>)}
    {urgent ? <>
      <Text accessibilityRole="alert" style={s.heading}>Call an emergency vet now</Text>
      <Text style={s.copy}>These signs could be serious. Don’t wait for a photo or another reply. No new message was sent.</Text>
      <Button label="Find emergency vets" onPress={() => find(true)} />
    </> : <>
      {answer && (done || answer.urgency !== 'appointment') && <Text accessibilityRole="alert" style={s.heading}>{titles[answer.urgency]}</Text>}
      {done && answer ? <>
        {answer.urgency !== 'emergency' && <Text style={s.name}>What could explain the signs</Text>}
        <Text style={s.copy}>{answer.explanation}</Text>
        <Text style={s.name}>What to do next</Text>
        <Text style={s.copy}>{answer.action}</Text>
        {!!answer.warning && <Text style={s.copy}>{answer.warning}</Text>}
        {!!answer.discussion && <Text style={s.copy}>{answer.discussion}</Text>}
        <Text style={s.hint}>{reminder}</Text>
        <Button label={answer.urgency === 'emergency' ? 'Find emergency vets' : 'Find a vet'} onPress={() => find(true)} />
        <Button label="Share with your vet" variant="secondary" onPress={() => Share.share({ message:summary })} />
      </> : <>
        {answer && answer.urgency === 'same_day' && <Text style={s.copy}>{answer.action}</Text>}
        <Text style={s.name}>{prompt}</Text>
        <Text style={s.hint}>Send shares this chat, species and any attached photo with AI. Avoid personal details. Leaving clears the chat.</Text>
        <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
          <TextInput testID="vet-message" style={[s.input,{flex:1,minHeight:66,maxHeight:120,paddingTop:12}]} multiline
            accessibilityLabel="Message" value={text} returnKeyType="send" submitBehavior="blurAndSubmit" onSubmitEditing={send}
            placeholder="Describe the signs or say you’re unsure" maxLength={700} editable={!busy} onChangeText={input} />
          <Button label="Send" loading={busy} disabled={!text.trim()} onPress={send} />
        </View>
        {immediate && <Button label="Find emergency vets now" onPress={() => find(true)} />}
        {photo ? <View style={{flexDirection:'row',alignItems:'center'}}>
          <Image source={{uri:'data:image/jpeg;base64,'+photo}} style={{width:60,height:60,borderRadius:10}}/>
          <Button label="Remove photo" variant="ghost" disabled={busy} onPress={() => attach(undefined)}/>
        </View> : <Button label={answer?.photo ? 'A photo may help (optional)' : 'Add photo (optional)'} variant="ghost" disabled={busy}
          onPress={async () => {
            try { attach(await choosePhoto()) } catch { fail('Could not prepare the photo. You can continue without it.') }
          }}/>}
        {!!error && <Text style={s.error}>{error}</Text>}
      </>}
    </>}
    {!urgent && answer?.sources?.length ? <View style={{gap:6,padding:12,borderRadius:12,backgroundColor:'#F5F6F7'}}>
      <Text style={s.name}>Veterinary references</Text>
      {done && <Text style={s.copy}>{answer.note}</Text>}
      {answer.sources.map(item => <Text key={item.url} accessibilityRole="link"
        style={[s.hint,{textDecorationLine:'underline',paddingVertical:6}]}
        onPress={() => { if (item.url.startsWith('https://')) Linking.openURL(item.url).catch(() => fail('Unable to open reference.')) }}>
        {item.source}
      </Text>)}
    </View> : null}
    {(urgent || done) && <Button label="Start over" variant="ghost" onPress={reset} />}
  </Page>
}
