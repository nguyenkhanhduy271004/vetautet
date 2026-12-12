import type { Metadata } from "next";
import { Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/auth-context";
import { NavBar } from "@/components/NavBar";
import { SiteFooter } from "@/components/SiteFooter";
import { RoleGate } from "@/components/RoleGate";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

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

export const metadata: Metadata = {
  title: "vetautet.vn — Đặt vé tàu Tết & Vé tàu hỏa trực tuyến",
  description:
    "Hệ thống đặt vé tàu hỏa trực tuyến nhanh chóng, giá vé minh bạch, giữ chỗ tức thì và xuất vé điện tử QR trên toàn tuyến Đường sắt Việt Nam.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${beVietnamPro.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        {/* Sets the theme attribute before first paint - avoids a light/dark flash on load. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <AuthProvider>
          <RoleGate>
            <NavBar />
            <main className="flex-1">{children}</main>
            <SiteFooter />
          </RoleGate>
        </AuthProvider>
      </body>
    </html>
  );
}
