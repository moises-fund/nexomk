import {
  LayoutDashboard,
  ContactRound,
  ShoppingBag,
  Package,
  Wallet,
  ChartNoAxesCombined,
  Settings2,
  Tags,
} from "lucide-react";
export const navigation = [
  {
    label: "Visão geral",
    icon: LayoutDashboard,
    items: [{ title: "Dashboard", key: "dashboard", path: "/dashboard" }],
  },
  {
    label: "Cadastros",
    icon: ContactRound,
    items: [
      { title: "Clientes", key: "clientes", path: "/cadastros/clientes" },
      { title: "Fornecedores", key: "fornecedores", path: "/cadastros/fornecedores" },
      { title: "Produtos", key: "produtos", path: "/cadastros/produtos" },
      { title: "Categorias", key: "categorias", path: "/cadastros/categorias" },
      { title: "Unidades de medida", key: "unidades", path: "/cadastros/unidades" },
      {
        title: "Formas de pagamento",
        key: "formas-pagamento",
        path: "/cadastros/formas-pagamento",
      },
      { title: "Contas bancárias", key: "contas-bancarias", path: "/cadastros/contas-bancarias" },
    ],
  },
  {
    label: "Pedidos",
    icon: ShoppingBag,
    items: [
      { title: "Pedidos de entrada", key: "pedidos-entrada", path: "/pedidos/entrada" },
      { title: "Pedidos de saída", key: "pedidos-saida", path: "/pedidos/saida" },
      { title: "Nexo MK Vendas", key: "vendas-mobile", path: "/vendas" },
    ],
  },
  {
    label: "Comercial",
    icon: Tags,
    items: [
      { title: "Tabelas de preços", key: "tabelas-precos", path: "/comercial/tabelas-precos" },
      { title: "Vinculações", key: "tabelas-precos", path: "/comercial/vinculacoes" },
      {
        title: "Histórico de alterações",
        key: "historico-precos",
        path: "/comercial/historico-precos",
      },
    ],
  },
  {
    label: "Estoque",
    icon: Package,
    items: [
      { title: "Estoque atual", key: "estoque-atual", path: "/estoque/atual" },
      { title: "Movimentações", key: "movimentacoes", path: "/estoque/movimentacoes" },
      { title: "Transferências", key: "transferencias", path: "/estoque/transferencias" },
      { title: "Inventário", key: "inventario", path: "/estoque/inventario" },
    ],
  },
  {
    label: "Financeiro",
    icon: Wallet,
    items: [
      { title: "Contas a pagar", key: "contas-pagar", path: "/financeiro/contas-pagar" },
      { title: "Contas a receber", key: "contas-receber", path: "/financeiro/contas-receber" },
      {
        title: "Baixa de documentos",
        key: "baixa-documentos",
        path: "/financeiro/baixa-documentos",
      },
      { title: "Contas bancárias", key: "contas-bancarias", path: "/financeiro/contas-bancarias" },
      {
        title: "Transferências",
        key: "transferencias-financeiras",
        path: "/financeiro/transferencias",
      },
      {
        title: "Conciliação bancária",
        key: "conciliacao-bancaria",
        path: "/financeiro/conciliacao",
      },
      { title: "Fluxo de caixa", key: "fluxo-caixa", path: "/financeiro/fluxo-caixa" },
      {
        title: "Categorias financeiras",
        key: "categorias-financeiras",
        path: "/financeiro/categorias",
      },
    ],
  },
  {
    label: "Relatórios",
    icon: ChartNoAxesCombined,
    items: [
      { title: "Painel", key: "relatorios", path: "/relatorios/painel" },
      { title: "Vendas", key: "relatorios-vendas", path: "/relatorios/vendas" },
      { title: "Compras", key: "relatorios-compras", path: "/relatorios/compras" },
      { title: "Estoque", key: "relatorios-estoque", path: "/relatorios/estoque" },
      { title: "Financeiro", key: "relatorios-financeiro", path: "/relatorios/financeiro" },
      { title: "Fluxo de caixa", key: "relatorios-fluxo-caixa", path: "/relatorios/fluxo-caixa" },
      { title: "Gerenciais", key: "relatorios-gerenciais", path: "/relatorios/gerenciais" },
    ],
  },
  {
    label: "Administração",
    icon: Settings2,
    items: [
      { title: "Usuários", key: "usuarios", path: "/usuarios" },
      { title: "Perfis", key: "perfis", path: "/administracao/perfis" },
      { title: "Permissões", key: "permissoes", path: "/administracao/permissoes" },
      { title: "Empresa", key: "empresa", path: "/administracao/empresa" },
      { title: "Configurações", key: "configuracoes", path: "/administracao/configuracoes" },
      { title: "Auditoria", key: "auditoria", path: "/administracao/auditoria" },
    ],
  },
] as const;
export const allPages = navigation.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label })),
);
export type Permission = { modulo: string; acao: string };
export function can(permissions: readonly Permission[], module: string, action = "visualizar") {
  // The reports panel has no permission of its own: it opens with any report group.
  if (module === "relatorios")
    return permissions.some((p) => p.modulo.startsWith("relatorios-") && p.acao === action);
  return permissions.some((p) => p.modulo === module && p.acao === action);
}
export function safeRedirect(value: unknown) {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !value.startsWith("/auth") &&
    !value.startsWith("/reset-password")
    ? value
    : "/dashboard";
}
