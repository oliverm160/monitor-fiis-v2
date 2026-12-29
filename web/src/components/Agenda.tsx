"use client";

// Agenda de proventos da carteira: datas-com anunciadas e previstas, com opção de levar para o calendário do celular.
import { useEffect, useMemo, useState } from "react";
import { LinkFundo } from "@/components/Fundo";
import { Cartao } from "@/components/Moldura";
import { formatarBRL } from "@/lib/analise";
import { agendaFundo, gerarIcs, type EventoProvento } from "@/lib/calendario";
import type { FundoMercado, Posicao } from "@/lib/dados";
import { dataBR } from "@/lib/datas";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const somaDias = (dia: string, n: number) => new Date(new Date(`${dia}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

export function AgendaProventos({ posicoes, porTicker }: { posicoes: Posicao[]; porTicker: Map<string, FundoMercado> }) {
  const [hoje, setHoje] = useState("");
  const [todos, setTodos] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data de hoje só no navegador (página estática)
    setHoje(new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }));
  }, []);

  const { eventos, semData } = useMemo(() => {
    if (!hoje) return { eventos: [] as EventoProvento[], semData: [] as string[] };
    const ev: EventoProvento[] = [];
    const sem: string[] = [];
    for (const p of posicoes) {
      const f = porTicker.get(p.ticker);
      if (f?.fonteProventos !== "oficial") {
        sem.push(p.ticker);
        continue;
      }
      ev.push(...agendaFundo(p.ticker, p.cotas, f.proventos, somaDias(hoje, -20), somaDias(hoje, 75)));
    }
    return { eventos: ev.sort((a, b) => a.dataCom.localeCompare(b.dataCom) || b.total - a.total), semData: sem };
  }, [posicoes, porTicker, hoje]);

  const futuros = eventos.filter((e) => e.dataCom >= hoje);
  const passados = eventos.filter((e) => e.dataCom < hoje);
  const proximos30 = futuros.filter((e) => e.dataCom <= somaDias(hoje, 30)).reduce((s, e) => s + e.total, 0);

  function baixarIcs() {
    const url = URL.createObjectURL(new Blob([gerarIcs(futuros)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "proventos-fiis.ics";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!hoje) return null;

  return (
    <Cartao
      titulo="Agenda de proventos"
      acao={
        futuros.length > 0 && (
          <button type="button" onClick={baixarIcs} className="botao-sec">
            Adicionar ao calendário
          </button>
        )
      }
    >
      <p className="mb-4 text-sm text-texto-2">
        A <strong className="text-texto">data-com</strong> é o último dia para ter a cota e receber o provento daquele mês. Nos próximos 30 dias:{" "}
        <strong className="num text-texto">{formatarBRL(proximos30)}</strong>.
      </p>

      {futuros.length === 0 && passados.length === 0 ? (
        <p className="text-sm text-texto-2">Sem datas para os fundos da sua carteira.</p>
      ) : (
        <ol className="space-y-2">
          {passados.length > 0 && (
            <li className="pt-1 text-xs font-medium tracking-wide text-texto-2 uppercase">Já passou · pagamento a caminho</li>
          )}
          {passados.map((e) => (
            <Evento key={`${e.ticker}${e.dataCom}`} e={e} passado />
          ))}
          {futuros.length > 0 && <li className="pt-2 text-xs font-medium tracking-wide text-texto-2 uppercase">Próximas datas-com</li>}
          {(todos ? futuros : futuros.slice(0, 6)).map((e) => (
            <Evento key={`${e.ticker}${e.dataCom}`} e={e} hoje={e.dataCom === hoje} />
          ))}
        </ol>
      )}
      {futuros.length > 6 && (
        <button type="button" onClick={() => setTodos(!todos)} className="botao-sec mt-3 w-full sm:w-auto">
          {todos ? "Mostrar menos" : `Ver todas (${futuros.length})`}
        </button>
      )}

      <p className="mt-4 text-xs text-texto-2">
        &quot;Previsão&quot; segue o dia em que o fundo costuma marcar a data-com e o valor dos últimos meses; confirme no aviso do fundo. A data de
        pagamento não está nas fontes gratuitas: quase sempre cai na 1ª quinzena do mês seguinte à data-com.
        {semData.length > 0 && ` Sem datas para ${semData.join(", ")} (só há a estimativa mensal da CVM).`}
      </p>
    </Cartao>
  );
}

function Evento({ e, passado, hoje }: { e: EventoProvento; passado?: boolean; hoje?: boolean }) {
  const d = new Date(`${e.dataCom}T12:00:00Z`);
  return (
    <li className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${hoje ? "border-serie bg-serie/5" : "border-borda"} ${passado ? "opacity-70" : ""}`}>
      <div className="num w-12 shrink-0 text-center leading-tight">
        <p className="text-[11px] text-texto-2 uppercase">{SEMANA[d.getUTCDay()]}</p>
        <p className="text-lg font-semibold">{d.getUTCDate()}</p>
        <p className="text-[11px] text-texto-2">{MESES[d.getUTCMonth()]}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          <LinkFundo ticker={e.ticker} className="font-semibold text-texto" />
          {hoje && <span className="rounded-md bg-serie px-1.5 text-[11px] font-medium text-white">hoje</span>}
          <span className={`rounded-md px-1.5 text-[11px] ${e.previsto ? "bg-fundo text-texto-2" : "bg-bom/10 text-bom"}`}>{e.previsto ? "previsão" : "anunciado"}</span>
        </p>
        <p className="num text-xs text-texto-2">
          {formatarBRL(e.valorPorCota)}/cota · ex {dataBR(e.dataEx).slice(0, 5)}
        </p>
      </div>
      <p className="num shrink-0 text-right text-sm font-medium">
        {e.previsto && "≈ "}
        {formatarBRL(e.total)}
        <span className="block text-xs font-normal text-texto-2">{e.cotas} cotas</span>
      </p>
    </li>
  );
}
