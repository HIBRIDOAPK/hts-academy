-- Disposable local database only. The workflow connects exclusively to loopback.
BEGIN;
DO $verify$
DECLARE
  role_name text;
  fn constant text := 'public.hts_submit_admission(uuid,text,text,text,text,text,text,text)';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE oid = 'public.hts_admission_requests'::regclass AND relrowsecurity) THEN
    RAISE EXCEPTION 'Admissions RLS missing';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_proc WHERE oid = fn::regprocedure AND prosecdef) THEN
    RAISE EXCEPTION 'Admissions function must be SECURITY INVOKER';
  END IF;
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF has_table_privilege(role_name, 'public.hts_admission_requests', 'SELECT')
       OR has_table_privilege(role_name, 'public.hts_admission_requests', 'INSERT')
       OR has_table_privilege(role_name, 'public.hts_admission_requests', 'UPDATE')
       OR has_table_privilege(role_name, 'public.hts_admission_requests', 'DELETE')
       OR has_function_privilege(role_name, fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'Unexpected admission privileges for %', role_name;
    END IF;
  END LOOP;
  IF NOT has_function_privilege('service_role',fn,'EXECUTE') THEN
    RAISE EXCEPTION 'Service role cannot submit admissions';
  END IF;
END;
$verify$;

SET LOCAL ROLE service_role;
DO $functional$
DECLARE
  t uuid;
  n integer;
  before_members integer;
  after_members integer;
  failure boolean;
BEGIN
  SELECT id INTO t FROM public.tenants WHERE status = 'active' ORDER BY id LIMIT 1;
  IF t IS NULL THEN RAISE EXCEPTION 'Local fixture has no active tenant'; END IF;
  SELECT count(*) INTO before_members FROM public.tenant_users WHERE tenant_id=t;
  PERFORM public.hts_submit_admission(t,'student','Synthetic applicant','admission-ci@example.test','','','CCTV','');
  PERFORM public.hts_submit_admission(t,'student','Duplicate','admission-ci@example.test','','','CCTV','');
  PERFORM public.hts_submit_admission(t,'teacher','Synthetic instructor','admission-ci@example.test','','','Networking','');
  SELECT count(*) INTO n FROM public.hts_admission_requests WHERE tenant_id=t AND email='admission-ci@example.test' AND status='pending';
  IF n <> 2 THEN RAISE EXCEPTION 'Deduplication or role separation failed'; END IF;
  SELECT count(*) INTO after_members FROM public.tenant_users WHERE tenant_id=t;
  IF before_members <> after_members THEN RAISE EXCEPTION 'A request created a membership'; END IF;
  failure := false;
  BEGIN
    PERFORM public.hts_submit_admission(t,'admin','Invalid role','invalid-ci@example.test','','','CCTV','');
  EXCEPTION WHEN check_violation THEN failure := true;
  END;
  IF NOT failure THEN RAISE EXCEPTION 'Invalid role accepted'; END IF;
  failure := false;
  BEGIN
    UPDATE public.hts_admission_requests SET status='approved' WHERE tenant_id=t AND role='student' AND email='admission-ci@example.test';
  EXCEPTION WHEN check_violation THEN failure := true;
  END;
  IF NOT failure THEN RAISE EXCEPTION 'Approval without reviewer accepted'; END IF;
  FOR i IN 1..98 LOOP
    PERFORM public.hts_submit_admission(t,'student','Synthetic quota test','quota-'||i||'@example.test','','','CCTV','');
  END LOOP;
  SELECT count(*) INTO n FROM public.hts_admission_requests WHERE tenant_id=t;
  IF n <> 100 THEN RAISE EXCEPTION 'Unexpected daily quota count: %', n; END IF;
  failure := false;
  BEGIN
    PERFORM public.hts_submit_admission(t,'student','Overflow test','quota-overflow@example.test','','','CCTV','');
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Admission unavailable' THEN RAISE; END IF;
    failure := true;
  END;
  IF NOT failure THEN RAISE EXCEPTION 'Daily quota exceeded'; END IF;
END;
$functional$;
ROLLBACK;
SELECT 'HTS admissions SQL checks passed; local fixtures rolled back' AS result;
