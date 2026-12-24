import { parseAmount, toCanonical } from "@/modules/orders/money";
export const PRICE_MODULE = "tabelas-precos";
export const HISTORY_MODULE = "historico-precos";
/** Permissions checked while an order is being priced. */
export const ORDER_PRICE_MODULE = "precos-pedidos";
export const modes = ["geral", "vendedor", "cliente", "avulsa"] as const;
export type Mode = (typeof modes)[number];
export const modeLabels: Record<Mode, string> = {
  geral: "Toda a empresa",
  vendedor: "Vendedores",
  cliente: "Clientes selecionados",
  avulsa: "Avulsa",
};
export const modeHints: Record<Mode, string> = {
  geral: "Padrão da empresa, usada quando o cliente não tem tabela própria nem do vendedor.",
  vendedor: "Vale para todos os clientes da carteira dos vendedores escolhidos.",
  cliente: "Vale só para os clientes escolhidos e tem prioridade sobre as demais.",
  avulsa: "Não é aplicada sozinha. Pode ser vinculada depois ou escolhida em um pedido autorizado.",
};
export const situations = ["vigente", "a_vencer", "agendada", "vencida", "inativa"] as const;
export type Situation = (typeof situations)[number];
export const situationLabels: Record<Situation, string> = {
  vigente: "Ativa",
  a_vencer: "Vence em breve",
  agendada: "Ainda não vigente",
  vencida: "Vencida",
  inativa: "Inativa",
};
export type PriceOrigin = "manual" | "cliente" | "vendedor" | "geral" | "cadastro";
export const originLabels: Record<PriceOrigin, string> = {
  manual: "Escolhida no pedido",
  cliente: "Tabela do cliente",
  vendedor: "Tabela do vendedor",
  geral: "Tabela geral",
  cadastro: "Preço do cadastro",
};
export const operationLabels: Record<string, string> = {
  criacao: "Tabela criada",
  duplicacao: "Tabela duplicada",
  nome: "Nome alterado",
  dados: "Dados alterados",
  validade: "Validade alterada",
  ativacao: "Tabela ativada",
  inativacao: "Tabela inativada",
  produto_incluido: "Produto incluído",
  produto_removido: "Produto removido",
  preco: "Preço alterado",
  reajuste: "Reajuste em lote",
  item: "Condições do produto",
  faixas: "Faixas de quantidade",
  modalidade: "Modalidade alterada",
  vendedor_incluido: "Vendedor vinculado",
  vendedor_removido: "Vendedor desvinculado",
  cliente_incluido: "Cliente vinculado",
  cliente_removido: "Cliente desvinculado",
};
export const roundingOptions = [
  { value: "0.01", label: "Centavos (R$ 0,01)" },
  { value: "0.05", label: "R$ 0,05" },
  { value: "0.10", label: "R$ 0,10" },
  { value: "0.50", label: "R$ 0,50" },
  { value: "1.00", label: "R$ 1,00" },
] as const;
/** Each tier lasts until the next one starts: "10 a menos de 50", "50 ou mais". */
export function tierText(tiers: readonly { a_partir: string }[], index: number) {
  const plain = (value: string) => value.replace(/\.?0+$/, "").replace(".", ",") || "0";
  const from = tiers[index]?.a_partir;
  const next = tiers[index + 1]?.a_partir;
  if (!from) return "";
  return next ? `de ${plain(from)} até menos de ${plain(next)}` : `${plain(from)} ou mais`;
}
export type ImportLine = { codigo: string; preco: string; minimo: string };
const simple = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
/** Price typed in a sheet ("R$ 1.234,56", "12.5"); "" when it is not a positive amount. */
export function sheetAmount(value: string, scale: number) {
  const units = parseAmount(value.replace(/r\$/i, ""), scale);
  return units && units > 0n ? toCanonical(units, scale) : "";
}
/** Reads code, price and optional minimum quantity from sheet rows, with or without a header. */
export function readPriceRows(rows: readonly string[][]) {
  const header = (rows[0] ?? []).map(simple);
  const find = (words: string[]) => header.findIndex((cell) => words.some((w) => cell.startsWith(w)));
  const code = find(["cod"]);
  const price = find(["prec", "valor"]);
  const named = code >= 0 && price >= 0;
  const minimum = named ? find(["quantidade min", "qtd min", "qtde min", "min"]) : 2;
  const lines: ImportLine[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const [index, row] of rows.entries()) {
    if (named && index === 0) continue;
    const codigo = (row[named ? code : 0] ?? "").trim();
    if (!codigo) continue;
    const preco = sheetAmount(row[named ? price : 1] ?? "", 2);
    const key = codigo.toLowerCase();
    if (!preco) invalid.push(`${codigo}: preço inválido`);
    else if (seen.has(key)) invalid.push(`${codigo}: código repetido no arquivo`);
    else {
      seen.add(key);
      lines.push({ codigo, preco, minimo: sheetAmount((minimum >= 0 && row[minimum]) || "", 3) });
    }
  }
  return { lines, invalid };
}
