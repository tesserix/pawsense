import { listenEnabled } from './localSound'
import { countryName } from './profile'
import { MapPin, Stethoscope } from 'lucide-react-native'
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
    <View style={d.circle}><Icon size={16} color={soft} /></View>
    <View style={d.line}><Text style={d.text}>{label}</Text><ChevronRight size={15} color={soft} /></View>
  </Pressable>
}

function Tile({ icon: Icon, label, onPress }: { icon: LucideIcon, label: string, onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [d.tile, pressed && { opacity: 0.7 }]}>
    <Icon color={ink} size={18} /><Text style={s.label}>{label}</Text>
  </Pressable>
}

export default function Dashboard({ pending, username, provider, pets, pet, select, edit, add, record, exit, community, feed, observe, care }: {
  care?: (mode:'vets'|'chat') => void
  pending: { add: boolean, edit: boolean }, username: string, provider: string, pets: Pet[], pet: Pet, select: (p: Pet) => void, edit: () => void,
  add: () => void, record: () => void, exit: () => void, observe: () => void, community?: () => void, feed?: ReactNode
}) {
  const [tab, switchTab] = useState<typeof tabs[number] | 'Story'>(feed ? 'Home' : 'Profile')
  const inset = useSafeAreaInsets()
  const name = pet.name
  const theme = colors[pet.color ?? 'rose']
  const help = care && <View style={d.tiles}>
    <Tile label="Vet AI" icon={Stethoscope} onPress={() => care('chat')} />
    <Tile label="Vets near me" icon={MapPin} onPress={() => care('vets')} />
  </View>
  const speciesLabel = (value: string) => value[0].toUpperCase() + value.slice(1)
  const about = [speciesLabel(pet.species), pet.breed].filter(Boolean).join(' · ')
  const card = <Pressable accessibilityRole="button" accessibilityLabel={'Record ' + name} onPress={record}
    style={[d.card, { backgroundColor: theme }]}>
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={{ fontFamily: 'Geist-Bold', fontSize: 15, color: ink }}>Record {name}</Text>
      <Text style={[s.hint, { fontSize: 13 }]}>{listenEnabled && pet.species === 'dog' ? 'Listen for barks on this device.' : 'Capture a 5–30 second sound.'}</Text>
    </View>
    <Mic size={19} color={c.coral.pressed} />
  </Pressable>
  const petList = <View accessibilityRole="radiogroup">
    {pets.map(p => <Pressable key={p.id} accessibilityLabel={p.name} accessibilityRole="radio"
      accessibilityState={{ checked: p.id === pet.id }} style={d.list} onPress={() => select(p)}>
      <Portrait pet={p} size={36} />
      <View style={d.line}>
        <View style={{ flex: 1, paddingVertical: 9 }}>
          <Text style={d.text}>{p.name}</Text>
          <Text style={s.hint}>{[speciesLabel(p.species), p.breed, p.characteristics].filter(Boolean).join(' · ')}</Text>
        </View>
        {pet.id === p.id ? <Check size={18} color={c.coral.pressed} /> : <ChevronRight size={15} color={soft} />}
      </View>
    </Pressable>)}
  </View>
  const tiles = <View style={d.tiles}>
    <Tile label={pending.add ? 'Resume draft' : 'Add pet'} icon={Plus} onPress={add} />
    <Tile label={pending.edit ? 'Resume edits' : 'Edit pet'} icon={PencilLine} onPress={edit} />
    <Tile label="Pet story" icon={Heart} onPress={() => switchTab('Story')} />
  </View>
  return <SafeAreaView edges={['top','left','right']} style={s.page}>
    <ScrollView keyboardShouldPersistTaps="handled" key={tab} contentContainerStyle={{ paddingBottom: inset.bottom + 74 }}>
      {tab === 'Home' && feed ? feed : tab === 'Profile' ? <>
        <View style={d.header}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={d.display}>@{username}</Text>
            <Text style={[s.hint, { fontSize: 13 }]}>{provider === 'Google' ? 'Google' : 'Apple'} account · {pets.length} {pets.length === 1 ? 'pet' : 'pets'}</Text>
          </View>
          <View style={d.avatar}><Text style={s.heading}>{Array.from(username)[0]?.toUpperCase()}</Text></View>
        </View>
        {tiles}
        {help}
        {card}
        <Text style={d.section}>My pets</Text>{petList}
        <Row icon={Video} label="Body language" onPress={observe} />
        {community && <Row icon={Users} label="Community" onPress={community} />}
        <Text style={d.section}>Account</Text>
        <Row icon={ShieldCheck} label="Privacy" onPress={() => Alert.alert('Privacy',
          (feed ? 'Demo profiles stay in memory until the app reloads. ' : 'Your account stores your username and pet profiles. ') +
          'Profile photos stay on this device. Body language sends six stills after consent. Vet AI sends your answers and any attached photo. Clinic search uses Google Places and foreground location or a typed area. Sound recordings stay on this device and are discarded after use.')} />
        <Row icon={LogOut} label="Sign out" onPress={exit} />
      </> : tab === 'Pets' ? <>
        <Text style={[d.display, { margin: 16 }]}>My pets</Text>
        {help}
        {petList}
        <View style={{ height: 20 }} />{tiles}{card}
      </> : <>
        <View style={[d.story, { backgroundColor: theme }]}>
          <Portrait pet={pet} size={84} />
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
          <Icon size={18} color={active ? c.coral.DEFAULT : soft} />
          {active && <Text style={{ fontFamily: 'Inter-SemiBold', fontSize: 13, color: c.coral.pressed }}>{label}</Text>}
        </Pressable>
      })}
    </View>
  </SafeAreaView>
}

const d = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingBottom: 14 },
  display: { fontFamily: 'Geist-Bold', fontSize: 24, letterSpacing: -0.6, color: ink },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: c.coral.tint, justifyContent: 'center', alignItems: 'center' },
  tiles: { flexDirection: 'row', gap: 12, paddingHorizontal: 16 },
  tile: { flex: 1, minHeight: 62, borderRadius: 12, backgroundColor: c.surface.soft, gap: 5, alignItems: 'center', justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, gap: 12, marginTop: 12, padding: 12, borderRadius: 12 },
  section: { marginHorizontal: 16, marginTop: 18, marginBottom: 5, fontFamily: 'Inter-SemiBold', fontSize: 13, color: soft },
  list: { paddingLeft: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface.soft },
  line: { flex: 1, minHeight: 48, paddingRight: 16, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.hairline },
  text: { flexShrink: 1, flexGrow: 1, fontFamily: 'Inter', fontSize: 15, color: ink },
  story: { margin: 16, padding: 14, gap: 6, alignItems: 'center', borderRadius: 16 },
  detail: { marginHorizontal: 16, fontFamily: 'Inter', fontSize: 15, color: ink },
  dock: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', height: 54, paddingHorizontal: 6,
    borderRadius: 27, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline, backgroundColor: c.canvas,
    shadowColor: '#000', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 4 }, shadowRadius: 16, elevation: 5 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, gap: 6 },
  active: { flex: 1.65, borderRadius: 22, backgroundColor: c.coral.tint },
})
