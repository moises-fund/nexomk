DO $m$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.report_run(uuid,text,jsonb,text,boolean,integer,integer,boolean)'::regprocedure) INTO d;
  IF position($a$IF _empresa NOT IN (SELECT public.allowed_companies(v_mod, 'visualizar')) THEN$a$ IN d) = 0
     OR position($a$IF coalesce(_exportar, false) AND _empresa NOT IN (SELECT public.allowed_companies(v_mod, 'exportar')) THEN$a$ IN d) = 0 THEN
    RAISE EXCEPTION 'report_run: verificações de permissão esperadas não encontradas';
  END IF;
  d := replace(d,
    $a$IF _empresa NOT IN (SELECT public.allowed_companies(v_mod, 'visualizar')) THEN$a$,
    $a$IF coalesce(auth.jwt()->>'role', current_setting('role', true), '') <> 'service_role' AND _empresa NOT IN (SELECT public.allowed_companies(v_mod, 'visualizar')) THEN$a$);
  d := replace(d,
    $a$IF coalesce(_exportar, false) AND _empresa NOT IN (SELECT public.allowed_companies(v_mod, 'exportar')) THEN$a$,
    $a$IF coalesce(auth.jwt()->>'role', current_setting('role', true), '') <> 'service_role' AND coalesce(_exportar, false) AND _empresa NOT IN (SELECT public.allowed_companies(v_mod, 'exportar')) THEN$a$);
  EXECUTE d;
END $m$;

REVOKE EXECUTE ON FUNCTION public.report_run(uuid, text, jsonb, text, boolean, integer, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_run(uuid, text, jsonb, text, boolean, integer, integer, boolean) TO service_role;