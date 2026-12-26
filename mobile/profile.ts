import countries from './locations/data.json' with { type: 'json' }

export function validUsername(value: string) {
  return /^[a-zA-Z0-9][a-zA-Z0-9_]{2,23}$/.test(value.trim())
}

export function availableInDemo(owners: ReadonlyMap<string, { username: string }>, owner: string, value: string) {
  const saved = owners.get(owner)
  if (saved) return saved.username === value.trim()
  return !Array.from(owners).some(([id, account]) =>
    id !== owner && account.username.toLowerCase() === value.trim().toLowerCase())
}

export const countryNames = countries.map(c => c.countryName)
export const countryName = (code?: string) => countries.find(c => c.countryShortCode === code)?.countryName
export const countryCode = (name?: string) => countries.find(c => c.countryName === name)?.countryShortCode
export function regionsFor(code?: string) {
  return countries.find(c => c.countryShortCode === code)?.regions.map(r => r.name) ?? []
}

function fold(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0080-\uffff]/g, '')
}
export const matchesSearch = (name: string, query: string) => fold(name).includes(fold(query))

// Common English breed names and regional varieties. Owners can also enter an unlisted breed.
const dogs = `Affenpinscher|Afghan Hound|Aidi|Airedale Terrier|Akita|Alaskan Klee Kai|Alaskan Malamute|American Akita|American Bulldog|American Bully|American Cocker Spaniel|American English Coonhound|American Eskimo Dog|American Foxhound|American Hairless Terrier|American Leopard Hound|American Pit Bull Terrier|American Staffordshire Terrier|American Water Spaniel|Anatolian Shepherd Dog|Appenzeller Sennenhund|Ariégeois|Armant|Australian Cattle Dog|Australian Kelpie|Australian Shepherd|Australian Silky Terrier|Australian Stumpy Tail Cattle Dog|Australian Terrier|Azawakh
Barbet|Basenji|Basset Bleu de Gascogne|Basset Fauve de Bretagne|Basset Hound|Bavarian Mountain Scent Hound|Beagle|Beagle-Harrier|Bearded Collie|Beauceron|Bedlington Terrier|Belgian Laekenois|Belgian Malinois|Belgian Sheepdog|Belgian Tervuren|Bergamasco Sheepdog|Berger Picard|Bernese Mountain Dog|Bichon Frisé|Biewer Terrier|Black and Tan Coonhound|Black Russian Terrier|Bloodhound|Blue Lacy|Bluetick Coonhound|Boerboel|Bohemian Shepherd|Bolognese|Border Collie|Border Terrier|Borzoi|Boston Terrier|Bouvier des Flandres|Boxer|Boykin Spaniel|Bracco Italiano|Braque du Bourbonnais|Braque Français|Brazilian Terrier|Briard|Brittany|Broholmer|Brussels Griffon|Bull Arab|Bull Terrier|Bulldog|Bullmastiff
Cairn Terrier|Canaan Dog|Canadian Eskimo Dog|Cane Corso|Cardigan Welsh Corgi|Carolina Dog|Catahoula Leopard Dog|Caucasian Shepherd Dog|Cavalier King Charles Spaniel|Cavapoo|Cavoodle|Central Asian Shepherd Dog|Cesky Terrier|Chesapeake Bay Retriever|Chihuahua|Chinese Crested|Chinese Shar-Pei|Chinook|Chippiparai|Chow Chow|Cirneco dell’Etna|Clumber Spaniel|Cockapoo|Cocker Spaniel|Collie|Coton de Tuléar|Croatian Sheepdog|Curly-Coated Retriever|Czechoslovakian Wolfdog
Dachshund|Dalmatian|Dandie Dinmont Terrier|Danish-Swedish Farmdog|Deerhound|Desi Dog|Doberman Pinscher|Dobermann|Dogo Argentino|Dogue de Bordeaux|Drentsche Patrijshond|Dutch Shepherd
English Bulldog|English Cocker Spaniel|English Foxhound|English Pointer|English Setter|English Shepherd|English Springer Spaniel|English Toy Spaniel|Entlebucher Mountain Dog|Estonian Hound|Estrela Mountain Dog|Eurasier
Field Spaniel|Fila Brasileiro|Finnish Lapphund|Finnish Spitz|Flat-Coated Retriever|Fox Terrier|French Bulldog|French Spaniel
German Longhaired Pointer|German Pinscher|German Shepherd|German Shorthaired Pointer|German Spitz|German Wirehaired Pointer|Giant Schnauzer|Glen of Imaal Terrier|Golden Retriever|Goldendoodle|Gordon Setter|Grand Basset Griffon Vendéen|Great Dane|Great Pyrenees|Greater Swiss Mountain Dog|Greenland Dog|Greyhound|Groenendael
Hamiltonstövare|Hanoverian Scenthound|Harrier|Havanese|Hokkaido|Hovawart|Huntaway
Ibizan Hound|Icelandic Sheepdog|Indian Pariah Dog|Indian Spitz|Irish Red and White Setter|Irish Setter|Irish Terrier|Irish Water Spaniel|Irish Wolfhound|Italian Greyhound
Jack Russell Terrier|Japanese Chin|Japanese Spitz|Japanese Terrier|Jindo
Kai Ken|Kangal Shepherd Dog|Kanni|Karelian Bear Dog|Keeshond|Kerry Blue Terrier|King Charles Spaniel|Kintamani|Kishu Ken|Kombai|Komondor|Kooikerhondje|Korean Jindo|Kromfohrländer|Kuvasz
Labradoodle|Labrador Retriever|Lagotto Romagnolo|Lakeland Terrier|Lancashire Heeler|Landseer|Lapponian Herder|Large Münsterländer|Leonberger|Lhasa Apso|Löwchen|Lurcher
Maltese|Maltipoo|Manchester Terrier|Maremma Sheepdog|Mastiff|Mexican Hairless Dog|Miniature American Shepherd|Miniature Bull Terrier|Miniature Dachshund|Miniature Pinscher|Miniature Poodle|Miniature Schnauzer|Mountain Cur|Mudhol Hound|Mudi
Neapolitan Mastiff|Newfoundland|Norfolk Terrier|Norrbottenspets|Norwegian Buhund|Norwegian Elkhound|Norwegian Lundehund|Norwich Terrier|Nova Scotia Duck Tolling Retriever
Old English Sheepdog|Otterhound
Papillon|Parson Russell Terrier|Pekingese|Pembroke Welsh Corgi|Peruvian Inca Orchid|Petit Basset Griffon Vendéen|Pharaoh Hound|Plott Hound|Pointer|Polish Lowland Sheepdog|Pomeranian|Poodle|Portuguese Podengo|Portuguese Pointer|Portuguese Water Dog|Presa Canario|Pudelpointer|Pug|Puli|Pumi|Pyrenean Mastiff|Pyrenean Mountain Dog|Pyrenean Shepherd
Rajapalayam|Rampur Greyhound|Rat Terrier|Redbone Coonhound|Rhodesian Ridgeback|Rottweiler|Rough Collie|Russell Terrier|Russian Toy
Saarloos Wolfdog|Saint Bernard|Saluki|Samoyed|Schapendoes|Schipperke|Schnauzer|Scottish Deerhound|Scottish Terrier|Sealyham Terrier|Shar Pei|Shetland Sheepdog|Shiba Inu|Shih Tzu|Shikoku|Siberian Husky|Silky Terrier|Skye Terrier|Sloughi|Small Münsterländer|Smooth Collie|Smooth Fox Terrier|Soft Coated Wheaten Terrier|Spanish Mastiff|Spanish Water Dog|Spinone Italiano|Staffordshire Bull Terrier|Standard Poodle|Standard Schnauzer|Sussex Spaniel|Swedish Vallhund|Swiss White Shepherd
Taiwan Dog|Thai Bangkaew Dog|Thai Ridgeback|Tibetan Mastiff|Tibetan Spaniel|Tibetan Terrier|Tornjak|Tosa|Toy Fox Terrier|Toy Poodle|Treeing Walker Coonhound
Vizsla|Volpino Italiano|Weimaraner|Welsh Springer Spaniel|Welsh Terrier|West Highland White Terrier|Whippet|White Swiss Shepherd Dog|Wire Fox Terrier|Wirehaired Pointing Griffon|Wirehaired Vizsla|Xoloitzcuintli|Yakutian Laika|Yorkshire Terrier`

const cats = `Abyssinian|Aegean|American Bobtail|American Curl|American Shorthair|American Wirehair|Arabian Mau|Asian|Australian Mist|Balinese|Bambino|Bengal|Birman|Bombay|Brazilian Shorthair|British Longhair|British Shorthair|Burmese|Burmilla|California Spangled|Chartreux|Chausie|Colorpoint Shorthair|Cornish Rex|Cymric|Devon Rex|Domestic Longhair|Domestic Medium Hair|Domestic Shorthair|Donskoy|Egyptian Mau|European Burmese|European Shorthair|Exotic Shorthair|German Rex|Havana Brown|Highlander|Himalayan|Japanese Bobtail|Javanese|Khao Manee|Korat|Kurilian Bobtail|LaPerm|Lykoi|Maine Coon|Manx|Mekong Bobtail|Minuet|Munchkin|Nebelung|Neva Masquerade|Norwegian Forest Cat|Ocicat|Oriental Longhair|Oriental Shorthair|Persian|Peterbald|Pixiebob|Ragamuffin|Ragdoll|Russian Blue|Savannah|Scottish Fold|Scottish Straight|Selkirk Rex|Serengeti|Siamese|Siberian|Singapura|Snowshoe|Sokoke|Somali|Sphynx|Thai|Tonkinese|Toyger|Turkish Angora|Turkish Van|Ukrainian Levkoy`

function suggestions(names: string) {
  return ['Mixed breed', 'Unknown', ...names.split(/[|\n]/)]
}
const dogBreeds = suggestions(dogs)
const catBreeds = suggestions(cats)
const birds = ['African grey parrot', 'Amazon parrot', 'Budgerigar', 'Canary', 'Cockatiel', 'Cockatoo',
  'Conure', 'Dove', 'Eclectus parrot', 'Finch', 'Indian ringneck', 'Lorikeet', 'Lovebird', 'Macaw',
  'Parrotlet', 'Pigeon', 'Quaker parrot', 'Senegal parrot', 'Unknown']
export const breedsFor = (species: string) => species === 'bird' ? birds : species === 'cat' ? catBreeds : dogBreeds

export function pairFields(width: number, fontScale: number) {
  return (width - 44) / 2 >= 154 * Math.max(1, fontScale)
}
