import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { companySchema } from "./validation";
export const getFoundation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [profile, companies] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("display_name,avatar_url")
        .eq("id", context.userId)
        .single(),
      context.supabase.from("empresas").select("*").order("created_at").limit(100),
    ]);
    if (profile.error || companies.error) throw new Error("Não foi possível carregar sua conta.");
    const company = companies.data?.[0] ?? null;
    const permissions = company
      ? await context.supabase.rpc("my_permissions", { _empresa: company.id })
      : { data: [], error: null };
    if (permissions.error) throw new Error("Não foi possível carregar as permissões.");
    const role = company
      ? await context.supabase
          .from("user_roles")
          .select("perfis(nome)")
          .eq("user_id", context.userId)
          .eq("empresa_id", company.id)
          .single()
      : null;
    return {
      userId: context.userId,
      email: String(context.claims["email"] ?? ""),
      profile: profile.data,
      company,
      permissions: permissions.data ?? [],
      roleName: role?.data?.perfis?.nome ?? "Sem vínculo",
    };
  });
export const saveCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.uuid().nullable(), company: companySchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    if (!data.id) {
      const created = await context.supabase.rpc("create_company", {
        _razao_social: data.company.razao_social,
        _nome_fantasia: data.company.nome_fantasia,
        _cnpj: data.company.cnpj,
      });
      if (created.error || !created.data)
        throw new Error("Não foi possível criar a empresa. Verifique o CNPJ e seu vínculo.");
      const updated = await context.supabase
        .from("empresas")
        .update({ ...data.company, cnpj: data.company.cnpj || null })
        .eq("id", created.data)
        .select("id")
        .single();
      if (updated.error)
        throw new Error("Empresa criada, mas os dados complementares não foram salvos.");
      return created.data;
    }
    const result = await context.supabase
      .from("empresas")
      .update({ ...data.company, cnpj: data.company.cnpj || null })
      .eq("id", data.id)
      .select("id")
      .single();
    if (result.error)
      throw new Error("Não foi possível salvar. Verifique seus dados e sua permissão.");
    return result.data.id;
  });
export const getAdminData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.uuid(),
        kind: z.enum(["usuarios", "perfis", "permissoes", "auditoria"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const permission = await context.supabase.rpc("allowed_companies", {
      _modulo: data.kind,
      _acao: "visualizar",
    });
    if (permission.error || !permission.data?.includes(data.companyId))
      throw new Error("Você não tem permissão para acessar esta página.");
    if (data.kind === "usuarios") {
      const result = await context.supabase
        .from("user_roles")
        .select("id,user_id,status,created_at,perfis(nome)")
        .eq("empresa_id", data.companyId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (result.error) throw new Error("Não foi possível carregar os usuários.");
      return result.data.map((r) => ({
        id: r.id,
        primary: r.user_id === context.userId ? "Você" : r.user_id,
        secondary: r.perfis?.nome ?? "Sem perfil",
        status: r.status,
        date: r.created_at,
      }));
    }
    if (data.kind === "perfis") {
      const result = await context.supabase
        .from("perfis")
        .select("id,nome,descricao,created_at")
        .eq("empresa_id", data.companyId)
        .order("created_at")
        .limit(50);
      if (result.error) throw new Error("Não foi possível carregar os perfis.");
      return result.data.map((r) => ({
        id: r.id,
        primary: r.nome,
        secondary: r.descricao,
        status: "Ativo",
        date: r.created_at,
      }));
    }
    if (data.kind === "permissoes") {
      const result = await context.supabase
        .from("permissoes")
        .select("id,modulo,acao,created_at")
        .order("modulo")
        .order("acao")
        .limit(300);
      if (result.error) throw new Error("Não foi possível carregar as permissões.");
      return result.data.map((r) => ({
        id: r.id,
        primary: r.modulo,
        secondary: r.acao,
        status: "Disponível",
        date: r.created_at,
      }));
    }
    const result = await context.supabase
      .from("auditoria")
      .select("id,acao,tabela,created_at,user_id")
      .eq("empresa_id", data.companyId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (result.error) throw new Error("Não foi possível carregar a auditoria.");
    return result.data.map((r) => ({
      id: r.id,
      primary: r.tabela,
      secondary: r.acao,
      status: r.user_id === context.userId ? "Você" : "Sistema / usuário",
      date: r.created_at,
    }));
  });
