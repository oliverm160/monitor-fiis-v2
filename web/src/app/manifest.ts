import type { MetadataRoute } from "next";

// Permite instalar o site como app no celular (tela inicial, sem a barra do navegador)
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Monitor de FIIs",
    short_name: "FIIs",
    description: "Sua carteira de fundos imobiliários: renda, indicações de compra e simulações.",
    lang: "pt-BR",
    start_url: `${BASE}/`,
    scope: `${BASE}/`,
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f7f9",
    theme_color: "#257de0",
    icons: [
      { src: `${BASE}/icone-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${BASE}/icone-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${BASE}/icone-mascaravel-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Minha renda", url: `${BASE}/renda/` },
      { name: "Recomendações", url: `${BASE}/recomendacoes/` },
      { name: "Radar", url: `${BASE}/radar/` },
    ],
  };
}
