import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "@/context/auth";
import { BookingProvider } from "@/context/booking";
import { I18nProvider } from "@/context/i18n";
import { colors } from "@/lib/theme";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AuthProvider>
          <BookingProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="login" options={{ presentation: "modal" }} />
              <Stack.Screen name="register" options={{ presentation: "modal" }} />
              <Stack.Screen name="forgot-password" options={{ presentation: "modal" }} />
            </Stack>
          </BookingProvider>
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
