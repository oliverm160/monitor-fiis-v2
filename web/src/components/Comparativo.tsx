"use client";

// Carteira x IFIX x CDI: retorno acumulado (base 100) em linhas, com dica ao tocar e visão em tabela.
import { useEffect, useMemo, useRef, useState } from "react";
import { Cartao } from "@/components/Moldura";
import { formatarPct } from "@/lib/analise";
import { compararCarteira, type Ponto } from "@/lib/comparativo";
import type { FundoMercado, Posicao } from "@/lib/dados";
import type { Indices } from "@/lib/mercado";

const SERIES = [
  { chave: "carteira", nome: "Sua carteira", cor: "var(--serie-1)" },
  { chave: "ifix", nome: "IFIX", cor: "var(--serie-2)" },
  { chave: "cdi", nome: "CDI", cor: "var(--serie-3)" },
] as const;

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const rotuloMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const pct = (base100: number) => `${base100 >= 100 ? "+" : ""}${formatarPct(base100 - 100, 1)}`;

export function CartaoComparativo({ posicoes, porTicker, indices }: { posicoes: Posicao[]; porTicker: Map<string, FundoMercado>; indices?: Indices }) {
  const [meses, setMeses] = useState(12);
  const [tabela, setTabela] = useState(false);
  const r = useMemo(() => (indices ? compararCarteira(posicoes, porTicker, indices, meses) : null), [posicoes, porTicker, indices, meses]);
  if (!indices) return null;

  const fim = r?.pontos.at(-1);
  const vencedor = fim ? SERIES.reduce((a, b) => (fim[b.chave] > fim[a.chave] ? b : a)) : null;

  return (
    <Cartao
      titulo="Sua carteira x IFIX x CDI"
      acao={
        <div role="radiogroup" aria-label="Período" className="grid grid-cols-2 gap-1 rounded-xl bg-fundo p-1 text-sm">
          {[12, 24].map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={meses === m}
              onClick={() => setMeses(m)}
              className={`min-h-9 rounded-lg px-3 ${meses === m ? "bg-superficie font-medium shadow-sm" : "text-texto-2"}`}
            >
              {m} meses
            </button>
          ))}
        </div>
      }
    >
      {!r || !fim ? (
        <p className="text-sm text-texto-2">Ainda não há histórico de preços suficiente para os fundos da sua carteira.</p>
      ) : (
        <>
          <dl className="num mb-4 grid grid-cols-3 gap-2">
            {SERIES.map((s) => (
              <div key={s.chave} className="min-w-0">
                <dt className="flex items-center gap-1.5 text-xs text-texto-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.cor }} aria-hidden />
                  <span className="truncate">{s.nome}</span>
                </dt>
                <dd className={`text-lg font-semibold sm:text-xl ${fim[s.chave] < 100 ? "text-ruim" : ""}`}>{pct(fim[s.chave])}</dd>
              </div>
            ))}
          </dl>
          <p className="mb-3 text-sm text-texto-2">
            {vencedor?.chave === "carteira"
              ? `Nos últimos ${meses} meses, a sua carteira rendeu mais que o IFIX e o CDI.`
              : `Nos últimos ${meses} meses, o ${vencedor?.nome} rendeu mais que a sua carteira (${pct(fim.carteira)} contra ${pct(fim[vencedor!.chave])}).`}
          </p>
          <div className="mb-1 flex justify-end">
            <button type="button" onClick={() => setTabela(!tabela)} className="-my-2 py-2 text-xs text-texto-2 underline-offset-2 hover:underline">
              {tabela ? "Ver gráfico" : "Ver como tabela"}
            </button>
          </div>
          {tabela ? <Tabela pontos={r.pontos} /> : <Linhas pontos={r.pontos} />}
          <p className="mt-3 text-xs text-texto-2">
            Simulação: como se você tivesse as cotas de hoje desde {rotuloMes(r.pontos[0].mes)}, somando valorização e proventos (sem reinvestir). O IFIX é
            medido pelo XFIX11, fundo de índice que segue o IFIX e reinveste os proventos.
            {r.fora.length > 0 && ` Fora da conta (sem cotação no início do período): ${r.fora.join(", ")}.`}
            {r.cdiEstimadoDesde && ` CDI de ${rotuloMes(r.cdiEstimadoDesde)} em diante estimado pela taxa do último mês publicado.`}
          </p>
        </>
      )}
    </Cartao>
  );
}

function Tabela({ pontos }: { pontos: Ponto[] }) {
  return (
    <table className="num w-full text-sm">
      <thead className="text-left text-xs text-texto-2">
        <tr>
          <th className="py-1 font-medium">Mês</th>
          {SERIES.map((s) => (
            <th key={s.chave} className="py-1 text-right font-medium">
              {s.nome}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {pontos.map((p) => (
          <tr key={p.mes} className="border-t border-grade">
            <td className="py-1.5">{rotuloMes(p.mes)}</td>
            {SERIES.map((s) => (
              <td key={s.chave} className="py-1.5 text-right">
                {pct(p[s.chave])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const ALTURA = 220;
const MARGEM = { topo: 10, direita: 12, baixo: 24, esquerda: 44 };

function Linhas({ pontos }: { pontos: Ponto[] }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  const [ativo, setAtivo] = useState<number | null>(null);
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => setLargura(e.contentRect.width));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const valores = pontos.flatMap((p) => SERIES.map((s) => p[s.chave]));
  const passo = escolherPasso(Math.max(...valores) - Math.min(...valores, 100));
  const min = Math.floor(Math.min(...valores, 100) / passo) * passo;
  const max = Math.ceil(Math.max(...valores, 100) / passo) * passo;
  const w = Math.max(largura - MARGEM.esquerda - MARGEM.direita, 10);
  const h = ALTURA - MARGEM.topo - MARGEM.baixo;
  const x = (i: number) => MARGEM.esquerda + (i / (pontos.length - 1)) * w;
  const y = (v: number) => MARGEM.topo + (1 - (v - min) / (max - min || 1)) * h;
  const marcas: number[] = [];
  for (let v = min; v <= max + 1e-9; v += passo) marcas.push(v);
  const meio = Math.floor((pontos.length - 1) / 2);

  function mover(clientX: number) {
    const el = caixa.current;
    if (!el) return;
    const rel = clientX - el.getBoundingClientRect().left - MARGEM.esquerda;
    setAtivo(Math.max(0, Math.min(pontos.length - 1, Math.round((rel / w) * (pontos.length - 1)))));
  }

  const p = ativo !== null ? pontos[ativo] : null;
  return (
    <div
      ref={caixa}
      className="relative touch-pan-y select-none"
      style={{ height: ALTURA }}
      onPointerMove={(e) => mover(e.clientX)}
      onPointerDown={(e) => mover(e.clientX)}
      onPointerLeave={() => setAtivo(null)}
    >
      {largura > 0 && (
        <svg width={largura} height={ALTURA} role="img" aria-label="Retorno acumulado da carteira, do IFIX e do CDI, mês a mês">
          {marcas.map((v) => (
            <g key={v}>
              <line x1={MARGEM.esquerda} x2={largura - MARGEM.direita} y1={y(v)} y2={y(v)} stroke={v === 100 ? "var(--texto-2)" : "var(--grade)"} strokeOpacity={v === 100 ? 0.5 : 1} />
              <text x={MARGEM.esquerda - 6} y={y(v)} dy="0.32em" textAnchor="end" className="num fill-texto-2 text-[11px]">
                {v === 100 ? "0%" : pct(v).replace(",0%", "%")}
              </text>
            </g>
          ))}
          {[0, meio, pontos.length - 1].map((i) => (
            <text key={i} x={x(i)} y={ALTURA - 6} textAnchor={i === 0 ? "start" : i === pontos.length - 1 ? "end" : "middle"} className="fill-texto-2 text-[11px]">
              {rotuloMes(pontos[i].mes)}
            </text>
          ))}
          {SERIES.map((s) => (
            <polyline
              key={s.chave}
              fill="none"
              stroke={s.cor}
              strokeWidth={s.chave === "carteira" ? 2.5 : 2}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={pontos.map((pt, i) => `${x(i)},${y(pt[s.chave])}`).join(" ")}
            />
          ))}
          {p && (
            <>
              <line x1={x(ativo!)} x2={x(ativo!)} y1={MARGEM.topo} y2={MARGEM.topo + h} stroke="var(--texto-2)" strokeOpacity={0.4} />
              {SERIES.map((s) => (
                <circle key={s.chave} cx={x(ativo!)} cy={y(p[s.chave])} r={4} fill={s.cor} stroke="var(--superficie)" strokeWidth={2} />
              ))}
            </>
          )}
        </svg>
      )}
      {p && (
        <div
          className="num pointer-events-none absolute top-0 z-10 rounded-lg border border-borda bg-superficie px-3 py-2 text-xs shadow-lg"
          style={x(ativo!) > largura / 2 ? { right: largura - x(ativo!) + 10 } : { left: x(ativo!) + 10 }}
        >
          <p className="mb-1 font-medium">{rotuloMes(p.mes)}</p>
          {SERIES.map((s) => (
            <p key={s.chave} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full" style={{ background: s.cor }} aria-hidden />
              <span className="text-texto-2">{s.nome}</span>
              <span className="ml-auto pl-3">{pct(p[s.chave])}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Passo das linhas de grade: 1, 2, 5, 10… pontos percentuais, para ter de 3 a 6 linhas. */
function escolherPasso(amplitude: number): number {
  for (const p of [1, 2, 5, 10, 20, 50]) if (amplitude / p <= 5) return p;
  return 100;
}
