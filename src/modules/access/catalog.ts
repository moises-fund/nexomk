/** Modules and actions shown in the permission screens; only pairs the system really checks are offered. */
export const actionOrder = [
  "visualizar",
  "criar",
  "editar",
  "excluir",
  "aprovar",
  "confirmar",
  "processar",
  "concluir",
  "entrada",
  "saida",
  "ajustar",
  "cancelar",
  "baixar",
  "estornar",
  "exportar",
  "inativar",
  "duplicar",
  "precificar",
  "reajustar",
  "vincular",
  "selecionar",
] as const;
export type Action = (typeof actionOrder)[number];
export const moduleGroups = [
  { label: "Visão geral", modules: [{ key: "dashboard", title: "Dashboard" }] },
  {
    label: "Cadastros",
    modules: [
      { key: "clientes", title: "Clientes" },
      { key: "fornecedores", title: "Fornecedores" },
      { key: "produtos", title: "Produtos" },
      { key: "categorias", title: "Categorias de produtos" },
      { key: "unidades", title: "Unidades de medida" },
      { key: "formas-pagamento", title: "Formas de pagamento" },
      { key: "contas-bancarias", title: "Contas bancárias e extrato" },
    ],
  },
  {
    label: "Pedidos",
    modules: [
      { key: "pedidos-entrada", title: "Pedidos de entrada" },
      { key: "pedidos-saida", title: "Pedidos de saída" },
      { key: "vendas-mobile", title: "Nexo MK Vendas (aplicativo do vendedor)" },
      { key: "vendas-clientes", title: "Nexo MK Vendas: clientes" },
      { key: "vendas-estoque", title: "Nexo MK Vendas: estoque" },
    ],
  },
  {
    label: "Comercial",
    modules: [
      { key: "tabelas-precos", title: "Tabelas de preços" },
      { key: "historico-precos", title: "Histórico de preços" },
      { key: "precos-pedidos", title: "Preços nos pedidos de saída" },
    ],
  },
  {
    label: "Estoque",
    modules: [
      { key: "estoque-atual", title: "Estoque atual e locais" },
      { key: "movimentacoes", title: "Movimentações" },
      { key: "transferencias", title: "Transferências de estoque" },
      { key: "inventario", title: "Inventário" },
    ],
  },
  {
    label: "Financeiro",
    modules: [
      { key: "contas-pagar", title: "Contas a pagar" },
      { key: "contas-receber", title: "Contas a receber" },
      { key: "baixa-documentos", title: "Baixa de documentos" },
      { key: "transferencias-financeiras", title: "Transferências entre contas" },
      { key: "conciliacao-bancaria", title: "Conciliação bancária" },
      { key: "fluxo-caixa", title: "Fluxo de caixa" },
      { key: "categorias-financeiras", title: "Categorias financeiras" },
    ],
  },
  {
    label: "Relatórios",
    modules: [
      { key: "relatorios-vendas", title: "Relatório de vendas" },
      { key: "relatorios-compras", title: "Relatório de compras" },
      { key: "relatorios-estoque", title: "Relatório de estoque" },
      { key: "relatorios-financeiro", title: "Relatório financeiro" },
      { key: "relatorios-fluxo-caixa", title: "Relatório de fluxo de caixa" },
      { key: "relatorios-gerenciais", title: "Relatórios gerenciais" },
    ],
  },
  {
    label: "Administração",
    modules: [
      { key: "usuarios", title: "Usuários" },
      { key: "perfis", title: "Perfis de acesso" },
      { key: "permissoes", title: "Permissões" },
      { key: "empresa", title: "Empresa" },
      { key: "configuracoes", title: "Configurações" },
      { key: "configuracoes-gerais", title: "Configurações gerais" },
      { key: "configuracoes-pedidos", title: "Configurações de pedidos" },
      { key: "configuracoes-estoque", title: "Configurações de estoque" },
      { key: "configuracoes-financeiro", title: "Configurações financeiras" },
      { key: "configuracoes-seguranca", title: "Configurações de segurança" },
      { key: "configuracoes-personalizacao", title: "Personalização" },
      { key: "auditoria", title: "Auditoria" },
    ],
  },
] as const;
const defaults: Record<Action, string> = {
  visualizar: "Visualizar",
  criar: "Cadastrar",
  editar: "Editar",
  excluir: "Excluir",
  aprovar: "Aprovar",
  confirmar: "Confirmar",
  processar: "Processar",
  concluir: "Concluir",
  entrada: "Registrar entradas",
  saida: "Registrar saídas",
  ajustar: "Realizar ajustes",
  cancelar: "Cancelar",
  baixar: "Registrar baixa",
  estornar: "Estornar",
  exportar: "Exportar (Excel e PDF)",
  inativar: "Inativar e ativar",
  duplicar: "Duplicar",
  precificar: "Alterar preços",
  reajustar: "Aplicar reajustes em lote",
  vincular: "Gerenciar vinculações",
  selecionar: "Selecionar",
};
const orders = {
  criar: "Criar pedidos",
  editar: "Editar rascunhos",
  confirmar: "Confirmar pedidos",
  processar: "Processar pedidos",
  concluir: "Concluir pedidos",
  cancelar: "Cancelar pedidos",
};
const titles = {
  criar: "Cadastrar contas",
  editar: "Editar contas",
  cancelar: "Cancelar contas",
  baixar: "Registrar baixas",
  estornar: "Estornar baixas",
};
const specific: Record<string, Partial<Record<Action, string>>> = {
  "pedidos-entrada": orders,
  "pedidos-saida": orders,
  "vendas-mobile": { visualizar: "Acessar o aplicativo", criar: "Lançar pedidos pelo aplicativo" },
  "tabelas-precos": { criar: "Criar tabelas", editar: "Editar dados e validade" },
  "historico-precos": { visualizar: "Consultar histórico" },
  "precos-pedidos": {
    selecionar: "Escolher a tabela manualmente",
    editar: "Alterar preços manualmente",
    aprovar: "Autorizar preços ou descontos acima do limite",
  },
  "vendas-clientes": { visualizar: "Ver todos os clientes (não só a carteira)" },
  "vendas-estoque": { visualizar: "Ver o estoque no catálogo" },
  "estoque-atual": { criar: "Cadastrar locais de estoque", editar: "Editar locais de estoque" },
  movimentacoes: {
    visualizar: "Consultar movimentações",
    criar: "Lançar estoque de pedidos antecipadamente",
    entrada: "Registrar entradas",
    saida: "Registrar saídas",
    ajustar: "Realizar ajustes",
    estornar: "Estornar movimentações",
  },
  transferencias: { criar: "Criar transferências", aprovar: "Efetivar", cancelar: "Cancelar" },
  inventario: {
    criar: "Iniciar inventário",
    editar: "Informar contagens",
    aprovar: "Aprovar ajustes",
    cancelar: "Cancelar inventário",
  },
  "contas-pagar": titles,
  "contas-receber": titles,
  "transferencias-financeiras": { criar: "Registrar transferências", estornar: "Estornar" },
  "conciliacao-bancaria": {
    criar: "Importar extratos",
    editar: "Conciliar e ignorar lançamentos",
    excluir: "Excluir importações",
  },
  usuarios: { criar: "Cadastrar usuários", editar: "Editar, ativar, desativar e redefinir senha" },
  perfis: { criar: "Criar perfis", editar: "Editar, ativar e desativar perfis" },
  permissoes: { editar: "Gerenciar permissões de perfis e usuários" },
  auditoria: { visualizar: "Consultar registros e detalhes" },
  configuracoes: { visualizar: "Visualizar configurações e histórico" },
  "configuracoes-gerais": { editar: "Alterar geral, documentos, notificações e relatórios" },
  "configuracoes-pedidos": { editar: "Alterar configurações de pedidos" },
  "configuracoes-estoque": { editar: "Alterar configurações de estoque" },
  "configuracoes-financeiro": { editar: "Alterar configurações financeiras" },
  "configuracoes-seguranca": { editar: "Alterar configurações de segurança" },
  "configuracoes-personalizacao": { editar: "Alterar personalização da empresa" },
};
export function actionLabel(module: string, action: string) {
  return specific[module]?.[action as Action] ?? defaults[action as Action] ?? action;
}
export function moduleTitle(module: string) {
  for (const group of moduleGroups)
    for (const item of group.modules) if (item.key === module) return item.title;
  return module;
}
export type CatalogItem = { id: string; modulo: string; acao: string };
export type Override = { permissao_id: string; efeito: "conceder" | "negar" };
export type Origin = "perfil" | "individual" | "retirada" | "nenhuma";
/** Precedence: an individual removal beats everything, an individual grant adds to the profile. */
export function effectiveIds(profileIds: Iterable<string>, overrides: readonly Override[]) {
  const result = new Set(profileIds);
  for (const item of overrides)
    if (item.efeito === "conceder") result.add(item.permissao_id);
    else result.delete(item.permissao_id);
  return result;
}
export function permissionOrigin(
  id: string,
  profileIds: ReadonlySet<string>,
  selected: ReadonlySet<string>,
): Origin {
  if (selected.has(id)) return profileIds.has(id) ? "perfil" : "individual";
  return profileIds.has(id) ? "retirada" : "nenhuma";
}
/** Individual permissions are only the differences between the wanted access and the profile. */
export function overridesFromSelection(
  profileIds: ReadonlySet<string>,
  selected: ReadonlySet<string>,
  catalog: readonly CatalogItem[],
): Override[] {
  const result: Override[] = [];
  for (const item of catalog) {
    const inherited = profileIds.has(item.id);
    const wanted = selected.has(item.id);
    if (wanted && !inherited) result.push({ permissao_id: item.id, efeito: "conceder" });
    if (!wanted && inherited) result.push({ permissao_id: item.id, efeito: "negar" });
  }
  return result;
}
export function sortedActions(items: readonly CatalogItem[]) {
  return [...items].sort(
    (a, b) => actionOrder.indexOf(a.acao as Action) - actionOrder.indexOf(b.acao as Action),
  );
}
export const auditActionLabels: Record<string, string> = {
  insert: "Criação",
  update: "Alteração",
  delete: "Exclusão",
  redefinir_senha: "Redefinição de senha",
  alterar_email: "Alteração de e-mail",
  bloquear_login: "Bloqueio de acesso",
  liberar_login: "Liberação de acesso",
};
export const auditTableLabels: Record<string, string> = {
  user_roles: "Vínculo do usuário",
  usuarios: "Usuário",
  profiles: "Dados do usuário",
  perfis: "Perfil de acesso",
  perfil_permissoes: "Permissão do perfil",
  usuario_permissoes: "Permissão individual",
  vendedor_clientes: "Carteira de clientes do vendedor",
  empresas: "Empresa",
  configuracoes_empresa: "Configurações da empresa",
  pedido_configuracoes: "Configurações de pedidos",
  estoque_configuracoes: "Configurações de estoque",
  financeiro_configuracoes: "Configurações financeiras",
};
export const auditAction = (value: string) => auditActionLabels[value] ?? value;
export const auditTable = (value: string) => auditTableLabels[value] ?? value.replaceAll("_", " ");
