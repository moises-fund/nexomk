-- Reports without summed columns built a non-aggregate totals query (one row per line): make it an aggregate.
DO $m$
DECLARE d text;
BEGIN
 SELECT pg_get_functiondef('public.report_run(uuid,text,jsonb,text,boolean,integer,integer,boolean)'::regprocedure) INTO d;
 IF position($a$v_tot := '''_'', null';$a$ in d) = 0 THEN
  RAISE EXCEPTION 'report_run: trecho esperado não encontrado';
 END IF;
 d := replace(d, $a$v_tot := '''_'', null';$a$, $a$v_tot := '''_'', count(*)';$a$);
 EXECUTE d;
END $m$;