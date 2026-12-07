import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { KeyRound, Pencil, Plus, Search, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { can } from "@/modules/foundation/navigation";
import { AccessGate, ActiveTag, formatDateTime, type AccessScope } from "./access-ui";
import { profilesOptions, usersOptions } from "./queries";
import { PasswordReset, UserEditor, type AccessUser } from "./user-dialogs";
export type UsersSearch = { q: string; perfil: string; status: string };
type Props = { search: UsersSearch; onSearch: (next: UsersSearch) => void };
export function UsersPage(props: Props) {
  return (
    <AccessGate module="usuarios">
      {(scope) => <UsersList key={scope.companyId} {...scope} {...props} />}
    </AccessGate>
  );
}
function UsersList({ companyId, permissions, search, onSearch }: AccessScope & Props) {
  const { data: users } = useSuspenseQuery(usersOptions(companyId));
  const { data: access } = useSuspenseQuery(profilesOptions(companyId));
  const [editing, setEditing] = useState<AccessUser | "novo" | null>(null);
  const [resetting, setResetting] = useState<AccessUser | null>(null);
  const canCreate = can(permissions, "usuarios", "criar");
  const canEdit = can(permissions, "usuarios", "editar");
  const term = search.q.trim().toLowerCase();
  const rows = users.filter(
    (user) =>
      (!term ||
        [user.nome, user.username, user.email].some((value) =>
          value.toLowerCase().includes(term),
        )) &&
      (!search.perfil || user.perfil_id === search.perfil) &&
      (search.status === "ativo" || search.status === "inativo"
        ? user.status === search.status
        : true),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Administração</div>
          <h1>Usuários</h1>
          <p>Quem acessa a empresa, com qual perfil e em qual situação.</p>
        </div>
        {canCreate && (
          <Button onClick={() => setEditing("novo")}>
            <Plus />
            Novo usuário
          </Button>
        )}
      </div>
      <div className="catalog-toolbar">
        <div className="catalog-search-block">
          <label className="catalog-search">
            <Search size={15} />
            <input
              type="search"
              aria-label="Pesquisar usuários"
              placeholder="Pesquisar por nome, usuário ou e-mail"
              value={search.q}
              onChange={(e) => onSearch({ ...search, q: e.target.value })}
            />
          </label>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="users-perfil">Perfil</label>
          <select
            id="users-perfil"
            value={search.perfil}
            onChange={(e) => onSearch({ ...search, perfil: e.target.value })}
          >
            <option value="">Todos</option>
            {access.profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="users-status">Status</label>
          <select
            id="users-status"
            value={search.status}
            onChange={(e) => onSearch({ ...search, status: e.target.value })}
          >
            <option value="todos">Todos</option>
            <option value="ativo">Ativos</option>
            <option value="inativo">Inativos</option>
          </select>
        </div>
      </div>
      {rows.length ? (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>E-mail</th>
                <th>Perfil</th>
                <th>Status</th>
                <th>Último acesso</th>
                <th className="catalog-actions-heading">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((user) => (
                <tr key={user.role_id}>
                  <td>
                    <Link
                      to="/usuarios/$id"
                      params={{ id: user.role_id }}
                      className="access-user-link"
                    >
                      {user.nome || "Sem nome"}
                    </Link>
                    <small className="access-sub">
                      {user.username ? `@${user.username}` : "sem nome de usuário"}
                      {user.proprio ? " · você" : ""}
                    </small>
                  </td>
                  <td>{user.email}</td>
                  <td>
                    {user.perfil_nome}
                    {user.individuais > 0 && (
                      <small className="access-sub">
                        {user.individuais}{" "}
                        {user.individuais === 1 ? "permissão individual" : "permissões individuais"}
                      </small>
                    )}
                  </td>
                  <td>
                    <ActiveTag status={user.status} />
                  </td>
                  <td>{formatDateTime(user.ultimo_acesso)}</td>
                  <td>
                    <span className="catalog-row-actions">
                      <Button asChild size="icon" variant="ghost" title="Detalhes e permissões">
                        <Link
                          to="/usuarios/$id"
                          params={{ id: user.role_id }}
                          aria-label={`Detalhes e permissões de ${user.nome || user.email}`}
                        >
                          <ShieldCheck />
                        </Link>
                      </Button>
                      {canEdit && (
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Editar"
                          aria-label={`Editar ${user.nome || user.email}`}
                          onClick={() => setEditing(user)}
                        >
                          <Pencil />
                        </Button>
                      )}
                      {canEdit && !user.proprio && (
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Redefinir senha"
                          aria-label={`Redefinir senha de ${user.nome || user.email}`}
                          onClick={() => setResetting(user)}
                        >
                          <KeyRound />
                        </Button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="catalog-empty">
          <Users size={28} />
          <p>Nenhum usuário encontrado.</p>
        </div>
      )}
      <div className="table-footer">
        {rows.length} de {users.length} usuários
      </div>
      {editing && (
        <UserEditor
          key={editing === "novo" ? "novo" : editing.role_id}
          companyId={companyId}
          user={editing === "novo" ? null : editing}
          profiles={access.profiles}
          onClose={() => setEditing(null)}
        />
      )}
      {resetting && (
        <PasswordReset
          key={resetting.role_id}
          companyId={companyId}
          user={resetting}
          onClose={() => setResetting(null)}
        />
      )}
    </>
  );
}
