import { forwardRef, type ComponentProps, type ComponentRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "@/context/i18n";
import { t as translate } from "@/lib/i18n";
import { colors, navyGradient, radius, shadow, type as typo } from "@/lib/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

// ---------- Text ----------
type Variant = keyof typeof typo;
export function Text({
  v = "body",
  color = colors.text,
  style,
  ...rest
}: ComponentProps<typeof RNText> & { v?: Variant; color?: string }) {
  return <RNText {...rest} style={[typo[v] as TextStyle, { color }, style]} />;
}

export function Icon({ name, size = 20, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

// ---------- Button ----------
type ButtonKind = "primary" | "secondary" | "navy" | "ghost" | "danger";
const BTN: Record<ButtonKind, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.vermilion, fg: "#fff" },
  secondary: { bg: colors.surface, fg: colors.navy, border: colors.navy },
  navy: { bg: colors.navy, fg: "#fff" },
  ghost: { bg: "transparent", fg: colors.navy },
  danger: { bg: colors.dangerLight, fg: colors.danger },
};

export function Button({
  title,
  onPress,
  kind = "primary",
  disabled,
  loading,
  icon,
  style,
  small,
}: {
  title: string;
  onPress?: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const c = BTN[kind];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: off && kind !== "ghost" ? colors.disabled : c.bg },
        c.border && !off ? { borderWidth: 1.5, borderColor: c.border } : null,
        pressed && !off ? { opacity: 0.85 } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={kind === "secondary" || kind === "ghost" ? colors.navy : "#fff"} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={off ? "#fff" : c.fg} /> : null}
          <Text v={small ? "smallStrong" : "bodyStrong"} color={off && kind !== "ghost" ? "#fff" : c.fg}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

// ---------- Layout ----------
export function Card({
  children,
  style,
  highlight,
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  highlight?: string;
  onPress?: () => void;
}) {
  const s = [styles.card, highlight ? { borderColor: highlight, borderWidth: 1.5 } : null, style];
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [...s, pressed && { opacity: 0.9 }]}>
        {children}
      </Pressable>
    );
  return <View style={s}>{children}</View>;
}

export function Row({
  children,
  gap = 8,
  style,
  align = "center",
  justify,
}: {
  children: ReactNode;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  align?: ViewStyle["alignItems"];
  justify?: ViewStyle["justifyContent"];
}) {
  return <View style={[{ flexDirection: "row", alignItems: align, gap, justifyContent: justify }, style]}>{children}</View>;
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: colors.border, alignSelf: "stretch" }, style]} />;
}

export function Badge({ label, bg, fg, icon }: { label: string; bg: string; fg: string; icon?: IconName }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={11} color={fg} /> : null}
      <Text v="captionStrong" color={fg}>
        {label}
      </Text>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: IconName;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={[styles.chip, active ? { backgroundColor: colors.navy, borderColor: colors.navy } : null]}
    >
      {icon ? <Ionicons name={icon} size={15} color={active ? "#fff" : colors.text} /> : null}
      <Text v="smallStrong" color={active ? "#fff" : colors.text2}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segmentItem, on && { backgroundColor: colors.surface }]}
          >
            <Text v="smallStrong" color={on ? colors.navy : colors.text2}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Inputs ----------
export type TextInputRef = ComponentRef<typeof TextInput>;
export const Field = forwardRef<
  TextInputRef,
  ComponentProps<typeof TextInput> & { label: string; icon?: IconName; error?: string | null; right?: ReactNode }
>(function Field({ label, icon, error, right, style, onFocus, onBlur, ...rest }, ref) {
  return (
    <View style={{ gap: 6, alignSelf: "stretch" }}>
      <Text v="captionStrong" color={colors.text2}>
        {label}
      </Text>
      <View style={[styles.input, error ? { borderColor: colors.danger, borderWidth: 1.5 } : null]}>
        {icon ? <Ionicons name={icon} size={18} color={colors.text3} /> : null}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.text3}
          style={[typo.body as TextStyle, { flex: 1, color: colors.text, paddingVertical: 0 }, style]}
          onFocus={onFocus}
          onBlur={onBlur}
          {...rest}
        />
        {right}
      </View>
      {error ? (
        <Text v="caption" color={colors.danger}>
          {error}
        </Text>
      ) : null}
    </View>
  );
});

// ---------- Feedback ----------
export function Banner({
  kind = "danger",
  message,
  icon,
}: {
  kind?: "danger" | "warning" | "info" | "success";
  message: string;
  icon?: IconName;
}) {
  const m = {
    danger: [colors.dangerLight, colors.danger, "alert-circle-outline"],
    warning: [colors.goldLight, colors.warning, "information-circle-outline"],
    info: [colors.navyLight, colors.navy, "information-circle-outline"],
    success: [colors.successLight, colors.success, "checkmark-circle-outline"],
  }[kind] as [string, string, IconName];
  return (
    <View style={[styles.banner, { backgroundColor: m[0], borderColor: m[1] + "55" }]}>
      <Ionicons name={icon ?? m[2]} size={18} color={m[1]} />
      <Text v="small" color={m[1]} style={{ flex: 1 }}>
        {message}
      </Text>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.navy} />
      {label ? (
        <Text v="small" color={colors.text2}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon = "train-outline",
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <View style={[styles.center, { paddingHorizontal: 32 }]}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={30} color={colors.navy} />
      </View>
      <Text v="heading" style={{ textAlign: "center" }}>
        {title}
      </Text>
      {description ? (
        <Text v="small" color={colors.text2} style={{ textAlign: "center" }}>
          {description}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

// ---------- Chrome ----------
export function AppBar({
  title,
  subtitle,
  right,
  back = true,
  onBack,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  back?: boolean;
  onBack?: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={navyGradient} style={{ paddingTop: insets.top + 6 }}>
      <StatusBar style="light" />
      <Row gap={12} style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
        {back ? (
          <Pressable
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
          >
            <Ionicons name="chevron-back" size={24} color="#fff" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text v="heading" color="#fff" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text v="small" color={colors.navyLight} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </Row>
    </LinearGradient>
  );
}

export function BottomBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>{children}</View>;
}

const BOOKING_STEPS = ["step.search", "step.seat", "step.passengers", "step.payment", "step.ticket"] as const;
export function BookingStepper({ active }: { active: number }) {
  const { t } = useI18n();
  return (
    <Row gap={6} style={styles.stepper}>
      {BOOKING_STEPS.map((label, i) => {
        const done = i < active;
        const on = i === active;
        return (
          <Row key={label} gap={6} style={i < BOOKING_STEPS.length - 1 ? { flexGrow: 1 } : null}>
            <View
              style={[
                styles.stepDot,
                { backgroundColor: done ? colors.success : on ? colors.navy : colors.border },
              ]}
            >
              {done ? (
                <Ionicons name="checkmark" size={12} color="#fff" />
              ) : (
                <Text v="captionStrong" color={on ? "#fff" : colors.text3}>
                  {i + 1}
                </Text>
              )}
            </View>
            {on ? (
              <Text v="captionStrong" color={colors.navy}>
                {t(label)}
              </Text>
            ) : null}
            {i < BOOKING_STEPS.length - 1 ? (
              <View style={{ flex: 1, minWidth: 8, height: 2, borderRadius: 1, backgroundColor: done ? colors.success : colors.border }} />
            ) : null}
          </Row>
        );
      })}
    </Row>
  );
}

export function TrainBadge({ name }: { name: string }) {
  return (
    <Row gap={6} style={styles.trainBadge}>
      <Ionicons name="train-outline" size={15} color={colors.navy} />
      <Text v="smallStrong" color={colors.navy}>
        {name}
      </Text>
    </Row>
  );
}

export function Stepper({
  value,
  min = 1,
  max,
  onChange,
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const { t } = useI18n();
  const btn = (icon: IconName, next: number, enabled: boolean, label: string) => (
    <Pressable
      accessibilityLabel={label}
      disabled={!enabled}
      onPress={() => onChange(next)}
      style={[styles.qtyBtn, !enabled && { opacity: 0.4 }]}
    >
      <Ionicons name={icon} size={18} color={colors.navy} />
    </Pressable>
  );
  return (
    <Row gap={14}>
      {btn("remove", value - 1, value > min, t("common.decrease"))}
      <Text v="heading" style={{ minWidth: 20, textAlign: "center" }}>
        {value}
      </Text>
      {btn("add", value + 1, value < max, t("common.increase"))}
    </Row>
  );
}

/** Native Alert on devices; window.alert/confirm on web (RN Web's Alert is a no-op). */
export function showInfo(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

export function confirmAction(title: string, message: string, okLabel: string, onOk: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: translate("common.cancel"), style: "cancel" },
    { text: okLabel, style: "destructive", onPress: onOk },
  ]);
}

/** Label/value line used in order summaries. */
export function Line({ k, v, color, strong }: { k: string; v: string; color?: string; strong?: boolean }) {
  return (
    <Row align="flex-start">
      <Text v="small" color={strong ? colors.text : colors.text2} style={{ flex: 1 }}>
        {k}
      </Text>
      <Text v={strong ? "bodyStrong" : "smallStrong"} color={color ?? colors.text} style={{ flexShrink: 1, textAlign: "right", maxWidth: "65%" }}>
        {v}
      </Text>
    </Row>
  );
}

export const styles = StyleSheet.create({
  btn: {
    height: 52,
    borderRadius: 14,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    alignSelf: "stretch",
  },
  btnSmall: { height: 36, borderRadius: radius.pill, paddingHorizontal: 14, alignSelf: "auto" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  elevated: { ...shadow.card, borderWidth: 0 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segment: { flexDirection: "row", gap: 4, padding: 4, borderRadius: radius.md, backgroundColor: colors.border },
  segmentItem: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 9 },
  input: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  banner: {
    flexDirection: "row",
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "flex-start",
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.navyLight,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
  },
  stepper: { backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 12 },
  stepDot: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  trainBadge: {
    backgroundColor: colors.navyLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  qtyBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
  },
});
