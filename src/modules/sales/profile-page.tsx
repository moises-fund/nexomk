import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Download, LockKeyhole, LogOut, Monitor } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { can } from "@/modules/foundation/navigation";
import { passwordHint, passwordIssue } from "@/modules/settings/config";
import { APP_VERSION } from "./config";
import { homeOptions } from "./queries";
import { useInstallPrompt, useSalesCompany, useSalesSignOut } from "./sales-ui";
export function SalesProfilePage() {
  const { companyId, foundation } = useSalesCompany();
  const { data: home } = useSuspenseQuery(homeOptions(companyId));
  const signOut = useSalesSignOut();
  const install = useInstallPrompt();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const policy = foundation.settings.empresa;
  const standalone =
    typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches;
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const element = event.currentTarget;
    const form = new FormData(element);
    const password = String(form.get("new_password") ?? "");
    // Same rule as the ERP account screen: the company's password policy on top of the base one.
    const issue = passwordIssue(policy, password);
    if (issue) return setError(issue);
    if (password !== form.get("confirmation")) return setError("As senhas não coincidem.");
    setBusy(true);
    const result = await supabase.auth.updateUser({
      password,
      current_password: String(form.get("current_password") ?? ""),
    });
    setBusy(false);
    if (result.error) return setError("Não foi possível alterar a senha. Confira a senha atual.");
    toast.success("Senha alterada.");
    element.reset();
  }
  return (
    <>
      <h1 className="sv-title">Perfil</h1>
      <section className="sv-card sv-facts">
        <div>
          <dt>Nome</dt>
          <dd>{home.vendedor || "—"}</dd>
        </div>
        <div>
          <dt>E-mail</dt>
          <dd>{foundation.email}</dd>
        </div>
        <div>
          <dt>Empresa</dt>
          <dd>{foundation.company?.nome_fantasia || foundation.company?.razao_social || "—"}</dd>
        </div>
        <div>
          <dt>Usuário (vendedor)</dt>
          <dd>{home.usuario ? `@${home.usuario}` : "—"}</dd>
        </div>
        <div>
          <dt>Perfil de acesso</dt>
          <dd>{foundation.roleName}</dd>
        </div>
        <div>
          <dt>Clientes</dt>
          <dd>
            {home.todos_clientes ? "Todos os clientes da empresa" : `${home.clientes} na carteira`}
          </dd>
        </div>
      </section>
      <form onSubmit={changePassword} className="sv-card sv-form">
        <h2>Alterar senha</h2>
        <small>{passwordHint(policy)}</small>
        <label>
          Senha atual
          <input name="current_password" type="password" autoComplete="current-password" required />
        </label>
        <label>
          Nova senha
          <input
            name="new_password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
          />
        </label>
        <label>
          Confirme a nova senha
          <input
            name="confirmation"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
          />
        </label>
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
        <Button disabled={busy}>
          <LockKeyhole />
          Alterar senha
        </Button>
      </form>
      {!standalone && (
        <section className="sv-card sv-form">
          <h2>Instalar no celular</h2>
          {install ? (
            <Button type="button" onClick={() => void install()}>
              <Download />
              Instalar aplicativo
            </Button>
          ) : (
            <small>
              No iPhone: toque em Compartilhar e depois em "Adicionar à Tela de Início". No Android:
              abra o menu do navegador e toque em "Instalar aplicativo" ou "Adicionar à tela
              inicial".
            </small>
          )}
        </section>
      )}
      <div className="sv-actions">
        {can(foundation.permissions, "dashboard") && (
          <Button asChild variant="outline">
            <Link to="/dashboard">
              <Monitor />
              Abrir o ERP
            </Link>
          </Button>
        )}
        <Button variant="outline" onClick={() => void signOut()}>
          <LogOut />
          Sair
        </Button>
      </div>
      <p className="sv-version">Nexo MK Vendas · versão {APP_VERSION}</p>
    </>
  );
}
