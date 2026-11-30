BEGIN;
INSERT INTO public.certificate_templates
(course_id,tenant_id,template_name,description,min_lesson_completion_pct,min_exam_pass_score,requires_all_exams,allow_revocation,achievement_type,issuance_criteria,design_settings,is_active,created_by,issuer_name)
SELECT c.course_id,c.tenant_id,split_part(c.title,' — ',1)||' — Certificado privado HTS',
'Certificado privado de aprobación de '||c.title||'. Duración prevista: 30 horas. Sin acreditación oficial de terceros.',
100,70,true,true,'Certificate',
'Completar todas las lecciones y aprobar todas las evaluaciones requeridas. Umbral propuesto: 70%. Sujeto a revisión docente antes de activar.',
'{"primary_color":"#3B82F6","secondary_color":"#1E40AF","show_qr_code":true}'::jsonb,
false,c.author_id,'HTS Academy'
FROM public.courses c
WHERE c.status='draft' AND c.title ~ '^HTS-(101|201|301) — '
AND NOT EXISTS (SELECT 1 FROM public.certificate_templates t WHERE t.course_id=c.course_id AND t.tenant_id=c.tenant_id);
COMMIT;
