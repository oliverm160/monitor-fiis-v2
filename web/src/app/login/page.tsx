"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { supabase, useSessao } from "@/lib/dados";

export default function Login() {
  const sessao = useSessao();
  const router = useRouter();
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (sessao) router.replace("/");
  }, [sessao, router]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setMsg(null);
    const sb = supabase();
    const { error } =
      modo === "entrar"
        ? await sb.auth.signInWithPassword({ email, password: senha })
        : await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/` } });
    setEnviando(false);
    if (error) {
      setMsg({ tipo: "erro", texto: traduzir(error.message) });
    } else if (modo === "criar") {
      setMsg({ tipo: "ok", texto: "Conta criada. Confira seu e-mail para confirmar e depois entre." });
      setModo("entrar");
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <span aria-hidden className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-lg bg-serie font-semibold text-white">F</span>
          <h1 className="text-xl font-semibold tracking-tight">Monitor de FIIs</h1>
          <p className="mt-1 text-sm text-texto-2">Sua carteira, proventos e oportunidades em um só lugar.</p>
        </div>
        <form onSubmit={enviar} className="space-y-4 rounded-xl border border-borda bg-superficie p-6">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">E-mail</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="campo" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Senha</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete={modo === "entrar" ? "current-password" : "new-password"}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className="campo"
            />
          </label>
          {msg && <p className={`text-sm ${msg.tipo === "erro" ? "text-ruim" : "text-bom"}`}>{msg.texto}</p>}
          <button disabled={enviando} className="botao w-full">
            {enviando ? "Aguarde…" : modo === "entrar" ? "Entrar" : "Criar conta"}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-texto-2">
          {modo === "entrar" ? "Primeiro acesso? " : "Já tem conta? "}
          <button onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")} className="font-medium text-serie hover:underline">
            {modo === "entrar" ? "Criar conta" : "Entrar"}
          </button>
        </p>
      </div>
    </main>
  );
}

function traduzir(m: string): string {
  if (/invalid login/i.test(m)) return "E-mail ou senha incorretos.";
  if (/email not confirmed/i.test(m)) return "Confirme seu e-mail antes de entrar.";
  if (/signups not allowed/i.test(m)) return "Novos cadastros estão desativados.";
  if (/already registered/i.test(m)) return "Este e-mail já tem conta. Use Entrar.";
  return m;
}
