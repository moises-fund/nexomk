export const catalogKinds = [
  "clientes",
  "fornecedores",
  "produtos",
  "categorias",
  "unidades",
  "formas-pagamento",
  "contas-bancarias",
] as const;
export type CatalogKind = (typeof catalogKinds)[number];
export type CatalogRow = {
  id: string;
  empresa_id: string;
  [key: string]: string | number | boolean | null;
};
export type Option = { value: string; label: string };
export type Field = {
  key: string;
  label: string;
  type?: "text" | "email" | "number" | "date" | "select" | "textarea" | "switch" | "relation";
  required?: boolean;
  max?: number;
  step?: string;
  options?: readonly Option[];
  relation?: "categorias" | "unidades";
  group?: string;
  placeholder?: string;
  hint?: string;
};
const status: Field = {
  key: "status",
  label: "Status",
  type: "select",
  options: [
    { value: "ativo", label: "Ativo" },
    { value: "inativo", label: "Inativo" },
  ],
};
export const personTypes = [
  { value: "juridica", label: "Pessoa jurídica" },
  { value: "fisica", label: "Pessoa física" },
] as const;
export const bankTypes = [
  { value: "corrente", label: "Conta corrente" },
  { value: "poupanca", label: "Conta poupança" },
  { value: "caixa", label: "Caixa" },
  { value: "carteira", label: "Carteira" },
  { value: "outros", label: "Outros" },
] as const;
export const paymentTypes = [
  { value: "dinheiro", label: "Dinheiro" },
  { value: "pix", label: "PIX" },
  { value: "debito", label: "Cartão de débito" },
  { value: "credito", label: "Cartão de crédito" },
  { value: "boleto", label: "Boleto" },
  { value: "transferencia", label: "Transferência" },
  { value: "deposito", label: "Depósito" },
  { value: "outros", label: "Outros" },
] as const;
export const states = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;
const personFields: Field[] = [
  {
    key: "tipo_pessoa",
    label: "Tipo de pessoa",
    type: "select",
    options: personTypes,
    group: "Identificação",
  },
  { key: "nome", label: "Nome / razão social", required: true, max: 200 },
  { key: "nome_fantasia", label: "Nome fantasia", max: 200 },
  { key: "cpf_cnpj", label: "CPF / CNPJ", max: 18 },
  { key: "inscricao_estadual", label: "Inscrição estadual", max: 30 },
  status,
  { key: "telefone", label: "Telefone", max: 30, group: "Contato" },
  { key: "email", label: "E-mail", type: "email", max: 254 },
  { key: "cep", label: "CEP", max: 9, group: "Endereço" },
  { key: "endereco", label: "Endereço", max: 200 },
  { key: "numero", label: "Número", max: 20 },
  { key: "complemento", label: "Complemento", max: 100 },
  { key: "bairro", label: "Bairro", max: 100 },
  { key: "cidade", label: "Cidade", max: 100 },
  {
    key: "uf",
    label: "UF",
    type: "select",
    options: [
      { value: "", label: "Não informada" },
      ...states.map((value) => ({ value, label: value })),
    ],
  },
  { key: "observacoes", label: "Observações", type: "textarea", max: 4000, group: "Observações" },
];
export type CatalogConfig = {
  title: string;
  singular: string;
  table:
    | "clientes"
    | "fornecedores"
    | "produtos"
    | "categorias"
    | "unidades_medida"
    | "formas_pagamento"
    | "contas_bancarias";
  primary: string;
  search: string[];
  fields: Field[];
  columns: { key: string; label: string; format?: "money" | "boolean" | "option" }[];
  filter?: {
    key: string;
    label: string;
    options?: readonly Option[];
    relation?: "categorias" | "unidades";
  };
  defaults: Record<string, string | number | boolean | null>;
};
const clientFields: Field[] = [
  ...personFields.slice(0, -1),
  {
    key: "prazo_pagamento",
    label: "Prazo de pagamento (dias)",
    max: 100,
    group: "Condições comerciais",
    placeholder: "Ex.: 30/60/90",
    hint: "Opcional. Dias após a data do pedido, um por parcela; use 0 para à vista.",
  },
  ...personFields.slice(-1),
];
const personDefaults = Object.fromEntries(
  clientFields.map((f) => [
    f.key,
    f.key === "tipo_pessoa" ? "juridica" : f.key === "status" ? "ativo" : "",
  ]),
);
const people = (
  title: string,
  singular: string,
  table: "clientes" | "fornecedores",
  fields: Field[] = personFields,
): CatalogConfig => ({
  title,
  singular,
  table,
  primary: "nome",
  search: ["nome", "cpf_cnpj"],
  fields,
  columns: [
    { key: "nome", label: "Nome / razão social" },
    { key: "cpf_cnpj", label: "CPF / CNPJ" },
    { key: "cidade", label: "Cidade" },
    { key: "telefone", label: "Telefone" },
  ],
  filter: { key: "tipo_pessoa", label: "Tipo de pessoa", options: personTypes },
  defaults: personDefaults,
});
export const catalogs: Record<CatalogKind, CatalogConfig> = {
  clientes: people("Clientes", "cliente", "clientes", clientFields),
  fornecedores: people("Fornecedores", "fornecedor", "fornecedores"),
  produtos: {
    title: "Produtos",
    singular: "produto",
    table: "produtos",
    primary: "descricao",
    search: ["descricao", "codigo_interno", "codigo_barras"],
    fields: [
      {
        key: "codigo_interno",
        label: "Código interno",
        required: true,
        max: 50,
        group: "Identificação",
      },
      { key: "codigo_barras", label: "Código de barras", max: 50 },
      { key: "descricao", label: "Descrição", required: true, max: 200 },
      { key: "descricao_reduzida", label: "Descrição reduzida", max: 60 },
      { key: "categoria_id", label: "Categoria", type: "relation", relation: "categorias" },
      {
        key: "unidade_medida_id",
        label: "Unidade de medida",
        type: "relation",
        relation: "unidades",
      },
      status,
      {
        key: "preco_custo",
        label: "Preço de custo (R$)",
        type: "number",
        step: "0.01",
        group: "Valores e limites",
      },
      { key: "preco_venda", label: "Preço de venda (R$)", type: "number", step: "0.01" },
      { key: "estoque_minimo", label: "Estoque mínimo", type: "number", step: "0.001" },
      { key: "estoque_maximo", label: "Estoque máximo", type: "number", step: "0.001" },
      {
        key: "observacoes",
        label: "Observações",
        type: "textarea",
        max: 4000,
        group: "Observações",
      },
    ],
    columns: [
      { key: "codigo_interno", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "categoria_nome", label: "Categoria" },
      { key: "unidade_nome", label: "Unidade" },
      { key: "preco_venda", label: "Preço de venda", format: "money" },
    ],
    filter: { key: "categoria_id", label: "Categoria", relation: "categorias" },
    defaults: {
      codigo_interno: "",
      codigo_barras: "",
      descricao: "",
      descricao_reduzida: "",
      categoria_id: null,
      unidade_medida_id: null,
      preco_custo: 0,
      preco_venda: 0,
      estoque_minimo: 0,
      estoque_maximo: 0,
      observacoes: "",
      status: "ativo",
    },
  },
  categorias: {
    title: "Categorias",
    singular: "categoria",
    table: "categorias",
    primary: "nome",
    search: ["nome"],
    fields: [
      { key: "nome", label: "Nome", max: 100, required: true, group: "Categoria" },
      {
        key: "categoria_pai_id",
        label: "Categoria superior",
        type: "relation",
        relation: "categorias",
      },
      { key: "descricao", label: "Descrição", type: "textarea", max: 500 },
      status,
    ],
    columns: [
      { key: "nome", label: "Categoria" },
      { key: "categoria_pai_nome", label: "Categoria superior" },
      { key: "descricao", label: "Descrição" },
    ],
    filter: { key: "categoria_pai_id", label: "Categoria superior", relation: "categorias" },
    defaults: { nome: "", descricao: "", categoria_pai_id: null, status: "ativo" },
  },
  unidades: {
    title: "Unidades de medida",
    singular: "unidade de medida",
    table: "unidades_medida",
    primary: "descricao",
    search: ["descricao", "unidade"],
    fields: [
      { key: "unidade", label: "Unidade", required: true, max: 10, group: "Unidade de medida" },
      { key: "descricao", label: "Descrição", required: true, max: 100 },
      { key: "simbolo", label: "Símbolo", max: 10 },
      status,
    ],
    columns: [
      { key: "unidade", label: "Unidade" },
      { key: "descricao", label: "Descrição" },
      { key: "simbolo", label: "Símbolo" },
    ],
    defaults: { unidade: "", descricao: "", simbolo: "", status: "ativo" },
  },
  "formas-pagamento": {
    title: "Formas de pagamento",
    singular: "forma de pagamento",
    table: "formas_pagamento",
    primary: "nome",
    search: ["nome"],
    fields: [
      { key: "nome", label: "Nome", required: true, max: 100, group: "Forma de pagamento" },
      { key: "tipo", label: "Tipo", type: "select", options: paymentTypes },
      {
        key: "gera_movimento_financeiro",
        label: "Gera movimento financeiro automático",
        type: "switch",
      },
      status,
    ],
    columns: [
      { key: "nome", label: "Nome" },
      { key: "tipo", label: "Tipo", format: "option" },
      { key: "gera_movimento_financeiro", label: "Movimento automático", format: "boolean" },
    ],
    filter: { key: "tipo", label: "Tipo", options: paymentTypes },
    defaults: { nome: "", tipo: "outros", gera_movimento_financeiro: false, status: "ativo" },
  },
  "contas-bancarias": {
    title: "Contas bancárias",
    singular: "conta bancária",
    table: "contas_bancarias",
    primary: "descricao",
    search: ["descricao", "banco"],
    fields: [
      { key: "descricao", label: "Descrição", required: true, max: 100, group: "Conta financeira" },
      { key: "tipo", label: "Tipo", type: "select", options: bankTypes },
      { key: "banco", label: "Banco", max: 100 },
      { key: "agencia", label: "Agência", max: 20 },
      { key: "conta", label: "Conta", max: 30 },
      { key: "digito", label: "Dígito", max: 5 },
      {
        key: "saldo_inicial",
        label: "Saldo inicial (R$)",
        type: "number",
        step: "0.01",
        group: "Saldo de abertura",
      },
      { key: "data_saldo_inicial", label: "Data do saldo inicial", type: "date" },
      status,
    ],
    columns: [
      { key: "descricao", label: "Descrição" },
      { key: "banco", label: "Banco" },
      { key: "tipo", label: "Tipo", format: "option" },
      { key: "saldo_inicial", label: "Saldo inicial", format: "money" },
    ],
    filter: { key: "tipo", label: "Tipo", options: bankTypes },
    defaults: {
      descricao: "",
      tipo: "corrente",
      banco: "",
      agencia: "",
      conta: "",
      digito: "",
      saldo_inicial: 0,
      data_saldo_inicial: null,
      status: "ativo",
    },
  },
};
export function displayValue(
  kind: CatalogKind,
  key: string,
  value: CatalogRow[string] | undefined,
  format?: string,
) {
  if (format === "money")
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
      Number(value ?? 0),
    );
  if (format === "boolean") return value ? "Sim" : "Não";
  if (format === "option")
    return (
      catalogs[kind].fields.find((f) => f.key === key)?.options?.find((o) => o.value === value)
        ?.label ?? String(value ?? "—")
    );
  if (key === "cpf_cnpj" && typeof value === "string")
    return value.length === 11
      ? value.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
      : value.length === 14
        ? value.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5")
        : value || "—";
  return value === null || value === "" || value === undefined ? "—" : String(value);
}
