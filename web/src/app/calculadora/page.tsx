"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LinkFundo, LinhaToque } from "@/components/Fundo";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { buscarProventos, mesesAteMeta, planoParaMeta, rendaDoValor, rendePorMil, type FiltroBusca } from "@/lib/calculadora";
import { contextoCarteira, montarRadar, useCarteira, useCriterios, useGuardado, useMercado, type LinhaRadar } from "@/lib/dados";
import { numeroBR } from "@/lib/operacoes";
import { melhoresParaAporte, recomendar } from "@/lib/recomendacao";

/** Um campo da calculadora guardado no navegador: o que você digitou continua lá ao reabrir o site. */
function useCampo<T>(nome: string, padrao: T) {
  const [salvo, setSalvo] = useGuardado<Record<string, unknown>>("monitor-fiis:calculadora", {});
  const valor = (nome in salvo ? salvo[nome] : padrao) as T;
  const mudar = (v: T) => setSalvo((atual) => ({ ...atual, [nome]: v }));
  return [valor, mudar] as const;
}

export default function PaginaCalculadora() {
  return (
    <Moldura titulo="Calculadora de proventos" subtitulo="Quanto investir para ter a renda que você quer, quanto rende um valor e quais fundos pagam mais.">
      <Suspense fallback={<p className="text-sm text-texto-2">Carregando…</p>}>
        <Calculadora />
      </Suspense>
    </Moldura>
  );
}

const ABAS = [
  { id: "meta", rotulo: "Minha meta" },
  { id: "fundo", rotulo: "Quanto recebo" },
  { id: "busca", rotulo: "Busca" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

const reais = (v: number) => formatarBRL(v);
const anosMeses = (m: number) => {
  const a = Math.floor(m / 12);
  const r = m % 12;
  return [a && `${a} ${a === 1 ? "ano" : "anos"}`, r && `${r} ${r === 1 ? "mês" : "meses"}`].filter(Boolean).join(" e ");
};

function Calculadora() {
  const params = useSearchParams();
  const [abaSalva, setAba] = useCampo<Aba>("aba", "meta");
  const [escolheuAba, setEscolheuAba] = useState(false);
  // Veio do botão "Quanto eu recebo?" de um fundo: abre direto nessa aba
  const aba: Aba = params.get("t") && !escolheuAba ? "fundo" : abaSalva;
  const { fundos, porTicker, carregando, erro } = useMercado();
  const { posicoes } = useCarteira();
  const { criterios } = useCriterios();
  const linhas = useMemo(() => montarRadar(fundos.filter((f) => f.vp)), [fundos]);
  const recomendados = useMemo(() => {
    const ctx = contextoCarteira(posicoes, porTicker);
    const recs = linhas.map((l) => recomendar(l, ctx(l.ticker, l.setor), criterios));
    const por = new Map(linhas.map((l) => [l.ticker, l]));
    return melhoresParaAporte(recs, 5).map((r) => por.get(r.ticker)!);
  }, [linhas, posicoes, porTicker, criterios]);

  if (carregando) return <p className="text-sm text-texto-2">Carregando os fundos…</p>;
  if (erro || !linhas.length) return <Aviso>Não foi possível carregar os dados de mercado. Recarregue a página.</Aviso>;

  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="Tipo de cálculo" className="flex gap-1 rounded-xl bg-fundo p-1">
        {ABAS.map((a) => (
          <button
            key={a.id}
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => {
              setEscolheuAba(true);
              setAba(a.id);
            }}
            className={`min-h-11 flex-1 rounded-lg px-2 text-sm font-medium ${aba === a.id ? "bg-superficie shadow-sm" : "text-texto-2"}`}
          >
            {a.rotulo}
          </button>
        ))}
      </div>
      {aba === "meta" && <Meta recomendados={recomendados} />}
      {aba === "fundo" && <QuantoRecebo linhas={linhas} doLink={params.get("t")?.toUpperCase() ?? ""} sugerido={recomendados[0]?.ticker ?? "MXRF11"} />}
      {aba === "busca" && <Busca linhas={linhas} />}
      <p className="text-xs text-texto-2">
        Os cálculos usam o provento médio de cada fundo nos últimos 12 meses e a cotação do último pregão. Provento não é garantido: pode subir ou cair. Fundos
        imobiliários pagam provento isento de IR para pessoa física.
      </p>
    </div>
  );
}

function Numero({ rotulo, valor, muda, prefixo, sufixo }: { rotulo: string; valor: string; muda: (v: string) => void; prefixo?: string; sufixo?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{rotulo}</span>
      <span className="flex items-center gap-2">
        {prefixo && <span className="text-texto-2">{prefixo}</span>}
        <input value={valor} onChange={(e) => muda(e.target.value)} inputMode="decimal" className="campo num" />
        {sufixo && <span className="shrink-0 text-texto-2">{sufixo}</span>}
      </span>
    </label>
  );
}

function Destaque({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="rounded-xl bg-fundo px-4 py-3">
      <p className="text-xs text-texto-2">{rotulo}</p>
      <p className="num text-xl font-semibold">{valor}</p>
      {detalhe && <p className="text-xs text-texto-2">{detalhe}</p>}
    </div>
  );
}

// ---------- Quero uma renda ----------

function Meta({ recomendados }: { recomendados: LinhaRadar[] }) {
  const [meta, setMeta] = useCampo("meta", "500");
  const [aporte, setAporte] = useCampo("aporte", "300");
  const m = numeroBR(meta);
  const a = numeroBR(aporte);
  const plano = planoParaMeta(m, recomendados);
  const dyMedio = plano.total > 0 ? plano.renda / plano.total : 0; // renda por real investido, ao mês
  const meses = mesesAteMeta(m, a, dyMedio);
  return (
    <Cartao titulo="Quanto preciso investir para ter uma renda por mês?">
      <div className="grid gap-4 sm:grid-cols-2">
        <Numero rotulo="Renda que eu quero por mês" valor={meta} muda={setMeta} prefixo="R$" />
        <Numero rotulo="Quanto consigo guardar por mês" valor={aporte} muda={setAporte} prefixo="R$" />
      </div>
      {!recomendados.length ? (
        <p className="mt-4 text-sm text-texto-2">Nenhum fundo passou nos critérios de compra agora. Veja a página Recomendações.</p>
      ) : !(m > 0) ? (
        <p className="mt-4 text-sm text-texto-2">Informe a renda que você quer.</p>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Destaque rotulo="Você precisa ter investido" valor={reais(plano.total)} detalhe={`rende ${reais(plano.renda)} por mês`} />
            <Destaque rotulo="Rendimento médio" valor={`${formatarPct(dyMedio * 100, 2)} ao mês`} detalhe={`${formatarPct(dyMedio * 1200, 1)} ao ano`} />
            <Destaque
              rotulo={`Guardando ${a > 0 ? reais(a) : "—"} por mês`}
              valor={meses ? anosMeses(meses) : "—"}
              detalhe={meses ? "reinvestindo os proventos" : "informe quanto consegue guardar"}
            />
          </div>
          <h3 className="mt-6 mb-2 text-sm font-semibold">Uma forma de montar, com os {plano.compras.length} melhores para comprar agora</h3>
          <ul className="divide-y divide-grade">
            {plano.compras.map((c) => {
              const l = recomendados.find((x) => x.ticker === c.ticker)!;
              return (
                <LinhaToque
                  key={c.ticker}
                  ticker={c.ticker}
                  sub={`${l.setor} · cota ${reais(l.preco)} · paga ${reais(l.mediaMensal)}/mês`}
                  direita={
                    <>
                      <p className="font-semibold">{c.cotas.toLocaleString("pt-BR")} cotas</p>
                      <p className="text-xs text-texto-2">
                        {reais(c.custo)} → {reais(c.rendaMensal)}/mês
                      </p>
                    </>
                  }
                />
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-texto-2">A renda é dividida por igual entre os fundos, para não depender de um só. Compre aos poucos, mês a mês.</p>
        </>
      )}
    </Cartao>
  );
}

// ---------- Quanto recebo ----------

function QuantoRecebo({ linhas, doLink, sugerido }: { linhas: LinhaRadar[]; doLink: string; sugerido: string }) {
  // Ordem: o fundo do botão "Quanto eu recebo?", depois o último que você digitou, depois o melhor para comprar agora
  const [tickerSalvo, setTickerSalvo] = useCampo("ticker", "");
  const [editou, setEditou] = useState(false);
  const ticker = doLink && !editou ? doLink : tickerSalvo || (editou ? "" : sugerido);
  const setTicker = (t: string) => {
    setEditou(true);
    setTickerSalvo(t);
  };
  const [valor, setValor] = useCampo("valor", "1000");
  const f = linhas.find((l) => l.ticker === ticker.trim().toUpperCase());
  const v = numeroBR(valor);
  const r = f && v > 0 ? rendaDoValor(v, f) : null;
  return (
    <Cartao titulo="Quanto recebo investindo em um fundo?">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Fundo</span>
          <input value={ticker} onChange={(e) => setTicker(e.target.value)} list="lista-calc" autoCapitalize="characters" className="campo uppercase" />
          <datalist id="lista-calc">
            {linhas.map((l) => (
              <option key={l.ticker} value={l.ticker} />
            ))}
          </datalist>
        </label>
        <Numero rotulo="Valor a investir" valor={valor} muda={setValor} prefixo="R$" />
      </div>
      {!f ? (
        <p className="mt-4 text-sm text-texto-2">Escolha um fundo da lista.</p>
      ) : !r || r.cotas === 0 ? (
        <p className="mt-4 text-sm text-texto-2">O valor não compra nenhuma cota: a cota de {f.ticker} custa {reais(f.preco)}.</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Destaque rotulo="Compra" valor={`${r.cotas.toLocaleString("pt-BR")} cotas`} detalhe={`${reais(r.custo)} · sobram ${reais(r.sobra)}`} />
            <Destaque rotulo="Recebe por mês" valor={reais(r.mensal)} detalhe={`${reais(f.mediaMensal)} por cota`} />
            <Destaque rotulo="Recebe por ano" valor={reais(r.anual)} detalhe={`DY de ${formatarPct(f.dy12m, 1)}`} />
            <Destaque rotulo="Para 1 cota grátis por mês" valor={f.mediaMensal > 0 ? `${Math.ceil(f.preco / f.mediaMensal).toLocaleString("pt-BR")} cotas` : "—"} detalhe="o provento compra uma cota nova" />
          </div>
          <p className="mt-4 text-sm">
            <LinkFundo ticker={f.ticker} className="text-serie hover:underline">
              Ver a análise de {f.ticker} e se é bom momento para comprar →
            </LinkFundo>
          </p>
        </>
      )}
    </Cartao>
  );
}

// ---------- Busca por provento ----------

function Busca({ linhas }: { linhas: LinhaRadar[] }) {
  const [dyMin, setDyMin] = useCampo("dyMin", "10");
  const [precoMax, setPrecoMax] = useCampo("precoMax", "");
  const [setor, setSetor] = useCampo("setor", "");
  const [todoMes, setTodoMes] = useCampo("todoMes", true);
  const [ordem, setOrdem] = useCampo<FiltroBusca["ordem"]>("ordem", "rende");
  const [limite, setLimite] = useState(20);
  const setores = useMemo(() => [...new Set(linhas.map((l) => l.setor))].sort(), [linhas]);
  const filtro: FiltroBusca = { dyMin: numeroBR(dyMin) || 0, precoMax: precoMax.trim() ? numeroBR(precoMax) : null, setor, somenteTodoMes: todoMes, ordem };
  // DY acima de 16% raramente se repete: fica de fora para a busca não destacar armadilhas
  const lista = buscarProventos(
    linhas.filter((l) => l.dy12m <= 16 && l.pvp >= 0.65),
    filtro,
  );
  return (
    <Cartao titulo="Busca por provento">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Numero rotulo="DY mínimo" valor={dyMin} muda={setDyMin} sufixo="% ao ano" />
        <Numero rotulo="Cota até" valor={precoMax} muda={setPrecoMax} prefixo="R$" />
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Setor</span>
          <select value={setor} onChange={(e) => setSetor(e.target.value)} className="campo">
            <option value="">Todos</option>
            {setores.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Ordenar por</span>
          <select value={ordem} onChange={(e) => setOrdem(e.target.value as FiltroBusca["ordem"])} className="campo">
            <option value="rende">Quanto R$ 1.000 rendem</option>
            <option value="provento">Provento por cota</option>
            <option value="preco">Cota mais barata</option>
          </select>
        </label>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={todoMes} onChange={(e) => setTodoMes(e.target.checked)} className="h-5 w-5" />
        Só fundos que pagaram nos 12 meses
      </label>
      <p className="mt-4 text-sm text-texto-2">
        {lista.length} {lista.length === 1 ? "fundo encontrado" : "fundos encontrados"}. Fundos com DY acima de 16% ou P/VP abaixo de 0,65 ficam de fora: costumam ser armadilha.
      </p>
      <ul className="mt-2 divide-y divide-grade">
        {lista.slice(0, limite).map((l) => (
          <LinhaToque
            key={l.ticker}
            ticker={l.ticker}
            sub={`${l.setor} · cota ${reais(l.preco)}`}
            direita={
              <>
                <p className="font-semibold">{reais(rendePorMil(l))}/mês</p>
                <p className="text-xs text-texto-2">
                  por R$ 1.000 · DY {formatarPct(l.dy12m, 1)}
                </p>
              </>
            }
            abaixo={`Paga ${reais(l.mediaMensal)} por cota ao mês · P/VP ${l.pvp.toFixed(2).replace(".", ",")}`}
          />
        ))}
      </ul>
      {lista.length > limite && (
        <button type="button" onClick={() => setLimite((n) => n + 20)} className="botao-sec mt-3 w-full">
          Ver mais {Math.min(20, lista.length - limite)}
        </button>
      )}
    </Cartao>
  );
}
