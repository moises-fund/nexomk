import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { normalizePreferences } from "./config";
import { companySchema, historySchema, preferencesSchema, saveSchema } from "./validation";
type Row = Record<string, unknown>;
const rows = (value: unknown) => (Array.isArray(value) ? (value as Row[]) : []);
const text = (row: Row, key: string) => (row[key] == null ? "" : String(row[key]));
type Value = string | number | boolean | null;
/** Audit values as plain scalars, safe to send to the browser. */
function plain(value: unknown): Record<string, Value> {
  const output: Record<string, Value> = {};
  if (value && typeof value === "object" && !Array.isArray(value))
    for (const [key, item] of Object.entries(value))
      output[key] =
        item === null || ["string", "number", "boolean"].includes(typeof item)
          ? (item as Value)
          : JSON.stringify(item);
  return output;
}
function failure(error: { code?: string; message?: string } | null, fallback: string) {
  return (error?.code === "NX001" || error?.code === "42501") && error.message
    ? error.message
    : fallback;
}
/** Every change is authorized, validated and audited by the database function. */
export const saveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("save_settings", {
      _empresa: data.companyId,
      _secao: data.section,
      _dados: data.values as Json,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível salvar as configurações."));
    return true;
  });
export const savePreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => preferencesSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("save_my_preferences", { _prefs: data as Json });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível salvar suas preferências."));
    return normalizePreferences(result.data);
  });
/** Lists the settings screen needs: profiles, last order numbers, categories and accounts. */
export const getSettingsAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => companySchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("settings_admin", { _empresa: data.companyId });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar as configurações."));
    const value = result.data as Row;
    const last = (value["ultimo_pedido"] ?? {}) as Row;
    return {
      perfis: rows(value["perfis"]).map((row) => ({
        id: text(row, "id"),
        nome: text(row, "nome"),
        ativo: row["status"] === "ativo",
        limite_desconto: row["limite_desconto"] == null ? "" : String(row["limite_desconto"]),
      })),
      ultimoPedido: { entrada: Number(last["entrada"] ?? 0), saida: Number(last["saida"] ?? 0) },
      categorias: rows(value["categorias"]).map((row) => ({
        id: text(row, "id"),
        nome: text(row, "nome"),
        tipo: text(row, "tipo"),
      })),
      contas: rows(value["contas"]).map((row) => ({ id: text(row, "id"), nome: text(row, "nome") })),
    };
  });
export const HISTORY_PAGE = 20;
export const getSettingsHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => historySchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("settings_history", {
      _empresa: data.companyId,
      _limit: HISTORY_PAGE,
      _offset: (data.page - 1) * HISTORY_PAGE,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar o histórico."));
    const value = result.data as Row;
    return {
      total: Number(value["total"] ?? 0),
      rows: rows(value["rows"]).map((row) => ({
        id: text(row, "id"),
        created_at: text(row, "created_at"),
        tabela: text(row, "tabela"),
        responsavel: text(row, "responsavel"),
        antes: plain(row["antes"]),
        depois: plain(row["depois"]),
      })),
    };
  });
/** Counts behind the notification bell; the database applies the company's switches and the user's permissions. */
export const getNotifications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => companySchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("notifications_summary", { _empresa: data.companyId });
    if (result.error) throw new Error("Não foi possível carregar as notificações.");
    const value = (result.data ?? {}) as Row;
    const output: Record<string, number> = {};
    for (const [key, item] of Object.entries(value)) if (typeof item === "number") output[key] = item;
    return output;
  });
