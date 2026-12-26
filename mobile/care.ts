export type Point = { latitude: number, longitude: number }
export type Place = {
  id: string, displayName: { text: string }, formattedAddress?: string, location: Point,
  internationalPhoneNumber?: string, rating?: number, userRatingCount?: number,
  currentOpeningHours?: { openNow?: boolean }, businessStatus?: string,
  attributions?: { provider?: string, providerUri?: string }[],
}
export type Post = (path: string, data: unknown) => Promise<any>

export function distance(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h = Math.sin((a.latitude-b.latitude)*rad/2)**2 +
    Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((a.longitude-b.longitude)*rad/2)**2
  return 12742 * Math.asin(Math.sqrt(Math.min(1,h)))
}

export function nearest(places: Place[], origin?: Point) {
  return places.map(p => ({ ...p, km: origin && distance(origin,p.location) }))
    .sort((a,b) => (a.km ?? 0) - (b.km ?? 0))
}

export function routeUrl(p: Pick<Place,'location'|'id'>) {
  return 'https://www.google.com/maps/dir/?api=1&destination=' + p.location.latitude + '%2C' +
    p.location.longitude + '&destination_place_id=' + encodeURIComponent(p.id) + '&travelmode=driving'
}

export function emergency(text: string) {
  return /can(?:not|['’]t) (?:breathe|pee|urinate|stand)|difficulty breathing|breathing (?:hard|trouble|difficulty)|struggling to breathe|open.mouth breathing|gasping|collaps|seizure|unresponsive|poison|overdose|heavy bleeding|bleeding heavily|unable to (?:perch|breathe|urinate|pee)|straining to (?:pee|urinate)|blue gums|pale gums|hit by a car|swallowed (?:a )?battery|retching.{0,40}(?:bloated|swollen)|tail bobbing/i.test(text)
}
