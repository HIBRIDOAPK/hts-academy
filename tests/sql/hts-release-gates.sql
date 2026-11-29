-- HTS release readiness checks. Read-only: no fixtures, no credentials, no mutations.
-- Run against the intended HTS database as a trusted auditor, not from the browser.
-- Any false result blocks release until reviewed. Passing is necessary, not
-- sufficient: run actual role-based integration tests with seeded accounts too.
WITH gates AS (
  SELECT 'public_tables_have_rls' AS gate,
    NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity
    ) AS passed
  UNION ALL SELECT 'anonymous_cannot_insert_transactions',
    NOT has_table_privilege('anon', 'public.transactions', 'INSERT')
  UNION ALL SELECT 'student_cannot_insert_transactions',
    NOT has_table_privilege('authenticated', 'public.transactions', 'INSERT')
  UNION ALL SELECT 'server_can_insert_transactions',
    has_table_privilege('service_role', 'public.transactions', 'INSERT')
  UNION ALL SELECT 'no_grading_secrets_in_public_questions',
    NOT EXISTS (
      SELECT 1 FROM public.exam_questions
      WHERE correct_answer IS NOT NULL OR grading_rubric IS NOT NULL
         OR ai_grading_criteria IS NOT NULL OR expected_keywords IS NOT NULL
    )
  UNION ALL SELECT 'grading_secrets_split_trigger_enabled',
    EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = 'public.exam_questions'::regclass
        AND tgname = 'trg_split_exam_question_grading_secrets'
        AND tgenabled IN ('O','A') AND NOT tgisinternal
    )
  UNION ALL SELECT 'anonymous_cannot_read_grading_secrets',
    NOT has_table_privilege('anon', 'public.exam_grading_secrets', 'SELECT')
    AND NOT has_any_column_privilege('anon', 'public.exam_grading_secrets', 'SELECT')
  UNION ALL SELECT 'students_cannot_directly_insert_exam_submissions',
    NOT has_table_privilege('authenticated', 'public.exam_submissions', 'INSERT')
    AND NOT has_any_column_privilege('authenticated', 'public.exam_submissions', 'INSERT')
  UNION ALL SELECT 'certificates_require_trusted_issuance_path',
    NOT has_table_privilege('authenticated', 'public.certificates', 'INSERT')
    AND NOT has_any_column_privilege('authenticated', 'public.certificates', 'INSERT')
  UNION ALL SELECT 'anonymous_cannot_directly_insert_certificates',
    NOT has_table_privilege('anon', 'public.certificates', 'INSERT')
    AND NOT has_any_column_privilege('anon', 'public.certificates', 'INSERT')
  UNION ALL SELECT 'anonymous_cannot_invoke_certificate_issuance',
    NOT has_function_privilege('anon', 'public.issue_certificate_if_eligible(uuid, integer)', 'EXECUTE')
)
SELECT gate, passed FROM gates ORDER BY gate;
