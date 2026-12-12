import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CategoryType, Situation, TitleKind } from "./config";
import {
  accountActionSchema,
  cancelSchema,
  cashFlowSchema,
  categorySchema,
  companySchema,
  detailSchema,
  ignoreEntrySchema,
  listSchema,
  reconcileSchema,
  reconciliationSchema,
  reverseSchema,
  settleSchema,
  settlementsSchema,
  statementImportSchema,
  statementSchema,
  titleSaveSchema,
  titlesSchema,
  transferSchema,
} from "./validation";
type Row = Record<string, unknown>;
const text = (row: Row, key: string) => (row[key] == null ? "" : String(row[key]));
const nullable = (row: Row, key: string) => (row[key] == null ? null : String(row[key]));
const rows = (data: unknown) => (Array.isArray(data) ? (data as Row[]) : []);
const PAGE = 25;
// The generated argument types omit null; the database functions accept it for "no filter".
const orNull = (value: string) => (value || null) as unknown as string;
function failure(error: { code?: string; message?: string } | null, fallback: string) {
  if (error?.code === "NX001" && error.message) return error.message;
  if (error?.code === "42501") return error.message || "Você não tem permissão para esta ação.";
  if (error?.code === "23505") return "Esta operação já foi registrada.";
  if (error?.code === "23503") return "Um cadastro vinculado não foi encontrado nesta empresa.";
  if (error?.code === "22007" || error?.code === "22008") return "Confira as datas informadas.";
  return fallback;
}
export const listInstallments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => titlesSchema.parse(input))
  .handler(async ({ data, context }) => {
    // The database function checks the permission per kind and derives the overdue status.
    const result = await context.supabase.rpc("finance_installments", {
      _empresa: data.companyId,
      _tipo: orNull(data.kind === "todos" ? "" : data.kind),
      _situacao: data.situacao,
      _parceiro: orNull(""),
      _categoria: orNull(data.categoria),
      _q: data.q,
      _de: orNull(data.de),
      _ate: orNull(data.ate),
      _limit: PAGE,
      _offset: (data.page - 1) * PAGE,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível carregar as contas."));
    const found = rows(result.data);
    return {
      total: Number(found[0]?.["total"] ?? 0),
      somaSaldo: text(found[0] ?? {}, "soma_saldo") || "0.00",
      pageSize: PAGE,
      rows: found.map((row) => ({
        parcela_id: text(row, "parcela_id"),
        titulo_id: text(row, "titulo_id"),
        tipo: text(row, "tipo") as TitleKind,
        titulo_numero: text(row, "titulo_numero"),
        parcela_numero: Number(row["parcela_numero"] ?? 0),
        quantidade_parcelas: Number(row["quantidade_parcelas"] ?? 0),
        parceiro_nome: text(row, "parceiro_nome"),
        descricao: text(row, "descricao"),
        documento: text(row, "documento"),
        origem: text(row, "origem"),
        categoria: text(row, "categoria"),
        vencimento: text(row, "vencimento"),
        valor_original: text(row, "valor_original"),
        valor_atualizado: text(row, "valor_atualizado"),
        valor_baixado: text(row, "valor_baixado"),
        saldo: text(row, "saldo"),
        situacao: text(row, "situacao") as Situation,
      })),
    };
  });
export const getTitle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("finance_title_detail", {
      _empresa: data.companyId,
      _id: data.id,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar a conta."));
    const row = result.data as Row;
    return {
      id: text(row, "id"),
      tipo: text(row, "tipo") as TitleKind,
      numero: text(row, "numero"),
      status: text(row, "status"),
      origem: text(row, "origem"),
      origem_id: nullable(row, "origem_id"),
      parceiro_id: nullable(row, "parceiro_id"),
      parceiro_origem: nullable(row, "parceiro_origem") as "clientes" | "fornecedores" | null,
      parceiro_nome: text(row, "parceiro_nome"),
      parceiro_documento: text(row, "parceiro_documento"),
      documento: text(row, "documento"),
      descricao: text(row, "descricao"),
      categoria_id: nullable(row, "categoria_id"),
      categoria: text(row, "categoria"),
      data_emissao: text(row, "data_emissao"),
      observacoes: text(row, "observacoes"),
      valor_original: text(row, "valor_original"),
      juros: text(row, "juros"),
      multa: text(row, "multa"),
      desconto: text(row, "desconto"),
      valor_atualizado: text(row, "valor_atualizado"),
      valor_baixado: text(row, "valor_baixado"),
      saldo: text(row, "saldo"),
      criado_por_nome: text(row, "criado_por_nome"),
      created_at: text(row, "created_at"),
      cancelado_em: nullable(row, "cancelado_em"),
      motivo_cancelamento: text(row, "motivo_cancelamento"),
      teve_baixas: row["teve_baixas"] === true,
      parcelas: rows(row["parcelas"]).map((item) => ({
        id: text(item, "id"),
        numero: Number(item["numero"] ?? 0),
        vencimento: text(item, "vencimento"),
        valor_original: text(item, "valor_original"),
        juros: text(item, "juros"),
        multa: text(item, "multa"),
        desconto: text(item, "desconto"),
        valor_atualizado: text(item, "valor_atualizado"),
        valor_baixado: text(item, "valor_baixado"),
        saldo: text(item, "saldo"),
        forma_pagamento_id: nullable(item, "forma_pagamento_id"),
        forma_pagamento_nome: text(item, "forma_pagamento_nome"),
        situacao: text(item, "situacao") as Situation,
      })),
      baixas: rows(row["baixas"]).map((item) => ({
        id: text(item, "id"),
        numero: text(item, "numero"),
        parcela_numero: Number(item["parcela_numero"] ?? 0),
        data_baixa: text(item, "data_baixa"),
        conta_nome: text(item, "conta_nome"),
        forma_pagamento_nome: text(item, "forma_pagamento_nome"),
        valor: text(item, "valor"),
        juros: text(item, "juros"),
        multa: text(item, "multa"),
        desconto: text(item, "desconto"),
        valor_movimento: text(item, "valor_movimento"),
        observacao: text(item, "observacao"),
        usuario_nome: text(item, "usuario_nome"),
        estornada_em: nullable(item, "estornada_em"),
        estornada_por_nome: text(item, "estornada_por_nome"),
        motivo_estorno: text(item, "motivo_estorno"),
      })),
    };
  });
export const saveTitle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => titleSaveSchema.parse(input))
  .handler(async ({ data, context }) => {
    // One database transaction writes the document, its installments and the audit record.
    const result = await context.supabase.rpc("save_finance_title", {
      _empresa: data.companyId,
      _tipo: data.kind,
      _id: data.id as unknown as string,
      _dados: data.values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível salvar a conta."));
    return { id: result.data };
  });
export const cancelTitle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => cancelSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("cancel_finance_title", {
      _empresa: data.companyId,
      _id: data.id,
      _motivo: data.motivo,
    });
    if (result.error) throw new Error(failure(result.error, "Não foi possível cancelar a conta."));
    return { ok: true };
  });
export const settleInstallment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => settleSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Settlement, financial movement, balances, status and audit commit together or not at all.
    const result = await context.supabase.rpc("finance_settle", {
      _empresa: data.companyId,
      _parcela: data.parcelaId,
      _dados: data.values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível registrar a baixa."));
    return { id: result.data };
  });
export const reverseSettlement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => reverseSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("finance_reverse_settlement", {
      _empresa: data.companyId,
      _baixa: data.id,
      _motivo: data.motivo,
    });
    if (result.error) throw new Error(failure(result.error, "Não foi possível estornar a baixa."));
    return { ok: true };
  });
export const listSettlements = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => settlementsSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Row-level security returns only the kinds (pagar/receber) the user may view.
    const columns = [
      "id",
      "numero",
      "tipo",
      "titulo_id",
      "titulo_numero",
      "parcela_numero",
      "parceiro_nome",
      "data_baixa",
      "conta_nome",
      "forma_pagamento_nome",
      "valor::text",
      "valor_movimento::text",
      "usuario_nome",
      "estornada_em",
      "motivo_estorno",
    ].join(",");
    let query = context.supabase
      .from("financeiro_baixas")
      .select(columns, { count: "exact" })
      .eq("empresa_id", data.companyId);
    if (data.tipo !== "todos") query = query.eq("tipo", data.tipo);
    if (data.q) query = query.ilike("parceiro_nome", `%${data.q}%`);
    if (data.de) query = query.gte("data_baixa", data.de);
    if (data.ate) query = query.lte("data_baixa", data.ate);
    const result = await query
      .order("numero", { ascending: false })
      .range((data.page - 1) * PAGE, data.page * PAGE - 1);
    if (result.error) throw new Error("Não foi possível carregar as baixas.");
    return {
      total: result.count ?? 0,
      pageSize: PAGE,
      rows: rows(result.data).map((row) => ({
        id: text(row, "id"),
        numero: text(row, "numero"),
        tipo: text(row, "tipo") as TitleKind,
        titulo_id: text(row, "titulo_id"),
        titulo_numero: text(row, "titulo_numero"),
        parcela_numero: Number(row["parcela_numero"] ?? 0),
        parceiro_nome: text(row, "parceiro_nome"),
        data_baixa: text(row, "data_baixa"),
        conta_nome: text(row, "conta_nome"),
        forma_pagamento_nome: text(row, "forma_pagamento_nome"),
        valor: text(row, "valor"),
        valor_movimento: text(row, "valor_movimento"),
        usuario_nome: text(row, "usuario_nome"),
        estornada_em: nullable(row, "estornada_em"),
        motivo_estorno: text(row, "motivo_estorno"),
      })),
    };
  });
export const financeAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => companySchema.parse(input))
  .handler(async ({ data, context }) => {
    // Balances are derived in the database from the opening balance plus every movement.
    const result = await context.supabase.rpc("finance_accounts", { _empresa: data.companyId });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível carregar as contas bancárias."));
    return rows(result.data).map((row) => ({
      id: text(row, "id"),
      descricao: text(row, "descricao"),
      banco: text(row, "banco"),
      tipo: text(row, "tipo"),
      status: text(row, "status"),
      saldo_inicial: nullable(row, "saldo_inicial"),
      entradas: nullable(row, "entradas"),
      saidas: nullable(row, "saidas"),
      saldo: nullable(row, "saldo"),
    }));
  });
export const accountStatement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => statementSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("finance_statement", {
      _empresa: data.companyId,
      _conta: data.conta,
      _de: orNull(data.de),
      _ate: orNull(data.ate),
      _limit: PAGE,
      _offset: (data.page - 1) * PAGE,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar o extrato."));
    const row = result.data as Row;
    return {
      total: Number(row["total"] ?? 0),
      pageSize: PAGE,
      entradas: text(row, "entradas"),
      saidas: text(row, "saidas"),
      saldo_anterior: text(row, "saldo_anterior"),
      saldo_final: text(row, "saldo_final"),
      saldo_atual: text(row, "saldo_atual"),
      rows: rows(row["rows"]).map((item) => ({
        id: text(item, "id"),
        data: text(item, "data"),
        descricao: text(item, "descricao"),
        origem: text(item, "origem"),
        estorno: item["estorno"] === true,
        sentido: Number(item["sentido"] ?? 1),
        valor: text(item, "valor"),
        saldo: text(item, "saldo"),
        usuario_nome: text(item, "usuario_nome"),
      })),
    };
  });
export const listFinanceTransfers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => listSchema.parse(input))
  .handler(async ({ data, context }) => {
    const columns =
      "id,numero,data_transferencia,conta_origem_nome,conta_destino_nome,valor::text,descricao,usuario_nome,estornada_em,motivo_estorno";
    const result = await context.supabase
      .from("financeiro_transferencias")
      .select(columns, { count: "exact" })
      .eq("empresa_id", data.companyId)
      .order("numero", { ascending: false })
      .range((data.page - 1) * PAGE, data.page * PAGE - 1);
    if (result.error) throw new Error("Não foi possível carregar as transferências.");
    return {
      total: result.count ?? 0,
      pageSize: PAGE,
      rows: rows(result.data).map((row) => ({
        id: text(row, "id"),
        numero: text(row, "numero"),
        data_transferencia: text(row, "data_transferencia"),
        conta_origem_nome: text(row, "conta_origem_nome"),
        conta_destino_nome: text(row, "conta_destino_nome"),
        valor: text(row, "valor"),
        descricao: text(row, "descricao"),
        usuario_nome: text(row, "usuario_nome"),
        estornada_em: nullable(row, "estornada_em"),
        motivo_estorno: text(row, "motivo_estorno"),
      })),
    };
  });
export const createTransfer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => transferSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { companyId, ...values } = data;
    // One transaction records the transfer and both movements (out of A, into B).
    const result = await context.supabase.rpc("finance_transfer", {
      _empresa: companyId,
      _dados: values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível registrar a transferência."));
    return { id: result.data };
  });
export const reverseTransfer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => reverseSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("finance_reverse_transfer", {
      _empresa: data.companyId,
      _id: data.id,
      _motivo: data.motivo,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível estornar a transferência."));
    return { ok: true };
  });
export const cashFlow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => cashFlowSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("finance_cash_flow", {
      _empresa: data.companyId,
      _de: data.de,
      _ate: data.ate,
      _conta: orNull(data.conta),
      _categoria: orNull(data.categoria),
      _tipo: data.tipo,
      _visao: data.visao,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar o fluxo de caixa."));
    const row = result.data as Row;
    return {
      saldo_inicial: text(row, "saldo_inicial"),
      atrasado_entradas: text(row, "atrasado_entradas"),
      atrasado_saidas: text(row, "atrasado_saidas"),
      periodos: rows(row["periodos"]).map((item) => ({
        inicio: text(item, "inicio"),
        entradas: text(item, "entradas"),
        saidas: text(item, "saidas"),
        previsto_entradas: text(item, "previsto_entradas"),
        previsto_saidas: text(item, "previsto_saidas"),
      })),
    };
  });
export const financeCategories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => companySchema.parse(input))
  .handler(async ({ data, context }) => {
    // Read through row-level security: without a finance permission the list is empty.
    const result = await context.supabase
      .from("categorias_financeiras")
      .select("id,nome,tipo,categoria_pai_id,descricao,status,investimento")
      .eq("empresa_id", data.companyId)
      .order("nome")
      .limit(1000);
    if (result.error) throw new Error("Não foi possível carregar as categorias financeiras.");
    return (result.data ?? []).map((row) => ({ ...row, tipo: row.tipo as CategoryType }));
  });
export const saveCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => categorySchema.parse(input))
  .handler(async ({ data, context }) => {
    const { companyId, id, ...values } = data;
    const result = await context.supabase.rpc("save_finance_category", {
      _empresa: companyId,
      _id: id as unknown as string,
      _dados: values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível salvar a categoria."));
    return { id: result.data };
  });
export const postOrderFinance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Idempotent in the database: an order never gets a second active financial document.
    const result = await context.supabase.rpc("post_order_finance", {
      _empresa: data.companyId,
      _pedido: data.id,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível gerar as contas do pedido."));
    return { id: result.data ?? null };
  });
type StatementMovement = {
  id: string;
  data: string;
  descricao: string;
  origem: string;
  sentido: number;
  valor: string;
};
const movement = (row: Row): StatementMovement => ({
  id: text(row, "id"),
  data: text(row, "data"),
  descricao: text(row, "descricao"),
  origem: text(row, "origem"),
  sentido: Number(row["sentido"] ?? 1),
  valor: text(row, "valor"),
});
export const statementReconciliation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => reconciliationSchema.parse(input))
  .handler(async ({ data, context }) => {
    // One permission-checked read: accounts, summary, bank lines with their matches, and imports.
    const result = await context.supabase.rpc("statement_reconciliation", {
      _empresa: data.companyId,
      _conta: orNull(data.conta),
      _situacao: data.situacao,
      _de: orNull(data.de),
      _ate: orNull(data.ate),
      _limit: PAGE,
      _offset: (data.page - 1) * PAGE,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar a conciliação bancária."));
    const row = result.data as Row;
    const summary = (row["resumo"] ?? {}) as Row;
    return {
      pageSize: PAGE,
      total: Number(row["total"] ?? 0),
      movimentosLivres: Number(row["movimentos_livres"] ?? 0),
      contas: rows(row["contas"]).map((item) => ({
        id: text(item, "id"),
        descricao: text(item, "descricao"),
        status: text(item, "status"),
        pendentes: Number(item["pendentes"] ?? 0),
      })),
      resumo: {
        pendentes: Number(summary["pendentes"] ?? 0),
        conciliados: Number(summary["conciliados"] ?? 0),
        ignorados: Number(summary["ignorados"] ?? 0),
        pendente_entradas: text(summary, "pendente_entradas") || "0.00",
        pendente_saidas: text(summary, "pendente_saidas") || "0.00",
      },
      rows: rows(row["rows"]).map((item) => ({
        id: text(item, "id"),
        data: text(item, "data"),
        descricao: text(item, "descricao"),
        documento: text(item, "documento"),
        sentido: Number(item["sentido"] ?? 1),
        valor: text(item, "valor"),
        status: text(item, "status"),
        conciliado_por_nome: text(item, "conciliado_por_nome"),
        compativeis: Number(item["compativeis"] ?? 0),
        movimentos: rows(item["movimentos"]).map(movement),
      })),
      importacoes: rows(row["importacoes"]).map((item) => ({
        id: text(item, "id"),
        numero: text(item, "numero"),
        arquivo: text(item, "arquivo"),
        lancamentos: Number(item["lancamentos"] ?? 0),
        duplicados: Number(item["duplicados"] ?? 0),
        periodo_inicio: nullable(item, "periodo_inicio"),
        periodo_fim: nullable(item, "periodo_fim"),
        usuario_nome: text(item, "usuario_nome"),
        created_at: text(item, "created_at"),
      })),
    };
  });
export const statementCandidates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("statement_candidates", {
      _empresa: data.companyId,
      _lancamento: data.id,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível carregar os movimentos."));
    return rows(result.data).map((item) => ({ ...movement(item), exato: item["exato"] === true }));
  });
export const importStatement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => statementImportSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { companyId, ...values } = data;
    // One transaction stores the import and its lines; lines already imported are skipped.
    const result = await context.supabase.rpc("import_bank_statement", {
      _empresa: companyId,
      _dados: values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível importar o extrato."));
    const row = result.data as Row;
    return {
      numero: text(row, "numero"),
      importados: Number(row["importados"] ?? 0),
      duplicados: Number(row["duplicados"] ?? 0),
    };
  });
export const reconcileEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => reconcileSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("reconcile_statement_entry", {
      _empresa: data.companyId,
      _lancamento: data.id,
      _movimentos: data.movimentos,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível conciliar o lançamento."));
    return { ok: true };
  });
export const unreconcileEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("unreconcile_statement_entry", {
      _empresa: data.companyId,
      _lancamento: data.id,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível desfazer a conciliação."));
    return { ok: true };
  });
export const ignoreEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ignoreEntrySchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("ignore_statement_entry", {
      _empresa: data.companyId,
      _lancamento: data.id,
      _ignorar: data.ignorar,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível alterar o lançamento."));
    return { ok: true };
  });
export const autoReconcile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => accountActionSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Only unambiguous pairs are matched: same value and direction, dates up to 3 days apart.
    const result = await context.supabase.rpc("auto_reconcile_statement", {
      _empresa: data.companyId,
      _conta: data.conta,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível conciliar automaticamente."));
    return { conciliados: Number(result.data ?? 0) };
  });
export const deleteStatementImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("delete_statement_import", {
      _empresa: data.companyId,
      _id: data.id,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível excluir a importação."));
    return { ok: true };
  });
