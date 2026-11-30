import { Inbox, ShieldX, LoaderCircle } from "lucide-react";
export function LoadingState() {
  return (
    <div className="state-panel" role="status">
      <LoaderCircle className="animate-spin" />
      <p>Carregando...</p>
    </div>
  );
}
export function EmptyState({
  title = "Nenhum registro por aqui",
  description = "Este módulo ainda não foi implementado.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="state-panel">
      <div className="empty-icon">
        <Inbox size={26} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      <span className="status-tag">Em preparação</span>
    </div>
  );
}
export function AccessDenied() {
  return (
    <div className="state-panel">
      <ShieldX size={30} />
      <h3>Acesso não autorizado</h3>
      <p>Solicite a permissão ao administrador da sua empresa.</p>
    </div>
  );
}
