"use client";

import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  alertasFundo,
  calcularScore,
  metricasProventos,
  numeroMagico,
} from "./analise";
import type { Provento } from "./analise";

/** Dados de mercado de um fundo, já gravados no banco pelos jobs do servidor. */
export type Cotacao = { ticker: string; preco: number | null; precoEm: string | null; proventos: Provento[] };

let cliente: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!cliente) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !chave) throw new Error("Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    cliente = createClient(url, chave);
  }
  return cliente;
}

export type Posicao = { id: number; ticker: string; quantity: number; avg_price: number };
export type Fundo = {
  ticker: string;
  name: string | null;
  sector: string;
  vp_per_share: number | null;
  vp_ref_date: string | null;
  in_radar: boolean;
};

export function useSessao() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSessao(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return sessao; // undefined = carregando
}

export function useCarteira() {
  const [posicoes, setPosicoes] = useState<Posicao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const { data, error } = await supabase().from("holdings").select("id,ticker,quantity,avg_price").order("ticker");
    if (error) setErro(error.message);
    else setPosicoes((data ?? []).map((p) => ({ ...p, avg_price: Number(p.avg_price) })));
    setCarregando(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial vinda do Supabase
    void recarregar();
  }, [recarregar]);

  const salvar = useCallback(
    async (ticker: string, quantity: number, avg_price: number) => {
      const { error } = await supabase()
        .from("holdings")
        .upsert({ ticker, quantity, avg_price, updated_at: new Date().toISOString() }, { onConflict: "user_id,ticker" });
      if (error) throw new Error(error.message);
      await recarregar();
    },
    [recarregar],
  );

  const remover = useCallback(
    async (id: number) => {
      const { error } = await supabase().from("holdings").delete().eq("id", id);
      if (error) throw new Error(error.message);
      await recarregar();
    },
    [recarregar],
  );

  return { posicoes, carregando, erro, salvar, remover };
}

export function useFundos() {
  const [fundos, setFundos] = useState<Fundo[]>([]);
  useEffect(() => {
    supabase()
      .from("funds")
      .select("ticker,name,sector,vp_per_share,vp_ref_date,in_radar")
      .then(({ data }) =>
        setFundos((data ?? []).map((f) => ({ ...f, vp_per_share: f.vp_per_share === null ? null : Number(f.vp_per_share) }))),
      );
  }, []);
  return fundos;
}

/**
 * Lê do banco a última cotação (job diário) e os proventos mensais (informe da CVM).
 * Fundos sem cotação ainda: pede ao servidor para buscar na hora (ex.: FII recém-adicionado).
 */
export function useMercado(tickers: string[]) {
  const chave = [...new Set(tickers)].sort().join(",");
  const [estado, setEstado] = useState<{ chave: string; dados: Map<string, Cotacao> }>({ chave: "", dados: new Map() });
  useEffect(() => {
    if (!chave) return;
    let ativo = true;
    const lista = chave.split(",");
    const desde = new Date();
    desde.setMonth(desde.getMonth() - 15);
    const carregar = async () => {
      const sb = supabase();
      const [{ data: precos }, { data: divs }] = await Promise.all([
        sb.from("quotes").select("ticker,price,updated_at").in("ticker", lista),
        sb
          .from("fund_dividends")
          .select("ticker,ref_month,per_share")
          .in("ticker", lista)
          .gte("ref_month", desde.toISOString().slice(0, 10))
          .limit(5000),
      ]);
      const mapa = new Map<string, Cotacao>(lista.map((t) => [t, { ticker: t, preco: null, precoEm: null, proventos: [] }]));
      for (const p of precos ?? []) {
        const c = mapa.get(p.ticker);
        if (c) Object.assign(c, { preco: Number(p.price), precoEm: p.updated_at });
      }
      for (const d of divs ?? []) mapa.get(d.ticker)?.proventos.push({ data: d.ref_month, valor: Number(d.per_share) });
      return mapa;
    };
    carregar().then(async (mapa) => {
      if (!ativo) return;
      setEstado({ chave, dados: mapa });
      const semPreco = [...mapa.values()].filter((c) => c.preco === null).map((c) => c.ticker).slice(0, 5);
      if (semPreco.length === 0) return;
      const { data } = await supabase().auth.getSession();
      const r = await fetch("/api/atualizar-cotacao", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ tickers: semPreco }),
      }).catch(() => null);
      if (ativo && r?.ok && ((await r.json()) as { gravadas: number }).gravadas > 0) {
        const novo = await carregar();
        if (ativo) setEstado({ chave, dados: novo });
      }
    });
    return () => {
      ativo = false;
    };
  }, [chave]);
  const carregando = chave !== "" && estado.chave !== chave;
  return { cotacoes: estado.dados, carregando };
}

/** Os proventos vêm do informe mensal, que chega com 1 a 2 meses de atraso: mede 12 meses a partir do último informe. */
function referencia(c?: Cotacao): Date | undefined {
  const ultimo = c?.proventos.map((p) => p.data).sort().at(-1);
  if (!ultimo) return undefined;
  const d = new Date(`${ultimo}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 20);
  return d;
}

// ---------- Modelos calculados ----------

export type LinhaCarteira = {
  id: number;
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

export function montarCarteira(posicoes: Posicao[], fundos: Fundo[], cotacoes: Map<string, Cotacao>): LinhaCarteira[] {
  const setorDe = new Map(fundos.map((f) => [f.ticker, f.sector]));
  return posicoes.map((p) => {
    const c = cotacoes.get(p.ticker);
    const preco = c?.preco ?? p.avg_price;
    const m = metricasProventos(c?.proventos ?? [], preco, referencia(c));
    const investido = p.quantity * p.avg_price;
    const saldo = p.quantity * preco;
    const porMes: Record<string, number> = {};
    for (const pv of m.ultimos12m) porMes[pv.data.slice(0, 7)] = (porMes[pv.data.slice(0, 7)] ?? 0) + pv.valor * p.quantity;
    return {
      id: p.id,
      ticker: p.ticker,
      setor: setorDe.get(p.ticker) ?? "Outros",
      cotas: p.quantity,
      precoMedio: p.avg_price,
      preco,
      semCotacao: !c || c.preco === null,
      investido,
      saldo,
      lucro: saldo - investido,
      rentab: investido ? (saldo / investido - 1) * 100 : 0,
      proventos12m: m.total12m * p.quantity,
      rendaMensal: m.mediaMensal * p.quantity,
      dy12m: m.dy12m,
      yoc: p.avg_price ? (m.total12m / p.avg_price) * 100 : 0,
      numeroMagico: numeroMagico(preco, m.mediaMensal),
      proventosPorMes: porMes,
    };
  });
}

export type LinhaRadar = {
  ticker: string;
  nome: string | null;
  setor: string;
  preco: number;
  vp: number | null;
  vpData: string | null;
  pvp: number;
  dy12m: number;
  mediaMensal: number;
  mesesPagos: number;
  tendencia: number;
  score: number;
  alertas: string[];
};

export function montarRadar(fundos: Fundo[], cotacoes: Map<string, Cotacao>): LinhaRadar[] {
  const hoje = Date.now();
  const linhas: LinhaRadar[] = [];
  for (const f of fundos) {
    const c = cotacoes.get(f.ticker);
    if (!c || c.preco === null) continue;
    const m = metricasProventos(c.proventos, c.preco, referencia(c));
    const vp = f.vp_per_share && f.vp_per_share > 0 ? f.vp_per_share : null;
    const pvp = vp ? c.preco / vp : 0;
    const alertas = alertasFundo(pvp, m.mesesPagos, m.tendenciaPct, m.dy12m, m.extraordinario);
    if (!vp) alertas.push("Sem VP da CVM ainda");
    else if (f.vp_ref_date && hoje - new Date(f.vp_ref_date).getTime() > 110 * 86_400_000) alertas.push("Informe da CVM atrasado");
    linhas.push({
      ticker: f.ticker,
      nome: f.name,
      setor: f.sector,
      preco: c.preco,
      vp,
      vpData: f.vp_ref_date,
      pvp,
      dy12m: m.dy12m,
      mediaMensal: m.mediaMensal,
      mesesPagos: m.mesesPagos,
      tendencia: m.tendenciaPct,
      score: calcularScore(m.dy12m, pvp, m.mesesPagos, m.tendenciaPct, m.cv),
      alertas,
    });
  }
  return linhas.sort((a, b) => b.score - a.score);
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
  const filtrar = useMemo(
    () => (l: LinhaRadar) =>
      l.pvp > 0 &&
      l.pvp <= pvpMax &&
      l.dy12m >= dyMin &&
      l.mesesPagos >= mesesMin &&
      l.preco <= precoMax &&
      (setor === "Todos" || l.setor === setor),
    [pvpMax, dyMin, mesesMin, precoMax, setor],
  );
  return { pvpMax, setPvpMax, dyMin, setDyMin, mesesMin, setMesesMin, precoMax, setPrecoMax, setor, setSetor, filtrar };
}
