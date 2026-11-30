-- HTS draft exams: explicit no-AI configuration, preserving existing review settings.
BEGIN;
DO $guard$
BEGIN
 IF (SELECT count(*) FROM public.exams e JOIN public.courses c ON c.course_id=e.course_id WHERE c.title LIKE 'HTS-%' AND c.status='draft' AND e.status='draft') <> 6 THEN RAISE EXCEPTION 'Expected six draft HTS exams'; END IF;
END $guard$;
INSERT INTO public.exam_ai_configs(exam_id,ai_grading_enabled)
SELECT e.exam_id,false FROM public.exams e JOIN public.courses c ON c.course_id=e.course_id
WHERE c.title LIKE 'HTS-%' AND c.status='draft' AND e.status='draft'
AND NOT EXISTS(SELECT 1 FROM public.exam_ai_configs a WHERE a.exam_id=e.exam_id);
UPDATE public.exam_ai_configs a SET ai_grading_enabled=false,updated_at=now()
FROM public.exams e JOIN public.courses c ON c.course_id=e.course_id
WHERE a.exam_id=e.exam_id AND c.title LIKE 'HTS-%' AND c.status='draft' AND e.status='draft' AND a.ai_grading_enabled IS DISTINCT FROM false;
COMMIT;
