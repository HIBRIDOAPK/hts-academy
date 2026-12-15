# HTS Academy · Integración ligera del 14 de diciembre de 2026

**Veredicto — viabilidad local demostrada para las lecturas de los tres paneles. Aceptación de plataforma pendiente. No promover.** La rama es `integration/hts-light-b882b044`. El último código funcional está en `fec55376`. Para identificar el commit que guarda este estado usar `git log -1 --format=%H -- ESTADO_CPU.md`. Continúa en etapa A. No se han desplegado estos cambios, alterado el tráfico, publicado contenido ni instalado funciones en la base alojada.

## Historial recuperable

| Commit | Cambio |
|---|---|
| 3181dc56 | Prototipo docente inicial, conservado |
| b882b044 | Base experimental y mediciones de referencia |
| 40c10b54 | Rama independiente y registro inicial |
| 16528faa | Identidad vigente, RLS, validación de firma y pruebas por rol |
| 7c9ba432 | Interfaz estática, menú compartido, servicios bajo demanda |
| d47c1562 | Adaptador de ensayo, seis anchos y transiciones al servidor original |
| d798ddb7 | Corrección puntual del renderizado de MDX privado |
| 753ff976 | Línea base de carga local con sesiones distintas |
| fec55376 | Una solicitud PostgREST por panel mediante una proyección con RLS |

El archivo anterior HTS-CPU-b882b044.zip coincidió con la huella 32097f30b27c401ec6778f8af5671648461095fbd8ff8b4cffa3a7e0f58bcc56. Los prototipos iniciales permanecen en scripts/hts/cpu-lab. El archivo sin seguimiento docs/hts-academy/cpu-cloudflare-2026-12-07.md era previo y se dejó intacto.

## Alcance verificable

La columna simulación remota indica exclusivamente la referencia anterior. La versión de este código no recibió tráfico remoto.

| Módulo | Implementación ligera | Verificación local | Simulación remota | Integración remota | Apto para producción |
|---|---|---|---|---|---|
| Identidad, sesión, institución y RLS | Sí | Sí, Auth y PostgreSQL | Parcial anterior | No | No |
| Panel docente | Lectura y controles | Sí | Solo API previa | No | No |
| Panel estudiante | Lectura y controles | Sí | No | No | No |
| Administración rápida | Lectura y controles | Sí, firma de ensayo | No | No | No |
| Cabecera, menú y preferencias | Parcial | Sí | No | No | No |
| Lista de cursos | Original | Docente y estudiante | No | No | No |
| Apertura de cursos | Original | Docente y estudiante | No | No | No |
| Lecciones y navegación | Original, corrección MDX | Aislada, sin aceptación del recorrido | No | No | No |
| Materiales y descarga | Original | Pendiente | No | No | No |
| Progreso y continuar | Parcial, lectura | 0 y 50 %, enlace y vista | No | No | No |
| Matrículas, usuarios, asignaciones | Original | Lectura parcial | No | No | No |
| Evaluaciones, intentos, calificaciones y resultados | Original | Contadores y aislamiento parciales | No | No | No |
| Certificados y QR | Original | Solo lista | No | No | No |
| Reportes, indicadores y configuración | Original | Vistas parciales | No | No | No |
| Administración comercial y catálogo dinámico | Conservados | Pendiente | No | No | No |
| Web y catálogo estáticos | Conservados sin cambios | Fuera de esta prueba | No | No | Sin reevaluar |

## Arquitectura y seguridad

El documento se sirve con HTML, estilos y código inicial por rol. La plantilla solo incluye recursos públicos y datos de presentación. El navegador pide su propio resumen, sin caché compartida, y muestra los datos en el cliente. Los controles de usuario cargan el servicio de sesión cuando lo necesitan. Los artefactos de ensayo, identidades y firmante de Access están separados. Las variables de compilación del navegador admiten la clave pública. Las rutas de lectura no requieren service_role.

La función hts_current_session, con privilegios restringidos y sin argumento de usuario, cruza la identidad validada por PostgREST con auth.sessions, cuenta, fecha de expiración, institución y membresía. La proyección hts_dashboard_snapshot se ejecuta con SECURITY INVOKER, conserva RLS y reutiliza has_course_access. Un resumen equivale a una petición HTTP a PostgREST con varias lecturas SQL dentro. Las funciones solo se aplicaron en el contenedor local. Antes de instalar en otro entorno revisar explícitamente los permisos y el alcance de la función de identidad.

La entrada administrativa valida la firma RS256, emisor, audiencia y vigencia de la aserción antes de servir la entrada ligera y la API. La prueba local usa un par de claves efímero y una autoridad simulada. No prueba la política de Access alojada. Una cuenta sin verificar o con un aviso institucional pendiente se deriva al panel completo. Los subdominios, rutas heredadas y servicios de la copia de ensayo necesitan conservar sus propias políticas.

## Matriz funcional

| Función | Comprobación | Límite |
|---|---|---|
| Cabecera y barra lateral | 36 aperturas, seis anchuras, interacción y cierre móvil | Hay diferencias de fuentes, espacios y algunos componentes |
| Perfil y cuenta | Identidad propia visible, accesos a perfil y configuración | Edición sigue en el panel original |
| Cierre, revocación y renovación | Salida en navegador, renovación SDK y denegación de cookies previa y renovada | Falta expiración automática prolongada alojada |
| Avisos y notificaciones | Apertura de bandeja bajo RLS | Falta confirmar con avisos reales, lectura masiva, actualización periódica y casos administrativos con deuda |
| Guías y preferencias | Guía manual, tema, descarte persistido en la base | No se comprobó cada paso de las guías ni toda la persistencia entre dispositivos |
| Información académica | Asignaciones, actividad, matrícula, expiración, progreso parcial, entregas y cinco conteos administrativos | No equivale a una evaluación o emisión de certificado |
| Navegación | Todos los destinos de dashboard registrados en las 18 referencias se conservan | La comparación de rutas omite parámetros y destinos externos. RSC y formularios conservan el manejador original |
| Sesión e institución | Cuenta suspendida y usuario miembro de dos instituciones con sesión ajena rechazados | Firma de Access de ensayo, sin validación del proveedor alojado |

## Experiencia y consumo

Chromium local. Cuatro aperturas por rol a 1366 y 390 px y una en cada ancho adicional de 360, 430, 768 y 1920 px. Emulación móvil con latencia de 75 ms y 1,5 MB/s. La contraseña se validó antes del cronómetro. Se esperó a ver contenido académico o indicadores y herramientas activas más dos cuadros. Las medidas son orientativas, con muestras pequeñas, sin dispositivos físicos. En cada par figura primero PC y después móvil.

| Rol | Referencia anterior PC / móvil | Primera local | p75 hasta contenido | p75 API | p75 menú | Lecturas externas antes y después |
|---|---|---|---|---|---|---|
| Docente | 261 / 335 | 447 / 391 | 225 / 385 | 59 / 107 | 22 / 23 | 7 → 1 |
| Estudiante | 362 / 291 | 402 / 416 | 231 / 416 | 120 / 163 | 25 / 24 | 9 → 1 |
| Administración | 236 / 353 | 201 / 314 | 201 / 313 | 56 / 101 | 24 / 29 | 6 → 1 |

Todos los tiempos en ms. La referencia anterior es una observación por vista, por lo que no permite afirmar mejora uniforme. Antes de consolidar PostgREST, los p75 eran 311 / 381, 307 / 398 y 262 / 329 ms. Las variaciones móviles de +4 y +18 ms en docente y estudiante quedan abiertas. El cambio de pestañas del navegador no tiene una medición completa. Los menús no sustituyen esa prueba.

La comparación de 18 pares de capturas encontró cero desbordamientos de la candidata y diferencias de 3,48–9,68 % en la serie final. Ver el detalle en metricas.json y comparacion.html. La diferencia de píxeles no certifica equivalencia. Se corrigieron el botón móvil tapado y el orden de la lista de primeros pasos del estudiante.

| Cuentas locales distintas | p75 API antes | p75 API final | p95 final | Máx. final | Peticiones a PostgREST | Correctas |
|---|---:|---:|---:|---:|---|---|
| 1 | 334 | 112 | 112 | 112 | 7 → 1 | 1/1 |
| 5 | 332 | 187 | 199 | 199 | 38 → 5 | 5/5 |
| 10 | 452 | 297 | 378 | 378 | 76 → 10 | 10/10 |
| 25 | 969 | 409 | 449 | 479 | 190 → 25 | 25/25 |

En 25, diez estudiantes, diez docentes y cinco administradores con cuentas distintas. Un lote por nivel y versión en loopback. Sin errores HTTP en la serie final. P75 reducido aproximadamente 57,8 % y operaciones HTTP hacia la base reducidas 86,8 %. Estas llamadas miden API, no 25 recorridos visuales completos. La prueba de navegación separada incluye el coste de los documentos y la API.

| Rol | CPU media de proceso por apertura PC / móvil en ms | Suma de las 12 aperturas | Máx. observado de transferencia inicial |
|---|---:|---:|---:|
| Docente | 3,906 / 15,625 | 156,250 ms | 45.777 B |
| Estudiante | 7,813 / 7,813 | 109,375 ms | 43.478 B |
| Administración | 15,625 / 11,719 | 156,250 ms | 39.811 B |

La medición local acumula CPU de todo el proceso workerd durante documento y API con resolución de 15,625 ms. Los ceros no implican ausencia de trabajo. No se puede traducir a CPU facturable por ruta ni certificar los umbrales 3 / 5 / 8 / 10 ms. El bloque diferido de cuenta y sesión mide 242.373 B sin comprimir y no forma parte de la apertura inicial. El archivo del Worker ligero de prueba mide 120.256 B sin comprimir. No es la suma de todo el Worker heredado.

La referencia remota 853ce06f dio 1,376 ms de media y 2,282 ms p95 y máximo adaptativo del lote simulado de 25. La solicitud aislada de 8,822 ms fue primera en su instancia, con 19,928 ms de startupCpuTime frente a 10,074 y 10,186 ms de las otras dos primeras solicitudes. Igual memoria máxima, ocho lecturas simuladas, 564 B y sin GC. Compatible con variabilidad de arranque. No prueba causalidad ni corresponde sumar la inicialización a la CPU de la solicitud. Sin nuevas pruebas de carga remotas.

## Bloqueos demostrados y continuación

La lista docente tardó 2.127 ms y la estudiantil 1.344 ms en el servidor anterior. La apertura docente llegó a 1.868 ms. La primera comprobación estudiantil falló porque el adaptador local bloqueaba la RPC de acceso. Al permitir esa lectura, el curso abrió en 2.147 ms. La aparición del encabezado de la lección en 2.146 ms coincidió con EvalError del renderer MDX y no cuenta como lección completa. También se bloquearon escrituras de seguimiento y una consulta comunitaria en el adaptador anterior. Se corrigieron el montaje de MDX para la vista privada y el acceso comunitario desactivado. La prueba aislada verificó cero renderizados de contenido durante SSR privado, SSR ordinario conservado e hidratación correcta. Las rutas del paquete anterior aún no incorporaban ese parche.

Pruebas dirigidas con resultado satisfactorio para TypeScript de los módulos modificados, 30 pruebas unitarias en 5 archivos, 35 controles del contrato de identidad y respuesta, dos casos adicionales de suspensión y aislamiento institucional, 16 acciones en navegador, y la frontera MDX. Los tres paneles originales provinieron de la compilación anterior. El primer proceso de capturas originales finalizó con ECONNRESET después de guardar los 18 archivos y tres registros. No se considera una ejecución integral aprobada. Consultar registros/actions.json para el commit final. Los flujos actuales no se disparan al publicar esta rama de integración.

Con [Workers Free](https://developers.cloudflare.com/workers/platform/limits/), una apertura directa utiliza dos invocaciones dinámicas más el logo como [recurso estático](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). A 1.000 aperturas al día serían 2.000 invocaciones de 100.000, más las otras rutas y acciones. Los 25 DTO sumaron 16.719 B, media de 669 B. Con esa mezcla, 30.000 aperturas representarían unos 20 MB de payload del Worker hacia clientes. No es el egreso medido de Supabase. El plan [Supabase Free](https://supabase.com/pricing) incluye 5 GB de egreso. El consumo real debe incorporar Auth, consultas, archivos y descargas. Sin gasto nuevo ni prueba de margen para toda la plataforma.

**Siguiente acción** — probar el cuerpo completo de la lección en el paquete integrado actualizado y cerrar la paridad de notificaciones, avisos, sesiones largas y navegación RSC. Después medir y abordar las listas y el curso. Mantener B–E sin migración masiva. No existe rama Supabase alojada de ensayo en el proyecto consultado. Para la prueba remota se necesita un proyecto separado autorizado con datos sintéticos, permiso para instalar las dos funciones revisadas, un Worker de ensayo aislado y una aplicación Access que cubra tanto la administración como su API. No compartir claves en el chat. No utilizar los datos ni la configuración de producción.

**Reversión** — no hay despliegue que revertir. La estable aa849240 queda sin cambios y la reserva es 54b280a8 según la última evidencia. Desactivar LIGHT_ENABLED en una futura copia de prueba devuelve el control al manejador anterior. Para volver al código anterior usar b882b044 en una copia limpia. En ensayo, retirar primero hts_dashboard_snapshot(uuid,text) y luego hts_current_session() una vez desconectado el consumidor. Los scripts SQL no forman parte de las migraciones automáticas. Procedimiento técnico en lib/hts/light/check.md.

## Piloto privado desde 327b7096 · 14 de diciembre de 2026

- Verificado en remoto en modo lectura. La estable aa849240 ocupa el 100 % y el Worker técnico de ensayo comienza en 149f39f6. Se verificó la referencia de recuperación local recovery/hts-327b7096 y su paquete Git incremental sobre b882b044.
- Inventario preservado. HTS-101, HTS-201 y HTS-301 en borrador, 1.800 minutos y seis lecciones por curso. Tres exámenes de conocimientos con 54 preguntas en total y tres evaluaciones prácticas adicionales con 12. Se contaron 36 recursos en 18 lecciones, 36 objetos privados, 327 registros comerciales sin publicar, 327 rutas de imagen distintas y 327 objetos en el depósito privado.
- Implementado y probado en componente. Los 18 textos HTS existentes carecen de etiquetas de componentes y expresiones MDX. El lector privado usa Markdown y tablas GFM sin evaluar código, mantiene la frontera de hidratación y omite la compilación MDX del servidor para esta modalidad. El resto de instalaciones conserva su lector.
- En ejecución. Compilación de la candidata desde una copia aislada, pruebas de roles, catálogo y gestión académica.
- Dependencia externa. Solo hay una base de Supabase operativa, sin réplica de ensayo alojada. Se ha solicitado confirmación para el proyecto adicional cotizado a cero y una política de Access exclusiva de ensayo. No se han aplicado cambios de esquema a producción.
- GitHub. Actions habilitado y 22 flujos registrados, con cero ejecuciones en 327b7096. Ninguna regla de push coincidía con integration/hts-light-b882b044. El flujo CI solo recibe push en master.

### Continuación autorizada del 15 de diciembre

Compilación integrada local completada. En el ensayo de listas y detalle con 16 aperturas, los p75 fueron 329 y 286 ms. El piloto con siete cuentas ejercitó lectura privada por rol, notas, PDF, QR y revocación. Se corrigió la descarga docente y se probó una restricción de reemisión en SQL aislado. La réplica comercial devolvió 327 imágenes decodificables. No son mediciones remotas.

El propietario autorizó QA gratuito. Supabase volvió a cotizar cero por mes, pero rechazó crear el proyecto por el máximo de dos proyectos gratuitos activos. Ningún proyecto ha sido pausado. Continúa la integración y la protección del Worker de ensayo.

### Ensayo privado comercial y academia local

Se verificó que la cuenta propietaria coincide con una sola dirección de la política de administración. Access protege el host completo de QA con una política propia. Se verificaron 16 casos del Worker con firmas locales y 6 redirecciones de sesión nueva hacia Access en la nube. El Worker hts-academy-cpu-qa sirve la versión 4bf21b5a-2556-47de-b608-3d7db8825313 en https://hts-academy-cpu-qa.megamarket-offcial.workers.dev/es/catalogo. Incluye 327 artículos sintéticos, nueve categorías, imágenes simuladas y cotización sin envío. No hay cuentas académicas en esa versión. Para revertir usar únicamente el Worker de ensayo, versión 149f39f6-949d-4095-9157-cf41fda6325b al 100 %, conservando Access.

GitHub Actions validó 920a923a con [el flujo sin permisos de escritura](https://github.com/HIBRIDOAPK/hts-academy/actions/runs/49486720793). En el paquete local se verificaron las seis combinaciones de rol y tamaño en Chromium, con login, segunda pestaña y logout. Las lecciones mostraron el texto final y una fila de seguimiento tras recargar, pero tardaron 3.116 y 2.184 ms. Con 1, 5, 10 y 25 sesiones independientes se comprobaron respuestas completas de la API local, p75 de 105, 138, 145 y 345 ms. En 25, p95 de 403 ms y máximo de 406 ms, con una lectura por sesión. No se midieron 25 navegadores simultáneos ni CPU remota con Supabase.

Corregida después de la compilación la desactivación en HTS privado. El ensayo con cuentas controladas comprobó bloqueo de sesión y nueva invitación, preservación de otra membresía y restauración del rol. El aviso administrativo no está certificado. La navegación comercial integrada falló al restablecer la primera página. La edición comercial estática pasó la navegación local independiente.

### Ajustes de aceptación en la integración

El flujo [de e1962aa2](https://github.com/HIBRIDOAPK/hts-academy/actions/runs/49488114064) pasó. La prueba de invitación y recuperación de Supabase local rechazó la reutilización de ambos enlaces y la contraseña anterior. Se comprobó la renovación explícita y la anulación global en dos clientes. No hubo correo externo. La ruta académica heredada de HTS exige matrícula activa y curso publicado además del permiso. El control local de cuatro casos rechazó el permiso sin matrícula y el permiso vencido. Se filtran lecciones futuras antes de mostrarlas. El catálogo integrado restablece su estado al navegar a su propia portada.

### Versión privada comercial 7353310e · 15 de diciembre

La edición de prueba de [Cloudflare](https://hts-academy-cpu-qa.megamarket-offcial.workers.dev/es/catalogo) usa 7353310e-1bef-47ba-b838-d3646acfb9e7 al 100 % únicamente en hts-academy-cpu-qa. Reversión inmediata a 4bf21b5a-2556-47de-b608-3d7db8825313 en el mismo Worker, sin retirar Access. Los archivos no incorporan datos comerciales reales, acceso a bases, destinatarios ni contraseñas. Se validaron los 327 artículos sintéticos y 6.533 referencias del paquete en Chromium local (1366 y 390 px). Una prueba adicional navegó a página 2 antes de hidratar React. La sesión personal de CLI venció sin completar la verificación de propietario. El control de acceso de una sesión nueva no mide CPU ni demuestra la navegación autenticada.

La compilación integrada local con las correcciones de membresía y acceso directo terminó. [GitHub verificó d450ef02](https://github.com/HIBRIDOAPK/hts-academy/actions/runs/49488819497). En PC el alumno llegó al final del contenido en 2.852 ms. Completar, avanzar y ver el texto de la segunda lección tomó 657 ms. El avance del 50 % persistió, con una sola marca. El catálogo integrado pasó las comprobaciones de escritorio y móvil después de la hidratación. En 4G emulado se midieron 1.292 ms a primera imagen y 1.871 ms al control de búsqueda, 55 ms a sugerencias, 404 ms a ficha y 290 ms a comparación. La mejora posterior para navegación antes de hidratación se comprobó en la edición estática. No se recompiló de nuevo el aula por ese cambio.

Pendiente para piloto completo. Se requiere una plaza efectiva de Supabase o un proyecto vacío dedicado a QA bajo control del propietario. No usar otro proyecto ni pausar HTS. No se han creado cuentas de prueba remotas ni comprobado correo externo. Las siete cuentas temporales del ensayo académico se limpiaron. Se mantienen sin certificar los recorridos remotos, CPU de solicitudes, tiempos de lección, renovación natural larga y avisos. El tiempo de arranque del Worker no representa la CPU por solicitud.

### Corte de entrega privada

Código b9f04457. [Regresiones dirigidas, TypeScript global y entradas aprobados](https://github.com/HIBRIDOAPK/hts-academy/actions/runs/49489786603). Ver [resumen de evidencias](docs/hts-academy/qa-privada-2026-12-15.json). La última revisión documental no dispara el flujo. Seis solicitudes sin sesión en la versión 7353310e fueron dirigidas a Access, incluida la API de administración. Los archivos de la edición comercial no dependen del equipo local. La ejecución local de cinco vistas se cerró manualmente una vez guardados los resultados y retirado el navegador, por lo que se cuentan sus comprobaciones individuales. La prueba posterior de progreso terminó sin incidencias. Veredicto C, funcional con limitaciones. Sin autorización de lanzamiento y sin acceso de estudiantes reales.
