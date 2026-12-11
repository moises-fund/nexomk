import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
const ACTIVITY = "nexo-activity";
/** True when the last recorded activity is older than the allowed idle time. */
export const idleExpired = (last: number, now: number, minutes: number) =>
  minutes > 0 && now - last > minutes * 60_000;
export const clearActivity = () => {
  try {
    localStorage.removeItem(ACTIVITY);
  } catch {
    /* storage unavailable */
  }
};
/**
 * Company session rules in the browser: sign out after the configured idle time (shared by the
 * tabs of this browser) and, when only one session is allowed, end the user's other sessions.
 */
export function useSessionRules(
  userId: string,
  minutes: number,
  single: boolean,
  signOut: () => Promise<void>,
) {
  const leave = useRef(signOut);
  leave.current = signOut;
  useEffect(() => {
    if (!minutes) return;
    const read = () => Number(localStorage.getItem(ACTIVITY) ?? 0);
    const touch = () => localStorage.setItem(ACTIVITY, String(Date.now()));
    let done = false;
    const check = () => {
      const last = read();
      if (done || !last || !idleExpired(last, Date.now(), minutes)) return;
      done = true;
      toast.info("Sessão encerrada por inatividade.");
      void leave.current();
    };
    if (read()) check();
    if (!done) touch();
    let recent = 0;
    const activity = () => {
      // Activity is recorded at most every 5 seconds.
      if (done || Date.now() - recent < 5000) return;
      recent = Date.now();
      touch();
    };
    const timer = window.setInterval(check, 20_000);
    window.addEventListener("pointerdown", activity);
    window.addEventListener("keydown", activity);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
      document.removeEventListener("visibilitychange", check);
    };
  }, [minutes]);
  useEffect(() => {
    if (!single) return;
    const key = `nexo-single:${userId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    void supabase.auth.signOut({ scope: "others" });
  }, [single, userId]);
}
