import { Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, LoaderCircle, MessageCircle, Printer, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { eventLabels, orderStatuses } from "@/modules/orders/config";
import { dateText, moneyText, quantityText } from "@/modules/orders/money";
import { OrderMirror } from "@/modules/orders/order-mirror";
import { orderMessage, whatsappNumber, whatsappUrl } from "@/modules/orders/share";
import { sellerStatus, sortOptions } from "./config";
import { orderOptions, ordersOptions } from "./queries";
import { formatDocument } from "./clients-page";
import {
  OrderCards,
  Pager,
  QueryError,
  StatusTag,
  useDebounced,
  useOrderNumber,
  useSalesCompany,
} from "./sales-ui";
import { ordersInput, type OrdersSearch } from "./validation";
export function SalesOrdersPage({
  search,
  onChange,
}: {
  search: OrdersSearch;
  onChange: (next: OrdersSearch) => void;
}) {
  const { companyId } = useSalesCompany();
  const input = ordersInput(companyId, search);
  const query = useQuery(ordersOptions(input));
  const set = (patch: OrdersSearch) => onChange({ ...search, p: undefined, ...patch });
  const [text, setText] = useDebounced(input.q, (value) => set({ q: value || undefined }));
  return (
    <>
      <h1 className="sv-title">Meus pedidos</h1>
      <label className="sv-search">
        <Search size={17} />
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Número ou cliente"
          aria-label="Pesquisar pedidos"
        />
        {query.isFetching && <LoaderCircle size={16} className="animate-spin" />}
      </label>
      <div className="sv-chips" role="group" aria-label="Situação">
        {(["todos", ...orderStatuses] as const).map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={input.status === status}
            onClick={() => set({ status: status === "todos" ? undefined : status })}
          >
            {status === "todos" ? "Todos" : sellerStatus[status]}
          </button>
        ))}
      </div>
      <div className="sv-filters">
        <label>
          De
          <input
            type="date"
            value={input.de}
            onChange={(event) => set({ de: event.target.value || undefined })}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            value={input.ate}
            onChange={(event) => set({ ate: event.target.value || undefined })}
          />
        </label>
        <label>
          Ordenar
          <select value={input.ordem} onChange={(event) => set({ ordem: event.target.value })}>
            {sortOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {query.error ? (
        <QueryError error={query.error} />
      ) : !query.data ? (
        <p className="sv-empty">Carregando pedidos...</p>
      ) : (
        <>
          <p className="sv-count">
            {query.data.total} {query.data.total === 1 ? "pedido" : "pedidos"} ·{" "}
            {moneyText(query.data.soma)}
          </p>
          <OrderCards orders={query.data.itens} empty="Nenhum pedido encontrado." />
          <Pager
            page={input.page}
            total={query.data.total}
            onPage={(page) => onChange({ ...search, p: page })}
          />
        </>
      )}
    </>
  );
}
export function SalesOrderPage({ id }: { id: string }) {
  const { companyId, foundation } = useSalesCompany();
  const { data } = useSuspenseQuery(orderOptions(companyId, id));
  const number = useOrderNumber();
  const company = foundation.company;
  const share = {
    numero: number(data.numero),
    data_pedido: data.data,
    previsao_entrega: data.previsao_entrega,
    parceiro_nome: data.cliente,
    parceiro_documento: data.documento,
    condicao_pagamento: data.condicao_pagamento,
    observacoes: data.observacoes,
    valor_total: data.valor_total,
    desconto: data.desconto,
    acrescimo: data.acrescimo,
    valor_liquido: data.valor_liquido,
    status: data.status,
    itens: data.itens.map((item) => ({
      id: item.id,
      produto_codigo: item.codigo,
      produto_descricao: item.descricao,
      unidade: item.unidade,
      quantidade: item.quantidade,
      preco_unitario: item.preco_unitario,
      desconto: item.desconto,
      acrescimo: item.acrescimo,
      subtotal: item.subtotal,
    })),
    parcelas: data.parcelas.map((parcel) => ({
      id: parcel.id,
      numero: parcel.numero,
      vencimento: parcel.vencimento,
      valor: parcel.valor,
      forma_pagamento_nome: parcel.forma,
    })),
  };
  const phone = whatsappNumber(data.telefone);
  const zero = (value: string) => Number(value) === 0;
  return (
    <>
      <Link to="/vendas/pedidos" className="sv-back sv-no-print">
        <ArrowLeft size={15} />
        Pedidos
      </Link>
      <div className="sv-row sv-no-print">
        <h1 className="sv-title">Pedido {number(data.numero)}</h1>
        <StatusTag status={data.status} />
      </div>
      <p className="sv-sub sv-no-print">
        {dateText(data.data)} · lançado {data.origem === "mobile" ? "pelo aplicativo" : "no ERP"}
      </p>
      {data.status === "rascunho" && (
        <p className="sv-note sv-no-print">
          {data.autorizacao === "pendente"
            ? "O pedido foi recebido e o desconto acima do seu limite aguarda autorização."
            : "O pedido foi recebido e aguarda a conferência do escritório."}
        </p>
      )}
      {data.status === "cancelado" && data.motivo_cancelamento && (
        <p className="sv-note sv-no-print">Motivo do cancelamento: {data.motivo_cancelamento}</p>
      )}
      <section className="sv-card sv-facts sv-no-print">
        <div>
          <dt>Cliente</dt>
          <dd>{data.cliente}</dd>
        </div>
        {data.documento && (
          <div>
            <dt>CPF / CNPJ</dt>
            <dd>{formatDocument(data.documento)}</dd>
          </div>
        )}
      </section>
      <div className="sv-section-head sv-no-print">
        <h2>Produtos</h2>
      </div>
      <ul className="sv-list sv-no-print">
        {data.itens.map((item) => (
          <li key={item.id} className="sv-card">
            <strong>{item.descricao}</strong>
            <div className="sv-row">
              <small>
                {quantityText(item.quantidade)} {item.unidade} × {moneyText(item.preco_unitario)}
              </small>
              <strong>{moneyText(item.subtotal)}</strong>
            </div>
          </li>
        ))}
      </ul>
      <section className="sv-card sv-totals sv-no-print">
        <div className="sv-row">
          <span>Total dos produtos</span>
          <span>{moneyText(data.valor_total)}</span>
        </div>
        {!zero(data.desconto) && (
          <div className="sv-row">
            <span>Desconto</span>
            <span>− {moneyText(data.desconto)}</span>
          </div>
        )}
        {!zero(data.acrescimo) && (
          <div className="sv-row">
            <span>Acréscimo</span>
            <span>{moneyText(data.acrescimo)}</span>
          </div>
        )}
        <div className="sv-row sv-total">
          <span>Valor do pedido</span>
          <span>{moneyText(data.valor_liquido)}</span>
        </div>
      </section>
      <div className="sv-section-head sv-no-print">
        <h2>Pagamento</h2>
      </div>
      <section className="sv-card sv-no-print">
        <p>{data.condicao_pagamento || "Condição não informada"}</p>
        {data.parcelas.map((parcel) => (
          <div className="sv-row" key={parcel.id}>
            <small>
              {parcel.numero}/{data.parcelas.length} · {dateText(parcel.vencimento)}
              {parcel.forma ? ` · ${parcel.forma}` : ""}
            </small>
            <span>{moneyText(parcel.valor)}</span>
          </div>
        ))}
      </section>
      {data.observacoes && (
        <>
          <div className="sv-section-head sv-no-print">
            <h2>Observações</h2>
          </div>
          <p className="sv-card sv-pre sv-no-print">{data.observacoes}</p>
        </>
      )}
      <div className="sv-section-head sv-no-print">
        <h2>Andamento</h2>
      </div>
      <ol className="sv-card sv-history sv-no-print">
        {data.historico.map((event) => (
          <li key={event.id}>
            <strong>{eventLabels[event.evento] ?? event.evento}</strong>
            <small>
              {new Date(event.quando).toLocaleString("pt-BR", {
                dateStyle: "short",
                timeStyle: "short",
              })}
              {event.usuario ? ` · ${event.usuario}` : ""}
            </small>
            {event.motivo && <small>{event.motivo}</small>}
          </li>
        ))}
      </ol>
      <div className="sv-actions sv-no-print">
        {phone && (
          <Button asChild variant="outline">
            <a
              href={whatsappUrl(
                data.telefone,
                orderMessage(company?.nome_fantasia || company?.razao_social || "", share),
              )}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle />
              Enviar no WhatsApp
            </a>
          </Button>
        )}
        <Button variant="outline" onClick={() => window.print()}>
          <Printer />
          Imprimir
        </Button>
      </div>
      {company && <OrderMirror kind="saida" company={company} order={share} />}
    </>
  );
}
