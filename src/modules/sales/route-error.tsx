import { Link, useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
export function SalesRouteError({ error }: { error?: unknown }) {
  const router = useRouter();
  return (
    <div className="state-panel">
      <h3>Não foi possível abrir</h3>
      <p>{error instanceof Error ? error.message : "Tente novamente em instantes."}</p>
      <div className="sv-actions">
        <Button variant="outline" onClick={() => void router.invalidate()}>
          Tentar de novo
        </Button>
        <Button asChild>
          <Link to="/vendas">Início</Link>
        </Button>
      </div>
    </div>
  );
}
export function SalesNotFound() {
  return <SalesRouteError error={new Error("Esta página não existe.")} />;
}
