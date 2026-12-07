import { useSuspenseQuery } from "@tanstack/react-query";
import { foundationOptions } from "./queries";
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
          <p>Seu espaço de trabalho.</p>
        </div>
        <span className="status-tag">Em preparação</span>
      </div>
      <EmptyState
        title={`${title}: nenhum registro`}
        description="Este módulo ainda não foi implementado."
      />
    </>
  );
}
