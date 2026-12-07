import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  createAccessUser,
  resetAccessPassword,
  updateAccessUser,
  type accessProfiles,
  type accessUsers,
} from "./access.functions";
import { AccessDialog, ErrorList, useAccessRefresh } from "./access-ui";
import { issueMap, passwordResetSchema, userCreateSchema, userUpdateSchema } from "./validation";
export type AccessUser = Awaited<ReturnType<typeof accessUsers>>[number];
export type AccessProfile = Awaited<ReturnType<typeof accessProfiles>>["profiles"][number];
function Field({
  id,
  label,
  error,
  wide,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`field ${wide ? "catalog-field-wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p className="catalog-field-error">{error}</p>}
    </div>
  );
}
function Footer({ busy, onClose, label }: { busy: boolean; onClose: () => void; label: string }) {
  return (
    <>
      <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
        Cancelar
      </Button>
      <Button type="submit" disabled={busy}>
        {busy && <LoaderCircle className="animate-spin" />}
        {label}
      </Button>
    </>
  );
}
export function UserEditor({
  companyId,
  user,
  profiles,
  onClose,
}: {
  companyId: string;
  user: AccessUser | null;
  profiles: readonly AccessProfile[];
  onClose: () => void;
}) {
  const refresh = useAccessRefresh(companyId);
  const [nome, setNome] = useState(user?.nome ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [mustChange, setMustChange] = useState(true);
  const [perfil, setPerfil] = useState(user?.perfil_id ?? "");
  const [status, setStatus] = useState<string>(user?.status ?? "ativo");
  const [observacoes, setObservacoes] = useState(user?.observacoes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useServerFn(createAccessUser);
  const update = useServerFn(updateAccessUser);
  const done = async (message: string) => {
    await refresh();
    toast.success(message);
    onClose();
  };
  const creating = useMutation({
    mutationFn: create,
    onSuccess: () => done("Usuário cadastrado."),
    onError: (error) => setErrors({ form: error.message }),
  });
  const updating = useMutation({
    mutationFn: update,
    onSuccess: async (result) => {
      await done("Usuário salvo.");
      if (result.warning) toast.warning(result.warning);
    },
    onError: (error) => setErrors({ form: error.message }),
  });
  const busy = creating.isPending || updating.isPending;
  const self = user?.proprio === true;
  function submit() {
    const base = { companyId, nome, username, email, perfil_id: perfil, status, observacoes };
    if (user) {
      const parsed = userUpdateSchema.safeParse({ ...base, roleId: user.role_id });
      if (!parsed.success) return setErrors(issueMap(parsed.error.issues));
      setErrors({});
      return updating.mutate({ data: parsed.data });
    }
    const parsed = userCreateSchema.safeParse({
      ...base,
      password,
      confirmation,
      trocar_senha: mustChange,
    });
    if (!parsed.success) return setErrors(issueMap(parsed.error.issues));
    setErrors({});
    creating.mutate({ data: parsed.data });
  }
  return (
    <AccessDialog
      title={user ? "Editar usuário" : "Novo usuário"}
      description={
        user
          ? "Dados cadastrais, perfil de acesso e situação do usuário."
          : "O usuário entra com o e-mail e a senha inicial informados aqui."
      }
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={<Footer busy={busy} onClose={onClose} label={user ? "Salvar" : "Cadastrar"} />}
    >
      <section className="catalog-form-section">
        <h2>Dados cadastrais</h2>
        <div className="form-grid">
          <Field id="user-nome" label="Nome completo" error={errors["nome"]}>
            <input
              id="user-nome"
              value={nome}
              maxLength={120}
              disabled={busy}
              aria-invalid={Boolean(errors["nome"])}
              onChange={(e) => setNome(e.target.value)}
            />
          </Field>
          <Field id="user-username" label="Nome de usuário" error={errors["username"]}>
            <input
              id="user-username"
              value={username}
              maxLength={30}
              autoCapitalize="none"
              autoComplete="off"
              disabled={busy}
              aria-invalid={Boolean(errors["username"])}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
            />
          </Field>
          <Field id="user-email" label="E-mail" error={errors["email"]} wide>
            <input
              id="user-email"
              type="email"
              value={email}
              autoComplete="off"
              disabled={busy || self}
              aria-invalid={Boolean(errors["email"])}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          {!user && (
            <>
              <Field id="user-password" label="Senha inicial" error={errors["password"]}>
                <input
                  id="user-password"
                  type="password"
                  value={password}
                  autoComplete="new-password"
                  disabled={busy}
                  aria-invalid={Boolean(errors["password"])}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <Field
                id="user-confirmation"
                label="Confirmação de senha"
                error={errors["confirmation"]}
              >
                <input
                  id="user-confirmation"
                  type="password"
                  value={confirmation}
                  autoComplete="new-password"
                  disabled={busy}
                  aria-invalid={Boolean(errors["confirmation"])}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              </Field>
              <label className="access-check catalog-field-wide">
                <input
                  type="checkbox"
                  checked={mustChange}
                  disabled={busy}
                  onChange={(e) => setMustChange(e.target.checked)}
                />
                <span>Exigir troca da senha no primeiro acesso</span>
              </label>
            </>
          )}
        </div>
      </section>
      <section className="catalog-form-section">
        <h2>Acesso</h2>
        <div className="form-grid">
          <Field id="user-perfil" label="Perfil de acesso" error={errors["perfil_id"]}>
            <select
              id="user-perfil"
              value={perfil}
              disabled={busy || self}
              aria-invalid={Boolean(errors["perfil_id"])}
              onChange={(e) => setPerfil(e.target.value)}
            >
              <option value="">Selecione</option>
              {profiles
                .filter((item) => item.status === "ativo" || item.id === user?.perfil_id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                    {item.status === "ativo" ? "" : " (inativo)"}
                  </option>
                ))}
            </select>
          </Field>
          <Field id="user-status" label="Status">
            <select
              id="user-status"
              value={status}
              disabled={busy || self}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="ativo">Ativo</option>
              <option value="inativo">Inativo (acesso bloqueado)</option>
            </select>
          </Field>
          <Field
            id="user-observacoes"
            label="Observações (opcional)"
            error={errors["observacoes"]}
            wide
          >
            <textarea
              id="user-observacoes"
              rows={2}
              maxLength={500}
              value={observacoes}
              disabled={busy}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </Field>
        </div>
        {self && (
          <p className="access-hint">
            Você não pode alterar o próprio perfil, status ou e-mail por esta tela.
          </p>
        )}
        <ErrorList errors={errors["form"] ? { form: errors["form"] } : {}} />
      </section>
    </AccessDialog>
  );
}
export function PasswordReset({
  companyId,
  user,
  onClose,
}: {
  companyId: string;
  user: AccessUser;
  onClose: () => void;
}) {
  const refresh = useAccessRefresh(companyId);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [mustChange, setMustChange] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const reset = useServerFn(resetAccessPassword);
  const saving = useMutation({
    mutationFn: reset,
    onSuccess: async () => {
      await refresh();
      toast.success("Senha redefinida.");
      onClose();
    },
    onError: (error) => setErrors({ form: error.message }),
  });
  const busy = saving.isPending;
  function submit() {
    const parsed = passwordResetSchema.safeParse({
      companyId,
      roleId: user.role_id,
      password,
      confirmation,
      trocar_senha: mustChange,
    });
    if (!parsed.success) return setErrors(issueMap(parsed.error.issues));
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <AccessDialog
      title="Redefinir senha"
      description={`Nova senha de acesso para ${user.nome || user.email}.`}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={<Footer busy={busy} onClose={onClose} label="Redefinir senha" />}
    >
      <section className="catalog-form-section">
        <div className="form-grid">
          <Field id="reset-password" label="Nova senha" error={errors["password"]}>
            <input
              id="reset-password"
              type="password"
              value={password}
              autoComplete="new-password"
              disabled={busy}
              aria-invalid={Boolean(errors["password"])}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field id="reset-confirmation" label="Confirmação de senha" error={errors["confirmation"]}>
            <input
              id="reset-confirmation"
              type="password"
              value={confirmation}
              autoComplete="new-password"
              disabled={busy}
              aria-invalid={Boolean(errors["confirmation"])}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </Field>
          <label className="access-check catalog-field-wide">
            <input
              type="checkbox"
              checked={mustChange}
              disabled={busy}
              onChange={(e) => setMustChange(e.target.checked)}
            />
            <span>Exigir troca da senha no próximo acesso</span>
          </label>
        </div>
        <ErrorList errors={errors["form"] ? { form: errors["form"] } : {}} />
      </section>
    </AccessDialog>
  );
}
