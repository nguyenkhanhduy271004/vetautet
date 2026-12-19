import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/auth";
import { errorMessage } from "@/lib/api";
import { colors } from "@/lib/theme";
import { AuthHero, goAfterAuth } from "@/components/AuthHero";
import { Banner, Button, Field, Row, Text, type TextInputRef } from "@/components/ui";

export default function LoginScreen() {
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
      setError("Vui lòng nhập tên đăng nhập và mật khẩu");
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
        <AuthHero title={"Về nhà đón Tết,\nbắt đầu từ một tấm vé."} subtitle="Đăng nhập để giữ chỗ, thanh toán và theo dõi đơn theo thời gian thực." />
        <View style={{ flex: 1, backgroundColor: colors.surface, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 16 }}>
          <Text v="title">Đăng nhập</Text>
          {error ? <Banner message={error} /> : null}
          <Field
            label="Tên đăng nhập"
            icon="person-outline"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            returnKeyType="next"
            onSubmitEditing={() => pwRef.current?.focus()}
            placeholder="vd: duy.nguyen"
          />
          <Field
            ref={pwRef}
            label="Mật khẩu"
            icon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPw}
            autoComplete="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            placeholder="••••••••"
            right={
              <Pressable onPress={() => setShowPw((s) => !s)} hitSlop={10} accessibilityLabel={showPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={20} color={colors.text3} />
              </Pressable>
            }
          />
          <Button title="Đăng nhập" onPress={submit} loading={loading} />
          <Row justify="center" gap={6}>
            <Text v="small" color={colors.text2}>
              Chưa có tài khoản?
            </Text>
            <Pressable onPress={() => router.replace({ pathname: "/register", params: returnTo ? { returnTo } : {} })}>
              <Text v="smallStrong" color={colors.vermilion}>
                Đăng ký ngay
              </Text>
            </Pressable>
          </Row>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
