"use client";

// Dados do site, sem servidor nem banco:
// - mercado: arquivo estático public/dados/mercado.json, gerado pelo GitHub Actions;
// - carteira e preferências: salvas no próprio navegador (localStorage).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { alertasFundo, calcularScore, metricasProventos, numeroMagico, type Provento } from "./analise";
import type { FundoMercado, Mercado } from "./mercado";
import { consolidar, novoIdOperacao, type Operacao } from "./operacoes";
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
    indices: estado.mercado?.indices,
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

const MUDOU = "monitor-fiis:mudou";

function lerChave<T>(chave: string, padrao: T): T {
  try {
    const salvo = localStorage.getItem(chave);
    return salvo === null ? padrao : (JSON.parse(salvo) as T);
  } catch {
    return padrao; // valor inválido: fica o padrão
  }
}

/**
 * Estado guardado no localStorage. Começa com o valor padrão e lê o salvo depois de montar (o site é estático).
 * Telas que usam a mesma chave ficam em sincronia (inclusive em outras abas).
 */
export function useGuardado<T>(chave: string, padrao: T) {
  const [valor, setValor] = useState<T>(padrao);
  const [pronto, setPronto] = useState(false);
  const padraoRef = useRef(padrao);
  useEffect(() => {
    const ler = () => setValor(lerChave(chave, padraoRef.current));
    ler();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura do que está salvo no navegador
    setPronto(true);
    const aoMudar = (e: Event) => {
      const k = e instanceof StorageEvent ? e.key : (e as CustomEvent<string>).detail;
      if (k === chave) ler();
    };
    window.addEventListener(MUDOU, aoMudar);
    window.addEventListener("storage", aoMudar);
    return () => {
      window.removeEventListener(MUDOU, aoMudar);
      window.removeEventListener("storage", aoMudar);
    };
  }, [chave]);
  const guardar = useCallback(
    (novo: T | ((atual: T) => T)) => {
      const atual = lerChave(chave, padraoRef.current);
      const v = typeof novo === "function" ? (novo as (a: T) => T)(atual) : novo;
      localStorage.setItem(chave, JSON.stringify(v));
      setValor(v);
      window.dispatchEvent(new CustomEvent(MUDOU, { detail: chave }));
    },
    [chave],
  );
  return [valor, guardar, pronto] as const;
}

// ---------- Carteira ----------

export type Posicao = { ticker: string; cotas: number; precoMedio: number };

/**
 * Carteira = posições digitadas à mão + posições calculadas pelo histórico de operações.
 * Um fundo com operações registradas passa a ser controlado só por elas (preço médio automático).
 */
export function useCarteira() {
  const [manuais, setManuais, prontoManuais] = useGuardado<Posicao[]>("monitor-fiis:carteira", []);
  const [operacoes, setOperacoes, prontoOps] = useGuardado<Operacao[]>("monitor-fiis:operacoes", []);
  const consolidado = useMemo(() => consolidar(operacoes), [operacoes]);
  const comOperacoes = useMemo(() => new Set(operacoes.map((o) => o.ticker)), [operacoes]);
  const posicoes = useMemo(
    () =>
      [
        ...manuais.filter((p) => !comOperacoes.has(p.ticker)),
        ...consolidado.posicoes.map(({ ticker, cotas, precoMedio }) => ({ ticker, cotas, precoMedio })),
      ].sort((a, b) => a.ticker.localeCompare(b.ticker)),
    [manuais, consolidado, comOperacoes],
  );
  const salvar = useCallback(
    async (ticker: string, cotas: number, precoMedio: number) => {
      if (lerChave<Operacao[]>("monitor-fiis:operacoes", []).some((o) => o.ticker === ticker))
        throw new Error(`${ticker} é controlado pelo histórico de operações. Registre a compra ou a venda em "Operações e IR".`);
      setManuais((atual) =>
        [...atual.filter((p) => p.ticker !== ticker), { ticker, cotas, precoMedio }].sort((a, b) => a.ticker.localeCompare(b.ticker)),
      );
    },
    [setManuais],
  );
  const remover = useCallback(
    async (ticker: string) => {
      setManuais((atual) => atual.filter((p) => p.ticker !== ticker));
      setOperacoes((atual) => atual.filter((o) => o.ticker !== ticker));
    },
    [setManuais, setOperacoes],
  );
  /**
   * Registra operações. Se o fundo ainda era digitado à mão, a posição antiga vira um "saldo inicial"
   * (sem data) para o preço médio continuar certo. Devolve quantos saldos iniciais foram criados.
   */
  const adicionarOperacoes = useCallback(
    (novas: Operacao[]) => {
      const atuaisManuais = lerChave<Posicao[]>("monitor-fiis:carteira", []);
      const jaTem = new Set(lerChave<Operacao[]>("monitor-fiis:operacoes", []).map((o) => o.ticker));
      const iniciais: Operacao[] = atuaisManuais
        .filter((p) => !jaTem.has(p.ticker) && novas.some((n) => n.ticker === p.ticker))
        .map((p) => ({ id: novoIdOperacao(), ticker: p.ticker, tipo: "compra", data: "", cotas: p.cotas, preco: p.precoMedio, taxas: 0 }));
      setOperacoes((atual) => [...atual, ...iniciais, ...novas]);
      if (iniciais.length) setManuais((atual) => atual.filter((p) => !iniciais.some((i) => i.ticker === p.ticker)));
      return iniciais.length;
    },
    [setOperacoes, setManuais],
  );
  const removerOperacao = useCallback((id: string) => setOperacoes((atual) => atual.filter((o) => o.id !== id)), [setOperacoes]);
  const editarOperacao = useCallback(
    (id: string, parcial: Partial<Omit<Operacao, "id">>) => setOperacoes((atual) => atual.map((o) => (o.id === id ? { ...o, ...parcial } : o))),
    [setOperacoes],
  );
  return {
    posicoes,
    operacoes,
    comOperacoes,
    errosOperacoes: consolidado.erros,
    carregando: !prontoManuais || !prontoOps,
    salvar,
    remover,
    adicionarOperacoes,
    removerOperacao,
    editarOperacao,
  };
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
  vacancia: number | null; // % (informe trimestral; null se não há imóveis ou o dado não bate)
  inadimplencia: number | null;
  dividaPct: number | null; // obrigações em % do patrimônio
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
        vacancia: f.imoveis && !f.imoveis.duvidoso ? f.imoveis.vacancia : null,
        inadimplencia: f.imoveis && !f.imoveis.duvidoso ? f.imoveis.inadimplencia : null,
        dividaPct: f.divida?.pct ?? null,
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
