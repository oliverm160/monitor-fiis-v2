"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BotaoInstalar } from "@/components/Instalar";
import { formatarDataHora, useMercado } from "@/lib/dados";
import { pregoesAtrasados } from "@/lib/datas";

type Item = { href: string; rotulo: string; curto: string; longo?: string; icone: keyof typeof ICONES };

const MENU: Item[] = [
  { href: "/", rotulo: "Carteira", curto: "Carteira", icone: "carteira" },
  { href: "/renda", rotulo: "Renda", curto: "Renda", icone: "renda" },
  { href: "/recomendacoes", rotulo: "Recomendações", curto: "Indicações", icone: "estrela" },
  { href: "/radar", rotulo: "Radar", curto: "Radar", icone: "radar" },
  { href: "/aporte", rotulo: "Aporte", curto: "Aporte", icone: "aporte" },
  { href: "/acoes", rotulo: "Ações", curto: "Ações", icone: "acoes" },
  { href: "/etfs", rotulo: "ETFs", curto: "ETFs", icone: "etf" },
  { href: "/calculadora", rotulo: "Calculadora", curto: "Calculadora", longo: "Calculadora de proventos", icone: "calculadora" },
  { href: "/alertas", rotulo: "Alertas", curto: "Alertas", icone: "sino" },
  { href: "/ir", rotulo: "IR", curto: "IR", longo: "Operações e IR", icone: "recibo" },
  { href: "/fundos", rotulo: "Fundos", curto: "Fundos", icone: "lista" },
  { href: "/comparar", rotulo: "Comparar", curto: "Comparar", icone: "comparar" },
];
// No celular, 4 atalhos na barra de baixo; o resto fica em "Mais"
const NA_BARRA = MENU.slice(0, 4);
const NO_MAIS = MENU.slice(4);

// Ícones de traço simples (24x24), no estilo dos apps de celular
const ICONES = {
  carteira: "M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9ZM16 12h2M3 9h18",
  renda: "M4 19V5m0 14h16M8 15l3-4 3 2 5-6",
  estrela: "m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.4l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8L12 4Z",
  radar: "M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 12l5-5",
  aporte: "M12 5v14M5 12h14",
  lista: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  comparar: "M8 4v16M16 4v16M4 8h8M12 16h8",
  calculadora: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h.01M12 18h4",
  acoes: "M4 20h16M7 16V9M12 16V5M17 16v-4",
  etf: "M12 3 3 8l9 5 9-5-9-5ZM3 13l9 5 9-5M3 17.5l9 5 9-5",
  sino: "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16ZM10 20a2 2 0 0 0 4 0",
  recibo: "M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6M9 16h3",
  mais: "M5 12h.01M12 12h.01M19 12h.01",
  fechar: "M6 6l12 12M18 6 6 18",
} as const;

export function Icone({ nome, className = "h-6 w-6" }: { nome: keyof typeof ICONES; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={nome === "mais" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={ICONES[nome]} />
    </svg>
  );
}

// Com trailingSlash, a rota chega como "/radar/". A página de um fundo conta como "Fundos".
const ativo = (rota: string, href: string) => {
  const r = rota.replace(/\/$/, "") || "/";
  const h = href.replace(/\/$/, "") || "/";
  return r === h || (h === "/fundos" && r === "/fundo");
};

/** Moldura das páginas: cabeçalho, menu (em cima no computador, embaixo no celular) e data dos dados. */
export function Moldura({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: ReactNode }) {
  const rota = usePathname();
  const { geradoEm } = useMercado();
  const [maisAberto, setMaisAberto] = useState(false);
  const maisAtivo = NO_MAIS.some((m) => ativo(rota, m.href));

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-borda bg-superficie/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight whitespace-nowrap">
            <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-serie text-sm font-bold text-white shadow-sm">
              F
            </span>
            Monitor de FIIs
          </Link>
          <nav className="hidden gap-1 text-sm md:flex" aria-label="Menu principal">
            {MENU.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                aria-current={ativo(rota, m.href) ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 whitespace-nowrap transition-colors ${
                  ativo(rota, m.href) ? "bg-fundo font-medium text-texto" : "text-texto-2 hover:text-texto"
                }`}
              >
                {m.rotulo}
              </Link>
            ))}
          </nav>
          <p className="ml-auto text-right text-[11px] leading-tight text-texto-2 lg:text-xs" title="Cotações do último pregão e informes da CVM">
            {geradoEm ? (
              <>
                <span className="hidden lg:inline">Dados de </span>
                {formatarDataHora(geradoEm)}
              </>
            ) : (
              ""
            )}
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 md:py-8">
        <AvisoAtraso geradoEm={geradoEm} />
        <div className="mb-5 md:mb-6">
          <h1 className="text-[1.65rem] leading-tight font-bold tracking-tight md:text-2xl md:font-semibold">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-sm text-texto-2">{subtitulo}</p>}
        </div>
        {children}
      </main>

      {/* Celular: barra de abas fixa embaixo, como num app */}
      <nav
        aria-label="Menu principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-borda bg-superficie/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {NA_BARRA.map((m) => (
            <li key={m.href}>
              <AbaInferior href={m.href} rotulo={m.curto} icone={m.icone} ativa={ativo(rota, m.href)} />
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setMaisAberto(true)}
              aria-expanded={maisAberto}
              aria-haspopup="dialog"
              className={`flex h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${maisAtivo ? "text-serie" : "text-texto-2"}`}
            >
              <Icone nome="mais" />
              Mais
            </button>
          </li>
        </ul>
      </nav>

      {maisAberto && <PainelMais rota={rota} geradoEm={geradoEm} fechar={() => setMaisAberto(false)} />}
    </div>
  );
}

function AbaInferior({ href, rotulo, icone, ativa }: { href: string; rotulo: string; icone: Item["icone"]; ativa: boolean }) {
  return (
    <Link
      href={href}
      aria-current={ativa ? "page" : undefined}
      className={`flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${ativa ? "text-serie" : "text-texto-2"}`}
    >
      <span className={`grid h-8 w-14 place-items-center rounded-full transition-colors ${ativa ? "bg-serie/12" : ""}`}>
        <Icone nome={icone} />
      </span>
      {rotulo}
    </Link>
  );
}

/** Painel que sobe de baixo com as outras páginas. Fecha no fundo escuro, no X ou com Esc. */
function PainelMais({ rota, geradoEm, fechar }: { rota: string; geradoEm: string | null; fechar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [fechar]);

  return (
    <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Mais páginas">
      <button type="button" aria-label="Fechar" onClick={fechar} className="absolute inset-0 bg-black/40 animate-[aparecer_150ms_ease-out]" />
      <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-superficie px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl animate-[subir_200ms_ease-out]">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-borda" aria-hidden />
        <div className="mb-2 flex items-center justify-between">
          <p className="text-lg font-semibold">Mais</p>
          <button type="button" onClick={fechar} aria-label="Fechar" className="grid h-10 w-10 place-items-center rounded-full bg-fundo text-texto-2">
            <Icone nome="fechar" className="h-5 w-5" />
          </button>
        </div>
        <ul className="divide-y divide-grade">
          {NO_MAIS.map((m) => (
            <li key={m.href}>
              <Link
                href={m.href}
                onClick={fechar}
                aria-current={ativo(rota, m.href) ? "page" : undefined}
                className={`flex min-h-14 items-center gap-3 text-base ${ativo(rota, m.href) ? "font-semibold text-serie" : ""}`}
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-fundo">
                  <Icone nome={m.icone} className="h-5 w-5" />
                </span>
                {m.longo ?? m.rotulo}
                <span className="ml-auto text-texto-2" aria-hidden>
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <BotaoInstalar />
        {geradoEm && <p className="mt-3 text-center text-xs text-texto-2">Dados de {formatarDataHora(geradoEm)}</p>}
      </div>
    </div>
  );
}

export function Cartao({ titulo, children, acao }: { titulo?: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-borda bg-superficie p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] sm:p-5">
      {(titulo || acao) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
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
    <div className="min-w-0 rounded-2xl border border-borda bg-superficie p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] sm:p-5">
      <p className="text-[11px] font-medium tracking-wide text-texto-2 uppercase sm:text-xs">{rotulo}</p>
      <p className="num mt-1.5 truncate text-lg font-semibold sm:mt-2 sm:text-2xl">{valor}</p>
      {detalhe && (
        <p className={`num mt-1 text-xs sm:text-sm ${tom === "bom" ? "text-bom" : tom === "ruim" ? "text-ruim" : "text-texto-2"}`}>
          {tom === "bom" ? "▲ " : tom === "ruim" ? "▼ " : ""}
          {detalhe}
        </p>
      )}
    </div>
  );
}

export function Aviso({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex gap-2 rounded-xl bg-aviso-fundo px-4 py-3 text-sm text-aviso-texto">
      <span aria-hidden>⚠</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Avisa quando a atualização automática dos dados deixou de rodar em um ou mais pregões. */
function AvisoAtraso({ geradoEm }: { geradoEm: string | null }) {
  const [faltam, setFaltam] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- depende do relógio do aparelho
    setFaltam(geradoEm ? pregoesAtrasados(geradoEm, new Date()) : 0);
  }, [geradoEm]);
  if (!geradoEm || faltam === 0) return null;
  return (
    <div role="status" className="mb-5 flex gap-2 rounded-xl bg-aviso-fundo px-4 py-3 text-sm text-aviso-texto">
      <span aria-hidden>⏱</span>
      <p>
        <strong>Dados de {formatarDataHora(geradoEm)}</strong>: {faltam === 1 ? "falta a atualização do último pregão" : `faltam as atualizações de ${faltam} pregões`}.
        Cotações e proventos podem estar desatualizados. Se continuar assim, veja o aviso aberto no GitHub do projeto (aba Issues).
      </p>
    </div>
  );
}
