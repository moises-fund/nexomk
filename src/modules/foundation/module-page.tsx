import { useSuspenseQuery } from "@tanstack/react-query";
import { foundationOptions, adminOptions } from "./queries";
import { can } from "./navigation";
import { EmptyState, AccessDenied } from "@/components/shared/states";
import { CompanyPage } from "./company-page";
export function ModulePage({ title, module }: { title: string; module: string }) {
  const { data } = useSuspenseQuery(foundationOptions());
  if (module === "empresa") return <CompanyPage />;
  if (!data.company)
    return (
      <>
        <div className="page-heading">
          <div>
            <h1>{title}</h1>
            <p>Configure sua empresa para continuar.</p>
          </div>
        </div>
        <CompanyPage />
      </>
    );
  if (!can(data.permissions, module)) return <AccessDenied />;
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{title}</h1>
          <p>
            {["usuarios", "perfis", "permissoes", "auditoria"].includes(module)
              ? "Administração do seu ambiente de trabalho."
              : "Seu espaço de trabalho."}
          </p>
        </div>
        <span className="status-tag">
          {["usuarios", "perfis", "permissoes", "auditoria"].includes(module)
            ? "Fundação"
            : "Em preparação"}
        </span>
      </div>
      {module === "usuarios" ||
      module === "perfis" ||
      module === "permissoes" ||
      module === "auditoria" ? (
        <AdminTable companyId={data.company.id} kind={module} />
      ) : (
        <EmptyState
          title={`${title}: nenhum registro`}
          description="Este módulo ainda não foi implementado."
        />
      )}
    </>
  );
}
function AdminTable({
  companyId,
  kind,
}: {
  companyId: string;
  kind: "usuarios" | "perfis" | "permissoes" | "auditoria";
}) {
  const { data } = useSuspenseQuery(adminOptions(companyId, kind));
  if (!data.length)
    return (
      <EmptyState
        title="Nenhum registro encontrado"
        description="Ainda não existem registros nesta empresa."
      />
    );
  return (
    <>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>
                {kind === "usuarios"
                  ? "Usuário"
                  : kind === "permissoes"
                    ? "Módulo"
                    : kind === "auditoria"
                      ? "Registro"
                      : "Nome"}
              </th>
              <th>
                {kind === "usuarios"
                  ? "Perfil"
                  : kind === "permissoes" || kind === "auditoria"
                    ? "Ação"
                    : "Descrição"}
              </th>
              <th>{kind === "auditoria" ? "Responsável" : "Status"}</th>
              <th>Data</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.id}>
                <td>{row.primary}</td>
                <td>{row.secondary}</td>
                <td>
                  <span className="status-tag active">{row.status}</span>
                </td>
                <td>{new Date(row.date).toLocaleDateString("pt-BR")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        {data.length} registros exibidos ·{" "}
        {kind === "permissoes" ? "Catálogo de permissões" : "Até 50 registros mais recentes"}
      </div>
    </>
  );
}
