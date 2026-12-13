import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({ variable: "--font-sans-kr", subsets: ["latin"], weight: ["400", "500", "700", "800", "900"], display: "swap" });

export const metadata: Metadata = {
  title: "Recap",
  description: "함께 보는 리캡",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#241C1E",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${notoSansKr.variable} antialiased`}>
      <body>
        {/* 모바일 폭 컨테이너: 데스크톱에서도 중앙에 모바일 크기로 표시 */}
        <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-background">
          {children}
        </div>
      </body>
    </html>
  );
}
