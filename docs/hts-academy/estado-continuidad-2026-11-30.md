# Estado de continuidad de HTS Academy

Actualizado el 30 de noviembre de 2026. Este documento no contiene secretos, datos personales, respaldos ni comprobantes.

## Código y entrega

- Rama privada `hts-alta-privada`.
- Historial de cierre: `0fcaa1c1` reconcilia la migración de permisos anónimos, `68566e56` recupera la activación de cuentas privadas ya creadas y `bee82463` hace compatible el override de PostCSS con la compilación Vinext.
- La activación distingue invitación nueva, identidad sin confirmar y recuperación de una identidad confirmada sin membresía activa. Una membresía ya activa continúa bloqueando la reemisión.
- El registro público, Stripe, IA y criptomonedas permanecen desactivados.

## Cloudflare

- Worker `hts-academy-preview` en el plan gratuito y bajo el subdominio `workers.dev`.
- V11 `6a6f1e63-c8cb-4e3d-8a0c-b5a25e88958f` recibe el 100 % del tráfico desde el despliegue `99ce33fc-f59b-4d28-99e0-58c65bebdcc3`.
- V10 `4a1dbab9-521a-4937-8d1e-43777511d0eb` se conserva como versión de rollback.
- El build real `835522e3-e880-4245-bf2d-e502d6188066` terminó correctamente y creó V11 desde `bee82463901c6eae61bda7abb097f670c17f2852`.
- V11 conserva `ASSETS`, las banderas de vista privada/admisiones/activación y `SUPABASE_SERVICE_ROLE_KEY` como `secret_text`. Usa `nodejs_compat` y fecha de compatibilidad `2026-11-29`.
- Cloudflare Access protege exclusivamente `/es/dashboard/admin`, sus subrutas, `/es/platform` y sus subrutas. El login, la activación, la solicitud de admisión y la marca del tenant son públicos; las áreas estudiantiles dependen del login y RLS de la aplicación.
- La comprobación anónima posterior al despliegue obtuvo 200 en login, activación, solicitud y marca; el alta pública y el panel estudiantil redirigen al login; administración y plataforma redirigen a Cloudflare Access.
- No se observaron respuestas 503 ni errores 1102 después del despliegue. Dos errores `Connection closed` corresponden a peticiones diagnósticas artesanales descartadas antes de sustituirlas por la prueba real en navegador.

## Supabase y seguridad

- Proyecto exclusivo `yaygrlfqfkjamlvbdhjq`.
- La CLI autorizada confirma 308 migraciones remotas y `20261130150249` como la última.
- La migración final retiró la ejecución anónima innecesaria de rutinas de trigger y del contador de chat sin eliminar triggers ni permisos autenticados/servidor.
- Los avisos de funciones `SECURITY DEFINER` ejecutables por `anon` bajaron de 21 a 11. Las 11 restantes son auxiliares públicos/de RLS de comunidad, gamificación, planes y acceso a cursos; no se revocaron sin rediseñar sus dependencias.
- La protección de contraseñas filtradas continúa como aviso del proyecto. No se contrató un plan; se mantienen contraseña robusta, confirmación privada, recuperación controlada, Cloudflare Access para administración y registro público cerrado.
- Existe una solicitud real aprobada cuya identidad Auth aún no está confirmada y no posee membresía activa. No se regeneró ni comunicó ningún enlace real durante la prueba.

## Pruebas verificadas

- La prueba unitaria dirigida de activación aprobó 4 de 4 casos y el lint dirigido quedó limpio.
- La comprobación TypeScript dirigida aprobó. El `typecheck` global local excedió la memoria disponible; no se registra como aprobado localmente.
- La compilación Next.js local terminó correctamente con 272 rutas.
- La suite local de dependencias dejó 4 808 casos aprobados y un caso dependiente de `/bin/bash` no disponible en Windows.
- GitHub Actions sobre `bee82463` aprobó: compilación privada `46555604563`, validación final de roles/Worker `46555604466` con 24 pruebas Playwright, compatibilidad Workers `46555604409` y comprobación aislada `46555604290`.
- Una prueba real en Chromium contra V11 creó una identidad sintética no confirmada, canjeó el enlace privado, activó la membresía estudiantil, aceptó la invitación y confirmó el login por contraseña. La identidad y la invitación sintéticas fueron eliminadas al finalizar.

## Dependencias

- `npm audit --omit=dev` informa 20 avisos: 0 críticos, 6 altos, 7 moderados y 7 bajos.
- Los altos restantes se concentran principalmente en módulos de criptomonedas e IA que permanecen desactivados. No se ejecutaron actualizaciones mayores o destructivas.
- `follow-redirects`, `postcss` y `undici` quedaron fijados a versiones corregidas compatibles; PostCSS usa la referencia de dependencia directa admitida por npm para no romper Vinext.

## Datos y materiales

- El importador privado registró 36 recursos académicos asociados a 18 lecciones, sin duplicar registros.
- Los objetos permanecen en almacenamiento privado y no se incorporaron a GitHub.
- La comprobación de integridad y permisos forma parte de la evidencia ya consolidada; no se habilitaron estudiantes reales.

## Estado académico y comercial

- Preparación técnica: V11 está desplegada y verificada en entorno restringido.
- Preparación académica: HTS-101 y los cursos continúan pendientes de aprobación docente formal antes del piloto con personas reales.
- Preparación comercial: no se habilitaron cobros ni registros públicos. Las pruebas de Yape, Plin y transferencia fueron ficticias y no se inventaron cuentas bancarias.
- La plataforma no debe declararse abierta al público ni al 100 % operativo hasta entregar el enlace privado al solicitante aprobado, completar su activación real y obtener la aprobación académica y del propietario.

## Próximas acciones autorizables

1. Regenerar desde administración el enlace privado del solicitante aprobado y entregarlo por un canal seguro cuando el propietario lo autorice.
2. Obtener aprobación docente de HTS-101 y de los cursos antes de admitir estudiantes reales.
3. Ejecutar el piloto privado controlado y recopilar aceptación académica y comercial; mantener cerrado el registro público hasta una autorización expresa.


## Actualización de aceptación V12 — 30 de noviembre de 2026 (Lima)

Esta sección actualiza el estado anterior de V11; se conserva el historial como evidencia.

- Código desplegado: 659554aa35c696e9147cb2f1bbdb3709401572d9. Validaciones GitHub 46565344434, 46565344435, 46565344443 y 46565344447: completadas satisfactoriamente.
- Cloudflare: compilación 9677962f-0842-4730-b37f-15328888fe78 aprobada. V12 b8eccb0a-a38a-4422-a75d-2b87fe3729b6 activa al 100 % en despliegue 0758f38d-e84c-4d3c-96c8-da788f164634. V11 permanece disponible para recuperación.
- Historial comparado por identificador de versión: 309 migraciones en GitHub y 309 en Supabase, sin diferencias. Última: 20261130193000_hts_institution_features_and_course_assignments.
- Tres cursos en borrador, cada uno con una asignación docente activa, seis lecciones y doce materiales. Se conservaron los 36 recursos.
- Configuración institucional comprobada: Stripe, IA, criptomonedas, comunidad, retos, gamificación avanzada, ingresos del docente, plantillas de prompt y tokens del docente desactivados; acceso estudiantil condicionado a publicación.
- Pruebas SQL en transacciones de solo lectura, con rol authenticated y contexto JWT simulado de membresías activas: docente asignado ve 3 cursos, 18 lecciones y 36 recursos; estudiante ve 0 borradores, 0 asignaciones docentes y 0 recursos de borradores. No se emitieron tokens ni se modificaron datos. Estas pruebas verifican visibilidad de base de datos, no una sesión HTTP ni el recorrido completo de usuario.
- Work reportó acceso real a administración y gestión de usuarios en V12; no se volvió a ejecutar esa navegación en esta revisión.
- Aceptación operativa pendiente: sesiones independientes docente/estudiante, recorrido integral de activación y matrícula con curso de prueba controlado, pagos ficticios y certificados QR, mediciones de navegación y concurrencia, análisis de alcanzabilidad de vulnerabilidades altas. No hay evidencia suficiente de estabilidad bajo carga.
- Veredicto: V12 desplegada y comprobaciones parciales favorables; NO APTA todavía para piloto privado real. Mantener cursos en borrador, registro público cerrado y no activar cobros ni publicar contenidos. No se realizaron cambios de configuración, datos ni contratación en esta revisión.

## Actualización comercial del 7 de diciembre de 2026

El Worker estable `54b280a8` conserva el 100 % del tráfico y V12 queda al 0 % para conservar sus recursos originales. Los 327 equipos y sus imágenes permanecen cargados en Supabase con los productos en borrador. La migración `20261207000100` elevó el historial a 310 entradas. La revisión `cd40e044` aprobó los cuatro trabajos de GitHub, pero sigue pendiente de aceptación en Cloudflare por fallos bajo concurrencia. [Informe de integración y aceptación](integracion-comercial-2026-12-07.md).

