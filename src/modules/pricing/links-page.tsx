import { useSuspenseQuery, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FolderOpen, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OrderPicker } from "@/modules/orders/order-picker";
import { can } from "@/modules/foundation/navigation";
import { modeLabels, modes, PRICE_MODULE, situationLabels, situations } from "./config";
import { linksInput, linksOptions, sellersOptions } from "./queries";
import {
  FilterSelect,
  Pager,
  PriceGate,
  SearchBox,
  SituationTag,
  validityText,
  type PriceScope,
} from "./pricing-ui";
import type { LinksSearch } from "./validation";
type Props = { search: LinksSearch; onSearch: (next: LinksSearch) => void };
export function PriceLinksPage(props: Props) {
  return (
    <PriceGate module={PRICE_MODULE}>
      {(scope) => <Links key={scope.companyId} {...props} {...scope} />}
    </PriceGate>
  );
}
function Links({ search, onSearch, companyId, permissions }: Props & PriceScope) {
  const input = linksInput(companyId, search);
  const { data, isFetching } = useSuspenseQuery(linksOptions(input));
  const sellers = useQuery(sellersOptions(companyId));
  const update = (values: Partial<LinksSearch>) => {
    const { p: _p, ...rest } = search;
    onSearch({ ...rest, ...values });
  };
  const canEdit = can(permissions, PRICE_MODULE, "vincular");
  const filtered = Object.values(search).some(Boolean);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Comercial · Gestão de Preços</div>
          <h1>Vinculações</h1>
          <p>A quem cada tabela se aplica. Uma mudança na carteira do vendedor vale na hora.</p>
        </div>
      </div>
      {data.conflitos.length > 0 && (
        <div className="order-notice price-conflicts" role="alert">
          <strong>
            <TriangleAlert size={15} /> {data.conflitos.length}{" "}
            {data.conflitos.length === 1 ? "cliente em conflito" : "clientes em conflito"}
          </strong>
          <p>
            Estes clientes estão na carteira de vendedores com tabelas diferentes. O sistema não
            escolhe por conta própria: crie uma tabela específica para o cliente ou deixe-o em uma só
            carteira.
          </p>
          <ul>
            {data.conflitos.map((item) => (
              <li key={item.cliente_id}>
                {item.cliente}: {item.tabelas}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="catalog-toolbar">
        <SearchBox
          value={search.q ?? ""}
          onChange={(q) => update({ q: q || undefined })}
          label="Pesquisar vinculações"
          placeholder="Tabela, vendedor ou cliente..."
        />
        <FilterSelect
          id="link-mode"
          label="Modalidade"
          value={search.modalidade ?? ""}
          onChange={(value) => update({ modalidade: value || undefined })}
          options={modes.map((value) => ({ value, label: modeLabels[value] }))}
        />
        <FilterSelect
          id="link-situation"
          label="Situação"
          value={search.situacao ?? ""}
          onChange={(value) => update({ situacao: value || undefined })}
          options={situations.map((value) => ({ value, label: situationLabels[value] }))}
        />
        <FilterSelect
          id="link-seller"
          label="Vendedor"
          empty="Todos"
          value={search.vendedor ?? ""}
          onChange={(value) => update({ vendedor: value || undefined })}
          options={(sellers.data ?? []).map((seller) => ({ value: seller.id, label: seller.nome }))}
        />
        <div className="field catalog-filter">
          <label htmlFor="link-client">Cliente</label>
          <OrderPicker
            id="link-client"
            companyId={companyId}
            source="clientes"
            value={search.cliente ?? null}
            fallback={search.nome ?? ""}
            label="Cliente"
            placeholder="Todos"
            clearable
            onSelect={(option) => update({ cliente: option?.value, nome: option?.label })}
          />
        </div>
        {filtered && (
          <Button size="icon" variant="ghost" aria-label="Limpar filtros" title="Limpar filtros" onClick={() => onSearch({})}>
            <X />
          </Button>
        )}
      </div>
      <div className="data-table-wrap catalog-table-wrap" aria-busy={isFetching}>
        <table className="data-table catalog-table">
          <thead>
            <tr>
              <th>Tabela</th>
              <th>Modalidade</th>
              <th>Vinculado a</th>
              <th>Validade</th>
              <th>Situação</th>
              <th className="catalog-actions-heading">Ações</th>
            </tr>
          </thead>
          <tbody>
            {data.itens.map((row) => (
              <tr key={`${row.tabela_id}-${row.vendedor_id ?? row.cliente_id ?? ""}`}>
                <td className="catalog-primary-cell">
                  {row.codigo} — {row.tabela}
                </td>
                <td>{modeLabels[row.modalidade]}</td>
                <td>{row.alvo || "Sem vínculo automático"}</td>
                <td>{validityText(row.inicio, row.fim)}</td>
                <td>
                  <SituationTag situation={row.situacao} />
                </td>
                <td>
                  <div className="catalog-row-actions">
                    <Button asChild size="sm" variant="ghost">
                      <Link
                        to="/comercial/tabelas-precos/$id"
                        params={{ id: row.tabela_id }}
                        search={{ aba: "vinculacoes" }}
                        aria-label={`${canEdit ? "Alterar" : "Ver"} vinculação de ${row.tabela}`}
                      >
                        {canEdit ? "Alterar" : "Ver"}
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
            <h2>{filtered ? "Nenhuma vinculação encontrada" : "Nenhuma tabela cadastrada"}</h2>
          </div>
        )}
      </div>
      <Pager
        page={input.pagina}
        pageSize={25}
        total={data.total}
        busy={isFetching}
        onPage={(p) => onSearch({ ...search, p })}
      />
    </>
  );
}
