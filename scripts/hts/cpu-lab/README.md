# HTS Academy · Evidencia de CPU del 14 de diciembre de 2026

**Decisión de aceptación — mantener la estable.** La lectura docente ligera es viable en la simulación. Sigue sin demostrarse el presupuesto completo con Supabase alojado. No hay migración de tráfico, cambios de base de datos alojada, alta de servicios ni coste adicional.

## Trazabilidad

Rama `experiment/hts-cpu-eb11e840` desde `eb11e840d126f3fc19b88df246e4c3cd37aea036`. El checkpoint `3181dc56` conserva el HTML y la API recuperados. La conciliación inicial es `9f32a0a9`, el módulo docente `115f1ad9`, la vista estudiantil `29c52e27`, los eventos archivados y el menú `dd95688b`, el ajuste de lecturas estudiantiles `8cd90f02` y los indicadores administrativos `1d7aa417`. Los cambios están en scripts/hts/cpu-lab. No hay rutas de producción conectadas.

La serie remota corresponde al prototipo docente recuperado, versión QA `853ce06f-2658-4edc-9faf-088c74caa461`. Los módulos separados se midieron después en local. No se atribuye la CPU de la versión QA al código posterior.

## Cobertura recuperada

Ventana UTC del día 14 entre 22:08:15 y 22:11:20, Worker hts-academy-cpu-qa. Se cotejaron versión, identificador CF-Ray sin sufijo de ubicación, hora y estado. Se preservaron los porcentajes de cobertura originales. No se volvieron a enviar solicitudes de carga.

| Fuente | Total | API docente | Lote de 25 | Resolución |
|---|---:|---:|---:|---|
| Cliente | 48 | 46 | 25 | Tiempo de respuesta en ms y validación del contenido |
| Tail en vivo | 32 | 30 | 11 | CPU en ms enteros |
| Eventos archivados de Workers | 48 | 46 | 25 | CPU en ms enteros |
| GraphQL adaptativo | 48 | 46 | 25 | Estadísticas agregadas en µs convertidas a ms |

Los 32 eventos coincidentes tienen la misma CPU, duración y resultado. Los archivos aportaron dos solicitudes aisladas y 14 del último lote. Se recuperaron por identificador, sin interpolación. En el lote final, 11/25 equivale al 44 % y 14/25 al 56 %. Un cero en los registros enteros tiene resolución insuficiente para afirmar consumo nulo.

| CPU del lote de 25 en ms | Mín. | Media | p50 | p75 | p95 | Máx. | Suma |
|---|---:|---:|---:|---:|---:|---:|---:|
| Tail, 11 | 0 | 0,909 | 1 | 1 | 2 | 2 | 10 |
| Eventos adicionales, 14 | 0 | 0,929 | 1 | 1 | 2 | 2 | 13 |
| Archivo individual, 25 | 0 | 0,920 | 1 | 1 | 2 | 2 | 23 |
| GraphQL adaptativo, 25 | 0,690 | 1,376 | 1,283 | 1,818 | 2,282 | 2,282 | 34,394 |

GraphQL reportó sampleInterval medio 1,786 para 25 y 1,25 para 10. La media procede de sum.cpuTimeUs / sum.requests. El muestreo y la precisión difieren. Ningún percentil, extremo ni suma adaptativa completa o sustituye un evento individual. La suma por lote incluye varios usuarios. Los percentiles propios se calcularon por rango más próximo. En contraste.json, missing significa ausencia en Tail.

## Rendimiento remoto de lectura docente

| Solicitudes validadas | CPU GraphQL media | p50 | p75 | p95 | Máx. | Respuesta cliente p50 / p95 | Errores |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 primera | 4,230 | 4,230 | 4,230 | 4,230 | 4,230 | 523 / 523 | 0 |
| 1 aislada | 8,822 | 8,822 | 8,822 | 8,822 | 8,822 | 380 / 380 | 0 |
| 1 aislada | 3,783 | 3,783 | 3,783 | 3,783 | 3,783 | 348 / 348 | 0 |
| 3/3 | 2,434 | 1,987 | 3,439 | 3,439 | 3,439 | 319 / 369 | 0 |
| 5/5 | 1,870 | 1,865 | 2,471 | 2,753 | 2,753 | 376 / 392 | 0 |
| 10/10 | 1,471 | 1,292 | 1,594 | 1,922 | 1,922 | 360 / 402 | 0 |
| 25/25 | 1,376 | 1,283 | 1,818 | 2,282 | 2,282 | 452 / 523 | 0 |
| API total, 46 | 1,795 | 1,507 | 1,922 | 3,783 | 8,822 | 429 / 523 | 0 |

Unidades en ms. La suma de API de 82,591 ms resta los dos controles del total adaptativo. Sus extremos proceden de los grupos. En 25, la respuesta media fue 463,32 ms, entre 424 y 527 ms. Cinco respuestas superaron 500 ms antes de pintar el panel. Las 48 solicitudes terminaron con HTTP 200 y outcome ok. No aparecieron exceededResources, 1102, 500 ni 503. La validación docente comprobó identidad propia, rol, curso, cinco actividades, entregas, ocho lecturas y no-store.

Se usaron 25 identidades sintéticas reutilizadas en los grupos, con inicio de sesión local y acreditación temporal firmada para QA. El transporte remoto simuló las respuestas de Auth y PostgREST, con cero subsolicitudes externas en las 46 API. No se midieron 25 navegadores conectados a Supabase alojado.

La interfaz de 8.210 bytes consumió 0,576 ms y el control mínimo 0,548 ms. La API de 3,783 ms y la interfaz siguiente en la misma instancia suman 4,359 ms en dos llamadas separadas y en orden inverso a una navegación. **CPU remota del recorrido integrado sin determinar.** El identificador de instancia no demuestra un arranque en frío de V8.

## Causa y alcance

El grafo estático de vinext incluyó 82 módulos y 3.250.012 bytes. Importarlo costó 171,875, 156,250 y 156,250 ms en tres procesos locales nuevos. En la serie de comparación, el SSR completo promedió 137,5 ms tras el arranque. Con respuestas reproducidas, la media fue 109,375 ms con adaptador y 115,625 sin él. Retirarlo no resuelve el coste. Los perfiles muestran carga de módulos, renderizado React y serialización. No permiten repartir retroactivamente la CPU de una solicitud en porcentajes exactos.

La solicitud anterior de QA de la versión 9400f554, código 97150ee7, registró 323,783 ms de CPU, 1.601 ms de respuesta y 216.549 bytes. La primera API ligera registró 4,230 ms, 523 ms y 564 bytes. Son observaciones de dos transportes y formatos distintos. La respuesta real local de la API ocupó 602 bytes.

## Navegación y coste por recorrido

Comparación recuperada en Chromium con Supabase local y tres contextos nuevos por celda. Mediana hasta contenido utilizable con sesión iniciada. La vista móvil emuló 390 px, latencia de 75 ms y descarga de 1,5 MB/s.

| Vista docente | SSR | Prototipo | Peticiones | Bytes medianos | Lecturas |
|---|---:|---:|---|---|---|
| 1366 px | 1.277 ms | 189 ms | 158 → 2 | 3.388.220 → 9.333 | 8 → 8 |
| 390 px | 3.789 ms | 316 ms | 158 → 2 | 3.014.223 → 9.333 | 8 → 8 |

Las mediciones siguientes son un recorrido adicional por vista para los módulos aislados, tras verificar el contenido y esperar dos cuadros. No son medianas ni una repetición de la serie anterior. Cada par expresa PC / móvil en ms, salvo las lecturas.

| Ruta local | Apertura | API | Auth | Rol | Lecturas totales | CPU proceso workerd | Tareas del navegador |
|---|---|---|---|---|---:|---|---|
| /api/hts/teacher-summary | 261 / 335 | 134 / 145 | 23 / 22 | 12 / 17 | 8 | 46,875 / 15,625 | 155,2 / 178,0 |
| /api/hts/student-summary | 362 / 291 | 222 / 135 | 21 / 14 | 11 / 11 | 10 | 15,625 / 15,625 | 158,4 / 98,0 |
| /api/hts/admin-summary | 236 / 353 | 145 / 175 | 21 / 28 | 12 / 37 | 7 | 15,625 / 31,250 | 155,8 / 137,4 |

El documento estático se sirvió en loopback. La CPU corresponde al proceso workerd completo dentro de la ventana, con emulación y resolución de 15,625 ms. No es CPU facturable. Auth y rol son duraciones de red local dentro de la API. No se suman tiempos superpuestos, CPU del servidor y duración de tareas de Chromium. Los archivos *-module.json detallan cada lectura, script, estilos y disposición. La autenticación por contraseña precedió a la medición. Cada apertura volvió a validar el usuario y su pertenencia.

En estudiante, reutilizar el nombre devuelto por Auth redujo de 11 a 10 las lecturas. Antes se observaron 304 / 322 ms y después 362 / 291 ms. También cambió el progreso del caso de prueba. No se acredita mejora de velocidad en PC con esta muestra. Los clics automatizados de los tres roles duraron entre 87 y 109 ms en la última serie. Con datos simulados y sin red, las 24 alternancias del menú docente y estudiantil tardaron 15–34 ms desde el evento hasta dos cuadros con visibilidad verificada. No mide el panel completo ni un dispositivo físico.

## Equivalencia y barreras de aceptación

- Docente, ocho comprobaciones locales nuevas. Perfil, asignación activa, lecciones, matrículas, entregas, actividad, dos vistas y retirada de acceso con la misma cookie. Ocho casos previos incluyen identidad inválida, rol estudiantil, suplantación, solicitud cruzada y revocación de membresía. Las lecturas privilegiadas permanecen en el servidor tras verificación de identidad y ámbito institucional.
- Estudiante, ocho comprobaciones. Curso publicado autorizado, cuentas separadas, progreso inicial y parcial, nombre, ausencia de calificaciones de terceros, dos vistas y vencimiento pese a matrícula vigente. Se reutilizan las reglas de acceso y las consultas se ejecutan con el JWT del estudiante y RLS.
- Administración, nueve comprobaciones. Coincidencia de los cinco conteos con loadQuickDashboardCounts, dos denegaciones y dos vistas. El código exige loopback para la aplicación y la base de datos. No reemplaza Cloudflare Access. Las consultas se ejecutan con el usuario.
- Las vistas comparten una plantilla estática y solo incorporan el código del rol elegido. El HTML docente coincide con el checkpoint al normalizar finales de línea. Las capturas muestran diferencias frente al panel SSR, incluidas la cabecera y la navegación. Cuenta, avisos, guía, persistencia de preferencias, renovación de sesión y acciones académicas siguen dependiendo de la aplicación original. Los enlaces no acreditan esas operaciones. Las vistas experimentales no sustituyen aún los paneles completos.
- Se detuvo la extensión antes de las listas y la apertura de cursos. Siguen pendientes lecciones, materiales, matrículas, evaluaciones, calificaciones, certificados, reportes, administración comercial y rutas comerciales dinámicas. Sin CPU nueva ni verificación de los objetivos de 600 y 700 ms para cursos y lecciones. Se conservaron las rutas comerciales estáticas.

## Decisión, recuperación y reproducción

[Cloudflare Workers Free](https://developers.cloudflare.com/workers/platform/limits/) permite 10 ms de CPU por petición HTTP. La serie docente simulada entra en ese límite con un máximo observado de 8,822 ms que supera el objetivo interno de 8 ms. No existe una rama alojada de pruebas en el proyecto HTS consultado. Queda pendiente una navegación autorizada con Supabase alojado aislado, las funciones completas y el control administrativo real antes de ampliar o promover. No usar producción para la carga.

La versión estable aa849240-6d89-48a1-80d0-2ada8fa2596d quedó al 100 % y la reserva 54b280a8 al 0 % en la evidencia de reversión. QA ya volvió a 149f39f6 al 100 % mediante el despliegue 438fdbfd-19e6-42cc-abcd-523ada867103. La intervención actual solo consultó registros remotos. Para revertir el código experimental basta con dejar la rama fuera de integración y volver a la base eb11e840 en una copia limpia. Para recuperar el prototipo exacto usar 3181dc56. No resetear el directorio de trabajo ni tocar los datos.

Para verificar el paquete sin red, desde su raíz ejecutar `node codigo/contrast.mjs registros` y contrastar con contraste.json. El script comprueba cobertura y correspondencias. registros conserva los eventos filtrados, las consultas agregadas, las capturas y las pruebas locales. perfiles contiene los perfiles V8 y gráficos SVG. pruebas conserva los guiones históricos como referencia, sin credenciales. No ejecutarlos contra el servicio activo. El laboratorio local se detuvo conservando su estado.
