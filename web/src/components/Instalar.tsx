"use client";

// Site como app: registra o service worker (abre sem internet), avisa quando está offline
// e mostra como instalar na tela inicial (Android: botão; iPhone: instruções do Safari).
import { useEffect, useState, useSyncExternalStore } from "react";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Registra o service worker. Só no site publicado: em desenvolvimento ele atrapalharia as mudanças. */
export function RegistrarApp() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).catch(() => undefined);
  }, []);
  return null;
}

function assinarConexao(avisar: () => void) {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
}

export function AvisoSemInternet() {
  const online = useSyncExternalStore(
    assinarConexao,
    () => navigator.onLine,
    () => true,
  );
  if (online) return null;
  return (
    <div role="status" className="sticky top-0 z-40 bg-aviso-fundo px-4 pt-[env(safe-area-inset-top)] text-center text-xs font-medium text-aviso-texto">
      <p className="py-1.5">Sem internet: mostrando os últimos dados salvos neste aparelho.</p>
    </div>
  );
}

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

function assinarModo(avisar: () => void) {
  const m = matchMedia("(display-mode: standalone)");
  m.addEventListener("change", avisar);
  return () => m.removeEventListener("change", avisar);
}
const estaInstalado = () => matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const ehIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Botão "Instalar o app". Some quando o site já está aberto como app. */
export function BotaoInstalar() {
  const instalado = useSyncExternalStore(assinarModo, estaInstalado, () => true);
  const iphone = useSyncExternalStore(
    () => () => undefined,
    ehIphone,
    () => false,
  );
  const [pedido, setPedido] = useState<EventoInstalar | null>(null);
  const [ajuda, setAjuda] = useState(false);

  useEffect(() => {
    const guardar = (e: Event) => {
      e.preventDefault(); // o Chrome mostraria a própria faixa; usamos o nosso botão
      setPedido(e as EventoInstalar);
    };
    window.addEventListener("beforeinstallprompt", guardar);
    return () => window.removeEventListener("beforeinstallprompt", guardar);
  }, []);

  if (instalado || (!pedido && !iphone)) return null;

  return (
    <div className="mt-3 rounded-2xl bg-serie/10 p-4">
      <p className="font-semibold">Instalar o app</p>
      <p className="mt-0.5 text-sm text-texto-2">Abra direto da tela inicial, em tela cheia, mesmo sem internet.</p>
      {pedido ? (
        <button
          type="button"
          className="botao mt-3 w-full"
          onClick={async () => {
            await pedido.prompt();
            await pedido.userChoice;
            setPedido(null);
          }}
        >
          Instalar
        </button>
      ) : (
        <>
          <button type="button" className="botao mt-3 w-full" onClick={() => setAjuda((a) => !a)} aria-expanded={ajuda}>
            Como instalar no iPhone
          </button>
          {ajuda && (
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
              <li>
                No Safari, toque em <span className="font-semibold">Compartilhar</span> (o quadrado com a seta para cima).
              </li>
              <li>
                Role e toque em <span className="font-semibold">Adicionar à Tela de Início</span>.
              </li>
              <li>
                Toque em <span className="font-semibold">Adicionar</span>. O ícone “FIIs” aparece na tela inicial.
              </li>
            </ol>
          )}
        </>
      )}
    </div>
  );
}
