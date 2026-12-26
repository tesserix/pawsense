import { useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Check, ChevronLeft } from 'lucide-react-native'
import { customerColors as c } from './theme'

export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.canvas },
  body: { flexGrow: 1, paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.hairline },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'Geist-Bold', fontSize: 18, color: c.charcoal.DEFAULT, flex: 1, textAlign: 'center' },
  display: { fontFamily: 'Geist-Bold', fontSize: 32, lineHeight: 36, letterSpacing: -0.5, color: c.charcoal.DEFAULT },
  heading: { fontFamily: 'Geist', fontSize: 18, color: c.charcoal.DEFAULT },
  copy: { fontFamily: 'Inter', fontSize: 14, lineHeight: 20, color: c.charcoal.soft },
  hint: { fontFamily: 'Inter', fontSize: 12, lineHeight: 17, color: c.charcoal.soft },
  label: { fontFamily: 'Inter-Medium', fontSize: 13, color: c.charcoal.DEFAULT },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: c.charcoal.DEFAULT },
  error: { fontFamily: 'Inter-Medium', fontSize: 13, color: '#B22B0E' },
  input: { minHeight: 44, borderWidth: 1, borderColor: 'transparent', borderRadius: 8, paddingHorizontal: 12, backgroundColor: c.surface.soft, fontFamily: 'Inter', fontSize: 15, color: c.charcoal.DEFAULT },
  action: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: c.hairline },
  selected: { backgroundColor: c.coral.tint, borderColor: c.coral.DEFAULT },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: c.hairline, alignItems: 'center', justifyContent: 'center' },
})

export function Page({ title, back, children, follow }: { title?: string, back?: () => void, children: ReactNode, follow?: boolean }) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  return <SafeAreaView style={s.page}>
    {title && <View style={s.header}>
      {back ? <Pressable accessibilityRole="button" accessibilityLabel="Back" style={s.back} onPress={back}>
        <ChevronLeft size={21} color={c.charcoal.DEFAULT} />
      </Pressable> : <View style={s.back} />}
      <Text accessibilityRole="header" style={s.title}>{title}</Text>
      <View style={s.back} />
    </View>}
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}
        onLayout={follow ? () => scroll.current?.scrollToEnd({ animated: true }) : undefined}
        onContentSizeChange={follow ? () => scroll.current?.scrollToEnd({ animated: true }) : undefined}>{children}</ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>
}

export function Button({ label, onPress, variant = 'primary', disabled, loading, icon }: {
  label: string, onPress: () => void, variant?: 'primary' | 'apple' | 'secondary' | 'ghost' | 'delete',
  disabled?: boolean, loading?: boolean, icon?: ReactNode
}) {
  const fill = variant === 'primary' || variant === 'apple'
  const color = fill ? c.canvas : variant === 'delete' ? '#B22B0E' : variant === 'ghost' ? c.coral.pressed : c.charcoal.DEFAULT
  return <Pressable accessibilityLabel={label} accessibilityRole="button" accessibilityState={{ disabled: disabled || loading, busy: loading }}
    disabled={disabled || loading} onPress={onPress} android_ripple={{ color: '#22222218', foreground: true }}>
    {({ pressed }) => <View style={[s.action, {
      backgroundColor: variant === 'apple' ? '#000000' : fill ? c.coral.DEFAULT : 'transparent',
      borderWidth: variant === 'secondary' ? 1 : 0, borderColor: c.charcoal.DEFAULT,
      opacity: disabled ? 0.4 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }],
    }]}>
      {loading ? <ActivityIndicator color={color} /> : <>{icon}<Text style={[s.name, { color, flexShrink: 1 }]}>{label}</Text></>}
    </View>}
  </Pressable>
}

export function Field({ label, value, change, placeholder, limit = 80, autoCapitalize }: {
  label: string, value: string, change: (v: string) => void, placeholder: string, limit?: number, autoCapitalize?: "none" | "sentences"
}) {
  const [focus, setFocus] = useState(false)
  return <View style={{ gap: 4 }}>
    <Text style={s.label}>{label}</Text>
    <TextInput testID={'field-' + label.toLowerCase().replaceAll(' ', '-')} accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={c.charcoal.soft}
      value={value} maxLength={limit} autoCapitalize={autoCapitalize} autoCorrect={false} returnKeyType="done" onChangeText={change}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
      style={[s.input, focus && { borderColor: c.coral.DEFAULT }]} />
  </View>
}

export function Choice({ name, detail, active, choose }: { name: string, detail?: string, active: boolean, choose: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityLabel={name} accessibilityHint={detail}
    accessibilityState={{ checked: active }} onPress={choose} style={[s.row, active && s.selected]}>
    <View style={[s.radio, active && { borderColor: c.coral.DEFAULT, backgroundColor: c.coral.DEFAULT }]}>
      {active && <Check size={12} strokeWidth={3} color={c.canvas} />}
    </View>
    <View style={{ flex: 1, gap: 3 }}><Text style={s.name}>{name}</Text>{detail && <Text style={s.hint}>{detail}</Text>}</View>
  </Pressable>
}
