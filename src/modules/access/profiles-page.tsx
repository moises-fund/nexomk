import { Fragment, useState } from "react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, LoaderCircle, Pencil, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { can, type Permission } from "@/modules/foundation/navigation";
import { saveAccessProfile } from "./access.functions";
import {
  AccessDialog,
  AccessGate,
  ActiveTag,
  ErrorList,
  PermissionMatrix,
  heldIds,
  useAccessRefresh,
  type AccessScope,
} from "./access-ui";
import { actionLabel, moduleGroups, sortedActions, type CatalogItem } from "./catalog";
import { profilesOptions } from "./queries";
import type { AccessProfile } from "./user-dialogs";
import { issueMap, profileSchema } from "./validation";
type Draft = { id: string | null; nome: string; descricao: string; status: string; ids: string[] };
export function ProfilesPage() {
  return (
    <AccessGate module="perfis">
      {(scope) => <Profiles key={scope.companyId} {...scope} />}
    </AccessGate>
  );
}
function Profiles({ companyId, permissions }: AccessScope) {
  const { data } = useSuspenseQuery(profilesOptions(companyId));
  const [draft, setDraft] = useState<Draft | null>(null);
  const canCreate = can(permissions, "perfis", "criar");
  const canEdit = can(permissions, "perfis", "editar");
  const open = (profile: AccessProfile, copy: boolean) =>
    setDraft({
      id: copy ? null : profile.id,
      nome: copy ? `Cópia de ${profile.nome}`.slice(0, 60) : profile.nome,
      descricao: profile.descricao,
      status: copy ? "ativo" : profile.status,
      ids: profile.permissoes,
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Administração</div>
          <h1>Perfis de acesso</h1>
          <p>Conjuntos de permissões atribuídos aos usuários da empresa.</p>
        </div>
        {canCreate && (
          <Button
            onClick={() => setDraft({ id: null, nome: "", descricao: "", status: "ativo", ids: [] })}
          >
            <Plus />
            Novo perfil
          </Button>
        )}
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Perfil</th>
              <th>Descrição</th>
              <th>Usuários</th>
              <th>Permissões</th>
              <th>Status</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.profiles.map((profile) => (
              <tr key={profile.id}>
                <td>{profile.nome}</td>
                <td>{profile.descricao || "—"}</td>
                <td>{profile.usuarios}</td>
                <td>
                  {profile.permissoes.length} de {data.catalog.length}
                </td>
                <td>
                  <ActiveTag status={profile.status} />
                </td>
                <td>
                  <span className="catalog-row-actions">
                    <Button
                      size="icon"
                      variant="ghost"
                      title={canEdit ? "Editar e configurar permissões" : "Ver permissões"}
                      aria-label={`${canEdit ? "Editar" : "Ver permissões de"} ${profile.nome}`}
                      onClick={() => open(profile, false)}
                    >
                      {canEdit ? <Pencil /> : <ShieldCheck />}
                    </Button>
                    {canCreate && (
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Duplicar"
                        aria-label={`Duplicar ${profile.nome}`}
                        onClick={() => open(profile, true)}
                      >
                        <Copy />
                      </Button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-footer">{data.profiles.length} perfis</div>
      {draft && (
        <ProfileEditor
          key={draft.id ?? `novo-${draft.nome}`}
          companyId={companyId}
          permissions={permissions}
          catalog={data.catalog}
          draft={draft}
          onClose={() => setDraft(null)}
        />
      )}
    </>
  );
}
function ProfileEditor({
  companyId,
  permissions,
  catalog,
  draft,
  onClose,
}: {
  companyId: string;
  permissions: readonly Permission[];
  catalog: readonly CatalogItem[];
  draft: Draft;
  onClose: () => void;
}) {
  const refresh = useAccessRefresh(companyId);
  const [nome, setNome] = useState(draft.nome);
  const [descricao, setDescricao] = useState(draft.descricao);
  const [status, setStatus] = useState(draft.status);
  const [selected, setSelected] = useState(() => new Set(draft.ids));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const canSave = can(permissions, "perfis", draft.id ? "editar" : "criar");
  const canPermissions = canSave && can(permissions, "permissoes", "editar");
  const save = useServerFn(saveAccessProfile);
  const saving = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await refresh();
      toast.success("Perfil salvo.");
      onClose();
    },
    onError: (error) => setErrors({ form: error.message }),
  });
  const busy = saving.isPending;
  function submit() {
    if (!canSave) return;
    const parsed = profileSchema.safeParse({
      companyId,
      id: draft.id,
      nome,
      descricao,
      status,
      permissoes: [...selected],
    });
    if (!parsed.success) return setErrors(issueMap(parsed.error.issues));
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  return (
    <AccessDialog
      title={draft.id ? (canSave ? "Editar perfil" : "Permissões do perfil") : "Novo perfil"}
      description="As alterações valem na hora para todos os usuários vinculados ao perfil."
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            {canSave ? "Cancelar" : "Fechar"}
          </Button>
          {canSave && (
            <Button type="submit" disabled={busy}>
              {busy && <LoaderCircle className="animate-spin" />}
              Salvar
            </Button>
          )}
        </>
      }
    >
      <section className="catalog-form-section">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="profile-nome">Nome do perfil</label>
            <input
              id="profile-nome"
              value={nome}
              maxLength={60}
              disabled={busy || !canSave}
              aria-invalid={Boolean(errors["nome"])}
              onChange={(e) => setNome(e.target.value)}
            />
            {errors["nome"] && <p className="catalog-field-error">{errors["nome"]}</p>}
          </div>
          <div className="field">
            <label htmlFor="profile-status">Status</label>
            <select
              id="profile-status"
              value={status}
              disabled={busy || !canSave}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="ativo">Ativo</option>
              <option value="inativo">Inativo</option>
            </select>
          </div>
          <div className="field catalog-field-wide">
            <label htmlFor="profile-descricao">Descrição (opcional)</label>
            <textarea
              id="profile-descricao"
              rows={2}
              maxLength={300}
              value={descricao}
              disabled={busy || !canSave}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </div>
        </div>
      </section>
      <section className="catalog-form-section">
        <h2>
          Permissões ({selected.size} de {catalog.length})
        </h2>
        {canSave && !canPermissions && (
          <p className="access-hint">Você não tem permissão para alterar as permissões do perfil.</p>
        )}
        <PermissionMatrix
          catalog={catalog}
          selected={selected}
          allowed={heldIds(permissions, catalog)}
          onChange={canPermissions ? setSelected : undefined}
          disabled={busy}
        />
        <ErrorList errors={errors["form"] ? { form: errors["form"] } : {}} />
      </section>
    </AccessDialog>
  );
}
/** Read-only overview: every permission against every profile. */
export function PermissionsPage() {
  return (
    <AccessGate module="permissoes">
      {(scope) => <Overview key={scope.companyId} {...scope} />}
    </AccessGate>
  );
}
function Overview({ companyId }: AccessScope) {
  const { data } = useSuspenseQuery(profilesOptions(companyId));
  const sets = data.profiles.map((profile) => ({ ...profile, set: new Set(profile.permissoes) }));
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Administração</div>
          <h1>Permissões</h1>
          <p>
            O que cada perfil pode fazer em cada módulo. Para alterar, edite o perfil ou as
            permissões individuais do usuário.
          </p>
        </div>
      </div>
      <div className="data-table-wrap">
        <table className="data-table access-overview">
          <thead>
            <tr>
              <th>Módulo e ação</th>
              {sets.map((profile) => (
                <th key={profile.id}>
                  {profile.nome}
                  {profile.status === "ativo" ? "" : " (inativo)"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {moduleGroups.flatMap((group) =>
              group.modules.map((module) => {
                const items = sortedActions(data.catalog.filter((i) => i.modulo === module.key));
                if (!items.length) return null;
                return (
                  <Fragment key={module.key}>
                    <tr className="access-overview-module">
                      <th colSpan={sets.length + 1} scope="colgroup">
                        {group.label} · {module.title}
                      </th>
                    </tr>
                    {items.map((item) => (
                      <tr key={item.id}>
                        <td>{actionLabel(item.modulo, item.acao)}</td>
                        {sets.map((profile) => (
                          <td key={profile.id}>
                            {profile.set.has(item.id) ? (
                              <Check size={15} aria-label="Permitido" />
                            ) : (
                              <span aria-label="Não permitido">—</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                );
              }),
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
