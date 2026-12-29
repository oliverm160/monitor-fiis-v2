import type { Metadata, Viewport } from "next";
import { AvisoSemInternet, RegistrarApp } from "@/components/Instalar";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "Monitor de FIIs",
  description: "Carteira, radar de oportunidades e simulador de aportes em fundos imobiliários",
  robots: { index: false, follow: false },
  icons: { icon: `${BASE}/icone-32.png`, apple: `${BASE}/apple-touch-icon.png` },
  // No iPhone, o app instalado abre em tela cheia, com a barra de status sobre a cor do site
  appleWebApp: { capable: true, title: "FIIs", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // usa a tela toda no iPhone; o site respeita as áreas seguras (notch e barra de gestos)
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#191919" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <AvisoSemInternet />
        {children}
        <RegistrarApp />
      </body>
    </html>
  );
}
