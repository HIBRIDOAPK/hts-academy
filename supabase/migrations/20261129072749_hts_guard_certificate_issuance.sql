-- HTS: a certificate is a server-issued credential, not a student-writable row.
REVOKE INSERT ON TABLE public.certificates FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.issue_certificate_if_eligible(p_user_id uuid, p_course_id integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_readiness jsonb;
  v_new_cert_id uuid;
  v_verification_code text;
  v_template_id uuid;
  v_tenant_id uuid;
  v_enrollment_id integer;
  v_course_title text;
  v_course_author uuid;
  v_student_name text;
  v_issuer_name text;
  v_expiration_days integer;
  v_actor uuid := auth.uid();
BEGIN
  SELECT c.tenant_id, c.title, c.author_id
    INTO v_tenant_id, v_course_title, v_course_author
  FROM public.courses c WHERE c.course_id = p_course_id;

  -- A direct caller may act only for themselves, or as authorized course staff.
  -- Existing trusted lesson/exam triggers still perform all eligibility checks.
  IF v_tenant_id IS NULL OR (
    pg_trigger_depth() = 0
    AND COALESCE(auth.jwt()->>'role', '') <> 'service_role'
    AND COALESCE(current_setting('role', true), '') <> 'service_role'
    AND (
      v_actor IS NULL OR (
        v_actor IS DISTINCT FROM p_user_id
        AND NOT EXISTS (
          SELECT 1 FROM public.tenant_users tu
          WHERE tu.tenant_id = v_tenant_id AND tu.user_id = v_actor
            AND tu.status = 'active'
            AND (tu.role::text = 'admin' OR
                 (tu.role::text = 'teacher' AND v_course_author = v_actor))
        )
      )
    )
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'Not authorized to issue this certificate');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_users tu
    WHERE tu.tenant_id = v_tenant_id AND tu.user_id = p_user_id AND tu.status = 'active'
  ) OR public.has_course_access(p_user_id, p_course_id) IS DISTINCT FROM true THEN
    RETURN jsonb_build_object('success', false, 'reason', 'No active course access');
  END IF;

  SELECT e.enrollment_id INTO v_enrollment_id
  FROM public.enrollments e
  WHERE e.user_id = p_user_id AND e.course_id = p_course_id
    AND e.tenant_id = v_tenant_id AND e.status = 'active'
  LIMIT 1;
  IF v_enrollment_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'No active enrollment');
  END IF;

  -- Serialize issuance for the same course and user, including concurrent requests.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_course_id::text, 0));
  v_readiness := public.check_and_issue_certificate(p_user_id, p_course_id);
  IF v_readiness->>'success' IS DISTINCT FROM 'true'
     OR v_readiness->>'eligible' IS DISTINCT FROM 'true' THEN
    RETURN COALESCE(v_readiness, jsonb_build_object('success', false, 'reason', 'Eligibility unavailable'));
  END IF;

  SELECT ct.template_id, ct.issuer_name, ct.expiration_days
    INTO v_template_id, v_issuer_name, v_expiration_days
  FROM public.certificate_templates ct
  WHERE ct.course_id = p_course_id AND ct.tenant_id = v_tenant_id AND ct.is_active = true
  LIMIT 1;
  IF v_template_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'No certificate template configured for this course');
  END IF;

  SELECT COALESCE(p.full_name, p.username, 'Student') INTO v_student_name
  FROM public.profiles p WHERE p.id = p_user_id;

  -- Random verification code generated inside the trusted database.
  v_verification_code := upper(encode(extensions.gen_random_bytes(16), 'hex'));

  INSERT INTO public.certificates (
    user_id, course_id, template_id, enrollment_id, verification_code,
    tenant_id, issued_at, expires_at, completion_data, credential_json
  ) VALUES (
    p_user_id, p_course_id, v_template_id, v_enrollment_id, v_verification_code,
    v_tenant_id, now(),
    CASE WHEN v_expiration_days > 0 THEN now() + make_interval(days => v_expiration_days) ELSE NULL END,
    v_readiness->'completion',
    jsonb_build_object(
      '@context', jsonb_build_array('https://www.w3.org/2018/credentials/v1'),
      'type', jsonb_build_array('VerifiableCredential', 'OpenBadgeCredential'),
      'issuer', jsonb_build_object('type', 'Profile', 'name', COALESCE(v_issuer_name, 'HTS Academy')),
      'issuanceDate', now()::text,
      'credentialSubject', jsonb_build_object(
        'type', 'AchievementSubject', 'name', COALESCE(v_student_name, 'Student'),
        'achievement', jsonb_build_object('type', 'Achievement', 'name', v_course_title)
      )
    )
  ) RETURNING certificate_id INTO v_new_cert_id;

  RETURN jsonb_build_object('success', true, 'certificateId', v_new_cert_id,
    'verificationCode', v_verification_code, 'message', 'Certificate issued');
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.issue_certificate_if_eligible(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_certificate_if_eligible(uuid, integer) TO authenticated, service_role;
