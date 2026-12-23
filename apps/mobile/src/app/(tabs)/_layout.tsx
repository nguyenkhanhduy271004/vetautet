import { Tabs } from "expo-router/tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { colors } from "@/lib/theme";

export default function TabsLayout() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.text3,
        tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: "600" },
        // The default 49 leaves no room for the label under a 28 px icon.
        tabBarStyle: { height: 56 + insets.bottom, borderTopColor: colors.border, backgroundColor: colors.surface },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("tab.search"),
          tabBarIcon: ({ color, size }) => <Ionicons name="search" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: t("common.myTickets"),
          tabBarIcon: ({ color, size }) => <Ionicons name="ticket-outline" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          title: t("tab.assistant"),
          tabBarIcon: ({ color, size }) => <Ionicons name="chatbubble-ellipses-outline" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: t("tab.account"),
          tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" color={color as string} size={size} />,
        }}
      />
    </Tabs>
  );
}
