"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type ReactNode } from "react";
import { ListaMotivos, SeloAcao } from "@/components/Fundo";
import { BarrasHorizontais, BarrasMensais, LinhaMensal } from "@/components/Graficos";
import { Aviso, Cartao, Indicador, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct, metricasProventos, numeroMagico } from "@/lib/analise";
import { contextoCarteira, montarRadar, referencia, useCarteira, useCriterios, useMercado, type FundoMercado, type LinhaRadar } from "@/lib/dados";
import { dataPeloPadrao, descreverPadrao, padraoDataCom, type Padrao } from "@/lib/calendario";
import { dataBR, dataCom } from "@/lib/datas";
import { avaliarMomento, DICAS_GERAIS, type Veredito } from "@/lib/momento";
import { recomendar } from "@/lib/recomendacao";
import { SOBRE_SETOR } from "@/lib/setores";
import { metaDeRenda, projetar, simularCompra } from "@/lib/simulacao";

export default function PaginaFundo() {
  return (
    <Moldura titulo="Análise do fundo">
      <Suspense fallback={<p className="text-sm text-texto-2">Carregando…</p>}>
        <Fundo />
      </Suspense>
    </Moldura>
  );
}

const dec = (v: number, casas = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const mesAno = (iso: string | null) => (iso ? iso.slice(0, 7).split("-").reverse().join("/") : "—");
const grande = (v: number | null) =>
  v === null ? "—" : v >= 1e9 ? `R$ ${(v / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi` : `R$ ${Math.round(v / 1e6).toLocaleString("pt-BR")} mi`;
const numero = (v: string) => Number(v.replace(/\./g, "").replace(",", ".")) || 0;

function Fundo() {
  const ticker = (useSearchParams().get("t") ?? "").toUpperCase();
  const { porTicker, carregando, erro } = useMercado();
  const { posicoes } = useCarteira();
  const { criterios } = useCriterios();
  const fundo = porTicker.get(ticker);

  const analise = useMemo(() => {
    if (!fundo) return null;
    const linha = montarRadar([fundo])[0];
    const ctx = contextoCarteira(posicoes, porTicker)(fundo.ticker, fundo.setor);
    const rec = fundo.vp ? recomendar(linha, ctx, criterios) : null;
    const momento = rec ? avaliarMomento(linha, rec, criterios.dyMinimo) : null;
    return { linha, ctx, rec, momento };
  }, [fundo, posicoes, porTicker, criterios]);

  if (carregando) return <p className="text-sm text-texto-2">Carregando…</p>;
  if (erro) return <Aviso>Não foi possível carregar os dados de mercado ({erro}). Recarregue a página.</Aviso>;
  if (!fundo || !analise)
    return (
      <Aviso>
        Fundo “{ticker || "?"}” não encontrado entre os FIIs negociados na bolsa. Volte à{" "}
        <Link href="/fundos" className="underline">
          base de fundos
        </Link>{" "}
        e escolha um da lista.
      </Aviso>
    );

  const { linha, ctx, rec, momento } = analise;
  const posicao = posicoes.find((p) => p.ticker === fundo.ticker);

  return (
    <div className="space-y-6">
      <Cabecalho fundo={fundo} linha={linha} acao={rec?.acao} nota={rec?.nota} pesoFundo={ctx.naCarteira ? ctx.pesoFundoPct : null} cotas={posicao?.cotas} />

      {!rec ? (
        <Aviso>
          Este fundo não tem informe mensal na base da CVM usada aqui (comum em Fiagros e fundos novos). Sem valor patrimonial e
          proventos não há como avaliar. Consulte os documentos oficiais pelos links acima.
        </Aviso>
      ) : (
        <>
          <MomentoCompra momento={momento!} preco={fundo.preco} dyMinimo={criterios.dyMinimo} />
          <PorQue motivos={rec.motivos} />
        </>
      )}

      <Proventos fundo={fundo} linha={linha} />
      <Simulador fundo={fundo} linha={linha} cotasAtuais={posicao?.cotas ?? 0} />
      <RaioX fundo={fundo} linha={linha} />
      <Dicas setor={fundo.setor} />

      <p className="text-xs text-texto-2">
        Análise automática com dados públicos (CVM, proventos anunciados e cotação do último pregão). Não é recomendação de investimento: leia o relatório
        gerencial e os fatos relevantes do fundo antes de decidir.
      </p>
    </div>
  );
}

// ---------- Cabeçalho ----------

function Cabecalho(p: {
  fundo: FundoMercado;
  linha: LinhaRadar;
  acao?: Parameters<typeof SeloAcao>[0]["acao"];
  nota?: number;
  pesoFundo: number | null;
  cotas?: number;
}) {
  const { fundo, linha } = p;
  const cnpj = fundo.cnpj?.replace(/\D/g, "");
  const t = fundo.ticker.toLowerCase();
  const links = [
    cnpj && { href: `https://fnet.bmfbovespa.com.br/fnet/publico/abrirGerenciadorDocumentosCVM?cnpjFundo=${cnpj}`, rotulo: "Relatórios e fatos relevantes (B3)" },
    { href: `https://statusinvest.com.br/fundos-imobiliarios/${t}`, rotulo: "Status Invest" },
    { href: `https://www.fundsexplorer.com.br/funds/${t}`, rotulo: "Funds Explorer" },
  ].filter(Boolean) as { href: string; rotulo: string }[];

  return (
    <section className="rounded-xl border border-borda bg-superficie p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs text-texto-2">
            {fundo.setor}
            {fundo.setorEstimado && " (estimado)"}
            {p.cotas ? ` · você tem ${p.cotas} cotas${p.pesoFundo !== null ? `, ${formatarPct(p.pesoFundo, 0)} da carteira` : ""}` : ""}
          </p>
          <h2 className="mt-1 text-3xl font-semibold tracking-tight">{fundo.ticker}</h2>
          <p className="mt-1 text-sm text-texto-2">{fundo.nome}</p>
        </div>
        <div className="text-right">
          {p.acao && <SeloAcao acao={p.acao} grande />}
          {p.nota !== undefined && <p className="num mt-2 text-sm text-texto-2">Nota {p.nota} de 100</p>}
        </div>
      </div>
      <dl className="num mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Dado rotulo="Cotação" valor={formatarBRL(fundo.preco)} />
        <Dado rotulo="P/VP" valor={linha.pvp > 0 ? dec(linha.pvp) : "—"} />
        <Dado rotulo="DY 12 meses" valor={linha.mesesPagos ? formatarPct(linha.dy12m, 1) : "—"} />
        <Dado rotulo="Provento médio" valor={linha.mediaMensal ? `${formatarBRL(linha.mediaMensal)}/mês` : "—"} />
      </dl>
      <p className="mt-4 flex flex-wrap gap-2 text-sm sm:gap-x-4 sm:gap-y-1">
        <Link href={`/comparar/?t=${fundo.ticker}`} className="botao-sec font-medium text-serie sm:min-h-0 sm:border-0 sm:p-0 sm:hover:bg-transparent sm:hover:underline">
          Comparar com outros →
        </Link>
        <Link href={`/alertas/?t=${fundo.ticker}`} className="botao-sec font-medium text-serie sm:min-h-0 sm:border-0 sm:p-0 sm:hover:bg-transparent sm:hover:underline">
          Criar alerta 🔔
        </Link>
        <Link href={`/calculadora/?t=${fundo.ticker}`} className="botao-sec font-medium text-serie sm:min-h-0 sm:border-0 sm:p-0 sm:hover:bg-transparent sm:hover:underline">
          Quanto eu recebo?
        </Link>
        {links.map((l) => (
          <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="botao-sec text-serie sm:min-h-0 sm:border-0 sm:p-0 sm:hover:bg-transparent sm:hover:underline">
            {l.rotulo} ↗
          </a>
        ))}
      </p>
    </section>
  );
}

function Dado({ rotulo, valor, detalhe }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-texto-2">{rotulo}</dt>
      <dd className="mt-0.5 font-semibold">{valor}</dd>
      {detalhe && <dd className="text-xs text-texto-2">{detalhe}</dd>}
    </div>
  );
}

// ---------- Bom momento? ----------

const COR_VEREDITO: Record<Veredito, { classe: string; icone: string }> = {
  "Bom momento": { classe: "text-bom", icone: "▲" },
  "Preço justo": { classe: "text-texto", icone: "●" },
  Aguarde: { classe: "text-aviso-texto", icone: "⏸" },
  Evite: { classe: "text-ruim", icone: "▼" },
};

function MomentoCompra({ momento, preco, dyMinimo }: { momento: ReturnType<typeof avaliarMomento>; preco: number; dyMinimo: number }) {
  const cor = COR_VEREDITO[momento.veredito];
  return (
    <Cartao titulo="É um bom momento para comprar?">
      <p className={`text-2xl font-semibold ${cor.classe}`}>
        <span aria-hidden>{cor.icone} </span>
        {momento.veredito}
      </p>
      <p className="mt-2 max-w-3xl text-sm">{momento.resumo}</p>
      <dl className="num mt-5 grid gap-4 sm:grid-cols-3">
        <Dado rotulo="Preço hoje" valor={formatarBRL(preco)} />
        <Dado
          rotulo={`Preço-teto para ${dyMinimo.toLocaleString("pt-BR")}% ao ano`}
          valor={momento.precoTeto ? formatarBRL(momento.precoTeto) : "—"}
          detalhe={
            momento.distanciaTetoPct !== null
              ? momento.distanciaTetoPct > 0
                ? `hoje ${formatarPct(momento.distanciaTetoPct, 0)} acima`
                : `hoje ${formatarPct(-momento.distanciaTetoPct, 0)} abaixo`
              : undefined
          }
        />
        <Dado
          rotulo="Faixa de compra pelo patrimônio (P/VP 0,85 a 1,00)"
          valor={momento.faixaCompra ? `${formatarBRL(momento.faixaCompra[0])} a ${formatarBRL(momento.faixaCompra[1])}` : "—"}
        />
      </dl>
      <p className="mt-4 text-xs text-texto-2">
        Preço-teto = provento médio dos últimos 12 meses × 12 ÷ o seu DY mínimo. Mude o DY mínimo na página{" "}
        <Link href="/recomendacoes" className="underline">
          Recomendações
        </Link>
        .
      </p>
    </Cartao>
  );
}

function PorQue({ motivos }: { motivos: Parameters<typeof ListaMotivos>[0]["motivos"] }) {
  const pro = motivos.filter((m) => m.tipo === "positivo");
  const contra = motivos.filter((m) => m.tipo !== "positivo");
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Cartao titulo="Por que comprar">
        {pro.length ? <ListaMotivos motivos={pro} /> : <p className="text-sm text-texto-2">Nenhum ponto forte pelos critérios.</p>}
      </Cartao>
      <Cartao titulo="Por que ter cuidado">
        {contra.length ? <ListaMotivos motivos={contra} /> : <p className="text-sm text-texto-2">Nenhum alerta pelos critérios.</p>}
      </Cartao>
    </div>
  );
}

// ---------- Proventos ----------

/** Próxima data-com pelo hábito, depois da última anunciada e a partir de hoje. */
function proximaDataCom(p: Padrao, ultimaEx?: string): string | null {
  const hoje = new Date().toISOString().slice(0, 10);
  const depois = ultimaEx ? dataCom(ultimaEx) : hoje;
  const d = new Date(`${(depois > hoje ? depois : hoje).slice(0, 7)}-01T12:00:00Z`);
  for (let k = 0; k < 3; k++, d.setUTCMonth(d.getUTCMonth() + 1)) {
    const c = dataPeloPadrao(p, d.getUTCFullYear(), d.getUTCMonth() + 1);
    if (c && c > depois && c >= hoje) return c;
  }
  return null;
}

function Proventos({ fundo, linha }: { fundo: FundoMercado; linha: LinhaRadar }) {
  const m = metricasProventos(
    fundo.proventos.map(([data, valor]) => ({ data, valor })),
    fundo.preco,
    referencia(fundo), // mesma janela de 12 meses das outras páginas
  );
  // Um mês pode ter mais de um pagamento (ex.: extraordinário): soma no gráfico
  const porMes = new Map<string, number>();
  for (const p of m.ultimos12m) porMes.set(p.data.slice(0, 7), (porMes.get(p.data.slice(0, 7)) ?? 0) + p.valor);
  const meses = [...porMes.entries()].map(([mes, total]) => ({ mes, total, porFundo: [{ ticker: fundo.ticker, valor: total }] }));
  const ultimo = fundo.proventos.at(-1);
  const oficial = fundo.fonteProventos === "oficial";
  const recentes = oficial ? [...fundo.proventos].reverse().slice(0, 6) : [];
  const padrao = oficial ? padraoDataCom(fundo.proventos.map(([d]) => dataCom(d))) : null;
  const habito = padrao ? { padrao, proxima: proximaDataCom(padrao, fundo.proventos.at(-1)?.[0]) } : null;
  return (
    <Cartao titulo="Proventos por cota, mês a mês">
      {fundo.proventos.length === 0 ? (
        <p className="text-sm text-texto-2">Sem proventos nos últimos meses.</p>
      ) : (
        <>
          <dl className="num mb-5 grid grid-cols-2 gap-4 sm:grid-cols-5">
            <Dado
              rotulo="Último"
              valor={ultimo ? formatarBRL(ultimo[1]) : "—"}
              detalhe={ultimo ? (oficial ? `data-com ${dataBR(dataCom(ultimo[0]))}` : mesAno(ultimo[0])) : undefined}
            />
            <Dado rotulo="Média mensal" valor={formatarBRL(linha.mediaMensal)} detalhe="sem extraordinários" />
            <Dado rotulo="Total em 12 meses" valor={formatarBRL(m.total12m)} />
            <Dado rotulo="Meses com provento" valor={`${linha.mesesPagos} de 12`} />
            <Dado
              rotulo="Tendência"
              valor={`${linha.tendencia > 0 ? "+" : ""}${formatarPct(linha.tendencia, 0)}`}
              detalhe="últimos 6 meses × 6 anteriores"
            />
          </dl>
          <BarrasMensais meses={meses} />
          {habito && (
            <p className="mt-4 rounded-xl bg-fundo px-3 py-2 text-sm">
              <span className="text-texto-2">A data-com costuma ser no </span>
              <strong>{descreverPadrao(habito.padrao)}</strong>
              {habito.proxima && (
                <>
                  <span className="text-texto-2">. Próxima prevista: </span>
                  <strong className="num">{dataBR(habito.proxima)}</strong>
                </>
              )}
              .
            </p>
          )}
          {recentes.length > 0 && (
            <div className="-mx-5 mt-5 overflow-x-auto">
              <table className="tabela num w-full text-sm">
                <thead>
                  <tr>
                    <th>Data-com</th>
                    <th className="hidden sm:table-cell">Data ex</th>
                    <th className="text-right">Valor por cota</th>
                    <th className="text-right">Rendimento no mês</th>
                  </tr>
                </thead>
                <tbody>
                  {recentes.map(([data, valor]) => (
                    <tr key={data}>
                      <td>{dataBR(dataCom(data))}</td>
                      <td className="hidden text-texto-2 sm:table-cell">{dataBR(data)}</td>
                      <td className="text-right">{formatarBRL(valor)}</td>
                      <td className="text-right text-texto-2">{formatarPct((valor / fundo.preco) * 100, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-texto-2">
            {oficial
              ? "Valores anunciados pelo fundo (fonte: Yahoo Finance, a partir dos anúncios da B3). Para receber, é preciso ter a cota no fechamento da data-com; quem compra na data ex já não recebe aquele provento. A data-com é o último pregão antes da data ex. Rendimento no mês sobre a cotação de hoje."
              : "Valores estimados pelo informe mensal entregue à CVM (DY do mês × valor patrimonial). Podem diferir alguns centavos do valor anunciado pelo fundo."}{" "}
            {m.extraordinario && "Houve um mês extraordinário, que não entra na média."}
          </p>
        </>
      )}
    </Cartao>
  );
}



// ---------- Simulador ----------

function Campo({ rotulo, valor, muda, sufixo }: { rotulo: string; valor: string; muda: (v: string) => void; sufixo?: string }) {
  return (
    <label className="text-sm">
      <span className="mb-1 block font-medium">{rotulo}</span>
      <span className="flex items-center gap-2">
        <input value={valor} onChange={(e) => muda(e.target.value)} inputMode="decimal" className="campo num" />
        {sufixo && <span className="text-texto-2">{sufixo}</span>}
      </span>
    </label>
  );
}

function Simulador({ fundo, linha, cotasAtuais }: { fundo: FundoMercado; linha: LinhaRadar; cotasAtuais: number }) {
  const [valor, setValor] = useState("1000");
  const [meta, setMeta] = useState("500");
  const [inicial, setInicial] = useState("1000");
  const [aporte, setAporte] = useState("300");
  const [anos, setAnos] = useState(10);
  const [reinvestir, setReinvestir] = useState(true);

  const provento = linha.mediaMensal;
  if (!(provento > 0))
    return (
      <Cartao titulo="Simulador de investimento">
        <p className="text-sm text-texto-2">Sem histórico de proventos, não há como simular a renda deste fundo.</p>
      </Cartao>
    );

  const compra = simularCompra(numero(valor), fundo.preco, provento);
  const alvo = metaDeRenda(numero(meta), fundo.preco, provento, cotasAtuais);
  const pontos = projetar({ preco: fundo.preco, proventoMensal: provento, valorInicial: numero(inicial), aporteMensal: numero(aporte), anos, reinvestir });
  const fim = pontos.at(-1);
  const magico = numeroMagico(fundo.preco, provento);
  const anosMostrados = pontos.filter((p) => p.ano === 0 || p.ano === 1 || p.ano % (anos > 10 ? 5 : 2) === 0 || p.ano === anos);

  return (
    <Cartao titulo="Simulador de investimento">
      <p className="-mt-2 mb-5 text-sm text-texto-2">
        Usa a cotação de hoje ({formatarBRL(fundo.preco)}) e o provento médio ({formatarBRL(provento)} por cota/mês). Supõe que os dois
        ficam iguais: é uma estimativa, não uma promessa.
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-borda p-4">
          <h3 className="text-sm font-semibold">Quanto rende se eu investir…</h3>
          <div className="mt-3">
            <Campo rotulo="Valor" valor={valor} muda={setValor} sufixo="reais" />
          </div>
          <dl className="num mt-4 grid grid-cols-3 gap-3">
            <Dado rotulo="Cotas" valor={compra.cotas.toLocaleString("pt-BR")} detalhe={`sobra ${formatarBRL(compra.sobra)}`} />
            <Dado rotulo="Renda por mês" valor={formatarBRL(compra.rendaMensal)} />
            <Dado rotulo="Renda por ano" valor={formatarBRL(compra.rendaMensal * 12)} />
          </dl>
        </div>
        <div className="rounded-lg border border-borda p-4">
          <h3 className="text-sm font-semibold">Quanto preciso para receber…</h3>
          <div className="mt-3">
            <Campo rotulo="Renda desejada" valor={meta} muda={setMeta} sufixo="reais por mês" />
          </div>
          {alvo && (
            <dl className="num mt-4 grid grid-cols-3 gap-3">
              <Dado rotulo="Cotas no total" valor={alvo.cotas.toLocaleString("pt-BR")} detalhe={cotasAtuais ? `você tem ${cotasAtuais}` : undefined} />
              <Dado rotulo="Faltam" valor={`${alvo.faltam.toLocaleString("pt-BR")} cotas`} />
              <Dado rotulo="Investimento" valor={formatarBRL(alvo.investimento)} />
            </dl>
          )}
          <p className="mt-3 text-xs text-texto-2">
            Número mágico: com {magico.toLocaleString("pt-BR")} cotas ({formatarBRL(magico * fundo.preco)}), o provento do mês compra 1
            cota nova sozinho.
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-lg border border-borda p-4">
        <h3 className="text-sm font-semibold">Projeção com aportes mensais</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo rotulo="Valor inicial" valor={inicial} muda={setInicial} sufixo="reais" />
          <Campo rotulo="Aporte por mês" valor={aporte} muda={setAporte} sufixo="reais" />
          <label className="text-sm">
            <span className="mb-1 flex justify-between font-medium">
              Prazo <span className="num font-normal text-texto-2">{anos} anos</span>
            </span>
            <input type="range" min={1} max={30} value={anos} onChange={(e) => setAnos(Number(e.target.value))} className="mt-3 w-full accent-[var(--serie-1)]" />
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" checked={reinvestir} onChange={(e) => setReinvestir(e.target.checked)} className="h-5 w-5 accent-[var(--serie-1)]" />
            Reinvestir os proventos
          </label>
        </div>
        {fim && (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              <Indicador rotulo={`Renda mensal em ${anos} anos`} valor={formatarBRL(fim.rendaMensal)} detalhe={`${fim.cotas.toLocaleString("pt-BR")} cotas`} />
              <Indicador rotulo="Patrimônio" valor={formatarBRL(fim.patrimonio)} detalhe={`você colocou ${formatarBRL(fim.investidoDoBolso)}`} />
              <Indicador rotulo="Proventos recebidos" valor={formatarBRL(fim.proventosRecebidos)} detalhe={reinvestir ? "todos reinvestidos" : "sacados"} />
            </div>
            <div className="-mx-4 mt-4 overflow-x-auto">
              <table className="tabela num w-full text-sm">
                <thead>
                  <tr>
                    <th>Ano</th>
                    <th className="hidden text-right sm:table-cell">Cotas</th>
                    <th className="text-right">Você colocou</th>
                    <th className="text-right">Patrimônio</th>
                    <th className="text-right">Renda por mês</th>
                  </tr>
                </thead>
                <tbody>
                  {anosMostrados.map((p) => (
                    <tr key={p.ano}>
                      <td>{p.ano === 0 ? "Hoje" : `${p.ano}º`}</td>
                      <td className="hidden text-right sm:table-cell">{p.cotas.toLocaleString("pt-BR")}</td>
                      <td className="text-right">{formatarBRL(p.investidoDoBolso)}</td>
                      <td className="text-right">{formatarBRL(p.patrimonio)}</td>
                      <td className="text-right font-medium">{formatarBRL(p.rendaMensal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="mt-3 text-xs text-texto-2">
          Não considera valorização da cota, inflação nem reajuste dos proventos. Na prática, bons fundos reajustam os aluguéis pela
          inflação, então a renda real tende a ser maior; fundos ruins podem cortar proventos.
        </p>
      </div>
    </Cartao>
  );
}

// ---------- Raio-X ----------

function RaioX({ fundo, linha }: { fundo: FundoMercado; linha: LinhaRadar }) {
  // Idade até o último informe (data fixa nos dados, para a página não mudar a cada renderização)
  const ate = fundo.vpData ? new Date(fundo.vpData).getTime() : null;
  const idade = fundo.inicio && ate ? Math.floor((ate - new Date(fundo.inicio).getTime()) / (365.25 * 86_400_000)) : null;
  const historico = fundo.historicoVP.map(([mes, valor]) => ({ mes: mes.slice(0, 7), valor }));
  const composicao = fundo.composicao
    ? [
        { rotulo: "Imóveis", pct: fundo.composicao.imoveis },
        { rotulo: "CRI e outros títulos de crédito", pct: fundo.composicao.papel },
        { rotulo: "Cotas de outros FIIs", pct: fundo.composicao.fundos },
      ].filter((c) => c.pct > 0)
    : [];
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <Cartao titulo="Valor patrimonial por cota (informe da CVM)">
          <LinhaMensal pontos={historico} />
          {linha.vpVar12m !== null && (
            <p className={`mt-2 text-sm ${linha.vpVar12m < -5 ? "text-ruim" : linha.vpVar12m >= 0 ? "text-bom" : "text-texto-2"}`}>
              {linha.vpVar12m >= 0 ? "▲" : "▼"} {formatarPct(Math.abs(linha.vpVar12m), 1)} em 12 meses.{" "}
              <span className="text-texto-2">
                {linha.vpVar12m < -5
                  ? "Queda forte: VP caindo sem parar é sinal de que o fundo perde valor (venda de imóveis com prejuízo, reavaliação ou calote)."
                  : linha.vpVar12m < 0
                    ? "Pequena oscilação, normal. Fique de olho só se a queda continuar por muitos meses."
                    : "Patrimônio preservado ou crescendo: bom sinal."}
              </span>
            </p>
          )}
        </Cartao>
      </div>
      <Cartao titulo="Onde o dinheiro está aplicado">
        {composicao.length ? (
          <BarrasHorizontais itens={composicao} />
        ) : (
          <p className="text-sm text-texto-2">Sem composição no informe da CVM.</p>
        )}
      </Cartao>
      <div className="lg:col-span-3">
        <ImoveisDividas fundo={fundo} />
      </div>
      <div className="lg:col-span-3">
        <Cartao titulo="Raio-X">
          <dl className="num grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
            <Dado rotulo="VP por cota" valor={fundo.vp ? formatarBRL(fundo.vp) : "—"} detalhe={`informe de ${mesAno(fundo.vpData)}`} />
            <Dado rotulo="Patrimônio" valor={grande(fundo.patrimonio)} />
            <Dado rotulo="Cotistas" valor={fundo.cotistas ? fundo.cotistas.toLocaleString("pt-BR") : "—"} />
            <Dado rotulo="Negociado no último pregão" valor={fundo.volume === null ? "—" : fundo.volume < 1e6 ? `R$ ${Math.round(fundo.volume / 1000).toLocaleString("pt-BR")} mil` : grande(fundo.volume)} />
            <Dado rotulo="Taxa de administração" valor={fundo.taxaAdm !== null ? `${dec(fundo.taxaAdm)}% ao ano` : "—"} detalhe="do patrimônio" />
            <Dado rotulo="Gestão" valor={fundo.gestao ?? "—"} detalhe={fundo.gestao === "Ativa" ? "o gestor compra e vende ativos" : undefined} />
            <Dado rotulo="Em funcionamento" valor={idade !== null ? `${idade} ${idade === 1 ? "ano" : "anos"}` : "—"} detalhe={fundo.inicio ? `desde ${mesAno(fundo.inicio)}` : undefined} />
            <Dado rotulo="Administrador" valor={<span className="text-sm font-normal">{fundo.administrador ?? "—"}</span>} />
            <Dado rotulo="CNPJ" valor={<span className="text-sm font-normal">{fundo.cnpj ?? "—"}</span>} />
          </dl>
        </Cartao>
      </div>
    </div>
  );
}

// ---------- Imóveis e dívidas ----------

const trimestre = (data: string) => `${Math.ceil(Number(data.slice(5, 7)) / 3)}º trimestre de ${data.slice(0, 4)}`;

function Faixa({ valor, limites, textos }: { valor: number; limites: [number, number]; textos: [string, string, string] }) {
  const i = valor >= limites[1] ? 2 : valor >= limites[0] ? 1 : 0;
  const cor = ["text-bom", "text-aviso-texto", "text-ruim"][i];
  const icone = ["●", "▲", "▲"][i];
  return (
    <span className={`text-xs ${cor}`}>
      {icone} {textos[i]}
    </span>
  );
}

function ImoveisDividas({ fundo }: { fundo: FundoMercado }) {
  const im = fundo.imoveis ?? null;
  const dv = fundo.divida ?? null;
  const ok = im && !im.duvidoso;
  const subiu = ok && im.vacancia !== null && im.anterior?.vacancia != null ? im.vacancia - im.anterior.vacancia : null;
  return (
    <Cartao titulo="Imóveis e dívidas">
      <dl className="num grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-texto-2">Vacância</dt>
          {ok && im.vacancia !== null ? (
            <>
              <dd className="mt-0.5 text-xl font-semibold">{formatarPct(im.vacancia, 1)}</dd>
              <dd>
                <Faixa valor={im.vacancia} limites={[5, 15]} textos={["Imóveis quase todos alugados", "Acima do normal: confira o motivo", "Muitos imóveis vagos"]} />
              </dd>
              <dd className="text-xs text-texto-2">
                {im.quantidade} {im.quantidade === 1 ? "imóvel" : "imóveis"} · {trimestre(im.data)}
                {subiu !== null && Math.abs(subiu) >= 1 && ` · ${subiu > 0 ? "subiu" : "caiu"} de ${formatarPct(im.anterior!.vacancia!, 1)}`}
              </dd>
            </>
          ) : (
            <dd className="mt-0.5 text-sm text-texto-2">
              {im?.duvidoso
                ? "O fundo preencheu o informe da CVM de um jeito que não bate (parece ter informado a ocupação no lugar da vacância). Veja no relatório gerencial."
                : fundo.setor === "Papel (CRI)" || fundo.setor === "Fundo de Fundos" || fundo.setor === "Fiagro"
                  ? "Não se aplica: o fundo não tem imóveis próprios para alugar."
                  : "Sem imóveis prontos para renda no informe trimestral."}
            </dd>
          )}
        </div>
        <div>
          <dt className="text-xs text-texto-2">Inadimplência</dt>
          {ok && im.inadimplencia !== null ? (
            <>
              <dd className="mt-0.5 text-xl font-semibold">{formatarPct(im.inadimplencia, 1)}</dd>
              <dd>
                <Faixa valor={im.inadimplencia} limites={[2, 5]} textos={["Inquilinos pagando em dia", "Alguns inquilinos atrasando", "Muito aluguel sem pagar"]} />
              </dd>
              <dd className="text-xs text-texto-2">do aluguel que deveria ter entrado</dd>
            </>
          ) : (
            <dd className="mt-0.5 text-sm text-texto-2">—</dd>
          )}
        </div>
        <div>
          <dt className="text-xs text-texto-2">Dívidas e obrigações</dt>
          {dv ? (
            <>
              <dd className="mt-0.5 text-xl font-semibold">{formatarPct(dv.pct, 0)} do patrimônio</dd>
              <dd>
                <Faixa valor={dv.pct} limites={[20, 40]} textos={["Pouca dívida", "Endividamento moderado", "Endividamento alto"]} />
              </dd>
              {(dv.aquisicao > 0 || dv.cri > 0) && (
                <dd className="text-xs text-texto-2">
                  {[dv.aquisicao > 0 && `imóveis comprados a prazo ${formatarPct(dv.aquisicao, 0)}`, dv.cri > 0 && `CRI emitidos pelo fundo ${formatarPct(dv.cri, 0)}`].filter(Boolean).join(" · ")}
                </dd>
              )}
            </>
          ) : (
            <dd className="mt-0.5 text-sm text-texto-2">—</dd>
          )}
        </div>
      </dl>
      <p className="mt-4 text-xs text-texto-2">
        Dados que o próprio fundo envia à CVM: vacância e inadimplência no informe trimestral (média pela área dos imóveis prontos para renda), dívidas no informe mensal
        (passivo sem os proventos e taxas a pagar). Dívida alta não é sempre ruim, mas parte do aluguel vai para as parcelas e o risco cresce se os juros subirem.
      </p>
    </Cartao>
  );
}

// ---------- Dicas ----------

function Dicas({ setor }: { setor: string }) {
  const sobre = SOBRE_SETOR[setor];
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Cartao titulo={`Sobre fundos de ${setor}`}>
        {sobre ? (
          <>
            <p className="text-sm">{sobre.oQueE}</p>
            <p className="mt-4 text-sm font-medium">O que observar</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-texto-2">
              {sobre.observe.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-texto-2">Sem descrição para este setor.</p>
        )}
      </Cartao>
      <Cartao titulo="Dicas de quando comprar">
        <ul className="list-disc space-y-1 pl-5 text-sm text-texto-2">
          {DICAS_GERAIS.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </Cartao>
    </div>
  );
}
