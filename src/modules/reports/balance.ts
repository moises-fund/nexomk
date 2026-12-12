// Balance report: shapes returned by the database readers and display helpers. No money math happens here.
import { addDays, addMonths } from "@/modules/orders/money";
import type { Visao } from "./config";
export type BalanceGroup = "receita" | "despesa" | "investimento" | "transferencia";
export type BalanceSummary = {
  periodo: { de: string; ate: string };
  visao: Visao;
  totais: {
    receitas: string;
    despesas: string;
    investimentos: string;
    transferencias: string;
    resultado: string;
    margem: string | null;
    investimentos_pct: string | null;
    qtd_receitas: number;
    qtd_despesas: number;
    qtd_investimentos: number;
    qtd_transferencias: number;
  };
  anterior: {
    tipo: "anterior" | "ano";
    de: string;
    ate: string;
    disponivel: boolean;
    receitas: string;
    despesas: string;
    investimentos: string;
    resultado: string;
    margem: string | null;
    var_receitas: string | null;
    var_despesas: string | null;
    var_investimentos: string | null;
    var_resultado: string | null;
    dif_resultado: string | null;
    dif_margem: string | null;
  };
  categorias: {
    grupo: BalanceGroup;
    raiz: string;
    categoria: string;
    valor: string;
    qtd: number;
    pct: string | null;
    anterior: string | null;
    var: string | null;
  }[];
  subcategorias: {
    grupo: BalanceGroup;
    raiz: string;
    sub: string;
    subcategoria: string | null;
    valor: string;
    qtd: number;
    pct: string | null;
  }[];
  transferencias: { origem: string; destino: string; valor: string; qtd: number }[];
  serie: { periodo: string; receitas: string; despesas: string; investimentos: string }[];
  opcoes: {
    id: string;
    nome: string;
    categoria_pai_id: string | null;
    tipo: string;
    investimento: boolean;
  }[];
};
export type BalanceMove = {
  id: string;
  data: string;
  grupo: BalanceGroup;
  estorno: boolean;
  valor: string;
  descricao: string;
  categoria: string;
  subcategoria: string;
  conta: string;
  parceiro: string;
  documento: string;
  titulo_id: string | null;
  titulo_tipo: "pagar" | "receber" | null;
  titulo_numero: number | null;
};
export type BalanceMoves = {
  total: number;
  totals: { receitas: string; despesas: string; investimentos: string; transferencias: string };
  rows: BalanceMove[];
};
export const groupLabels: Record<BalanceGroup, string> = {
  receita: "Receita",
  despesa: "Despesa",
  investimento: "Investimento",
  transferencia: "Transferência",
};
export const groupTotals = {
  receita: "receitas",
  despesa: "despesas",
  investimento: "investimentos",
  transferencia: "transferencias",
} as const;
export const statusLabels = {
  aberto: "Em aberto",
  parcial: "Parcialmente baixado",
  quitado: "Quitado",
  cancelado: "Cancelado",
} as const;
/** Fixed colours, readable in both themes and kept when a chart is copied into the PDF. */
export const balanceColors = {
  receita: "#1f9d6b",
  despesa: "#d9534f",
  investimento: "#c98a1b",
  transferencia: "#8a94a3",
  anterior: "#b8c0cc",
} as const;
export const slicePalette = [
  "#2f6fed", "#1f9d6b", "#c98a1b", "#8b5cf6", "#0ea5b7", "#d9534f", "#64748b", "#e07a9b",
];
const pad = (value: number) => String(value).padStart(2, "0");
/** Period shortcuts; periods still running end today, since only realized values are reported. */
export function periodShortcuts(today: string) {
  const [year = 1970, month = 1, day = 1] = today.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const monthStart = `${year}-${pad(month)}-01`;
  const quarter = Math.floor((month - 1) / 3) * 3 + 1;
  return [
    { id: "hoje", label: "Hoje", de: today, ate: today },
    { id: "semana", label: "Esta semana", de: addDays(today, -((weekday + 6) % 7)), ate: today },
    { id: "mes", label: "Este mês", de: monthStart, ate: today },
    {
      id: "mes_anterior",
      label: "Mês anterior",
      de: addMonths(monthStart, -1),
      ate: addDays(monthStart, -1),
    },
    { id: "trimestre", label: "Este trimestre", de: `${year}-${pad(quarter)}-01`, ate: today },
    { id: "semestre", label: "Este semestre", de: `${year}-${month <= 6 ? "01" : "07"}-01`, ate: today },
    { id: "ano", label: "Este ano", de: `${year}-01-01`, ate: today },
  ];
}
export const shortcutOf = (today: string, de: string, ate: string) =>
  periodShortcuts(today).find((item) => item.de === de && item.ate === ate)?.id ?? "personalizado";
/**
 * How a variation reads: more revenue or result is good, more expense is bad.
 * `null` means there is nothing to compare with.
 */
export function variationTone(value: string | null, higherIsBetter: boolean) {
  if (value == null) return "none" as const;
  if (/^-?0+(\.0+)?$/.test(value)) return "flat" as const;
  return value.startsWith("-") === higherIsBetter ? ("bad" as const) : ("good" as const);
}
