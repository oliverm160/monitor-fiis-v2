"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { LinkFundo, ListaMotivos, SeloAcao } from "@/components/Fundo";
import { contextoCarteira, montarRadar, useCarteira, useCriterios, useMercado, type LinhaRadar } from "@/lib/dados";
import { avaliarMomento } from "@/lib/momento";
import { melhoresParaAporte, recomendar, type Acao, type Criterios, type Recomendacao } from "@/lib/recomendacao";

export default function PaginaRecomendacoes() {
  return (
    <Moldura
      titulo="Recomendações"
      subtitulo="O que comprar, manter ou evitar, com o motivo de cada indicação. São regras automáticas sobre dados públicos: não substituem a leitura do relatório gerencial."
    >
      <Recomendacoes />
    </Moldura>
  );
}

type Item = { rec: Recomendacao; linha: LinhaRadar; naCarteira: boolean; pesoFundo: number };

function Recomendacoes() {
  const { fundos, porTicker: mercado, carregando, erro } = useMercado();
  const { posicoes, carregando: carregandoCarteira } = useCarteira();
  const { criterios, mudar } = useCriterios();
  // Sem dados da CVM não há como avaliar: esses fundos ficam de fora (Fiagros, por exemplo)
  const avaliaveis = useMemo(() => fundos.filter((f) => f.vp), [fundos]);

  const itens = useMemo<Item[]>(() => {
    const radar = montarRadar(avaliaveis);
    const contexto = contextoCarteira(posicoes, mercado);
    return radar
      .map((linha) => {
        const ctx = contexto(linha.ticker, linha.setor);
        const rec = recomendar(linha, ctx, criterios);
        return { rec, linha, naCarteira: ctx.naCarteira, pesoFundo: ctx.pesoFundoPct };
      })
      .sort((a, b) => b.rec.nota - a.rec.nota || b.linha.score - a.linha.score);
  }, [avaliaveis, posicoes, mercado, criterios]);

  const porTicker = useMemo(() => new Map(itens.map((i) => [i.rec.ticker, i])), [itens]);
  const melhores = useMemo(() => melhoresParaAporte(itens.map((i) => i.rec)), [itens]);
  // Bom momento: passou nos critérios e o preço está abaixo do teto e perto do VP (mesma regra da página do fundo)
  const bomMomento = useMemo(
    () =>
      itens
        .map((i) => ({ i, m: avaliarMomento(i.linha, i.rec, criterios.dyMinimo) }))
        .filter((x) => x.m.veredito === "Bom momento")
        .sort((a, b) => b.i.rec.nota - a.i.rec.nota)
        // no máximo 2 do mesmo setor, para a lista não virar só fundos de papel
        .filter((x, _, todos) => todos.filter((y) => y.i.linha.setor === x.i.linha.setor).indexOf(x) < 2),
    [itens, criterios.dyMinimo],
  );
  const daCarteira = itens.filter((i) => i.naCarteira);
  const semDados = carregando ? [] : posicoes.filter((p) => !porTicker.has(p.ticker)).map((p) => p.ticker);
  const doRadar = itens.filter((i) => !i.naCarteira);
  const grupos: { acao: Acao; titulo: string; descricao: string }[] = [
    { acao: "Comprar", titulo: "Comprar", descricao: "Pagam pelo menos o seu DY mínimo, sem problema grave e com no máximo 1 ponto de atenção." },
    { acao: "Observar", titulo: "Observar", descricao: "Têm qualidades, mas pagam menos que o seu mínimo, têm pontos de atenção ou são de um setor que já pesa na sua carteira." },
    { acao: "Evitar", titulo: "Evitar", descricao: "Têm pelo menos um problema grave ou nota baixa. Muitos são fundos pequenos." },
  ];

  return (
    <div className="space-y-6">
      <PainelCriterios criterios={criterios} mudar={mudar} />

      {carregando || carregandoCarteira ? (
        <p className="text-sm text-texto-2">Analisando os fundos…</p>
      ) : erro || itens.length === 0 ? (
        <Aviso>Não foi possível carregar os dados de mercado. Recarregue a página.</Aviso>
      ) : (
        <>
          <Cartao
            titulo="Melhores para o próximo aporte"
            acao={
              <Link href="/aporte" className="-my-2 py-2 text-sm text-serie hover:underline">
                Simular quanto comprar →
              </Link>
            }
          >
            {melhores.length === 0 ? (
              <p className="text-sm text-texto-2">
                Nenhum fundo passou em todos os critérios agora. Veja a lista “Observar” abaixo ou ajuste o DY mínimo.
              </p>
            ) : (
              <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {melhores.map((r, i) => (
                  <li key={r.ticker} className="rounded-lg border border-borda p-4">
                    <CabecalhoFundo item={porTicker.get(r.ticker)!} posicao={i + 1} />
                    <ListaMotivos motivos={r.motivos} limite={4} />
                    <LinkFundo ticker={r.ticker} className="botao-sec mt-3 w-full text-serie sm:w-auto sm:border-0 sm:px-0 sm:hover:bg-transparent sm:hover:underline">
                      Ver análise completa →
                    </LinkFundo>
                  </li>
                ))}
              </ol>
            )}
          </Cartao>

          <Cartao
            titulo="Bom momento para comprar"
            acao={
              <Link href="/calculadora" className="-my-2 py-2 text-sm text-serie hover:underline">
                Calcular renda →
              </Link>
            }
          >
            <p className="-mt-2 mb-3 text-sm text-texto-2">
              Fundos que passaram nos critérios e estão com preço abaixo do teto para o seu DY mínimo de {formatarPct(criterios.dyMinimo, 0)}, sem ágio sobre o patrimônio. Os de
              nota maior vêm primeiro, com no máximo 2 por setor.
            </p>
            {bomMomento.length === 0 ? (
              <p className="text-sm text-texto-2">Nenhum fundo em bom momento agora. Crie um alerta de preço na página Alertas para ser avisado.</p>
            ) : (
              <ul className="divide-y divide-borda">
                {bomMomento.slice(0, 8).map(({ i, m }) => (
                  <li key={i.rec.ticker} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <LinkFundo ticker={i.rec.ticker} className="font-semibold hover:underline">
                        {i.rec.ticker}
                      </LinkFundo>
                      <p className="truncate text-xs text-texto-2">
                        {i.linha.setor} · DY {formatarPct(i.linha.dy12m, 1)} · P/VP {i.linha.pvp.toFixed(2).replace(".", ",")}
                      </p>
                    </div>
                    <div className="num text-right text-sm">
                      <p className="font-semibold">{formatarBRL(i.linha.preco)}</p>
                      <p className="text-xs text-bom">
                        teto {formatarBRL(m.precoTeto ?? 0)} (−{formatarPct(Math.abs(m.distanciaTetoPct ?? 0), 0)})
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>

          {(daCarteira.length > 0 || semDados.length > 0) && (
            <Cartao titulo="Sua carteira">
              {semDados.length > 0 && (
                <p className="mb-3 text-sm text-texto-2">Sem dados suficientes para analisar (sem informe na CVM ou fora da bolsa): {semDados.join(", ")}.</p>
              )}
              <ul className="divide-y divide-borda">
                {daCarteira.map((i) => (
                  <LinhaFundo key={i.rec.ticker} item={i} />
                ))}
              </ul>
            </Cartao>
          )}

          {grupos.map((g) => {
            const lista = doRadar.filter((i) => i.rec.acao === g.acao);
            if (lista.length === 0) return null;
            return (
              <Cartao key={g.acao} titulo={`${g.titulo} (${lista.length})`}>
                <p className="-mt-2 mb-3 text-sm text-texto-2">{g.descricao}</p>
                <ListaRecolhida itens={lista} />
              </Cartao>
            );
          })}
        </>
      )}

      <details className="rounded-xl border border-borda bg-superficie p-5 text-sm">
        <summary className="cursor-pointer font-medium">Quais critérios são usados</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-texto-2">
          <li>
            <strong className="text-texto">Renda:</strong> DY dos últimos 12 meses comparado ao seu mínimo. DY acima de 16% é tratado
            como suspeito, porque raramente se repete.
          </li>
          <li>
            <strong className="text-texto">Preço (P/VP):</strong> entre 0,75 e 1,05 é bom. Abaixo de 0,75 o desconto costuma esconder
            problema; abaixo de 0,65 é sinal grave. Acima de 1,10 está caro.
          </li>
          <li>
            <strong className="text-texto">Regularidade:</strong> pagou nos 12 meses, sem queda forte nos proventos dos últimos 6 meses
            e sem grandes oscilações.
          </li>
          <li>
            <strong className="text-texto">Patrimônio:</strong> o valor patrimonial por cota não pode encolher. Queda de 5% em 12 meses
            pede atenção; de 10% é grave.
          </li>
          <li>
            <strong className="text-texto">Porte e liquidez:</strong> fundos com menos de R$ 300 milhões são evitados; menos de 50 mil
            cotistas indica que pode ser difícil vender.
          </li>
          <li>
            <strong className="text-texto">Sua carteira:</strong> não recomenda aumentar um fundo ou setor que já passou do limite que
            você escolheu, e dá preferência a setores que você ainda não tem.
          </li>
        </ol>
        <p className="mt-3 text-texto-2">
          Qualquer problema grave leva a <strong>Evitar</strong> (ou <strong>Revisar</strong>, se já está na carteira). Fora isso, a
          nota parte do score do Radar, perde pontos a cada alerta e ganha um pouco quando o fundo diversifica a sua carteira. Para ser <strong>Comprar</strong> (ou{" "}
          <strong>Aumentar</strong>) o fundo precisa de nota 65 ou mais, pagar pelo menos o seu DY mínimo e ter no máximo 1 ponto de
          atenção. Os demais ficam em <strong>Observar</strong> (ou <strong>Manter</strong>), com nota de no máximo 64.
        </p>
        <p className="mt-3 text-texto-2">
          Entram todos os FIIs da bolsa com informe na CVM. Setores com * são estimados pela composição da carteira do fundo. Os dados vêm do informe mensal que cada fundo entrega à CVM, dos proventos anunciados e da cotação do último pregão. Eles não mostram vacância,
          inadimplência nem a qualidade dos inquilinos e devedores: leia o relatório gerencial do fundo antes de comprar.
        </p>
      </details>
    </div>
  );
}

function PainelCriterios({ criterios, mudar }: { criterios: Criterios; mudar: (p: Partial<Criterios>) => void }) {
  const controles: { chave: keyof Criterios; rotulo: string; min: number; max: number; passo: number; sufixo: string }[] = [
    { chave: "dyMinimo", rotulo: "DY mínimo que você quer", min: 6, max: 15, passo: 0.5, sufixo: "% ao ano" },
    { chave: "pesoMaxFundo", rotulo: "Máximo da carteira em um fundo", min: 5, max: 50, passo: 5, sufixo: "%" },
    { chave: "pesoMaxSetor", rotulo: "Máximo da carteira em um setor", min: 15, max: 70, passo: 5, sufixo: "%" },
  ];
  return (
    <Cartao titulo="Seus critérios">
      <div className="grid gap-4 sm:grid-cols-3">
        {controles.map((c) => (
          <label key={c.chave} className="text-sm">
            <span className="mb-1 flex justify-between font-medium">
              {c.rotulo}
              <span className="num font-normal text-texto-2">
                {criterios[c.chave].toLocaleString("pt-BR")}
                {c.sufixo}
              </span>
            </span>
            <input
              type="range"
              min={c.min}
              max={c.max}
              step={c.passo}
              value={criterios[c.chave]}
              onChange={(e) => mudar({ [c.chave]: Number(e.target.value) })}
              className="mt-3 w-full accent-[var(--serie-1)]"
            />
          </label>
        ))}
      </div>
    </Cartao>
  );
}

function CabecalhoFundo({ item, posicao }: { item: Item; posicao?: number }) {
  const { rec, linha } = item;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-texto-2">
          {posicao ? `${posicao}º · ` : ""}
          {rec.setor}
          {linha.setorEstimado && "*"}
          {item.naCarteira && ` · ${formatarPct(item.pesoFundo, 0)} da carteira`}
        </p>
        <SeloAcao acao={rec.acao} />
      </div>
      <p className="mt-1 flex items-baseline justify-between">
        <LinkFundo ticker={rec.ticker} className="text-lg font-semibold text-serie hover:underline" />
        <span className="num text-sm text-texto-2">Nota {rec.nota}</span>
      </p>
      <p className="num mt-1 text-xs text-texto-2">
        {formatarBRL(linha.preco)} · P/VP {linha.pvp > 0 ? linha.pvp.toFixed(2).replace(".", ",") : "—"} · DY {formatarPct(linha.dy12m, 1)}
      </p>
    </div>
  );
}

function LinhaFundo({ item }: { item: Item }) {
  const { rec } = item;
  const principal = rec.motivos[0];
  const detalhe = `${rec.setor}${item.linha.setorEstimado ? "*" : ""}${principal ? ` · ${principal.texto}` : ""}`;
  return (
    <li>
      <LinkFundo
        ticker={rec.ticker}
        className="-mx-2 flex min-h-16 w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-fundo active:bg-fundo"
      >
        <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
          <span className="flex items-center gap-2 sm:contents">
            <span className="font-semibold text-texto sm:w-20 sm:shrink-0 sm:font-medium sm:text-serie">{rec.ticker}</span>
            <span className="sm:w-24 sm:shrink-0">
              <SeloAcao acao={rec.acao} />
            </span>
            <span className="num ml-auto text-xs text-texto-2 sm:ml-0 sm:w-16 sm:shrink-0 sm:text-sm">Nota {rec.nota}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-texto-2 sm:mt-0 sm:min-w-0 sm:flex-1 sm:text-sm">{detalhe}</span>
        </span>
        <span aria-hidden className="text-lg text-texto-2 sm:text-sm">
          <span className="sm:hidden">›</span>
          <span className="hidden sm:inline">Ver →</span>
        </span>
      </LinkFundo>
    </li>
  );
}

function ListaRecolhida({ itens, inicial = 10 }: { itens: Item[]; inicial?: number }) {
  const [todos, setTodos] = useState(false);
  const visiveis = todos ? itens : itens.slice(0, inicial);
  return (
    <>
      <ul className="divide-y divide-borda">
        {visiveis.map((i) => (
          <LinhaFundo key={i.rec.ticker} item={i} />
        ))}
      </ul>
      {itens.length > inicial && (
        <button onClick={() => setTodos(!todos)} className="botao-sec mt-3 w-full text-serie sm:w-auto">
          {todos ? "Mostrar menos" : `Mostrar todos (${itens.length})`}
        </button>
      )}
    </>
  );
}
