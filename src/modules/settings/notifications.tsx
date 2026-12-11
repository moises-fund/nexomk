import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { notificationsOptions } from "./queries";
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const days = (count: number) => (count === 0 ? "hoje" : count === 1 ? "até amanhã" : `em até ${count} dias`);
type Counts = Record<string, number>;
const items = [
  {
    key: "pedidos_saida",
    to: "/pedidos/saida",
    text: (n: number) => `${plural(n, "pedido de saída confirmado", "pedidos de saída confirmados")} aguardando processamento`,
  },
  {
    key: "pedidos_entrada",
    to: "/pedidos/entrada",
    text: (n: number) => `${plural(n, "pedido de entrada confirmado", "pedidos de entrada confirmados")} aguardando processamento`,
  },
  {
    key: "estoque_minimo",
    to: "/estoque/atual",
    text: (n: number) => `${plural(n, "produto", "produtos")} abaixo do estoque mínimo`,
  },
  {
    key: "sem_estoque",
    to: "/estoque/atual",
    text: (n: number) => `${plural(n, "produto", "produtos")} sem estoque`,
  },
  {
    key: "pagar_vencendo",
    to: "/financeiro/contas-pagar",
    text: (n: number, c: Counts) => `${plural(n, "parcela a pagar vence", "parcelas a pagar vencem")} ${days(c["dias_pagar"] ?? 0)}`,
  },
  {
    key: "receber_vencendo",
    to: "/financeiro/contas-receber",
    text: (n: number, c: Counts) => `${plural(n, "parcela a receber vence", "parcelas a receber vencem")} ${days(c["dias_receber"] ?? 0)}`,
  },
  {
    key: "pagar_vencidas",
    to: "/financeiro/contas-pagar",
    text: (n: number) => plural(n, "parcela a pagar vencida", "parcelas a pagar vencidas"),
  },
  {
    key: "receber_vencidas",
    to: "/financeiro/contas-receber",
    text: (n: number) => plural(n, "parcela a receber vencida", "parcelas a receber vencidas"),
  },
  {
    key: "inventarios",
    to: "/estoque/inventario",
    text: (n: number) => `${plural(n, "inventário em contagem", "inventários em contagem")} aguardando aprovação`,
  },
] as const;
/** Internal notices computed from current data; the company chooses which ones are shown. */
export function NotificationBell({ companyId }: { companyId: string }) {
  const counts = useQuery(notificationsOptions(companyId)).data ?? {};
  const visible = items.filter((item) => (counts[item.key] ?? 0) > 0);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="notification-button"
          title="Notificações"
          aria-label={visible.length ? `Notificações: ${visible.length}` : "Notificações"}
        >
          <Bell size={18} />
          {visible.length > 0 && <span className="notification-count">{visible.length}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="notification-panel" align="end">
        <h3>Notificações</h3>
        {visible.length === 0 ? (
          <>
            <p>Nenhuma notificação no momento.</p>
            <span className="subtle-label">Tudo em dia por aqui.</span>
          </>
        ) : (
          <ul className="notification-list">
            {visible.map((item) => (
              <li key={item.key}>
                <Link to={item.to}>
                  <span>{item.text(counts[item.key] ?? 0, counts)}</span>
                  <ChevronRight size={14} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
