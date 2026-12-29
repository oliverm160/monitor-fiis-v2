"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type ReactNode } from "react";
import { LinkFundo, SeloAcao } from "@/components/Fundo";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { comparar, CRITERIOS_COMPARACAO, lerTickers, type ItemComparado } from "@/lib/comparar";
import { contextoCarteira, montarRadar, useCarteira, useCriterios, useMercado, type FundoMercado, type LinhaRadar } from "@/lib/dados";
import { avaliarMomento, type Momento } from "@/lib/momento";
import { recomendar, type Recomendacao } from "@/lib/recomendacao";

const MAXIMO = 4;

export default function PaginaComparar() {
  return (
    <Moldura titulo="Comparar fundos" subtitulo="Coloque até 4 fundos lado a lado. O melhor em cada critério ganha um ✓.">
      <Suspense fallback={<p className="text-sm text-texto-2">Carregando…</p>}>
        <Comparador />
      </Suspense>
    </Moldura>
  );
}

type Coluna = { fundo: FundoMercado; linha: LinhaRadar; rec: Recomendacao | null; momento: Momento | null; item: ItemComparado };

const dec = (v: number, casas = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const grande = (v: number | null) =>
  v === null ? "—" : v < 1e6 ? `R$ ${Math.round(v / 1000).toLocaleString("pt-BR")} mil` : v >= 1e9 ? `R$ ${(v / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi` : `R$ ${Math.round(v / 1e6).toLocaleString("pt-BR")} mi`;
const sinal = (v: number) => `${v > 0 ? "+" : ""}${formatarPct(v, 1)}`;

function Comparador() {
  const router = useRouter();
  const param = useSearchParams().get("t");
  const tickers = useMemo(() => lerTickers(param, MAXIMO), [param]);
  const { fundos, porTicker, carregando, erro } = useMercado();
  const { posicoes } = useCarteira();
  const { criterios } = useCriterios();
  const [novo, setNovo] = useState("");

  const ir = (lista: string[]) => router.replace(lista.length ? `/comparar/?t=${lista.join(",")}` : "/comparar/", { scroll: false });

  const colunas = useMemo<Coluna[]>(() => {
    const ctx = contextoCarteira(posicoes, porTicker);
    return tickers
      .map((t) => porTicker.get(t))
      .filter((f): f is FundoMercado => !!f)
      .map((fundo) => {
        const linha = montarRadar([fundo])[0];
        const rec = fundo.vp ? recomendar(linha, ctx(fundo.ticker, fundo.setor), criterios) : null;
        const momento = rec ? avaliarMomento(linha, rec, criterios.dyMinimo) : null;
        const item: ItemComparado = {
          ticker: fundo.ticker,
          dy12m: linha.dy12m,
          pvp: linha.pvp,
          mesesPagos: linha.mesesPagos,
          tendencia: linha.tendencia,
          cv: linha.cv,
          vpVar12m: linha.vpVar12m,
          patrimonio: fundo.patrimonio,
          cotistas: fundo.cotistas,
          volume: fundo.volume,
          taxaAdm: fundo.taxaAdm,
          vacancia: linha.vacancia,
          dividaPct: linha.dividaPct,
          nota: rec?.nota ?? null,
        };
        return { fundo, linha, rec, momento, item };
      });
  }, [tickers, porTicker, posicoes, criterios]);

  const resultado = useMemo(() => comparar(colunas.map((c) => c.item)), [colunas]);

  // Sugestões: os fundos de melhor nota do mesmo setor do primeiro escolhido
  const sugestoes = useMemo(() => {
    const base = colunas[0]?.fundo;
    if (!base || colunas.length >= MAXIMO) return [];
    return montarRadar(fundos.filter((f) => f.setor === base.setor && f.vp && !tickers.includes(f.ticker) && (f.patrimonio ?? 0) >= 3e8 && (f.volume ?? 0) >= 1e6 && (f.cotistas ?? 0) >= 5000))
      .slice(0, MAXIMO - colunas.length)
      .map((l) => l.ticker);
  }, [colunas, fundos, tickers]);

  if (carregando) return <p className="text-sm text-texto-2">Carregando…</p>;
  if (erro) return <Aviso>Não foi possível carregar os dados de mercado ({erro}). Recarregue a página.</Aviso>;

  const naoEncontrados = tickers.filter((t) => !porTicker.has(t));
  const adicionar = (t: string) => {
    const tk = t.trim().toUpperCase();
    if (!porTicker.has(tk) || tickers.includes(tk) || tickers.length >= MAXIMO) return;
    ir([...tickers, tk]);
    setNovo("");
  };
  const valido = porTicker.has(novo.trim().toUpperCase()) && !tickers.includes(novo.trim().toUpperCase());

  return (
    <div className="space-y-6">
      <Cartao titulo={`Fundos escolhidos (${colunas.length} de ${MAXIMO})`}>
        <div className="flex flex-wrap items-center gap-2">
          {colunas.map((c) => (
            <span key={c.fundo.ticker} className="inline-flex items-center gap-1 rounded-xl border border-borda py-0.5 pr-0.5 pl-3 text-sm font-medium sm:rounded-lg sm:py-1 sm:pr-1">
              {c.fundo.ticker}
              <button
                type="button"
                onClick={() => ir(tickers.filter((t) => t !== c.fundo.ticker))}
                className="grid h-9 w-9 place-items-center rounded-lg text-lg text-texto-2 hover:bg-fundo hover:text-texto sm:h-6 sm:w-6 sm:text-base"
                aria-label={`Tirar ${c.fundo.ticker} da comparação`}
              >
                ×
              </button>
            </span>
          ))}
          {colunas.length < MAXIMO && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                adicionar(novo);
              }}
            >
              <input
                value={novo}
                onChange={(e) => setNovo(e.target.value)}
                list="lista-fundos"
                placeholder="Ex.: HGLG11"
                aria-label="Código do fundo para adicionar"
                className="campo w-36 uppercase"
              />
              <datalist id="lista-fundos">
                {fundos.map((f) => (
                  <option key={f.ticker} value={f.ticker}>
                    {f.nome}
                  </option>
                ))}
              </datalist>
              <button type="submit" className="botao" disabled={!valido}>
                Adicionar
              </button>
            </form>
          )}
        </div>
        {naoEncontrados.length > 0 && <p className="mt-3 text-sm text-ruim">Não encontrado na bolsa: {naoEncontrados.join(", ")}.</p>}
        {sugestoes.length > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-texto-2">
            Comparar com os melhores de {colunas[0].fundo.setor}:
            {sugestoes.map((t) => (
              <button key={t} type="button" onClick={() => adicionar(t)} className="botao-sec">
                + {t}
              </button>
            ))}
          </p>
        )}
      </Cartao>

      {colunas.length < 2 ? (
        <Aviso>
          {colunas.length === 0
            ? "Escolha pelo menos 2 fundos para comparar. Dica: na página de um fundo, clique em “Comparar com outros”."
            : "Escolha mais um fundo para começar a comparação."}
        </Aviso>
      ) : (
        <>
          <Veredito colunas={colunas} placar={resultado.placar} destaque={resultado.destaque} />
          <Cuidados colunas={colunas} />
          <Tabela colunas={colunas} melhores={resultado.melhores} dyMinimo={criterios.dyMinimo} />
          <p className="text-xs text-texto-2">
            O placar conta só os critérios com ✓. Vencer mais critérios não garante que o fundo é melhor para você: veja também o setor,
            o momento de compra e quanto você já tem de cada setor na carteira.
          </p>
        </>
      )}
    </div>
  );
}

function Veredito({ colunas, placar, destaque }: { colunas: Coluna[]; placar: { ticker: string; vitorias: number }[]; destaque: string | null }) {
  const total = CRITERIOS_COMPARACAO.length;
  const comNota = colunas.filter((c) => c.rec);
  const melhorNota = comNota.length ? comNota.reduce((a, b) => (b.rec!.nota > a.rec!.nota ? b : a)) : null;
  return (
    <Cartao titulo="Resultado">
      <p className="text-lg font-semibold">
        {destaque
          ? `${destaque} vai melhor em ${placar[0].vitorias} de ${total} critérios.`
          : `Empate: ${placar
              .filter((p) => p.vitorias === placar[0].vitorias)
              .map((p) => p.ticker)
              .join(" e ")} vencem ${placar[0].vitorias} critérios cada.`}
      </p>
      {melhorNota && melhorNota.fundo.ticker !== destaque && (
        <p className="mt-1 text-sm text-texto-2">
          Mas a melhor recomendação é <span className="font-medium text-texto">{melhorNota.fundo.ticker}</span> (nota {melhorNota.rec!.nota}
          ): a nota pesa os riscos, e o placar só conta quem vence cada critério.
        </p>
      )}
      <div className="mt-4 grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(12rem, 1fr))` }}>
        {colunas.map((c) => {
          const v = placar.find((p) => p.ticker === c.fundo.ticker)?.vitorias ?? 0;
          return (
            <div key={c.fundo.ticker} className={`rounded-lg border p-4 ${c.fundo.ticker === destaque ? "border-bom" : "border-borda"}`}>
              <div className="flex items-center justify-between gap-2">
                <LinkFundo ticker={c.fundo.ticker} className="text-base font-semibold hover:underline" />
                {c.rec && <SeloAcao acao={c.rec.acao} />}
              </div>
              <p className="mt-1 truncate text-xs text-texto-2" title={c.fundo.nome}>
                {c.fundo.setor}
              </p>
              <p className="num mt-3 text-sm">
                <span className="font-semibold">{v}</span> de {total} critérios
              </p>
              <div className="mt-1.5 h-1.5 rounded-full bg-fundo" aria-hidden>
                <div className="h-full rounded-full bg-serie" style={{ width: `${(v / total) * 100}%` }} />
              </div>
              <p className="mt-3 text-sm">
                <span className="text-texto-2">Momento: </span>
                <span className={c.momento?.veredito === "Bom momento" ? "font-medium text-bom" : c.momento?.veredito === "Evite" ? "font-medium text-ruim" : "font-medium"}>
                  {c.momento?.veredito ?? "sem dados"}
                </span>
              </p>
            </div>
          );
        })}
      </div>
    </Cartao>
  );
}

type Linha = { rotulo: string; dica?: string; chave?: keyof ItemComparado; valor: (c: Coluna) => ReactNode };

function Tabela({ colunas, melhores, dyMinimo }: { colunas: Coluna[]; melhores: Record<string, string[]>; dyMinimo: number }) {
  const grupos: { titulo: string; linhas: Linha[] }[] = [
    {
      titulo: "Recomendação",
      linhas: [
        { rotulo: "Nota", chave: "nota", valor: (c) => (c.rec ? `${c.rec.nota} de 100` : "—") },
        { rotulo: "Preço hoje", valor: (c) => formatarBRL(c.fundo.preco) },
        { rotulo: `Preço-teto (DY de ${dyMinimo}%)`, dica: "Máximo a pagar para receber o seu DY mínimo", valor: (c) => (c.momento?.precoTeto ? formatarBRL(c.momento.precoTeto) : "—") },
      ],
    },
    {
      titulo: "Renda",
      linhas: [
        { rotulo: "DY 12 meses", chave: "dy12m", valor: (c) => (c.linha.mesesPagos ? formatarPct(c.linha.dy12m, 1) : "—") },
        { rotulo: "Provento médio por cota", valor: (c) => (c.linha.mediaMensal ? `${formatarBRL(c.linha.mediaMensal)}/mês` : "—") },
        { rotulo: "Meses com provento", chave: "mesesPagos", valor: (c) => `${c.linha.mesesPagos} de 12` },
        { rotulo: "Estabilidade", dica: "Quanto o provento varia de um mês para o outro", chave: "cv", valor: (c) => (c.linha.mesesPagos ? `${estabilidade(c.linha.cv)} · ${Math.round(c.linha.cv * 100)}%` : "—") },
        { rotulo: "Tendência", dica: "Últimos 6 meses comparados aos 6 anteriores", chave: "tendencia", valor: (c) => (c.linha.mesesPagos ? sinal(c.linha.tendencia) : "—") },
      ],
    },
    {
      titulo: "Preço e patrimônio",
      linhas: [
        { rotulo: "P/VP", dica: "Abaixo de 1 = cota mais barata que o patrimônio", chave: "pvp", valor: (c) => (c.linha.pvp > 0 ? dec(c.linha.pvp) : "—") },
        { rotulo: "Valor patrimonial em 12 meses", chave: "vpVar12m", valor: (c) => (c.linha.vpVar12m !== null ? sinal(c.linha.vpVar12m) : "—") },
        { rotulo: "Patrimônio", chave: "patrimonio", valor: (c) => grande(c.fundo.patrimonio) },
        { rotulo: "Liquidez (último pregão)", chave: "volume", valor: (c) => grande(c.fundo.volume) },
        { rotulo: "Cotistas", valor: (c) => (c.fundo.cotistas ? c.fundo.cotistas.toLocaleString("pt-BR") : "—") },
      ],
    },
    {
      titulo: "Imóveis e dívidas",
      linhas: [
        { rotulo: "Vacância", dica: "Imóveis vagos (informe trimestral da CVM)", chave: "vacancia", valor: (c) => (c.linha.vacancia !== null ? formatarPct(c.linha.vacancia, 1) : "—") },
        { rotulo: "Inadimplência", dica: "Aluguel que os inquilinos não pagaram", valor: (c) => (c.linha.inadimplencia !== null ? formatarPct(c.linha.inadimplencia, 1) : "—") },
        { rotulo: "Dívidas e obrigações", dica: "Em % do patrimônio do fundo", chave: "dividaPct", valor: (c) => (c.linha.dividaPct !== null ? `${formatarPct(c.linha.dividaPct, 0)} do patrimônio` : "—") },
      ],
    },
    {
      titulo: "Gestão",
      linhas: [
        { rotulo: "Taxa de administração", chave: "taxaAdm", valor: (c) => (c.fundo.taxaAdm !== null ? `${formatarPct(c.fundo.taxaAdm, 2)} ao ano` : "—") },
        { rotulo: "Gestão", valor: (c) => c.fundo.gestao ?? "—" },
        { rotulo: "Setor", valor: (c) => `${c.fundo.setor}${c.fundo.setorEstimado ? "*" : ""}` },
      ],
    },
  ];

  return (
    <Cartao titulo="Lado a lado">
      <div className="-mx-5 overflow-x-auto">
        <table className="tabela w-full text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-56 bg-superficie">Critério</th>
              {colunas.map((c) => (
                <th key={c.fundo.ticker} className="text-right">
                  <LinkFundo ticker={c.fundo.ticker} className="text-sm font-semibold text-texto hover:underline" />
                </th>
              ))}
            </tr>
          </thead>
          {grupos.map((g) => (
            <tbody key={g.titulo}>
              <tr>
                <td colSpan={colunas.length + 1} className="bg-fundo text-xs font-semibold tracking-wide text-texto-2 uppercase">
                  <span className="sticky left-3">
                  {g.titulo}
                  </span>
                </td>
              </tr>
              {g.linhas.map((l) => (
                <tr key={l.rotulo}>
                  <td className="sticky left-0 z-10 max-w-36 bg-superficie whitespace-normal text-texto-2 sm:max-w-none" title={l.dica}>
                    {l.rotulo}
                    {l.dica && <span className="sr-only"> ({l.dica})</span>}
                  </td>
                  {colunas.map((c) => {
                    const venceu = l.chave ? (melhores[l.chave] ?? []).includes(c.fundo.ticker) : false;
                    return (
                      <td key={c.fundo.ticker} className={`num text-right ${venceu ? "font-semibold" : ""}`}>
                        {venceu && (
                          <span className="mr-1 text-bom" aria-label="melhor">
                            ✓
                          </span>
                        )}
                        {l.valor(c)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <p className="mt-3 text-xs text-texto-2">
        ✓ = melhor entre os fundos comparados. <span className="sm:hidden">Deslize a tabela para o lado para ver todos os fundos.</span>
        <span className="hidden sm:inline">Passe o mouse no nome do critério para ver o que ele mede.</span>
      </p>
    </Cartao>
  );
}

/** Avisos que o placar não mostra: pouca liquidez, poucos cotistas, setor estimado. */
function Cuidados({ colunas }: { colunas: Coluna[] }) {
  const avisos = colunas.flatMap((c) => {
    const lista: string[] = [];
    if (c.fundo.volume !== null && c.fundo.volume < 500_000) lista.push("negocia pouco na bolsa: pode ser difícil vender sem baixar o preço");
    if (c.fundo.cotistas !== null && c.fundo.cotistas < 5000) lista.push(`tem só ${c.fundo.cotistas.toLocaleString("pt-BR")} cotistas`);
    if (c.rec?.acao === "Evitar" || c.rec?.acao === "Revisar") lista.push("está como Evitar nas recomendações");
    return lista.length ? [{ ticker: c.fundo.ticker, texto: lista.join("; ") }] : [];
  });
  if (!avisos.length) return null;
  return (
    <Aviso>
      <ul className="space-y-1">
        {avisos.map((a) => (
          <li key={a.ticker}>
            <span className="font-semibold">{a.ticker}</span> {a.texto}.
          </li>
        ))}
      </ul>
    </Aviso>
  );
}

function estabilidade(cv: number) {
  // cv é fração: 0,10 = o provento varia 10% em torno da média
  if (cv < 0.1) return "Muito estável";
  if (cv < 0.25) return "Estável";
  if (cv < 0.5) return "Varia";
  return "Varia muito";
}
