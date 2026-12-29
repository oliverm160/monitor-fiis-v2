"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AgendaProventos } from "@/components/Agenda";
import { BarrasHorizontais, BarrasMensais } from "@/components/Graficos";
import { Aviso, Cartao, Indicador, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { montarCarteira, proventosPorMes, useCarteira, useGuardado, useMercado } from "@/lib/dados";
import { formatarPrazo, mesesAteMeta, projetarCarteira } from "@/lib/simulacao";

export default function PaginaRenda() {
  return (
    <Moldura titulo="Minha renda" subtitulo="Quanto a sua carteira paga por mês, quanto vai pagar e quando chega na sua meta.">
      <Renda />
    </Moldura>
  );
}

type Plano = { meta: number; aporte: number; reinvestir: boolean };
const PLANO_PADRAO: Plano = { meta: 1000, aporte: 500, reinvestir: true };
const numero = (v: string) => Math.max(Number(v.replace(/\./g, "").replace(",", ".")) || 0, 0);
const ANOS_TABELA = [1, 2, 3, 5, 10, 15, 20];

function Renda() {
  const { posicoes, carregando } = useCarteira();
  const { porTicker, carregando: carregandoMercado } = useMercado();
  const [plano, setPlano, planoPronto] = useGuardado<Plano>("monitor-fiis:plano-renda", PLANO_PADRAO);
  const mudar = (p: Partial<Plano>) => setPlano((a) => ({ ...a, ...p }));

  const linhas = useMemo(() => montarCarteira(posicoes, porTicker), [posicoes, porTicker]);
  const meses = useMemo(() => proventosPorMes(linhas), [linhas]);
  const patrimonio = linhas.reduce((s, l) => s + l.saldo, 0);
  const renda = linhas.reduce((s, l) => s + l.rendaMensal, 0);
  const rendimentoAno = patrimonio ? ((renda * 12) / patrimonio) * 100 : 0;

  const prazo = useMemo(
    () => mesesAteMeta({ patrimonio, rendaMensal: renda, aporteMensal: plano.aporte, reinvestir: plano.reinvestir, meta: plano.meta }),
    [patrimonio, renda, plano],
  );
  const projecao = useMemo(
    () => projetarCarteira({ patrimonio, rendaMensal: renda, aporteMensal: plano.aporte, meses: 30 * 12, reinvestir: plano.reinvestir }),
    [patrimonio, renda, plano],
  );

  if (carregando || carregandoMercado || !planoPronto) return <p className="text-sm text-texto-2">Carregando…</p>;
  if (!linhas.length)
    return (
      <Aviso>
        Sua carteira está vazia. Adicione seus FIIs na página{" "}
        <Link href="/" className="underline">
          Carteira
        </Link>{" "}
        para ver a sua renda.
      </Aviso>
    );

  const ultimoMes = meses.at(-1);
  const progresso = plano.meta > 0 ? Math.min((renda / plano.meta) * 100, 100) : 0;
  const faltaRenda = Math.max(plano.meta - renda, 0);
  const investirDeUmaVez = rendimentoAno > 0 ? faltaRenda / (rendimentoAno / 100 / 12) : null;
  const quando = prazo !== null && prazo > 0 ? dataFutura(prazo) : null;

  // Quem paga a renda: parte de cada fundo
  const porFundo = [...linhas].filter((l) => l.rendaMensal > 0).sort((a, b) => b.rendaMensal - a.rendaMensal);
  const maior = porFundo[0];
  const pesoMaior = maior && renda ? (maior.rendaMensal / renda) * 100 : 0;

  const anosNaTabela = [...ANOS_TABELA];
  const anoMeta = prazo !== null && prazo > 0 ? Math.ceil(prazo / 12) : null;
  if (anoMeta && !anosNaTabela.includes(anoMeta)) anosNaTabela.push(anoMeta);
  anosNaTabela.sort((a, b) => a - b);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Indicador rotulo="Renda por mês" valor={formatarBRL(renda)} detalhe="média dos últimos 12 meses" />
        <Indicador rotulo="Próximos 12 meses" valor={formatarBRL(renda * 12)} detalhe="se os fundos pagarem a média" />
        <Indicador rotulo="Rendimento da carteira" valor={`${formatarPct(rendimentoAno, 1)} ao ano`} detalhe={`sobre ${formatarBRL(patrimonio)} de hoje`} />
        <Indicador
          rotulo="Último mês com informe"
          valor={ultimoMes ? formatarBRL(ultimoMes.total) : "—"}
          detalhe={ultimoMes ? rotuloMesLongo(ultimoMes.mes) : undefined}
        />
      </div>

      <AgendaProventos posicoes={posicoes} porTicker={porTicker} />

      <Cartao titulo="Minha meta de renda">
        <div key={planoPronto ? "salvo" : "padrao"} className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Quero receber por mês</span>
              <div className="flex items-center gap-2">
                <span className="text-texto-2">R$</span>
                <input
                  defaultValue={String(plano.meta)}
                  onChange={(e) => mudar({ meta: numero(e.target.value) })}
                  inputMode="decimal"
                  className="campo"
                />
              </div>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Posso investir por mês</span>
              <div className="flex items-center gap-2">
                <span className="text-texto-2">R$</span>
                <input
                  defaultValue={String(plano.aporte)}
                  onChange={(e) => mudar({ aporte: numero(e.target.value) })}
                  inputMode="decimal"
                  className="campo"
                />
              </div>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={plano.reinvestir} onChange={(e) => mudar({ reinvestir: e.target.checked })} className="h-4 w-4 accent-[var(--serie-1)]" />
              Reinvestir os proventos
            </label>
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm text-texto-2">Você já recebe</p>
              <p className="num text-sm font-semibold">{formatarPct(progresso, 0)} da meta</p>
            </div>
            <div
              className="mt-2 h-3 rounded-full bg-fundo"
              role="progressbar"
              aria-valuenow={Math.round(progresso)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progresso da meta de renda"
            >
              <div className="h-full rounded-full bg-serie" style={{ width: `${progresso}%` }} />
            </div>
            <p className="num mt-1 text-xs text-texto-2">
              {formatarBRL(renda)} de {formatarBRL(plano.meta)} por mês
            </p>

            <div className="mt-5 rounded-lg border border-borda p-4">
              {faltaRenda === 0 ? (
                <p className="text-lg font-semibold text-bom">✓ Meta atingida! Que tal aumentar a meta?</p>
              ) : prazo === null ? (
                <p className="text-sm">
                  Com esse aporte, a meta não é atingida em 50 anos. Aumente o aporte por mês ou ligue o reinvestimento.
                </p>
              ) : (
                <>
                  <p className="text-sm text-texto-2">Você chega na meta em</p>
                  <p className="mt-1 text-2xl font-semibold">{formatarPrazo(prazo)}</p>
                  {quando && <p className="text-sm text-texto-2">por volta de {quando}</p>}
                </>
              )}
              {faltaRenda > 0 && (
                <p className="num mt-3 border-t border-grade pt-3 text-sm">
                  Faltam <span className="font-semibold">{formatarBRL(faltaRenda)}</span> por mês.
                  {investirDeUmaVez !== null && (
                    <>
                      {" "}
                      Investindo de uma vez, seriam <span className="font-semibold">{formatarBRL(investirDeUmaVez)}</span> com o rendimento atual da
                      carteira.
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
        </div>
      </Cartao>

      <Cartao titulo="Projeção ano a ano">
        <div className="-mx-5 overflow-x-auto">
          <table className="tabela num w-full text-sm">
            <thead>
              <tr>
                <th>Em</th>
                <th className="hidden text-right sm:table-cell">Você terá colocado</th>
                <th className="text-right">Patrimônio</th>
                <th className="text-right">Renda por mês</th>
              </tr>
            </thead>
            <tbody>
              {anosNaTabela.map((a) => {
                const p = projecao[a * 12];
                if (!p) return null;
                const bateu = p.rendaMensal >= plano.meta;
                return (
                  <tr key={a} className={a === anoMeta ? "bg-fundo" : undefined}>
                    <td>
                      {a} {a === 1 ? "ano" : "anos"}
                      {a === anoMeta && <span className="ml-2 text-xs font-medium text-bom">meta</span>}
                      <span className="block text-xs text-texto-2 sm:hidden">+ {formatarBRL(p.doBolso)} seus</span>
                    </td>
                    <td className="hidden text-right sm:table-cell">+ {formatarBRL(p.doBolso)}</td>
                    <td className="text-right">{formatarBRL(p.patrimonio)}</td>
                    <td className={`text-right font-medium ${bateu ? "text-bom" : ""}`}>{formatarBRL(p.rendaMensal)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-texto-2">
          Supõe que tudo rende {formatarPct(rendimentoAno, 1)} ao ano, como a carteira hoje, sem valorização das cotas nem inflação. Na prática,
          bons fundos reajustam aluguéis pela inflação; fundos ruins podem cortar proventos.
        </p>
      </Cartao>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Cartao titulo="Quanto você recebeu em cada mês">
            <BarrasMensais meses={meses} />
            <p className="mt-2 text-xs text-texto-2">
              Com as cotas que você tem hoje. Usa os proventos anunciados por cada fundo; quando não há, a estimativa pelo informe da CVM, que chega com 1 a 2 meses de atraso.
            </p>
          </Cartao>
        </div>
        <Cartao titulo="Quem paga a sua renda">
          <BarrasHorizontais itens={porFundo.map((l) => ({ rotulo: l.ticker, pct: renda ? (l.rendaMensal / renda) * 100 : 0, valor: l.rendaMensal }))} />
          {pesoMaior > 30 && porFundo.length > 1 && (
            <p className="mt-4 text-sm text-aviso-texto">
              ⚠ {maior.ticker} paga {formatarPct(pesoMaior, 0)} da sua renda. Se ele cortar o provento, você sente muito.
            </p>
          )}
        </Cartao>
      </div>
    </div>
  );
}

function rotuloMesLongo(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** "março de 2029", contando a partir do mês de hoje. */
function dataFutura(meses: number) {
  const hoje = new Date();
  return new Date(hoje.getFullYear(), hoje.getMonth() + meses, 15).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}
