"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { momentoEtf, PARA_QUE_SERVE, type AnaliseEtf } from "@/lib/acoes";
import type { CategoriaEtf } from "@/lib/bolsa";
import { useBolsa } from "@/lib/usarBolsa";

export default function PaginaEtfs() {
  return (
    <Moldura titulo="ETFs" subtitulo="Fundos de índice da bolsa: com uma cota você compra uma cesta inteira de ações, títulos ou moedas. Separados pelo que cada um faz.">
      <Etfs />
    </Moldura>
  );
}

const ORDEM: CategoriaEtf[] = ["Ações Brasil", "Dividendos", "Exterior", "Renda fixa", "Imobiliário", "Ouro", "Cripto", "Outros"];
const sinal = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${formatarPct(v, 0)}`);

function Etfs() {
  const { bolsa, etfs, porTicker, carregando, erro } = useBolsa();
  const porCategoria = useMemo(() => {
    const m = new Map<CategoriaEtf, AnaliseEtf[]>();
    for (const e of etfs.values()) m.set(e.categoria, [...(m.get(e.categoria) ?? []), e]);
    for (const l of m.values()) l.sort((a, b) => Number(b.indicado) - Number(a.indicado) || (porTicker.get(b.ticker)?.volume ?? 0) - (porTicker.get(a.ticker)?.volume ?? 0));
    return m;
  }, [etfs, porTicker]);
  if (carregando) return <p className="text-sm text-texto-2">Carregando os ETFs…</p>;
  if (erro || !bolsa) return <Aviso>Os dados de ETFs ainda não estão disponíveis. Eles são atualizados junto com os dos fundos, nos dias úteis à noite.</Aviso>;

  return (
    <div className="space-y-6">
      <Aviso>
        Para começar: um ETF de <strong>Ações Brasil</strong> e um de <strong>Exterior</strong> já diversificam bem. Compre todo mês, sem tentar acertar o melhor dia. O
        imposto é de 15% sobre o lucro na venda, sem isenção.
      </Aviso>
      {ORDEM.filter((c) => porCategoria.has(c)).map((c) => (
        <Cartao key={c} titulo={c}>
          <p className="-mt-2 mb-3 text-sm text-texto-2">{PARA_QUE_SERVE[c]}</p>
          <ul className="divide-y divide-borda">
            {porCategoria
              .get(c)!
              .slice(0, 6)
              .map((e) => {
                const a = porTicker.get(e.ticker)!;
                const m = momentoEtf(e);
                return (
                  <li key={e.ticker}>
                    <Link href={`/ativo/?t=${e.ticker}`} className="flex items-center gap-3 py-3 active:bg-fundo">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 font-semibold">
                          {e.ticker}
                          {e.indicado && <span className="rounded-md bg-serie/10 px-2 py-0.5 text-xs font-semibold text-serie">Mais indicado</span>}
                        </p>
                        <p className="truncate text-xs text-texto-2">{a.nome}</p>
                        <p className="num mt-0.5 text-xs text-texto-2">
                          12 meses {sinal(e.retorno12m)} · 3 anos {sinal(e.retorno3a)}
                          {m?.bom && <span className="text-bom"> · abaixo da média</span>}
                        </p>
                      </div>
                      <div className="num shrink-0 text-right text-sm font-semibold">{formatarBRL(a.preco)}</div>
                      <span className="text-lg text-texto-2" aria-hidden>
                        ›
                      </span>
                    </Link>
                  </li>
                );
              })}
          </ul>
        </Cartao>
      ))}
      <p className="text-xs text-texto-2">
        “Mais indicado” é o ETF mais negociado da categoria com pelo menos 3 anos de bolsa: costuma ter a menor diferença entre preço de compra e de venda. Retornos
        pelo preço da cota (os ETFs que reinvestem dividendos já os incluem no preço).
      </p>
    </div>
  );
}
