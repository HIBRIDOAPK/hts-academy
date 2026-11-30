-- Read-only recovery fingerprint. Run against synthetic source and restored DB.
SELECT 'public_tables',count(*)::text FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p')
UNION ALL SELECT 'public_tables_rls',count(*)::text FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relrowsecurity
UNION ALL SELECT 'public_policies',count(*)::text FROM pg_policies WHERE schemaname='public'
UNION ALL SELECT 'auth_users',count(*)::text FROM auth.users
UNION ALL SELECT 'courses',count(*)::text FROM public.courses
UNION ALL SELECT 'lessons',count(*)::text FROM public.lessons
UNION ALL SELECT 'exams',count(*)::text FROM public.exams
UNION ALL SELECT 'exam_questions',count(*)::text FROM public.exam_questions
UNION ALL SELECT 'exam_keys',count(*)::text FROM public.exam_grading_secrets
UNION ALL SELECT 'enrollments',count(*)::text FROM public.enrollments
UNION ALL SELECT 'certificates',count(*)::text FROM public.certificates
UNION ALL SELECT 'transactions',count(*)::text FROM public.transactions
UNION ALL SELECT 'lesson_resources',count(*)::text FROM public.lesson_resources
UNION ALL SELECT 'migration_history',count(*)::text FROM supabase_migrations.schema_migrations
UNION ALL SELECT 'anon_restore_exam_execute',has_function_privilege('anon','public.restore_exam_version(integer,integer)','EXECUTE')::text
UNION ALL SELECT 'anon_certificate_insert',has_table_privilege('anon','public.certificates','INSERT')::text
UNION ALL SELECT 'authenticated_certificate_insert',has_table_privilege('authenticated','public.certificates','INSERT')::text
ORDER BY 1;
