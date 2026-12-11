import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import type { CatalogItem, Override } from "./catalog";
import { normalizeSettings, passwordIssue } from "@/modules/settings/config";
import {
  auditSchema,
  companyScopeSchema,
  passwordResetSchema,
  profileSchema,
  userCreateSchema,
  userDetailSchema,
  userPermissionsSchema,
  userUpdateSchema,
} from "./validation";
type Row = Record<string, unknown>;
/** Passwords set by an administrator follow the company's password policy, checked on the server. */
async function enforcePassword(
  read: () => PromiseLike<{ data: unknown }>,
  password: string,
) {
  const settings = await read();
  const issue = passwordIssue(normalizeSettings(settings.data).empresa, password);
  if (issue) throw new Error(issue);
}
const text = (row: Row, key: string) => (row[key] == null ? "" : String(row[key]));
const nullable = (row: Row, key: string) => (row[key] == null ? null : String(row[key]));
const rows = (data: unknown) => (Array.isArray(data) ? (data as Row[]) : []);
const AUDIT_PAGE = 25;
// A long ban blocks sign-in and token refresh of a deactivated user in the authentication service.
const BLOCKED = "876000h";
// The generated argument types omit null; the database functions accept it for "no filter".
const orNull = (value: string) => (value || null) as unknown as string;
function failure(error: { code?: string; message?: string } | null, fallback: string) {
  if (error?.code === "NX001" && error.message) return error.message;
  if (error?.code === "42501") return "Você não tem permissão para esta ação.";
  if (error?.code === "22P02") return "Dados inválidos.";
  return fallback;
}
function authFailure(
  error: { message?: string | undefined; code?: string | undefined } | null,
  fallback: string,
) {
  const detail = `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
  if (/already|exists|registered/.test(detail)) return "Este e-mail já está cadastrado.";
  if (/weak|pwned|password/.test(detail))
    return "Senha recusada: ela é fraca ou aparece em vazamentos conhecidos. Escolha outra.";
  return fallback;
}
function userRow(row: Row) {
  return {
    role_id: text(row, "role_id"),
    user_id: text(row, "user_id"),
    nome: text(row, "nome"),
    username: text(row, "username"),
    email: text(row, "email"),
    perfil_id: text(row, "perfil_id"),
    perfil_nome: text(row, "perfil_nome"),
    status: text(row, "status") as "ativo" | "inativo",
    observacoes: text(row, "observacoes"),
    trocar_senha: row["trocar_senha"] === true,
    individuais: Number(row["individuais"] ?? 0),
    administrador: row["administrador"] === true,
    proprio: row["proprio"] === true,
    ultimo_acesso: nullable(row, "ultimo_acesso"),
    created_at: text(row, "created_at"),
  };
}
export const accessUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => companyScopeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("access_users", { _empresa: data.companyId });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível carregar os usuários."));
    return rows(result.data).map(userRow);
  });
/** Profiles with their permissions plus the catalog of permissions the system really uses. */
export const accessProfiles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => companyScopeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const [profiles, catalog] = await Promise.all([
      context.supabase.rpc("access_profiles", { _empresa: data.companyId }),
      context.supabase.rpc("access_catalog", { _empresa: data.companyId }),
    ]);
    const error = profiles.error ?? catalog.error;
    if (error) throw new Error(failure(error, "Não foi possível carregar os perfis."));
    return {
      catalog: rows(catalog.data).map(
        (row): CatalogItem => ({
          id: text(row, "id"),
          modulo: text(row, "modulo"),
          acao: text(row, "acao"),
        }),
      ),
      profiles: rows(profiles.data).map((row) => ({
        id: text(row, "id"),
        nome: text(row, "nome"),
        descricao: text(row, "descricao"),
        status: text(row, "status") as "ativo" | "inativo",
        usuarios: Number(row["usuarios"] ?? 0),
        permissoes: Array.isArray(row["permissoes"]) ? (row["permissoes"] as string[]) : [],
      })),
    };
  });
export const accessUserDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => userDetailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("access_user_detail", {
      _empresa: data.companyId,
      _role: data.roleId,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar o usuário."));
    const detail = result.data as Row;
    const activities = detail["atividades"];
    return {
      usuario: userRow((detail["usuario"] ?? {}) as Row),
      individuais: rows(detail["individuais"]).map(
        (row): Override => ({
          permissao_id: text(row, "permissao_id"),
          efeito: text(row, "efeito") === "negar" ? "negar" : "conceder",
        }),
      ),
      // null when the viewer may not consult the audit trail
      atividades: Array.isArray(activities)
        ? rows(activities).map((row) => ({
            id: text(row, "id"),
            created_at: text(row, "created_at"),
            acao: text(row, "acao"),
            modulo: text(row, "modulo"),
            tabela: text(row, "tabela"),
            autor: row["autor"] === true,
            responsavel: text(row, "responsavel"),
          }))
        : null,
    };
  });
export const createAccessUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => userCreateSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Permission, duplicates and profile are validated as the caller before any account exists.
    const check = await context.supabase.rpc("access_check_new_user", {
      _empresa: data.companyId,
      _nome: data.nome,
      _username: data.username,
      _email: data.email,
      _perfil: data.perfil_id,
    });
    if (check.error)
      throw new Error(failure(check.error, "Não foi possível validar o novo usuário."));
    await enforcePassword(
      () => context.supabase.rpc("settings_read", { _empresa: data.companyId }),
      data.password,
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The authentication service stores only the password hash.
    const created = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.nome },
    });
    if (created.error || !created.data.user)
      throw new Error(authFailure(created.error, "Não foi possível criar o acesso do usuário."));
    const userId = created.data.user.id;
    const attached = await supabaseAdmin.rpc("access_attach_user", {
      _actor: context.userId,
      _empresa: data.companyId,
      _user: userId,
      _dados: {
        nome: data.nome,
        username: data.username,
        perfil_id: data.perfil_id,
        status: data.status,
        observacoes: data.observacoes,
        trocar_senha: data.trocar_senha,
      },
    });
    if (attached.error || !attached.data) {
      // Nothing references the account yet, so the half-created user is removed.
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error(failure(attached.error, "Não foi possível vincular o usuário à empresa."));
    }
    if (data.status === "inativo")
      await supabaseAdmin.auth.admin.updateUserById(userId, { ban_duration: BLOCKED });
    return attached.data;
  });
export const updateAccessUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => userUpdateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const saved = await context.supabase.rpc("save_access_user", {
      _empresa: data.companyId,
      _role: data.roleId,
      _dados: {
        nome: data.nome,
        username: data.username,
        perfil_id: data.perfil_id,
        status: data.status,
        observacoes: data.observacoes,
      },
    });
    if (saved.error || !saved.data)
      throw new Error(failure(saved.error, "Não foi possível salvar o usuário."));
    const userId = saved.data;
    // The database already authorised the change; sign-in data follows it for other users only.
    if (userId === context.userId) return { warning: "" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const current = await supabaseAdmin.auth.admin.getUserById(userId);
    if (current.error || !current.data.user)
      return { warning: "Dados salvos, mas o acesso do usuário não pôde ser atualizado." };
    const account = current.data.user;
    const bannedUntil = (account as { banned_until?: string | null }).banned_until;
    const blocked = Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now());
    if (blocked !== (data.status === "inativo")) {
      const result = await supabaseAdmin.auth.admin.updateUserById(userId, {
        ban_duration: data.status === "inativo" ? BLOCKED : "none",
      });
      if (result.error)
        return { warning: "Dados salvos, mas o bloqueio de login não pôde ser atualizado." };
    }
    const previous = (account.email ?? "").toLowerCase();
    if (previous !== data.email) {
      const result = await supabaseAdmin.auth.admin.updateUserById(userId, {
        email: data.email,
        email_confirm: true,
      });
      if (result.error)
        return {
          warning: `Dados salvos, mas o e-mail não foi alterado: ${authFailure(result.error, "tente novamente.")}`,
        };
      await context.supabase.rpc("access_admin_event", {
        _empresa: data.companyId,
        _role: data.roleId,
        _evento: "alterar_email",
        _detalhes: { de: previous, para: data.email },
      });
    }
    return { warning: "" };
  });
export const resetAccessPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => passwordResetSchema.parse(input))
  .handler(async ({ data, context }) => {
    const target = await context.supabase.rpc("access_target", {
      _empresa: data.companyId,
      _role: data.roleId,
    });
    if (target.error || !target.data)
      throw new Error(failure(target.error, "Não foi possível redefinir a senha."));
    await enforcePassword(
      () => context.supabase.rpc("settings_read", { _empresa: data.companyId }),
      data.password,
    );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.auth.admin.updateUserById(target.data, {
      password: data.password,
    });
    if (result.error)
      throw new Error(authFailure(result.error, "Não foi possível redefinir a senha."));
    // The audit record never carries the password.
    const logged = await context.supabase.rpc("access_admin_event", {
      _empresa: data.companyId,
      _role: data.roleId,
      _evento: "redefinir_senha",
      _detalhes: { trocar_senha: data.trocar_senha },
    });
    if (logged.error) throw new Error("Senha redefinida, mas o registro de auditoria falhou.");
    return true;
  });
export const saveAccessProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => profileSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("save_access_profile", {
      _empresa: data.companyId,
      _id: orNull(data.id ?? ""),
      _dados: {
        nome: data.nome,
        descricao: data.descricao,
        status: data.status,
        permissoes: data.permissoes,
      },
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível salvar o perfil."));
    return result.data;
  });
export const saveUserPermissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => userPermissionsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("save_user_permissions", {
      _empresa: data.companyId,
      _role: data.roleId,
      _itens: data.itens,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível salvar as permissões."));
    return result.data ?? 0;
  });
export const accessAudit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => auditSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("access_audit", {
      _empresa: data.companyId,
      _usuario: orNull(data.usuario),
      _de: orNull(data.de),
      _ate: orNull(data.ate),
      _modulo: data.modulo,
      _limit: AUDIT_PAGE,
      _offset: (data.page - 1) * AUDIT_PAGE,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar a auditoria."));
    const payload = result.data as Row;
    return {
      total: Number(payload["total"] ?? 0),
      pageSize: AUDIT_PAGE,
      modulos: Array.isArray(payload["modulos"]) ? (payload["modulos"] as string[]) : [],
      usuarios: rows(payload["usuarios"]).map((row) => ({
        id: text(row, "id"),
        nome: text(row, "nome"),
      })),
      rows: rows(payload["rows"]).map((row) => ({
        id: text(row, "id"),
        created_at: text(row, "created_at"),
        acao: text(row, "acao"),
        modulo: text(row, "modulo"),
        tabela: text(row, "tabela"),
        registro_id: text(row, "registro_id"),
        responsavel: text(row, "responsavel"),
        antes: (row["antes"] ?? null) as Json,
        depois: (row["depois"] ?? null) as Json,
      })),
    };
  });
