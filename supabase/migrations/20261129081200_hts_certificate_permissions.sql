-- HTS certificate permission candidate. Apply ONLY to disposable local CI.
-- Promote to a new migration after review and validation; never rewrite hosted history.
BEGIN;
REVOKE INSERT, UPDATE, DELETE ON public.certificates FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (badge_image_url, blockchain_anchor_id, certificate_id, completion_data,
  course_id, created_at, credential_json, credential_jwt, enrollment_id, expires_at,
  issued_at, pdf_url, revoke_reason, revoked_at, revoked_by, share_count, template_id,
  tenant_id, updated_at, user_id, verification_code, view_count)
  ON public.certificates FROM PUBLIC, anon, authenticated;
GRANT UPDATE (revoked_at, revoke_reason, revoked_by, updated_at)
  ON public.certificates TO authenticated;

DROP POLICY IF EXISTS "Students, staff, or course authors can insert certificates" ON public.certificates;
DROP POLICY IF EXISTS "Teachers can revoke certificates" ON public.certificates;
DROP POLICY IF EXISTS "HTS administrators can revoke certificates" ON public.certificates;
-- Match the existing MCP revoke operation: administrators only, within their own active tenant.
CREATE POLICY "HTS administrators can revoke certificates"
  ON public.certificates FOR UPDATE TO authenticated
  USING (public.is_admin_of(tenant_id) AND revoked_at IS NULL)
  WITH CHECK (
    public.is_admin_of(tenant_id)
    AND revoked_at IS NOT NULL
    AND revoked_by = (select auth.uid())
    AND length(trim(coalesce(revoke_reason, ''))) BETWEEN 3 AND 500
  );

DO $$
BEGIN
  IF has_table_privilege('authenticated', 'public.certificates', 'UPDATE')
    OR has_table_privilege('anon', 'public.certificates', 'UPDATE')
    OR has_table_privilege('authenticated', 'public.certificates', 'INSERT')
    OR has_table_privilege('authenticated', 'public.certificates', 'DELETE')
    OR has_column_privilege('authenticated', 'public.certificates', 'credential_json', 'UPDATE')
    OR has_column_privilege('authenticated', 'public.certificates', 'verification_code', 'UPDATE')
    OR has_column_privilege('authenticated', 'public.certificates', 'user_id', 'UPDATE')
    OR NOT has_column_privilege('authenticated', 'public.certificates', 'revoked_at', 'UPDATE')
  THEN RAISE EXCEPTION 'HTS certificate permission assertions failed'; END IF;
END $$;
COMMIT;
