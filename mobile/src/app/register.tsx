import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/auth";
import { errorMessage } from "@/lib/api";
import { colors } from "@/lib/theme";
import { Banner, Button, Field, Row, Text } from "@/components/ui";
import { AuthHero, goAfterAuth } from "@/components/AuthHero";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen() {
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
    username: !username.trim() ? "Vui lòng nhập tên đăng nhập" : null,
    email: email && !EMAIL_RE.test(email.trim()) ? "Email không hợp lệ" : null,
    password: password.length < 8 ? "Mật khẩu phải có ít nhất 8 ký tự" : null,
    confirm: confirm !== password ? "Mật khẩu nhập lại không khớp" : null,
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
        <AuthHero title="Tạo tài khoản" subtitle="Một tài khoản để săn vé Tết, giữ chỗ và nhận vé điện tử." />
        <View style={{ flex: 1, backgroundColor: colors.surface, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 14 }}>
          <Text v="title">Đăng ký</Text>
          {error ? <Banner message={error} /> : null}
          <Field label="Tên đăng nhập" icon="person-outline" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} error={touched ? errors.username : null} />
          <Field label="Email (không bắt buộc)" icon="mail-outline" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" error={touched ? errors.email : null} />
          <Field label="Mật khẩu" icon="lock-closed-outline" value={password} onChangeText={setPassword} secureTextEntry={!showPw} right={eye} error={touched ? errors.password : null} placeholder="Ít nhất 8 ký tự" />
          <Field label="Nhập lại mật khẩu" icon="lock-closed-outline" value={confirm} onChangeText={setConfirm} secureTextEntry={!showPw} error={touched ? errors.confirm : null} />
          <Button title="Tạo tài khoản" onPress={submit} loading={loading} />
          <Row justify="center" gap={6}>
            <Text v="small" color={colors.text2}>
              Đã có tài khoản?
            </Text>
            <Pressable onPress={() => router.replace({ pathname: "/login", params: returnTo ? { returnTo } : {} })}>
              <Text v="smallStrong" color={colors.vermilion}>
                Đăng nhập
              </Text>
            </Pressable>
          </Row>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
