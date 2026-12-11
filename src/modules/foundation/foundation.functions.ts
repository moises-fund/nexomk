import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { companySchema, dashboardSchema } from "./validation";
import { normalizePreferences, normalizeSettings } from "@/modules/settings/config";
export const getFoundation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [profile, companies] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("display_name,avatar_url,preferences")
        .eq("id", context.userId)
        .single(),
      context.supabase.from("empresas").select("*").order("created_at").limit(100),
    ]);
    if (profile.error || companies.error) throw new Error("Não foi possível carregar sua conta.");
    const company = companies.data?.[0] ?? null;
    const [permissions, settings] = await Promise.all([
      company
        ? context.supabase.rpc("my_permissions", { _empresa: company.id })
        : { data: [], error: null },
      // A user without an active membership gets the defaults; the gate blocks the workspace anyway.
      company ? context.supabase.rpc("settings_read", { _empresa: company.id }) : { data: null },
    ]);
    if (permissions.error) throw new Error("Não foi possível carregar as permissões.");
    // Own memberships are always readable; an inactive one must block the app instead of
    // looking like an account without a company.
    const memberships = await context.supabase
      .from("user_roles")
      .select("empresa_id,status,trocar_senha,perfis(nome)")
      .eq("user_id", context.userId);
    if (memberships.error) throw new Error("Não foi possível carregar seu vínculo.");
    const active = memberships.data.filter((row) => row.status === "ativo");
    const role = company ? active.find((row) => row.empresa_id === company.id) : undefined;
    return {
      userId: context.userId,
      email: String(context.claims["email"] ?? ""),
      profile: {
        display_name: profile.data.display_name,
        avatar_url: profile.data.avatar_url,
      },
      preferences: normalizePreferences(profile.data.preferences),
      settings: normalizeSettings(settings.data),
      company,
      permissions: permissions.data ?? [],
      roleName: role?.perfis?.nome ?? "Sem vínculo",
      access: (memberships.data.length === 0
        ? "sem_vinculo"
        : active.length
          ? "ativo"
          : "inativo") as "sem_vinculo" | "ativo" | "inativo",
      mustChangePassword: active.some((row) => row.trocar_senha),
    };
  });
export const saveCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.uuid().nullable(), company: companySchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    if (!data.id) {
      const created = await context.supabase.rpc("initialize_company", {
        _fields: { ...data.company, cnpj: data.company.cnpj },
      });
      if (created.error || !created.data)
        throw new Error("Não foi possível criar a empresa. Verifique os dados e seu vínculo.");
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
type Json = Record<string, unknown>;
const block = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : null;
const str = (row: Json, key: string) => (row[key] == null ? "" : String(row[key]));
const num = (row: Json, key: string) => Number(row[key] ?? 0);
const items = (value: unknown) => (Array.isArray(value) ? (value as Json[]) : []);
/** Dashboard indicators, all computed in the database; a block is null when the user may not view its module. */
export const getDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => dashboardSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("dashboard_summary", {
      _empresa: data.companyId,
      _de: data.de,
      _ate: data.ate,
    });
    if (result.error || !result.data) throw new Error("Não foi possível carregar os indicadores.");
    const row = result.data as Json;
    const orders = (key: string) => {
      const value = block(row[key]);
      return value
        ? {
            total: str(value, "total"),
            quantidade: num(value, "quantidade"),
            em_andamento: num(value, "em_andamento"),
          }
        : null;
    };
    const accounts = (key: string) => {
      const value = block(row[key]);
      return value
        ? {
            aberto: str(value, "aberto"),
            parcelas: num(value, "parcelas"),
            vencido: str(value, "vencido"),
            vencidas: num(value, "vencidas"),
            previsto: str(value, "previsto"),
          }
        : null;
    };
    const stock = block(row["estoque"]);
    const balance = block(row["saldo"]);
    const flow = block(row["fluxo"]);
    return {
      hoje: str(row, "hoje"),
      vendas: orders("vendas"),
      compras: orders("compras"),
      receber: accounts("receber"),
      pagar: accounts("pagar"),
      estoque: stock
        ? {
            baixo: num(stock, "baixo"),
            sem_estoque: num(stock, "sem_estoque"),
            produtos: num(stock, "produtos"),
            itens: items(stock["itens"]).map((item) => ({
              id: str(item, "id"),
              codigo: str(item, "codigo"),
              descricao: str(item, "descricao"),
              quantidade: str(item, "quantidade"),
              minimo: str(item, "minimo"),
            })),
          }
        : null,
      saldo: balance ? { total: str(balance, "total"), contas: num(balance, "contas") } : null,
      fluxo: flow
        ? {
            visao: str(flow, "visao") as "diaria" | "semanal" | "mensal",
            saldo_inicial: str(flow, "saldo_inicial"),
            periodos: items(flow["periodos"]).map((item) => ({
              inicio: str(item, "inicio"),
              entradas: str(item, "entradas"),
              saidas: str(item, "saidas"),
              previsto_entradas: str(item, "previsto_entradas"),
              previsto_saidas: str(item, "previsto_saidas"),
            })),
          }
        : null,
    };
  });
