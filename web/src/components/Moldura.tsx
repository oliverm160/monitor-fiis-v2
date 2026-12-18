"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { supabase, useSessao } from "@/lib/dados";

const MENU = [
  { href: "/", rotulo: "Carteira" },
  { href: "/recomendacoes", rotulo: "Recomendações" },
  { href: "/radar", rotulo: "Radar" },
  { href: "/aporte", rotulo: "Aporte" },
  { href: "/fundos", rotulo: "Fundos" },
] as const;

// Com trailingSlash, a rota chega como "/radar/"
const ativo = (rota: string, href: string) => rota.replace(/\/$/, "") === href.replace(/\/$/, "");

/** Moldura das páginas logadas: cabeçalho, menu e bloqueio para quem não entrou. */
export function Moldura({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: ReactNode }) {
  const sessao = useSessao();
  const router = useRouter();
  const rota = usePathname();

  useEffect(() => {
    if (sessao === null) router.replace("/login");
  }, [sessao, router]);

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
          <button
            onClick={() => supabase().auth.signOut()}
            className="ml-auto text-sm text-texto-2 hover:text-texto"
          >
            Sair
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-sm text-texto-2">{subtitulo}</p>}
        </div>
        {sessao ? children : <Esqueleto />}
      </main>
    </div>
  );
}

export function Esqueleto() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-xl border border-borda bg-superficie" />
      ))}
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
    <div role="status" className="rounded-lg bg-aviso-fundo px-4 py-3 text-sm text-aviso-texto">
      <span aria-hidden>⚠ </span>
      {children}
    </div>
  );
}
