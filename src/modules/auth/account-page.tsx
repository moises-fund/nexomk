import { useState, type FormEvent } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { foundationOptions } from "@/modules/foundation/queries";
import { passwordHint, passwordIssue } from "@/modules/settings/config";
import { PreferencesForm } from "@/modules/settings/preferences-form";
import { Button } from "@/components/ui/button";
import { Save, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
export function AccountPage() {
  const { data } = useSuspenseQuery(foundationOptions());
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const result = await supabase
      .from("profiles")
      .update({ display_name: String(form.get("name") ?? "") })
      .eq("id", data.userId)
      .select("id")
      .single();
    if (result.error) setError("Não foi possível salvar o perfil.");
    else {
      await queryClient.invalidateQueries({ queryKey: ["foundation"] });
      toast.success("Perfil atualizado.");
    }
    setBusy(false);
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const element = event.currentTarget;
    const form = new FormData(element);
    const password = String(form.get("new_password") ?? "");
    // The company's password policy is applied on top of the base rule.
    const issue = passwordIssue(data.settings.empresa, password);
    if (issue) {
      setError(issue);
      return;
    }
    if (password !== form.get("confirmation")) {
      setError("As senhas não coincidem.");
      return;
    }
    setBusy(true);
    const result = await supabase.auth.updateUser({
      password,
      current_password: String(form.get("current_password") ?? ""),
    });
    if (result.error) setError("Não foi possível alterar a senha. Confira a senha atual.");
    else {
      toast.success("Senha alterada.");
      element.reset();
    }
    setBusy(false);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Minha conta</h1>
          <p>Seus dados pessoais e sua segurança.</p>
        </div>
      </div>
      <form onSubmit={saveProfile} className="form-section">
        <h2>Dados do perfil</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="profile-name">Nome completo</label>
            <input
              name="name"
              id="profile-name"
              defaultValue={data.profile.display_name}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="profile-email">E-mail</label>
            <input id="profile-email" value={data.email} disabled />
          </div>
        </div>
        <div className="form-actions">
          <Button disabled={busy}>
            <Save />
            Salvar perfil
          </Button>
        </div>
      </form>
      <PreferencesForm />
      <form onSubmit={changePassword} className="form-section">
        <h2>Alterar senha</h2>
        <p className="settings-note">{passwordHint(data.settings.empresa)}</p>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="current_password">Senha atual</label>
            <input
              id="current_password"
              name="current_password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <div />
          <div className="field">
            <label htmlFor="new_password">Nova senha</label>
            <input
              id="new_password"
              name="new_password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
            />
          </div>
          <div className="field">
            <label htmlFor="confirmation">Confirme a nova senha</label>
            <input
              id="confirmation"
              name="confirmation"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
            />
          </div>
        </div>
        <div className="form-actions">
          <Button disabled={busy}>
            <LockKeyhole />
            Alterar senha
          </Button>
        </div>
      </form>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
