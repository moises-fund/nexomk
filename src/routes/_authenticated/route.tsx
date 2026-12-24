import { createFileRoute, Navigate, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/layout/app-shell";
import { LoadingState } from "@/components/shared/states";
import { SessionGate } from "@/modules/access/access-gate";
import { foundationOptions } from "@/modules/foundation/queries";
import { can } from "@/modules/foundation/navigation";
import { SalesShell } from "@/modules/sales/sales-ui";
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth", search: { redirect: location.href } });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(foundationOptions()),
  pendingComponent: LoadingState,
  component: Layout,
});
function Layout() {
  return (
    <SessionGate>
      <Workspace />
    </SessionGate>
  );
}
/** Nexo MK Vendas has its own phone layout; every other page uses the ERP workspace. */
function Workspace() {
  const { data } = useSuspenseQuery(foundationOptions());
  const { pathname } = useLocation();
  if (pathname === "/vendas" || pathname.startsWith("/vendas/"))
    return (
      <SalesShell>
        <Outlet />
      </SalesShell>
    );
  // A seller without ERP access lands on the app instead of an empty dashboard.
  if (
    pathname === "/dashboard" &&
    data.company &&
    !can(data.permissions, "dashboard") &&
    can(data.permissions, "vendas-mobile")
  )
    return <Navigate to="/vendas" replace />;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
