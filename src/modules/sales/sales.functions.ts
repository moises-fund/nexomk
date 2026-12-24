import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { OrderStatus } from "@/modules/orders/config";
import type { Applicable, Quote } from "@/modules/pricing/pricing.functions";
import {
  clientsSchema,
  idSchema,
  ordersSchema,
  portfolioSchema,
  portfolioSetSchema,
  pricesSchema,
  productsSchema,
  scopeSchema,
  submitSchema,
} from "./validation";
// Every reader below is a permission-checked database function that only returns the signed-in
// seller's own customers and orders; nothing here reads the tables directly.
function failure(error: { code?: string; message?: string } | null, fallback: string) {
  if (error?.code === "NX001" && error.message) return error.message;
  if (error?.code === "42501") return "Você não tem permissão para esta ação.";
  if (error?.code === "23505") return "Este pedido já foi enviado.";
  return fallback;
}
export type SalesOrderRow = {
  id: string;
  numero: number;
  cliente: string;
  data: string;
  valor: string;
  status: OrderStatus;
  itens: number;
  origem: "erp" | "mobile";
};
export type SalesHome = {
  hoje: string;
  vendedor: string;
  usuario: string;
  pode_criar: boolean;
  todos_clientes: boolean;
  clientes: number;
  mes: { quantidade: number; total: string };
  status: Record<OrderStatus, number>;
  recentes: SalesOrderRow[];
};
export type SalesClientRow = {
  id: string;
  nome: string;
  nome_fantasia: string;
  cpf_cnpj: string;
  telefone: string;
  cidade: string;
  uf: string;
};
export type SalesClient = SalesClientRow & {
  tipo_pessoa: string;
  email: string;
  cep: string;
  endereco: string;
  numero: string;
  complemento: string;
  bairro: string;
  prazo_pagamento: string;
  status: string;
  tabela_preco: Applicable;
  resumo: { quantidade: number; total: string; ultimo: string | null };
  pedidos: SalesOrderRow[];
};
export type SalesProduct = {
  id: string;
  codigo: string;
  codigo_barras: string;
  descricao: string;
  categoria: string;
  unidade: string;
  preco_venda: string;
  /** Price of this customer, with the table and quantity tiers it came from. */
  preco: Quote;
  status: string;
  /** null when the seller may not see stock. */
  estoque: string | null;
};
export type SalesOptions = {
  categorias: { id: string; nome: string }[];
  formas: { id: string; nome: string }[];
  permitir_desconto: boolean;
  limite_desconto: number | null;
  acima_limite: "bloquear" | "autorizar";
  pode_alterar_preco: boolean;
  observacoes_padrao: string;
};
export type SalesOrder = {
  id: string;
  numero: number;
  status: OrderStatus;
  origem: "erp" | "mobile";
  vendedor: string;
  cliente_id: string | null;
  cliente: string;
  documento: string;
  telefone: string;
  data: string;
  previsao_entrega: string | null;
  criado_em: string;
  condicao_pagamento: string;
  observacoes: string;
  valor_total: string;
  desconto: string;
  acrescimo: string;
  valor_liquido: string;
  motivo_cancelamento: string;
  autorizacao: "" | "pendente" | "autorizada";
  itens: {
    id: string;
    codigo: string;
    descricao: string;
    unidade: string;
    quantidade: string;
    preco_unitario: string;
    desconto: string;
    acrescimo: string;
    subtotal: string;
  }[];
  parcelas: { id: string; numero: number; vencimento: string; valor: string; forma: string }[];
  historico: {
    id: string;
    evento: string;
    status: OrderStatus;
    motivo: string;
    usuario: string;
    quando: string;
  }[];
};
export const salesHome = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scopeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_home", { _empresa: data.companyId });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar o seu painel."));
    return result.data as unknown as SalesHome;
  });
export const salesClients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => clientsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_clients", {
      _empresa: data.companyId,
      _q: data.q,
      _pagina: data.page,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar os clientes."));
    return result.data as unknown as { total: number; itens: SalesClientRow[] };
  });
export const salesClient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_client", {
      _empresa: data.companyId,
      _id: data.id,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar o cliente."));
    return result.data as unknown as SalesClient;
  });
export const salesProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => productsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_products", {
      _empresa: data.companyId,
      _q: data.q,
      // No category means every category; the generated argument type omits null.
      _categoria: (data.categoria || null) as unknown as string,
      _pagina: data.page,
      ...(data.cliente ? { _cliente: data.cliente } : {}),
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar os produtos."));
    return result.data as unknown as { total: number; ver_estoque: boolean; itens: SalesProduct[] };
  });
/** Prices of the cart for one customer, resolved by the same database function as the ERP order. */
export const salesPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => pricesSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_prices", {
      _empresa: data.companyId,
      _cliente: data.cliente,
      _itens: data.itens,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível consultar os preços."));
    return result.data as unknown as { tabela: Applicable; itens: Quote[] };
  });
export const salesOptions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => scopeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_options", { _empresa: data.companyId });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar as condições comerciais."));
    return result.data as unknown as SalesOptions;
  });
export const salesOrders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ordersSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_orders", {
      _empresa: data.companyId,
      _q: data.q,
      _status: data.status,
      _de: (data.de || null) as unknown as string,
      _ate: (data.ate || null) as unknown as string,
      _ordem: data.ordem,
      _pagina: data.page,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar os pedidos."));
    return result.data as unknown as { total: number; soma: string; itens: SalesOrderRow[] };
  });
export const salesOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_order", {
      _empresa: data.companyId,
      _id: data.id,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar o pedido."));
    return result.data as unknown as SalesOrder;
  });
/** Sends the cart. The database checks portfolio, prices, discount and the repeated send, then saves through the ERP's own order function. */
export const salesSubmit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => submitSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_save_order", {
      _empresa: data.companyId,
      _chave: data.chave,
      _dados: data.values,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível enviar o pedido."));
    return result.data as unknown as { id: string; numero: number; repetido: boolean };
  });
export type Portfolio = {
  vendedor: boolean;
  todos: boolean;
  clientes: { id: string; nome: string; cpf_cnpj: string; status: string }[];
};
export const salesPortfolio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => portfolioSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_portfolio", {
      _empresa: data.companyId,
      _role: data.roleId,
    });
    if (result.error || !result.data)
      throw new Error(failure(result.error, "Não foi possível carregar a carteira de clientes."));
    return result.data as unknown as Portfolio;
  });
export const salesPortfolioSet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => portfolioSetSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("sales_portfolio_set", {
      _empresa: data.companyId,
      _role: data.roleId,
      _cliente: data.clienteId,
      _vincular: data.vincular,
    });
    if (result.error)
      throw new Error(failure(result.error, "Não foi possível alterar a carteira de clientes."));
    return { ok: true };
  });
