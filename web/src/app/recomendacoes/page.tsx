"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { montarCarteira, montarRadar, pesoPorSetor, useCarteira, useGuardado, useMercado, type LinhaRadar } from "@/lib/dados";
import {
  CRITERIOS_PADRAO,
  melhoresParaAporte,
  recomendar,
  type Acao,
  type Criterios,
  type Motivo,
  type Recomendacao,
} from "@/lib/recomendacao";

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

function useCriterios() {
  const [salvos, guardar] = useGuardado<Partial<Criterios>>("monitor-fiis:criterios", {});
  const criterios: Criterios = { ...CRITERIOS_PADRAO, ...salvos };
  const mudar = (parcial: Partial<Criterios>) => guardar((atual) => ({ ...atual, ...parcial }));
  return { criterios, mudar };
}

type Item = { rec: Recomendacao; linha: LinhaRadar; naCarteira: boolean; pesoFundo: number };

function Recomendacoes() {
  const { fundos, porTicker: mercado, carregando, erro } = useMercado();
  const { posicoes, carregando: carregandoCarteira } = useCarteira();
  const { criterios, mudar } = useCriterios();
  const meus = useMemo(() => new Set(posicoes.map((p) => p.ticker)), [posicoes]);
  // Sem dados da CVM não há como avaliar: esses fundos ficam de fora (Fiagros, por exemplo)
  const avaliaveis = useMemo(() => fundos.filter((f) => f.vp), [fundos]);

  const itens = useMemo<Item[]>(() => {
    const radar = montarRadar(avaliaveis);
    const carteira = montarCarteira(posicoes, mercado);
    const total = carteira.reduce((s, l) => s + l.saldo, 0);
    const pesoFundo = new Map(carteira.map((l) => [l.ticker, total ? (l.saldo / total) * 100 : 0]));
    const pesoSetor = new Map(pesoPorSetor(carteira).map((s) => [s.setor, s.pct]));
    return radar
      .map((linha) => {
        const naCarteira = meus.has(linha.ticker);
        const rec = recomendar(
          linha,
          {
            naCarteira,
            pesoFundoPct: pesoFundo.get(linha.ticker) ?? 0,
            pesoSetorPct: pesoSetor.get(linha.setor) ?? 0,
            carteiraVazia: carteira.length === 0,
          },
          criterios,
        );
        return { rec, linha, naCarteira, pesoFundo: pesoFundo.get(linha.ticker) ?? 0 };
      })
      .sort((a, b) => b.rec.nota - a.rec.nota || b.linha.score - a.linha.score);
  }, [avaliaveis, posicoes, mercado, meus, criterios]);

  const porTicker = useMemo(() => new Map(itens.map((i) => [i.rec.ticker, i])), [itens]);
  const melhores = useMemo(() => melhoresParaAporte(itens.map((i) => i.rec)), [itens]);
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
              <Link href="/aporte" className="text-sm text-serie hover:underline">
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
                  </li>
                ))}
              </ol>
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
          Entram todos os FIIs da bolsa com informe na CVM. Setores com * são estimados pela composição da carteira do fundo. Os dados vêm do informe mensal que cada fundo entrega à CVM e da cotação do último pregão. Eles não mostram vacância,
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

const ESTILO_ACAO: Record<Acao, { icone: string; classe: string }> = {
  Comprar: { icone: "▲", classe: "text-bom" },
  Aumentar: { icone: "▲", classe: "text-bom" },
  Observar: { icone: "●", classe: "text-texto-2" },
  Manter: { icone: "●", classe: "text-texto-2" },
  Evitar: { icone: "▼", classe: "text-ruim" },
  Revisar: { icone: "▼", classe: "text-ruim" },
};

function SeloAcao({ acao }: { acao: Acao }) {
  const e = ESTILO_ACAO[acao];
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border border-borda px-2 py-0.5 text-xs font-semibold ${e.classe}`}>
      <span aria-hidden>{e.icone}</span>
      {acao}
    </span>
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
        <span className="text-lg font-semibold">{rec.ticker}</span>
        <span className="num text-sm text-texto-2">Nota {rec.nota}</span>
      </p>
      <p className="num mt-1 text-xs text-texto-2">
        {formatarBRL(linha.preco)} · P/VP {linha.pvp > 0 ? linha.pvp.toFixed(2).replace(".", ",") : "—"} · DY {formatarPct(linha.dy12m, 1)}
      </p>
    </div>
  );
}

const ICONE_MOTIVO: Record<Motivo["tipo"], { icone: string; classe: string; rotulo: string }> = {
  positivo: { icone: "✓", classe: "text-bom", rotulo: "Ponto positivo" },
  atencao: { icone: "!", classe: "text-aviso-texto", rotulo: "Atenção" },
  grave: { icone: "✕", classe: "text-ruim", rotulo: "Problema grave" },
  info: { icone: "i", classe: "text-texto-2", rotulo: "Informação" },
};

function ListaMotivos({ motivos, limite }: { motivos: Motivo[]; limite?: number }) {
  const lista = limite ? motivos.slice(0, limite) : motivos;
  return (
    <ul className="mt-3 space-y-1 text-sm">
      {lista.map((m) => {
        const e = ICONE_MOTIVO[m.tipo];
        return (
          <li key={m.texto} className="flex gap-2">
            <span className={`w-3 shrink-0 text-center font-bold ${e.classe}`} title={e.rotulo} aria-label={e.rotulo}>
              {e.icone}
            </span>
            <span>{m.texto}</span>
          </li>
        );
      })}
      {limite && motivos.length > limite && <li className="pl-5 text-xs text-texto-2">e mais {motivos.length - limite}</li>}
    </ul>
  );
}

function LinhaFundo({ item }: { item: Item }) {
  const [aberto, setAberto] = useState(false);
  const { rec } = item;
  const principal = rec.motivos[0];
  return (
    <li className="py-3">
      <button onClick={() => setAberto(!aberto)} className="flex w-full items-center gap-3 text-left" aria-expanded={aberto}>
        <span className="w-20 shrink-0 font-medium">{rec.ticker}</span>
        <span className="w-24 shrink-0">
          <SeloAcao acao={rec.acao} />
        </span>
        <span className="num w-16 shrink-0 text-sm text-texto-2">Nota {rec.nota}</span>
        <span className="hidden min-w-0 flex-1 truncate text-sm text-texto-2 sm:block">
          {rec.setor}
          {item.linha.setorEstimado && "*"}
          {principal ? ` · ${principal.texto}` : ""}
        </span>
        <span aria-hidden className="ml-auto text-texto-2">
          {aberto ? "−" : "+"}
        </span>
      </button>
      {aberto && (
        <div className="mt-2 pl-1 sm:pl-[11.5rem]">
          <CabecalhoFundo item={item} />
          <ListaMotivos motivos={rec.motivos} />
        </div>
      )}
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
        <button onClick={() => setTodos(!todos)} className="mt-3 text-sm text-serie hover:underline">
          {todos ? "Mostrar menos" : `Mostrar todos (${itens.length})`}
        </button>
      )}
    </>
  );
}
