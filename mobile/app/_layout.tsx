import { Stack } from 'expo-router'
import { useFonts } from 'expo-font'
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold'
import { Geist_700Bold } from '@expo-google-fonts/geist/700Bold'
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'

export default function Layout() {
  const [loaded, error] = useFonts({
    Geist: Geist_600SemiBold, 'Geist-Bold': Geist_700Bold, Inter: Inter_400Regular,
    'Inter-Medium': Inter_500Medium, 'Inter-SemiBold': Inter_600SemiBold,
  })
  if (!loaded && !error) return null
  return <Stack screenOptions={{ headerShown: false }} />
}
