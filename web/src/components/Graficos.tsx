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
        <button onClick={() => setTabela(!tabela)} className="-my-2 py-2 text-xs text-texto-2 underline-offset-2 hover:underline">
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
                  className="relative flex min-w-0 flex-1 flex-col items-center"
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
                  <span className={`h-6 whitespace-nowrap pt-1.5 text-[11px] text-texto-2 ${(meses.length - 1 - i) % 2 ? "invisible sm:visible" : ""}`}>{rotuloMes(m.mes)}</span>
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

/** Linha de uma série ao longo dos meses (ex.: VP por cota), com dica ao passar o mouse e visão em tabela. */
export function LinhaMensal({ pontos, formatar = formatarBRL }: { pontos: { mes: string; valor: number }[]; formatar?: (v: number) => string }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const [tabela, setTabela] = useState(false);
  if (pontos.length < 2) return <p className="text-sm text-texto-2">Ainda não há histórico suficiente.</p>;

  const L = 640;
  const A = 200;
  const m = { esq: 64, dir: 12, topo: 12, base: 28 };
  const valores = pontos.map((p) => p.valor);
  const folga = (Math.max(...valores) - Math.min(...valores)) * 0.15 || Math.max(...valores) * 0.05;
  const min = Math.min(...valores) - folga;
  const max = Math.max(...valores) + folga;
  const x = (i: number) => m.esq + (i * (L - m.esq - m.dir)) / (pontos.length - 1);
  const y = (v: number) => m.topo + ((max - v) * (A - m.topo - m.base)) / (max - min);
  const caminho = pontos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join(" ");
  const marcas = [min + folga, (min + max) / 2, max - folga];
  // Até 6 rótulos de mês, para não encavalar em históricos longos; com muitos pontos, só a linha (o ponto aparece ao passar o dedo)
  const passo = Math.max(1, Math.ceil(pontos.length / 6));
  const comRotulo = (i: number) => (i === pontos.length - 1 ? true : i % passo === 0 && pontos.length - 1 - i >= passo / 2);
  const muitos = pontos.length > 24;
  const larguraAlvo = Math.max(6, (L - m.esq - m.dir) / (pontos.length - 1));

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button onClick={() => setTabela(!tabela)} className="-my-2 py-2 text-xs text-texto-2 underline-offset-2 hover:underline">
          {tabela ? "Ver gráfico" : "Ver como tabela"}
        </button>
      </div>
      {tabela ? (
        <table className="num w-full text-sm">
          <thead className="text-left text-xs text-texto-2">
            <tr>
              <th className="py-1 font-medium">Mês</th>
              <th className="py-1 text-right font-medium">Valor</th>
            </tr>
          </thead>
          <tbody>
            {pontos.map((p) => (
              <tr key={p.mes} className="border-t border-borda">
                <td className="py-1">{rotuloMes(p.mes)}</td>
                <td className="py-1 text-right">{formatar(p.valor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${L} ${A}`} className="w-full" role="img" aria-label="Gráfico de linha mês a mês" onMouseLeave={() => setAtivo(null)}>
            {marcas.map((v) => (
              <g key={v}>
                <line x1={m.esq} x2={L - m.dir} y1={y(v)} y2={y(v)} stroke="var(--grade)" />
                <text x={m.esq - 8} y={y(v) + 4} textAnchor="end" className="num fill-[var(--texto-2)] text-[11px]">
                  {formatar(v)}
                </text>
              </g>
            ))}
            {pontos.map((p, i) =>
              comRotulo(i) ? (
                <text key={p.mes} x={x(i)} y={A - 8} textAnchor={i === pontos.length - 1 ? "end" : "middle"} className="fill-[var(--texto-2)] text-[11px]">
                  {rotuloMes(p.mes)}
                </text>
              ) : null,
            )}
            <path d={caminho} fill="none" stroke="var(--serie-1)" strokeWidth={2} strokeLinejoin="round" />
            {pontos.map((p, i) => (
              <g key={p.mes} onMouseEnter={() => setAtivo(i)}>
                <rect x={x(i) - Math.min(14, larguraAlvo / 2)} y={m.topo} width={Math.min(28, larguraAlvo)} height={A - m.topo - m.base} fill="transparent" />
                {(!muitos || ativo === i) && (
                  <circle cx={x(i)} cy={y(p.valor)} r={ativo === i ? 5 : 4} fill="var(--serie-1)" stroke="var(--superficie)" strokeWidth={2} />
                )}
              </g>
            ))}
          </svg>
          {ativo !== null && (
            <div
              className="num pointer-events-none absolute -translate-x-1/2 rounded-md border border-borda bg-superficie px-2 py-1 text-xs shadow-sm"
              style={{ left: `${(x(ativo) / L) * 100}%`, top: 0 }}
            >
              {rotuloMes(pontos[ativo].mes)}: <strong>{formatar(pontos[ativo].valor)}</strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
