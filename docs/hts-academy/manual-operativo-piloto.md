# HTS Academy — manual operativo del piloto privado
**Versión:** borrador para revisión del propietario. No es autorización de lanzamiento. Los enlaces corresponden a rutas existentes en el código de HTS; las pantallas exactas dependen de la versión desplegada y los permisos.

## 1. Administrador
1. Ingresar en /es/auth/login con cuenta autorizada; no compartir credenciales. Si el acceso falla, no crear una institución nueva.
2. Abrir /es/dashboard/admin/solicitudes, verificar identidad mínima y consentimiento del solicitante, seleccionar el rol correcto, aprobar o rechazar y entregar el enlace privado de activación únicamente a su titular. Registrar decisión y fecha. No crear ni enviar invitaciones a terceros sin autorización.
3. En /es/dashboard/admin/users comprobar membresía activa y rol. En /es/dashboard/admin/enrollments revisar matrícula y curso. No asignar administrador a alumnos.
4. En /es/dashboard/admin/courses conservar borradores hasta aprobación docente, materiales verificados y ensayo satisfactorio. Abrir solo el curso previsto para el piloto.
5. En /es/dashboard/admin/monetization confirmar PEN y aprobación manual. No activar Stripe ni funciones pagadas. Antes de cobros reales, el propietario debe confirmar cuentas comerciales e instrucciones. En /es/dashboard/admin/payment-requests contrastar comprobante y abono real, enviar instrucciones cuando proceda, registrar confirmación y completar la matrícula conforme al flujo; jamás aprobar por una captura sin verificar recepción.
6. En /es/dashboard/admin/indicadores comprobar cifras y errores. Si la ruta no existe en la versión activa, no contratar Starter: usar únicamente el panel disponible y esperar la versión aprobada.
7. Revisar diariamente solicitudes, matrículas, incidencias, pagos y certificados. Mantener respaldo cifrado fuera del repositorio. Si se detecta pérdida de datos, acceso ajeno o errores de servidor repetidos, suspender nuevas altas y cobros y activar el procedimiento de recuperación.

## 2. Docente
1. Ingresar con cuenta docente activa y abrir /es/dashboard/teacher/courses. Trabajar solo en cursos asignados o propios.
2. Revisar resultados de aprendizaje, duración y secuencia de las seis unidades; validar seguridad de prácticas, licencias de materiales y pertinencia técnica. Cargar PDF/PPTX por la opción de materiales de la lección, máximo 10 MiB por archivo según configuración. Verificar descarga y conservar originales.
3. Realizar prácticas solo en laboratorios autorizados, con equipos compatibles y procedimientos seguros; excluir trabajos de red eléctrica o altura sin personal competente. No usar grabaciones, contraseñas, direcciones de clientes ni datos identificables.
4. En /es/dashboard/teacher/courses/{courseId}/exams revisar preguntas, puntos y rúbricas. La calificación IA se ha desactivado; revisar manualmente preguntas abiertas y evidencias. No difundir claves de examen.
5. Abrir /es/dashboard/teacher/courses/{courseId}/exams/{examId}/submissions, revisar el intento, registrar puntos y retroalimentación conforme a rúbrica y guardar. Verificar que la nota persista y que el estudiante la vea. Una evaluación pendiente no equivale a cero definitivo.
6. En /es/dashboard/teacher/courses/{courseId}/certificates/settings revisar plantilla, emisor, duración y requisitos. No activar plantillas ni emitir certificados antes de aprobación del administrador y prueba de elegibilidad. No presentar la constancia privada como certificación oficial de terceros.

## 3. Estudiante
1. Solicitar ingreso por el canal privado autorizado; usar datos propios y no compartir el enlace de activación. Acceder por /es/auth/activar-cuenta cuando reciba su enlace. Crear contraseña única.
2. Ingresar en /es/auth/login. Para recuperar acceso, usar /es/auth/forgot-password y seguir únicamente el enlace del servicio legítimo.
3. Abrir /es/dashboard/student/courses. Si el curso no aparece, informar al administrador; no intentar acceder mediante enlaces de otros alumnos.
4. Leer las unidades en orden, descargar materiales autorizados, realizar prácticas y presentar actividades según indicaciones del docente. Respetar propiedad intelectual y privacidad.
5. Completar evaluaciones, revisar resultados y esperar la calificación de preguntas abiertas. Comunicar discrepancias al docente.
6. En /es/dashboard/student/payments consultar el estado de pago si corresponde. Para el piloto no se realizan cobros reales. Nunca entregar contraseña, PIN o claves bancarias al soporte.
7. En /es/dashboard/student/certificates consultar la constancia cuando se cumplan requisitos. Comprobar el código/QR mediante el portal de verificación; reportar inconsistencias.
8. Reportar incidencias con fecha, pantalla, descripción y captura sin contraseñas, tokens ni datos de terceros.

## 4. Control de apertura
El administrador debe documentar aprobación docente, recursos accesibles por alumnos autorizados y rechazados para no matriculados, recuperación de cuenta, revisión manual de evaluaciones, pagos sintéticos, certificación/revocación, recuperación y límites de recursos. Antes del piloto real debe existir una versión desplegada validada y autorización del propietario. Los umbrales, precios, horarios, reglas de devolución y contactos comerciales siguen sujetos a decisión institucional.

## 5. Incidencias
Clasificación propuesta: P0 (exposición de datos, alteración de notas o cobros, caída general): detener operaciones afectadas y escalar al administrador; P1 (función esencial bloqueada): suspender flujo y corregir antes de continuar; P2 (visual o menor): registrar, priorizar y comprobar corrección. Nunca incluir secretos o datos de alumnos en incidencias públicas. Registrar evidencia, versión, responsable, corrección y resultado de verificación.
