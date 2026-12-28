import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { useAuth } from "@/context/auth";
import { errorMessage } from "@/lib/api";
import { colors } from "@/lib/theme";
import { AuthHero, goAfterAuth } from "@/components/AuthHero";
import { Banner, Button, Field, Row, Text, type TextInputRef } from "@/components/ui";

export default function LoginScreen() {
  const { t } = useI18n();
  const { login } = useAuth();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pwRef = useRef<TextInputRef>(null);

  const submit = async () => {
    if (!username.trim() || !password) {
      setError(t("auth.needBoth"));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await login(username.trim(), password);
      goAfterAuth(returnTo);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.navyDark }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <AuthHero title={t("auth.heroTitle")} subtitle={t("auth.heroHint")} />
        <View style={{ flex: 1, backgroundColor: colors.surface, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 16 }}>
          <Text v="title">{t("common.login")}</Text>
          {error ? <Banner message={error} /> : null}
          <Field
            label={t("auth.username")}
            icon="person-outline"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            returnKeyType="next"
            onSubmitEditing={() => pwRef.current?.focus()}
            placeholder={t("auth.usernameEx")}
          />
          <Field
            ref={pwRef}
            label={t("auth.password")}
            icon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPw}
            autoComplete="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            placeholder="••••••••"
            right={
              <Pressable onPress={() => setShowPw((s) => !s)} hitSlop={10} accessibilityLabel={showPw ? t("auth.hidePw") : t("auth.showPw")}>
                <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={20} color={colors.text3} />
              </Pressable>
            }
          />
          <Pressable onPress={() => router.push("/forgot-password")} hitSlop={8} style={{ alignSelf: "flex-end" }}>
            <Text v="smallStrong" color={colors.navy}>
              {t("auth.forgot")}
            </Text>
          </Pressable>
          <Button title={t("common.login")} onPress={submit} loading={loading} />
          <Row justify="center" gap={6}>
            <Text v="small" color={colors.text2}>
              {t("auth.noAccount")}
            </Text>
            <Pressable onPress={() => router.replace({ pathname: "/register", params: returnTo ? { returnTo } : {} })}>
              <Text v="smallStrong" color={colors.vermilion}>
                {t("auth.registerNow")}
              </Text>
            </Pressable>
          </Row>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
