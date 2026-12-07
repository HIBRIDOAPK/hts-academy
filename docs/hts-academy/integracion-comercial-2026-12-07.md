# HTS Academy · Integración comercial y aceptación técnica

7 de diciembre de 2026 · Lima

## Catálogo comercial

- Se recuperaron 327 códigos únicos, 327 fichas y 327 imágenes originales, agrupadas en 12 categorías. La transferencia a Supabase fue comprobada con 327 filas y 327 objetos. Las imágenes optimizadas suman 1.512.464 bytes.
- La fuente fue la exportación para clientes de Canva, «Catálogo clientes reclasificado · 327 modelos · Rev. 11-11-2026». Se conservan el modelo y la marca impresos, los precios publicados en USD con IGV y las especificaciones disponibles de cada ficha. Se mantuvo «S/ consultar». Los campos de disponibilidad permanecen sin confirmar.
- El Excel de auditoría sirvió para revisar el alcance. Sus identificadores difieren de los códigos impresos. Los importes internos, costos, márgenes, precios en soles y documentos de origen quedaron fuera de la base pública y de GitHub.
- La página tiene filtros por marca, modelo, código, categoría, tecnología, características, entorno y precio. Muestra hasta 24 equipos por página. Las fichas permiten comparar hasta tres equipos y compartir su enlace. Las cotizaciones se abren en los dos números de WhatsApp autorizados, sin enviar mensajes desde la aplicación.
- Administración gestiona el catálogo desde **Sitio Web → Catálogo comercial**. Puede actualizar precios y especificaciones, reemplazar imágenes WebP y reimportar un CSV UTF-8 exportado desde Excel. La actualización usa el código del equipo y las altas nuevas quedan en borrador.
- La base de datos separa este catálogo del contenido académico. Las filas en borrador solo son visibles en administración. Las sesiones anónimas y autenticadas pueden leer las filas publicadas y carecen de permisos de escritura directa. Las acciones administrativas requieren la ruta cubierta por Cloudflare Access y una membresía activa con rol administrador.

## Infraestructura y conservación

- Cloudflare muestra **Gratuito** como plan activo. La organización de Supabase informó el plan **free**. No se contrató ningún servicio adicional.
- Supabase registró 310 migraciones. La única migración de esta intervención fue `20261207000100_hts_commercial_catalog.sql`.
- Se verificaron los tres cursos en borrador, las 18 lecciones y los 36 materiales académicos. Las pruebas de admisión utilizaron identidades sintéticas.
- Cloudflare Access conserva su política para administración y plataforma. Cubre ambas rutas en español e inglés. El login de estudiantes y docentes sigue usando Supabase y el registro público redirige al login.
- La entrega preserva los recursos inmutables de la versión inmediatamente anterior y recuperó 72 archivos originales de V12. Los archivos archivados se cotejaron por SHA-256. El recuperador excluye cookies, autorizaciones y formularios.

## Evidencia de la primera candidata

- Código `b31faf61`, versión `eb8bafb5-e97e-4180-92a6-f2a3cf6c5669`. Se probó al 0 % con selección por solicitud. La versión estable `54b280a8-ad80-4982-896e-12ceec7bdd9d` conservó el 100 %.
- En el catálogo, la búsqueda conservó el documento y tardó 617 ms en escritorio y 396 ms en móvil. Las muestras de LCP fueron 1.364 y 1.680 ms, con CLS de 0. Se verificaron paginación, orden por precio, filtros combinados, fichas, comparación y destinos de WhatsApp.
- La importación administrativa se repitió sobre un código sintético sin duplicarlo. Se confirmó la edición del modelo y el precio, y el aislamiento del borrador en Supabase REST.
- Las pestañas abiertas conservaron los formularios de admisión y activación y la sesión administrativa al cambiar de versión. La sesión estudiantil activada conservó acceso tras volver a la versión estable. Las identidades y filas sintéticas de esa prueba fueron eliminadas.
- La estable completó 41 de 41 solicitudes concurrentes, repartidas en 1, 5, 10 y 25 usuarios virtuales. Los p95 fueron 1.311, 1.707, 1.963 y 2.221 ms. La candidata se detuvo en cinco usuarios con cuatro respuestas correctas y un HTTP 503 con error 1102. Cloudflare registró `exceededResources`, 23,6 ms de CPU y 29,6 MB de memoria. La memoria observada quedó por debajo de 128 MB y el CPU superó la referencia de 10 ms del plan gratuito. No se promovió esta versión. [Límites de Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits/).
- Se retiró una excepción obsoleta del control de consultas acotadas que había reprobado la primera corrida aislada. El cambio quedó en `57d9d6e9`. La prueba enfocada del guard y del CSV aprobó 17 casos.

## Segunda candidata y decisión de aceptación

La revisión `cd40e044` reutiliza la membresía validada por el proxy dentro de la misma solicitud y evita repetir la lectura de la sesión. La vista estudiantil omite la consulta de exámenes cuando el estudiante carece de cursos autorizados. Para los demás estudiantes, utiliza la sesión autenticada, RLS y filtros de publicación. El catálogo tiene una estructura pública independiente de las funciones académicas, carga imágenes WebP de forma diferida y conserva el documento cuando se aplican filtros.

| Navegación en Chromium | Estable `54b280a8` | Candidata `2a60559f` |
|---|---:|---:|
| Panel docente en escritorio | 4.453 ms | 6.256 ms, 4.465 ms en la repetición |
| Lista docente en escritorio | 1.376 ms | 1.796 ms, 1.889 ms en la repetición |
| Pestaña de exámenes docente en escritorio | 66 ms | 72 ms |
| Panel estudiante en escritorio | 2.912 ms | 2.407 ms |
| Panel estudiante en móvil | 2.934 ms | 2.926 ms |
| Panel administración en escritorio | 3.936 ms | 3.927 ms |
| Panel administración en móvil | 5.454 ms | 3.928 ms |

El primer recorrido docente en escritorio reemplazó el documento al entrar al panel y a la lista. La repetición conservó el documento. El login docente en móvil agotó el tiempo de la prueba. Los tiempos de apertura de varios paneles siguen por encima de 2 s. Las muestras visuales de LCP y CLS corresponden al laboratorio. Queda pendiente certificar el percentil 75 de LCP, INP y CLS con una serie válida de navegación.

| Usuarios virtuales | Estable, p95 y respuestas completas | Candidata, p95 y respuestas completas |
|---:|---:|---:|
| 1 | 1.311 ms · 1/1 | 2.094 ms · 1/1 |
| 5 | 1.707 ms · 5/5 | 1.712 ms · 5/5 |
| 10 | 1.963 ms · 10/10 | 1.906 ms · 10/10 |
| 25 | 2.221 ms · 25/25 | 2.181 ms · 22/25 |

Las peticiones concurrentes utilizaron dos identidades sintéticas. Tres documentos de la candidata no llegaron al marcador del panel pese al HTTP 200. La repetición diagnóstica también se detuvo por una conexión interrumpida en el escalón de cinco usuarios. Cloudflare clasificó cinco invocaciones HTTP 503 y otras seis HTTP 200 como `exceededResources`. El p95 de CPU del grupo 503 fue de 10 ms y el p99 de memoria fue de 42,9 MB. Se mantuvo la estable al 100 % y se recuperó su asignación original de V12 al 0 %. La candidata `2a60559f-a2a2-4d31-950e-c1ab911a8c08` permanece cargada en Cloudflare sin tráfico.

- **Datos al cierre.** Los 327 equipos volvieron a borrador y conservan las 327 imágenes verificadas. Hay 327 descripciones, 110 fichas con instalación impresa, 127 con zonas recomendadas, 154 con tecnologías identificadas y 91 con características filtrables. Los campos sin evidencia quedan vacíos.
- **Seguridad comprobada.** El acceso directo a administración en español e inglés exige Cloudflare Access. Una sesión estudiantil con paso por esa capa fue rechazada por el control de rol interno. Supabase negó las escrituras directas desde una sesión anónima y una estudiantil. La edición y reimportación administrativas pasaron en la segunda candidata.
- **Sesión estudiantil.** En la estable se verificaron el acceso por correo y contraseña, la persistencia al recargar, el cierre de sesión en móvil y la recuperación mediante un enlace privado de prueba. Supabase aceptó la nueva contraseña y el navegador mostró el panel. El enlace se generó para una identidad sintética sin envío de correo y se eliminó la cuenta al concluir.
- **Presupuestos.** El Worker compiló con 37.246.703 bytes y 65 ms de arranque en la carga. GitHub controla el tamaño del Worker y sus recursos y vuelve a ejecutar las pruebas del CSV. Los cuatro trabajos de la revisión terminaron en verde. [Compilación privada](https://github.com/HIBRIDOAPK/hts-academy/actions/runs/47868034860) · [Compatibilidad](https://github.com/HIBRIDOAPK/hts-academy/actions/runs/47868034867) · [Comprobación aislada](https://github.com/HIBRIDOAPK/hts-academy/actions/runs/47868034836) · [Roles y Worker](https://github.com/HIBRIDOAPK/hts-academy/actions/runs/47868034813).
- **Estado operativo.** El [acceso académico estable](https://hts-academy-preview.megamarket-offcial.workers.dev/es/auth/login) sigue disponible. El catálogo queda preparado para una nueva aceptación con los equipos en borrador. Las capturas del catálogo, el comparador y la gestión administrativa se entregan como evidencia local.
