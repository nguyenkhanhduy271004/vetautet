import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { colors, navyGradient } from "@/lib/theme";
import { Row, Text } from "./ui";

/** After login/register: go where the user was headed, else back, else home. */
export function goAfterAuth(returnTo?: string) {
  if (returnTo) router.replace(returnTo as Href);
  else if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function AuthHero({ title, subtitle }: { title: string; subtitle: string }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={navyGradient} style={{ paddingTop: insets.top + 24, paddingHorizontal: 24, paddingBottom: 56, gap: 12 }}>
      <StatusBar style="light" />
      <Row style={{ justifyContent: "space-between" }}>
        <Row gap={10}>
          <View style={{ backgroundColor: colors.gold, padding: 8, borderRadius: 12 }}>
            <Ionicons name="train" size={24} color={colors.navy} />
          </View>
          <Text v="title" color="#fff">
            VéTàuTết
          </Text>
        </Row>
        <Pressable onPress={() => goAfterAuth()} hitSlop={12} accessibilityLabel={t("common.close")}>
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
      </Row>
      <Text v="display" color="#fff">
        {title}
      </Text>
      <Text v="body" color={colors.navyLight}>
        {subtitle}
      </Text>
    </LinearGradient>
  );
}
