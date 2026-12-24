/** Company settings as read from the database; defaults fill what a company has not saved yet. */
export const colorOptions = [
  { value: "azul", label: "Azul" },
  { value: "verde", label: "Verde" },
  { value: "roxo", label: "Roxo" },
  { value: "vermelho", label: "Vermelho" },
  { value: "laranja", label: "Laranja" },
  { value: "grafite", label: "Grafite" },
] as const;
export type ColorKey = (typeof colorOptions)[number]["value"];
export const periodOptions = [
  { value: "mes", label: "Mês atual" },
  { value: "mes_anterior", label: "Mês anterior" },
  { value: "30dias", label: "Últimos 30 dias" },
  { value: "ano", label: "Ano atual" },
] as const;
export type ReportPeriod = (typeof periodOptions)[number]["value"];
export const idleOptions = [
  { value: 0, label: "Não encerrar por inatividade" },
  { value: 15, label: "15 minutos" },
  { value: 30, label: "30 minutos" },
  { value: 60, label: "1 hora" },
  { value: 120, label: "2 horas" },
  { value: 240, label: "4 horas" },
  { value: 480, label: "8 horas" },
] as const;
export const dashboardBlocks = [
  { value: "vendas", label: "Vendas" },
  { value: "compras", label: "Compras" },
  { value: "receber", label: "Contas a receber" },
  { value: "pagar", label: "Contas a pagar" },
  { value: "estoque", label: "Estoque" },
  { value: "saldo", label: "Saldo financeiro" },
  { value: "fluxo", label: "Fluxo de caixa" },
] as const;
export type DashboardBlock = (typeof dashboardBlocks)[number]["value"];
export const companyDefaults = {
  nome_sistema: "Nexo MK",
  logo_path: "",
  cor_principal: "azul" as ColorKey,
  notif_pedidos_confirmados: true,
  notif_estoque_minimo: true,
  notif_sem_estoque: true,
  notif_pagar_vencendo: true,
  notif_receber_vencendo: true,
  notif_vencidas: true,
  notif_inventarios: true,
  notif_dias_pagar: 3,
  notif_dias_receber: 3,
  sessao_inatividade_min: 0,
  sessao_unica: false,
  senha_minimo: 8,
  senha_maiuscula: false,
  senha_simbolo: false,
  rel_periodo: "mes" as ReportPeriod,
  rel_linhas: 25 as 25 | 50 | 100,
  rel_formato: "xlsx" as "xlsx" | "pdf",
  rel_totais: true,
  rel_logo: true,
  rel_cabecalho: "",
  rel_rodape: "",
  preco_item_ausente: "proxima" as "proxima" | "regra",
  preco_sem_tabela: "cadastro" as "cadastro" | "bloquear",
  preco_arredondamento: 0.01,
  preco_acima_limite: "bloquear" as "bloquear" | "autorizar",
};
export type CompanySettings = typeof companyDefaults;
export const orderDefaults = {
  prefixo: "",
  digitos: 0,
  numero_inicial: 1,
  observacoes_padrao: "",
  permitir_desconto: true,
  permitir_acrescimo: true,
  permitir_reabrir: false,
  permitir_cancelar_concluido: true,
};
export type OrderSettings = typeof orderDefaults;
export const stockDefaults = {
  controle_ativo: true,
  permitir_estoque_negativo: false,
  permitir_movimentacao_manual: true,
  permitir_transferencia: true,
  estoque_minimo_padrao: 0,
  estoque_maximo_padrao: 0,
};
export type StockSettings = typeof stockDefaults;
export const financeDefaults = {
  categoria_padrao_id: null as string | null,
  conta_padrao_id: null as string | null,
  permitir_baixa_parcial: true,
  permitir_alterar_vencimento: true,
  permitir_juros: true,
  permitir_multa: true,
  permitir_desconto: true,
  juros_padrao: 0,
  multa_padrao: 0,
  tolerancia: 0,
};
export type FinanceSettings = typeof financeDefaults;
export type Settings = {
  empresa: CompanySettings;
  pedidos: { entrada: OrderSettings; saida: OrderSettings };
  estoque: StockSettings;
  financeiro: { pagar: FinanceSettings; receber: FinanceSettings };
  /** Discount limit (%) of the signed-in user's profile on sales orders; null means no limit. */
  limite_desconto: number | null;
};
type Raw = Record<string, unknown>;
const object = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
/** Keeps only known keys whose stored value has the same type as the default. */
function merge<T extends Record<string, unknown>>(defaults: T, raw: unknown): T {
  const source = object(raw);
  const result: Record<string, unknown> = { ...defaults };
  for (const key of Object.keys(defaults)) {
    const value = source[key];
    const base = defaults[key];
    if (value === undefined) continue;
    if (base === null ? value === null || typeof value === "string" : typeof value === typeof base)
      result[key] = value;
  }
  return result as T;
}
export function normalizeSettings(raw: unknown): Settings {
  const source = object(raw);
  const orders = object(source["pedidos"]);
  const finance = object(source["financeiro"]);
  const limit = source["limite_desconto"];
  return {
    empresa: merge(companyDefaults, source["empresa"]),
    pedidos: {
      entrada: merge(orderDefaults, orders["entrada"]),
      saida: merge(orderDefaults, orders["saida"]),
    },
    estoque: merge(stockDefaults, source["estoque"]),
    financeiro: {
      pagar: merge(financeDefaults, finance["pagar"]),
      receber: merge(financeDefaults, finance["receber"]),
    },
    limite_desconto: typeof limit === "number" ? limit : null,
  };
}
export const defaultSettings = normalizeSettings({});
/** Order number as shown to people: optional prefix and zero padding; the stored number never changes. */
export function orderNumber(settings: OrderSettings, numero: number | string) {
  const digits = String(numero).padStart(settings.digitos, "0");
  return settings.prefixo ? `${settings.prefixo}${digits}` : digits;
}
export type PasswordPolicy = Pick<
  CompanySettings,
  "senha_minimo" | "senha_maiuscula" | "senha_simbolo"
>;
/** The base rule (8 characters, a letter and a number) always applies; the company can only add to it. */
export function passwordIssue(policy: PasswordPolicy, value: string) {
  const minimum = Math.max(8, policy.senha_minimo);
  if (value.length < minimum) return `Use pelo menos ${minimum} caracteres.`;
  if (!/[A-Za-z]/.test(value)) return "A senha precisa ter pelo menos uma letra.";
  if (!/[0-9]/.test(value)) return "A senha precisa ter pelo menos um número.";
  if (policy.senha_maiuscula && !/[A-Z]/.test(value))
    return "A senha precisa ter pelo menos uma letra maiúscula.";
  if (policy.senha_simbolo && !/[^A-Za-z0-9]/.test(value))
    return "A senha precisa ter pelo menos um símbolo.";
  return "";
}
export function passwordHint(policy: PasswordPolicy) {
  const parts = [`${Math.max(8, policy.senha_minimo)} caracteres`, "letras e números"];
  if (policy.senha_maiuscula) parts.push("uma letra maiúscula");
  if (policy.senha_simbolo) parts.push("um símbolo");
  return `Mínimo de ${parts.join(", ")}.`;
}
const iso = (date: Date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
/** Start and end of the default report period, from today's date (YYYY-MM-DD). */
export function defaultPeriod(period: ReportPeriod, today: string) {
  const [year = 1970, month = 1, day = 1] = today.split("-").map(Number);
  if (period === "ano") return { de: `${year}-01-01`, ate: today };
  if (period === "30dias")
    return { de: iso(new Date(Date.UTC(year, month - 1, day - 29))), ate: today };
  if (period === "mes_anterior")
    return {
      de: iso(new Date(Date.UTC(year, month - 2, 1))),
      ate: iso(new Date(Date.UTC(year, month - 1, 0))),
    };
  return { de: `${today.slice(0, 8)}01`, ate: today };
}
const days = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
/**
 * Suggested fine and interest for a late installment, in cents: the fine is a percentage of the
 * balance and the interest is the monthly rate applied pro rata per day late (30-day month).
 */
export function lateCharges(
  balance: bigint,
  dueDate: string,
  payDate: string,
  settings: Pick<FinanceSettings, "juros_padrao" | "multa_padrao" | "permitir_juros" | "permitir_multa">,
) {
  const late = days(dueDate, payDate);
  if (!(late > 0) || balance <= 0n) return { juros: 0n, multa: 0n, dias: 0 };
  const rate = (percent: number) => BigInt(Math.round(percent * 1000));
  const half = (value: bigint, divisor: bigint) => (value + divisor / 2n) / divisor;
  return {
    multa: settings.permitir_multa ? half(balance * rate(settings.multa_padrao), 100_000n) : 0n,
    juros: settings.permitir_juros
      ? half(balance * rate(settings.juros_padrao) * BigInt(late), 3_000_000n)
      : 0n,
    dias: late,
  };
}
export const sections = [
  { key: "geral", label: "Geral", module: "configuracoes-gerais" },
  { key: "pedidos", label: "Pedidos", module: "configuracoes-pedidos" },
  { key: "precos", label: "Preços", module: "configuracoes-pedidos" },
  { key: "estoque", label: "Estoque", module: "configuracoes-estoque" },
  { key: "financeiro", label: "Financeiro", module: "configuracoes-financeiro" },
  { key: "documentos", label: "Documentos", module: "configuracoes-gerais" },
  { key: "notificacoes", label: "Notificações", module: "configuracoes-gerais" },
  { key: "seguranca", label: "Segurança", module: "configuracoes-seguranca" },
  { key: "personalizacao", label: "Personalização", module: "configuracoes-personalizacao" },
  { key: "relatorios", label: "Relatórios", module: "configuracoes-gerais" },
  { key: "historico", label: "Histórico", module: "configuracoes" },
] as const;
export type SectionKey = (typeof sections)[number]["key"];
export type Preferences = {
  tema: "claro" | "escuro" | "sistema";
  densidade: "confortavel" | "compacta";
  dashboard_ocultos: DashboardBlock[];
};
export function normalizePreferences(raw: unknown): Preferences {
  const source = object(raw);
  const theme = source["tema"];
  const hidden = source["dashboard_ocultos"];
  const known = dashboardBlocks.map((block) => block.value as string);
  return {
    tema: theme === "escuro" || theme === "sistema" ? theme : "claro",
    densidade: source["densidade"] === "compacta" ? "compacta" : "confortavel",
    dashboard_ocultos: Array.isArray(hidden)
      ? (hidden.filter((item) => typeof item === "string" && known.includes(item)) as DashboardBlock[])
      : [],
  };
}
/** Labels of stored fields, used by the change history. */
export const fieldLabels: Record<string, string> = {
  nome_sistema: "Nome do sistema",
  logo_path: "Logotipo",
  cor_principal: "Cor principal",
  notif_pedidos_confirmados: "Aviso de pedidos confirmados",
  notif_estoque_minimo: "Aviso de estoque abaixo do mínimo",
  notif_sem_estoque: "Aviso de produtos sem estoque",
  notif_pagar_vencendo: "Aviso de contas a pagar a vencer",
  notif_receber_vencendo: "Aviso de contas a receber a vencer",
  notif_vencidas: "Aviso de contas vencidas",
  notif_inventarios: "Aviso de inventários em contagem",
  notif_dias_pagar: "Antecedência das contas a pagar (dias)",
  notif_dias_receber: "Antecedência das contas a receber (dias)",
  sessao_inatividade_min: "Encerrar sessão por inatividade (min)",
  sessao_unica: "Uma sessão por usuário",
  senha_minimo: "Tamanho mínimo da senha",
  senha_maiuscula: "Senha exige letra maiúscula",
  senha_simbolo: "Senha exige símbolo",
  rel_periodo: "Período padrão dos relatórios",
  rel_linhas: "Registros por página",
  rel_formato: "Formato padrão de exportação",
  rel_totais: "Exibir totais",
  rel_logo: "Logotipo nos relatórios",
  rel_cabecalho: "Cabeçalho dos relatórios",
  rel_rodape: "Rodapé dos relatórios",
  preco_item_ausente: "Produto fora da tabela do cliente",
  preco_sem_tabela: "Venda sem tabela de preços",
  preco_arredondamento: "Arredondamento padrão dos reajustes (R$)",
  preco_acima_limite: "Desconto acima do limite",
  prefixo: "Prefixo",
  digitos: "Quantidade de dígitos",
  numero_inicial: "Número inicial",
  observacoes_padrao: "Observações padrão",
  permitir_desconto: "Permitir desconto",
  permitir_acrescimo: "Permitir acréscimo",
  permitir_reabrir: "Permitir alterar pedidos confirmados",
  permitir_cancelar_concluido: "Permitir cancelar pedidos concluídos",
  controle_ativo: "Controle de estoque",
  permitir_estoque_negativo: "Permitir estoque negativo",
  permitir_movimentacao_manual: "Permitir movimentação manual",
  permitir_transferencia: "Permitir transferências",
  estoque_minimo_padrao: "Estoque mínimo padrão",
  estoque_maximo_padrao: "Estoque máximo padrão",
  categoria_padrao_id: "Categoria padrão",
  conta_padrao_id: "Conta padrão",
  permitir_baixa_parcial: "Permitir baixa parcial",
  permitir_alterar_vencimento: "Permitir alterar vencimento",
  permitir_juros: "Permitir juros",
  permitir_multa: "Permitir multa",
  juros_padrao: "Juros padrão (% ao mês)",
  multa_padrao: "Multa padrão (%)",
  tolerancia: "Tolerância de arredondamento (R$)",
  limite_desconto: "Limite de desconto (%)",
};
export const tableLabels: Record<string, string> = {
  configuracoes_empresa: "Empresa",
  pedido_configuracoes: "Pedidos",
  estoque_configuracoes: "Estoque",
  financeiro_configuracoes: "Financeiro",
  perfis: "Limite de desconto do perfil",
};
export const kindLabels: Record<string, string> = {
  entrada: "Pedidos de entrada",
  saida: "Pedidos de saída",
  pagar: "Contas a pagar",
  receber: "Contas a receber",
};
export function historyValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (value === true) return "Sim";
  if (value === false) return "Não";
  return String(value);
}
