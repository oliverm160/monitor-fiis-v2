"use client";

import Link from "next/link";
import { hrefFundo, LinhaToque, LinkFundo } from "@/components/Fundo";
import { useMemo } from "react";
import { Filtros } from "@/components/Filtros";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { montarRadar, useCarteira, useFiltrosRadar, useMercado } from "@/lib/dados";

export default function PaginaRadar() {
  return (
    <Moldura titulo="Radar de oportunidades" subtitulo="Triagem por preço, valor patrimonial (CVM) e histórico de proventos. Não é recomendação de compra.">
      <Radar />
    </Moldura>
  );
}

function Radar() {
  const { fundos, carregando, erro } = useMercado();
  const { posicoes } = useCarteira();
  const meus = useMemo(() => new Set(posicoes.map((p) => p.ticker)), [posicoes]);
  const radar = useMemo(() => montarRadar(fundos), [fundos]);
  const f = useFiltrosRadar();
  const filtrados = radar.filter(f.filtrar);
  const setores = [...new Set(radar.map((r) => r.setor))].sort();

  return (
    <div className="space-y-6">
      <Filtros f={f} setores={setores} />
      {carregando ? (
        <p className="text-sm text-texto-2">Carregando os fundos…</p>
      ) : erro || radar.length === 0 ? (
        <Aviso>Não foi possível carregar os dados de mercado. Recarregue a página.</Aviso>
      ) : filtrados.length === 0 ? (
        <Aviso>Nenhum fundo passou em todos os filtros. Afrouxe o P/VP, o DY ou os meses com provento.</Aviso>
      ) : (
        <>
          {/* Os 3 melhores: no celular, cartões lado a lado que deslizam com o dedo */}
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0">
            {filtrados.slice(0, 3).map((r, i) => (
              <Link
                key={r.ticker}
                href={hrefFundo(r.ticker)}
                className="block w-[82%] shrink-0 snap-center rounded-2xl border border-borda bg-superficie p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition hover:border-serie/50 active:scale-[0.99] md:w-auto md:p-5"
              >
                <div className="flex items-baseline justify-between">
                  <p className="text-xs font-medium text-texto-2">
                    {i + 1}º · {r.setor}
                  </p>
                  <p className="num text-xs text-texto-2">Score {r.score.toLocaleString("pt-BR")}</p>
                </div>
                <p className="mt-1 text-xl font-semibold">
                  {r.ticker} {meus.has(r.ticker) && <span className="align-middle text-xs font-normal text-texto-2">· na carteira</span>}
                </p>
                <dl className="num mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-texto-2">Cotação</dt>
                    <dd>{formatarBRL(r.preco)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-texto-2">P/VP</dt>
                    <dd>{r.pvp.toFixed(2).replace(".", ",")}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-texto-2">DY 12m</dt>
                    <dd>{formatarPct(r.dy12m, 1)}</dd>
                  </div>
                </dl>
                {r.alertas.length > 0 && <p className="mt-3 text-xs text-aviso-texto">⚠ {r.alertas.join(" · ")}</p>}
              </Link>
            ))}
          </div>

          <Cartao titulo={`${filtrados.length} de ${radar.length} fundos passaram nos filtros`}>
            <ul className="-my-1 divide-y divide-grade sm:hidden">
              {filtrados.map((r) => (
                <LinhaToque
                  key={r.ticker}
                  ticker={r.ticker}
                  marca={meus.has(r.ticker) ? <span className="text-xs font-normal text-serie">● na carteira</span> : undefined}
                  sub={`${r.setor}${r.setorEstimado ? "*" : ""} · score ${r.score.toLocaleString("pt-BR")}`}
                  direita={
                    <>
                      <p className="font-medium">DY {formatarPct(r.dy12m, 1)}</p>
                      <p className="text-xs text-texto-2">P/VP {r.pvp.toFixed(2).replace(".", ",")}</p>
                    </>
                  }
                  abaixo={
                    <>
                      {formatarBRL(r.preco)} · {r.mesesPagos}/12 meses
                      {r.alertas.length > 0 && <span className="block truncate text-aviso-texto">⚠ {r.alertas.join(" · ")}</span>}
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
                    <th className="text-right">Score</th>
                    <th className="text-right">Cotação</th>
                    <th className="text-right">VP/cota</th>
                    <th className="text-right">P/VP</th>
                    <th className="text-right">DY 12m</th>
                    <th className="text-right">Meses pagos</th>
                    <th className="text-right">Tendência</th>
                    <th>Alertas</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((r) => (
                    <tr key={r.ticker}>
                      <td className="font-medium">
                        <LinkFundo ticker={r.ticker} />
                        {meus.has(r.ticker) && <span className="ml-1 text-texto-2" title="Na carteira">●</span>}
                      </td>
                      <td className="text-texto-2" title={r.setorEstimado ? "Setor estimado pela composição da carteira do fundo" : undefined}>
                        {r.setor}
                        {r.setorEstimado && "*"}
                      </td>
                      <td className="text-right font-medium">{r.score.toLocaleString("pt-BR")}</td>
                      <td className="text-right">{formatarBRL(r.preco)}</td>
                      <td className="text-right" title={r.vpData ? `Informe CVM de ${r.vpData}` : undefined}>
                        {r.vp ? formatarBRL(r.vp) : "—"}
                      </td>
                      <td className="text-right">{r.pvp.toFixed(2).replace(".", ",")}</td>
                      <td className="text-right">{formatarPct(r.dy12m)}</td>
                      <td className="text-right">{r.mesesPagos}/12</td>
                      <td className={`text-right ${r.tendencia < -5 ? "text-ruim" : r.tendencia > 5 ? "text-bom" : ""}`}>
                        {r.tendencia > 0 ? "+" : ""}
                        {formatarPct(r.tendencia, 0)}
                      </td>
                      <td className="max-w-xs truncate text-xs text-aviso-texto" title={r.alertas.join("; ")}>
                        {r.alertas.join(" · ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Cartao>
        </>
      )}
      <details className="rounded-2xl border border-borda bg-superficie p-4 text-sm sm:p-5">
        <summary className="cursor-pointer font-medium">Como o score é calculado</summary>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-texto-2">
          <li><strong>DY 12m (40 pts)</strong>: proventos dos últimos 12 meses sobre a cotação, até 14% ao ano.</li>
          <li><strong>Desconto sobre o VP (25 pts)</strong>: para de subir em P/VP 0,80. Abaixo de 0,70 conta como risco.</li>
          <li><strong>Consistência (20 pts)</strong>: em quantos dos últimos 12 meses o fundo pagou.</li>
          <li><strong>Estabilidade (15 pts)</strong>: perde pontos se os proventos variam muito ou caíram nos últimos 6 meses.</li>
        </ul>
        <p className="mt-3 text-texto-2">
          Setores com * são estimados pela composição da carteira do fundo e podem estar errados. O VP e os proventos vêm do informe mensal entregue pelo fundo à CVM (provento estimado = DY do mês × VP) . A cotação é a do fechamento do último pregão (brapi.dev). Tudo é atualizado nos dias úteis às 18h30. Antes de investir, leia o relatório
          gerencial: vacância, inadimplência, qualidade dos devedores e alavancagem.
        </p>
      </details>
    </div>
  );
}
