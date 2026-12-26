import { countryName } from './profile'
import { useState, type ReactNode } from 'react'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, ChevronRight, Heart, Users, Video, House, LogOut, Mic, PawPrint, PencilLine, Plus, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react-native'
import { customerColors as c } from './theme'
import { colors, Portrait, type Pet } from './Pet'
import { s } from './ui'

const ink = c.charcoal.DEFAULT
const soft = c.charcoal.soft
const tabs = ['Home','Pets','Record','Community','Profile'] as const
const icons = [House, PawPrint, Mic, Users, UserRound]

function Row({ icon: Icon, label, onPress }: { icon: LucideIcon, label: string, onPress: () => void }) {
  return <Pressable accessibilityRole="button" style={d.list} onPress={onPress}>
    <View style={d.circle}><Icon size={18} color={soft} /></View>
    <View style={d.line}><Text style={d.text}>{label}</Text><ChevronRight size={17} color={soft} /></View>
  </Pressable>
}

function Tile({ icon: Icon, label, onPress }: { icon: LucideIcon, label: string, onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [d.tile, pressed && { opacity: 0.7 }]}>
    <Icon color={ink} size={21} /><Text style={s.label}>{label}</Text>
  </Pressable>
}

export default function Dashboard({ pending, username, provider, pets, pet, select, edit, add, record, exit, account, community, feed, observe }: {
  pending: { add: boolean, edit: boolean, account: boolean }, username: string, provider: string, pets: Pet[], pet: Pet, select: (p: Pet) => void, edit: () => void,
  add: () => void, record: () => void, exit: () => void, account: () => void, observe: () => void, community?: () => void, feed?: ReactNode
}) {
  const [tab, switchTab] = useState<typeof tabs[number] | 'Story'>(feed ? 'Home' : 'Profile')
  const inset = useSafeAreaInsets()
  const name = pet.name
  const theme = colors[pet.color ?? 'rose']
  const about = [pet.species === 'dog' ? 'Dog' : 'Cat', pet.breed].filter(Boolean).join(' · ')
  const card = <Pressable accessibilityRole="button" accessibilityLabel={'Record ' + name} onPress={record}
    style={[d.card, { backgroundColor: theme }]}>
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={{ fontFamily: 'Geist-Bold', fontSize: 17, color: ink }}>Record {name}</Text>
      <Text style={[s.hint, { fontSize: 14 }]}>Capture a 5–30 second sound.</Text>
    </View>
    <Mic size={24} color={c.coral.pressed} />
  </Pressable>
  const petList = <View accessibilityRole="radiogroup">
    {pets.map(p => <Pressable key={p.id} accessibilityLabel={p.name} accessibilityRole="radio"
      accessibilityState={{ checked: p.id === pet.id }} style={d.list} onPress={() => select(p)}>
      <Portrait pet={p} size={36} />
      <View style={d.line}>
        <View style={{ flex: 1, paddingVertical: 9 }}>
          <Text style={d.text}>{p.name}</Text>
          <Text style={s.hint}>{[p.species === 'dog' ? 'Dog' : 'Cat', p.breed, p.characteristics].filter(Boolean).join(' · ')}</Text>
        </View>
        {pet.id === p.id ? <Check size={18} color={c.coral.pressed} /> : <ChevronRight size={17} color={soft} />}
      </View>
    </Pressable>)}
  </View>
  const tiles = <View style={d.tiles}>
    <Tile label={pending.add ? 'Resume draft' : 'Add pet'} icon={Plus} onPress={add} />
    <Tile label={pending.edit ? 'Resume edits' : 'Edit pet'} icon={PencilLine} onPress={edit} />
    <Tile label="Pet story" icon={Heart} onPress={() => switchTab('Story')} />
  </View>
  return <SafeAreaView edges={['top','left','right']} style={s.page}>
    <ScrollView keyboardShouldPersistTaps="handled" key={tab} contentContainerStyle={{ paddingBottom: inset.bottom + 96 }}>
      {tab === 'Home' && feed ? feed : tab === 'Profile' ? <>
        <Pressable accessibilityRole="button" onPress={account} style={d.header}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={d.display}>@{username}</Text>
            <Text style={[s.hint, { fontSize: 14 }]}>{provider === 'Google' ? 'Google' : 'Apple'} account · {pets.length} {pets.length === 1 ? 'pet' : 'pets'}</Text>
          </View>
          <View style={d.avatar}><Text style={s.heading}>{Array.from(username)[0]?.toUpperCase()}</Text></View>
          <ChevronRight size={19} color={soft} />
        </Pressable>
        {tiles}
        {card}
        <Text style={d.section}>My pets</Text>{petList}
        <Row icon={Video} label="Body language" onPress={observe} />
        {community && <Row icon={Users} label="Community" onPress={community} />}
        <Text style={d.section}>Account</Text>
        <Row icon={UserRound} label={pending.account ? 'Resume username draft' : 'Edit account'} onPress={account} />
        <Row icon={ShieldCheck} label="Privacy" onPress={() => Alert.alert('Privacy',
          (feed ? 'Demo profiles stay in memory until the app reloads. ' : 'Your account stores your username and pet profiles. ') +
          'Profile photos stay on this device. Body language analysis sends six stills only after consent. The microphone test discards the clip after recording. No training or sound analysis is enabled.')} />
        <Row icon={LogOut} label="Sign out" onPress={exit} />
      </> : tab === 'Pets' ? <>
        <Text style={[d.display, { margin: 16 }]}>My pets</Text>
        {petList}
        <View style={{ height: 20 }} />{tiles}{card}
      </> : <>
        <View style={[d.story, { backgroundColor: theme }]}>
          <Portrait pet={pet} size={112} />
          <Text style={d.display}>{name}</Text>
          <Text style={s.label}>{about}</Text>
        </View>
        {!!pet.country && <><Text style={d.section}>From</Text><Text style={d.detail}>{[pet.region, countryName(pet.country)].filter(Boolean).join(', ')}</Text></>}
        {pet.birth_date && <><Text style={d.section}>Birthday</Text><Text style={d.detail}>{pet.birth_date.split('-').reverse().join('/')}</Text></>}
        {!!pet.characteristics && <><Text style={d.section}>Personality</Text><Text style={d.detail}>{pet.characteristics}</Text></>}
        {!!pet.favorite && <><Text style={d.section}>Favorite things</Text><Text style={d.detail}>{pet.favorite}</Text></>}
        <Row icon={Video} label="Body language" onPress={observe} />
        <Row icon={PencilLine} label={pending.edit ? 'Resume profile edits' : 'Edit profile'} onPress={edit} />
        {card}
        <Text style={d.section}>My pets</Text>{petList}
      </>}
    </ScrollView>
    <View style={[d.dock, { bottom: inset.bottom + 4 }]}>
      {tabs.map((label, i) => {
        if (label === 'Community' && !community) return null
        const Icon = icons[i]
        const active = tab === label || (tab === 'Story' && label === 'Pets')
        return <Pressable key={label} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active }}
          style={[d.tab, active && d.active]} onPress={() => label === 'Record' ? record() : label === 'Community' ? community?.() : switchTab(label)}>
          <Icon size={active ? 19 : 21} color={active ? c.coral.DEFAULT : soft} />
          {active && <Text style={{ fontFamily: 'Inter-SemiBold', fontSize: 13, color: c.coral.pressed }}>{label}</Text>}
        </Pressable>
      })}
    </View>
  </SafeAreaView>
}

const d = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingBottom: 20 },
  display: { fontFamily: 'Geist-Bold', fontSize: 30, letterSpacing: -0.6, color: ink },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.coral.tint, justifyContent: 'center', alignItems: 'center' },
  tiles: { flexDirection: 'row', gap: 12, paddingHorizontal: 16 },
  tile: { flex: 1, minHeight: 84, borderRadius: 12, backgroundColor: c.surface.soft, gap: 8, alignItems: 'center', justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, gap: 12, marginTop: 16, padding: 16, borderRadius: 12 },
  section: { marginHorizontal: 16, marginTop: 24, marginBottom: 5, fontFamily: 'Inter-SemiBold', fontSize: 13, color: soft },
  list: { paddingLeft: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface.soft },
  line: { flex: 1, minHeight: 54, paddingRight: 16, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.hairline },
  text: { flexShrink: 1, flexGrow: 1, fontFamily: 'Inter', fontSize: 16, color: ink },
  story: { margin: 16, padding: 20, gap: 8, alignItems: 'center', borderRadius: 16 },
  detail: { marginHorizontal: 16, fontFamily: 'Inter', fontSize: 16, color: ink },
  dock: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', height: 64, paddingHorizontal: 8,
    borderRadius: 32, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline, backgroundColor: c.canvas,
    shadowColor: '#000', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 4 }, shadowRadius: 16, elevation: 5 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, gap: 6 },
  active: { flex: 1.65, borderRadius: 22, backgroundColor: c.coral.tint },
})
