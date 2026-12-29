"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useAlertas } from "@/components/Alertas";
import { LinkFundo } from "@/components/Fundo";
import { Aviso, Cartao, Moldura } from "@/components/Moldura";
import { formatarBRL, formatarPct } from "@/lib/analise";
import { descreverRegra, exportarConfig, TIPOS, type TipoRegra } from "@/lib/alertas";
import { numeroBR } from "@/lib/operacoes";

const REPO = "https://github.com/oliverm160/monitor-fiis-v2";

export default function PaginaAlertas() {
  return (
    <Moldura titulo="Alertas" subtitulo="Avisos quando um fundo chega no preço que você quer, e quando um fundo da sua carteira corta o provento.">
      <Suspense fallback={<p className="text-sm text-texto-2">Carregando…</p>}>
        <Alertas />
      </Suspense>
    </Moldura>
  );
}

function Alertas() {
  const a = useAlertas();
  if (!a.pronto) return <p className="text-sm text-texto-2">Carregando…</p>;
  return (
    <div className="space-y-6">
      <Cartao titulo={a.ativos.length ? `Valendo agora (${a.ativos.length})` : "Valendo agora"}>
        {a.ativos.length === 0 ? (
          <p className="text-sm text-texto-2">Nenhum alerta no momento.</p>
        ) : (
          <ul className="space-y-2">
            {a.ativos.map((x) => (
              <li key={x.chave} className="flex gap-3 rounded-xl border border-borda px-3 py-2.5 text-sm">
                <span aria-hidden>{x.origem === "regra" ? "🎯" : "⚠️"}</span>
                <p className="min-w-0 flex-1">
                  {x.texto}{" "}
                  <LinkFundo ticker={x.ticker} className="whitespace-nowrap text-serie">
                    Ver fundo →
                  </LinkFundo>
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-texto-2">
          Os avisos de corte de provento e de fundo que parou de pagar valem para a sua carteira e aparecem sozinhos, sem precisar criar regra.
        </p>
      </Cartao>

      <Cartao titulo="Minhas regras">
        <FormRegra a={a} />
        {a.regras.length > 0 && (
          <ul className="mt-5 divide-y divide-grade">
            {a.regras.map((r) => {
              const d = a.dados.get(r.ticker);
              const agora = !d ? "sem cotação" : r.tipo === "pvpAbaixo" ? `P/VP hoje ${d.pvp.toFixed(2).replace(".", ",")}` : r.tipo === "dyAcima" ? `DY hoje ${formatarPct(d.dy12m, 1)}` : `hoje ${formatarBRL(d.preco)}`;
              const ativo = a.ativos.some((x) => x.regraId === r.id);
              return (
                <li key={r.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${ativo ? "bg-bom" : "bg-borda"}`} title={ativo ? "Valendo agora" : "Ainda não"} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{descreverRegra(r)}</p>
                    <p className="num text-xs text-texto-2">
                      {agora}
                      {ativo && " · valendo agora"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => a.setRegras((rs) => rs.filter((x) => x.id !== r.id))}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg text-texto-2 hover:bg-fundo hover:text-ruim"
                    aria-label={`Apagar regra ${descreverRegra(r)}`}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Cartao>

      <Telegram config={exportarConfig({ regras: a.regras, carteira: a.carteira })} />
    </div>
  );
}

function FormRegra({ a }: { a: ReturnType<typeof useAlertas> }) {
  const params = useSearchParams();
  const [ticker, setTicker] = useState(params.get("t")?.toUpperCase() ?? "");
  const [tipo, setTipo] = useState<TipoRegra>("pvpAbaixo");
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const t = ticker.trim().toUpperCase();
  const d = a.dados.get(t);
  const sugestao = !d ? null : tipo === "pvpAbaixo" ? d.pvp * 0.95 : tipo === "precoAbaixo" ? d.preco * 0.95 : tipo === "precoAcima" ? d.preco * 1.1 : d.dy12m + 1;

  function enviar(e: FormEvent) {
    e.preventDefault();
    const v = numeroBR(valor.replace("%", ""));
    if (!/^[A-Z]{4}1[1-3]$/.test(t)) return setErro("Código inválido. Use o formato XXXX11.");
    if (!a.dados.has(t)) return setErro(`${t} não está na lista de fundos com cotação.`);
    if (!(v > 0)) return setErro("Informe o valor.");
    setErro(null);
    a.setRegras((rs) => [...rs, { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, ticker: t, tipo, valor: v }]);
    setValor("");
  }

  return (
    <form onSubmit={enviar} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1.4fr_1fr_auto]">
      <label className="text-sm">
        <span className="mb-1 block font-medium">Fundo</span>
        <input value={ticker} onChange={(e) => setTicker(e.target.value)} list="lista-alerta" placeholder="HGLG11" autoCapitalize="characters" className="campo uppercase" />
        <datalist id="lista-alerta">
          {[...a.dados.keys()].map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium">Quando</span>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoRegra)} className="campo">
          {(Object.keys(TIPOS) as TipoRegra[]).map((k) => (
            <option key={k} value={k}>
              {TIPOS[k].rotulo}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium">Valor {TIPOS[tipo].unidade && `(${TIPOS[tipo].unidade})`}</span>
        <input
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          inputMode="decimal"
          placeholder={sugestao ? sugestao.toFixed(2).replace(".", ",") : tipo === "pvpAbaixo" ? "0,90" : "10,00"}
          className="campo"
        />
      </label>
      <button className="botao">Criar alerta</button>
      {d && (
        <p className="num col-span-2 text-xs text-texto-2 sm:col-span-4">
          {t} hoje: cotação {formatarBRL(d.preco)} · P/VP {d.pvp ? d.pvp.toFixed(2).replace(".", ",") : "—"} · DY 12m {formatarPct(d.dy12m, 1)}
        </p>
      )}
      {erro && <p className="col-span-2 text-sm text-ruim sm:col-span-4">{erro}</p>}
    </form>
  );
}

function Telegram({ config }: { config: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(config);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      prompt("Copie o texto:", config);
    }
  }
  return (
    <Cartao titulo="Receber no Telegram (opcional)">
      <p className="text-sm text-texto-2">
        Os alertas acima só aparecem quando você abre o site. Para receber uma mensagem no celular, o GitHub confere as mesmas regras depois de cada atualização dos
        dados (dias úteis, 18h30) e manda no Telegram só o que for novo. É de graça e leva uns 5 minutos para configurar:
      </p>
      <ol className="mt-4 space-y-3 text-sm">
        <Passo n={1}>
          No Telegram, abra o <strong>@BotFather</strong>, mande <code className="rounded bg-fundo px-1">/newbot</code> e escolha um nome. Ele responde com um{" "}
          <strong>token</strong> (algo como <code className="rounded bg-fundo px-1">123456:ABC…</code>).
        </Passo>
        <Passo n={2}>Abra o robô que você criou e mande qualquer mensagem (por exemplo &quot;oi&quot;). Assim ele sabe para quem enviar.</Passo>
        <Passo n={3}>
          No GitHub, abra{" "}
          <a href={`${REPO}/settings/secrets/actions/new`} target="_blank" rel="noopener noreferrer" className="text-serie underline">
            Settings → Secrets → New secret ↗
          </a>
          , com o nome <code className="rounded bg-fundo px-1">TELEGRAM_TOKEN</code> e o token como valor.
        </Passo>
        <Passo n={4}>
          Copie a configuração abaixo e cole como <strong>variável</strong> (não segredo) em{" "}
          <a href={`${REPO}/settings/variables/actions/new`} target="_blank" rel="noopener noreferrer" className="text-serie underline">
            Settings → Variables → New variable ↗
          </a>
          , com o nome <code className="rounded bg-fundo px-1">ALERTAS</code>. Leva as regras e só os códigos dos fundos da carteira, sem quantidades nem valores.
          <div className="mt-2 flex items-start gap-2">
            <code className="min-w-0 flex-1 rounded-lg bg-fundo px-3 py-2 text-xs break-all">{config}</code>
            <button type="button" onClick={copiar} className="botao-sec shrink-0">
              {copiado ? "Copiado ✓" : "Copiar"}
            </button>
          </div>
        </Passo>
      </ol>
      <div className="mt-4" />
      <Aviso>
        Quando mudar as regras ou a carteira, copie de novo e atualize a variável <strong>ALERTAS</strong> no GitHub: o robô não lê o seu navegador.
      </Aviso>
    </Cartao>
  );
}

function Passo({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-serie text-xs font-semibold text-white">{n}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}
