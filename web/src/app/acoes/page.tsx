"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ListaMotivos, SeloAcao } from "@/components/Fundo";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import type { AnaliseAcao, Indicacao } from "@/lib/acoes";
import type { AtivoBolsa } from "@/lib/bolsa";
import { useBolsa } from "@/lib/usarBolsa";

export default function PaginaAcoes() {
  return (
    <Moldura
      titulo="Ações"
      subtitulo="As 100 ações mais negociadas da bolsa, analisadas por dividendos, preço, lucro e dívida. Regras automáticas sobre dados públicos: não substituem a sua análise."
    >
      <Acoes />
    </Moldura>
  );
}

const dec = (v: number | null, c = 1) => (v === null ? "—" : v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c }));
type Item = { a: AtivoBolsa; r: AnaliseAcao };

function Acoes() {
  const { bolsa, acoes, carregando, erro } = useBolsa();
  const [setor, setSetor] = useState("");
  const [busca, setBusca] = useState("");
  const itens = useMemo<Item[]>(
    () => (bolsa?.acoes ?? []).map((a) => ({ a, r: acoes.get(a.ticker)! })).sort((x, y) => y.r.nota - x.r.nota || (y.a.volume ?? 0) - (x.a.volume ?? 0)),
    [bolsa, acoes],
  );
  if (carregando) return <p className="text-sm text-texto-2">Carregando as ações…</p>;
  if (erro || !bolsa) return <Aviso>Os dados de ações ainda não estão disponíveis. Eles são atualizados junto com os dos fundos, nos dias úteis à noite.</Aviso>;

  const setores = [...new Set(itens.map((i) => i.a.setor))].sort();
  const t = busca.trim().toUpperCase();
  const filtrados = itens.filter((i) => (!setor || i.a.setor === setor) && (!t || i.a.ticker.includes(t) || i.a.nome.toUpperCase().includes(t)));
  const momento = itens.filter((i) => i.r.bomMomento);
  const porSetorMomento = momento.filter((x, _, todos) => todos.filter((y) => y.a.setor === x.a.setor).indexOf(x) < 2);
  const grupos: { acao: Indicacao; descricao: string }[] = [
    { acao: "Comprar", descricao: "Lucro, dívida e dividendos em ordem, com no máximo 1 ponto de atenção." },
    { acao: "Observar", descricao: "Têm qualidades, mas algo pede cuidado (preço alto, lucro caindo, poucos dividendos)." },
    { acao: "Evitar", descricao: "Têm problema grave: prejuízo, dívida muito alta ou vários pontos de atenção." },
  ];

  return (
    <div className="space-y-6">
      <Cartao titulo="Bom momento para comprar">
        <p className="-mt-2 mb-3 text-sm text-texto-2">
          Passaram nos critérios, estão abaixo do preço-alvo e não caíram mais de 30% em 12 meses. Preço-alvo: o menor entre o preço-teto de Bazin (dividendo médio de 3
          anos ÷ 6%) e o preço justo de Graham. No máximo 2 por setor.
        </p>
        {porSetorMomento.length === 0 ? (
          <p className="text-sm text-texto-2">Nenhuma ação em bom momento agora.</p>
        ) : (
          <ul className="divide-y divide-borda">
            {porSetorMomento.slice(0, 10).map((i) => (
              <LinhaAcao key={i.a.ticker} i={i} momento />
            ))}
          </ul>
        )}
      </Cartao>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Buscar</span>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="ITSA4, Petrobras…" className="campo" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Setor</span>
          <select value={setor} onChange={(e) => setSetor(e.target.value)} className="campo">
            <option value="">Todos</option>
            {setores.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>

      {grupos.map((g) => {
        const lista = filtrados.filter((i) => i.r.indicacao === g.acao);
        if (!lista.length) return null;
        return (
          <Cartao key={g.acao} titulo={`${g.acao} (${lista.length})`}>
            <p className="-mt-2 mb-3 text-sm text-texto-2">{g.descricao}</p>
            <Recolhida itens={lista} />
          </Cartao>
        );
      })}
      <Criterios />
    </div>
  );
}

function Recolhida({ itens }: { itens: Item[] }) {
  const [n, setN] = useState(8);
  return (
    <>
      <ul className="divide-y divide-borda">
        {itens.slice(0, n).map((i) => (
          <LinhaAcao key={i.a.ticker} i={i} />
        ))}
      </ul>
      {itens.length > n && (
        <button type="button" onClick={() => setN((x) => x + 20)} className="botao-sec mt-3 w-full">
          Ver mais {Math.min(20, itens.length - n)}
        </button>
      )}
    </>
  );
}

function LinhaAcao({ i, momento }: { i: Item; momento?: boolean }) {
  const { a, r } = i;
  return (
    <li>
      <Link href={`/ativo/?t=${a.ticker}`} className="flex items-center gap-3 py-3 active:bg-fundo">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold">
            {a.ticker} {!momento && <SeloAcao acao={r.indicacao} />}
          </p>
          <p className="truncate text-xs text-texto-2">
            {a.nome} · {a.setor}
          </p>
          <p className="num mt-0.5 text-xs text-texto-2">
            DY {formatarPct(r.ind.dy12m, 1)} · P/L {dec(r.ind.pl)} · ROE {r.ind.roe === null ? "—" : formatarPct(r.ind.roe, 0)}
          </p>
        </div>
        <div className="num shrink-0 text-right text-sm">
          <p className="font-semibold">{formatarBRL(a.preco)}</p>
          {r.precoAlvo !== null && (
            <p className={`text-xs ${a.preco <= r.precoAlvo ? "text-bom" : "text-texto-2"}`}>alvo {formatarBRL(r.precoAlvo)}</p>
          )}
        </div>
        <span className="text-lg text-texto-2" aria-hidden>
          ›
        </span>
      </Link>
      {momento && <ListaMotivos motivos={r.motivos.filter((m) => m.tipo === "positivo")} limite={2} />}
    </li>
  );
}

function Criterios() {
  return (
    <details className="rounded-2xl border border-borda bg-superficie p-5 text-sm">
      <summary className="cursor-pointer font-semibold">Como as ações são avaliadas</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-texto-2">
        <li>
          <strong>Lucro e rentabilidade</strong>: prejuízo em 12 meses é problema grave; ROE (lucro ÷ patrimônio) acima de 15% é bom, abaixo de 8% é fraco.
        </li>
        <li>
          <strong>Preço</strong>: P/L até 12 é barato, acima de 25 é caro; P/VP abaixo de 1 significa preço abaixo do patrimônio.
        </li>
        <li>
          <strong>Dívida</strong>: dívida líquida acima do patrimônio pede atenção; acima de 2 vezes é grave. Bancos e seguradoras ficam de fora desse critério.
        </li>
        <li>
          <strong>Dividendos</strong>: DY de 6% ou mais em 12 meses é bom; pagar todos os anos conta pontos. Os valores incluem dividendos e JCP, antes do IR
          sobre JCP.
        </li>
        <li>
          <strong>Preço-alvo</strong>: o menor entre Bazin (dividendo médio de 3 anos ÷ 6%, para quem paga quase todo ano) e Graham (√(22,5 × lucro por ação ×
          patrimônio por ação)). Usar o menor deixa margem de segurança.
        </li>
      </ul>
      <p className="mt-3 text-texto-2">Fontes: balanços trimestrais e anuais na CVM, cotações da brapi e histórico de preços e dividendos do Yahoo Finance.</p>
    </details>
  );
}
