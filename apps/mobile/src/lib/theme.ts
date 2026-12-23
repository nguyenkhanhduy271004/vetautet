// Design tokens shared with the Figma file "Vé Tàu Tết — Mobile UI" (Color collection + text styles)
// and the web FE (apps/web/src/app/globals.css).

export const colors = {
  navy: "#003c71",
  navyDark: "#00294d",
  navyLight: "#e6f0fa",
  vermilion: "#c2410c",
  vermilionLight: "#fbeee6",
  tetRed: "#b91c1c",
  gold: "#f5b301",
  goldLight: "#fff6db",
  success: "#0d8a4e",
  successLight: "#e6f7ee",
  warning: "#b45309",
  warningLight: "#fef3c7",
  danger: "#d92d20",
  dangerLight: "#fee4e2",
  bg: "#f5f7fa",
  surface: "#ffffff",
  border: "#e3e8ef",
  text: "#101828",
  text2: "#475467",
  text3: "#667085",
  disabled: "#d0d5dd",
  mapLand: "#d5e3f1",
  mapServed: "#8fbbe2",
  coachIdle: "#7fb0dc",
  seatBooked: "#d4501c",
  seatBack: "#8f8756",
} as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export const type = {
  display: { fontSize: 24, lineHeight: 32, fontWeight: "700" },
  title: { fontSize: 20, lineHeight: 28, fontWeight: "700" },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 22, fontWeight: "400" },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: "600" },
  small: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  smallStrong: { fontSize: 13, lineHeight: 18, fontWeight: "600" },
  caption: { fontSize: 11, lineHeight: 14, fontWeight: "500" },
  captionStrong: { fontSize: 11, lineHeight: 14, fontWeight: "700" },
  price: { fontSize: 22, lineHeight: 28, fontWeight: "800" },
} as const;

export const shadow = {
  card: {
    shadowColor: "#101828",
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
} as const;

export const navyGradient = [colors.navy, colors.navyDark] as const;
export const tetGradient = [colors.tetRed, colors.vermilion] as const;
