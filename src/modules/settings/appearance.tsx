import { useEffect } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { foundationOptions } from "@/modules/foundation/queries";
export const LOGO_BUCKET = "empresa-logos";
/** Company settings, refreshed with the account data so a change reaches every open screen. */
export function useSettings() {
  return useSuspenseQuery(foundationOptions()).data.settings;
}
/** Applies the user's theme and density and the company's main colour to the whole workspace. */
export function useAppearance() {
  const { data } = useSuspenseQuery(foundationOptions());
  const theme = data.preferences.tema;
  const density = data.preferences.densidade;
  const color = data.settings.empresa.cor_principal;
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () =>
      root.classList.toggle("dark", theme === "escuro" || (theme === "sistema" && media.matches));
    apply();
    media.addEventListener("change", apply);
    root.classList.toggle("compact", density === "compacta");
    root.dataset["cor"] = color;
    return () => {
      media.removeEventListener("change", apply);
      root.classList.remove("dark", "compact");
      delete root.dataset["cor"];
    };
  }, [theme, density, color]);
}
/** Temporary address of a logo file; only users of the company can obtain it. */
export function useLogoUrl(path: string) {
  const query = useQuery({
    queryKey: ["settings-logo", path],
    enabled: !!path,
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const result = await supabase.storage.from(LOGO_BUCKET).createSignedUrl(path, 3600);
      if (result.error) throw result.error;
      return result.data.signedUrl;
    },
  });
  return path ? (query.data ?? "") : "";
}
/** The logo as an embeddable image, for generated PDF files. */
export async function logoDataUrl(path: string) {
  if (!path) return "";
  const file = await supabase.storage.from(LOGO_BUCKET).download(path);
  if (file.error) return "";
  return new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file.data);
  });
}
