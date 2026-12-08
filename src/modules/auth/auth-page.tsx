import { useState, useEffect, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/shared/brand";
import {
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  Package,
  Wallet,
  ShoppingBag,
  LoaderCircle,
} from "lucide-react";
import { safeRedirect } from "@/modules/foundation/navigation";
import { passwordSchema } from "@/modules/foundation/validation";
export function AuthPage({
  redirect = "/dashboard",
  recovery = false,
}: {
  redirect?: string;
  recovery?: boolean;
}) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "forgot" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [show, setShow] = useState(false);
  const [recoveryReady, setRecoveryReady] = useState(false);
  useEffect(() => {
    let live = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (recovery) {
      setRecoveryReady(hash.get("type") === "recovery");
      return;
    }
    void supabase.auth.getUser().then(({ data }) => {
      if (live && data.user) void navigate({ to: safeRedirect(redirect) });
    });
    return () => {
      live = false;
    };
  }, [navigate, redirect, recovery]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") ?? "");
    const password = String(values.get("password") ?? "");
    try {
      if (recovery) {
        if (!recoveryReady)
          throw new Error("Abra esta página pelo link de recuperação enviado ao seu e-mail.");
        const checked = passwordSchema.safeParse(password);
        if (!checked.success) throw new Error(checked.error.issues[0]?.message);
        if (password !== values.get("confirmation")) throw new Error("As senhas não coincidem.");
        const result = await supabase.auth.updateUser({ password });
        if (result.error)
          throw new Error("Não foi possível alterar a senha. Solicite um novo link.");
        setMessage("Senha alterada com sucesso. Você já pode acessar sua conta.");
      } else if (mode === "forgot") {
        const result = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (result.error)
          throw new Error("Não foi possível enviar o e-mail. Tente novamente em alguns minutos.");
        setMessage(
          "Se este e-mail estiver cadastrado, você receberá um link para redefinir sua senha.",
        );
      } else if (mode === "signup") {
        const checked = passwordSchema.safeParse(password);
        if (!checked.success) throw new Error(checked.error.issues[0]?.message);
        const result = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { name: String(values.get("name") ?? "") },
          },
        });
        if (result.error)
          throw new Error("Não foi possível criar a conta. Confira os dados e tente novamente.");
        setMessage("Confira seu e-mail e confirme o cadastro para acessar o Nexo MK.");
      } else {
        const result = await supabase.auth.signInWithPassword({ email, password });
        if (result.error)
          throw new Error(result.error.code === "user_banned"
            ? "Seu acesso está desativado. Procure o administrador."
            : "E-mail ou senha inválidos, ou e-mail ainda não confirmado.");
        await navigate({ to: safeRedirect(redirect) });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      setBusy(false);
    }
  }
  async function social(provider: "google" | "lovable") {
    setBusy(true);
    setError("");
    sessionStorage.setItem("nexo-next", safeRedirect(redirect));
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw result.error;
      if (!result.redirected) await navigate({ to: safeRedirect(redirect) });
    } catch {
      setError("Não foi possível entrar. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  const heading = recovery
    ? "Crie uma nova senha"
    : mode === "forgot"
      ? "Recupere seu acesso"
      : mode === "signup"
        ? "Crie sua conta"
        : "Bem-vindo de volta";
  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <Brand />
        <div className="auth-aside-center">
          <h1>
            Conecte cada parte
            <br />
            da sua empresa.
          </h1>
          <p>Uma gestão organizada começa com uma visão integrada do seu negócio.</p>
          <div className="auth-art" aria-hidden="true">
            <div className="auth-art-item">
              <ShoppingBag size={30} />
            </div>
            <div className="auth-art-line" />
            <div className="auth-art-item">
              <Package size={30} />
            </div>
            <div className="auth-art-line" />
            <div className="auth-art-item">
              <Wallet size={30} />
            </div>
          </div>
        </div>
        <footer>Nexo MK · Gestão empresarial</footer>
      </aside>
      <main className="auth-main">
        <div className="auth-form">
          <div className="auth-mobile-brand">
            <Brand />
          </div>
          <h2>{heading}</h2>
          <p>
            {recovery
              ? "Defina uma senha segura para sua conta."
              : mode === "forgot"
                ? "Informe seu e-mail para receber um link de recuperação."
                : mode === "signup"
                  ? "Seu primeiro passo para uma gestão conectada."
                  : "Entre na sua conta para acessar seu espaço de trabalho."}
          </p>
          <form onSubmit={submit}>
            {mode === "signup" && !recovery && (
              <div className="field">
                <label htmlFor="name">Nome completo</label>
                <input id="name" name="name" required autoComplete="name" placeholder="Seu nome" />
              </div>
            )}
            {!recovery && (
              <div className="field">
                <label htmlFor="email">E-mail</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="voce@empresa.com.br"
                />
              </div>
            )}
            {(mode !== "forgot" || recovery) && (
              <div className="field">
                <div className="password-label">
                  <label htmlFor="password">{recovery ? "Nova senha" : "Senha"}</label>
                  {mode === "login" && !recovery && (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => {
                        setMode("forgot");
                        setError("");
                        setMessage("");
                      }}
                    >
                      Esqueceu a senha?
                    </Button>
                  )}
                </div>
                <div className="password-input">
                  <input
                    id="password"
                    name="password"
                    type={show ? "text" : "password"}
                    autoComplete={
                      mode === "login" && !recovery ? "current-password" : "new-password"
                    }
                    required
                    minLength={mode === "signup" || recovery ? 8 : 1}
                    placeholder="Sua senha"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title={show ? "Ocultar senha" : "Mostrar senha"}
                    aria-label={show ? "Ocultar senha" : "Mostrar senha"}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                  </Button>
                </div>
              </div>
            )}
            {recovery && (
              <div className="field">
                <label htmlFor="confirmation">Confirme a nova senha</label>
                <input
                  id="confirmation"
                  name="confirmation"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>
            )}
            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="success-message" role="status">
                {message}
              </p>
            )}
            <Button className="auth-submit" disabled={busy || (recovery && !recoveryReady)}>
              {busy ? <LoaderCircle className="animate-spin" /> : null}
              {recovery
                ? "Salvar nova senha"
                : mode === "forgot"
                  ? "Enviar link de recuperação"
                  : mode === "signup"
                    ? "Criar conta"
                    : "Entrar na conta"}
              {!busy && <ArrowRight />}
            </Button>
          </form>
          {!recovery && mode === "login" && (
            <>
              <div className="auth-separator">ou continue com</div>
              <div className="social-buttons">
                <Button variant="outline" disabled={busy} onClick={() => social("google")}>
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-.73 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  Continuar com Google
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => social("lovable")}>
                  <LovableMark />
                  Continuar com Lovable
                </Button>
              </div>
            </>
          )}
          <div className="auth-switch">
            {recovery ? (
              <Button variant="link" onClick={() => navigate({ to: "/dashboard" })}>
                Acessar minha conta
              </Button>
            ) : (
              <>
                {mode === "login" ? "Ainda não tem uma conta?" : ""}
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => {
                    setMode(mode === "login" ? "signup" : "login");
                    setError("");
                    setMessage("");
                  }}
                >
                  {mode === "login" ? "Criar conta" : "Voltar para o login"}
                </Button>
              </>
            )}
          </div>
          <div className="auth-security">
            <LockKeyhole size={13} />
            Acesso seguro · Nexo MK
          </div>
        </div>
      </main>
    </div>
  );
}
