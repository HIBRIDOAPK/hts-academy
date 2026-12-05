# Rendimiento de HTS Academy · 5 de diciembre de 2026

La referencia de producción es la V12 `d057e373-b3d1-404b-b1b7-5b10ab909631`. La candidata de código es `da049a7a`.

## Cambios

- El login de HTS reutiliza la sesión recibida e inicia la navegación con una URL localizada. La preferencia de escuela y la renovación inmediata son innecesarias en el login de la vista privada. La comprobación de membresía, el ajuste de contexto cuando el token pertenece a otra institución y Cloudflare Access siguen en el perímetro.
- Las decisiones de rol durante el mismo render comparten la consulta de membresía activa. El avatar usa los datos de usuario ya disponibles. El menú de HTS evita montar gamificación y la campana lee el contador general sin consultar aparte el de Comunidad.
- Las vistas docentes seleccionan campos de lista. Los totales usan conteos en el servidor. El detalle evita consultar permisos de matrícula y vínculos de ejercicios cuando la lista de alumnos está vacía. La vista estudiantil evita descargar filas de finalizaciones cuando sólo muestra el total.
- Las rutas de cursos de la barra lateral se precargan al pasar el puntero o enfocarlas. Los listados de HTS omiten la precarga automática de enlaces de alta cardinalidad y usan enlaces localizados. Los recursos estáticos con nombre versionado usan la caché existente. Los renderizados privados se deduplican dentro de la solicitud.

## Línea base

Chromium en Windows, conexión desde Lima y perfil móvil simulado de 390 × 844. El tiempo visible termina cuando aparece el selector de la pantalla esperada. Las solicitudes incluyen recursos observados durante la transición y 350 ms posteriores. Los tiempos se expresan en milisegundos.

| Flujo docente | Escritorio | Móvil simulado |
| --- | ---: | ---: |
| Login hasta el panel | 6.064 | 4.448 |
| Lista de cursos | 1.393 | 1.645 |
| Detalle de un curso | 3.466 | Pendiente en la ejecución de referencia |
| Pestaña de exámenes | 136 | Pendiente en la ejecución de referencia |

Las transiciones docentes completadas conservaron el documento y devolvieron cero errores HTTP 5xx observados. El ingreso al panel de escritorio generó 120 solicitudes y la apertura del curso, 59. La prueba de carga usó usuarios virtuales con una sesión sintética docente y validó la presencia del panel en el HTML. Con cinco solicitudes simultáneas entregó cinco paneles, p95 de 2.101 ms. Con diez, entregó nueve paneles, p95 de 2.647 ms, aunque todas las respuestas fueron HTTP 200. La escalada en la versión estable se detuvo allí.

En una segunda ejecución, el estudiante de escritorio llegó al panel en 4.486 ms y a la lista de cursos en 1.424 ms. Una prueba posterior de cinco solicitudes estudiantiles simultáneas en la versión estable tuvo dos 503. Cloudflare Access solicitó su verificación para el panel administrativo.

Supabase tenía tres cursos y 18 lecciones. El plan para seis lecciones de un curso usó `idx_lessons_tenant` y ejecutó en 0,216 ms, con 10 bloques compartidos en caché. Los índices existentes cubren institución, estado de curso y asignaciones docentes. Este tamaño y este plan no justifican una migración de índices.

## Evidencia de la candidata

La candidata `9e461e22-4b96-45b5-ac94-46ea3b5b6e4e` se probó en el mismo dominio mediante selección explícita de versión. La V12 conservó el 100 % del tráfico habitual. La primera carga con Wrangler reempaquetó el JavaScript e introdujo `__name is not defined` en la hidratación. La carga validada preservó los módulos de Vinext mediante `no_bundle`, sin cambios en el código de la candidata. Cloudflare aceptó 36.702 KiB de módulos, 8.939 KiB comprimidos y 54 ms de arranque. Se deshabilitaron las URL alternativas de versión y se confirmó que una de ellas devuelve 404. El dominio principal conservó Cloudflare Access para administración.

| Flujo | V12 | Candidata |
| --- | ---: | ---: |
| Docente escritorio, login al panel | 6.064 ms | 4.532 ms |
| Docente móvil, login al panel | 4.448 ms | 3.949 ms |
| Docente escritorio, lista de cursos | 1.393 ms, 40 solicitudes | 1.930 ms, 29 solicitudes |
| Docente escritorio, detalle del curso | 3.466 ms | 2.402 ms |
| Docente escritorio, pestaña de exámenes | 136 ms, 6 solicitudes | 86 ms, 1 solicitud |
| Estudiante escritorio, login al panel | 4.486 ms | 2.953 ms |
| Estudiante escritorio, lista de cursos | 1.424 ms | 1.372 ms |
| Estudiante móvil, login al panel | Sin muestra válida | 1.934 ms |
| Estudiante móvil, lista de cursos | Sin muestra válida | 1.677 ms |

Son muestras de navegador desde la misma estación en corridas distintas. La carga inicial pública varió entre 0,8 y 1,4 s en estas muestras de la candidata. Ninguno de los cambios de pantalla completados reemplazó el documento. La lista docente móvil agotó la espera de automatización en esta ejecución. No se certificó su navegación. El login devolvió `private, no-store` y un recurso estático versionado devolvió `public, max-age=31536000, immutable`. El alta pública redirigió al login.

| Navegaciones simultáneas | Paneles completos | p95 de respuesta |
| ---: | ---: | ---: |
| 5 | 5/5 | 1.599 ms |
| 10 | 10/10 | 2.526 ms |
| 25 | 25/25 | 2.408 ms |
| 50 | 39/50 | 2.305 ms |

La prueba de concurrencia distribuyó solicitudes virtuales sobre dos sesiones sintéticas autenticadas, docente y estudiante. Mide renderizado y completitud del HTML, mientras que la prueba de navegador mide navegación visible. En la prueba de 50 hubo dos 503 y nueve respuestas 200 sin el panel esperado. El p95 de respuesta incluye esas respuestas incompletas. En una ventana mixta de 18 minutos, GraphQL de Cloudflare atribuyó 18 invocaciones `exceededResources` a la candidata. El p99 de memoria en esas invocaciones fue 76.834.040 bytes. Estos agregados incluyen más solicitudes que la prueba de carga y no separan la causa de cada 503.

Se probó un ajuste de ubicación cerca de Supabase (`aws:us-east-1`). La subida modificó la configuración de ubicación del Worker y se observaron dos comprobaciones iniciales con 503, incluida la V12. Se restauró la ubicación por defecto y se confirmó HTTP 200 en el login de V12. No se atribuye una mejora a la ubicación regional.

La comprobación final de una sola solicitud a la candidata recibió 503 con código 1102. La misma ruta en V12 entregó el formulario completo con HTTP 200 en 651 ms. Se retiró la candidata del despliegue activo y se conservó su versión en el historial de Cloudflare. V12 atiende el 100 % del tráfico.

## Estado de aceptación

Compilación Cloudflare y 29 pruebas dirigidas aprobadas. Se verificó que los tres cursos siguen en borrador, las 18 lecciones y los 36 recursos siguen presentes y se eliminaron las cuentas temporales. Las pruebas positivas de matrícula y evaluaciones estudiantiles requieren un curso de prueba autorizado. La prueba del administrador sigue pendiente de una sesión de Cloudflare Access. El resultado con 50 navegaciones y la falta de comprobación administrativa impiden promover la candidata al tráfico habitual.

La medición se puede reproducir con `scripts/hts/measure-navigation.mjs` y una credencial de servicio disponible únicamente en el entorno del proceso. El ejecutor usa cuentas efímeras controladas, mide el contenido visible y permite elegir la versión con `HTS_MEASURE_VERSIONS`. La carga progresiva se activa con `HTS_MEASURE_LOAD=1` y se detiene ante errores o un p95 superior a 5 s.
