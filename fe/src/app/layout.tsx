import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/auth-context";
import { NavBar } from "@/components/NavBar";
import { SiteFooter } from "@/components/SiteFooter";
import { RoleGate } from "@/components/RoleGate";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { I18nProvider } from "@/i18n/i18n-provider";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "@/i18n/config";

async function requestLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const META: Record<Locale, Metadata> = {
  vi: {
    title: "vetautet.vn — Đặt vé tàu Tết & Vé tàu hỏa trực tuyến",
    description:
      "Hệ thống đặt vé tàu hỏa trực tuyến nhanh chóng, giá vé minh bạch, giữ chỗ tức thì và xuất vé điện tử QR trên toàn tuyến Đường sắt Việt Nam.",
  },
  en: {
    title: "vetautet.vn — Tet & Vietnam railway tickets online",
    description:
      "Book Vietnam Railways tickets online: transparent fares, instant seat holds and QR e-tickets across the whole network.",
  },
};

export async function generateMetadata(): Promise<Metadata> {
  return META[await requestLocale()];
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await requestLocale();
  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${beVietnamPro.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        {/* Sets the theme attribute before first paint - avoids a light/dark flash on load. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <I18nProvider initialLocale={locale}>
        <AuthProvider>
          <RoleGate>
            <NavBar />
            <main className="flex-1">{children}</main>
            <SiteFooter />
            <ChatWidget />
          </RoleGate>
        </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
