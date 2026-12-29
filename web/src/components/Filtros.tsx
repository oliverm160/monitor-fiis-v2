"use client";

import { useState } from "react";
import { formatarBRL } from "@/lib/analise";
import type { useFiltrosRadar } from "@/lib/dados";

type F = ReturnType<typeof useFiltrosRadar>;

export function Filtros({ f, setores }: { f: F; setores: string[] }) {
  // No celular os filtros ficam recolhidos atrás de um botão com o resumo; no computador, sempre abertos
  const [aberto, setAberto] = useState(false);
  const resumo = [
    `P/VP ≤ ${f.pvpMax.toFixed(2).replace(".", ",")}`,
    `DY ≥ ${f.dyMin.toLocaleString("pt-BR")}%`,
    `${f.mesesMin}+ meses`,
    f.setor !== "Todos" ? f.setor : "",
  ].filter(Boolean);
  return (
    <div className="rounded-2xl border border-borda bg-superficie shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        className="flex min-h-14 w-full items-center gap-3 px-4 text-left md:hidden"
      >
        <span className="font-semibold">Filtros</span>
        <span className="num min-w-0 flex-1 truncate text-xs text-texto-2">{resumo.join(" · ")}</span>
        <span className={`text-texto-2 transition-transform ${aberto ? "rotate-180" : ""}`} aria-hidden>
          ⌄
        </span>
      </button>
      <div className={`${aberto ? "grid" : "hidden"} gap-5 border-t border-grade p-4 sm:grid-cols-2 md:grid md:border-0 md:p-5 lg:grid-cols-3`}>
      <Faixa rotulo="P/VP máximo" valor={f.pvpMax.toFixed(2).replace(".", ",")} min={0.7} max={1.2} passo={0.01} atual={f.pvpMax} muda={f.setPvpMax} />
      <Faixa rotulo="DY 12m mínimo" valor={`${f.dyMin.toFixed(1).replace(".", ",")}%`} min={0} max={16} passo={0.5} atual={f.dyMin} muda={f.setDyMin} />
      <Faixa rotulo="Meses com provento" valor={`${f.mesesMin} de 12`} min={0} max={12} passo={1} atual={f.mesesMin} muda={f.setMesesMin} />
      <Faixa
        rotulo="Patrimônio mínimo"
        valor={f.patrimonioMin >= 1000 ? `R$ ${(f.patrimonioMin / 1000).toLocaleString("pt-BR")} bi` : `R$ ${f.patrimonioMin} mi`}
        min={0}
        max={3000}
        passo={100}
        atual={f.patrimonioMin}
        muda={f.setPatrimonioMin}
      />
      <Faixa rotulo="Cota até" valor={formatarBRL(f.precoMax)} min={5} max={500} passo={5} atual={f.precoMax} muda={f.setPrecoMax} />
      <label className="text-sm">
        <span className="mb-1 block font-medium">Setor</span>
        <select value={f.setor} onChange={(e) => f.setSetor(e.target.value)} className="campo">
          {["Todos", ...setores].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      </div>
    </div>
  );
}

function Faixa(p: { rotulo: string; valor: string; min: number; max: number; passo: number; atual: number; muda: (v: number) => void }) {
  return (
    <label className="text-sm">
      <span className="mb-1 flex justify-between font-medium">
        {p.rotulo} <span className="num font-normal text-texto-2">{p.valor}</span>
      </span>
      <input
        type="range"
        min={p.min}
        max={p.max}
        step={p.passo}
        value={p.atual}
        onChange={(e) => p.muda(Number(e.target.value))}
        className="h-8 w-full accent-[var(--serie-1)]"
      />
    </label>
  );
}
