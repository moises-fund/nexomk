import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { KeyRound, LogOut, ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/shared/brand";
import { supabase } from "@/integrations/supabase/client";
import { foundationOptions } from "@/modules/foundation/queries";
import { passwordHint, passwordIssue } from "@/modules/settings/config";
function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", search: { redirect: "/dashboard" }, replace: true });
  };
}
/**
 * Stops the workspace for a deactivated user and for a user who still has to replace the password
 * received from the administrator. The database refuses a deactivated user on its own; this only
 * explains it on screen.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { data } = useSuspenseQuery(foundationOptions());
  const queryClient = useQueryClient();
  const signature = JSON.stringify([data.access, data.mustChangePassword, data.permissions]);
  const previous = useRef(signature);
  useEffect(() => {
    if (previous.current === signature) return;
    previous.current = signature;
    // Permission revocation also drops protected cached results; the refreshed gate hides them.
    void queryClient.cancelQueries({ predicate: (q) => q.queryKey[0] !== "foundation" });
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "foundation" });
  }, [signature, queryClient]);
  if (data.access === "inativo") return <Blocked />;
  if (data.mustChangePassword) return <FirstAccess />;
  return <>{children}</>;
}
function Blocked() {
  const signOut = useSignOut();
  return (
    <main className="access-gate">
      <Brand />
      <div className="state-panel">
        <ShieldX size={30} />
        <h3>Acesso desativado</h3>
        <p>Seu usuário está inativo nesta empresa. Procure o administrador para reativá-lo.</p>
        <Button variant="outline" onClick={() => void signOut()}>
          <LogOut />
          Sair
        </Button>
      </div>
    </main>
  );
}
function FirstAccess() {
  const signOut = useSignOut();
  const policy = useSuspenseQuery(foundationOptions()).data.settings.empresa;
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("new_password") ?? "");
    const current = String(form.get("current_password") ?? "");
    const issue = passwordIssue(policy, password);
    if (issue) return setError(issue);
    if (password !== form.get("confirmation")) return setError("As senhas não coincidem.");
    if (password === current) return setError("A nova senha deve ser diferente da atual.");
    setBusy(true);
    const changed = await supabase.auth.updateUser({ password, current_password: current });
    if (changed.error) {
      setBusy(false);
      return setError("Não foi possível alterar a senha. Confira a senha atual e tente outra.");
    }
    const cleared = await supabase.rpc("password_changed");
    if (cleared.error) setError("Senha alterada, mas não foi possível liberar o acesso.");
    await queryClient.invalidateQueries({ queryKey: ["foundation"] });
    setBusy(false);
  }
  return (
    <main className="access-gate">
      <Brand />
      <form onSubmit={submit} className="form-section access-gate-form">
        <h2>Defina uma nova senha</h2>
        <p>
          Por segurança, troque a senha recebida do administrador antes de continuar.{" "}
          {passwordHint(policy)}
        </p>
        <div className="field">
          <label htmlFor="first-current">Senha atual</label>
          <input
            id="first-current"
            name="current_password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        <div className="field">
          <label htmlFor="first-new">Nova senha</label>
          <input
            id="first-new"
            name="new_password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
          />
        </div>
        <div className="field">
          <label htmlFor="first-confirmation">Confirme a nova senha</label>
          <input
            id="first-confirmation"
            name="confirmation"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
          />
        </div>
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Button type="button" variant="outline" disabled={busy} onClick={() => void signOut()}>
            <LogOut />
            Sair
          </Button>
          <Button disabled={busy}>
            <KeyRound />
            Salvar nova senha
          </Button>
        </div>
      </form>
    </main>
  );
}
