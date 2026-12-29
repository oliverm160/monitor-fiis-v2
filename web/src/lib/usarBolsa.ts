"use client";

// Ações e ETFs: arquivo estático public/dados/bolsa.json (gerado pelo GitHub Actions, como o dos FIIs).
import { useEffect, useMemo, useState } from "react";
import { analisarAcao, analisarEtfs, type AnaliseAcao, type AnaliseEtf } from "./acoes";
import type { AtivoBolsa, Bolsa } from "./bolsa";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
let pedido: Promise<Bolsa> | null = null;

function carregar(): Promise<Bolsa> {
  pedido ??= fetch(`${BASE}/dados/bolsa.json`, { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json() as Promise<Bolsa>;
  });
  pedido.catch(() => (pedido = null));
  return pedido;
}

export function useBolsa() {
  const [estado, setEstado] = useState<{ bolsa: Bolsa | null; erro: string | null }>({ bolsa: null, erro: null });
  useEffect(() => {
    let ativo = true;
    carregar().then(
      (bolsa) => ativo && setEstado({ bolsa, erro: null }),
      (e: unknown) => ativo && setEstado({ bolsa: null, erro: e instanceof Error ? e.message : "falha ao carregar" }),
    );
    return () => {
      ativo = false;
    };
  }, []);
  const b = estado.bolsa;
  const analises = useMemo(() => {
    if (!b) return { acoes: new Map<string, AnaliseAcao>(), etfs: new Map<string, AnaliseEtf>() };
    const hoje = new Date(b.geradoEm);
    return {
      acoes: new Map(b.acoes.map((a) => [a.ticker, analisarAcao(a, hoje)])),
      etfs: new Map(analisarEtfs(b.etfs, hoje).map((e) => [e.ticker, e])),
    };
  }, [b]);
  const porTicker = useMemo(() => new Map<string, AtivoBolsa>([...(b?.acoes ?? []), ...(b?.etfs ?? [])].map((a) => [a.ticker, a])), [b]);
  return { bolsa: b, ...analises, porTicker, carregando: !b && !estado.erro, erro: estado.erro };
}
