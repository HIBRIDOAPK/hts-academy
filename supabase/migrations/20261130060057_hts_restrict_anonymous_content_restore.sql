REVOKE EXECUTE ON FUNCTION public.restore_exam_version(integer,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_exam_version(integer,integer) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.restore_lesson_version(bigint,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_lesson_version(bigint,integer) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.restore_exercise_version(bigint,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_exercise_version(bigint,integer) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.restore_prompt_template_version(bigint,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_prompt_template_version(bigint,integer) TO authenticated, service_role;
