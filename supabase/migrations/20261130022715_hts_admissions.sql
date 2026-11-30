-- STAGED SQL ONLY. Generate an official migration with Supabase CLI before applying.
-- Do not enable HTS_ADMISSIONS_ENABLED until schema, protection and E2E tests pass.
CREATE TABLE public.hts_admission_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id),
  role text NOT NULL CHECK (role IN ('student', 'teacher')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254 AND email = lower(trim(email))),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 40),
  location text NOT NULL DEFAULT '' CHECK (char_length(location) <= 120),
  interest text NOT NULL CHECK (char_length(interest) BETWEEN 2 AND 200),
  experience text NOT NULL DEFAULT '' CHECK (char_length(experience) <= 2000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  consent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  UNIQUE (tenant_id, role, email),
  CHECK ((status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL)
      OR (status IN ('approved','rejected') AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL))
);
ALTER TABLE public.hts_admission_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hts_admission_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.hts_admission_requests TO service_role;
CREATE INDEX hts_admission_requests_tenant_created ON public.hts_admission_requests (tenant_id, created_at DESC);

-- No SECURITY DEFINER. Only server-side service role may execute.
CREATE FUNCTION public.hts_submit_admission(
  p_tenant_id uuid, p_role text, p_name text, p_email text, p_phone text,
  p_location text, p_interest text, p_experience text
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  -- Serialize admissions per tenant, preventing a concurrent quota race.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_tenant_id::text, 0));
  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = p_tenant_id AND status = 'active') THEN
    RAISE EXCEPTION 'Admission unavailable';
  END IF;
  IF (SELECT count(*) FROM public.hts_admission_requests WHERE tenant_id = p_tenant_id AND created_at >= now() - interval '24 hours') >= 100 THEN
    RAISE EXCEPTION 'Admission unavailable';
  END IF;
  INSERT INTO public.hts_admission_requests (tenant_id, role, name, email, phone, location, interest, experience)
  VALUES (p_tenant_id, p_role, p_name, p_email, p_phone, p_location, p_interest, p_experience)
  ON CONFLICT (tenant_id, role, email) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.hts_submit_admission(uuid,text,text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hts_submit_admission(uuid,text,text,text,text,text,text,text) TO service_role;
