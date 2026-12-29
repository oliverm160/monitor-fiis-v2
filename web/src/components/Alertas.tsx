"use client";

// Alertas no site: regras guardadas no navegador + avisos automáticos dos fundos da carteira.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { alertasCarteira, avaliarRegras, type Alerta, type Regra } from "@/lib/alertas";
import { useCarteira, useGuardado, useMercado } from "@/lib/dados";
import { montarDadosAlerta } from "@/lib/robo";

export const CHAVE_ALERTAS = "monitor-fiis:alertas";

/** Regras salvas e alertas que estão valendo agora. */
export function useAlertas() {
  const [regras, setRegras, pronto] = useGuardado<Regra[]>(CHAVE_ALERTAS, []);
  const { fundos } = useMercado();
  const { posicoes } = useCarteira();
  const [hoje, setHoje] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data de hoje só no navegador (página estática)
    setHoje(new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }));
  }, []);
  const dados = useMemo(() => montarDadosAlerta(fundos), [fundos]);
  const ativos: Alerta[] = useMemo(
    () => (fundos.length && hoje ? [...avaliarRegras(regras, dados), ...alertasCarteira(posicoes.map((p) => p.ticker), dados, hoje)] : []),
    [regras, dados, posicoes, hoje, fundos.length],
  );
  return { regras, setRegras, pronto, ativos, dados, carteira: posicoes.map((p) => p.ticker) };
}

/** Faixa no topo da carteira quando há alertas. */
export function FaixaAlertas() {
  const { ativos } = useAlertas();
  if (!ativos.length) return null;
  return (
    <Link href="/alertas" className="flex items-center gap-3 rounded-xl border border-serie/30 bg-serie/5 px-4 py-3 text-sm hover:bg-serie/10">
      <span aria-hidden className="text-lg">
        🔔
      </span>
      <span className="min-w-0 flex-1">
        <strong>{ativos.length === 1 ? "1 alerta" : `${ativos.length} alertas`}</strong>
        <span className="block truncate text-texto-2">{ativos[0].texto}</span>
      </span>
      <span aria-hidden className="text-texto-2">
        ›
      </span>
    </Link>
  );
}
