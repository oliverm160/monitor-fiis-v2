"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { formatarDataHora, useMercado } from "@/lib/dados";

const MENU = [
  { href: "/", rotulo: "Carteira" },
  { href: "/renda", rotulo: "Renda" },
  { href: "/recomendacoes", rotulo: "Recomendações" },
  { href: "/radar", rotulo: "Radar" },
  { href: "/aporte", rotulo: "Aporte" },
  { href: "/fundos", rotulo: "Fundos" },
  { href: "/comparar", rotulo: "Comparar" },
] as const;

// Com trailingSlash, a rota chega como "/radar/"
const ativo = (rota: string, href: string) => rota.replace(/\/$/, "") === href.replace(/\/$/, "");

/** Moldura das páginas: cabeçalho, menu e data dos dados de mercado. */
export function Moldura({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: ReactNode }) {
  const rota = usePathname();
  const { geradoEm } = useMercado();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-borda bg-superficie/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span aria-hidden className="grid h-7 w-7 place-items-center rounded-md bg-serie text-sm text-white">F</span>
            Monitor de FIIs
          </Link>
          <nav className="flex gap-1 overflow-x-auto text-sm">
            {MENU.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                aria-current={ativo(rota, m.href) ? "page" : undefined}
                className={`rounded-md px-3 py-1.5 whitespace-nowrap transition-colors ${
                  ativo(rota, m.href) ? "bg-fundo font-medium text-texto" : "text-texto-2 hover:text-texto"
                }`}
              >
                {m.rotulo}
              </Link>
            ))}
          </nav>
          <p className="ml-auto hidden text-xs whitespace-nowrap text-texto-2 md:block" title="Cotações do último pregão e informes da CVM">
            {geradoEm ? `Dados de ${formatarDataHora(geradoEm)}` : ""}
          </p>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-sm text-texto-2">{subtitulo}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}

export function Cartao({ titulo, children, acao }: { titulo?: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="rounded-xl border border-borda bg-superficie p-5">
      {(titulo || acao) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {titulo && <h2 className="text-sm font-semibold">{titulo}</h2>}
          {acao}
        </div>
      )}
      {children}
    </section>
  );
}

export function Indicador({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: string; detalhe?: string; tom?: "bom" | "ruim" }) {
  return (
    <div className="rounded-xl border border-borda bg-superficie p-5">
      <p className="text-xs font-medium tracking-wide text-texto-2 uppercase">{rotulo}</p>
      <p className="num mt-2 text-2xl font-semibold">{valor}</p>
      {detalhe && (
        <p className={`num mt-1 text-sm ${tom === "bom" ? "text-bom" : tom === "ruim" ? "text-ruim" : "text-texto-2"}`}>
          {tom === "bom" ? "▲ " : tom === "ruim" ? "▼ " : ""}
          {detalhe}
        </p>
      )}
    </div>
  );
}

export function Aviso({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex gap-2 rounded-lg bg-aviso-fundo px-4 py-3 text-sm text-aviso-texto">
      <span aria-hidden>⚠</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
