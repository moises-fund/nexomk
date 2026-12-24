import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { originLabels } from "./config";
import { clientInfoOptions } from "./queries";
/** Which price table applies to a customer today and why; shown inside the customer registry. */
export function ClientPriceInfo({
  companyId,
  clientId,
  canOpen,
}: {
  companyId: string;
  clientId: string;
  canOpen: boolean;
}) {
  const query = useQuery(clientInfoOptions(companyId, clientId));
  const info = query.data;
  return (
    <section className="catalog-form-section">
      <h2>Tabela de preços aplicada</h2>
      {query.error ? (
        <p className="error-message">{query.error.message}</p>
      ) : !info ? (
        <p className="order-hint">Consultando...</p>
      ) : (
        <div className="price-applied">
          <strong>
            {info.aplicada.situacao === "ok"
              ? info.aplicada.nome
              : info.aplicada.situacao === "conflito"
                ? "Conflito entre tabelas"
                : "Nenhuma tabela"}
          </strong>
          <p className={info.aplicada.situacao === "conflito" ? "order-bad" : undefined}>
            {info.aplicada.motivo}
          </p>
          <p className="order-hint">
            Vendedor responsável: {info.vendedores.length ? info.vendedores.join(", ") : "nenhum"}
          </p>
          {info.candidatas.length > 1 && (
            <ol>
              {info.candidatas.map((item) => (
                <li key={`${item.nivel}-${item.nome}`}>
                  {item.nivel}ª prioridade · {originLabels[item.origem]}: {item.nome}
                </li>
              ))}
            </ol>
          )}
          {canOpen && info.aplicada.tabela_id && (
            <Link
              to="/comercial/tabelas-precos/$id"
              params={{ id: info.aplicada.tabela_id }}
              className="order-number-link"
            >
              Abrir a tabela
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
