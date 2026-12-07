import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/layout/app-shell";
import { LoadingState } from "@/components/shared/states";
import { SessionGate } from "@/modules/access/access-gate";
import { foundationOptions } from "@/modules/foundation/queries";
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth", search: { redirect: location.href } });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(foundationOptions()),
  pendingComponent: LoadingState,
  component: () => (
    <SessionGate>
      <AppShell>
        <Outlet />
      </AppShell>
    </SessionGate>
  ),
});
