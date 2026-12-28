import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { isStaff, useAuth } from "@/context/auth";
import { api, API_BASE_URL, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { colors, navyGradient, radius } from "@/lib/theme";
import type { User } from "@/lib/types";
import { Banner, Button, Card, confirmAction, Divider, Field, Loading, Row, Segmented, showInfo, Text, type IconName } from "@/components/ui";

export default function AccountScreen() {
  const { t, locale, setLocale } = useI18n();
  const insets = useSafeAreaInsets();
  const { status, user, logout, setUser } = useAuth();
  const [email, setEmail] = useState(user?.email ?? "");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "danger"; text: string } | null>(null);

  if (status === "loading") return <Loading />;

  const saveEmail = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const updated = await api.patch<User>("/users/me", { email: email.trim() || undefined });
      setUser(updated);
      setEditing(false);
      setMsg({ kind: "success", text: t("account.emailUpdated") });
    } catch (e) {
      setMsg({ kind: "danger", text: errorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  const confirmLogout = () => confirmAction(t("account.logout"), t("account.logoutConfirm"), t("account.logout"), () => void logout());

  const initials = (user?.username ?? "?").slice(0, 2).toUpperCase();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <LinearGradient colors={navyGradient} style={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 56 }}>
          <Text v="title" color="#fff">
            {t("tab.account")}
          </Text>
        </LinearGradient>
        <View style={{ marginTop: -40, paddingHorizontal: 16, gap: 14 }}>
          {user ? (
            <Card>
              <Row gap={14}>
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center" }}>
                  <Text v="title" color={colors.navy}>
                    {initials}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text v="heading">{user.username}</Text>
                  <Text v="small" color={colors.text2}>
                    {user.email || t("account.noEmail")}
                  </Text>
                  {user.createdAt ? (
                    <Text v="caption" color={colors.text3}>
                      {t("account.since", { date: formatDate(user.createdAt) })}
                    </Text>
                  ) : null}
                </View>
              </Row>
              {msg ? <Banner kind={msg.kind} message={msg.text} /> : null}
              {editing ? (
                <View style={{ gap: 10 }}>
                  <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
                  <Row gap={10}>
                    <Button small kind="secondary" title={t("common.cancel")} style={{ flex: 1 }} onPress={() => setEditing(false)} />
                    <Button small title={t("common.save")} style={{ flex: 1 }} loading={saving} onPress={saveEmail} />
                  </Row>
                </View>
              ) : (
                <Button small kind="secondary" icon="create-outline" title={t("account.editEmail")} onPress={() => {
                  setEmail(user.email ?? "");
                  setEditing(true);
                }} />
              )}
            </Card>
          ) : (
            <Card>
              <Text v="heading">{t("account.guest")}</Text>
              <Text v="small" color={colors.text2}>
                {t("account.guestHint")}
              </Text>
              <Row gap={10}>
                <Button small title={t("common.login")} style={{ flex: 1 }} onPress={() => router.push("/login")} />
                <Button small kind="secondary" title={t("common.register")} style={{ flex: 1 }} onPress={() => router.push("/register")} />
              </Row>
            </Card>
          )}

          <Card>
            <Text v="smallStrong">{t("account.language")}</Text>
            <Segmented<Locale>
              value={locale}
              onChange={setLocale}
              options={[
                { value: "vi", label: "Tiếng Việt" },
                { value: "en", label: "English" },
              ]}
            />
          </Card>

          <Card style={{ padding: 0, gap: 0 }}>
            {isStaff(user) ? (
              <>
                <Item icon="qr-code-outline" label={t("scan.title")} onPress={() => router.push("/scan")} />
                <Divider />
              </>
            ) : null}
            <Item icon="ticket-outline" label={t("common.myTickets")} onPress={() => router.navigate("/orders")} />
            <Divider />
            <Item icon="search" label={t("home.search")} onPress={() => router.navigate("/")} />
            <Divider />
            <Item icon="help-circle-outline" label={t("account.rules")} onPress={() => showInfo(t("account.rules"), t("account.rulesText"))} />
          </Card>

          {user ? <Button kind="secondary" icon="key-outline" title={t("account.changePassword")} onPress={() => router.push("/change-password")} /> : null}
          {user ? <Button kind="danger" icon="log-out-outline" title={t("account.logout")} onPress={confirmLogout} /> : null}

          <Text v="caption" color={colors.text3} style={{ textAlign: "center" }}>
            VéTàuTết mobile 1.0.0 · API {API_BASE_URL}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function Item({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, backgroundColor: pressed ? colors.navyLight : "transparent", borderRadius: radius.lg })}>
      <Ionicons name={icon} size={20} color={colors.navy} />
      <Text v="body" style={{ flex: 1 }}>
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={colors.text3} />
    </Pressable>
  );
}
