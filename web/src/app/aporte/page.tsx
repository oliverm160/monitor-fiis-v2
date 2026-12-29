"use client";

import { LinhaToque, LinkFundo } from "@/components/Fundo";
import { useMemo, useState } from "react";
import { Filtros } from "@/components/Filtros";
import { Aviso, Cartao, Indicador, Moldura } from "@/components/Moldura";
import { formatarBRL, sugerirAporte } from "@/lib/analise";
import { montarCarteira, montarRadar, pesoPorSetor, useCarteira, useFiltrosRadar, useMercado } from "@/lib/dados";

export default function PaginaAporte() {
  return (
    <Moldura
      titulo="Simulador de aporte"
      subtitulo="Divide o valor em cotas inteiras entre os fundos que passam nos filtros, priorizando score alto e setores com pouco peso na sua carteira."
    >
      <Aporte />
    </Moldura>
  );
}

function Aporte() {
  const { fundos, porTicker, carregando } = useMercado();
  const { posicoes } = useCarteira();
  const f = useFiltrosRadar();
  const [valor, setValor] = useState("1000");
  const [teto, setTeto] = useState(40);
  const [maxFundos, setMaxFundos] = useState(5);

  const radar = useMemo(() => montarRadar(fundos), [fundos]);
  const pesos = useMemo(
    () => Object.fromEntries(pesoPorSetor(montarCarteira(posicoes, porTicker)).map((s) => [s.setor, s.pct])),
    [posicoes, porTicker],
  );
  const v = Number(valor.replace(/\./g, "").replace(",", ".")) || 0;
  const plano = useMemo(
    () =>
      sugerirAporte(
        v,
        radar.filter(f.filtrar).map((r) => ({ ticker: r.ticker, setor: r.setor, preco: r.preco, score: r.score, mediaMensal: r.mediaMensal })),
        pesos,
        teto,
        maxFundos,
      ),
    [v, radar, f.filtrar, pesos, teto, maxFundos],
  );
  const gasto = plano.reduce((s, l) => s + l.valor, 0);
  const extra = plano.reduce((s, l) => s + l.rendaExtra, 0);

  return (
    <div className="space-y-6">
      <Cartao>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Valor do aporte (R$)</span>
            <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" className="campo num text-lg" />
          </label>
          <label className="text-sm">
            <span className="mb-1 flex justify-between font-medium">
              Máximo em um único fundo <span className="num font-normal text-texto-2">{teto}% do aporte</span>
            </span>
            <input type="range" min={10} max={100} step={5} value={teto} onChange={(e) => setTeto(Number(e.target.value))} className="mt-3 w-full accent-[var(--serie-1)]" />
          </label>
          <label className="text-sm">
            <span className="mb-1 flex justify-between font-medium">
              Máximo de fundos <span className="num font-normal text-texto-2">{maxFundos}</span>
            </span>
            <input type="range" min={1} max={10} step={1} value={maxFundos} onChange={(e) => setMaxFundos(Number(e.target.value))} className="mt-3 w-full accent-[var(--serie-1)]" />
          </label>
        </div>
      </Cartao>
      <Filtros f={f} setores={[...new Set(radar.map((r) => r.setor))].sort()} />

      {carregando ? (
        <p className="text-sm text-texto-2">Carregando os fundos…</p>
      ) : plano.length === 0 ? (
        <Aviso>Nenhum fundo cabe nesse valor com os filtros atuais.</Aviso>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <Indicador rotulo="Valor utilizado" valor={formatarBRL(gasto)} />
            <Indicador rotulo="Sobra" valor={formatarBRL(v - gasto)} />
            <Indicador rotulo="Renda mensal extra" valor={formatarBRL(extra)} detalhe={`${formatarBRL(extra * 12)} por ano, se os proventos se mantiverem`} />
          </div>
          <Cartao titulo="Sugestão de compra">
            <ul className="-my-1 divide-y divide-grade sm:hidden">
              {plano.map((l) => (
                <LinhaToque
                  key={l.ticker}
                  ticker={l.ticker}
                  sub={`${l.setor} · ${l.cotas} cotas de ${formatarBRL(l.preco)}`}
                  direita={
                    <>
                      <p className="font-medium">{formatarBRL(l.valor)}</p>
                      <p className="text-xs text-bom">+{formatarBRL(l.rendaExtra)}/mês</p>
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
                    <th>Setor</th>
                    <th className="text-right">Cotas</th>
                    <th className="text-right">Cotação</th>
                    <th className="text-right">Valor</th>
                    <th className="text-right">Renda extra/mês</th>
                  </tr>
                </thead>
                <tbody>
                  {plano.map((l) => (
                    <tr key={l.ticker}>
                      <td className="font-medium"><LinkFundo ticker={l.ticker} /></td>
                      <td className="text-texto-2">{l.setor}</td>
                      <td className="text-right">{l.cotas}</td>
                      <td className="text-right">{formatarBRL(l.preco)}</td>
                      <td className="text-right">{formatarBRL(l.valor)}</td>
                      <td className="text-right">{formatarBRL(l.rendaExtra)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Cartao>
        </>
      )}
    </div>
  );
}
