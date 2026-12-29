"use client";

import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ListaMotivos, SeloAcao } from "@/components/Fundo";
import { LinhaMensal } from "@/components/Graficos";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { DY_BAZIN, momentoEtf, PARA_QUE_SERVE, type AnaliseAcao, type AnaliseEtf } from "@/lib/acoes";
import type { AtivoBolsa } from "@/lib/bolsa";
import { useBolsa } from "@/lib/usarBolsa";

export default function PaginaAtivo() {
  return (
    <Moldura titulo="Análise" subtitulo="">
      <Suspense fallback={<p className="text-sm text-texto-2">Carregando…</p>}>
        <Ativo />
      </Suspense>
    </Moldura>
  );
}

const dec = (v: number | null, c = 1) => (v === null ? "—" : v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c }));
const sinal = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${formatarPct(v, 1)}`);
const bilhoes = (v: number | null) => (v === null ? "—" : `R$ ${(v / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi`);

function Dado({ rotulo, valor, detalhe }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-texto-2">{rotulo}</dt>
      <dd className="num mt-0.5 font-semibold">{valor}</dd>
      {detalhe && <dd className="text-xs text-texto-2">{detalhe}</dd>}
    </div>
  );
}

function Ativo() {
  const ticker = (useSearchParams().get("t") ?? "").toUpperCase();
  const { porTicker, acoes, etfs, carregando, erro } = useBolsa();
  if (carregando) return <p className="text-sm text-texto-2">Carregando…</p>;
  const a = porTicker.get(ticker);
  if (erro || !a)
    return (
      <Aviso>
        “{ticker || "?"}” não está entre as ações e ETFs acompanhados. Veja a lista de{" "}
        <Link href="/acoes" className="underline">
          ações
        </Link>{" "}
        ou de{" "}
        <Link href="/etfs" className="underline">
          ETFs
        </Link>
        .
      </Aviso>
    );
  const precos = a.precos.map(([mes, valor]) => ({ mes, valor }));
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-medium tracking-wide text-texto-2 uppercase">{a.tipo === "etf" ? `ETF · ${a.setor}` : `Ação · ${a.setor}`}</p>
        <h2 className="mt-1 text-3xl font-bold">{a.ticker}</h2>
        <p className="text-sm text-texto-2">{a.nome}</p>
        <p className="num mt-2 text-2xl font-semibold">{formatarBRL(a.preco)}</p>
      </header>
      {a.tipo === "acao" ? <Acao a={a} r={acoes.get(a.ticker)!} /> : <Etf a={a} e={etfs.get(a.ticker)!} />}
      <Cartao titulo="Preço nos últimos 5 anos">
        <LinhaMensal pontos={precos} />
      </Cartao>
      <Dividendos a={a} doBalanco={a.tipo === "acao" && !!acoes.get(a.ticker)?.ind.dividendosDoBalanco} />
      <p className="text-xs text-texto-2">
        Análise automática com dados públicos (CVM, brapi e Yahoo Finance). Não é recomendação de investimento: leia os resultados e fatos relevantes da empresa antes de
        decidir.
      </p>
    </div>
  );
}

function Acao({ a, r }: { a: AtivoBolsa; r: AnaliseAcao }) {
  const i = r.ind;
  const b = a.balanco;
  return (
    <>
      <Cartao titulo="Vale a pena?">
        <div className="flex flex-wrap items-center gap-3">
          <SeloAcao acao={r.indicacao} grande />
          <span className="num text-sm text-texto-2">nota {r.nota}</span>
          {r.bomMomento && <span className="rounded-md bg-bom/10 px-2 py-1 text-sm font-semibold text-bom">Bom momento para comprar</span>}
        </div>
        {r.precoAlvo !== null && (
          <p className="mt-3 text-sm">
            Preço-alvo: <strong className="num">{formatarBRL(r.precoAlvo)}</strong>{" "}
            <span className="text-texto-2">
              ({r.precoAlvo === i.precoTetoBazin ? `teto de Bazin: dividendo médio de 3 anos ÷ ${DY_BAZIN}%` : "preço justo de Graham: √(22,5 × lucro por ação × patrimônio por ação)"}
              ).{" "}
              {a.preco <= r.precoAlvo ? `Hoje está ${formatarPct((1 - a.preco / r.precoAlvo) * 100, 0)} abaixo.` : `Hoje está ${formatarPct((a.preco / r.precoAlvo - 1) * 100, 0)} acima.`}
            </span>
          </p>
        )}
        <ListaMotivos motivos={r.motivos} />
      </Cartao>
      <Cartao titulo="Indicadores">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
          <Dado rotulo="DY 12 meses" valor={formatarPct(i.dy12m, 1)} detalhe={`${formatarBRL(i.dividendos12m)} por ação`} />
          <Dado rotulo="DY médio 3 anos" valor={formatarPct(i.dyMedio3a, 1)} detalhe={`pagou em ${i.anosPagando} de 5 anos`} />
          <Dado rotulo="P/L" valor={i.prejuizo ? "prejuízo" : dec(i.pl)} detalhe="preço ÷ lucro por ação" />
          <Dado rotulo="P/VP" valor={dec(i.pvp, 2)} detalhe="preço ÷ patrimônio por ação" />
          <Dado rotulo="ROE" valor={i.roe === null ? "—" : formatarPct(i.roe, 1)} detalhe="lucro ÷ patrimônio" />
          <Dado rotulo="Dívida líquida / patrimônio" valor={b?.financeira ? "não se aplica" : dec(i.dividaPl, 2)} detalhe={b?.financeira ? "banco ou seguradora" : undefined} />
          <Dado rotulo="Payout" valor={i.payout === null ? "—" : formatarPct(i.payout, 0)} detalhe="% do lucro pago aos acionistas" />
          <Dado rotulo="Variação" valor={sinal(i.variacao12m)} detalhe={`12 meses · 5 anos ${sinal(i.variacao5a)}`} />
        </dl>
      </Cartao>
      {b && (
        <Cartao titulo="Balanço (CVM)">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
            <Dado rotulo="Lucro em 12 meses" valor={bilhoes(b.lucro12m)} detalhe={`até ${b.dataRef.split("-").reverse().join("/")}`} />
            {b.lucrosAnuais.map(([ano, v]) => (
              <Dado key={ano} rotulo={`Lucro em ${ano}`} valor={bilhoes(v)} />
            ))}
            <Dado rotulo="Patrimônio líquido" valor={bilhoes(b.pl)} />
            {!b.financeira && <Dado rotulo="Dívida líquida" valor={bilhoes(b.dividaLiquida)} detalhe="empréstimos menos caixa" />}
          </dl>
        </Cartao>
      )}
    </>
  );
}

function Etf({ a, e }: { a: AtivoBolsa; e: AnaliseEtf }) {
  const m = momentoEtf(e);
  return (
    <>
      <Cartao titulo="Para que serve">
        <p className="text-sm">{PARA_QUE_SERVE[e.categoria]}</p>
        {e.indicado && <p className="mt-2 text-sm font-semibold text-serie">É o mais indicado da categoria: o mais negociado, com pelo menos 3 anos de bolsa.</p>}
        {m && <p className={`mt-2 text-sm ${m.bom ? "text-bom" : "text-texto-2"}`}>{m.texto}.</p>}
        <ListaMotivos motivos={e.motivos} />
      </Cartao>
      <Cartao titulo="Desempenho">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
          <Dado rotulo="12 meses" valor={sinal(e.retorno12m)} />
          <Dado rotulo="3 anos" valor={sinal(e.retorno3a)} />
          <Dado rotulo="5 anos" valor={sinal(e.retorno5a)} />
          <Dado rotulo="Oscilação" valor={e.volatilidade === null ? "—" : `${formatarPct(e.volatilidade, 0)} ao ano`} detalhe="quanto maior, mais arriscado" />
          <Dado rotulo="Negociado por dia" valor={a.volume === null ? "—" : `R$ ${(a.volume / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`} />
          {e.dy12m > 0 && <Dado rotulo="Rendimentos em 12 meses" valor={formatarPct(e.dy12m, 1)} />}
        </dl>
      </Cartao>
    </>
  );
}

function Dividendos({ a, doBalanco }: { a: AtivoBolsa; doBalanco: boolean }) {
  if (!a.dividendos.length) return null;
  const porAno = new Map<string, number>();
  for (const [d, v] of a.dividendos) porAno.set(d.slice(0, 4), (porAno.get(d.slice(0, 4)) ?? 0) + v);
  const anos = [...porAno].sort(([x], [y]) => x.localeCompare(y)).slice(-6);
  const max = Math.max(...anos.map(([, v]) => v));
  return (
    <Cartao titulo={a.tipo === "etf" ? "Rendimentos por ano" : "Dividendos e JCP por ano"}>
      <ul className="space-y-3">
        {anos.map(([ano, v]) => (
          <li key={ano}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{ano}</span>
              <span className="num">{formatarBRL(v)} por {a.tipo === "etf" ? "cota" : "ação"}</span>
            </div>
            <div className="h-2 rounded-full bg-grade">
              <div className="h-2 rounded-full bg-serie" style={{ width: `${Math.max((v / max) * 100, 2)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-texto-2">
        {doBalanco
          ? "Pagamentos um a um do Yahoo Finance, que está incompleto para esta ação: o DY acima usa o total pago informado no balanço."
          : "O ano atual ainda pode ter pagamentos por vir."}
      </p>
    </Cartao>
  );
}
