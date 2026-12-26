import { useEffect, useRef, useState } from 'react'
import { Alert, Linking, Text, View } from 'react-native'
import * as Location from 'expo-location'
import { Navigation, Phone, LocateFixed } from 'lucide-react-native'
import { Button, Field, Page, s } from './ui'
import { nearest, routeUrl, type Point, type Post } from './care'

function open(url: string) {
  Linking.openURL(url).catch(() => Alert.alert('Unable to open this link', 'Use the address or phone number shown.'))
}

export default function Vets({ back, post, urgent = false }: { back: () => void, post: Post, urgent?: boolean }) {
  const [area, type] = useState('')
  const [emergency, filter] = useState(urgent)
  const [status, report] = useState('')
  const [busy, waiting] = useState(false)
  const [list, show] = useState<ReturnType<typeof nearest>>([])
  const active = useRef(0)
  const last = useRef('')
  async function search(query: string, immediate: boolean) {
    const id = ++active.current
    last.current = query
    filter(immediate)
    waiting(true)
    report('')
    show([])
    try {
      let origin: Point | undefined
      if (!query) {
        const access = await Location.requestForegroundPermissionsAsync()
        if (!access.granted) {
          report('Location is off. Enter a town or postcode, or enable location in Settings.')
          return
        }
        const recent = await Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 500 })
        const position = recent ?? await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<never>((_, reject) => setTimeout(() => reject(Error('location')), 10000)),
        ])
        origin = position.coords
      }
      if (id !== active.current) return
      const params = origin ? { lat: origin.latitude, lng: origin.longitude } : { area: query }
      const results = nearest(await post('vets', { ...params, emergency: immediate }), origin)
      if (id !== active.current) return
      show(results)
      if (!results.length) report('No matches. Try another town or switch to all clinics.')
    } catch (e) {
      if (id === active.current) report(e instanceof Error && e.message === 'limit'
        ? 'Hourly search limit reached. You can still use Google Maps.'
        : 'Could not find clinics. Try a town or open Google Maps below.')
    } finally { if (id === active.current) waiting(false) }
  }
  useEffect(() => {
    void search('', urgent)
    return () => { active.current++ }
  }, [])
  return <Page title="Vets near me" back={back}>
    <Text style={s.hint}>Google Maps uses your location for this search. Distances are straight-line estimates. Call ahead to confirm availability and species treated.</Text>
    <View style={{ flexDirection:'row', gap:8 }}>
      <View style={{ flex:1 }}><Button label="All clinics" variant={emergency?'secondary':'primary'} disabled={busy} onPress={() => search(last.current,false)} /></View>
      <View style={{ flex:1 }}><Button label="Emergency" variant={emergency?'primary':'secondary'} disabled={busy} onPress={() => search(last.current,true)} /></View>
    </View>
    {emergency && <Text style={s.error}>Searching for emergency vets listed as open. Confirm emergency care by phone before travelling.</Text>}
    <Field label="Town or postcode" value={area} change={type} placeholder="Suburb, city or postcode" />
    <View style={{flexDirection:'row',gap:8}}>
      <View style={{flex:1}}><Button label="Search" variant="secondary" disabled={busy || area.trim().length < 2} onPress={() => search(area.trim(),emergency)} /></View>
      <View style={{flex:1}}><Button label="Near me" icon={<LocateFixed size={15}/>} variant="secondary" disabled={busy} onPress={() => { type(''); search('',emergency) }} /></View>
    </View>
    {busy && <Text accessibilityLiveRegion="polite" style={s.copy}>Finding clinics…</Text>}
    {!!status && <Text style={s.copy}>{status}</Text>}
    <Button label="Open Google Maps" variant="ghost" onPress={() => open('https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent((emergency ? 'emergency vet open now ' : 'veterinary clinic ') + (area.trim() || 'near me')))} />
    {!!list.length && <Text style={s.name}>Google Maps · {list.length} results</Text>}
    {list.map(p => {
      const phone = p.internationalPhoneNumber?.replace(/[^+0-9]/g,'')
      const hours = p.currentOpeningHours?.openNow
      const state = p.businessStatus === 'CLOSED_TEMPORARILY' ? 'Temporarily closed' :
        hours === undefined ? 'Hours unknown' : hours ? 'Open now' : 'Closed'
      return <View key={p.id} style={{gap:6,borderTopWidth:1,borderColor:'#E7E7E7',paddingTop:14,paddingBottom:4}}>
        <Text style={s.name}>{p.displayName.text}</Text>
        <Text style={s.label}>{p.km != null ? p.km.toFixed(1)+' km · ' : ''}{p.rating ? '★ '+p.rating.toFixed(1)+' ('+(p.userRatingCount ?? 0)+')' : 'No rating'} · {state}</Text>
        <Text style={s.hint}>Google Maps</Text>
        <Text selectable style={s.copy}>{p.formattedAddress}</Text>
        {!!phone && <Text selectable style={s.hint}>{p.internationalPhoneNumber}</Text>}
        {p.attributions?.map((a,i) => <Text key={i} style={s.hint} onPress={() => a.providerUri?.startsWith('https://') && open(a.providerUri)}>{a.provider}</Text>)}
        <View style={{flexDirection:'row',gap:8}}>
          {!!phone && <View style={{flex:1}}><Button label="Call" icon={<Phone size={15}/>} variant="secondary" onPress={() => open('tel:'+phone)} /></View>}
          <View style={{flex:1.4}}><Button label="Directions" icon={<Navigation size={15} color="white"/>} onPress={() => open(routeUrl(p))} /></View>
        </View>
      </View>
    })}
  </Page>
}
