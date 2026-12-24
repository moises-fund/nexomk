import { Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, LoaderCircle, MapPin, Phone, Plus, Search } from "lucide-react";
import { termLabel } from "@/modules/catalogs/terms";
import { dateText, moneyText } from "@/modules/orders/money";
import { clientOptions, clientsOptions } from "./queries";
import { OrderCards, Pager, QueryError, useDebounced, useSalesCompany } from "./sales-ui";
export function formatDocument(value: string) {
  const d = value.replace(/\D/g, "");
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return value;
}
export function SalesClientsPage({
  q,
  page,
  onChange,
}: {
  q: string;
  page: number;
  onChange: (next: { q: string; page: number }) => void;
}) {
  const { companyId } = useSalesCompany();
  const query = useQuery(clientsOptions(companyId, q, page));
  const [text, setText] = useDebounced(q, (value) => onChange({ q: value, page: 1 }));
  return (
    <>
      <h1 className="sv-title">Clientes</h1>
      <label className="sv-search">
        <Search size={17} />
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Nome, fantasia, CPF ou CNPJ"
          aria-label="Pesquisar clientes"
        />
        {query.isFetching && <LoaderCircle size={16} className="animate-spin" />}
      </label>
      {query.error ? (
        <QueryError error={query.error} />
      ) : !query.data ? (
        <p className="sv-empty">Carregando clientes...</p>
      ) : query.data.itens.length ? (
        <>
          <ul className="sv-list">
            {query.data.itens.map((client) => (
              <li key={client.id}>
                <Link
                  to="/vendas/clientes/$id"
                  params={{ id: client.id }}
                  className="sv-card sv-card-link"
                >
                  <div className="sv-card-body">
                    <strong className="sv-clip">{client.nome}</strong>
                    {client.nome_fantasia && <p className="sv-clip">{client.nome_fantasia}</p>}
                    <small>
                      {[
                        formatDocument(client.cpf_cnpj),
                        [client.cidade, client.uf].filter(Boolean).join("/"),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  <ChevronRight size={18} className="sv-chevron" />
                </Link>
              </li>
            ))}
          </ul>
          <Pager page={page} total={query.data.total} onPage={(next) => onChange({ q, page: next })} />
        </>
      ) : (
        <p className="sv-empty">
          {q
            ? "Nenhum cliente encontrado com essa pesquisa."
            : "Você ainda não tem clientes na carteira. Peça ao administrador para vinculá-los ao seu usuário."}
        </p>
      )}
    </>
  );
}
export function SalesClientPage({ id }: { id: string }) {
  const { companyId, foundation } = useSalesCompany();
  const { data } = useSuspenseQuery(clientOptions(companyId, id));
  const canCreate = foundation.permissions.some(
    (p) => p.modulo === "vendas-mobile" && p.acao === "criar",
  );
  const address = [
    [data.endereco, data.numero].filter(Boolean).join(", "),
    data.complemento,
    data.bairro,
    [data.cidade, data.uf].filter(Boolean).join("/"),
    data.cep,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <Link to="/vendas/clientes" className="sv-back">
        <ArrowLeft size={15} />
        Clientes
      </Link>
      <h1 className="sv-title">{data.nome}</h1>
      {data.nome_fantasia && <p className="sv-sub">{data.nome_fantasia}</p>}
      {canCreate && data.status === "ativo" && (
        <Link to="/vendas/novo" search={{ cliente: data.id }} className="sv-cta">
          <Plus size={20} />
          Novo pedido para este cliente
        </Link>
      )}
      <section className="sv-card sv-facts">
        <div>
          <dt>{data.tipo_pessoa === "fisica" ? "CPF" : "CNPJ"}</dt>
          <dd>{formatDocument(data.cpf_cnpj) || "—"}</dd>
        </div>
        <div>
          <dt>Telefone</dt>
          <dd>
            {data.telefone ? (
              <a href={`tel:${data.telefone.replace(/[^\d+]/g, "")}`}>
                <Phone size={14} /> {data.telefone}
              </a>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt>E-mail</dt>
          <dd>{data.email || "—"}</dd>
        </div>
        <div>
          <dt>Endereço</dt>
          <dd>
            {address ? (
              <>
                <MapPin size={14} /> {address}
              </>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt>Prazo de pagamento</dt>
          <dd>{termLabel(data.prazo_pagamento) || "Não definido"}</dd>
        </div>
        <div>
          <dt>Tabela de preços</dt>
          <dd>{data.tabela_preco.nome ?? data.tabela_preco.motivo}</dd>
        </div>
      </section>
      <dl className="sv-stats">
        <div className="sv-card">
          <dt>Seus pedidos</dt>
          <dd>{data.resumo.quantidade}</dd>
        </div>
        <div className="sv-card">
          <dt>Total comprado</dt>
          <dd>{moneyText(data.resumo.total)}</dd>
        </div>
        <div className="sv-card">
          <dt>Último pedido</dt>
          <dd>{dateText(data.resumo.ultimo)}</dd>
        </div>
      </dl>
      <div className="sv-section-head">
        <h2>Histórico de pedidos</h2>
      </div>
      <OrderCards orders={data.pedidos} empty="Nenhum pedido seu para este cliente." />
    </>
  );
}
