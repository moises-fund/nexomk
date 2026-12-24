import { useMemo, useState } from "react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, KeyRound, LoaderCircle, Pencil, Save, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { can } from "@/modules/foundation/navigation";
import { saveUserPermissions } from "./access.functions";
import {
  AccessGate,
  ActiveTag,
  ErrorList,
  PermissionMatrix,
  formatDateTime,
  heldIds,
  useAccessRefresh,
  type AccessScope,
} from "./access-ui";
import {
  actionLabel,
  auditAction,
  auditTable,
  effectiveIds,
  moduleTitle,
  overridesFromSelection,
} from "./catalog";
import { profilesOptions, userDetailOptions } from "./queries";
import { PasswordReset, UserEditor } from "./user-dialogs";
import { PortfolioSection } from "@/modules/sales/portfolio-section";
export function UserPage({ id }: { id: string }) {
  return (
    <AccessGate module="usuarios">
      {(scope) => <UserDetail key={`${scope.companyId}-${id}`} id={id} {...scope} />}
    </AccessGate>
  );
}
function UserDetail({ id, companyId, permissions }: AccessScope & { id: string }) {
  const { data: detail } = useSuspenseQuery(userDetailOptions(companyId, id));
  const { data: access } = useSuspenseQuery(profilesOptions(companyId));
  const refresh = useAccessRefresh(companyId);
  const user = detail.usuario;
  const profile = access.profiles.find((item) => item.id === user.perfil_id);
  const inherited = useMemo(
    () => new Set(profile?.status === "ativo" ? profile.permissoes : []),
    [profile],
  );
  const saved = useMemo(
    () => effectiveIds(inherited, detail.individuais),
    [inherited, detail.individuais],
  );
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [dialog, setDialog] = useState<"editar" | "senha" | null>(null);
  const [error, setError] = useState("");
  const current = selected ?? saved;
  const overrides = overridesFromSelection(inherited, current, access.catalog);
  const labels = new Map(access.catalog.map((item) => [item.id, item]));
  const canEdit = can(permissions, "usuarios", "editar");
  const canManage = can(permissions, "permissoes", "editar") && !user.proprio;
  const save = useServerFn(saveUserPermissions);
  const saving = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await refresh();
      setSelected(null);
      setError("");
      toast.success("Permissões salvas.");
    },
    onError: (failure) => setError(failure.message),
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <Link to="/usuarios" className="catalog-eyebrow access-back">
            <ArrowLeft size={12} />
            Usuários
          </Link>
          <h1>{user.nome || user.email}</h1>
          <p>
            {user.username ? `@${user.username} · ` : ""}
            {user.email}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            {!user.proprio && (
              <Button variant="outline" onClick={() => setDialog("senha")}>
                <KeyRound />
                Redefinir senha
              </Button>
            )}
            <Button onClick={() => setDialog("editar")}>
              <Pencil />
              Editar
            </Button>
          </div>
        )}
      </div>
      <section className="form-section" aria-labelledby="user-data">
        <h2 id="user-data">Dados cadastrais</h2>
        <dl className="access-facts">
          <div>
            <dt>Nome completo</dt>
            <dd>{user.nome || "—"}</dd>
          </div>
          <div>
            <dt>Nome de usuário</dt>
            <dd>{user.username || "—"}</dd>
          </div>
          <div>
            <dt>E-mail</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <ActiveTag status={user.status} />
            </dd>
          </div>
          <div>
            <dt>Último acesso</dt>
            <dd>{formatDateTime(user.ultimo_acesso)}</dd>
          </div>
          <div>
            <dt>Cadastrado em</dt>
            <dd>{formatDateTime(user.created_at)}</dd>
          </div>
          <div>
            <dt>Troca de senha</dt>
            <dd>{user.trocar_senha ? "Exigida no próximo acesso" : "Não exigida"}</dd>
          </div>
          <div className="access-facts-wide">
            <dt>Observações</dt>
            <dd>{user.observacoes || "—"}</dd>
          </div>
        </dl>
      </section>
      <section className="form-section" aria-labelledby="user-profile">
        <h2 id="user-profile">Perfil atribuído</h2>
        <p className="access-summary">
          <strong>{user.perfil_nome}</strong>
          {profile?.status === "inativo" ? " (perfil inativo: não concede permissões)" : ""}
          {" · "}
          {inherited.size} {inherited.size === 1 ? "permissão herdada" : "permissões herdadas"}
          {user.administrador ? " · administrador da empresa" : ""}
        </p>
      </section>
      <PortfolioSection companyId={companyId} roleId={user.role_id} canEdit={canEdit} />
      <section className="form-section" aria-labelledby="user-individual">
        <h2 id="user-individual">Permissões individuais</h2>
        {overrides.length ? (
          <ul className="access-overrides">
            {overrides.map((item) => {
              const info = labels.get(item.permissao_id);
              return (
                <li key={item.permissao_id}>
                  <em
                    className={`access-origin ${item.efeito === "conceder" ? "individual" : "retirada"}`}
                  >
                    {item.efeito === "conceder" ? "Concedida" : "Retirada"}
                  </em>
                  {info ? `${moduleTitle(info.modulo)}: ${actionLabel(info.modulo, info.acao)}` : ""}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="access-summary">Nenhuma. O acesso é exatamente o do perfil.</p>
        )}
      </section>
      <section className="form-section" aria-labelledby="user-effective">
        <h2 id="user-effective">Permissões efetivas</h2>
        <p className="access-summary">
          {current.size} permissões valem para este usuário. <em className="access-origin perfil">Perfil</em>{" "}
          vem do perfil, <em className="access-origin individual">Individual</em> foi concedida só a
          ele e <em className="access-origin retirada">Retirada</em> foi removida só dele.
          {user.proprio ? " Você não pode alterar as próprias permissões." : ""}
        </p>
        <PermissionMatrix
          catalog={access.catalog}
          selected={current}
          profileIds={inherited}
          allowed={heldIds(permissions, access.catalog)}
          onChange={canManage ? setSelected : undefined}
          disabled={saving.isPending}
        />
        <ErrorList errors={error ? { form: error } : {}} />
        {canManage && (
          <div className="form-actions">
            <Button
              type="button"
              variant="outline"
              disabled={!selected || saving.isPending}
              onClick={() => {
                setSelected(null);
                setError("");
              }}
            >
              <Undo2 />
              Desfazer alterações
            </Button>
            <Button
              type="button"
              disabled={!selected || saving.isPending}
              onClick={() =>
                saving.mutate({ data: { companyId, roleId: user.role_id, itens: overrides } })
              }
            >
              {saving.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
              Salvar permissões
            </Button>
          </div>
        )}
      </section>
      <section className="form-section" aria-labelledby="user-activity">
        <h2 id="user-activity">Histórico de atividades</h2>
        {detail.atividades === null ? (
          <p className="access-summary">Você não tem permissão para consultar a auditoria.</p>
        ) : detail.atividades.length ? (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Operação</th>
                  <th>Registro</th>
                  <th>Responsável</th>
                </tr>
              </thead>
              <tbody>
                {detail.atividades.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>{auditAction(row.acao)}</td>
                    <td>{auditTable(row.tabela)}</td>
                    <td>{row.autor ? "Este usuário" : row.responsavel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="access-summary">Nenhuma atividade registrada.</p>
        )}
      </section>
      {dialog === "editar" && (
        <UserEditor
          companyId={companyId}
          user={user}
          profiles={access.profiles}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "senha" && (
        <PasswordReset companyId={companyId} user={user} onClose={() => setDialog(null)} />
      )}
    </>
  );
}
