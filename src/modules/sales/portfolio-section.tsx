import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { OrderPicker } from "@/modules/orders/order-picker";
import { portfolioOptions } from "./queries";
import { salesPortfolioSet } from "./sales.functions";
/** Customers a seller may see and sell to in Nexo MK Vendas, managed from the ERP user screen. */
export function PortfolioSection({
  companyId,
  roleId,
  canEdit,
}: {
  companyId: string;
  roleId: string;
  canEdit: boolean;
}) {
  const query = useQuery(portfolioOptions(companyId, roleId));
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const change = useServerFn(salesPortfolioSet);
  const saving = useMutation({
    mutationFn: change,
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["access", companyId] });
      await queryClient.invalidateQueries({ queryKey: ["sales", companyId] });
      // The seller's price table follows the portfolio.
      await queryClient.invalidateQueries({ queryKey: ["pricing", companyId] });
      toast.success("Carteira de clientes atualizada.");
    },
    onError: (failure) => setError(failure.message),
  });
  const set = (clienteId: string, vincular: boolean) =>
    saving.mutate({ data: { companyId, roleId, clienteId, vincular } });
  const data = query.data;
  return (
    <section className="form-section" aria-labelledby="user-portfolio">
      <h2 id="user-portfolio">Carteira de clientes (Nexo MK Vendas)</h2>
      {query.error ? (
        <p className="access-summary">Não foi possível carregar a carteira.</p>
      ) : !data ? (
        <p className="access-summary">Carregando...</p>
      ) : (
        <>
          <p className="access-summary">
            {!data.vendedor
              ? "Este usuário não tem acesso ao Nexo MK Vendas. Atribua o perfil Vendedor ou a permissão de acesso para ele usar o aplicativo."
              : data.todos
                ? "Este usuário vê todos os clientes da empresa no aplicativo; a carteira abaixo não o limita."
                : "No aplicativo, este usuário vê e vende somente para os clientes abaixo."}
          </p>
          {data.clientes.length ? (
            <ul className="access-overrides">
              {data.clientes.map((client) => (
                <li key={client.id}>
                  {client.nome}
                  {client.status === "inativo" ? " (inativo)" : ""}
                  {canEdit && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={saving.isPending}
                      aria-label={`Remover ${client.nome} da carteira`}
                      onClick={() => set(client.id, false)}
                    >
                      <X />
                      Remover
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="access-summary">Nenhum cliente vinculado.</p>
          )}
          {canEdit && (
            <div className="field sales-portfolio-add">
              <label htmlFor="portfolio-add">Vincular cliente</label>
              <OrderPicker
                id="portfolio-add"
                companyId={companyId}
                source="clientes"
                value={null}
                fallback=""
                label="Vincular cliente"
                placeholder="Selecione um cliente para vincular"
                disabled={saving.isPending}
                onSelect={(option) => option && set(option.value, true)}
              />
            </div>
          )}
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}
