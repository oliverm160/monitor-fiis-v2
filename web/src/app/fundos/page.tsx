"use client";

import { useMemo, useState } from "react";
import { Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL } from "@/lib/analise";
import { useFundos } from "@/lib/dados";

export default function PaginaFundos() {
  return (
    <Moldura
      titulo="Base de fundos"
      subtitulo="Valor patrimonial por cota (VP) e proventos lidos do informe mensal que cada FII entrega à CVM. Atualizado automaticamente toda semana."
    >
      <Fundos />
    </Moldura>
  );
}

function Fundos() {
  const fundos = useFundos();
  const [busca, setBusca] = useState("");
  const [soRadar, setSoRadar] = useState(true);
  const lista = useMemo(() => {
    const b = busca.trim().toUpperCase();
    return fundos
      .filter((f) => (!soRadar || f.in_radar) && (!b || f.ticker.includes(b) || (f.name ?? "").toUpperCase().includes(b)))
      .sort((a, b2) => a.ticker.localeCompare(b2.ticker));
  }, [fundos, busca, soRadar]);
  const comVP = fundos.filter((f) => f.vp_per_share).length;
  const ultimaRef = fundos.map((f) => f.vp_ref_date ?? "").sort().at(-1);

  return (
    <Cartao
      titulo={`${lista.length} fundos`}
      acao={
        <div className="flex items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5 text-texto-2">
            <input type="checkbox" checked={soRadar} onChange={(e) => setSoRadar(e.target.checked)} /> Só os do radar
          </label>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar código ou nome" className="campo w-48" />
        </div>
      }
    >
      <p className="mb-4 text-sm text-texto-2">
        {comVP} de {fundos.length} fundos com VP{ultimaRef ? `, informe mais recente de ${ultimaRef.split("-").reverse().join("/")}` : ""}.
        {comVP === 0 && " A primeira sincronização com a CVM ainda não rodou."}
      </p>
      <div className="-mx-5 overflow-x-auto">
        <table className="tabela num w-full text-sm">
          <thead>
            <tr>
              <th>FII</th>
              <th>Nome</th>
              <th>Setor</th>
              <th className="text-right">VP/cota</th>
              <th className="text-right">Referência</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((f) => (
              <tr key={f.ticker}>
                <td className="font-medium">{f.ticker}</td>
                <td className="max-w-xs truncate text-texto-2">{f.name ?? "—"}</td>
                <td className="text-texto-2">{f.sector}</td>
                <td className="text-right">{f.vp_per_share ? formatarBRL(f.vp_per_share) : "—"}</td>
                <td className="text-right text-texto-2">{f.vp_ref_date ? f.vp_ref_date.split("-").reverse().join("/") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Cartao>
  );
}
