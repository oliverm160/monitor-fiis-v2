"use client";

import { CartaoBackup, ImportarDoLink } from "@/components/Backup";
import { LinhaToque, LinkFundo } from "@/components/Fundo";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { FaixaAlertas } from "@/components/Alertas";
import { CartaoComparativo } from "@/components/Comparativo";
import { BarrasHorizontais, BarrasMensais } from "@/components/Graficos";
import { Aviso, Cartao, Indicador, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { montarCarteira, pesoPorSetor, proventosPorMes, useCarteira, useMercado, type LinhaCarteira } from "@/lib/dados";

export default function PaginaCarteira() {
  return (
    <Moldura
      titulo="Minha carteira"
      subtitulo="Fica salva só neste navegador. Use “Backup e outros aparelhos”, no fim da página, para guardar ou levar ao celular."
    >
      <Carteira />
    </Moldura>
  );
}

function Carteira() {
  const { posicoes, carregando, salvar, remover, comOperacoes } = useCarteira();
  const { porTicker, carregando: carregandoMercado, erro, indices } = useMercado();
  const [editando, setEditando] = useState<LinhaCarteira | null>(null);

  const linhas = useMemo(() => montarCarteira(posicoes, porTicker), [posicoes, porTicker]);
  const totais = useMemo(() => {
    const investido = linhas.reduce((s, l) => s + l.investido, 0);
    const saldo = linhas.reduce((s, l) => s + l.saldo, 0);
    const prov = linhas.reduce((s, l) => s + l.proventos12m, 0);
    const renda = linhas.reduce((s, l) => s + l.rendaMensal, 0);
    return {
      investido,
      saldo,
      prov,
      renda,
      retornoTotal: saldo - investido + prov,
    };
  }, [linhas]);
  const setores = useMemo(() => pesoPorSetor(linhas), [linhas]);
  const meses = useMemo(() => proventosPorMes(linhas), [linhas]);

  const alertas: string[] = [];
  if (setores[0] && setores[0].pct > 50 && linhas.length > 1) alertas.push(`Mais de 50% da carteira está em ${setores[0].setor}. Considere diversificar.`);
  const maior = [...linhas].sort((a, b) => b.saldo - a.saldo)[0];
  if (maior && totais.saldo && maior.saldo / totais.saldo > 0.3 && linhas.length > 1)
    alertas.push(`${maior.ticker} representa ${formatarPct((maior.saldo / totais.saldo) * 100, 0)} da carteira.`);
  if (linhas.length > 0 && linhas.length < 5) alertas.push("Com menos de 5 FIIs, um único fundo pesa muito na sua renda.");
  const semCotacao = carregandoMercado ? [] : linhas.filter((l) => l.semCotacao).map((l) => l.ticker);
  if (semCotacao.length)
    alertas.push(
      `Sem cotação para ${semCotacao.join(", ")}: usando o preço médio. Confira o código; fundos que deixaram a bolsa (incorporados ou encerrados) não têm cotação.`,
    );
  if (erro) alertas.push(`Não foi possível carregar as cotações (${erro}). Recarregue a página.`);

  if (carregando) return <p className="text-sm text-texto-2">Carregando carteira…</p>;

  return (
    <div className="space-y-6">
      <ImportarDoLink />
      <FaixaAlertas />
      {linhas.length === 0 ? (
        <Cartao titulo="Comece adicionando seus FIIs">
          <p className="mb-4 text-sm text-texto-2">Informe o código, a quantidade de cotas e o preço médio pago.</p>
          <FormPosicao onSalvar={salvar} />
        </Cartao>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Indicador rotulo="Total investido" valor={formatarBRL(totais.investido)} />
            <Indicador
              rotulo="Patrimônio atual"
              valor={formatarBRL(totais.saldo)}
              detalhe={`${formatarBRL(totais.saldo - totais.investido)} (${formatarPct(totais.investido ? (totais.saldo / totais.investido - 1) * 100 : 0)})`}
              tom={totais.saldo >= totais.investido ? "bom" : "ruim"}
            />
            <Indicador rotulo="Renda mensal média" valor={formatarBRL(totais.renda)} detalhe={`${formatarBRL(totais.prov)} em 12 meses`} />
            <Indicador
              rotulo="Retorno total"
              valor={formatarBRL(totais.retornoTotal)}
              detalhe={`Valorização + proventos · YoC ${formatarPct(totais.investido ? (totais.prov / totais.investido) * 100 : 0)}`}
              tom={totais.retornoTotal >= 0 ? "bom" : "ruim"}
            />
          </div>

          {alertas.length > 0 && (
            <div className="space-y-2">
              {alertas.map((a) => (
                <Aviso key={a}>{a}</Aviso>
              ))}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Cartao titulo="Proventos por mês">
                <BarrasMensais meses={meses} />
              </Cartao>
            </div>
            <Cartao titulo="Diversificação por setor">
              <BarrasHorizontais
                itens={setores.map((s) => ({
                  rotulo: s.setor,
                  pct: s.pct,
                  valor: s.valor,
                }))}
              />
            </Cartao>
          </div>

          <CartaoComparativo posicoes={posicoes} porTicker={porTicker} indices={indices} />

          <Cartao titulo="Posições" acao={<AcoesCsv linhas={linhas} onImportar={salvar} />}>
            <ul className="-my-1 divide-y divide-grade sm:hidden">
              {linhas.map((l) => (
                <LinhaToque
                  key={l.ticker}
                  ticker={l.ticker}
                  sub={`${l.cotas} cotas · ${l.setor}${comOperacoes.has(l.ticker) ? " · pelo histórico" : ""}`}
                  direita={
                    <>
                      <p className="font-medium">{carregandoMercado ? "…" : formatarBRL(l.saldo)}</p>
                      <p className={`text-xs ${l.lucro >= 0 ? "text-bom" : "text-ruim"}`}>
                        {l.lucro >= 0 ? "▲" : "▼"} {formatarPct(l.rentab)}
                      </p>
                    </>
                  }
                  abaixo={
                    <>
                      {formatarBRL(l.rendaMensal)}/mês · DY {formatarPct(l.dy12m, 1)}
                      {l.numeroMagico > 0 && (l.cotas >= l.numeroMagico ? " · nº mágico ✓" : ` · faltam ${l.numeroMagico - l.cotas} p/ nº mágico`)}
                    </>
                  }
                  acao={
                    comOperacoes.has(l.ticker) ? (
                      <Link
                        href={`/ir/?t=${l.ticker}`}
                        className="ml-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-serie active:bg-fundo"
                        aria-label={`Registrar operação de ${l.ticker}`}
                      >
                        ✎
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditando(l);
                          requestAnimationFrame(() =>
                            document.getElementById("form-posicao")?.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            }),
                          );
                        }}
                        className="ml-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-serie active:bg-fundo"
                        aria-label={`Editar ${l.ticker}`}
                      >
                        ✎
                      </button>
                    )
                  }
                />
              ))}
            </ul>
            <div className="-mx-5 hidden overflow-x-auto sm:block">
              <table className="tabela num w-full text-sm">
                <thead>
                  <tr>
                    <th>FII</th>
                    <th>Setor</th>
                    <th className="text-right">Cotas</th>
                    <th className="text-right">Preço médio</th>
                    <th className="text-right">Cotação</th>
                    <th className="text-right">Saldo</th>
                    <th className="text-right">Resultado</th>
                    <th className="text-right">Renda/mês</th>
                    <th className="text-right">DY 12m</th>
                    <th className="text-right">YoC</th>
                    <th className="text-right" title="Cotas para os proventos comprarem 1 cota por mês">
                      Nº mágico
                    </th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.ticker}>
                      <td className="font-medium">
                        <LinkFundo ticker={l.ticker} />
                      </td>
                      <td className="text-texto-2">{l.setor}</td>
                      <td className="text-right">{l.cotas}</td>
                      <td className="text-right">{formatarBRL(l.precoMedio)}</td>
                      <td className="text-right">{carregandoMercado ? "…" : formatarBRL(l.preco)}</td>
                      <td className="text-right">{formatarBRL(l.saldo)}</td>
                      <td className={`text-right ${l.lucro >= 0 ? "text-bom" : "text-ruim"}`}>{formatarPct(l.rentab)}</td>
                      <td className="text-right">{formatarBRL(l.rendaMensal)}</td>
                      <td className="text-right">{formatarPct(l.dy12m)}</td>
                      <td className="text-right">{formatarPct(l.yoc)}</td>
                      <td className="text-right">
                        {l.numeroMagico ? (
                          <span title={l.cotas >= l.numeroMagico ? "Atingido" : `Faltam ${l.numeroMagico - l.cotas} cotas`}>
                            {l.cotas >= l.numeroMagico ? "✓ " : ""}
                            {l.numeroMagico}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="text-right">
                        {comOperacoes.has(l.ticker) ? (
                          <Link href={`/ir/?t=${l.ticker}`} className="text-xs text-serie hover:underline" title="Controlado pelo histórico de operações">
                            Operações
                          </Link>
                        ) : (
                          <button className="text-xs text-serie hover:underline" onClick={() => setEditando(l)}>
                            Editar
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Cartao>

          <div id="form-posicao" className="scroll-mt-20" />
          <Cartao titulo={editando ? `Editar ${editando.ticker}` : "Adicionar ou atualizar FII"}>
            <FormPosicao
              key={editando?.ticker ?? "novo"}
              inicial={editando ?? undefined}
              onSalvar={async (t, q, pm) => {
                await salvar(t, q, pm);
                setEditando(null);
              }}
              onRemover={
                editando
                  ? async () => {
                      if (confirm(`Remover ${editando.ticker} da carteira?`)) {
                        await remover(editando.ticker);
                        setEditando(null);
                      }
                    }
                  : undefined
              }
              onCancelar={editando ? () => setEditando(null) : undefined}
            />
            <p className="mt-3 text-xs text-texto-2">
              Prefere registrar cada compra e venda? Use{" "}
              <Link href="/ir" className="text-serie underline">
                Operações e IR
              </Link>
              : o preço médio e o imposto são calculados sozinhos.
            </p>
          </Cartao>
        </>
      )}
      <CartaoBackup temCarteira={linhas.length > 0} />
    </div>
  );
}

function FormPosicao({
  inicial,
  onSalvar,
  onRemover,
  onCancelar,
}: {
  inicial?: LinhaCarteira;
  onSalvar: (ticker: string, cotas: number, pm: number) => Promise<void>;
  onRemover?: () => Promise<void>;
  onCancelar?: () => void;
}) {
  const [ticker, setTicker] = useState(inicial?.ticker ?? "");
  const [cotas, setCotas] = useState(String(inicial?.cotas ?? ""));
  const [pm, setPm] = useState(inicial ? String(inicial.precoMedio) : "");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const t = ticker.trim().toUpperCase();
    const q = Number(cotas);
    const p = Number(pm.replace(",", "."));
    if (!/^[A-Z]{4}1[1-3]$/.test(t)) return setErro("Código inválido. Use o formato XXXX11.");
    if (!Number.isInteger(q) || q <= 0) return setErro("Informe uma quantidade inteira de cotas.");
    if (!(p > 0)) return setErro("Informe o preço médio.");
    setErro(null);
    setOcupado(true);
    try {
      await onSalvar(t, q, p);
      if (!inicial) {
        setTicker("");
        setCotas("");
        setPm("");
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={enviar} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
      <label className="text-sm">
        <span className="mb-1 block font-medium">Código</span>
        <input value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="MXRF11" disabled={!!inicial} className="campo uppercase" />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium">Cotas</span>
        <input value={cotas} onChange={(e) => setCotas(e.target.value)} inputMode="numeric" placeholder="100" className="campo" />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium">Preço médio (R$)</span>
        <input value={pm} onChange={(e) => setPm(e.target.value)} inputMode="decimal" placeholder="9,85" className="campo" />
      </label>
      <div className="flex gap-2">
        <button disabled={ocupado} className="botao">
          {ocupado ? "Salvando…" : "Salvar"}
        </button>
        {onCancelar && (
          <button type="button" onClick={onCancelar} className="botao-sec">
            Cancelar
          </button>
        )}
        {onRemover && (
          <button type="button" onClick={onRemover} className="botao-sec text-ruim">
            Remover
          </button>
        )}
      </div>
      {erro && <p className="text-sm text-ruim sm:col-span-4">{erro}</p>}
    </form>
  );
}

function AcoesCsv({ linhas, onImportar }: { linhas: LinhaCarteira[]; onImportar: (t: string, q: number, pm: number) => Promise<void> }) {
  const [status, setStatus] = useState<string | null>(null);

  function exportar() {
    const csv = ["Ticker;Cotas;Preco_Medio", ...linhas.map((l) => `${l.ticker};${l.cotas};${l.precoMedio.toFixed(2).replace(".", ",")}`)].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `carteira-fiis-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importar(arquivo: File) {
    const linhasCsv = (await arquivo.text()).split(/\r?\n/).slice(1).filter(Boolean);
    let ok = 0;
    for (const l of linhasCsv) {
      // Aceita ";" (Excel pt-BR), tab ou "," (backup do app antigo em Python)
      const sep = l.includes(";") ? ";" : l.includes("\t") ? "\t" : ",";
      const [t, q, p] = l.split(sep);
      const ticker = (t ?? "").trim().toUpperCase();
      const cotas = Number((q ?? "").trim());
      const pm = Number((p ?? "").trim().replace(",", "."));
      if (/^[A-Z]{4}1[1-3]$/.test(ticker) && cotas > 0 && pm > 0) {
        await onImportar(ticker, Math.round(cotas), pm);
        ok++;
      }
    }
    setStatus(`${ok} de ${linhasCsv.length} linhas importadas`);
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      {status && <span className="text-texto-2">{status}</span>}
      <button onClick={exportar} className="botao-sec">
        Exportar CSV
      </button>
      <label className="botao-sec cursor-pointer">
        Importar CSV
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
      </label>
    </div>
  );
}
