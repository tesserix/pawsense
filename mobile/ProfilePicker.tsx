import { useState } from 'react'
import { FlatList, KeyboardAvoidingView, Modal, Pressable, Text, TextInput, View } from 'react-native'
import { Check, ChevronDown, Search } from 'lucide-react-native'
import { matchesSearch } from './profile'
import { customerColors as c } from './theme'
import { s } from './ui'

export default function ProfilePicker({ label, value, options, select, custom = false }: {
  label: string, value?: string, options: string[], select: (choice?: string) => void, custom?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, search] = useState('')
  const term = query.trim()
  const results = term ? options.filter(item => matchesSearch(item, term)) : options
  function choose(item?: string) {
    select(item)
    setOpen(false)
  }
  return <View style={{ gap: 6 }}>
    <Text style={s.label}>{label} (optional)</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value ?? 'Not selected' }}
      onPress={() => { search(''); setOpen(true) }}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, backgroundColor: c.surface.soft, borderRadius: 8, paddingHorizontal: 16 }}>
      <Text style={[s.copy, { flex: 1 }, !!value && { color: c.charcoal.DEFAULT }]}>{value || 'Choose ' + label.toLowerCase()}</Text>
      <ChevronDown size={16} color={c.charcoal.soft} />
    </Pressable>
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
      <KeyboardAvoidingView behavior="padding" style={[s.page, { paddingHorizontal: 20 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 8 }}>
          <Text style={s.heading}>{label}</Text>
          <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={[s.label, { color: c.coral.pressed }]}>Cancel</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 10, paddingHorizontal: 12, backgroundColor: c.surface.soft }}>
          <Search size={17} color={c.charcoal.soft} />
          <TextInput style={[s.input, { flex: 1, paddingHorizontal: 8 }]} autoCorrect={false} autoCapitalize="none"
            placeholderTextColor={c.charcoal.soft} placeholder={custom ? 'Search or enter a breed' : 'Search'}
            accessibilityLabel={'Search ' + label} value={query} maxLength={100} onChangeText={search} clearButtonMode="while-editing" />
        </View>
        <FlatList key={term} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          data={results} keyExtractor={(item, i) => item + i} contentContainerStyle={{ paddingBottom: 40 }}
          ListHeaderComponent={<>
            {!!value && !term && <Pressable accessibilityRole="button" style={{ paddingVertical: 16 }} onPress={() => choose()}>
              <Text style={[s.label, { color: c.coral.pressed }]}>Clear selection</Text>
            </Pressable>}
            {custom && !!term && !results.some(item => item.toLowerCase() === term.toLowerCase()) &&
              <Pressable accessibilityRole="button" style={{ paddingVertical: 16 }} onPress={() => choose(term)}>
                <Text style={[s.label, { color: c.coral.pressed }]}>Use “{term}”</Text>
              </Pressable>}
          </>}
          ListEmptyComponent={custom ? undefined : <Text style={[s.hint, { marginTop: 20 }]}>No matches. Try another spelling.</Text>}
          renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: item === value }}
            onPress={() => choose(item)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 10, borderBottomWidth: 0.5, borderColor: c.hairline }}>
            <Text style={[s.copy, { flex: 1, color: c.charcoal.DEFAULT }]}>{item}</Text>
            {item === value && <Check size={18} color={c.coral.pressed} />}
          </Pressable>} />
      </KeyboardAvoidingView>
    </Modal>
  </View>
}
