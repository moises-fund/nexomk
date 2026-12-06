import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { InventoryStatus, MovementType, Situation, TransferStatus } from "./config";
import {
  countSchema,
  detailSchema,
  inventoryActionSchema,
  inventoryStartSchema,
  kardexSchema,
  listSchema,
  locationSchema,
  manualSchema,
  movementsSchema,
  orderStockSchema,
  positionSchema,
  reverseSchema,
  transferActionSchema,
  transferSchema,
} from "./validation";
type Row = Record<string, unknown>;
type Db = SupabaseClient<Database>;
const text = (row: Row, key: string) => (row[key] == null ? "" : String(row[key]));
const nullable = (row: Row, key: string) => (row[key] == null ? null : String(row[key]));
const rows = (data: unknown) => (data ?? []) as unknown as Row[];
const PAGE = 25;
// Company-local day bounds (Brasília time) for date filters over timestamps.
const dayStart = (date: string) => `${date}T00:00:00-03:00`;
const dayEnd = (date: string) => `${date}T23:59:59.999-03:00`;
function failure(error: { code?: string; message?: string } | null, fallback: string) {
  if (error?.code === "NX001" && error.message) return error.message;
  if (error?.code === "42501") return error.message || "Você não tem permissão para esta ação.";
  if (error?.code === "23505") return "Esta operação já foi registrada.";
  if (error?.code === "23503") return "Um cadastro vinculado não foi encontrado nesta empresa.";
  return fallback;
}
async function allowed(db: Db, module: string, companyId: string, action = "visualizar") {
  const result = await db.rpc("allowed_companies", { _modulo: module, _acao: action });
  return !result.error && !!result.data?.includes(companyId);
}
const company = z.object({ companyId: z.uuid() });
export const stockLocations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => company.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase
      .from("estoque_locais")
      .select("id,nome,descricao,padrao,status")
      .eq("empresa_id", data.companyId)
      .order("padrao", { ascending: false })
      .order("nome")
      .limit(500);
    if (result.error) throw new Error("Não foi possível carregar os locais de estoque.");
    return result.data ?? [];
  });
export const stockCategories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => company.parse(input))
  .handler(async ({ data, context }) => {
    // Read through row-level security: without access to categories the filter is just empty.
    const result = await context.supabase
      .from("categorias")
      .select("id,nome")
      .eq("empresa_id", data.companyId)
      .eq("status", "ativo")
      .order("nome")
      .limit(500);
    return (result.data ?? []).map((row) => ({ value: row.id, label: row.nome }));
  });
export const saveLocation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => locationSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { companyId, id, ...values } = data;
    const result = await context.supabase.rpc("save_stock_location", {
      _empresa: companyId,
      // A null id creates a new location; the generated argument type omits null.
      _id: id as unknown as string,
      _dados: values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível salvar o local de estoque."));
    return { id: result.data };
  });
export const stockPosition = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => positionSchema.parse(input))
  .handler(async ({ data, context }) => {
    // The database function checks the permission and derives the status from the balance.
    const result = await context.supabase.rpc("stock_position", {
      _empresa: data.companyId,
      _q: data.q,
      _categoria: (data.categoria || null) as unknown as string,
      _situacao: data.situacao,
      _local: (data.local || null) as unknown as string,
      _limit: data.pageSize,
      _offset: (data.page - 1) * data.pageSize,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível carregar o estoque."));
    const found = rows(result.data);
    return {
      total: Number(found[0]?.["total"] ?? 0),
      rows: found.map((row) => ({
        produto_id: text(row, "produto_id"),
        codigo: text(row, "codigo"),
        descricao: text(row, "descricao"),
        categoria: text(row, "categoria"),
        unidade: text(row, "unidade"),
        quantidade: text(row, "quantidade"),
        estoque_minimo: text(row, "estoque_minimo"),
        estoque_maximo: text(row, "estoque_maximo"),
        custo_medio: text(row, "custo_medio"),
        situacao: text(row, "situacao") as Situation,
      })),
    };
  });
const movementColumns = [
  "id",
  "documento_id",
  "data_movimento",
  "tipo",
  "documento",
  "documento_numero",
  "usuario_nome",
  "produto_codigo",
  "produto_descricao",
  "unidade",
  "local_nome",
  "sentido",
  "quantidade::text",
  "custo_unitario::text",
  "saldo_local::text",
  "saldo_produto::text",
].join(",");
const movement = (row: Row) => ({
  id: text(row, "id"),
  documento_id: text(row, "documento_id"),
  data_movimento: text(row, "data_movimento"),
  tipo: text(row, "tipo") as MovementType,
  documento: text(row, "documento"),
  documento_numero: text(row, "documento_numero"),
  usuario_nome: text(row, "usuario_nome"),
  produto_codigo: text(row, "produto_codigo"),
  produto_descricao: text(row, "produto_descricao"),
  unidade: text(row, "unidade"),
  local_nome: text(row, "local_nome"),
  entrada: Number(row["sentido"]) === 1,
  quantidade: text(row, "quantidade"),
  custo_unitario: text(row, "custo_unitario"),
  saldo_local: text(row, "saldo_local"),
  saldo_produto: text(row, "saldo_produto"),
});
export const stockKardex = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => kardexSchema.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    if (!(await allowed(db, "estoque-atual", data.companyId)))
      throw new Error("Você não tem permissão para visualizar o estoque.");
    let query = db
      .from("estoque_movimentacoes")
      .select(movementColumns, { count: "exact" })
      .eq("empresa_id", data.companyId)
      .eq("produto_id", data.produtoId);
    if (data.local) query = query.eq("local_id", data.local);
    if (data.de) query = query.gte("data_movimento", dayStart(data.de));
    if (data.ate) query = query.lte("data_movimento", dayEnd(data.ate));
    const from = (data.page - 1) * PAGE;
    const [list, balance, latest, product] = await Promise.all([
      query.order("ordem", { ascending: data.ordem === "antigas" }).range(from, from + PAGE - 1),
      db
        .from("estoque_produtos")
        .select("quantidade::text,custo_medio::text")
        .eq("empresa_id", data.companyId)
        .eq("produto_id", data.produtoId)
        .maybeSingle(),
      db
        .from("estoque_movimentacoes")
        .select("produto_codigo,produto_descricao,unidade")
        .eq("empresa_id", data.companyId)
        .eq("produto_id", data.produtoId)
        .order("ordem", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("produtos")
        .select("codigo_interno,descricao")
        .eq("empresa_id", data.companyId)
        .eq("id", data.produtoId)
        .maybeSingle(),
    ]);
    if (list.error || balance.error) throw new Error("Não foi possível carregar o kardex.");
    const totals = (balance.data ?? {}) as unknown as Row;
    return {
      produto: {
        codigo: product.data?.codigo_interno ?? latest.data?.produto_codigo ?? "",
        descricao: product.data?.descricao ?? latest.data?.produto_descricao ?? "Produto",
        unidade: latest.data?.unidade ?? "",
        quantidade: text(totals, "quantidade") || "0.000",
        custo_medio: text(totals, "custo_medio") || "0.0000",
      },
      total: list.count ?? 0,
      pageSize: PAGE,
      rows: rows(list.data).map(movement),
    };
  });
const documentColumns =
  "id,numero,tipo,origem,origem_id,documento,motivo,observacao,quantidade_itens,data_movimento,usuario_nome,estorno_de,estornado_por,estornado_em";
const document = (row: Row) => ({
  id: text(row, "id"),
  numero: text(row, "numero"),
  tipo: text(row, "tipo") as MovementType,
  origem: text(row, "origem"),
  origem_id: nullable(row, "origem_id"),
  documento: text(row, "documento"),
  motivo: text(row, "motivo"),
  observacao: text(row, "observacao"),
  quantidade_itens: Number(row["quantidade_itens"] ?? 0),
  data_movimento: text(row, "data_movimento"),
  usuario_nome: text(row, "usuario_nome"),
  estorno: row["estorno_de"] != null,
  estornado: row["estornado_por"] != null,
  estornado_em: nullable(row, "estornado_em"),
});
export const listMovements = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => movementsSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (!(await allowed(context.supabase, "movimentacoes", data.companyId)))
      throw new Error("Você não tem permissão para visualizar as movimentações.");
    let query = context.supabase
      .from("estoque_documentos")
      .select(documentColumns, { count: "exact" })
      .eq("empresa_id", data.companyId);
    if (data.tipo !== "todos") query = query.eq("tipo", data.tipo);
    if (data.de) query = query.gte("data_movimento", dayStart(data.de));
    if (data.ate) query = query.lte("data_movimento", dayEnd(data.ate));
    const from = (data.page - 1) * data.pageSize;
    const result = await query
      .order("numero", { ascending: false })
      .range(from, from + data.pageSize - 1);
    if (result.error) throw new Error("Não foi possível carregar as movimentações.");
    return { total: result.count ?? 0, rows: rows(result.data).map(document) };
  });
export const getMovement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const [header, lines] = await Promise.all([
      db
        .from("estoque_documentos")
        .select(documentColumns)
        .eq("empresa_id", data.companyId)
        .eq("id", data.id)
        .maybeSingle(),
      db
        .from("estoque_movimentacoes")
        .select(movementColumns)
        .eq("empresa_id", data.companyId)
        .eq("documento_id", data.id)
        .order("sequencia")
        .limit(1000),
    ]);
    if (header.error || lines.error) throw new Error("Não foi possível carregar a movimentação.");
    if (!header.data) throw new Error("Movimentação não encontrada.");
    return {
      ...document(header.data as unknown as Row),
      linhas: rows(lines.data).map(movement),
    };
  });
export const postManual = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => manualSchema.parse(input))
  .handler(async ({ data, context }) => {
    // One database transaction validates the balance, writes the movement and updates the stock.
    const { companyId, ...values } = data;
    const result = await context.supabase.rpc("stock_manual", {
      _empresa: companyId,
      _dados: values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível registrar a movimentação."));
    return { id: result.data };
  });
export const reverseMovement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => reverseSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("stock_reverse", {
      _empresa: data.companyId,
      _documento: data.id,
      _motivo: data.motivo,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível estornar a movimentação."));
    return { id: result.data };
  });
export const listTransfers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => listSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (!(await allowed(context.supabase, "transferencias", data.companyId)))
      throw new Error("Você não tem permissão para visualizar as transferências.");
    const from = (data.page - 1) * PAGE;
    const result = await context.supabase
      .from("estoque_transferencias")
      .select(
        "id,numero,local_origem_nome,local_destino_nome,data_transferencia,status,quantidade_itens,criado_por_nome",
        { count: "exact" },
      )
      .eq("empresa_id", data.companyId)
      .order("numero", { ascending: false })
      .range(from, from + PAGE - 1);
    if (result.error) throw new Error("Não foi possível carregar as transferências.");
    return {
      total: result.count ?? 0,
      pageSize: PAGE,
      rows: (result.data ?? []).map((row) => ({
        ...row,
        numero: String(row.numero),
        status: row.status as TransferStatus,
      })),
    };
  });
export const getTransfer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const [header, items] = await Promise.all([
      db
        .from("estoque_transferencias")
        .select(
          "id,numero,local_origem_nome,local_destino_nome,data_transferencia,observacao,status,criado_por_nome,created_at,efetivado_em,efetivado_por_nome,cancelado_em",
        )
        .eq("empresa_id", data.companyId)
        .eq("id", data.id)
        .maybeSingle(),
      db
        .from("estoque_transferencia_itens")
        .select("id,produto_codigo,produto_descricao,unidade,quantidade::text")
        .eq("empresa_id", data.companyId)
        .eq("transferencia_id", data.id)
        .order("sequencia"),
    ]);
    if (header.error || items.error) throw new Error("Não foi possível carregar a transferência.");
    if (!header.data) throw new Error("Transferência não encontrada.");
    return {
      ...header.data,
      numero: String(header.data.numero),
      status: header.data.status as TransferStatus,
      itens: rows(items.data).map((item) => ({
        id: text(item, "id"),
        produto_codigo: text(item, "produto_codigo"),
        produto_descricao: text(item, "produto_descricao"),
        unidade: text(item, "unidade"),
        quantidade: text(item, "quantidade"),
      })),
    };
  });
export const saveTransfer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => transferSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { companyId, ...values } = data;
    const result = await context.supabase.rpc("save_stock_transfer", {
      _empresa: companyId,
      _dados: values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível salvar a transferência."));
    return { id: result.data };
  });
export const changeTransfer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => transferActionSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Posting writes the exit at the origin and the entry at the destination in one transaction.
    const result = await context.supabase.rpc("change_stock_transfer", {
      _empresa: data.companyId,
      _id: data.id,
      _acao: data.acao,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível alterar a transferência."));
    return { status: result.data };
  });
export const listInventories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => listSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (!(await allowed(context.supabase, "inventario", data.companyId)))
      throw new Error("Você não tem permissão para visualizar os inventários.");
    const from = (data.page - 1) * PAGE;
    const result = await context.supabase
      .from("estoque_inventarios")
      .select(
        "id,numero,local_nome,status,quantidade_itens,iniciado_em,iniciado_por_nome,aprovado_em,aprovado_por_nome",
        { count: "exact" },
      )
      .eq("empresa_id", data.companyId)
      .order("numero", { ascending: false })
      .range(from, from + PAGE - 1);
    if (result.error) throw new Error("Não foi possível carregar os inventários.");
    return {
      total: result.count ?? 0,
      pageSize: PAGE,
      rows: (result.data ?? []).map((row) => ({
        ...row,
        numero: String(row.numero),
        status: row.status as InventoryStatus,
      })),
    };
  });
export const getInventory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("stock_inventory_detail", {
      _empresa: data.companyId,
      _id: data.id,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível carregar o inventário."));
    if (!result.data) throw new Error("Inventário não encontrado.");
    const row = result.data as unknown as Row;
    return {
      id: text(row, "id"),
      numero: text(row, "numero"),
      status: text(row, "status") as InventoryStatus,
      local_nome: text(row, "local_nome"),
      observacao: text(row, "observacao"),
      iniciado_em: nullable(row, "iniciado_em"),
      iniciado_por_nome: text(row, "iniciado_por_nome"),
      aprovado_em: nullable(row, "aprovado_em"),
      aprovado_por_nome: text(row, "aprovado_por_nome"),
      cancelado_em: nullable(row, "cancelado_em"),
      cancelado_por_nome: text(row, "cancelado_por_nome"),
      itens: rows(row["itens"]).map((item) => ({
        id: text(item, "id"),
        produto_codigo: text(item, "produto_codigo"),
        produto_descricao: text(item, "produto_descricao"),
        unidade: text(item, "unidade"),
        quantidade_sistema: text(item, "quantidade_sistema"),
        quantidade_contada: nullable(item, "quantidade_contada"),
        diferenca: nullable(item, "diferenca"),
      })),
    };
  });
export const startInventory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inventoryStartSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { companyId, ...values } = data;
    const result = await context.supabase.rpc("start_stock_inventory", {
      _empresa: companyId,
      _dados: values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível iniciar o inventário."));
    return { id: result.data };
  });
export const countInventory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => countSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("count_stock_inventory", {
      _empresa: data.companyId,
      _id: data.id,
      _contagens: data.contagens,
    });
    if (result.error) throw new Error(failure(result.error, "Não foi possível salvar a contagem."));
    return { saved: result.data ?? 0 };
  });
export const closeInventory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inventoryActionSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Differences become stock movements only here, after an explicit approval.
    const result = await context.supabase.rpc("close_stock_inventory", {
      _empresa: data.companyId,
      _id: data.id,
      _acao: data.acao,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível encerrar o inventário."));
    return { status: result.data };
  });
export const postOrderStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => orderStockSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Idempotent: an order that was already posted returns its existing stock document.
    const result = await context.supabase.rpc("post_order_stock", {
      _empresa: data.companyId,
      _pedido: data.id,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível lançar o pedido no estoque."));
    return { id: result.data };
  });
