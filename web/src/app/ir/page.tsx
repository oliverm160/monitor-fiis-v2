"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { LinkFundo } from "@/components/Fundo";
import { Aviso, Cartao, Indicador, Moldura } from "@/components/Moldura";
import { formatarBRL } from "@/lib/analise";
import { useCarteira, useGuardado, useMercado } from "@/lib/dados";
import { dataBR } from "@/lib/datas";
import {
  apurar,
  CODIGO_DARF,
  consolidar,
  cotasEm,
  csvOperacoes,
  dataISO,
  discriminacao,
  lerCsvOperacoes,
  novoIdOperacao,
  numeroBR,
  ordenar,
  proventosRecebidos,
  type MesApurado,
  type Operacao,
  type TipoOperacao,
} from "@/lib/operacoes";

export default function PaginaIR() {
  return (
    <Moldura
      titulo="Operações e IR"
      subtitulo="Registre cada compra e venda: o site calcula o preço médio, o imposto de cada mês e o resumo para a declaração."
    >
      <Suspense fallback={<p className="text-sm text-texto-2">Carregando…</p>}>
        <IR />
      </Suspense>
    </Moldura>
  );
}

const mesBR = (mes: string) => mes.split("-").reverse().join("/");

function IR() {
  const carteira = useCarteira();
  const { operacoes, errosOperacoes, carregando } = carteira;
  const { porTicker } = useMercado();
  const [hoje, setHoje] = useState("");
  const [pagos, setPagos] = useGuardado<string[]>("monitor-fiis:darf-pagos", []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data de hoje só no navegador (página estática)
    setHoje(new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }));
  }, []);

  const { vendas } = useMemo(() => consolidar(operacoes), [operacoes]);
  const meses = useMemo(() => apurar(vendas), [vendas]);
  const ano = hoje.slice(0, 4);
  const doAno = meses.filter((m) => m.mes.startsWith(ano));
  const ultimo = meses.at(-1);
  const abertos = meses.filter((m) => m.pagar > 0 && !pagos.includes(m.mes));
  const proximo = abertos.find((m) => m.vencimento >= hoje);

  if (carregando) return <p className="text-sm text-texto-2">Carregando…</p>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Indicador
          rotulo={`Lucro nas vendas ${ano}`}
          valor={formatarBRL(doAno.reduce((s, m) => s + m.lucro, 0))}
          detalhe={`${doAno.length} ${doAno.length === 1 ? "mês" : "meses"} com venda`}
        />
        <Indicador rotulo={`Imposto ${ano}`} valor={formatarBRL(doAno.reduce((s, m) => s + m.pagar, 0))} detalhe="20% do lucro, menos o IRRF" />
        <Indicador rotulo="Prejuízo a abater" valor={formatarBRL(ultimo?.prejuizoAcumulado ?? 0)} detalhe="desconta do lucro das próximas vendas" />
        <Indicador
          rotulo="Próximo DARF"
          valor={proximo ? formatarBRL(proximo.pagar) : "Nenhum"}
          detalhe={proximo ? `vence em ${dataBR(proximo.vencimento)}` : "nada a pagar agora"}
        />
      </div>

      {abertos.length > 0 && (
        <Cartao titulo="DARF a pagar">
          <ul className="divide-y divide-grade">
            {abertos.map((m) => (
              <LinhaDarf key={m.mes} m={m} vencido={!!hoje && m.vencimento < hoje} onPago={() => setPagos((p) => [...p, m.mes])} />
            ))}
          </ul>
          <p className="mt-3 text-xs text-texto-2">
            Gere o DARF no{" "}
            <a
              href="https://sicalc.receita.economia.gov.br/sicalc/rapido/contribuinte"
              target="_blank"
              rel="noopener noreferrer"
              className="text-serie underline"
            >
              Sicalc da Receita ↗
            </a>{" "}
            com o código {CODIGO_DARF} e o mês da venda como período de apuração. Pago depois do vencimento, o Sicalc já soma multa e juros.
          </p>
        </Cartao>
      )}

      {errosOperacoes.length > 0 && (
        <Aviso>
          <p className="font-medium">Confira estas operações:</p>
          {errosOperacoes.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </Aviso>
      )}

      <Cartao titulo="Registrar compra ou venda">
        <FormOperacao carteira={carteira} hoje={hoje} tickers={[...porTicker.keys()]} precoAtual={(t) => porTicker.get(t)?.preco} />
      </Cartao>

      <ListaOperacoes carteira={carteira} />

      {meses.length > 0 && <Apuracao meses={meses} pagos={pagos} />}

      {operacoes.length > 0 && hoje && (
        <Declaracao
          operacoes={operacoes}
          meses={meses}
          hoje={hoje}
          manuais={carteira.posicoes.filter((p) => !carteira.comOperacoes.has(p.ticker)).map((p) => p.ticker)}
        />
      )}

      <details className="rounded-2xl border border-borda bg-superficie p-4 text-sm sm:p-5">
        <summary className="cursor-pointer font-medium">Como o imposto é calculado</summary>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-texto-2">
          <li>
            <strong>Proventos</strong> mensais de FII e Fiagro são isentos para pessoa física (fundo com cotas na bolsa e pelo menos 100 cotistas, e você com
            menos de 10% das cotas). Entram só na declaração anual.
          </li>
          <li>
            <strong>Lucro na venda</strong> paga 20%, em qualquer valor: não existe a isenção de R$ 20 mil das ações.
          </li>
          <li>
            <strong>Preço médio</strong> = tudo o que você pagou (cotas × preço + taxas) ÷ cotas. Vender não muda o preço médio.
          </li>
          <li>
            <strong>Prejuízo</strong> em um mês é abatido do lucro dos meses seguintes, sem prazo, mas só com vendas de FII e Fiagro.
          </li>
          <li>
            <strong>IRRF</strong>: a corretora retém 0,005% do valor vendido. Esse valor é descontado do DARF.
          </li>
          <li>
            <strong>DARF abaixo de R$ 10</strong> não é pago: o valor passa para o próximo mês com imposto.
          </li>
        </ul>
        <p className="mt-3 text-xs text-texto-2">
          Cálculo de apoio pelas regras atuais. Confira com o informe da corretora; em caso de dúvida, fale com um contador.
        </p>
      </details>
    </div>
  );
}

function LinhaDarf({ m, vencido, onPago }: { m: MesApurado; vencido: boolean; onPago: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="num font-semibold">
          {formatarBRL(m.pagar)} <span className="font-normal text-texto-2">· vendas de {mesBR(m.mes)}</span>
        </p>
        <p className={`num text-xs ${vencido ? "text-ruim" : "text-texto-2"}`}>
          {vencido ? "Venceu em " : "Vence em "}
          {dataBR(m.vencimento)} · código {CODIGO_DARF}
        </p>
      </div>
      <button type="button" onClick={onPago} className="botao-sec">
        Já paguei
      </button>
    </li>
  );
}

type Carteira = ReturnType<typeof useCarteira>;

function FormOperacao({
  carteira,
  hoje,
  tickers,
  precoAtual,
}: {
  carteira: Carteira;
  hoje: string;
  tickers: string[];
  precoAtual: (t: string) => number | undefined;
}) {
  const params = useSearchParams();
  const [tipo, setTipo] = useState<TipoOperacao>("compra");
  const [ticker, setTicker] = useState(params.get("t")?.toUpperCase() ?? "");
  const [data, setData] = useState("");
  const [cotas, setCotas] = useState("");
  const [preco, setPreco] = useState("");
  const [taxas, setTaxas] = useState("");
  const [msg, setMsg] = useState<{ tom: "bom" | "ruim"; texto: string } | null>(null);
  const t = ticker.trim().toUpperCase();
  const atual = precoAtual(t);
  const dia = data || hoje;

  function disponivel(tk: string, d: string) {
    if (carteira.comOperacoes.has(tk)) return cotasEm(carteira.operacoes, tk, d);
    return carteira.posicoes.find((p) => p.ticker === tk)?.cotas ?? 0;
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const q = Number(cotas);
    const p = numeroBR(preco);
    const tx = taxas ? numeroBR(taxas) : 0;
    if (!/^[A-Z]{4}1[1-3]$/.test(t))
      return setMsg({
        tom: "ruim",
        texto: "Código inválido. Use o formato XXXX11.",
      });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return setMsg({ tom: "ruim", texto: "Informe a data da operação." });
    if (hoje && dia > hoje)
      return setMsg({
        tom: "ruim",
        texto: "A data não pode ser depois de hoje.",
      });
    if (!Number.isInteger(q) || q <= 0)
      return setMsg({
        tom: "ruim",
        texto: "Informe uma quantidade inteira de cotas.",
      });
    if (!(p > 0)) return setMsg({ tom: "ruim", texto: "Informe o preço por cota." });
    if (!(tx >= 0))
      return setMsg({
        tom: "ruim",
        texto: "Taxas inválidas. Deixe em branco se não houve.",
      });
    if (tipo === "venda") {
      const tem = disponivel(t, dia);
      if (q > tem)
        return setMsg({
          tom: "ruim",
          texto: `Você tinha ${tem} cotas de ${t} em ${dataBR(dia)}. Não dá para vender ${q}.`,
        });
    }
    const iniciais = carteira.adicionarOperacoes([
      {
        id: novoIdOperacao(),
        ticker: t,
        tipo,
        data: dia,
        cotas: q,
        preco: p,
        taxas: tx,
      },
    ]);
    setCotas("");
    setPreco("");
    setTaxas("");
    setMsg({
      tom: "bom",
      texto: `${tipo === "compra" ? "Compra" : "Venda"} de ${q} cotas de ${t} registrada.${
        iniciais ? " As cotas que você já tinha digitado na carteira entraram como saldo inicial." : ""
      }`,
    });
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div role="radiogroup" aria-label="Tipo de operação" className="grid grid-cols-2 gap-1 rounded-xl bg-fundo p-1 sm:inline-grid sm:w-72">
        {(["compra", "venda"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={tipo === k}
            onClick={() => setTipo(k)}
            className={`min-h-10 rounded-lg text-sm font-medium transition ${tipo === k ? "bg-superficie shadow-sm" : "text-texto-2"} ${
              tipo === k && k === "venda" ? "text-ruim" : tipo === k ? "text-bom" : ""
            }`}
          >
            {k === "compra" ? "Compra" : "Venda"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Código</span>
          <input
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            list="lista-fiis"
            placeholder="MXRF11"
            autoCapitalize="characters"
            className="campo uppercase"
          />
          <datalist id="lista-fiis">
            {tickers.map((k) => (
              <option key={k} value={k} />
            ))}
          </datalist>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Data</span>
          <input type="date" value={dia} max={hoje || undefined} onChange={(e) => setData(e.target.value)} className="campo" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Cotas</span>
          <input value={cotas} onChange={(e) => setCotas(e.target.value)} inputMode="numeric" placeholder="100" className="campo" />
          {tipo === "venda" && /^[A-Z]{4}1[1-3]$/.test(t) && <span className="num mt-1 block text-xs text-texto-2">Você tem {disponivel(t, dia)}</span>}
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Preço por cota (R$)</span>
          <input
            value={preco}
            onChange={(e) => setPreco(e.target.value)}
            inputMode="decimal"
            placeholder={atual ? atual.toFixed(2).replace(".", ",") : "9,85"}
            className="campo"
          />
          {atual && (
            <button type="button" onClick={() => setPreco(atual.toFixed(2).replace(".", ","))} className="num mt-1 block text-xs text-serie">
              Usar cotação: {formatarBRL(atual)}
            </button>
          )}
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Taxas (R$)</span>
          <input value={taxas} onChange={(e) => setTaxas(e.target.value)} inputMode="decimal" placeholder="0,00" className="campo" />
          <span className="mt-1 block text-xs text-texto-2">opcional</span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="botao w-full sm:w-auto">Registrar {tipo}</button>
        {msg && <p className={`text-sm ${msg.tom === "bom" ? "text-bom" : "text-ruim"}`}>{msg.texto}</p>}
      </div>
    </form>
  );
}

function ListaOperacoes({ carteira }: { carteira: Carteira }) {
  const { operacoes, removerOperacao, adicionarOperacoes, editarOperacao } = carteira;
  const [filtro, setFiltro] = useState("Todos");
  const [limite, setLimite] = useState(30);
  const [status, setStatus] = useState<string | null>(null);
  const tickers = [...new Set(operacoes.map((o) => o.ticker))].sort();
  const lista = ordenar(operacoes)
    .reverse()
    .filter((o) => filtro === "Todos" || o.ticker === filtro);

  function exportar() {
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csvOperacoes(operacoes)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `operacoes-fiis-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importar(arquivo: File) {
    let i = 0;
    const base = novoIdOperacao();
    const r = lerCsvOperacoes(await arquivo.text(), () => `${base}${String(i++).padStart(5, "0")}`);
    // Não duplica operações iguais já registradas (mesmo arquivo importado duas vezes)
    const chave = (o: Operacao) => [o.ticker, o.tipo, o.data, o.cotas, o.preco].join("|");
    const existentes = new Set(operacoes.map(chave));
    const novas = r.operacoes.filter((o) => !existentes.has(chave(o)));
    if (novas.length) adicionarOperacoes(novas);
    const repetidas = r.operacoes.length - novas.length;
    setStatus(
      r.operacoes.length === 0 && r.ignoradas === 0
        ? "Planilha vazia."
        : `${novas.length} importadas${repetidas ? `, ${repetidas} já existiam` : ""}${r.ignoradas ? `, ${r.ignoradas} linhas ignoradas` : ""}.`,
    );
  }

  return (
    <Cartao
      titulo={`Histórico (${operacoes.length})`}
      acao={
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {operacoes.length > 0 && (
            <button type="button" onClick={exportar} className="botao-sec">
              Exportar
            </button>
          )}
          <label className="botao-sec cursor-pointer">
            Importar planilha
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => {
                const arq = e.target.files?.[0];
                e.target.value = ""; // permite escolher o mesmo arquivo de novo
                if (arq) importar(arq);
              }}
            />
          </label>
        </div>
      }
    >
      {status && <p className="mb-3 text-sm text-texto-2">{status}</p>}
      {operacoes.length === 0 ? (
        <div className="space-y-2 text-sm text-texto-2">
          <p>Nenhuma operação ainda. Registre acima ou importe uma planilha.</p>
          <p>
            <strong className="text-texto">Dica:</strong> na Área do Investidor da B3 (investidor.b3.com.br), em Extratos → Negociação, baixe o arquivo do
            período, abra no Excel ou Google Planilhas e salve como CSV. O site lê esse arquivo direto.
          </p>
        </div>
      ) : (
        <>
          {tickers.length > 1 && (
            <select value={filtro} onChange={(e) => setFiltro(e.target.value)} className="campo mb-3 sm:w-48" aria-label="Filtrar por fundo">
              {["Todos", ...tickers].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          <ul className="divide-y divide-grade">
            {lista.slice(0, limite).map((o) => (
              <li key={o.id} className="flex items-center gap-3 py-2.5">
                <span
                  className={`w-16 shrink-0 rounded-md px-2 py-0.5 text-center text-xs font-medium ${
                    o.tipo === "venda" ? "bg-ruim/10 text-ruim" : o.data ? "bg-bom/10 text-bom" : "bg-fundo text-texto-2"
                  }`}
                >
                  {o.tipo === "venda" ? "Venda" : o.data ? "Compra" : "Inicial"}
                </span>
                <div className="num min-w-0 flex-1 text-sm">
                  <p>
                    <LinkFundo ticker={o.ticker} className="font-semibold text-texto" /> · {o.cotas} × {formatarBRL(o.preco)}
                  </p>
                  <p className="text-xs text-texto-2">
                    {o.data ? (
                      dataBR(o.data)
                    ) : (
                      <>
                        sem data ·{" "}
                        <button
                          type="button"
                          className="text-serie underline"
                          onClick={() => {
                            const r = prompt(`Quando você comprou essas ${o.cotas} cotas de ${o.ticker}? (dd/mm/aaaa)`);
                            const d = r ? dataISO(r) : null;
                            if (d) editarOperacao(o.id, { data: d });
                            else if (r) alert("Data inválida. Use o formato dd/mm/aaaa.");
                          }}
                        >
                          informar a data
                        </button>
                      </>
                    )}
                    {o.taxas > 0 && ` · taxas ${formatarBRL(o.taxas)}`}
                  </p>
                </div>
                <span className="num hidden text-sm sm:block">{formatarBRL(o.cotas * o.preco)}</span>
                <button
                  type="button"
                  onClick={() =>
                    confirm(`Apagar ${o.tipo} de ${o.cotas} cotas de ${o.ticker}${o.data ? ` em ${dataBR(o.data)}` : ""}?`) && removerOperacao(o.id)
                  }
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg text-texto-2 hover:bg-fundo hover:text-ruim"
                  aria-label={`Apagar operação de ${o.ticker}`}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          {lista.length > limite && (
            <button type="button" onClick={() => setLimite((l) => l + 50)} className="botao-sec mt-3 w-full">
              Mostrar mais ({lista.length - limite})
            </button>
          )}
        </>
      )}
    </Cartao>
  );
}

function Apuracao({ meses, pagos }: { meses: MesApurado[]; pagos: string[] }) {
  return (
    <Cartao titulo="Imposto mês a mês">
      <div className="-mx-4 overflow-x-auto sm:-mx-5">
        <table className="tabela num w-full text-sm">
          <thead>
            <tr>
              <th>Mês</th>
              <th className="hidden text-right sm:table-cell">Vendas</th>
              <th className="text-right">Lucro</th>
              <th className="hidden text-right sm:table-cell">Prejuízo abatido</th>
              <th className="hidden text-right sm:table-cell">IRRF</th>
              <th className="text-right">DARF</th>
            </tr>
          </thead>
          <tbody>
            {[...meses].reverse().map((m) => (
              <tr key={m.mes}>
                <td>{mesBR(m.mes)}</td>
                <td className="hidden text-right sm:table-cell">{formatarBRL(m.vendas)}</td>
                <td className={`text-right ${m.lucro < 0 ? "text-ruim" : ""}`}>{formatarBRL(m.lucro)}</td>
                <td className="hidden text-right sm:table-cell">{m.prejuizoUsado ? formatarBRL(m.prejuizoUsado) : "—"}</td>
                <td className="hidden text-right sm:table-cell">{formatarBRL(m.irrfUsado)}</td>
                <td className="text-right">
                  {m.pagar ? (
                    <>
                      {formatarBRL(m.pagar)}
                      <span className="block text-xs text-texto-2">{pagos.includes(m.mes) ? "pago ✓" : `até ${dataBR(m.vencimento)}`}</span>
                    </>
                  ) : m.devido > 0 ? (
                    <span className="text-xs text-texto-2">{formatarBRL(m.devido)} fica para o próximo</span>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Cartao>
  );
}

function Declaracao({ operacoes, meses, hoje, manuais }: { operacoes: Operacao[]; meses: MesApurado[]; hoje: string; manuais: string[] }) {
  const { porTicker } = useMercado();
  const anoAtual = Number(hoje.slice(0, 4));
  const anos = useMemo(() => {
    const s = new Set(operacoes.filter((o) => o.data).map((o) => Number(o.data.slice(0, 4))));
    s.add(anoAtual - 1);
    return [...s].filter((a) => a <= anoAtual).sort((a, b) => b - a);
  }, [operacoes, anoAtual]);
  const [ano, setAno] = useState(anoAtual - 1);
  const [copiado, setCopiado] = useState<string | null>(null);

  const antes = consolidar(operacoes, `${ano - 1}-12-31`).posicoes;
  const depois = consolidar(operacoes, `${ano}-12-31`).posicoes;
  const tickers = [...new Set([...antes, ...depois].map((p) => p.ticker))].sort();
  const rendimentos = [...new Set(operacoes.map((o) => o.ticker))]
    .map((t) => {
      const f = porTicker.get(t);
      const desde = f?.proventos[0]?.[0];
      // Os dados cobrem cerca de 2 anos: se começam depois de janeiro do ano, a soma fica incompleta
      const parcial = !!desde && desde > `${ano}-01-31`;
      return {
        ticker: t,
        valor: f ? proventosRecebidos(operacoes, t, f.proventos, f.fonteProventos, ano) : 0,
        estimado: f?.fonteProventos === "cvm",
        parcial: parcial ? desde.slice(0, 7).split("-").reverse().join("/") : null,
      };
    })
    .filter((r) => r.valor > 0.005);
  const semData = [...new Set(operacoes.filter((o) => !o.data).map((o) => o.ticker))].sort();
  const mesesAno = meses.filter((m) => m.mes.startsWith(String(ano)));
  const semDados =
    !rendimentos.length && ![...new Set(operacoes.map((o) => o.ticker))].some((t) => porTicker.get(t)?.proventos.some(([d]) => d.startsWith(String(ano))));

  async function copiar(id: string, texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(id);
      setTimeout(() => setCopiado(null), 2000);
    } catch {
      prompt("Copie o texto:", texto);
    }
  }

  return (
    <Cartao
      titulo="Para a declaração do Imposto de Renda"
      acao={
        <select value={ano} onChange={(e) => setAno(Number(e.target.value))} className="campo w-auto" aria-label="Ano">
          {anos.map((a) => (
            <option key={a} value={a}>
              Ano {a} (declaração de {a + 1})
            </option>
          ))}
        </select>
      }
    >
      {manuais.length > 0 && (
        <p className="mb-4 rounded-xl bg-fundo px-3 py-2 text-xs text-texto-2">
          {manuais.join(", ")} {manuais.length === 1 ? "está" : "estão"} na carteira sem histórico de operações e não{" "}
          {manuais.length === 1 ? "entra" : "entram"} aqui. Registre as compras desses fundos para o resumo ficar completo.
        </p>
      )}

      {semData.length > 0 && (
        <p className="mb-4 rounded-xl bg-aviso-fundo px-3 py-2 text-xs text-aviso-texto">
          {semData.join(", ")} {semData.length === 1 ? "tem" : "têm"} saldo inicial sem data e aparece como se você já tivesse as cotas em todos os anos. No
          histórico, toque em &quot;informar a data&quot; (ou registre as compras reais) para o resumo do ano ficar certo.
        </p>
      )}

      <h3 className="text-sm font-semibold">1. Bens e Direitos</h3>
      <p className="mt-1 mb-3 text-xs text-texto-2">
        Grupo 07 (Fundos) · Código 03 (Fundos Imobiliários). Um item por fundo. O valor é o custo pago, não o valor de mercado.
      </p>
      {tickers.length === 0 ? (
        <p className="text-sm text-texto-2">
          Nenhuma cota no fim de {ano - 1} nem de {ano}.
        </p>
      ) : (
        <ul className="divide-y divide-grade">
          {tickers.map((t) => {
            const a = antes.find((p) => p.ticker === t);
            const d = depois.find((p) => p.ticker === t);
            const f = porTicker.get(t);
            const texto = d ? discriminacao(d, f?.nome, f?.cnpj, f?.administrador) : `Cotas do fundo ${t} vendidas em ${ano}.`;
            return (
              <li key={t} className="py-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    {t} <span className="num font-normal text-texto-2">{f?.cnpj ? `CNPJ ${f.cnpj}` : ""}</span>
                  </p>
                  <p className="num text-xs text-texto-2">
                    31/12/{ano - 1}: <span className="text-texto">{formatarBRL(a?.custo ?? 0)}</span> · 31/12/{ano}:{" "}
                    <span className="font-medium text-texto">{formatarBRL(d?.custo ?? 0)}</span>
                  </p>
                </div>
                <div className="mt-1.5 flex items-start gap-2">
                  <p className="min-w-0 flex-1 rounded-lg bg-fundo px-3 py-2 text-xs text-texto-2">{texto}</p>
                  <button type="button" onClick={() => copiar(t, texto)} className="botao-sec shrink-0 text-xs">
                    {copiado === t ? "Copiado ✓" : "Copiar"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {tickers.some((t) => porTicker.get(t)?.setor === "Fiagro") && (
        <p className="mt-2 text-xs text-texto-2">Fiagro tem código próprio no grupo 07: confira no programa da Receita.</p>
      )}

      <h3 className="mt-6 text-sm font-semibold">2. Rendimentos isentos</h3>
      <p className="mt-1 mb-3 text-xs text-texto-2">
        Ficha &quot;Rendimentos Isentos e Não Tributáveis&quot;, um lançamento por fundo, com o CNPJ do fundo como fonte pagadora. Calculado pelas cotas que
        você tinha em cada data-com.
      </p>
      {rendimentos.length === 0 ? (
        <p className="text-sm text-texto-2">
          {semDados ? `O site ainda não tem os proventos de ${ano} desses fundos.` : `Nenhum provento recebido em ${ano} pelas suas operações.`}
        </p>
      ) : (
        <ul className="num divide-y divide-grade text-sm">
          {rendimentos.map((r) => (
            <li key={r.ticker} className="flex justify-between gap-3 py-2">
              <span>
                {r.ticker} <span className="text-xs text-texto-2">{porTicker.get(r.ticker)?.cnpj ?? ""}</span>
              </span>
              <span>
                {formatarBRL(r.valor)}
                {r.estimado && <span className="text-xs text-texto-2"> (estimado)</span>}
                {r.parcial && <span className="block text-right text-xs text-aviso-texto">só desde {r.parcial}: confira no informe</span>}
              </span>
            </li>
          ))}
          <li className="flex justify-between py-2 font-semibold">
            <span>Total</span>
            <span>{formatarBRL(rendimentos.reduce((s, r) => s + r.valor, 0))}</span>
          </li>
        </ul>
      )}

      <h3 className="mt-6 text-sm font-semibold">3. Renda variável: operações de FII</h3>
      <p className="mt-1 mb-3 text-xs text-texto-2">
        Ficha &quot;Renda Variável&quot;, aba de Fundos de Investimento Imobiliário: o resultado de cada mês e o imposto pago.
      </p>
      {mesesAno.length === 0 ? (
        <p className="text-sm text-texto-2">Nenhuma venda em {ano}. Se você tem prejuízo de anos anteriores, ele continua valendo.</p>
      ) : (
        <ul className="num divide-y divide-grade text-sm">
          {mesesAno.map((m) => (
            <li key={m.mes} className="flex justify-between gap-3 py-2">
              <span>{mesBR(m.mes)}</span>
              <span className={m.lucro < 0 ? "text-ruim" : ""}>
                {formatarBRL(m.lucro)} <span className="text-xs text-texto-2">· IR pago {formatarBRL(m.pagar)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-texto-2">
        Compare sempre com o informe de rendimentos da corretora. Os proventos dependem dos dados que o site tem (cerca de 2 anos).{" "}
        <Link href="/" className="text-serie underline">
          Voltar para a carteira
        </Link>
      </p>
    </Cartao>
  );
}
