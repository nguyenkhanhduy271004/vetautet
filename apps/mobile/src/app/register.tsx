import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "@/context/i18n";
import { useAuth } from "@/context/auth";
import { errorMessage } from "@/lib/api";
import { colors } from "@/lib/theme";
import { Banner, Button, Field, Row, Text } from "@/components/ui";
import { AuthHero, goAfterAuth } from "@/components/AuthHero";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen() {
  const { t } = useI18n();
  const { register } = useAuth();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errors = {
    username: !username.trim() ? t("auth.usernameRequired") : null,
    email: email && !EMAIL_RE.test(email.trim()) ? t("auth.emailInvalid") : null,
    password: password.length < 8 ? t("auth.passwordShort") : null,
    confirm: confirm !== password ? t("auth.passwordMismatch") : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  const submit = async () => {
    setTouched(true);
    if (!valid) return;
    setError(null);
    setLoading(true);
    try {
      await register(username.trim(), password, email.trim() || undefined);
      goAfterAuth(returnTo);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const eye = (
    <Pressable onPress={() => setShowPw((s) => !s)} hitSlop={10}>
      <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={20} color={colors.text3} />
    </Pressable>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.navyDark }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <AuthHero title={t("auth.create")} subtitle={t("auth.createHint")} />
        <View style={{ flex: 1, backgroundColor: colors.surface, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 14 }}>
          <Text v="title">{t("common.register")}</Text>
          {error ? <Banner message={error} /> : null}
          <Field label={t("auth.username")} icon="person-outline" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} error={touched ? errors.username : null} />
          <Field label={t("auth.emailOptional")} icon="mail-outline" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" error={touched ? errors.email : null} />
          <Field label={t("auth.password")} icon="lock-closed-outline" value={password} onChangeText={setPassword} secureTextEntry={!showPw} right={eye} error={touched ? errors.password : null} placeholder={t("auth.passwordEx")} />
          <Field label={t("auth.confirm")} icon="lock-closed-outline" value={confirm} onChangeText={setConfirm} secureTextEntry={!showPw} error={touched ? errors.confirm : null} />
          <Button title={t("auth.create")} onPress={submit} loading={loading} />
          <Row justify="center" gap={6}>
            <Text v="small" color={colors.text2}>
              {t("auth.haveAccount")}
            </Text>
            <Pressable onPress={() => router.replace({ pathname: "/login", params: returnTo ? { returnTo } : {} })}>
              <Text v="smallStrong" color={colors.vermilion}>
                {t("common.login")}
              </Text>
            </Pressable>
          </Row>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
