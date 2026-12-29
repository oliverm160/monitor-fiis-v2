"use client";

// Dados do site, sem servidor nem banco:
// - mercado: arquivo estático public/dados/mercado.json, gerado pelo GitHub Actions;
// - carteira e preferências: salvas no próprio navegador (localStorage).
import { useCallback, useEffect, useMemo, useState } from "react";
import { alertasFundo, calcularScore, metricasProventos, numeroMagico, type Provento } from "./analise";
import type { FundoMercado, Mercado } from "./mercado";
import { CRITERIOS_PADRAO, type ContextoCarteira, type Criterios } from "./recomendacao";

export type { FundoMercado } from "./mercado";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// ---------- Mercado ----------

let pedido: Promise<Mercado> | null = null;
function carregarMercado(): Promise<Mercado> {
  pedido ??= fetch(`${BASE}/dados/mercado.json`, { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json() as Promise<Mercado>;
  });
  pedido.catch(() => (pedido = null)); // permite tentar de novo
  return pedido;
}

export function useMercado() {
  const [estado, setEstado] = useState<{ mercado: Mercado | null; erro: string | null }>({ mercado: null, erro: null });
  useEffect(() => {
    let ativo = true;
    carregarMercado().then(
      (mercado) => ativo && setEstado({ mercado, erro: null }),
      (e: unknown) => ativo && setEstado({ mercado: null, erro: e instanceof Error ? e.message : "falha ao carregar" }),
    );
    return () => {
      ativo = false;
    };
  }, []);
  const porTicker = useMemo(() => new Map((estado.mercado?.fundos ?? []).map((f) => [f.ticker, f])), [estado.mercado]);
  return {
    fundos: estado.mercado?.fundos ?? [],
    porTicker,
    geradoEm: estado.mercado?.geradoEm ?? null,
    carregando: !estado.mercado && !estado.erro,
    erro: estado.erro,
  };
}

const proventosDe = (f?: FundoMercado): Provento[] => (f?.proventos ?? []).map(([data, valor]) => ({ data, valor }));

/**
 * Fim da janela de 12 meses dos proventos.
 * Oficiais: o dia em que os dados foram consultados (um fundo que parou de pagar aparece com meses sem provento).
 * CVM: o informe chega com 1 a 2 meses de atraso, então mede 12 meses a partir do último informe.
 */
export function referencia(f?: FundoMercado): Date | undefined {
  if (f?.proventosAte) return new Date(`${f.proventosAte}T12:00:00Z`);
  const ultimo = f?.proventos.at(-1)?.[0];
  if (!ultimo) return undefined;
  const d = new Date(`${ultimo}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 20);
  return d;
}

// ---------- Preferências no navegador ----------

/** Estado guardado no localStorage. Começa com o valor padrão e lê o salvo depois de montar (o site é estático). */
export function useGuardado<T>(chave: string, padrao: T) {
  const [valor, setValor] = useState<T>(padrao);
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(chave);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura do que está salvo no navegador
      if (salvo !== null) setValor(JSON.parse(salvo) as T);
    } catch {
      /* valor inválido: fica o padrão */
    }
    setPronto(true);
  }, [chave]);
  const guardar = useCallback(
    (novo: T | ((atual: T) => T)) =>
      setValor((atual) => {
        const v = typeof novo === "function" ? (novo as (a: T) => T)(atual) : novo;
        localStorage.setItem(chave, JSON.stringify(v));
        return v;
      }),
    [chave],
  );
  return [valor, guardar, pronto] as const;
}

// ---------- Carteira ----------

export type Posicao = { ticker: string; cotas: number; precoMedio: number };

export function useCarteira() {
  const [posicoes, setPosicoes, pronto] = useGuardado<Posicao[]>("monitor-fiis:carteira", []);
  const salvar = useCallback(
    async (ticker: string, cotas: number, precoMedio: number) =>
      setPosicoes((atual) =>
        [...atual.filter((p) => p.ticker !== ticker), { ticker, cotas, precoMedio }].sort((a, b) => a.ticker.localeCompare(b.ticker)),
      ),
    [setPosicoes],
  );
  const remover = useCallback(async (ticker: string) => setPosicoes((atual) => atual.filter((p) => p.ticker !== ticker)), [setPosicoes]);
  return { posicoes, carregando: !pronto, salvar, remover };
}

/** Critérios das recomendações (DY mínimo e limites), guardados no navegador. */
export function useCriterios() {
  const [salvos, guardar] = useGuardado<Partial<Criterios>>("monitor-fiis:criterios", {});
  const criterios: Criterios = { ...CRITERIOS_PADRAO, ...salvos };
  const mudar = (parcial: Partial<Criterios>) => guardar((atual) => ({ ...atual, ...parcial }));
  return { criterios, mudar };
}

// ---------- Modelos calculados ----------

/** Situação de um fundo na sua carteira (peso do fundo e do setor), usada nas recomendações. */
export function contextoCarteira(posicoes: Posicao[], porTicker: Map<string, FundoMercado>) {
  const carteira = montarCarteira(posicoes, porTicker);
  const total = carteira.reduce((s, l) => s + l.saldo, 0);
  const pesoFundo = new Map(carteira.map((l) => [l.ticker, total ? (l.saldo / total) * 100 : 0]));
  const pesoSetor = new Map(pesoPorSetor(carteira).map((s) => [s.setor, s.pct]));
  return (ticker: string, setor: string): ContextoCarteira => ({
    naCarteira: pesoFundo.has(ticker),
    pesoFundoPct: pesoFundo.get(ticker) ?? 0,
    pesoSetorPct: pesoSetor.get(setor) ?? 0,
    carteiraVazia: carteira.length === 0,
  });
}

export type MesProventos = { mes: string; total: number; porFundo: { ticker: string; valor: number }[] };

export type LinhaCarteira = {
  ticker: string;
  setor: string;
  cotas: number;
  precoMedio: number;
  preco: number;
  semCotacao: boolean;
  investido: number;
  saldo: number;
  lucro: number;
  rentab: number;
  proventos12m: number;
  rendaMensal: number;
  dy12m: number;
  yoc: number;
  numeroMagico: number;
  proventosPorMes: Record<string, number>;
};

export function montarCarteira(posicoes: Posicao[], porTicker: Map<string, FundoMercado>): LinhaCarteira[] {
  return posicoes.map((p) => {
    const f = porTicker.get(p.ticker);
    const preco = f?.preco ?? p.precoMedio;
    const m = metricasProventos(proventosDe(f), preco, referencia(f));
    const investido = p.cotas * p.precoMedio;
    const saldo = p.cotas * preco;
    const porMes: Record<string, number> = {};
    for (const pv of m.ultimos12m) porMes[pv.data.slice(0, 7)] = (porMes[pv.data.slice(0, 7)] ?? 0) + pv.valor * p.cotas;
    return {
      ticker: p.ticker,
      setor: f?.setor ?? "Outros",
      cotas: p.cotas,
      precoMedio: p.precoMedio,
      preco,
      semCotacao: !f,
      investido,
      saldo,
      lucro: saldo - investido,
      rentab: investido ? (saldo / investido - 1) * 100 : 0,
      proventos12m: m.total12m * p.cotas,
      rendaMensal: m.mediaMensal * p.cotas,
      dy12m: m.dy12m,
      yoc: p.precoMedio ? (m.total12m / p.precoMedio) * 100 : 0,
      numeroMagico: numeroMagico(preco, m.mediaMensal),
      proventosPorMes: porMes,
    };
  });
}

export type LinhaRadar = {
  ticker: string;
  nome: string;
  setor: string;
  setorEstimado: boolean;
  preco: number;
  vp: number | null;
  vpData: string | null;
  pvp: number;
  dy12m: number;
  mediaMensal: number;
  mesesPagos: number;
  tendencia: number;
  cv: number;
  extraordinario: boolean;
  patrimonio: number | null;
  cotistas: number | null;
  volume: number | null;
  vpVar12m: number | null;
  informeAtrasado: boolean;
  score: number;
  alertas: string[];
};

export function montarRadar(fundos: FundoMercado[], hoje = Date.now()): LinhaRadar[] {
  return fundos
    .map((f) => {
      const m = metricasProventos(proventosDe(f), f.preco, referencia(f));
      const vp = f.vp && f.vp > 0 ? f.vp : null;
      const pvp = vp ? f.preco / vp : 0;
      const informeAtrasado = !!vp && !!f.vpData && hoje - new Date(f.vpData).getTime() > 110 * 86_400_000;
      const alertas = alertasFundo(pvp, m.mesesPagos, m.tendenciaPct, m.dy12m, m.extraordinario);
      if (!vp) alertas.push("Sem dados da CVM");
      else if (informeAtrasado) alertas.push("Informe da CVM atrasado");
      return {
        ticker: f.ticker,
        nome: f.nome,
        setor: f.setor,
        setorEstimado: f.setorEstimado,
        preco: f.preco,
        vp,
        vpData: f.vpData,
        pvp,
        dy12m: m.dy12m,
        mediaMensal: m.mediaMensal,
        mesesPagos: m.mesesPagos,
        tendencia: m.tendenciaPct,
        cv: m.cv,
        extraordinario: m.extraordinario,
        patrimonio: f.patrimonio,
        cotistas: f.cotistas,
        volume: f.volume,
        vpVar12m: vp && f.vp12m ? (vp / f.vp12m - 1) * 100 : null,
        informeAtrasado,
        score: calcularScore(m.dy12m, pvp, m.mesesPagos, m.tendenciaPct, m.cv),
        alertas,
      };
    })
    .sort((a, b) => b.score - a.score);
}

/** Proventos recebidos pela carteira em cada mês (últimos 12), com a parte de cada fundo. */
export function proventosPorMes(linhas: LinhaCarteira[]): MesProventos[] {
  const mapa = new Map<string, Map<string, number>>();
  for (const l of linhas)
    for (const [mes, v] of Object.entries(l.proventosPorMes)) {
      const m = mapa.get(mes) ?? new Map<string, number>();
      m.set(l.ticker, (m.get(l.ticker) ?? 0) + v);
      mapa.set(mes, m);
    }
  return [...mapa.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([mes, m]) => ({
      mes,
      total: [...m.values()].reduce((s, v) => s + v, 0),
      porFundo: [...m.entries()].map(([ticker, valor]) => ({ ticker, valor })).sort((a, b) => b.valor - a.valor),
    }));
}

export function pesoPorSetor(linhas: LinhaCarteira[]) {
  const total = linhas.reduce((s, l) => s + l.saldo, 0);
  const mapa = new Map<string, number>();
  for (const l of linhas) mapa.set(l.setor, (mapa.get(l.setor) ?? 0) + l.saldo);
  return [...mapa.entries()]
    .map(([setor, valor]) => ({ setor, valor, pct: total ? (valor / total) * 100 : 0 }))
    .sort((a, b) => b.pct - a.pct);
}

export function useFiltrosRadar() {
  const [pvpMax, setPvpMax] = useState(1.0);
  const [dyMin, setDyMin] = useState(9);
  const [mesesMin, setMesesMin] = useState(11);
  const [precoMax, setPrecoMax] = useState(250);
  const [setor, setSetor] = useState("Todos");
  // Com o mercado inteiro, fundos pequenos atrapalham a triagem: por padrão, a partir de R$ 500 milhões
  const [patrimonioMin, setPatrimonioMin] = useState(500);
  const filtrar = useMemo(
    () => (l: LinhaRadar) =>
      l.pvp > 0 &&
      l.pvp <= pvpMax &&
      l.dy12m >= dyMin &&
      l.mesesPagos >= mesesMin &&
      l.preco <= precoMax &&
      (l.patrimonio ?? 0) >= patrimonioMin * 1e6 &&
      (setor === "Todos" || l.setor === setor),
    [pvpMax, dyMin, mesesMin, precoMax, setor, patrimonioMin],
  );
  return {
    pvpMax,
    setPvpMax,
    dyMin,
    setDyMin,
    mesesMin,
    setMesesMin,
    precoMax,
    setPrecoMax,
    setor,
    setSetor,
    patrimonioMin,
    setPatrimonioMin,
    filtrar,
  };
}

/** "18/12/2026 às 18:31", no horário de Brasília. */
export function formatarDataHora(iso: string): string {
  const d = new Date(iso);
  const data = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const hora = d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  return `${data} às ${hora}`;
}
