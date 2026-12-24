import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Copy, FolderOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { can } from "@/modules/foundation/navigation";
import { modeLabels, modes, PRICE_MODULE, situationLabels, situations } from "./config";
import { tablesInput, tablesOptions } from "./queries";
import {
  FilterSelect,
  Pager,
  PriceGate,
  SearchBox,
  SituationTag,
  validityText,
  type PriceScope,
} from "./pricing-ui";
import { DuplicateDialog, NewTableDialog } from "./table-dialogs";
import type { TablesSearch } from "./validation";
type Props = { search: TablesSearch; onSearch: (next: TablesSearch) => void };
export function PriceTablesPage(props: Props) {
  return (
    <PriceGate module={PRICE_MODULE}>
      {(scope) => <Tables key={scope.companyId} {...props} {...scope} />}
    </PriceGate>
  );
}
const columns = [
  { key: "codigo", label: "Código" },
  { key: "nome", label: "Nome" },
  { key: "modalidade", label: "Modalidade" },
  { key: "produtos", label: "Produtos" },
  { key: "", label: "Vendedores" },
  { key: "", label: "Clientes" },
  { key: "fim", label: "Validade" },
] as const;
function Tables({ search, onSearch, companyId, permissions }: Props & PriceScope) {
  const input = tablesInput(companyId, search);
  const { data, isFetching } = useSuspenseQuery(tablesOptions(input));
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [copying, setCopying] = useState<{ id: string; nome: string } | null>(null);
  const update = (values: Partial<TablesSearch>) => {
    const { p: _p, ...rest } = search;
    onSearch({ ...rest, ...values });
  };
  const open = (id: string, aba: string) =>
    void navigate({ to: "/comercial/tabelas-precos/$id", params: { id }, search: { aba } });
  const canCreate = can(permissions, PRICE_MODULE, "criar");
  const filtered = !!(search.q || search.situacao || search.modalidade);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Comercial · Gestão de Preços</div>
          <h1>Tabelas de preços</h1>
          <p>
            Prioridade: tabela do cliente, depois a do vendedor responsável e, por fim, a tabela geral.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            Nova tabela
          </Button>
        )}
      </div>
      <div className="price-summary" role="group" aria-label="Filtrar por situação">
        {situations.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={search.situacao === item}
            onClick={() => update({ situacao: search.situacao === item ? undefined : item })}
          >
            <strong>{data.resumo[item] ?? 0}</strong>
            <SituationTag situation={item} />
          </button>
        ))}
      </div>
      <div className="catalog-toolbar">
        <SearchBox
          value={search.q ?? ""}
          onChange={(q) => update({ q: q || undefined })}
          label="Pesquisar tabelas"
          placeholder="Nome, descrição ou código..."
        />
        <FilterSelect
          id="price-situation"
          label="Situação"
          value={search.situacao ?? ""}
          onChange={(value) => update({ situacao: value || undefined })}
          options={situations.map((value) => ({ value, label: situationLabels[value] }))}
        />
        <FilterSelect
          id="price-mode-filter"
          label="Modalidade"
          value={search.modalidade ?? ""}
          onChange={(value) => update({ modalidade: value || undefined })}
          options={modes.map((value) => ({ value, label: modeLabels[value] }))}
        />
      </div>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.label}
                  aria-sort={
                    column.key && input.ordem === column.key
                      ? input.desc
                        ? "descending"
                        : "ascending"
                      : undefined
                  }
                >
                  {column.key ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="catalog-sort-button"
                      onClick={() =>
                        update({
                          ordem: column.key,
                          desc: input.ordem === column.key && !input.desc ? true : undefined,
                        })
                      }
                    >
                      {column.label}
                      {input.ordem === column.key && (input.desc ? <ArrowDown /> : <ArrowUp />)}
                    </Button>
                  ) : (
                    column.label
                  )}
                </th>
              ))}
              <th>Situação</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.itens.map((row) => (
              <tr key={row.id}>
                <td>{row.codigo}</td>
                <td className="catalog-primary-cell">
                  <Link to="/comercial/tabelas-precos/$id" params={{ id: row.id }} className="order-number-link">
                    {row.nome}
                  </Link>
                </td>
                <td>{modeLabels[row.modalidade]}</td>
                <td>{row.produtos}</td>
                <td>{row.vendedores || "—"}</td>
                <td>{row.clientes || "—"}</td>
                <td>{validityText(row.inicio, row.fim)}</td>
                <td>
                  <SituationTag situation={row.situacao} />
                </td>
                <td>
                  <div className="catalog-row-actions">
                    {can(permissions, PRICE_MODULE, "duplicar") && (
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Duplicar"
                        aria-label={`Duplicar ${row.nome}`}
                        onClick={() => setCopying(row)}
                      >
                        <Copy />
                      </Button>
                    )}
                    <Button asChild size="sm" variant="ghost">
                      <Link
                        to="/comercial/tabelas-precos/$id"
                        params={{ id: row.id }}
                        aria-label={`Abrir ${row.nome}`}
                      >
                        Abrir
                      </Link>
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.itens.length && (
          <div className="catalog-empty">
            <FolderOpen size={34} />
            <h2>{filtered ? "Nenhuma tabela encontrada" : "Nenhuma tabela de preços cadastrada"}</h2>
            {!filtered && <p>Enquanto não houver tabela, os pedidos usam o preço de venda do cadastro.</p>}
          </div>
        )}
      </div>
      <Pager
        page={input.pagina}
        pageSize={input.limite}
        total={data.total}
        busy={isFetching}
        onPage={(p) => onSearch({ ...search, p })}
      />
      {creating && (
        <NewTableDialog
          companyId={companyId}
          canLink={can(permissions, PRICE_MODULE, "vincular")}
          onClose={() => setCreating(false)}
          onDone={(id) => open(id, "produtos")}
        />
      )}
      {copying && (
        <DuplicateDialog
          companyId={companyId}
          table={copying}
          onClose={() => setCopying(null)}
          onDone={(id) => open(id, "vinculacoes")}
        />
      )}
    </>
  );
}
