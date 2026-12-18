"use client";

import { useState } from "react";
import { formatarBRL, formatarPct } from "@/lib/analise";

const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const rotuloMes = (am: string) => `${NOMES_MES[Number(am.slice(5, 7)) - 1]}/${am.slice(2, 4)}`;

export type Mes = { mes: string; total: number; porFundo: { ticker: string; valor: number }[] };

/** Barras verticais de proventos por mês (uma série), com dica ao passar o mouse e visão em tabela. */
export function BarrasMensais({ meses }: { meses: Mes[] }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const [tabela, setTabela] = useState(false);
  const max = Math.max(...meses.map((m) => m.total), 0);
  const topo = max > 0 ? escalaBonita(max) : 1;

  if (meses.length === 0) return <p className="text-sm text-texto-2">Ainda não há proventos nos últimos 12 meses.</p>;

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button onClick={() => setTabela(!tabela)} className="text-xs text-texto-2 underline-offset-2 hover:underline">
          {tabela ? "Ver gráfico" : "Ver como tabela"}
        </button>
      </div>
      {tabela ? (
        <table className="num w-full text-sm">
          <thead className="text-left text-xs text-texto-2">
            <tr>
              <th className="py-1 font-medium">Mês</th>
              <th className="py-1 text-right font-medium">Recebido</th>
              <th className="py-1 pl-4 font-medium">Por fundo</th>
            </tr>
          </thead>
          <tbody>
            {meses.map((m) => (
              <tr key={m.mes} className="border-t border-grade">
                <td className="py-1.5">{rotuloMes(m.mes)}</td>
                <td className="py-1.5 text-right">{formatarBRL(m.total)}</td>
                <td className="py-1.5 pl-4 text-texto-2">
                  {m.porFundo.map((f) => `${f.ticker} ${formatarBRL(f.valor)}`).join(" · ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative flex h-56 gap-3">
          <div className="num flex flex-col justify-between pb-6 text-right text-[11px] text-texto-2">
            <span>{formatarBRL(topo)}</span>
            <span>{formatarBRL(topo / 2)}</span>
            <span>R$ 0</span>
          </div>
          <div className="relative flex-1">
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
              <div className="border-t border-grade" />
              <div className="border-t border-grade" />
              <div className="border-t border-texto-2/40" />
            </div>
            <div className="absolute inset-x-0 top-0 bottom-0 flex">
              {meses.map((m, i) => (
                <div
                  key={m.mes}
                  className="relative flex flex-1 flex-col items-center"
                  onMouseEnter={() => setAtivo(i)}
                  onMouseLeave={() => setAtivo(null)}
                  onFocus={() => setAtivo(i)}
                  onBlur={() => setAtivo(null)}
                  tabIndex={0}
                  aria-label={`${rotuloMes(m.mes)}: ${formatarBRL(m.total)}`}
                >
                  <div className="flex w-full flex-1 items-end justify-center px-[1px]">
                    <div
                      className="w-full max-w-9 rounded-t bg-serie transition-opacity"
                      style={{ height: `${(m.total / topo) * 100}%`, opacity: ativo === null || ativo === i ? 1 : 0.45 }}
                    />
                  </div>
                  <span className="h-6 pt-1.5 text-[11px] text-texto-2">{rotuloMes(m.mes)}</span>
                  {ativo === i && (
                    <div
                      role="tooltip"
                      className={`num absolute bottom-full z-10 mb-2 w-max max-w-56 rounded-lg border border-borda bg-superficie px-3 py-2 text-xs shadow-lg ${
                        i > meses.length - 4 ? "right-0" : i < 3 ? "left-0" : "left-1/2 -translate-x-1/2"
                      }`}
                    >
                      <p className="font-semibold">
                        {rotuloMes(m.mes)} · {formatarBRL(m.total)}
                      </p>
                      {m.porFundo.map((f) => (
                        <p key={f.ticker} className="mt-0.5 flex justify-between gap-4 text-texto-2">
                          <span>{f.ticker}</span>
                          <span>{formatarBRL(f.valor)}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Barras horizontais com rótulo e valor diretos (dispensa legenda). */
export function BarrasHorizontais({ itens }: { itens: { rotulo: string; pct: number; valor?: number }[] }) {
  return (
    <ul className="space-y-3">
      {itens.map((it) => (
        <li key={it.rotulo} title={it.valor !== undefined ? `${it.rotulo}: ${formatarBRL(it.valor)}` : undefined}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{it.rotulo}</span>
            <span className="num text-texto-2">{formatarPct(it.pct, 1)}</span>
          </div>
          <div className="h-2 rounded-full bg-grade">
            <div className="h-2 rounded-full bg-serie" style={{ width: `${Math.max(it.pct, 1)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function escalaBonita(max: number): number {
  const potencia = 10 ** Math.floor(Math.log10(max));
  for (const f of [1, 2, 2.5, 5, 10]) if (f * potencia >= max) return f * potencia;
  return 10 * potencia;
}
