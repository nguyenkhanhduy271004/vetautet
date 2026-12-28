import { useCallback, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Redirect, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isStaff, useAuth } from "@/context/auth";
import { useI18n } from "@/context/i18n";
import { api, errorMessage, qs } from "@/lib/api";
import { formatDateTime, seatClassName } from "@/lib/format";
import { colors, radius } from "@/lib/theme";
import type { TicketCheck } from "@/lib/types";
import { AppBar, Banner, BottomBar, Button, Card, EmptyState, Line, Loading, Text } from "@/components/ui";

/** For staff at the gate: scan a ticket, compare the passenger with their ID, let them board. */
export default function ScanScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { status, user } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(true);
  const [torch, setTorch] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [check, setCheck] = useState<TicketCheck | null>(null);
  const [boarded, setBoarded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The camera reports the same code many times a second, faster than state updates.
  const locked = useRef(false);

  // Only one preview can run at a time, and it must not run behind other screens.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  if (status === "loading") return <Loading />;
  if (status === "guest") return <Redirect href={{ pathname: "/login", params: { returnTo: "/scan" } }} />;
  if (!isStaff(user)) return <Redirect href="/" />;

  const run = async (request: () => Promise<TicketCheck>, boarding: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const result = await request();
      setCheck(result);
      setBoarded(boarding && result.valid);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const verify = (scanned: string) => run(() => api.get<TicketCheck>(`/admin/tickets/verify${qs({ code: scanned })}`), false);

  const onScanned = ({ data }: { data: string }) => {
    if (locked.current || !data) return;
    locked.current = true;
    setCode(data);
    void verify(data);
  };

  const next = () => {
    setCode(null);
    setCheck(null);
    setBoarded(false);
    setError(null);
    locked.current = false;
  };

  if (code) {
    const p = check?.passenger;
    const tone = check?.valid ? colors.success : colors.danger;
    const concession = p?.passengerType && p.passengerType !== "ADULT" ? p.passengerType : null;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <AppBar title={t("scan.title")} />
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, flexGrow: 1 }}>
          {!check && busy ? <Loading label={t("scan.checking")} /> : null}
          {error ? <Banner message={error} /> : null}
          {check ? (
            <>
              <View accessibilityLiveRegion="assertive" style={{ alignItems: "center", gap: 8, padding: 20, borderRadius: radius.lg, backgroundColor: tone }}>
                <Ionicons name={check.valid ? "checkmark-circle" : "close-circle"} size={56} color="#fff" />
                <Text v="display" color="#fff" style={{ textAlign: "center" }}>
                  {t(boarded ? "scan.boarded" : check.valid ? "scan.valid" : "scan.invalid")}
                </Text>
                {check.message ? (
                  <Text v="body" color="#fff" style={{ textAlign: "center" }}>
                    {check.message}
                  </Text>
                ) : null}
              </View>
              {check.valid && !boarded ? <Banner kind="info" message={t("scan.compare")} /> : null}
              {check.valid && !boarded && concession ? <Banner kind="warning" message={t("scan.proof", { type: t(`type.${concession}`) })} /> : null}
              {p ? (
                <Card>
                  <View>
                    <Text v="title">{p.passengerName}</Text>
                    <Text v="heading" color={colors.text2}>
                      {p.passengerId}
                    </Text>
                  </View>
                  <Line k={t("pax.train")} v={`${check.trainName} · ${p.departureStation} → ${p.arrivalStation}`} />
                  <Line k={t("pax.departure")} v={formatDateTime(p.departureTime)} />
                  <Line k={t("ticket.classSeat")} v={`${seatClassName(p.seatClass ?? "-")} · ${p.seatNumber ?? "-"}`} strong />
                  <Line k={t("ticket.reference")} v={check.orderNumber ?? ""} />
                  {check.usedAt && !boarded ? <Line k={t("scan.usedAt")} v={formatDateTime(check.usedAt)} color={colors.danger} /> : null}
                </Card>
              ) : null}
            </>
          ) : null}
        </ScrollView>
        <BottomBar>
          {error && !check ? <Button title={t("common.retry")} icon="refresh" loading={busy} onPress={() => void verify(code)} /> : null}
          {check?.valid && !boarded ? (
            <Button
              title={t("scan.checkIn")}
              icon="checkmark"
              loading={busy}
              onPress={() => void run(() => api.post<TicketCheck>("/admin/tickets/check-in", { code }), true)}
            />
          ) : null}
          <Button kind={check && (boarded || !check.valid) ? "navy" : "secondary"} title={t("scan.next")} icon="qr-code-outline" disabled={busy} onPress={next} />
        </BottomBar>
      </View>
    );
  }

  if (!permission) return <Loading />;
  if (!permission.granted)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <AppBar title={t("scan.title")} />
        <EmptyState
          icon="camera-outline"
          title={t("scan.permission")}
          action={
            <Button
              small
              title={t(permission.canAskAgain ? "scan.allow" : "scan.settings")}
              onPress={() => void (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
            />
          }
        />
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <AppBar
        title={t("scan.title")}
        right={
          <Pressable
            hitSlop={12}
            onPress={() => setTorch((on) => !on)}
            accessibilityRole="button"
            accessibilityLabel={t(torch ? "scan.torchOff" : "scan.torchOn")}
          >
            <Ionicons name={torch ? "flash" : "flash-off"} size={22} color="#fff" />
          </Pressable>
        }
      />
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        {focused ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={onScanned}
            onMountError={(e) => setCameraError(e.message)}
          />
        ) : null}
        <View pointerEvents="none" style={{ width: 250, height: 250, borderRadius: radius.xl, borderWidth: 3, borderColor: "#fff" }} />
      </View>
      <View style={{ padding: 20, paddingBottom: insets.bottom + 20, gap: 12 }}>
        {cameraError ? <Banner message={t("scan.cameraError", { error: cameraError })} /> : null}
        <Text v="bodyStrong" color="#fff" style={{ textAlign: "center" }}>
          {t("scan.aim")}
        </Text>
      </View>
    </View>
  );
}
