"use client";

// Backup da carteira: arquivo para guardar e link para abrir em outro aparelho (celular).
import { useEffect, useState } from "react";
import { Cartao } from "@/components/Moldura";
import { CHAVES, codificarParaLink, fundosDoBackup, decodificarLink, lerBackup, montarBackup, tempoDesde, type Backup } from "@/lib/backup";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function lerSalvo<T>(chave: string): T | undefined {
  try {
    const v = localStorage.getItem(chave);
    return v === null ? undefined : (JSON.parse(v) as T);
  } catch {
    return undefined;
  }
}

/** Junta tudo o que está salvo neste navegador. */
function backupAtual(): Backup {
  return montarBackup({
    carteira: lerSalvo<Backup["carteira"]>(CHAVES.carteira) ?? [],
    operacoes: lerSalvo<Backup["operacoes"]>(CHAVES.operacoes),
    alertas: lerSalvo<Backup["alertas"]>(CHAVES.alertas),
    criterios: lerSalvo<Record<string, number>>(CHAVES.criterios),
    plano: lerSalvo<Backup["plano"]>(CHAVES.plano),
  });
}

/** Grava o backup no navegador e recarrega a página para todas as telas lerem os dados novos. */
function restaurar(b: Backup) {
  localStorage.setItem(CHAVES.carteira, JSON.stringify(b.carteira));
  localStorage.setItem(CHAVES.operacoes, JSON.stringify(b.operacoes ?? []));
  if (b.alertas) localStorage.setItem(CHAVES.alertas, JSON.stringify(b.alertas));
  if (b.criterios) localStorage.setItem(CHAVES.criterios, JSON.stringify(b.criterios));
  if (b.plano) localStorage.setItem(CHAVES.plano, JSON.stringify(b.plano));
  location.replace(`${BASE}/`);
}

function marcarBackup() {
  localStorage.setItem(CHAVES.ultimoBackup, JSON.stringify(new Date().toISOString()));
}

export function CartaoBackup({ temCarteira }: { temCarteira: boolean }) {
  const [ultimo, setUltimo] = useState<string | null>(null);
  const [agora, setAgora] = useState(0); // lido ao abrir a página, para o render não depender do relógio
  const [mensagem, setMensagem] = useState<{ tom: "bom" | "ruim"; texto: string } | null>(null);
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura do que está salvo no navegador
    setUltimo(lerSalvo<string>(CHAVES.ultimoBackup) ?? null);
    setAgora(Date.now());
  }, []);

  const avisar = (tom: "bom" | "ruim", texto: string) => setMensagem({ tom, texto });
  const atualizarUltimo = () => {
    marcarBackup();
    setUltimo(new Date().toISOString());
    setAgora(Date.now());
  };

  function baixar() {
    const b = backupAtual();
    const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `backup-monitor-fiis-${b.criadoEm.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    atualizarUltimo();
    avisar("bom", `Backup baixado com ${fundosDoBackup(b).length} fundos${b.operacoes?.length ? ` e ${b.operacoes.length} operações` : ""}. Guarde o arquivo no Google Drive, e-mail ou WhatsApp.`);
  }

  async function abrirArquivo(arquivo: File) {
    const r = lerBackup(await arquivo.text());
    if (!r.ok) return avisar("ruim", r.erro);
    if (!confirm(`Restaurar o backup com ${fundosDoBackup(r.backup).length} fundos? A carteira deste aparelho será substituída.`)) return;
    restaurar(r.backup);
  }

  async function gerarLink() {
    const url = `${location.origin}${BASE}/#importar=${codificarParaLink(backupAtual())}`;
    setLink(url);
    atualizarUltimo();
    if (navigator.share) {
      try {
        await navigator.share({ title: "Minha carteira de FIIs", text: "Abra este link no outro aparelho para levar a carteira:", url });
        return avisar("bom", "Link enviado. Abra no outro aparelho e confirme.");
      } catch {
        /* cancelou o compartilhamento: mostra o link para copiar */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      avisar("bom", "Link copiado. Mande para você mesmo (WhatsApp ou e-mail) e abra no celular.");
    } catch {
      avisar("bom", "Copie o link abaixo e abra no outro aparelho.");
    }
  }

  const dias = ultimo ? Math.floor((agora - new Date(ultimo).getTime()) / 86_400_000) : null;
  const atrasado = temCarteira && (dias === null || dias > 30);

  return (
    <Cartao titulo="Backup e outros aparelhos">
      <p className="text-sm text-texto-2">
        A carteira fica salva só neste navegador. Se limpar os dados do navegador ou trocar de aparelho, ela some. Guarde um backup ou leve a
        carteira para o celular por um link.
      </p>
      <p className={`mt-2 text-sm ${atrasado ? "font-medium text-aviso-texto" : "text-texto-2"}`}>
        {atrasado && "⚠ "}Último backup: {tempoDesde(ultimo, agora)}
        {atrasado && (dias === null ? ". Faça um agora." : ". Que tal fazer outro?")}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={gerarLink} className="botao" disabled={!temCarteira}>
          Levar para o celular
        </button>
        <button type="button" onClick={baixar} className="botao-sec" disabled={!temCarteira}>
          Baixar backup
        </button>
        <label className="botao-sec cursor-pointer">
          Restaurar backup
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void abrirArquivo(f);
            }}
          />
        </label>
      </div>
      {mensagem && (
        <p role="status" className={`mt-3 text-sm ${mensagem.tom === "bom" ? "text-bom" : "text-ruim"}`}>
          {mensagem.texto}
        </p>
      )}
      {link && (
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Link para abrir a carteira em outro aparelho"
          className="campo mt-3 font-mono text-xs"
        />
      )}
      <p className="mt-3 text-xs text-texto-2">
        O link leva a carteira dentro dele: quem tiver o link vê seus fundos e quantidades. Mande só para você mesmo.
      </p>
    </Cartao>
  );
}

/** Quando a página abre com "#importar=…", pergunta se quer trazer a carteira do link. */
export function ImportarDoLink() {
  const [pedido, setPedido] = useState<ReturnType<typeof decodificarLink> | null>(null);

  useEffect(() => {
    // Lê o link ao abrir a página e também quando o link muda com a página já aberta
    const ler = () => {
      const m = location.hash.match(/^#importar=(.*)$/);
      if (m) setPedido(decodificarLink(m[1]));
    };
    ler();
    window.addEventListener("hashchange", ler);
    return () => window.removeEventListener("hashchange", ler);
  }, []);

  if (!pedido) return null;
  const fechar = () => {
    history.replaceState(null, "", location.pathname + location.search);
    setPedido(null);
  };
  if (!pedido.ok)
    return (
      <div role="alert" className="rounded-xl border border-ruim bg-superficie p-5 text-sm">
        <p className="font-semibold text-ruim">Não foi possível ler a carteira do link.</p>
        <p className="mt-1">{pedido.erro}</p>
        <button type="button" onClick={fechar} className="botao-sec mt-3">
          Fechar
        </button>
      </div>
    );

  const atual = lerSalvo<unknown[]>(CHAVES.carteira)?.length ?? 0;
  const { backup } = pedido;
  return (
    <div role="dialog" aria-labelledby="titulo-importar" className="rounded-xl border-2 border-serie bg-superficie p-5">
      <h2 id="titulo-importar" className="text-lg font-semibold">
        Trazer a carteira do link?
      </h2>
      <p className="mt-1 text-sm text-texto-2">
        {fundosDoBackup(backup).length} fundos: {fundosDoBackup(backup).map((p) => `${p.ticker} (${p.cotas})`).join(", ")}.
        {backup.plano && " Inclui a sua meta de renda."}
      </p>
      {atual > 0 && (
        <p className="mt-2 text-sm font-medium text-aviso-texto">⚠ Este aparelho já tem {atual === 1 ? "1 fundo" : `${atual} fundos`} na carteira, que {atual === 1 ? "será substituído" : "serão substituídos"}.</p>
      )}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          className="botao"
          onClick={() => {
            marcarBackup();
            restaurar(backup);
          }}
        >
          Trazer a carteira
        </button>
        <button type="button" className="botao-sec" onClick={fechar}>
          Agora não
        </button>
      </div>
    </div>
  );
}
