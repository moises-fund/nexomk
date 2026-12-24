import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { orderMeta, type OrderStatus } from "./config";
import type { PriceOrigin } from "@/modules/pricing/config";
import {
  detailSchema,
  orderListSchema,
  pickerSchema,
  saveOrderSchema,
  statusSchema,
  stockAvailableSchema,
} from "./validation";
type Row = Record<string, unknown>;
const text = (row: Row, key: string) => (row[key] == null ? "" : String(row[key]));
const nullable = (row: Row, key: string) => (row[key] == null ? null : String(row[key]));
const rows = (data: unknown) => (data ?? []) as unknown as Row[];
function failure(error: { code?: string; message?: string } | null, fallback: string) {
  if (error?.code === "NX001" && error.message) return error.message;
  if (error?.code === "42501") return "Você não tem permissão para esta ação.";
  if (error?.code === "23503")
    return "Um cadastro vinculado ao pedido não foi encontrado nesta empresa.";
  if (error?.code === "23514" || error?.code === "22003" || error?.code === "22007")
    return "Confira os valores e as datas do pedido.";
  return fallback;
}
async function allowed(
  db: SupabaseClient<Database>,
  module: string,
  action: string,
  companyId: string,
) {
  const result = await db.rpc("allowed_companies", { _modulo: module, _acao: action });
  return !result.error && !!result.data?.includes(companyId);
}
export const listOrders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => orderListSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (
      !(await allowed(context.supabase, orderMeta[data.kind].module, "visualizar", data.companyId))
    )
      throw new Error("Você não tem permissão para visualizar estes pedidos.");
    const columns = [
      "id",
      "numero",
      "data_pedido",
      "parceiro_nome",
      "quantidade_itens",
      "valor_liquido::text",
      "status",
      "vendedor_nome",
      "origem",
    ].join(",");
    let query = context.supabase
      .from("pedidos")
      .select(columns, { count: "exact" })
      .eq("empresa_id", data.companyId)
      .eq("tipo", data.kind);
    if (data.status !== "todos") query = query.eq("status", data.status);
    if (data.numero) query = query.eq("numero", Number(data.numero));
    // The partner of any order may be a customer or a supplier.
    if (data.parceiro)
      query = query.or(`cliente_id.eq.${data.parceiro},fornecedor_id.eq.${data.parceiro}`);
    if (data.de) query = query.gte("data_pedido", data.de);
    if (data.ate) query = query.lte("data_pedido", data.ate);
    const from = (data.page - 1) * data.pageSize;
    const result = await query
      .order("numero", { ascending: false })
      .range(from, from + data.pageSize - 1);
    if (result.error) throw new Error("Não foi possível carregar os pedidos.");
    return {
      total: result.count ?? 0,
      rows: rows(result.data).map((row) => ({
        id: text(row, "id"),
        numero: text(row, "numero"),
        data_pedido: text(row, "data_pedido"),
        parceiro_nome: text(row, "parceiro_nome"),
        quantidade_itens: Number(row["quantidade_itens"] ?? 0),
        valor_liquido: text(row, "valor_liquido"),
        status: text(row, "status") as OrderStatus,
        vendedor_nome: text(row, "vendedor_nome"),
        origem: text(row, "origem") as "erp" | "mobile",
      })),
    };
  });
export const getOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    if (!(await allowed(db, orderMeta[data.kind].module, "visualizar", data.companyId)))
      throw new Error("Você não tem permissão para visualizar este pedido.");
    const headerColumns = [
      "id",
      "numero",
      "status",
      "cliente_id",
      "fornecedor_id",
      "parceiro_nome",
      "parceiro_documento",
      "data_pedido",
      "previsao_entrega",
      "condicao_pagamento",
      "observacoes",
      "valor_total::text",
      "desconto::text",
      "acrescimo::text",
      "valor_liquido::text",
      "motivo_cancelamento",
      "cancelado_em",
      "status_antes_cancelamento",
      "updated_at",
      "vendedor_nome",
      "origem",
      "tabela_preco_id",
      "autorizacao_status",
      "autorizacao_percentual::text",
      "autorizado_por_nome",
      "autorizado_em",
    ].join(",");
    const itemColumns = [
      "id",
      "produto_id",
      "produto_codigo",
      "produto_descricao",
      "unidade",
      "quantidade::text",
      "preco_unitario::text",
      "desconto::text",
      "acrescimo::text",
      "subtotal::text",
      "tabela_preco_nome",
      "preco_origem",
      "preco_tabela::text",
      "faixa_quantidade::text",
      "preco_justificativa",
      "preco_alterado_por_nome",
    ].join(",");
    const parcelColumns =
      "id,numero,vencimento,valor::text,forma_pagamento_id,forma_pagamento_nome";
    const historyColumns = "id,evento,status_anterior,status_novo,motivo,usuario_nome,created_at";
    const [header, items, parcels, history, stock, finance] = await Promise.all([
      db
        .from("pedidos")
        .select(headerColumns)
        .eq("empresa_id", data.companyId)
        .eq("tipo", data.kind)
        .eq("id", data.id)
        .maybeSingle(),
      db.from("pedido_itens").select(itemColumns).eq("pedido_id", data.id).order("sequencia"),
      db.from("pedido_parcelas").select(parcelColumns).eq("pedido_id", data.id).order("numero"),
      db
        .from("pedido_historico")
        .select(historyColumns)
        .eq("pedido_id", data.id)
        .order("created_at", { ascending: false }),
      // Stock posting of this order (at most one), read through a permission-checked function.
      db.rpc("order_stock_state", { _empresa: data.companyId, _pedido: data.id }),
      // Financial document generated by this order (the order itself is not the account).
      db.rpc("order_finance_state", { _empresa: data.companyId, _pedido: data.id }),
    ]);
    if (header.error || items.error || parcels.error || history.error)
      throw new Error("Não foi possível carregar o pedido.");
    if (!header.data) throw new Error("Pedido não encontrado.");
    const row = header.data as unknown as Row;
    // Phone and payment term come from the customer registry, so they follow its permission.
    const clientId = nullable(row, "cliente_id");
    const supplierId = clientId ? null : nullable(row, "fornecedor_id");
    const partner = clientId
      ? await db
          .from("clientes")
          .select("telefone,prazo_pagamento")
          .eq("empresa_id", data.companyId)
          .eq("id", clientId)
          .maybeSingle()
      : null;
    const supplier = supplierId
      ? await db
          .from("fornecedores")
          .select("telefone")
          .eq("empresa_id", data.companyId)
          .eq("id", supplierId)
          .maybeSingle()
      : null;
    const posting = (stock.data ?? null) as Row | null;
    const account = (finance.data ?? null) as Row | null;
    return {
      financeiro: account
        ? {
            numero: text(account, "numero"),
            tipo: text(account, "tipo") as "pagar" | "receber",
            status: text(account, "status"),
            parcelas: Number(account["parcelas"] ?? 0),
            valor_original: text(account, "valor_original"),
            valor_baixado: text(account, "valor_baixado"),
            saldo: text(account, "saldo"),
          }
        : null,
      estoque: posting
        ? {
            numero: text(posting, "numero"),
            lancado_em: text(posting, "lancado_em"),
            usuario_nome: text(posting, "usuario_nome"),
            estornado: posting["estornado"] === true,
            estornado_em: nullable(posting, "estornado_em"),
          }
        : null,
      id: text(row, "id"),
      vendedor_nome: text(row, "vendedor_nome"),
      origem: text(row, "origem") as "erp" | "mobile",
      tabela_preco_id: text(row, "tabela_preco_id"),
      autorizacao: {
        status: text(row, "autorizacao_status") as "" | "pendente" | "autorizada",
        percentual: text(row, "autorizacao_percentual"),
        por: text(row, "autorizado_por_nome"),
        em: nullable(row, "autorizado_em"),
      },
      numero: text(row, "numero"),
      status: text(row, "status") as OrderStatus,
      parceiro_id: clientId ?? supplierId ?? "",
      parceiro_origem: (clientId ? "clientes" : "fornecedores") as "clientes" | "fornecedores",
      parceiro_nome: text(row, "parceiro_nome"),
      parceiro_documento: text(row, "parceiro_documento"),
      parceiro_telefone: partner?.data?.telefone ?? supplier?.data?.telefone ?? "",
      parceiro_prazo: partner?.data?.prazo_pagamento ?? "",
      data_pedido: text(row, "data_pedido"),
      previsao_entrega: nullable(row, "previsao_entrega"),
      condicao_pagamento: text(row, "condicao_pagamento"),
      observacoes: text(row, "observacoes"),
      valor_total: text(row, "valor_total"),
      desconto: text(row, "desconto"),
      acrescimo: text(row, "acrescimo"),
      valor_liquido: text(row, "valor_liquido"),
      motivo_cancelamento: text(row, "motivo_cancelamento"),
      cancelado_em: nullable(row, "cancelado_em"),
      status_antes_cancelamento: nullable(row, "status_antes_cancelamento"),
      updated_at: text(row, "updated_at"),
      itens: rows(items.data).map((item) => ({
        id: text(item, "id"),
        produto_id: text(item, "produto_id"),
        produto_codigo: text(item, "produto_codigo"),
        produto_descricao: text(item, "produto_descricao"),
        unidade: text(item, "unidade"),
        quantidade: text(item, "quantidade"),
        preco_unitario: text(item, "preco_unitario"),
        desconto: text(item, "desconto"),
        acrescimo: text(item, "acrescimo"),
        subtotal: text(item, "subtotal"),
        tabela_preco_nome: text(item, "tabela_preco_nome"),
        preco_origem: text(item, "preco_origem") as "" | PriceOrigin,
        preco_tabela: nullable(item, "preco_tabela"),
        faixa_quantidade: nullable(item, "faixa_quantidade"),
        preco_justificativa: text(item, "preco_justificativa"),
        preco_alterado_por_nome: text(item, "preco_alterado_por_nome"),
      })),
      parcelas: rows(parcels.data).map((parcel) => ({
        id: text(parcel, "id"),
        numero: Number(parcel["numero"] ?? 0),
        vencimento: text(parcel, "vencimento"),
        valor: text(parcel, "valor"),
        forma_pagamento_id: nullable(parcel, "forma_pagamento_id"),
        forma_pagamento_nome: text(parcel, "forma_pagamento_nome"),
      })),
      historico: rows(history.data).map((event) => ({
        id: text(event, "id"),
        evento: text(event, "evento"),
        status_anterior: nullable(event, "status_anterior"),
        status_novo: text(event, "status_novo"),
        motivo: text(event, "motivo"),
        usuario_nome: text(event, "usuario_nome"),
        created_at: text(event, "created_at"),
      })),
    };
  });
export const saveOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveOrderSchema.parse(input))
  .handler(async ({ data, context }) => {
    // The database function checks the permission, validates every value and
    // writes header, items, installments, history and audit in one transaction.
    const result = await context.supabase.rpc("save_order", {
      _empresa: data.companyId,
      _tipo: data.kind,
      // A null id creates a new draft; the generated argument type omits null.
      _id: data.id as unknown as string,
      _dados: data.values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível salvar o pedido."));
    return { id: result.data };
  });
export const changeOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => statusSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("change_order_status", {
      _empresa: data.companyId,
      _id: data.id,
      _status: data.status,
      _motivo: data.motivo,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível alterar o status do pedido."));
    return { status: result.data };
  });
export const orderPicker = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => pickerSchema.parse(input))
  .handler(async ({ data, context }) => {
    // Reads go through row-level security: without permission on the registry
    // the list simply comes back empty.
    const db = context.supabase;
    const products = data.source === "produtos";
    const columns = products
      ? "id,codigo_interno,descricao,unidade_medida_id,preco_custo::text,preco_venda::text,status"
      : `id,nome,cpf_cnpj,status${data.source === "clientes" ? ",prazo_pagamento" : ""}`;
    // A selected partner may live in the other registry (customer or supplier).
    const other = data.source === "clientes" ? "fornecedores" : "clientes";
    let query = db
      .from(data.source)
      .select(columns, { count: "exact" })
      .eq("empresa_id", data.companyId)
      .eq("status", "ativo");
    if (data.q)
      query = products
        ? query.or(`descricao.ilike.%${data.q}%,codigo_interno.ilike.%${data.q}%`)
        : query.ilike("nome", `%${data.q}%`);
    const [result, selected] = await Promise.all([
      query
        .order(products ? "descricao" : "nome")
        .order("id")
        .range((data.page - 1) * 20, data.page * 20 - 1),
      data.selected
        ? db
            .from(data.source)
            .select(columns)
            .eq("empresa_id", data.companyId)
            .eq("id", data.selected)
            .maybeSingle()
        : null,
    ]);
    if (result.error || selected?.error) throw new Error("Não foi possível carregar as opções.");
    const fallback =
      data.selected && !products && !selected?.data
        ? await db
            .from(other)
            .select("id,nome,cpf_cnpj,status")
            .eq("empresa_id", data.companyId)
            .eq("id", data.selected)
            .maybeSingle()
        : null;
    const found = rows(result.data);
    const unitIds = [
      ...new Set(found.map((row) => nullable(row, "unidade_medida_id")).filter((id) => !!id)),
    ] as string[];
    const units = new Map<string, string>();
    if (products && unitIds.length) {
      const related = await db
        .from("unidades_medida")
        .select("id,unidade")
        .eq("empresa_id", data.companyId)
        .in("id", unitIds);
      for (const unit of related.data ?? []) units.set(unit.id, unit.unidade);
    }
    const option = (row: Row, origem: typeof data.source = data.source) => ({
      origem,
      value: text(row, "id"),
      label: products
        ? `${text(row, "codigo_interno")} — ${text(row, "descricao")}`
        : `${text(row, "nome")}${row["status"] === "inativo" ? " (inativo)" : ""}`,
      unidade: units.get(text(row, "unidade_medida_id")) ?? "",
      preco_custo: products ? text(row, "preco_custo") : "",
      preco_venda: products ? text(row, "preco_venda") : "",
      prazo: text(row, "prazo_pagamento"),
    });
    return {
      options: found.map((row) => option(row)),
      total: result.count ?? 0,
      selected: selected?.data
        ? option(selected.data as unknown as Row)
        : fallback?.data
          ? option(fallback.data as unknown as Row, other)
          : null,
    };
  });
/** Stock balance of the order's products in the location orders post to. */
export const orderStockAvailable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => stockAvailableSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("order_stock_available", {
      _empresa: data.companyId,
      _tipo: data.kind,
      _produtos: data.produtos,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível consultar o estoque."));
    const row = result.data as Row;
    const saldos: Record<string, string> = {};
    for (const item of Array.isArray(row["saldos"]) ? (row["saldos"] as Row[]) : [])
      saldos[text(item, "produto_id")] = text(item, "quantidade");
    return { permiteNegativo: row["permite_negativo"] === true, saldos };
  });
export const paymentMethods = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase
      .from("formas_pagamento")
      .select("id,nome")
      .eq("empresa_id", data.companyId)
      .eq("status", "ativo")
      .order("nome")
      .limit(200);
    if (result.error) throw new Error("Não foi possível carregar as formas de pagamento.");
    return (result.data ?? []).map((row) => ({ value: row.id, label: row.nome }));
  });
const list = (value: unknown) => (Array.isArray(value) ? (value as Row[]) : []);
/** Everything the order generated (stock, account, installments, settlements, movements) and who did it. */
export const getOrderTrace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data, context }) => {
    // The database function checks the order permission and hides the parts the user may not view.
    const result = await context.supabase.rpc("order_trace", {
      _empresa: data.companyId,
      _pedido: data.id,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar os documentos do pedido."));
    const row = result.data as Row;
    return {
      verEstoque: row["ver_estoque"] === true,
      verFinanceiro: row["ver_financeiro"] === true,
      estoque: list(row["estoque"]).map((doc) => ({
        id: text(doc, "id"),
        numero: text(doc, "numero"),
        tipo: text(doc, "tipo"),
        data: text(doc, "data"),
        itens: Number(doc["itens"] ?? 0),
        usuario_nome: text(doc, "usuario_nome"),
        estorno: doc["estorno"] === true,
        estornado: doc["estornado"] === true,
      })),
      titulos: list(row["titulos"]).map((title) => ({
        id: text(title, "id"),
        numero: text(title, "numero"),
        tipo: text(title, "tipo") as "pagar" | "receber",
        status: text(title, "status"),
        valor_original: text(title, "valor_original"),
        valor_baixado: text(title, "valor_baixado"),
        saldo: text(title, "saldo"),
        criado_por_nome: text(title, "criado_por_nome"),
        created_at: text(title, "created_at"),
        parcelas: list(title["parcelas"]).map((parcel) => ({
          id: text(parcel, "id"),
          numero: Number(parcel["numero"] ?? 0),
          vencimento: text(parcel, "vencimento"),
          valor_original: text(parcel, "valor_original"),
          saldo: text(parcel, "saldo"),
          status: text(parcel, "status"),
        })),
        baixas: list(title["baixas"]).map((settlement) => ({
          id: text(settlement, "id"),
          numero: text(settlement, "numero"),
          parcela_numero: Number(settlement["parcela_numero"] ?? 0),
          data: text(settlement, "data"),
          valor: text(settlement, "valor"),
          conta_id: text(settlement, "conta_id"),
          conta_nome: text(settlement, "conta_nome"),
          usuario_nome: text(settlement, "usuario_nome"),
          estornada_em: nullable(settlement, "estornada_em"),
          estornada_por_nome: text(settlement, "estornada_por_nome"),
          movimentos: list(settlement["movimentos"]).map((movement) => ({
            id: text(movement, "id"),
            data: text(movement, "data"),
            sentido: Number(movement["sentido"] ?? 1),
            valor: text(movement, "valor"),
            estorno: movement["estorno"] === true,
            conciliado: movement["conciliado"] === true,
          })),
        })),
      })),
      eventos: list(row["eventos"]).map((event) => ({
        id: text(event, "id"),
        quando: text(event, "quando"),
        acao: text(event, "acao"),
        tabela: text(event, "tabela"),
        modulo: text(event, "modulo"),
        usuario_nome: text(event, "usuario_nome"),
      })),
    };
  });
