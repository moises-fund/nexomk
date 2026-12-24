import { createServerFn } from "@tanstack/react-start";
import type { Json } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Mode, PriceOrigin, Situation } from "./config";
import {
  adjustSchema,
  authorizeSchema,
  clientsSchema,
  copySchema,
  duplicateSchema,
  historySchema,
  idSchema,
  itemListSchema,
  itemsSchema,
  linkListSchema,
  linksSchema,
  listSchema,
  orderTablesSchema,
  productsSchema,
  quoteSchema,
  removeSchema,
  scopeSchema,
  statusSchema,
  tableSchema,
} from "./validation";
// Every operation is a permission-checked database function; the screens never read or write the
// price tables directly and never decide which table applies.
type Failure = { code?: string; message?: string } | null;
function failure(error: Failure, fallback: string) {
  if (error?.code === "NX001" && error.message) return error.message;
  if (error?.code === "42501") return "Você não tem permissão para esta ação.";
  return fallback;
}
function unwrap<T>(result: { data: unknown; error: Failure }, fallback: string) {
  if (result.error || result.data == null) throw new Error(failure(result.error, fallback));
  return result.data as T;
}
const run = async (result: PromiseLike<{ error: Failure }>, fallback: string) => {
  const { error } = await result;
  if (error) throw new Error(failure(error, fallback));
  return { ok: true };
};
// The generated argument types omit null, which these functions accept.
const nullable = <T>(value: T | null) => value as T;
export type Tier = { a_partir: string; preco: string };
export type TableRow = {
  id: string;
  codigo: number;
  nome: string;
  descricao: string;
  modalidade: Mode;
  inicio: string;
  fim: string | null;
  situacao: Situation;
  produtos: number;
  vendedores: number;
  clientes: number;
};
export type TableDetail = Omit<TableRow, "vendedores" | "clientes"> & {
  observacoes: string;
  status: "ativa" | "inativa";
  criado_por_nome: string;
  atualizado_por_nome: string;
  created_at: string;
  updated_at: string;
  vendedores: Seller[];
  clientes: { id: string; nome: string; documento: string }[];
};
export type TableItem = {
  id: string;
  produto_id: string;
  codigo: string;
  descricao: string;
  unidade: string;
  produto_status: string;
  preco: string;
  preco_venda: string;
  quantidade_minima: string | null;
  observacao: string;
  status: "ativo" | "inativo";
  faixas: Tier[];
};
export type Seller = { id: string; nome: string; clientes: number };
export type ProductOption = {
  id: string;
  codigo: string;
  descricao: string;
  unidade: string;
  preco_venda: string;
  preco_atual: string | null;
};
export type LinkRow = {
  tabela_id: string;
  codigo: number;
  tabela: string;
  modalidade: Mode;
  inicio: string;
  fim: string | null;
  situacao: Situation;
  vendedor_id: string | null;
  cliente_id: string | null;
  alvo: string;
};
export type HistoryRow = {
  id: string;
  tabela_id: string;
  tabela_nome: string;
  operacao: string;
  alvo: string;
  valor_anterior: string;
  valor_novo: string;
  justificativa: string;
  usuario_nome: string;
  created_at: string;
};
/** Table that applies to an operation, or why none does. */
export type Applicable = {
  situacao: "ok" | "conflito" | "nenhuma";
  motivo: string;
  nome?: string;
  tabela_id?: string;
  origem?: PriceOrigin;
  inicio?: string;
  fim?: string | null;
};
export type Quote = {
  produto_id: string;
  quantidade?: string;
  situacao: "ok" | "minimo" | "conflito" | "sem_preco";
  mensagem: string;
  /** null when there is no price that may be charged. */
  preco: string | null;
  origem?: PriceOrigin;
  motivo?: string;
  tabela_id?: string | null;
  tabela_nome?: string;
  faixa_de?: string | null;
  quantidade_minima?: string | null;
  faixas?: Tier[];
};
export type AdjustPreview = {
  versao: string;
  total: number;
  itens: {
    produto_id: string;
    produto: string;
    atual: string;
    novo: string;
    faixas: { a_partir: string; atual: string; novo: string }[];
  }[];
};
type Page<T> = { total: number; itens: T[] };
export const priceTables = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => listSchema.parse(input))
  .handler(async ({ data: { companyId, ...filters }, context }) =>
    unwrap<Page<TableRow> & { resumo: Partial<Record<Situation, number>> }>(
      await context.supabase.rpc("price_tables", { _empresa: companyId, _f: filters }),
      "Não foi possível carregar as tabelas de preços.",
    ),
  );
export const priceTable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) =>
    unwrap<TableDetail>(
      await context.supabase.rpc("price_table", { _empresa: data.companyId, _id: data.id }),
      "Não foi possível carregar a tabela de preços.",
    ),
  );
export const priceTableItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => itemListSchema.parse(input))
  .handler(async ({ data: { companyId, id, ...filters }, context }) =>
    unwrap<Page<TableItem>>(
      await context.supabase.rpc("price_table_items", { _empresa: companyId, _id: id, _f: filters }),
      "Não foi possível carregar os produtos da tabela.",
    ),
  );
export const priceProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => productsSchema.parse(input))
  .handler(async ({ data, context }) =>
    unwrap<Page<ProductOption>>(
      await context.supabase.rpc("price_products", {
        _empresa: data.companyId,
        _tabela: data.id,
        _q: data.q,
        _codigos: nullable(data.codigos?.map((code) => code.trim().toLowerCase()) ?? null),
        _pagina: data.page,
      }),
      "Não foi possível carregar os produtos.",
    ),
  );
export const priceSellers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scopeSchema.parse(input))
  .handler(async ({ data, context }) =>
    unwrap<Seller[]>(
      await context.supabase.rpc("price_sellers", { _empresa: data.companyId }),
      "Não foi possível carregar os vendedores.",
    ),
  );
export const priceClients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => clientsSchema.parse(input))
  .handler(async ({ data, context }) =>
    unwrap<Page<{ id: string; nome: string; nome_fantasia: string; documento: string }>>(
      await context.supabase.rpc("price_clients", {
        _empresa: data.companyId,
        _q: data.q,
        _pagina: data.page,
      }),
      "Não foi possível carregar os clientes.",
    ),
  );
export const priceLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => linkListSchema.parse(input))
  .handler(async ({ data: { companyId, ...filters }, context }) =>
    unwrap<
      Page<LinkRow> & { conflitos: { cliente_id: string; cliente: string; tabelas: string }[] }
    >(
      await context.supabase.rpc("price_links", { _empresa: companyId, _f: filters }),
      "Não foi possível carregar as vinculações.",
    ),
  );
export const priceHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => historySchema.parse(input))
  .handler(async ({ data: { companyId, ...filters }, context }) =>
    unwrap<Page<HistoryRow>>(
      await context.supabase.rpc("price_history", { _empresa: companyId, _f: filters }),
      "Não foi possível carregar o histórico de preços.",
    ),
  );
export const priceClientInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) =>
    unwrap<{
      aplicada: Applicable;
      vendedores: string[];
      candidatas: { nivel: number; origem: PriceOrigin; nome: string; vinculado: string }[];
    }>(
      await context.supabase.rpc("price_client_info", { _empresa: data.companyId, _cliente: data.id }),
      "Não foi possível consultar a tabela de preços do cliente.",
    ),
  );
export const savePriceTable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => tableSchema.parse(input))
  .handler(async ({ data: { companyId, id, ...values }, context }) => ({
    id: unwrap<string>(
      await context.supabase.rpc("price_table_save", {
        _empresa: companyId,
        _id: nullable(id),
        _dados: values,
      }),
      "Não foi possível salvar a tabela de preços.",
    ),
  }));
export const setPriceTableStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => statusSchema.parse(input))
  .handler(({ data, context }) =>
    run(
      context.supabase.rpc("price_table_status", {
        _empresa: data.companyId,
        _id: data.id,
        _status: data.status,
        _motivo: data.motivo,
      }),
      "Não foi possível alterar a situação da tabela.",
    ),
  );
export const savePriceLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => linksSchema.parse(input))
  .handler(({ data, context }) =>
    run(
      context.supabase.rpc("price_table_links", {
        _empresa: data.companyId,
        _id: data.id,
        _modalidade: data.modalidade,
        _vendedores: data.vendedores,
        _clientes: data.clientes,
        _motivo: data.motivo,
      }),
      "Não foi possível salvar as vinculações.",
    ),
  );
export const duplicatePriceTable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => duplicateSchema.parse(input))
  .handler(async ({ data: { companyId, id, ...values }, context }) => ({
    id: unwrap<string>(
      await context.supabase.rpc("price_table_duplicate", {
        _empresa: companyId,
        _id: id,
        _dados: values,
      }),
      "Não foi possível duplicar a tabela.",
    ),
  }));
export const savePriceItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => itemsSchema.parse(input))
  .handler(async ({ data, context }) => ({
    total: unwrap<number>(
      await context.supabase.rpc("price_items_save", {
        _empresa: data.companyId,
        _tabela: data.id,
        _itens: data.itens as unknown as Json,
        _motivo: data.motivo,
      }),
      "Não foi possível salvar os preços.",
    ),
  }));
export const removePriceItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => removeSchema.parse(input))
  .handler(async ({ data, context }) => ({
    total: unwrap<number>(
      await context.supabase.rpc("price_items_remove", {
        _empresa: data.companyId,
        _tabela: data.id,
        _produtos: data.produtos,
        _motivo: data.motivo,
      }),
      "Não foi possível remover os produtos.",
    ),
  }));
export const copyPriceItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => copySchema.parse(input))
  .handler(async ({ data, context }) => ({
    total: unwrap<number>(
      await context.supabase.rpc("price_items_copy", {
        _empresa: data.companyId,
        _tabela: data.id,
        _origem: data.origem,
        _substituir: data.substituir,
      }),
      "Não foi possível copiar os preços.",
    ),
  }));
/** The same call previews and applies, so what was shown is what gets saved. */
export const adjustPriceItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => adjustSchema.parse(input))
  .handler(async ({ data, context }) =>
    unwrap<AdjustPreview>(
      await context.supabase.rpc("price_items_adjust", {
        _empresa: data.companyId,
        _tabela: data.id,
        _dados: {
          percentual: `${data.tipo === "reducao" ? "-" : ""}${data.percentual}`,
          passo: data.passo,
          faixas: data.faixas,
          produtos: data.produtos,
          versao: data.versao,
          motivo: data.motivo,
        },
        _aplicar: data.aplicar,
      }),
      "Não foi possível calcular o reajuste.",
    ),
  );
export const orderPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => quoteSchema.parse(input))
  .handler(async ({ data: { companyId, orderId, ...values }, context }) =>
    unwrap<{ tabela: Applicable; itens: Quote[] }>(
      await context.supabase.rpc("order_prices", {
        _empresa: companyId,
        _pedido: nullable(orderId),
        _dados: values,
      }),
      "Não foi possível consultar os preços.",
    ),
  );
export const orderPriceTables = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => orderTablesSchema.parse(input))
  .handler(async ({ data, context }) =>
    unwrap<{ id: string; codigo: number; nome: string }[]>(
      await context.supabase.rpc("order_price_tables", {
        _empresa: data.companyId,
        _data: nullable(data.data || null),
      }),
      "Não foi possível carregar as tabelas de preços.",
    ),
  );
export const authorizeOrderPrice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => authorizeSchema.parse(input))
  .handler(({ data, context }) =>
    run(
      context.supabase.rpc("authorize_order_price", {
        _empresa: data.companyId,
        _id: data.id,
        _motivo: data.motivo,
      }),
      "Não foi possível autorizar o desconto.",
    ),
  );
