import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { findReport, reportModule } from "./config";
import { balanceMovesSchema, balanceSchema, batchSchema, optionsSchema, runSchema } from "./validation";
import type { BalanceMoves, BalanceSummary } from "./balance";
type Row = Record<string, string | null>;
export type ReportResult = { total: number; totals: Row; rows: Row[] };
function failure(error: { code?: string; message?: string } | null) {
  if ((error?.code === "NX001" || error?.code === "42501") && error.message) return error.message;
  if (error?.code === "22007" || error?.code === "22008" || error?.code === "22P02")
    return "Confira os filtros informados.";
  return "Não foi possível gerar o relatório.";
}
async function run(
  db: SupabaseClient<Database>,
  companyId: string,
  source: string,
  filters: Record<string, string>,
  ordem: string,
  desc: boolean,
  tamanho: number,
  pagina: number,
  exportar: boolean,
) {
  const module = reportModule(source);
  if (!module)
    return { error: { code: "NX001", message: "Relatório não encontrado." }, data: null };
  // Authorize as the caller before using the privileged, server-only report reader.
  for (const action of exportar ? ["visualizar", "exportar"] : ["visualizar"]) {
    const allowed = await db.rpc("allowed_companies", { _modulo: module, _acao: action });
    if (allowed.error) return { error: allowed.error, data: null };
    if (!allowed.data?.includes(companyId))
      return {
        error: {
          code: "42501",
          message: `Você não tem permissão para ${action === "exportar" ? "exportar" : "visualizar"} este relatório.`,
        },
        data: null,
      };
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Filters, ordering, paging and totals still run in PostgreSQL with fixed parameters.
  const result = await supabaseAdmin.rpc("report_run", {
    _empresa: companyId,
    _relatorio: source,
    _filtros: filters as Json,
    _ordem: ordem,
    _desc: desc,
    _limite: tamanho,
    _pagina: pagina,
    _exportar: exportar,
  });
  if (result.error || !result.data) return { error: result.error ?? { message: "" }, data: null };
  const data = result.data as { total: number; totais: Row | null; linhas: Row[] | null };
  return {
    error: null,
    data: { total: Number(data.total ?? 0), totals: data.totais ?? {}, rows: data.linhas ?? [] },
  };
}
export const runReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => runSchema.parse(input))
  .handler(async ({ data, context }): Promise<ReportResult> => {
    const report = findReport(data.report);
    if (!report) throw new Error("Relatório não encontrado.");
    // Fixed filters of the report always win over what the screen sent.
    const filters = { ...data.filters, ...report.fixed };
    const result = await run(
      context.supabase,
      data.companyId,
      report.source,
      filters,
      data.ordem || report.sort.key,
      data.ordem ? data.desc : !!report.sort.desc,
      data.tamanho,
      data.pagina,
      data.exportar,
    );
    if (!result.data) throw new Error(failure(result.error));
    return result.data;
  });
/** Reads for the reports panel; a block the user may not see comes back as null. */
export const runReports = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => batchSchema.parse(input))
  .handler(async ({ data, context }): Promise<(ReportResult | null)[]> =>
    Promise.all(
      data.items.map(async (item) => {
        const result = await run(
          context.supabase,
          data.companyId,
          item.source,
          item.filters,
          item.ordem,
          item.desc,
          item.tamanho,
          1,
          false,
        );
        return result.data;
      }),
    ),
  );
export const reportOptions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => optionsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("report_options", {
      _empresa: data.companyId,
      _fonte: data.source,
      _q: data.q,
      // The generated argument type omits null.
      _selecionado: data.selected as unknown as string,
    });
    if (result.error || !result.data) throw new Error("Não foi possível carregar as opções.");
    const value = result.data as {
      opcoes: { id: string; label: string }[] | null;
      selecionado: { id: string; label: string } | null;
    };
    return { options: value.opcoes ?? [], selected: value.selecionado };
  });
/** Balance report: the caller is authorized with their own session before the server-only readers run. */
async function allowBalance(db: SupabaseClient<Database>, companyId: string, exportar: boolean) {
  const module = reportModule("ger-balanco") ?? "";
  for (const action of exportar ? ["visualizar", "exportar"] : ["visualizar"]) {
    const allowed = await db.rpc("allowed_companies", { _modulo: module, _acao: action });
    if (allowed.error) throw new Error("Não foi possível gerar o relatório.");
    if (!allowed.data?.includes(companyId))
      throw new Error(
        `Você não tem permissão para ${action === "exportar" ? "exportar" : "visualizar"} este relatório.`,
      );
  }
}
export const balanceSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => balanceSchema.parse(input))
  .handler(async ({ data, context }): Promise<BalanceSummary> => {
    await allowBalance(context.supabase, data.companyId, false);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("report_balance", {
      _empresa: data.companyId,
      _filtros: data.filters as Json,
    });
    if (result.error || !result.data) throw new Error(failure(result.error));
    return result.data as unknown as BalanceSummary;
  });
export const balanceMoves = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => balanceMovesSchema.parse(input))
  .handler(async ({ data, context }): Promise<BalanceMoves> => {
    await allowBalance(context.supabase, data.companyId, data.exportar);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("report_balance_moves", {
      _empresa: data.companyId,
      _filtros: data.filters as Json,
      _ordem: data.ordem,
      _desc: data.desc,
      _limite: data.tamanho,
      _pagina: data.pagina,
      _exportar: data.exportar,
    });
    if (result.error || !result.data) throw new Error(failure(result.error));
    const value = result.data as unknown as {
      total: number;
      totais: BalanceMoves["totals"];
      linhas: BalanceMoves["rows"] | null;
    };
    return { total: Number(value.total ?? 0), totals: value.totais, rows: value.linhas ?? [] };
  });
