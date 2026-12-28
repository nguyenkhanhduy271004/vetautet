import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useI18n } from "@/context/i18n";
import { api, errorMessage } from "@/lib/api";
import { colors } from "@/lib/theme";
import { AuthHero } from "@/components/AuthHero";
import { Banner, Button, Field, Text } from "@/components/ui";

/** Asks for the reset link; the link itself opens the website. */
export default function ForgotPasswordScreen() {
  const { t } = useI18n();
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!username.trim()) {
      setError(t("auth.usernameRequired"));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { username: username.trim() }, { skipAuth: true });
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.navyDark }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <AuthHero title={t("auth.forgotTitle")} subtitle={t("auth.forgotHint")} />
        <View style={{ flex: 1, backgroundColor: colors.surface, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 16 }}>
          {error ? <Banner message={error} /> : null}
          {sent ? (
            <Banner kind="success" message={t("auth.forgotSent")} />
          ) : (
            <>
              <Field
                label={t("auth.username")}
                icon="person-outline"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                returnKeyType="go"
                onSubmitEditing={submit}
                placeholder={t("auth.usernameEx")}
              />
              <Button title={t("auth.forgotSubmit")} onPress={submit} loading={loading} />
            </>
          )}
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/login"))} style={{ alignSelf: "center" }} hitSlop={8}>
            <Text v="smallStrong" color={colors.vermilion}>
              {t("auth.backToLogin")}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
