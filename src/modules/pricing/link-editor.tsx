import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDebounced } from "@/modules/sales/sales-ui";
import { formatDocument } from "@/modules/sales/clients-page";
import { modeHints, modeLabels, modes, type Mode } from "./config";
import { clientsOptions, sellersOptions } from "./queries";
export type LinkDraft = {
  modalidade: Mode;
  vendedores: string[];
  clientes: { id: string; nome: string }[];
};
/** "Aplicar tabela a": who the table is for. Portfolios stay where they are, in the user screen. */
export function LinkEditor({
  companyId,
  value,
  onChange,
  disabled,
}: {
  companyId: string;
  value: LinkDraft;
  onChange: (value: LinkDraft) => void;
  disabled: boolean;
}) {
  const sellers = useQuery({
    ...sellersOptions(companyId),
    enabled: value.modalidade === "vendedor",
  });
  const toggle = (id: string) =>
    onChange({
      ...value,
      vendedores: value.vendedores.includes(id)
        ? value.vendedores.filter((item) => item !== id)
        : [...value.vendedores, id],
    });
  return (
    <fieldset className="price-links" disabled={disabled}>
      <legend>Aplicar tabela a</legend>
      <div className="price-modes">
        {modes.map((mode) => (
          <label key={mode} data-checked={value.modalidade === mode}>
            <input
              type="radio"
              name="price-mode"
              checked={value.modalidade === mode}
              onChange={() => onChange({ ...value, modalidade: mode })}
            />
            <span>
              <strong>{modeLabels[mode]}</strong>
              <small>{modeHints[mode]}</small>
            </span>
          </label>
        ))}
      </div>
      {value.modalidade === "vendedor" && (
        <div className="price-targets">
          <strong>Vendedores</strong>
          {sellers.error ? (
            <p className="error-message">{sellers.error.message}</p>
          ) : !sellers.data ? (
            <p className="order-hint">Carregando...</p>
          ) : sellers.data.length ? (
            sellers.data.map((seller) => (
              <label key={seller.id} className="price-check">
                <input
                  type="checkbox"
                  checked={value.vendedores.includes(seller.id)}
                  onChange={() => toggle(seller.id)}
                />
                <span>
                  {seller.nome}{" "}
                  <small>
                    {seller.clientes} {seller.clientes === 1 ? "cliente" : "clientes"} na carteira
                  </small>
                </span>
              </label>
            ))
          ) : (
            <p className="order-hint">
              Nenhum vendedor. Atribua o perfil Vendedor em Administração → Usuários.
            </p>
          )}
        </div>
      )}
      {value.modalidade === "cliente" && (
        <ClientPicker
          companyId={companyId}
          value={value.clientes}
          onChange={(clientes) => onChange({ ...value, clientes })}
        />
      )}
    </fieldset>
  );
}
function ClientPicker({
  companyId,
  value,
  onChange,
}: {
  companyId: string;
  value: LinkDraft["clientes"];
  onChange: (value: LinkDraft["clientes"]) => void;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [text, setText] = useDebounced(q, (next) => {
    setQ(next);
    setPage(1);
  });
  const query = useQuery(clientsOptions(companyId, q, page));
  const chosen = new Set(value.map((client) => client.id));
  return (
    <div className="price-targets">
      <strong>
        {value.length} {value.length === 1 ? "cliente selecionado" : "clientes selecionados"}
      </strong>
      {value.length > 0 && (
        <ul className="price-chips">
          {value.map((client) => (
            <li key={client.id}>
              {client.nome}
              <button
                type="button"
                aria-label={`Retirar ${client.nome}`}
                onClick={() => onChange(value.filter((item) => item.id !== client.id))}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        className="order-input"
        aria-label="Pesquisar clientes"
        placeholder="Nome, nome fantasia ou CPF / CNPJ"
        value={text}
        maxLength={100}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
      />
      {query.error && <p className="error-message">{query.error.message}</p>}
      <div className="price-options">
        {query.data?.itens.map((client) => (
          <label key={client.id} className="price-check">
            <input
              type="checkbox"
              checked={chosen.has(client.id)}
              onChange={() =>
                onChange(
                  chosen.has(client.id)
                    ? value.filter((item) => item.id !== client.id)
                    : [...value, { id: client.id, nome: client.nome }],
                )
              }
            />
            <span>
              {client.nome}{" "}
              <small>
                {[client.nome_fantasia, formatDocument(client.documento)].filter(Boolean).join(" · ")}
              </small>
            </span>
          </label>
        ))}
        {query.data && !query.data.itens.length && (
          <p className="order-hint">Nenhum cliente ativo encontrado.</p>
        )}
      </div>
      {query.data && query.data.total > 20 && (
        <div className="price-more">
          <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Anteriores
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={page * 20 >= query.data.total} onClick={() => setPage(page + 1)}>
            Próximos
          </Button>
        </div>
      )}
    </div>
  );
}
