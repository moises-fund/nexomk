import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import {
  Undo2,
  ArrowLeft,
  Ban,
  Check,
  LoaderCircle,
  MessageCircle,
  Plus,
  Printer,
  Save,
  Trash2,
  WandSparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { foundationOptions } from "@/modules/foundation/queries";
import { orderNumber } from "@/modules/settings/config";
import { useSettings } from "@/modules/settings/appearance";
import { can, type Permission } from "@/modules/foundation/navigation";
import { CompanyPage } from "@/modules/foundation/company-page";
import { AccessDenied } from "@/components/shared/states";
import {
  eventLabels,
  intervalOptions,
  isEditable,
  orderMeta,
  statusLabels,
  transitionLabels,
  transitionPermission,
  transitions,
  type OrderKind,
  type OrderStatus,
} from "./config";
import {
  addMonths,
  buildInstallments,
  buildTermInstallments,
  dateText,
  formatMoney,
  inputText,
  moneyText,
  orderTotals,
  parseAmount,
  quantityText,
  stockAfter,
  todayIso,
  type Interval,
} from "./money";
import { changeOrderStatus, saveOrder, type getOrder } from "./orders.functions";
import { orderDetailOptions, orderStockOptions, paymentMethodOptions } from "./queries";
import { OrderMirror, type MirrorCompany } from "./order-mirror";
import { orderMessage, whatsappNumber, whatsappUrl } from "./share";
import { termDays, termLabel } from "@/modules/catalogs/terms";
import { parseSigned, qtyUnits } from "@/modules/stock/amounts";
import { saveOrderSchema, statusSchema } from "./validation";
import { OrderPicker } from "./order-picker";
import {
  isIntact,
  needsReason,
  OrderAuthorization,
  OrderTableSelect,
  PriceHint,
  quoteFor,
  quoteInput,
  quoteMap,
  repricedLines,
  useOrderQuotes,
  type PricedLine,
} from "./order-prices";
import { quoteOptions } from "@/modules/pricing/queries";
import { ORDER_PRICE_MODULE } from "@/modules/pricing/config";
import { OrderListLink } from "./order-links";
import { OrderStock } from "@/modules/stock/order-stock";
import { OrderFinance } from "@/modules/finance/order-finance";
import { OrderTrace } from "./order-trace";
type Detail = Awaited<ReturnType<typeof getOrder>>;
type NextStatus = Exclude<OrderStatus, "rascunho">;
type ItemDraft = PricedLine & {
  key: string;
  label: string;
  unidade: string;
  desconto: string;
  acrescimo: string;
};
type ParcelDraft = { key: string; vencimento: string; valor: string; forma_pagamento_id: string };
type Draft = {
  parceiro_id: string;
  parceiro_label: string;
  parceiro_origem: "" | "clientes" | "fornecedores";
  tabela_preco_id: string;
  data_pedido: string;
  previsao_entrega: string;
  condicao_pagamento: string;
  observacoes: string;
  desconto: string;
  acrescimo: string;
  itens: ItemDraft[];
  parcelas: ParcelDraft[];
};
const emptyItem = (key: string): ItemDraft => ({
  key,
  produto_id: "",
  label: "",
  unidade: "",
  quantidade: "1",
  preco_unitario: "0,00",
  desconto: "0,00",
  acrescimo: "0,00",
  preco_manual: false,
  preco_justificativa: "",
  recalcular: false,
  salvo: null,
});
function initialDraft(order: Detail | null, notes = ""): Draft {
  if (!order)
    return {
      parceiro_id: "",
      parceiro_label: "",
      parceiro_origem: "",
      tabela_preco_id: "",
      data_pedido: todayIso(),
      previsao_entrega: "",
      condicao_pagamento: "",
      observacoes: notes,
      desconto: "0,00",
      acrescimo: "0,00",
      itens: [emptyItem("i0")],
      parcelas: [],
    };
  return {
    parceiro_id: order.parceiro_id,
    parceiro_label: order.parceiro_nome,
    parceiro_origem: order.parceiro_origem,
    tabela_preco_id: order.tabela_preco_id,
    data_pedido: order.data_pedido,
    previsao_entrega: order.previsao_entrega ?? "",
    condicao_pagamento: order.condicao_pagamento,
    observacoes: order.observacoes,
    desconto: inputText(order.desconto),
    acrescimo: inputText(order.acrescimo),
    itens: order.itens.map((item, index) => ({
      key: `i${index}`,
      produto_id: item.produto_id,
      label: `${item.produto_codigo} — ${item.produto_descricao}`,
      unidade: item.unidade,
      quantidade: quantityText(item.quantidade),
      preco_unitario: inputText(item.preco_unitario),
      desconto: inputText(item.desconto),
      acrescimo: inputText(item.acrescimo),
      // Lines saved before price tables existed carry a typed price.
      preco_manual: !!item.preco_alterado_por_nome || !item.preco_origem,
      preco_justificativa: item.preco_justificativa,
      recalcular: false,
      salvo: item,
    })),
    parcelas: order.parcelas.map((parcel, index) => ({
      key: `p${index}`,
      vencimento: parcel.vencimento,
      valor: inputText(parcel.valor),
      forma_pagamento_id: parcel.forma_pagamento_id ?? "",
    })),
  };
}
export function OrderPage({ kind, id }: { kind: OrderKind; id: string }) {
  const { data } = useSuspenseQuery(foundationOptions());
  const module = orderMeta[kind].module;
  if (!data.company) return <CompanyPage />;
  if (!can(data.permissions, module)) return <AccessDenied />;
  if (id === "novo")
    return can(data.permissions, module, "criar") ? (
      <OrderDocument
        key="novo"
        kind={kind}
        company={data.company}
        permissions={data.permissions}
        order={null}
      />
    ) : (
      <AccessDenied />
    );
  return <LoadedOrder kind={kind} id={id} company={data.company} permissions={data.permissions} />;
}
function LoadedOrder({
  kind,
  id,
  company,
  permissions,
}: {
  kind: OrderKind;
  id: string;
  company: MirrorCompany & { id: string };
  permissions: readonly Permission[];
}) {
  const { data } = useSuspenseQuery(orderDetailOptions(company.id, kind, id));
  return (
    <OrderDocument
      key={`${data.id}-${data.updated_at}`}
      kind={kind}
      company={company}
      permissions={permissions}
      order={data}
    />
  );
}
function OrderDocument({
  kind,
  company,
  permissions,
  order,
}: {
  kind: OrderKind;
  company: MirrorCompany & { id: string };
  permissions: readonly Permission[];
  order: Detail | null;
}) {
  const companyId = company.id;
  const meta = orderMeta[kind];
  const status: OrderStatus = order?.status ?? "rascunho";
  const editable = order
    ? isEditable(status) && can(permissions, meta.module, "editar")
    : can(permissions, meta.module, "criar");
  const settings = useSettings();
  const rules = settings.pedidos[kind];
  const stockOn = settings.estoque.controle_ativo;
  // A new order starts with the company's default notes; they stay fixed while it is being typed.
  const [notes] = useState(rules.observacoes_padrao);
  const initial = useMemo(() => initialDraft(order, notes), [order, notes]);
  const label = order ? orderNumber(rules, order.numero) : "";
  const shown = useMemo(() => (order ? { ...order, numero: label } : null), [order, label]);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<OrderStatus | null>(null);
  const [reason, setReason] = useState("");
  // Payment term registered on the selected customer (optional).
  const [term, setTerm] = useState(order?.parceiro_prazo ?? "");
  const [generator, setGenerator] = useState({
    count: "1",
    firstDue: addMonths(initial.data_pedido, 1),
    interval: "mensal" as Interval,
    method: "",
  });
  const counter = useRef(1000);
  const nextKey = (prefix: string) => `${prefix}${counter.current++}`;
  const client = useQueryClient();
  const navigate = useNavigate();
  const methods = useQuery(paymentMethodOptions(companyId));
  const totals = useMemo(() => orderTotals(draft), [draft]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const productIds = useMemo(
    () => [...new Set(draft.itens.map((item) => item.produto_id).filter(Boolean))].sort(),
    [draft.itens],
  );
  const stock = useQuery({
    ...orderStockOptions(companyId, kind, productIds),
    enabled: editable && stockOn && productIds.length > 0,
    placeholderData: keepPreviousData,
  });
  // The same product may be on several lines: the preview uses the order's total quantity.
  const demand = useMemo(() => {
    const total = new Map<string, bigint>();
    for (const item of draft.itens) {
      const quantity = parseAmount(item.quantidade, 3);
      if (item.produto_id && quantity !== null)
        total.set(item.produto_id, (total.get(item.produto_id) ?? 0n) + quantity);
    }
    return total;
  }, [draft.itens]);
  // Sales prices come from the price tables; the database resolves and later validates each line.
  const priced = kind === "saida" && editable;
  const canPrice = can(permissions, ORDER_PRICE_MODULE, "editar");
  const quoteScope = {
    companyId,
    orderId: order?.id ?? null,
    parceiro_id: draft.parceiro_id,
    parceiro_origem: draft.parceiro_origem,
    data_pedido: draft.data_pedido,
    tabela_preco_id: draft.tabela_preco_id,
  };
  const price = useOrderQuotes(quoteScope, draft.itens, priced);
  const { quotes, ready } = price;
  const dateChanged = useRef(false);
  useEffect(() => {
    if (!priced || !ready) return;
    const changed = draft.itens.filter((item) => {
      const next = quoteFor(quotes, item)?.preco;
      return (
        !!next &&
        !item.preco_manual &&
        !isIntact(item) &&
        parseAmount(item.preco_unitario, 2) !== parseAmount(next, 2)
      );
    });
    if (changed.length) {
      const keys = new Set(changed.map((item) => item.key));
      setDraft((prev) => ({
        ...prev,
        itens: prev.itens.map((item) =>
          keys.has(item.key)
            ? { ...item, preco_unitario: inputText(quoteFor(quotes, item)?.preco ?? "0") }
            : item,
        ),
      }));
      if (dateChanged.current) toast.info("Preços atualizados conforme a data do pedido.");
    }
    dateChanged.current = false;
  }, [priced, ready, quotes, draft.itens]);
  // A saved line keeps its price; the user decides whether to bring it to today's table.
  const outdated = priced && ready
    ? draft.itens.filter((item) => {
        const now = quoteFor(quotes, item)?.preco;
        return (
          isIntact(item) &&
          !!now &&
          !!item.salvo?.preco_tabela &&
          parseAmount(now, 2) !== parseAmount(item.salvo.preco_tabela, 2)
        );
      })
    : [];
  const [reprice, setReprice] = useState<{ next: Partial<Draft>; keys: string[] } | null>(null);
  const [checking, setChecking] = useState(false);
  /** Changes the customer or the table; prices of lines already typed only change with consent. */
  async function moveTo(next: Partial<Draft>) {
    if (kind !== "saida" || !draft.itens.some((item) => item.produto_id)) return set(next);
    setChecking(true);
    try {
      const scope = {
        ...quoteScope,
        parceiro_id: next.parceiro_id ?? draft.parceiro_id,
        parceiro_origem: next.parceiro_origem ?? draft.parceiro_origem,
        tabela_preco_id: next.tabela_preco_id ?? draft.tabela_preco_id,
      };
      const result = await client.fetchQuery(quoteOptions(quoteInput(scope, draft.itens)));
      const affected = repricedLines(draft.itens, quotes, quoteMap(result.itens));
      if (affected.length) setReprice({ next, keys: affected.map((item) => item.key) });
      else
        setDraft((prev) => ({
          ...prev,
          ...next,
          itens: prev.itens.map((item) => ({ ...item, recalcular: true })),
        }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível consultar os preços.");
    } finally {
      setChecking(false);
    }
  }
  function applyReprice(keep: boolean) {
    if (!reprice) return;
    const keys = new Set(reprice.keys);
    const moved = Object.keys(reprice.next).length > 0;
    setDraft((prev) => ({
      ...prev,
      ...reprice.next,
      itens: prev.itens.map((item) =>
        !keys.has(item.key)
          ? moved
            ? { ...item, recalcular: true }
            : item
          : keep
            ? { ...item, preco_manual: true, recalcular: true }
            : { ...item, preco_manual: false, preco_justificativa: "", recalcular: true },
      ),
    }));
    setReprice(null);
  }
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["orders", companyId] }),
      client.invalidateQueries({ queryKey: ["admin", companyId, "auditoria"] }),
      // Concluding or cancelling an order may post or reverse stock.
      client.invalidateQueries({ queryKey: ["stock", companyId] }),
      // ...and generate or cancel the payable/receivable.
      client.invalidateQueries({ queryKey: ["finance", companyId] }),
    ]);
  const save = useServerFn(saveOrder);
  const saving = useMutation({
    mutationFn: save,
    onSuccess: async (result) => {
      await refresh();
      toast.success(order ? "Pedido salvo com sucesso." : "Pedido criado como rascunho.");
      if (!order)
        await navigate(
          kind === "entrada"
            ? { to: "/pedidos/entrada/$id", params: { id: result.id }, replace: true }
            : { to: "/pedidos/saida/$id", params: { id: result.id }, replace: true },
        );
    },
    onError: (error) => toast.error(error.message),
  });
  const change = useServerFn(changeOrderStatus);
  const changing = useMutation({
    mutationFn: change,
    onSuccess: async (result) => {
      await refresh();
      setPending(null);
      setReason("");
      toast.success(
        result.status === "cancelado"
          ? "Pedido cancelado."
          : `Pedido atualizado para ${statusLabels[result.status as OrderStatus].toLowerCase()}.`,
      );
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = saving.isPending || changing.isPending;
  const locked = !editable || busy || checking;
  const set = (values: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...values }));
  const setItem = (key: string, values: Partial<ItemDraft>) =>
    setDraft((prev) => ({
      ...prev,
      itens: prev.itens.map((item) => (item.key === key ? { ...item, ...values } : item)),
    }));
  const setParcel = (key: string, values: Partial<ParcelDraft>) =>
    setDraft((prev) => ({
      ...prev,
      parcelas: prev.parcelas.map((p) => (p.key === key ? { ...p, ...values } : p)),
    }));
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = saveOrderSchema.safeParse({
      companyId,
      kind,
      id: order?.id ?? null,
      values: {
        parceiro_id: draft.parceiro_id,
        ...(draft.parceiro_origem ? { parceiro_origem: draft.parceiro_origem } : {}),
        ...(kind === "saida" ? { tabela_preco_id: draft.tabela_preco_id } : {}),
        data_pedido: draft.data_pedido,
        previsao_entrega: draft.previsao_entrega,
        condicao_pagamento: draft.condicao_pagamento,
        observacoes: draft.observacoes,
        desconto: draft.desconto,
        acrescimo: draft.acrescimo,
        itens: draft.itens.map((item) => ({
          produto_id: item.produto_id,
          quantidade: item.quantidade,
          preco_unitario: item.preco_unitario,
          desconto: item.desconto,
          acrescimo: item.acrescimo,
          ...(kind === "saida"
            ? {
                preco_manual: item.preco_manual,
                preco_justificativa: item.preco_justificativa,
                recalcular: item.recalcular,
              }
            : {}),
        })),
        parcelas: draft.parcelas.map((parcel) => ({
          vencimento: parcel.vencimento,
          valor: parcel.valor,
          forma_pagamento_id: parcel.forma_pagamento_id,
        })),
      },
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.slice(1).join(".");
        const position = typeof issue.path[2] === "number" ? issue.path[2] + 1 : null;
        const generic = !/item|parcela|pedido/i.test(issue.message);
        next[path] ??=
          position && generic
            ? `${issue.path[1] === "itens" ? "Item" : "Parcela"} ${position}: ${issue.message}`
            : path === "parceiro_id"
              ? "Selecione um cliente ou fornecedor."
              : issue.message;
      }
      setErrors(next);
      toast.error("Confira os campos destacados.");
      return;
    }
    const unexplained = draft.itens.findIndex(
      (item) =>
        priced && needsReason(item, quoteFor(quotes, item)) && item.preco_justificativa.trim().length < 5,
    );
    if (unexplained >= 0) {
      setErrors({
        [`itens.${unexplained}.preco_unitario`]: `Item ${unexplained + 1}: informe a justificativa do preço alterado (mínimo de 5 caracteres).`,
      });
      toast.error("Confira os campos destacados.");
      return;
    }
    setErrors({});
    saving.mutate({ data: parsed.data });
  }
  function generate() {
    const count = Number(generator.count);
    if (!Number.isInteger(count) || count < 1 || count > 120 || !generator.firstDue) {
      toast.error("Informe de 1 a 120 parcelas e o primeiro vencimento.");
      return;
    }
    if (totals.net <= 0n) {
      toast.error("Inclua itens com valor antes de gerar as parcelas.");
      return;
    }
    const label = intervalOptions.find((o) => o.value === generator.interval)?.label ?? "";
    setDraft((prev) => ({
      ...prev,
      condicao_pagamento:
        prev.condicao_pagamento ||
        (count === 1 ? "Parcela única" : `${count}x — ${label.toLowerCase()}`),
      parcelas: buildInstallments(totals.net, count, generator.firstDue, generator.interval).map(
        (parcel) => ({
          key: nextKey("p"),
          vencimento: parcel.vencimento,
          valor: inputText(parcel.valor),
          forma_pagamento_id: generator.method,
        }),
      ),
    }));
  }
  function generateFromTerm() {
    const days = termDays(term);
    if (!days.length || !draft.data_pedido) return;
    if (totals.net <= 0n) {
      toast.error("Inclua itens com valor antes de gerar as parcelas.");
      return;
    }
    setDraft((prev) => ({
      ...prev,
      condicao_pagamento: prev.condicao_pagamento || termLabel(term),
      parcelas: buildTermInstallments(totals.net, prev.data_pedido, days).map((parcel) => ({
        key: nextKey("p"),
        vencimento: parcel.vencimento,
        valor: inputText(parcel.valor),
        forma_pagamento_id: generator.method,
      })),
    }));
  }
  function print() {
    if (!order) return;
    const title = document.title;
    document.title = `Pedido ${label} - ${order.parceiro_nome}`;
    window.print();
    document.title = title;
  }
  function share() {
    if (!order || !shown) return;
    if (!whatsappNumber(order.parceiro_telefone))
      toast.info("Cliente sem telefone válido no cadastro. Escolha o contato no WhatsApp.");
    const message = orderMessage(company.nome_fantasia || company.razao_social, shown);
    window.open(whatsappUrl(order.parceiro_telefone, message), "_blank", "noopener,noreferrer");
  }
  function confirmStatus() {
    if (!order || !pending) return;
    const parsed = statusSchema.safeParse({
      companyId,
      kind,
      id: order.id,
      status: pending,
      motivo: pending === "cancelado" ? reason : "",
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    changing.mutate({ data: parsed.data });
  }
  const actions = order
    ? transitions[status].filter(
        (next) =>
          can(permissions, meta.module, transitionPermission(next)) &&
          // Company rules: reopening a confirmed order and cancelling a concluded one.
          (next !== "rascunho" || rules.permitir_reabrir) &&
          (next !== "cancelado" || status !== "concluido" || rules.permitir_cancelar_concluido),
      )
    : [];
  // Discounts and increases the company switched off stay locked unless they already hold a value to clear.
  const blocked = (field: string, value: string) => {
    const off =
      parseAmount(value, 2) === 0n &&
      ((field === "desconto" && !rules.permitir_desconto) ||
      (field === "acrescimo" && !rules.permitir_acrescimo));
    return off ? "Não permitido nas configurações da empresa" : undefined;
  };
  const difference = totals.installments - totals.net;
  const messages = [...new Set(Object.values(errors))];
  const methodName = (id: string) =>
    methods.data?.find((m) => m.value === id)?.label ??
    order?.parcelas.find((p) => p.forma_pagamento_id === id)?.forma_pagamento_nome ??
    "";
  return (
    <>
      {shown && <OrderMirror kind={kind} company={company} order={shown} />}
      <div className="order-screen">
        <div className="page-heading">
          <div>
            <OrderListLink kind={kind} className="order-back">
              <ArrowLeft size={14} />
              {meta.title}
            </OrderListLink>
            <h1>{order ? `Pedido nº ${label}` : `Novo ${meta.singular}`}</h1>
            <p>
              {order
                ? `${meta.partner}: ${order.parceiro_nome}`
                : "O pedido será salvo como rascunho."}
            </p>
          </div>
          <span className={`status-tag order-status order-${status}`}>
            <span className="catalog-status-dot" />
            {statusLabels[status]}
          </span>
        </div>
        {order && (
          <div className="order-tools">
            {dirty && (
              <span className="order-hint">Salve as alterações para imprimir ou enviar.</span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={dirty || busy}
              onClick={print}
            >
              <Printer />
              Imprimir espelho
            </Button>
            {kind === "saida" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={dirty || busy}
                onClick={share}
              >
                <MessageCircle />
                Enviar no WhatsApp
              </Button>
            )}
          </div>
        )}
        {order?.status === "cancelado" && (
          <div className="order-notice" role="status">
            <strong>Pedido cancelado</strong>
            <span>
              {order.cancelado_em
                ? new Date(order.cancelado_em).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })
                : ""}
              {order.status_antes_cancelamento
                ? ` · status anterior: ${statusLabels[order.status_antes_cancelamento as OrderStatus] ?? order.status_antes_cancelamento}`
                : ""}
            </span>
            <p>Motivo: {order.motivo_cancelamento}</p>
          </div>
        )}
        {order && order.status !== "cancelado" && (
          <OrderAuthorization
            companyId={companyId}
            orderId={order.id}
            authorization={order.autorizacao}
            canAuthorize={status === "rascunho" && can(permissions, ORDER_PRICE_MODULE, "aprovar")}
          />
        )}
        <form onSubmit={submit} noValidate>
          <section className="order-section">
            <h2>Dados do pedido</h2>
            <div className="form-grid order-grid">
              <div className="field order-span-2">
                <label htmlFor="order-partner">{meta.partner} *</label>
                <OrderPicker
                  id="order-partner"
                  companyId={companyId}
                  source={meta.source}
                  value={draft.parceiro_id || null}
                  fallback={draft.parceiro_label}
                  label={meta.partner}
                  placeholder={`Selecione o ${meta.partner.toLowerCase()}`}
                  disabled={locked}
                  invalid={!!errors["parceiro_id"]}
                  bothPartners
                  onSelect={(option) => {
                    if (!option || option.origem === "produtos") return;
                    setTerm(option.prazo);
                    void moveTo({
                      parceiro_id: option.value,
                      parceiro_label: option.label,
                      parceiro_origem: option.origem,
                      condicao_pagamento: draft.condicao_pagamento || termLabel(option.prazo),
                    });
                  }}
                />
                {draft.parceiro_origem && draft.parceiro_origem !== meta.source && (
                  <span className="order-hint">
                    Escolhido no cadastro de{" "}
                    {draft.parceiro_origem === "clientes" ? "clientes" : "fornecedores"}.
                  </span>
                )}
                {term && <span className="order-hint">Prazo do cliente: {termLabel(term)}</span>}
                {order?.parceiro_documento && (
                  <span className="order-hint">CPF / CNPJ: {order.parceiro_documento}</span>
                )}
                {priced && draft.parceiro_id && price.table && (
                  <span
                    className={`order-hint ${price.table.situacao === "conflito" ? "order-bad" : ""}`}
                    role="status"
                  >
                    {price.table.situacao === "ok" ? `Tabela aplicada: ${price.table.nome} — ` : ""}
                    {price.table.motivo}
                  </span>
                )}
                {kind === "saida" && order?.vendedor_nome && (
                  <span className="order-hint">
                    Vendedor: {order.vendedor_nome}
                    {order.origem === "mobile" ? " · lançado pelo Nexo MK Vendas" : ""}
                  </span>
                )}
              </div>
              <div className="field">
                <label htmlFor="order-date">Data *</label>
                <input
                  id="order-date"
                  type="date"
                  value={draft.data_pedido}
                  disabled={locked}
                  aria-invalid={!!errors["data_pedido"]}
                  onChange={(e) => {
                    dateChanged.current = true;
                    set({ data_pedido: e.target.value });
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="order-delivery">Previsão de entrega</label>
                <input
                  id="order-delivery"
                  type="date"
                  value={draft.previsao_entrega}
                  min={draft.data_pedido || undefined}
                  disabled={locked}
                  aria-invalid={!!errors["previsao_entrega"]}
                  onChange={(e) => set({ previsao_entrega: e.target.value })}
                />
              </div>
              {priced && can(permissions, ORDER_PRICE_MODULE, "selecionar") && (
                <OrderTableSelect
                  companyId={companyId}
                  date={draft.data_pedido}
                  value={draft.tabela_preco_id}
                  fallback=""
                  disabled={locked}
                  onChange={(tabela_preco_id) => void moveTo({ tabela_preco_id })}
                />
              )}
              <div className="field order-span-2">
                <label htmlFor="order-terms">Condição de pagamento</label>
                <input
                  id="order-terms"
                  value={draft.condicao_pagamento}
                  maxLength={200}
                  disabled={locked}
                  placeholder="Ex.: 3x mensal"
                  onChange={(e) => set({ condicao_pagamento: e.target.value })}
                />
              </div>
              <div className="field order-span-2">
                <label htmlFor="order-notes">Observações</label>
                <textarea
                  id="order-notes"
                  rows={2}
                  value={draft.observacoes}
                  maxLength={4000}
                  disabled={locked}
                  onChange={(e) => set({ observacoes: e.target.value })}
                />
              </div>
            </div>
          </section>
          <section className="order-section">
            <h2>Itens</h2>
            {price.error && (
              <p className="error-message" role="alert">
                {price.error.message}
              </p>
            )}
            {outdated.length > 0 && (
              <div className="order-notice" role="status">
                <strong>As tabelas de preços mudaram depois que este pedido foi salvo</strong>
                <p>
                  {outdated.length === 1 ? "Um item mantém" : `${outdated.length} itens mantêm`} o preço
                  da época. Atualize somente se quiser usar os preços atuais.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={locked}
                  onClick={() => setReprice({ next: {}, keys: outdated.map((item) => item.key) })}
                >
                  Atualizar preços
                </Button>
              </div>
            )}
            <div className="order-scroll">
              <table className="order-lines">
                <thead>
                  <tr>
                    <th className="order-col-product">Produto</th>
                    <th className="order-num">Quantidade</th>
                    <th>Unidade</th>
                    <th className="order-num">Preço unitário</th>
                    <th className="order-num">Desconto</th>
                    <th className="order-num">Acréscimo</th>
                    <th className="order-num">Subtotal</th>
                    {editable && <th aria-label="Ações" />}
                  </tr>
                </thead>
                <tbody>
                  {draft.itens.map((item, index) => {
                    const subtotal = totals.subtotals[index];
                    const number = index + 1;
                    const amount = (
                      field: "quantidade" | "preco_unitario" | "desconto" | "acrescimo",
                      label: string,
                    ) => {
                      const off =
                        blocked(field, item[field]) ??
                        (field === "preco_unitario" && kind === "saida" && !canPrice
                          ? "Você não tem permissão para alterar preços"
                          : undefined);
                      return editable ? (
                        <input
                          className="order-input order-num"
                          inputMode="decimal"
                          aria-label={`${label} do item ${number}`}
                          value={item[field]}
                          title={off}
                          disabled={locked || !!off}
                          aria-invalid={!!errors[`itens.${index}.${field}`]}
                          onChange={(e) =>
                            setItem(item.key, {
                              [field]: e.target.value,
                              ...(field === "preco_unitario" ? { preco_manual: true } : {}),
                            })
                          }
                        />
                      ) : field === "quantidade" ? (
                        item.quantidade
                      ) : (
                        moneyText(item[field].replace(",", "."))
                      );
                    };
                    return (
                      <tr key={item.key}>
                        <td className="order-col-product">
                          {editable ? (
                            <OrderPicker
                              companyId={companyId}
                              source="produtos"
                              value={item.produto_id || null}
                              fallback={item.label}
                              label={`Produto do item ${number}`}
                              placeholder="Selecione o produto"
                              disabled={locked}
                              invalid={!!errors[`itens.${index}.produto_id`]}
                              onSelect={(option) =>
                                option &&
                                setItem(item.key, {
                                  produto_id: option.value,
                                  label: option.label,
                                  unidade: option.unidade,
                                  preco_unitario: inputText(
                                    kind === "entrada" ? option.preco_custo : option.preco_venda,
                                  ),
                                  preco_manual: false,
                                  preco_justificativa: "",
                                })
                              }
                            />
                          ) : (
                            item.label
                          )}
                          {kind === "saida" && (
                            <PriceHint
                              line={item}
                              quote={ready ? quoteFor(quotes, item) : undefined}
                              editable={editable}
                              canEdit={canPrice}
                              number={number}
                              onChange={(values) => setItem(item.key, values)}
                            />
                          )}
                          {editable &&
                            item.produto_id &&
                            stock.data?.saldos[item.produto_id] != null && (
                              <StockHint
                                kind={kind}
                                balance={stock.data.saldos[item.produto_id] ?? "0"}
                                quantity={demand.get(item.produto_id) ?? 0n}
                                unit={item.unidade}
                                allowNegative={stock.data.permiteNegativo}
                              />
                            )}
                        </td>
                        <td className="order-num">{amount("quantidade", "Quantidade")}</td>
                        <td>{item.unidade || "—"}</td>
                        <td className="order-num">{amount("preco_unitario", "Preço unitário")}</td>
                        <td className="order-num">{amount("desconto", "Desconto")}</td>
                        <td className="order-num">{amount("acrescimo", "Acréscimo")}</td>
                        <td className="order-num order-strong">
                          {subtotal == null ? "—" : formatMoney(subtotal)}
                        </td>
                        {editable && (
                          <td>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="text-destructive"
                              title="Remover item"
                              aria-label={`Remover item ${number}`}
                              disabled={locked || draft.itens.length === 1}
                              onClick={() =>
                                set({ itens: draft.itens.filter((i) => i.key !== item.key) })
                              }
                            >
                              <Trash2 />
                            </Button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {editable && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                disabled={locked || draft.itens.length >= 200}
                onClick={() => set({ itens: [...draft.itens, emptyItem(nextKey("i"))] })}
              >
                <Plus />
                Adicionar item
              </Button>
            )}
            <div className="order-totals" aria-label="Totais do pedido">
              <div>
                <span>Valor total</span>
                <strong>{formatMoney(totals.total)}</strong>
              </div>
              <div>
                <label htmlFor="order-discount">Desconto</label>
                {editable ? (
                  <input
                    id="order-discount"
                    className="order-input order-num"
                    inputMode="decimal"
                    value={draft.desconto}
                    title={blocked("desconto", draft.desconto)}
                    disabled={locked || !!blocked("desconto", draft.desconto)}
                    aria-invalid={!!errors["desconto"]}
                    onChange={(e) => set({ desconto: e.target.value })}
                  />
                ) : (
                  <span>{formatMoney(totals.discount)}</span>
                )}
              </div>
              <div>
                <label htmlFor="order-increase">Acréscimo</label>
                {editable ? (
                  <input
                    id="order-increase"
                    className="order-input order-num"
                    inputMode="decimal"
                    value={draft.acrescimo}
                    title={blocked("acrescimo", draft.acrescimo)}
                    disabled={locked || !!blocked("acrescimo", draft.acrescimo)}
                    aria-invalid={!!errors["acrescimo"]}
                    onChange={(e) => set({ acrescimo: e.target.value })}
                  />
                ) : (
                  <span>{formatMoney(totals.increase)}</span>
                )}
              </div>
              <div className="order-net">
                <span>Valor líquido</span>
                <strong data-testid="order-net">{formatMoney(totals.net)}</strong>
              </div>
            </div>
          </section>
          <section className="order-section">
            <h2>Parcelas</h2>
            {editable && (
              <div className="order-generator">
                <div className="field">
                  <label htmlFor="order-parcel-count">Número de parcelas</label>
                  <input
                    id="order-parcel-count"
                    type="number"
                    min={1}
                    max={120}
                    value={generator.count}
                    disabled={locked}
                    onChange={(e) => setGenerator({ ...generator, count: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="order-first-due">Primeiro vencimento</label>
                  <input
                    id="order-first-due"
                    type="date"
                    value={generator.firstDue}
                    min={draft.data_pedido || undefined}
                    disabled={locked}
                    onChange={(e) => setGenerator({ ...generator, firstDue: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="order-interval">Intervalo</label>
                  <select
                    id="order-interval"
                    value={generator.interval}
                    disabled={locked}
                    onChange={(e) =>
                      setGenerator({ ...generator, interval: e.target.value as Interval })
                    }
                  >
                    {intervalOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="order-method">Forma de pagamento</label>
                  <select
                    id="order-method"
                    value={generator.method}
                    disabled={locked}
                    onChange={(e) => setGenerator({ ...generator, method: e.target.value })}
                  >
                    <option value="">Não informada</option>
                    {methods.data?.map((method) => (
                      <option key={method.value} value={method.value}>
                        {method.label}
                      </option>
                    ))}
                  </select>
                </div>
                <Button type="button" variant="outline" disabled={locked} onClick={generate}>
                  <WandSparkles />
                  Gerar parcelas
                </Button>
                {term && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={locked}
                    onClick={generateFromTerm}
                  >
                    <WandSparkles />
                    Usar prazo do cliente ({termLabel(term)})
                  </Button>
                )}
              </div>
            )}
            {draft.parcelas.length ? (
              <div className="order-scroll">
                <table className="order-lines order-parcels">
                  <thead>
                    <tr>
                      <th>Parcela</th>
                      <th>Vencimento</th>
                      <th className="order-num">Valor</th>
                      <th>Forma de pagamento</th>
                      {editable && <th aria-label="Ações" />}
                    </tr>
                  </thead>
                  <tbody>
                    {draft.parcelas.map((parcel, index) => (
                      <tr key={parcel.key}>
                        <td>
                          {index + 1} / {draft.parcelas.length}
                        </td>
                        <td>
                          {editable ? (
                            <input
                              className="order-input"
                              type="date"
                              aria-label={`Vencimento da parcela ${index + 1}`}
                              value={parcel.vencimento}
                              disabled={locked}
                              aria-invalid={!!errors[`parcelas.${index}.vencimento`]}
                              onChange={(e) =>
                                setParcel(parcel.key, { vencimento: e.target.value })
                              }
                            />
                          ) : (
                            dateText(parcel.vencimento)
                          )}
                        </td>
                        <td className="order-num">
                          {editable ? (
                            <input
                              className="order-input order-num"
                              inputMode="decimal"
                              aria-label={`Valor da parcela ${index + 1}`}
                              value={parcel.valor}
                              disabled={locked}
                              aria-invalid={!!errors[`parcelas.${index}.valor`]}
                              onChange={(e) => setParcel(parcel.key, { valor: e.target.value })}
                            />
                          ) : (
                            moneyText(parcel.valor.replace(",", "."))
                          )}
                        </td>
                        <td>
                          {editable ? (
                            <select
                              className="order-input"
                              aria-label={`Forma de pagamento da parcela ${index + 1}`}
                              value={parcel.forma_pagamento_id}
                              disabled={locked}
                              onChange={(e) =>
                                setParcel(parcel.key, { forma_pagamento_id: e.target.value })
                              }
                            >
                              <option value="">Não informada</option>
                              {parcel.forma_pagamento_id &&
                                !methods.data?.some(
                                  (m) => m.value === parcel.forma_pagamento_id,
                                ) && (
                                  <option value={parcel.forma_pagamento_id}>
                                    {methodName(parcel.forma_pagamento_id) || "Forma atual"}
                                  </option>
                                )}
                              {methods.data?.map((method) => (
                                <option key={method.value} value={method.value}>
                                  {method.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            methodName(parcel.forma_pagamento_id) || "Não informada"
                          )}
                        </td>
                        {editable && (
                          <td>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="text-destructive"
                              title="Remover parcela"
                              aria-label={`Remover parcela ${index + 1}`}
                              disabled={locked}
                              onClick={() =>
                                set({
                                  parcelas: draft.parcelas.filter((p) => p.key !== parcel.key),
                                })
                              }
                            >
                              <Trash2 />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="order-hint">
                {editable
                  ? "Nenhuma parcela definida. Gere as parcelas para poder confirmar o pedido."
                  : "Nenhuma parcela definida."}
              </p>
            )}
            {draft.parcelas.length > 0 && (
              <div className="order-balance" role="status">
                <span>Soma das parcelas: {formatMoney(totals.installments)}</span>
                <span className={difference === 0n ? "order-ok" : "order-bad"}>
                  {difference === 0n
                    ? "Confere com o valor líquido"
                    : `Diferença para o valor líquido: ${formatMoney(difference)}`}
                </span>
              </div>
            )}
          </section>
          {messages.length > 0 && (
            <ul className="order-errors" role="alert">
              {messages.slice(0, 6).map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
          <div className="order-actions">
            {editable && order && dirty && actions.includes("confirmado") && (
              <span className="order-hint">Salve as alterações antes de confirmar.</span>
            )}
            {actions.includes("cancelado") && (
              <Button
                type="button"
                variant="outline"
                className="text-destructive"
                disabled={busy}
                onClick={() => setPending("cancelado")}
              >
                <Ban />
                {transitionLabels.cancelado}
              </Button>
            )}
            {actions.includes("rascunho") && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setPending("rascunho")}
              >
                <Undo2 />
                {transitionLabels.rascunho}
              </Button>
            )}
            {editable && (
              <Button type="submit" variant={order ? "outline" : "default"} disabled={busy || checking || price.loading}>
                {saving.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
                Salvar rascunho
              </Button>
            )}
            {actions
              .filter((next): next is NextStatus => next !== "cancelado" && next !== "rascunho")
              .map((next) => (
                <Button
                  key={next}
                  type="button"
                  disabled={
                    busy ||
                    (editable && dirty) ||
                    (next === "confirmado" && order?.autorizacao.status === "pendente")
                  }
                  onClick={() => setPending(next)}
                >
                  <Check />
                  {transitionLabels[next]}
                </Button>
              ))}
          </div>
        </form>
        {order && order.status !== "rascunho" && (
          <OrderStock
            companyId={companyId}
            kind={kind}
            orderId={order.id}
            status={order.status}
            stock={order.estoque}
            canPost={can(permissions, "movimentacoes", "criar")}
          />
        )}
        {order && order.status !== "rascunho" && (
          <OrderFinance
            companyId={companyId}
            kind={kind}
            orderId={order.id}
            status={order.status}
            finance={order.financeiro}
            canGenerate={can(
              permissions,
              kind === "entrada" ? "contas-pagar" : "contas-receber",
              "criar",
            )}
            canView={can(permissions, kind === "entrada" ? "contas-pagar" : "contas-receber")}
          />
        )}
        {order && order.status !== "rascunho" && (
          <OrderTrace companyId={companyId} kind={kind} orderId={order.id} numero={label} />
        )}
        {order && (
          <section className="order-section">
            <h2>Histórico</h2>
            <ol className="order-history">
              {order.historico.map((event) => (
                <li key={event.id}>
                  <time dateTime={event.created_at}>
                    {new Date(event.created_at).toLocaleString("pt-BR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </time>
                  <div>
                    <strong>{eventLabels[event.evento] ?? event.evento}</strong>
                    <span>
                      {event.status_anterior && event.status_anterior !== event.status_novo
                        ? `${statusLabels[event.status_anterior as OrderStatus] ?? event.status_anterior} → ${statusLabels[event.status_novo as OrderStatus] ?? event.status_novo} · `
                        : ""}
                      {event.usuario_nome || "Usuário"}
                    </span>
                    {event.motivo && <p>Motivo: {event.motivo}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
        <AlertDialog open={!!reprice} onOpenChange={(open) => !open && setReprice(null)}>
          <AlertDialogContent className="max-w-[calc(100vw-32px)] sm:max-w-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>Recalcular os preços dos itens?</AlertDialogTitle>
              <AlertDialogDescription>
                {reprice?.keys.length === 1 ? "Um item tem" : `${reprice?.keys.length ?? 0} itens têm`}{" "}
                preço diferente na tabela aplicável agora. Nada muda sem a sua confirmação.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              {canPrice && reprice && Object.keys(reprice.next).length > 0 && (
                <Button type="button" variant="outline" onClick={() => applyReprice(true)}>
                  Trocar e manter preços
                </Button>
              )}
              <Button type="button" onClick={() => applyReprice(false)}>
                Recalcular
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <AlertDialog
          open={!!pending}
          onOpenChange={(open) => {
            if (!open && !changing.isPending) setPending(null);
          }}
        >
          <AlertDialogContent className="max-w-[calc(100vw-32px)] sm:max-w-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>{pending ? `${transitionLabels[pending]}?` : ""}</AlertDialogTitle>
              <AlertDialogDescription>
                {pending === "cancelado"
                  ? status === "concluido"
                    ? `O pedido não será apagado. A movimentação de estoque será estornada e a ${kind === "entrada" ? "conta a pagar" : "conta a receber"} será cancelada. Se a conta já tiver baixas, estorne as baixas antes. Informe o motivo.`
                    : "O pedido não será apagado, mas não poderá voltar a ser confirmado. Informe o motivo."
                  : pending === "rascunho"
                    ? "O pedido volta para rascunho e pode ser editado. Será preciso confirmá-lo de novo."
                    : pending === "confirmado"
                    ? "Após a confirmação o pedido não poderá mais ser editado. Estoque e financeiro não são movimentados nesta etapa."
                    : pending === "concluido"
                      ? `Ao concluir, o estoque é movimentado e a ${kind === "entrada" ? "conta a pagar" : "conta a receber"} é gerada. Um pedido concluído não pode mais ser alterado nem cancelado.`
                      : "O pedido passará para a etapa de processamento."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {pending === "cancelado" && (
              <div className="field">
                <label htmlFor="order-cancel-reason">Motivo do cancelamento *</label>
                <textarea
                  id="order-cancel-reason"
                  className="order-textarea"
                  rows={3}
                  maxLength={500}
                  value={reason}
                  disabled={changing.isPending}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            )}
            {changing.isError && (
              <p className="error-message" role="alert">
                {changing.error.message}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={changing.isPending}>Voltar</AlertDialogCancel>
              <Button
                variant={pending === "cancelado" ? "destructive" : "default"}
                disabled={changing.isPending}
                onClick={confirmStatus}
              >
                {changing.isPending && <LoaderCircle className="animate-spin" />}
                {pending === "cancelado" ? "Confirmar cancelamento" : "Confirmar"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </>
  );
}
/** Balance of the product where orders post, and what it becomes with this order. */
function StockHint({
  kind,
  balance,
  quantity,
  unit,
  allowNegative,
}: {
  kind: OrderKind;
  balance: string;
  quantity: bigint;
  unit: string;
  allowNegative: boolean;
}) {
  const current = parseSigned(balance, 3);
  const after = stockAfter(kind, current, quantity);
  const suffix = unit ? ` ${unit}` : "";
  const short = kind === "saida" && after < 0n;
  return (
    <span className="order-hint order-stock-hint" role="status">
      {kind === "saida" ? "Disponível" : "Em estoque"}: {qtyUnits(current)}
      {suffix} ·{" "}
      <span className={short ? "order-bad" : undefined}>
        {kind === "saida" ? "Após este pedido" : "Após a entrada"}: {qtyUnits(after)}
        {suffix}
        {short && !allowNegative ? " — estoque insuficiente" : ""}
      </span>
    </span>
  );
}
