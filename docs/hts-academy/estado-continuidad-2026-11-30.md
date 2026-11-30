# Estado de continuidad de HTS Academy

Actualizado el 30 de noviembre de 2026. Este documento no contiene secretos, datos personales, respaldos ni comprobantes.

## Código

- Rama de entrega privada `hts-alta-privada`.
- Base consolidada validada `88571e85a9a5ffaa5d1898326f15f9596e66be47`.
- Corrección del empaquetado Cloudflare `ad529a4ec98920c6fa24c6e521518959302ea47b`.
- Restricción de RPC de identidad MCP y documentación de continuidad `1a8f99b4e6677ac586e7f6bb4a421c9ce2f19836`.
- La corrección desactiva los mapas de origen en los entornos Vite `rsc` y `ssr` y hace fallar la compilación si el artefacto contiene un archivo `.map`.

## Cloudflare

- Worker `hts-academy-preview` en el plan gratuito y bajo Cloudflare Access.
- Versión activa V10 `4a1dbab9-521a-4937-8d1e-43777511d0eb`, con 100 % del tráfico desde el despliegue `88421a7e-8ae3-475f-b7db-6737a6aac084`.
- Versión anterior V8 `bc46878d-ab26-44e3-aeb1-67c8d01cca66`, conservada con 0 % para rollback.
- El intento `ad1e9c3c-c607-420d-8d88-5ede15cba33e` compiló el código de `88571e85` y falló antes de crear una versión por superar el límite independiente de mapas de origen.
- La compilación independiente de GitHub `46434295761` confirmó cero mapas, 37 597 257 bytes sin comprimir y 9 775 253 bytes estimados comprimidos. El límite de Worker es 64 MiB.
- La compilación real de Cloudflare `df42f64b-2527-490d-887f-cd1f299682f6` terminó correctamente y creó V10 sin asignarle tráfico automáticamente.
- V10 conserva `ASSETS`, las tres banderas privadas y `SUPABASE_SERVICE_ROLE_KEY` como `secret_text`. Cloudflare Access responde antes de la aplicación a una solicitud anónima.
- La observabilidad del Worker quedó habilitada con redacción de cadenas de consulta, muestreo de logs e invocaciones al 10 % y trazas al 1 %. `logpush` permanece desactivado para no incorporar servicios externos o de pago.
- La pantalla oficial de Cloudflare Access fue comprobada. La navegación autenticada y la medición de una sesión real siguen pendientes del código de un correo autorizado.

## Supabase

- Proyecto exclusivo `yaygrlfqfkjamlvbdhjq`.
- La comprobación independiente confirmó inicialmente 306 migraciones sincronizadas, sin divergencias, y RLS en 156 de 156 tablas públicas.
- Después de desplegar la aplicación compatible se aplicó `20261130141433_hts_mcp_rpc_service_only.sql`. El historial remoto registra 307 migraciones y esa versión como la última.
- `anon` y `authenticated` ya no pueden ejecutar `validate_mcp_api_token(text)` ni `update_token_last_used(bigint,inet)`. `service_role` conserva la ejecución necesaria.
- Registro público y calificación mediante IA deben permanecer desactivados.

## Pruebas ya aceptadas como base

- 4 809 pruebas unitarias en 335 archivos antes de la integración final.
- Validaciones consolidadas de GitHub Actions `46371150264`, `46371150293` y `46371150299` aprobadas.
- Las cuatro validaciones activadas por `ad529a4e`, incluida la compilación privada y la validación de roles, terminaron correctamente.
- Las validaciones posteriores a la restricción de RPC también terminaron correctamente: comprobación aislada `46438637199` y validación final de roles/Worker `46438637197`.
- La prueba unitaria dirigida de identidad MCP aprobó 6 de 6 casos.
- Ensayos de roles, pagos, matrículas, certificados y recuperación fueron de laboratorio. No se describen como pruebas sobre producción.

## Dependencias

- `npm audit --omit=dev` del 30 de noviembre de 2026 informó 41 avisos: 0 críticos, 18 altos, 16 moderados y 7 bajos.
- Varias correcciones sugeridas requieren cambios mayores o degradaciones incompatibles. No se ejecutó una corrección automática; deben actualizarse por grupos con compilación y pruebas completas antes de promover otra versión.
- La exposición actual se reduce mediante Cloudflare Access, registro público desactivado y despliegues automáticos desactivados, pero estos controles no sustituyen la actualización pendiente.

## Datos y materiales

- `HTS_Academy_36_materiales_importacion.zip` no está disponible en las ubicaciones locales revisadas. No se simularon archivos ni registros.
- El inventario real de Storage encontró 6 depósitos y 0 objetos. Esto confirma que los 36 materiales aún no están cargados.
- El respaldo real de roles, esquema, datos, historial de migraciones e inventario de Storage quedó cifrado fuera del repositorio mediante Windows DPAPI para el usuario actual. La integridad del descifrado se verificó antes de retirar los archivos SQL sin cifrar.
- La recuperación del respaldo DPAPI requiere el mismo perfil de Windows que lo cifró. Los archivos SQL y el ZIP sin cifrar se trasladaron de forma recuperable a la Papelera después de verificar el ciclo de descifrado.

## Próxima acción concreta

1. Completar el inicio de sesión de Cloudflare Access con un correo autorizado y validar la navegación privada autenticada de V10.
2. Ejecutar el ensayo funcional real con las cuentas controladas cuando estén disponibles, sin confundirlo con las pruebas de laboratorio ya aprobadas.
3. Recuperar el ZIP original de 36 materiales, comprobar su manifiesto y cargarlos al depósito privado.
4. Obtener la aprobación docente de los tres cursos y las decisiones comerciales pendientes antes de incorporar estudiantes reales.
