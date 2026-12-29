"use client";

import { LinhaToque, LinkFundo } from "@/components/Fundo";
import { useMemo, useState } from "react";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL } from "@/lib/analise";
import { useMercado } from "@/lib/dados";

export default function PaginaFundos() {
  return (
    <Moldura
      titulo="Base de fundos"
      subtitulo="Todos os FIIs e Fiagros negociados na bolsa. Cotação do último pregão (brapi.dev); valor patrimonial, patrimônio e cotistas do informe mensal entregue à CVM."
    >
      <Fundos />
    </Moldura>
  );
}

const data = (iso: string | null) => (iso ? iso.slice(0, 7).split("-").reverse().join("/") : "—");
const milhoes = (v: number | null) =>
  v === null ? "—" : v >= 1e9 ? `R$ ${(v / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi` : `R$ ${Math.round(v / 1e6).toLocaleString("pt-BR")} mi`;

function Fundos() {
  const { fundos, carregando, erro } = useMercado();
  const [busca, setBusca] = useState("");
  const lista = useMemo(() => {
    const b = busca.trim().toUpperCase();
    return fundos.filter((f) => !b || f.ticker.includes(b) || f.nome.toUpperCase().includes(b) || f.setor.toUpperCase().includes(b));
  }, [fundos, busca]);
  const comVP = fundos.filter((f) => f.vp).length;
  // Mostra aos poucos: 375 linhas de uma vez pesam no celular
  const [limite, setLimite] = useState(60);
  const visiveis = lista.slice(0, limite);

  if (carregando) return <p className="text-sm text-texto-2">Carregando os fundos…</p>;
  if (erro) return <Aviso>Não foi possível carregar os dados de mercado ({erro}). Recarregue a página.</Aviso>;

  return (
    <Cartao
      titulo={`${lista.length} fundos`}
      acao={
        <input
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setLimite(60);
          }}
          type="search"
          enterKeyHint="search"
          placeholder="Buscar código, nome ou setor"
          aria-label="Buscar fundo"
          className="campo sm:w-60"
        />
      }
    >
      <p className="mb-4 text-sm text-texto-2">
        {comVP} de {fundos.length} com dados da CVM. Setores com * são estimados pela composição da carteira do fundo.
      </p>
      <ul className="-my-1 divide-y divide-grade sm:hidden">
        {visiveis.map((f) => (
          <LinhaToque
            key={f.ticker}
            ticker={f.ticker}
            sub={`${f.setor}${f.setorEstimado ? "*" : ""} · ${f.nome}`}
            direita={
              <>
                <p className="font-medium">{formatarBRL(f.preco)}</p>
                <p className="text-xs text-texto-2">{f.vp ? `P/VP ${(f.preco / f.vp).toFixed(2).replace(".", ",")}` : "sem VP"}</p>
              </>
            }
          />
        ))}
      </ul>
      <div className="-mx-5 hidden overflow-x-auto sm:block">
        <table className="tabela num w-full text-sm">
          <thead>
            <tr>
              <th>FII</th>
              <th>Nome</th>
              <th>Setor</th>
              <th className="text-right">Cotação</th>
              <th className="text-right">VP/cota</th>
              <th className="text-right">P/VP</th>
              <th className="text-right">Patrimônio</th>
              <th className="text-right">Cotistas</th>
              <th className="text-right">Informe</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((f) => (
              <tr key={f.ticker}>
                <td className="font-medium">
                  <LinkFundo ticker={f.ticker} />
                </td>
                <td className="max-w-xs truncate text-texto-2" title={f.nome}>
                  {f.nome}
                </td>
                <td className="text-texto-2">
                  {f.setor}
                  {f.setorEstimado && "*"}
                </td>
                <td className="text-right">{formatarBRL(f.preco)}</td>
                <td className="text-right">{f.vp ? formatarBRL(f.vp) : "—"}</td>
                <td className="text-right">{f.vp ? (f.preco / f.vp).toFixed(2).replace(".", ",") : "—"}</td>
                <td className="text-right">{milhoes(f.patrimonio)}</td>
                <td className="text-right">{f.cotistas ? f.cotistas.toLocaleString("pt-BR") : "—"}</td>
                <td className="text-right text-texto-2">{data(f.vpData)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lista.length > limite && (
        <button type="button" onClick={() => setLimite((l) => l + 60)} className="botao-sec mt-4 w-full">
          Mostrar mais ({lista.length - limite} restantes)
        </button>
      )}
    </Cartao>
  );
}
