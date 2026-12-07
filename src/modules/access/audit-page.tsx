import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Eye, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { accessAudit } from "./access.functions";
import {
  AccessDialog,
  AccessGate,
  Pager,
  formatDateTime,
  type AccessScope,
} from "./access-ui";
import { auditAction, auditTable } from "./catalog";
import { auditOptions, blankAudit } from "./queries";
type AuditRow = Awaited<ReturnType<typeof accessAudit>>["rows"][number];
const moduleLabels: Record<string, string> = {
  administracao: "Administração",
  cadastros: "Cadastros",
  pedidos: "Pedidos",
  estoque: "Estoque",
  financeiro: "Financeiro",
};
const moduleLabel = (value: string) => moduleLabels[value] ?? value;
export function AuditPage() {
  return (
    <AccessGate module="auditoria">
      {(scope) => <Audit key={scope.companyId} {...scope} />}
    </AccessGate>
  );
}
function Audit({ companyId }: AccessScope) {
  const [filters, setFilters] = useState(() => blankAudit(companyId));
  const [detail, setDetail] = useState<AuditRow | null>(null);
  const query = useQuery({ ...auditOptions(filters), placeholderData: keepPreviousData });
  const data = query.data;
  const set = (patch: Partial<typeof filters>) => setFilters({ ...filters, page: 1, ...patch });
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="catalog-eyebrow">Administração</div>
          <h1>Auditoria</h1>
          <p>Registro permanente das operações: quem fez, o quê e quando.</p>
        </div>
      </div>
      <div className="catalog-toolbar">
        <div className="field catalog-filter">
          <label htmlFor="audit-user">Usuário</label>
          <select
            id="audit-user"
            value={filters.usuario}
            onChange={(e) => set({ usuario: e.target.value })}
          >
            <option value="">Todos</option>
            {data?.usuarios.map((user) => (
              <option key={user.id} value={user.id}>
                {user.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="audit-module">Módulo</label>
          <select
            id="audit-module"
            value={filters.modulo}
            onChange={(e) => set({ modulo: e.target.value })}
          >
            <option value="">Todos</option>
            {data?.modulos.map((module) => (
              <option key={module} value={module}>
                {moduleLabel(module)}
              </option>
            ))}
          </select>
        </div>
        <div className="field catalog-filter">
          <label htmlFor="audit-from">De</label>
          <input
            id="audit-from"
            type="date"
            value={filters.de}
            onChange={(e) => set({ de: e.target.value })}
          />
        </div>
        <div className="field catalog-filter">
          <label htmlFor="audit-to">Até</label>
          <input
            id="audit-to"
            type="date"
            value={filters.ate}
            onChange={(e) => set({ ate: e.target.value })}
          />
        </div>
      </div>
      {query.error ? (
        <p className="error-message" role="alert">
          {query.error.message}
        </p>
      ) : !data ? (
        <p className="access-summary">Carregando registros…</p>
      ) : data.rows.length ? (
        <>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Responsável</th>
                  <th>Operação</th>
                  <th>Módulo</th>
                  <th>Registro</th>
                  <th className="catalog-actions-heading">Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>{row.responsavel}</td>
                    <td>{auditAction(row.acao)}</td>
                    <td>{moduleLabel(row.modulo)}</td>
                    <td>{auditTable(row.tabela)}</td>
                    <td>
                      <span className="catalog-row-actions">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Ver detalhes"
                          aria-label={`Ver detalhes de ${auditAction(row.acao)} em ${formatDateTime(row.created_at)}`}
                          onClick={() => setDetail(row)}
                        >
                          <Eye />
                        </Button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            page={filters.page}
            pageSize={data.pageSize}
            total={data.total}
            busy={query.isFetching}
            onPage={(page) => setFilters({ ...filters, page })}
          />
        </>
      ) : (
        <div className="catalog-empty">
          <History size={28} />
          <p>Nenhum registro para os filtros escolhidos.</p>
        </div>
      )}
      {detail && <AuditDetail row={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
const asRecord = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const show = (value: unknown) =>
  value == null || value === ""
    ? "—"
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);
function AuditDetail({ row, onClose }: { row: AuditRow; onClose: () => void }) {
  const before = asRecord(row.antes);
  const after = asRecord(row.depois);
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => key !== "updated_at" && show(before[key]) !== show(after[key]),
  );
  return (
    <AccessDialog
      title={`${auditAction(row.acao)} · ${auditTable(row.tabela)}`}
      description={`${formatDateTime(row.created_at)} · Responsável: ${row.responsavel}`}
      onClose={onClose}
      footer={
        <Button type="button" variant="outline" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <section className="catalog-form-section">
        {keys.length ? (
          <div className="data-table-wrap">
            <table className="data-table access-audit-detail">
              <thead>
                <tr>
                  <th>Campo</th>
                  <th>Antes</th>
                  <th>Depois</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((key) => (
                  <tr key={key}>
                    <td>{key}</td>
                    <td>{show(before[key])}</td>
                    <td>{show(after[key])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="access-summary">Este registro não tem valores alterados para exibir.</p>
        )}
      </section>
    </AccessDialog>
  );
}
