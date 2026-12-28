import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useI18n } from "@/context/i18n";
import { useAuth } from "@/context/auth";
import { errorMessage } from "@/lib/api";
import { colors } from "@/lib/theme";
import { AppBar, Banner, Button, Field, showInfo } from "@/components/ui";

export default function ChangePasswordScreen() {
  const { t } = useI18n();
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeated, setRepeated] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (next.length < 8) return setError(t("auth.passwordShort"));
    if (next !== repeated) return setError(t("auth.passwordMismatch"));
    setError(null);
    setSaving(true);
    try {
      await changePassword(current, next);
      showInfo(t("account.changePassword"), t("account.passwordChanged"));
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AppBar title={t("account.changePassword")} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 14 }}>
        {error ? <Banner message={error} /> : null}
        <Field label={t("account.currentPassword")} icon="lock-closed-outline" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />
        <Field label={t("account.newPassword")} icon="lock-closed-outline" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" placeholder={t("auth.passwordEx")} />
        <Field label={t("auth.confirm")} icon="lock-closed-outline" value={repeated} onChangeText={setRepeated} secureTextEntry autoComplete="new-password" />
        <Button title={t("account.changePassword")} onPress={submit} loading={saving} />
      </ScrollView>
    </View>
  );
}
