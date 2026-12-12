// Report catalog. Every report is a view over one database source (`report_run`),
// so filters, ordering, paging and totals always run in PostgreSQL.
export const reportGroups = {
  vendas: {
    title: "Relatórios de vendas",
    module: "relatorios-vendas",
    path: "/relatorios/vendas",
  },
  compras: {
    title: "Relatórios de compras",
    module: "relatorios-compras",
    path: "/relatorios/compras",
  },
  estoque: {
    title: "Relatórios de estoque",
    module: "relatorios-estoque",
    path: "/relatorios/estoque",
  },
  financeiro: {
    title: "Relatórios financeiros",
    module: "relatorios-financeiro",
    path: "/relatorios/financeiro",
  },
  "fluxo-caixa": {
    title: "Relatórios de fluxo de caixa",
    module: "relatorios-fluxo-caixa",
    path: "/relatorios/fluxo-caixa",
  },
  gerenciais: {
    title: "Relatórios gerenciais",
    module: "relatorios-gerenciais",
    path: "/relatorios/gerenciais",
  },
} as const;
export type ReportGroup = keyof typeof reportGroups;
/** Permission group checked as the signed-in user before the privileged database read. */
export function reportModule(source: string): string | null {
  if (source.startsWith("vendas-")) return reportGroups.vendas.module;
  if (source.startsWith("compras-")) return reportGroups.compras.module;
  if (source.startsWith("estoque-")) return reportGroups.estoque.module;
  if (source.startsWith("pagar-") || source.startsWith("receber-"))
    return reportGroups.financeiro.module;
  if (source.startsWith("fluxo-")) return reportGroups["fluxo-caixa"].module;
  if (source.startsWith("ger-")) return reportGroups.gerenciais.module;
  return null;
}
export type ColumnType = "text" | "int" | "money" | "qty" | "percent" | "date" | "period" | "enum";
export type Column = {
  key: string;
  label: string;
  type?: ColumnType;
  labels?: Record<string, string>;
  /** Opens the order of the row (the row id is the order id). */
  order?: "entrada" | "saida";
};
export type FilterKey =
  | "periodo"
  | "visao"
  | "cliente"
  | "fornecedor"
  | "produto"
  | "categoria"
  | "categoriaFin"
  | "conta"
  | "status";
export type Visao = "day" | "week" | "month";
export type Option = { value: string; label: string };
export type Report = {
  id: string;
  /** Database source this report reads. */
  source: string;
  group: ReportGroup;
  title: string;
  description: string;
  columns: Column[];
  filters: FilterKey[];
  periodLabel?: string;
  statusLabel?: string;
  statusOptions?: readonly Option[];
  fixed?: { status?: string; visao?: Visao };
  required?: "produto";
  sort: { key: string; desc?: boolean };
  /** Totals highlighted above the table. */
  cards?: { key: string; label: string; type: ColumnType }[];
  /** Calculation rules shown with the report and in the exports. */
  notes?: string[];
  /** Report with a screen of its own (indicators, charts and drill-down) instead of the generic table. */
  view?: "balanco";
};
const orderStatus = {
  rascunho: "Rascunho",
  confirmado: "Confirmado",
  em_processamento: "Em processamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};
const stockStatus = {
  normal: "Normal",
  estoque_baixo: "Abaixo do mínimo",
  sem_estoque: "Sem estoque",
  acima_maximo: "Acima do máximo",
};
const movementTypes = {
  entrada: "Entrada",
  saida: "Saída",
  ajuste: "Ajuste",
  transferencia: "Transferência",
  inventario: "Inventário",
  estorno: "Estorno",
};
const movementOrigins = {
  manual: "Manual",
  ajuste: "Ajuste",
  pedido_entrada: "Pedido de entrada",
  pedido_saida: "Pedido de saída",
  transferencia: "Transferência",
  inventario: "Inventário",
  estorno: "Estorno",
};
const transferStatus = {
  rascunho: "Rascunho",
  efetivada: "Efetivada",
  cancelada: "Cancelada",
  estornada: "Estornada",
};
const inventoryStatus = { em_contagem: "Em contagem", aprovado: "Aprovado" };
const parcelStatus = { vencido: "Vencida", a_vencer: "A vencer", quitado: "Quitada" };
const categoryType = {
  receita: "Receita",
  despesa: "Despesa",
  transferencia: "Transferência",
  "": "—",
};
const options = (labels: Record<string, string>): Option[] =>
  Object.entries(labels)
    .filter(([value]) => value)
    .map(([value, label]) => ({ value, label }));
const money = (key: string, label: string): Column => ({ key, label, type: "money" });
const qty = (key: string, label: string): Column => ({ key, label, type: "qty" });
const int = (key: string, label: string): Column => ({ key, label, type: "int" });
const pct = (key: string, label: string): Column => ({ key, label, type: "percent" });
const period: Column = { key: "periodo", label: "Período", type: "period" };
const concluded =
  "Considera pedidos concluídos, pela data de conclusão. Pedidos cancelados não entram.";
const shared =
  "O desconto e o acréscimo do pedido são distribuídos entre os itens, de modo que a soma dos itens é igual ao valor líquido do pedido.";
const averageCost =
  "O estoque é valorizado pelo custo médio do produto, nunca pelo preço de venda.";
const realized =
  "Realizado: baixas efetivamente registradas e não estornadas, pela data da baixa, incluindo juros e multa e descontando abatimentos.";
const noTransfers = "Transferências entre contas próprias não entram como receita nem despesa.";
const margin = [
  "Margem bruta estimada = valor líquido vendido − custo médio dos produtos registrado na saída do estoque.",
  "Não inclui despesas operacionais, impostos ou custos financeiros: não é margem líquida.",
  concluded,
  shared,
];
/** Sales and purchases share the same reports; only the order type and the wording change. */
function orderReports(group: "vendas" | "compras"): Report[] {
  const sale = group === "vendas";
  const kind = sale ? "saida" : "entrada";
  const partner = sale ? "Cliente" : "Fornecedor";
  const partnerFilter: FilterKey = sale ? "cliente" : "fornecedor";
  const word = sale ? "Vendas" : "Compras";
  const done = sale ? "vendido" : "comprado";
  const base: FilterKey[] = ["periodo", partnerFilter, "produto", "categoria"];
  const totalCards = [
    { key: "valor", label: `Total ${done}`, type: "money" as const },
    { key: "pedidos", label: "Pedidos concluídos", type: "int" as const },
  ];
  const partnerColumns: Column[] = [
    int("posicao", "Posição"),
    { key: "parceiro", label: partner },
    int("pedidos", "Pedidos"),
    money("valor", `Valor ${done}`),
    money("ticket_medio", "Ticket médio"),
    pct("participacao", "Participação"),
  ];
  const productColumns: Column[] = [
    int("posicao", "Posição"),
    { key: "codigo", label: "Código" },
    { key: "produto", label: "Produto" },
    { key: "categoria", label: "Categoria" },
    { key: "unidade", label: "Un." },
    qty("quantidade", "Quantidade"),
    money("valor", `Valor ${done}`),
    money("preco_medio", "Preço médio"),
    int("pedidos", "Pedidos"),
    pct("participacao", "Participação"),
  ];
  const list: Report[] = [
    {
      id: `${group}-pedidos`,
      source: `${group}-pedidos`,
      group,
      title: sale ? "Relação de pedidos de saída" : "Relação de pedidos de entrada",
      description: "Todos os pedidos do período, com acesso aos detalhes de cada um.",
      columns: [
        { key: "numero", label: "Número", type: "int", order: kind },
        { key: "data", label: "Data", type: "date" },
        { key: "parceiro", label: partner },
        { key: "status", label: "Status", type: "enum", labels: orderStatus },
        int("itens", "Itens"),
        money("valor_total", "Valor total"),
        money("desconto", "Desconto"),
        money("acrescimo", "Acréscimo"),
        money("valor_liquido", "Valor líquido"),
      ],
      filters: [...base, "status"],
      statusOptions: options(orderStatus),
      sort: { key: "data", desc: true },
      cards: [{ key: "valor_liquido", label: "Valor líquido", type: "money" }],
      notes: [
        "Considera a data do pedido e todos os status, inclusive rascunhos e cancelados; use o filtro de status para restringir.",
      ],
    },
    {
      id: `${group}-periodo`,
      source: `${group}-periodo`,
      group,
      title: `${word} por período`,
      description: `Evolução do valor ${done} por dia, semana ou mês.`,
      columns: [
        period,
        int("pedidos", "Pedidos"),
        money("valor", `Valor ${done}`),
        money("ticket_medio", "Ticket médio"),
      ],
      filters: ["periodo", "visao", partnerFilter, "produto", "categoria"],
      sort: { key: "periodo" },
      cards: [...totalCards, { key: "ticket_medio", label: "Ticket médio", type: "money" }],
      notes: [concluded, shared],
    },
    {
      id: `${group}-parceiro`,
      source: `${group}-parceiro`,
      group,
      title: `${word} por ${partner.toLowerCase()}`,
      description: `Valor ${done}, pedidos e ticket médio de cada ${partner.toLowerCase()}.`,
      columns: partnerColumns.slice(1),
      filters: base,
      sort: { key: "parceiro" },
      cards: totalCards,
      notes: [concluded, shared],
    },
    {
      id: `${group}-ranking`,
      source: `${group}-parceiro`,
      group,
      title: sale ? "Ranking de clientes" : "Ranking de fornecedores",
      description: `Classificação pelo valor ${done} no período.`,
      columns: partnerColumns,
      filters: base,
      sort: { key: "posicao" },
      cards: totalCards,
      notes: [concluded, shared],
    },
    {
      id: `${group}-produto`,
      source: `${group}-produto`,
      group,
      title: `${word} por produto`,
      description: `Quantidade e valor ${done} de cada produto.`,
      columns: productColumns.slice(1),
      filters: base,
      sort: { key: "produto" },
      cards: [totalCards[0]!],
      notes: [concluded, shared],
    },
    {
      id: `${group}-mais`,
      source: `${group}-produto`,
      group,
      title: sale ? "Produtos mais vendidos" : "Produtos mais comprados",
      description: "Classificação dos produtos pela quantidade no período.",
      columns: productColumns,
      filters: base,
      sort: { key: "posicao" },
      cards: [totalCards[0]!],
      notes: [concluded, shared],
    },
    {
      id: `${group}-categoria`,
      source: `${group}-categoria`,
      group,
      title: `${word} por categoria`,
      description: `Valor ${done} por categoria de produto.`,
      columns: [
        { key: "categoria", label: "Categoria" },
        int("produtos", "Produtos"),
        qty("quantidade", "Quantidade"),
        money("valor", `Valor ${done}`),
        int("pedidos", "Pedidos"),
        pct("participacao", "Participação"),
      ],
      filters: base,
      sort: { key: "valor", desc: true },
      cards: [totalCards[0]!],
      notes: [concluded, shared, "O filtro de categoria inclui as subcategorias."],
    },
  ];
  if (sale)
    list.push(
      {
        id: "vendas-status",
        source: "vendas-status",
        group,
        title: "Vendas por status",
        description: "Quantidade e valor dos pedidos de saída em cada status.",
        columns: [
          { key: "status", label: "Status", type: "enum", labels: orderStatus },
          int("pedidos", "Pedidos"),
          money("valor", "Valor líquido"),
          pct("participacao", "Participação"),
        ],
        filters: ["periodo", "cliente"],
        sort: { key: "valor", desc: true },
        notes: ["Considera a data do pedido. Só pedidos concluídos representam vendas efetivas."],
      },
      {
        id: "vendas-ticket",
        source: "vendas-periodo",
        group,
        title: "Ticket médio de vendas",
        description: "Valor médio por pedido concluído em cada período.",
        columns: [
          period,
          money("ticket_medio", "Ticket médio"),
          int("pedidos", "Pedidos"),
          money("valor", "Valor vendido"),
        ],
        filters: ["periodo", "visao", "cliente", "produto", "categoria"],
        sort: { key: "periodo" },
        cards: [{ key: "ticket_medio", label: "Ticket médio do período", type: "money" }],
        notes: ["Ticket médio = valor vendido ÷ quantidade de pedidos concluídos.", concluded],
      },
    );
  return list;
}
const positionColumns: Column[] = [
  { key: "codigo", label: "Código" },
  { key: "produto", label: "Produto" },
  { key: "categoria", label: "Categoria" },
  { key: "unidade", label: "Un." },
  qty("quantidade", "Quantidade"),
  qty("minimo", "Mínimo"),
  qty("maximo", "Máximo"),
  money("custo_medio", "Custo médio"),
  money("valor", "Valor em estoque"),
  { key: "situacao", label: "Situação", type: "enum", labels: stockStatus },
];
const movementColumns: Column[] = [
  { key: "data", label: "Data", type: "date" },
  int("documento", "Movimentação"),
  { key: "tipo", label: "Tipo", type: "enum", labels: movementTypes },
  { key: "origem", label: "Origem", type: "enum", labels: movementOrigins },
  { key: "codigo", label: "Código" },
  { key: "produto", label: "Produto" },
  { key: "local", label: "Local" },
  qty("entrada", "Entrada"),
  qty("saida", "Saída"),
  money("custo_unitario", "Custo unitário"),
  qty("saldo", "Saldo do produto"),
  { key: "usuario", label: "Usuário" },
];
const position = (
  id: string,
  title: string,
  description: string,
  status?: string,
  extra: Partial<Report> = {},
): Report => ({
  id,
  source: "estoque-posicao",
  group: "estoque",
  title,
  description,
  columns: positionColumns,
  filters: status ? ["produto", "categoria"] : ["produto", "categoria", "status"],
  statusLabel: "Situação",
  statusOptions: options(stockStatus),
  ...(status ? { fixed: { status } } : {}),
  sort: { key: "produto" },
  cards: [{ key: "valor", label: "Valor em estoque", type: "money" }],
  notes: [
    "Posição no momento da consulta, com os produtos ativos.",
    averageCost,
    "Abaixo do mínimo: saldo positivo menor que o estoque mínimo. Sem estoque: saldo zero ou negativo. Acima do máximo: saldo maior que o estoque máximo informado.",
  ],
  ...extra,
});
const movements = (
  id: string,
  title: string,
  description: string,
  status?: string,
  extra: Partial<Report> = {},
): Report => ({
  id,
  source: "estoque-movimentacoes",
  group: "estoque",
  title,
  description,
  columns: movementColumns,
  filters: status
    ? ["periodo", "produto", "categoria"]
    : ["periodo", "produto", "categoria", "status"],
  statusLabel: "Tipo",
  statusOptions: [
    { value: "entradas", label: "Todas as entradas" },
    { value: "saidas", label: "Todas as saídas" },
    ...options(movementTypes),
  ],
  ...(status ? { fixed: { status } } : {}),
  sort: { key: "ordem" },
  cards: [
    { key: "entrada", label: "Entradas", type: "qty" },
    { key: "saida", label: "Saídas", type: "qty" },
  ],
  notes: [
    "Movimentações lançadas no estoque, na ordem em que ocorreram. Estornos aparecem como movimentações próprias, no sentido inverso.",
    "As quantidades somadas misturam unidades de medida quando há mais de um produto; filtre por produto para um total exato.",
  ],
  ...extra,
});
const stockReports: Report[] = [
  position(
    "estoque-posicao",
    "Posição atual do estoque",
    "Saldo, custo médio e situação de cada produto.",
  ),
  position(
    "estoque-produto",
    "Estoque por produto",
    "Quantidade e valor de cada produto.",
    undefined,
    {
      columns: positionColumns.filter((c) => !["minimo", "maximo", "situacao"].includes(c.key)),
      filters: ["produto", "categoria"],
      sort: { key: "quantidade", desc: true },
    },
  ),
  {
    id: "estoque-categoria",
    source: "estoque-categoria",
    group: "estoque",
    title: "Estoque por categoria",
    description: "Produtos e valor em estoque por categoria.",
    columns: [
      { key: "categoria", label: "Categoria" },
      int("produtos", "Produtos"),
      int("com_estoque", "Com estoque"),
      money("valor", "Valor em estoque"),
      pct("participacao", "Participação"),
    ],
    filters: ["categoria"],
    sort: { key: "valor", desc: true },
    cards: [{ key: "valor", label: "Valor em estoque", type: "money" }],
    notes: [averageCost, "O filtro de categoria inclui as subcategorias."],
  },
  position(
    "estoque-baixo",
    "Produtos abaixo do estoque mínimo",
    "Produtos com saldo menor que o mínimo.",
    "estoque_baixo",
  ),
  position(
    "estoque-zerado",
    "Produtos sem estoque",
    "Produtos com saldo zero ou negativo.",
    "sem_estoque",
  ),
  position(
    "estoque-acima",
    "Produtos acima do estoque máximo",
    "Produtos com saldo maior que o máximo.",
    "acima_maximo",
  ),
  movements(
    "estoque-movimentacoes",
    "Histórico de movimentações",
    "Todas as movimentações do período.",
  ),
  movements(
    "estoque-kardex",
    "Kardex por produto",
    "Entradas, saídas e saldo de um produto, movimento a movimento.",
    undefined,
    {
      required: "produto",
      filters: ["periodo", "produto", "status"],
      columns: [
        ...movementColumns.filter((c) => !["codigo", "produto"].includes(c.key)).slice(0, -1),
        money("custo_medio", "Custo médio"),
      ],
    },
  ),
  movements(
    "estoque-entradas",
    "Entradas por período",
    "Tudo o que entrou no estoque no período.",
    "entradas",
  ),
  movements(
    "estoque-saidas",
    "Saídas por período",
    "Tudo o que saiu do estoque no período.",
    "saidas",
  ),
  {
    id: "estoque-transferencias",
    source: "estoque-transferencias",
    group: "estoque",
    title: "Transferências entre estoques",
    description: "Transferências entre locais de estoque no período.",
    columns: [
      int("numero", "Número"),
      { key: "data", label: "Data", type: "date" },
      { key: "origem", label: "Origem" },
      { key: "destino", label: "Destino" },
      { key: "status", label: "Status", type: "enum", labels: transferStatus },
      int("itens", "Itens"),
      qty("quantidade", "Quantidade"),
      { key: "usuario", label: "Usuário" },
    ],
    filters: ["periodo", "produto", "status"],
    statusOptions: options(transferStatus),
    sort: { key: "data", desc: true },
    notes: ["Transferências não alteram o saldo total nem o custo médio do produto."],
  },
  movements(
    "estoque-ajustes",
    "Ajustes de inventário",
    "Ajustes manuais e ajustes gerados por inventário.",
    "ajustes",
  ),
  {
    id: "estoque-divergencias",
    source: "estoque-divergencias",
    group: "estoque",
    title: "Divergências de inventário",
    description: "Diferenças entre o saldo do sistema e a contagem física.",
    columns: [
      int("inventario", "Inventário"),
      { key: "data", label: "Data", type: "date" },
      { key: "local", label: "Local" },
      { key: "status", label: "Status", type: "enum", labels: inventoryStatus },
      { key: "codigo", label: "Código" },
      { key: "produto", label: "Produto" },
      qty("sistema", "Sistema"),
      qty("contada", "Contada"),
      qty("diferenca", "Diferença"),
      money("valor", "Valor da diferença"),
    ],
    filters: ["periodo", "produto", "categoria", "status"],
    statusOptions: options(inventoryStatus),
    sort: { key: "data", desc: true },
    cards: [{ key: "valor", label: "Valor das diferenças", type: "money" }],
    notes: [
      "Considera inventários não cancelados, pela data de aprovação (ou de início, se ainda em contagem).",
      "O valor da diferença usa o custo médio atual do produto: é uma estimativa, não o custo da época.",
    ],
  },
  position(
    "estoque-valorizacao",
    "Valorização do estoque",
    "Valor do estoque pelo custo médio.",
    undefined,
    {
      columns: positionColumns.filter((c) => !["minimo", "maximo", "situacao"].includes(c.key)),
      filters: ["produto", "categoria"],
      sort: { key: "valor", desc: true },
      notes: ["Valor = quantidade em estoque × custo médio do produto.", averageCost],
    },
  ),
  {
    id: "estoque-evolucao",
    source: "estoque-evolucao",
    group: "estoque",
    title: "Evolução do valor do estoque",
    description: "Valor do estoque ao final de cada período.",
    columns: [period, money("valor", "Valor em estoque"), int("produtos", "Produtos com saldo")],
    filters: ["periodo", "visao", "produto", "categoria"],
    sort: { key: "periodo" },
    notes: [
      "Valor ao final de cada período = saldo × custo médio de cada produto após a última movimentação até aquela data.",
    ],
  },
];
function financeReports(kind: "pagar" | "receber"): Report[] {
  const pay = kind === "pagar";
  const partner = pay ? "Fornecedor" : "Cliente";
  const partnerFilter: FilterKey = pay ? "fornecedor" : "cliente";
  const account = pay ? "Contas a pagar" : "Contas a receber";
  const done = pay ? "Pagamentos" : "Recebimentos";
  const paid = pay ? "pagas" : "recebidas";
  const parcels = (id: string, title: string, description: string, status: string): Report => ({
    id: `${kind}-${id}`,
    source: `${kind}-parcelas`,
    group: "financeiro",
    title: `${account}: ${title}`,
    description,
    columns: [
      int("titulo", "Conta"),
      int("parcela", "Parcela"),
      { key: "parceiro", label: partner },
      { key: "documento", label: "Documento" },
      { key: "categoria", label: "Categoria" },
      { key: "emissao", label: "Emissão", type: "date" },
      { key: "vencimento", label: "Vencimento", type: "date" },
      money("valor_original", "Valor"),
      money("valor_baixado", pay ? "Pago" : "Recebido"),
      money("saldo", "Saldo"),
      { key: "situacao", label: "Situação", type: "enum", labels: parcelStatus },
      int("dias_atraso", "Dias de atraso"),
    ],
    filters: ["periodo", partnerFilter, "categoriaFin"],
    periodLabel: "Vencimento",
    fixed: { status },
    sort: { key: "vencimento" },
    cards: [
      status === "quitado"
        ? { key: "valor_baixado", label: `Total ${pay ? "pago" : "recebido"}`, type: "money" }
        : { key: "saldo", label: "Saldo em aberto", type: "money" },
    ],
    notes: [
      "Previsto: parcelas ainda não baixadas, pelo vencimento e pelo saldo pendente. Parcelas canceladas não entram.",
      "Vencida: em aberto com vencimento anterior a hoje. A situação é calculada na consulta.",
    ],
  });
  const settledNotes = [realized, "O filtro de categoria inclui as subcategorias."];
  return [
    parcels("abertas", "em aberto", "Parcelas com saldo pendente, vencidas ou não.", "aberto"),
    parcels(
      "vencidas",
      "vencidas",
      "Parcelas em aberto com vencimento anterior a hoje.",
      "vencido",
    ),
    parcels(
      "a-vencer",
      "a vencer",
      "Parcelas em aberto com vencimento de hoje em diante.",
      "a_vencer",
    ),
    parcels(paid, paid, `Parcelas totalmente ${paid}, pelo vencimento.`, "quitado"),
    {
      id: `${kind}-baixas`,
      source: `${kind}-baixas`,
      group: "financeiro",
      title: `${done} por período`,
      description: `${done} registrados no período, um por baixa.`,
      columns: [
        int("numero", "Baixa"),
        { key: "data", label: "Data", type: "date" },
        int("titulo", "Conta"),
        int("parcela", "Parcela"),
        { key: "parceiro", label: partner },
        { key: "categoria", label: "Categoria" },
        { key: "conta", label: "Conta bancária" },
        { key: "forma", label: "Forma de pagamento" },
        money("valor", "Valor"),
        money("juros", "Juros"),
        money("multa", "Multa"),
        money("desconto", "Desconto"),
        money("total", "Total"),
      ],
      filters: ["periodo", partnerFilter, "categoriaFin", "conta"],
      sort: { key: "data", desc: true },
      cards: [{ key: "total", label: `Total ${pay ? "pago" : "recebido"}`, type: "money" }],
      notes: settledNotes,
    },
    {
      id: `${kind}-parceiro`,
      source: `${kind}-parceiro`,
      group: "financeiro",
      title: `${done} por ${partner.toLowerCase()}`,
      description: `Total ${pay ? "pago a" : "recebido de"} cada ${partner.toLowerCase()}.`,
      columns: [
        int("posicao", "Posição"),
        { key: "parceiro", label: partner },
        int("baixas", "Baixas"),
        money("total", "Total"),
        pct("participacao", "Participação"),
      ],
      filters: ["periodo", partnerFilter, "categoriaFin", "conta"],
      sort: { key: "posicao" },
      cards: [{ key: "total", label: `Total ${pay ? "pago" : "recebido"}`, type: "money" }],
      notes: settledNotes,
    },
    {
      id: `${kind}-categoria`,
      source: `${kind}-categoria`,
      group: "financeiro",
      title: pay ? "Despesas por categoria" : "Receitas por categoria",
      description: `${pay ? "Despesas pagas" : "Receitas recebidas"} por categoria financeira.`,
      columns: [
        { key: "categoria", label: "Categoria" },
        int("baixas", "Baixas"),
        money("total", "Total"),
        pct("participacao", "Participação"),
      ],
      filters: ["periodo", partnerFilter, "categoriaFin", "conta"],
      sort: { key: "total", desc: true },
      cards: [{ key: "total", label: `Total ${pay ? "pago" : "recebido"}`, type: "money" }],
      notes: [...settledNotes, noTransfers],
    },
  ];
}
const flowNotes = [
  "Realizado: movimentos financeiros efetivamente lançados nas contas. Previsto: parcelas em aberto, pelo vencimento e saldo pendente. Os dois nunca são somados.",
  "Sem filtro de conta, transferências entre contas próprias não entram em entradas nem saídas. Com uma conta selecionada, elas aparecem porque alteram o saldo daquela conta.",
  "Saldo inicial = saldo de abertura das contas + movimentos anteriores ao período.",
];
const flowColumns: Column[] = [
  period,
  money("saldo_inicial", "Saldo inicial"),
  money("entradas", "Entradas realizadas"),
  money("saidas", "Saídas realizadas"),
  money("resultado", "Resultado"),
  money("saldo_final", "Saldo final"),
  money("previsto_entradas", "A receber (previsto)"),
  money("previsto_saidas", "A pagar (previsto)"),
];
const flowCards = [
  { key: "saldo_inicial", label: "Saldo inicial", type: "money" as const },
  { key: "entradas", label: "Total de entradas", type: "money" as const },
  { key: "saidas", label: "Total de saídas", type: "money" as const },
  { key: "saldo_final", label: "Saldo final", type: "money" as const },
];
const flow = (id: string, title: string, visao: Visao): Report => ({
  id,
  source: "fluxo-periodo",
  group: "fluxo-caixa",
  title,
  description:
    "Saldo inicial, entradas, saídas e saldo final, com o previsto em colunas separadas.",
  columns: flowColumns,
  filters: ["periodo", "conta", "categoriaFin"],
  fixed: { visao },
  sort: { key: "periodo" },
  cards: flowCards,
  notes: flowNotes,
});
const flowReports: Report[] = [
  flow("fluxo-diario", "Fluxo de caixa diário", "day"),
  flow("fluxo-semanal", "Fluxo de caixa semanal", "week"),
  flow("fluxo-mensal", "Fluxo de caixa mensal", "month"),
  {
    id: "fluxo-conta",
    source: "fluxo-conta",
    group: "fluxo-caixa",
    title: "Fluxo de caixa por conta bancária",
    description: "Saldo inicial, movimentos e saldo final de cada conta.",
    columns: [
      { key: "conta", label: "Conta" },
      { key: "banco", label: "Banco" },
      money("saldo_inicial", "Saldo inicial"),
      money("entradas", "Entradas"),
      money("saidas", "Saídas"),
      money("transferencias", "Transferências (líquido)"),
      money("saldo_final", "Saldo final"),
    ],
    filters: ["periodo", "conta"],
    sort: { key: "conta" },
    cards: flowCards,
    notes: [
      "Entradas e saídas não incluem transferências entre contas próprias, mostradas em coluna separada: no total da empresa elas se anulam.",
      "Mostra as contas ativas e as inativas que tiveram movimento.",
    ],
  },
  {
    id: "fluxo-categoria",
    source: "fluxo-categoria",
    group: "fluxo-caixa",
    title: "Fluxo de caixa por categoria",
    description: "Entradas e saídas realizadas por categoria financeira.",
    columns: [
      { key: "categoria", label: "Categoria" },
      { key: "tipo", label: "Tipo", type: "enum", labels: categoryType },
      money("entradas", "Entradas"),
      money("saidas", "Saídas"),
      money("resultado", "Resultado"),
    ],
    filters: ["periodo", "conta", "categoriaFin"],
    sort: { key: "categoria" },
    cards: [
      { key: "entradas", label: "Total de entradas", type: "money" },
      { key: "saidas", label: "Total de saídas", type: "money" },
    ],
    notes: [
      "Somente movimentos realizados. " + noTransfers,
      "Estornos de baixas aparecem no sentido inverso do movimento original.",
    ],
  },
  {
    id: "fluxo-comparativo",
    source: "fluxo-periodo",
    group: "fluxo-caixa",
    title: "Comparativo entre entradas e saídas",
    description: "Entradas, saídas e resultado realizados em cada período.",
    columns: flowColumns.filter((c) =>
      ["periodo", "entradas", "saidas", "resultado"].includes(c.key),
    ),
    filters: ["periodo", "visao", "conta", "categoriaFin"],
    sort: { key: "periodo" },
    cards: [
      { key: "entradas", label: "Total de entradas", type: "money" },
      { key: "saidas", label: "Total de saídas", type: "money" },
      { key: "resultado", label: "Resultado", type: "money" },
    ],
    notes: flowNotes.slice(0, 2),
  },
];
const marginColumns: Column[] = [
  money("receita", "Receita líquida"),
  money("custo", "Custo"),
  money("margem", "Margem bruta"),
  pct("margem_pct", "Margem bruta %"),
];
const marginCards = [
  { key: "receita", label: "Receita líquida", type: "money" as const },
  { key: "custo", label: "Custo dos produtos", type: "money" as const },
  { key: "margem", label: "Margem bruta estimada", type: "money" as const },
  { key: "margem_pct", label: "Margem bruta %", type: "percent" as const },
];
const managerialReports: Report[] = [
  {
    id: "ger-resultado",
    source: "ger-resultado",
    group: "gerenciais",
    title: "Resultado financeiro por período",
    description: "Comparativo e evolução de receitas recebidas e despesas pagas.",
    columns: [
      period,
      money("receitas", "Receitas recebidas"),
      money("despesas", "Despesas pagas"),
      money("resultado", "Resultado"),
    ],
    filters: ["periodo", "visao", "conta", "categoriaFin"],
    sort: { key: "periodo" },
    cards: [
      { key: "receitas", label: "Receitas recebidas", type: "money" },
      { key: "despesas", label: "Despesas pagas", type: "money" },
      { key: "resultado", label: "Resultado financeiro", type: "money" },
    ],
    notes: [
      "Regime de caixa. " + realized,
      noTransfers,
      "Não é resultado contábil nem lucro líquido.",
    ],
  },
  {
    id: "ger-evolucao",
    source: "ger-evolucao",
    group: "gerenciais",
    title: "Evolução das vendas e das compras",
    description: "Valor e quantidade de pedidos concluídos em cada período.",
    columns: [
      period,
      money("vendas", "Vendas"),
      int("pedidos_venda", "Pedidos de saída"),
      money("compras", "Compras"),
      int("pedidos_compra", "Pedidos de entrada"),
    ],
    filters: ["periodo", "visao"],
    sort: { key: "periodo" },
    cards: [
      { key: "vendas", label: "Total vendido", type: "money" },
      { key: "compras", label: "Total comprado", type: "money" },
    ],
    notes: [concluded],
  },
  {
    id: "ger-margem-periodo",
    source: "ger-margem-periodo",
    group: "gerenciais",
    title: "Margem bruta estimada",
    description: "Receita líquida, custo e margem bruta das vendas em cada período.",
    columns: [period, ...marginColumns],
    filters: ["periodo", "visao", "cliente", "produto", "categoria"],
    sort: { key: "periodo" },
    cards: marginCards,
    notes: margin,
  },
  {
    id: "ger-margem-produto",
    source: "ger-margem-produto",
    group: "gerenciais",
    title: "Rentabilidade por produto",
    description: "Margem bruta de cada produto vendido.",
    columns: [
      { key: "codigo", label: "Código" },
      { key: "produto", label: "Produto" },
      { key: "categoria", label: "Categoria" },
      { key: "unidade", label: "Un." },
      qty("quantidade", "Quantidade"),
      ...marginColumns,
    ],
    filters: ["periodo", "cliente", "produto", "categoria"],
    sort: { key: "margem", desc: true },
    cards: marginCards,
    notes: margin,
  },
  {
    id: "ger-margem-categoria",
    source: "ger-margem-categoria",
    group: "gerenciais",
    title: "Rentabilidade por categoria",
    description: "Margem bruta por categoria de produto.",
    columns: [
      { key: "categoria", label: "Categoria" },
      int("produtos", "Produtos"),
      ...marginColumns,
    ],
    filters: ["periodo", "cliente", "produto", "categoria"],
    sort: { key: "margem", desc: true },
    cards: marginCards,
    notes: margin,
  },
  {
    id: "ger-capital",
    source: "ger-capital",
    group: "gerenciais",
    title: "Capital imobilizado em estoque",
    description: "Valor parado em estoque, por categoria.",
    columns: [
      { key: "categoria", label: "Categoria" },
      int("produtos", "Produtos"),
      int("com_estoque", "Com estoque"),
      money("valor", "Capital em estoque"),
      pct("participacao", "Participação"),
    ],
    filters: ["categoria"],
    sort: { key: "valor", desc: true },
    cards: [{ key: "valor", label: "Capital em estoque", type: "money" }],
    notes: [
      "Capital imobilizado = quantidade em estoque × custo médio, no momento da consulta.",
      averageCost,
    ],
  },
  {
    id: "ger-balanco",
    source: "ger-balanco",
    group: "gerenciais",
    view: "balanco",
    title: "Balanço Financeiro",
    description: "Análise gerencial de receitas, despesas e movimentações financeiras.",
    columns: [],
    filters: ["periodo", "conta", "categoriaFin", "status"],
    sort: { key: "data" },
    notes: [
      "Regime de caixa: considera a data em que o pagamento ou recebimento foi efetivamente realizado, não o vencimento nem a emissão. Contas em aberto não entram.",
      "Baixas parciais entram somente pelo valor efetivamente baixado, incluindo juros e multa e descontando abatimentos.",
      "Resultado financeiro = receitas realizadas − despesas realizadas, antes da análise separada dos investimentos.",
      "Investimentos são os pagamentos em categorias de despesa marcadas como investimento (e suas subcategorias); não entram nas despesas.",
      "Transferências entre contas próprias aparecem à parte, uma única vez, e não alteram receitas, despesas nem o resultado.",
      "Estornos não apagam o lançamento original: entram com valor negativo na data em que foram realizados.",
      "Margem financeira = resultado ÷ receitas × 100; fica indisponível quando não há receitas no período.",
    ],
  },
];
export const reports: Report[] = [
  ...orderReports("vendas"),
  ...orderReports("compras"),
  ...stockReports,
  ...financeReports("pagar"),
  ...financeReports("receber"),
  ...flowReports,
  ...managerialReports,
];
export const reportsOf = (group: ReportGroup) => reports.filter((report) => report.group === group);
export const findReport = (id: string) => reports.find((report) => report.id === id);
export const visaoOptions: readonly Option[] = [
  { value: "day", label: "Diária" },
  { value: "week", label: "Semanal" },
  { value: "month", label: "Mensal" },
];
/** Columns the user may order by (every displayed column exists in the source). */
export const sortableKeys = (report: Report) => report.columns.map((column) => column.key);
