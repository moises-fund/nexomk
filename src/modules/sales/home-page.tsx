import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { dateText, moneyText } from "@/modules/orders/money";
import { homeOptions } from "./queries";
import { OrderCards, useSalesCompany } from "./sales-ui";
export function SalesHomePage() {
  const { companyId } = useSalesCompany();
  const { data } = useSuspenseQuery(homeOptions(companyId));
  const stats = [
    { label: "Pedidos no mês", value: String(data.mes.quantidade) },
    { label: "Valor no mês", value: moneyText(data.mes.total) },
    { label: "Aguardando aprovação", value: String(data.status.rascunho) },
    { label: "Aprovados", value: String(data.status.confirmado) },
    { label: "Em processamento", value: String(data.status.em_processamento) },
    { label: "Concluídos no mês", value: String(data.status.concluido) },
  ];
  return (
    <>
      <div className="sv-hello">
        <small>{dateText(data.hoje)}</small>
        <h1>Olá, {data.vendedor.split(" ")[0] || "vendedor"}</h1>
        <p>
          {data.clientes} {data.clientes === 1 ? "cliente" : "clientes"} na sua carteira
        </p>
      </div>
      {data.pode_criar && (
        <Link to="/vendas/novo" className="sv-cta">
          <Plus size={20} />
          Novo pedido
        </Link>
      )}
      <dl className="sv-stats">
        {stats.map((item) => (
          <div key={item.label} className="sv-card">
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
      <div className="sv-section-head">
        <h2>Pedidos recentes</h2>
        <Link to="/vendas/pedidos">Ver todos</Link>
      </div>
      <OrderCards orders={data.recentes} empty="Você ainda não lançou pedidos." />
    </>
  );
}
