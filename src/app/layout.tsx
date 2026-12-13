import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Recap",
  description: "함께 보는 리캡",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0b10",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body>
        {/* 모바일 폭 컨테이너: 데스크톱에서도 중앙에 모바일 크기로 표시 */}
        <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-background">
          {children}
        </div>
      </body>
    </html>
  );
}
