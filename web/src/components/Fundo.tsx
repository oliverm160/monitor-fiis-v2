"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { Acao, Motivo } from "@/lib/recomendacao";

/** Endereço da página de detalhes de um fundo. */
export const hrefFundo = (ticker: string) => `/fundo/?t=${ticker}`;

/** Código do fundo clicável, que abre a análise completa. */
export function LinkFundo({ ticker, children, className }: { ticker: string; children?: ReactNode; className?: string }) {
  return (
    <Link href={hrefFundo(ticker)} className={className ?? "font-medium text-serie hover:underline"} title={`Ver análise completa de ${ticker}`}>
      {children ?? ticker}
    </Link>
  );
}

const ESTILO_ACAO: Record<Acao, { icone: string; classe: string }> = {
  Comprar: { icone: "▲", classe: "text-bom" },
  Aumentar: { icone: "▲", classe: "text-bom" },
  Observar: { icone: "●", classe: "text-texto-2" },
  Manter: { icone: "●", classe: "text-texto-2" },
  Evitar: { icone: "▼", classe: "text-ruim" },
  Revisar: { icone: "▼", classe: "text-ruim" },
};

export function SeloAcao({ acao, grande }: { acao: Acao; grande?: boolean }) {
  const e = ESTILO_ACAO[acao];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border border-borda font-semibold ${grande ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs"} ${e.classe}`}
    >
      <span aria-hidden>{e.icone}</span>
      {acao}
    </span>
  );
}

const ICONE_MOTIVO: Record<Motivo["tipo"], { icone: string; classe: string; rotulo: string }> = {
  positivo: { icone: "✓", classe: "text-bom", rotulo: "Ponto positivo" },
  atencao: { icone: "!", classe: "text-aviso-texto", rotulo: "Atenção" },
  grave: { icone: "✕", classe: "text-ruim", rotulo: "Problema grave" },
  info: { icone: "i", classe: "text-texto-2", rotulo: "Informação" },
};

export function ListaMotivos({ motivos, limite }: { motivos: Motivo[]; limite?: number }) {
  const lista = limite ? motivos.slice(0, limite) : motivos;
  return (
    <ul className="mt-3 space-y-1 text-sm">
      {lista.map((m) => {
        const e = ICONE_MOTIVO[m.tipo];
        return (
          <li key={m.texto} className="flex gap-2">
            <span className={`w-3 shrink-0 text-center font-bold ${e.classe}`} title={e.rotulo} aria-label={e.rotulo}>
              {e.icone}
            </span>
            <span>{m.texto}</span>
          </li>
        );
      })}
      {limite && motivos.length > limite && <li className="pl-5 text-xs text-texto-2">e mais {motivos.length - limite}</li>}
    </ul>
  );
}

/**
 * Linha de fundo para o celular: a linha inteira é tocável e abre a análise do fundo.
 * À esquerda o código e uma descrição; à direita os números principais; embaixo, detalhes.
 */
export function LinhaToque(p: { ticker: string; sub: ReactNode; direita: ReactNode; abaixo?: ReactNode; marca?: ReactNode; acao?: ReactNode }) {
  return (
    <li className="flex items-center">
      <Link href={hrefFundo(p.ticker)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 active:bg-fundo">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-semibold">
            {p.ticker}
            {p.marca}
          </p>
          <p className="truncate text-xs text-texto-2">{p.sub}</p>
          {p.abaixo && <div className="num mt-1 text-xs text-texto-2">{p.abaixo}</div>}
        </div>
        <div className="num shrink-0 text-right text-sm">{p.direita}</div>
        <span className="text-lg text-texto-2" aria-hidden>
          ›
        </span>
      </Link>
      {p.acao}
    </li>
  );
}
