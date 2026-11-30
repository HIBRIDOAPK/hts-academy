-- Idempotent draft-only HTS-201/301 workshop supplement; preserves original lessons.
BEGIN;
DO $guard$ BEGIN
IF (SELECT count(*) FROM public.courses WHERE title IN ('HTS-201 — Instalación y configuración de sistemas CCTV','HTS-301 — Especialización, diagnóstico y mantenimiento') AND status='draft') <> 2 THEN RAISE EXCEPTION 'Expected two draft courses'; END IF;
IF (SELECT count(*) FROM public.lessons l JOIN public.courses c ON c.course_id=l.course_id WHERE c.title IN ('HTS-201 — Instalación y configuración de sistemas CCTV','HTS-301 — Especialización, diagnóstico y mantenimiento') AND l.status='draft' AND l.sequence BETWEEN 1 AND 6) <> 12 THEN RAISE EXCEPTION 'Expected twelve draft lessons'; END IF;
END $guard$;
WITH extra(code,sequence,body) AS (VALUES ('201',1,$hts$### Taller complementario HTS — borrador docente

**Levantamiento técnico.** En un local ficticio de 12 × 20 m, identifica accesos, caja, almacén y zonas de circulación. Registra objetivo de observación, luz diurna/nocturna, obstáculos, altura disponible, ruta de cable y autorización de instalación. Dibuja dos alternativas, calcula longitudes por ruta y añade una reserva documentada. Evita captar espacios privados o ajenos. Entrega plano, inventario, matriz de necesidades y conformidad del responsable. Criterios: cobertura justificada, compatibilidad y privacidad; no aceptar un plano sin medidas.$hts$),
('201',2,$hts$### Taller complementario HTS — borrador docente

**Instalación de banco y control de calidad.** Trabaja en un banco de baja tensión desenergizado y supervisado. Identifica el cable, tipo de conector y especificaciones del fabricante. Prepara dos terminaciones, comprueba continuidad y mapa de pares con un comprobador y etiqueta ambos extremos. Registra ruta, fijación, protección, radio de curvatura según fabricante y separación de circuitos eléctricos. No realices trabajos en altura o instalaciones de red eléctrica sin personal competente. Entrega fotografías del banco, tabla de mediciones y lista de verificación; corrige cualquier conexión defectuosa antes de energizar.$hts$),
('201',3,$hts$### Taller complementario HTS — borrador docente

**Puesta en marcha documentada.** Antes de conectar, coteja resolución, tecnología, canales, firmware y almacenamiento compatibles. En un DVR/NVR de laboratorio configura hora y zona horaria, inicializa únicamente un disco de prueba autorizado (advertencia: puede borrar datos), cambia las credenciales iniciales y añade cámaras compatibles. Registra la configuración sin contraseñas. Prueba vista en vivo, grabación, búsqueda y exportación de un clip sintético. Criterio de aceptación: cada canal previsto debe verse y reproducirse, con fecha y hora coherentes.$hts$),
('201',4,$hts$### Taller complementario HTS — borrador docente

**Configuración y dimensionamiento.** En red aislada utiliza un plan 192.168.60.0/24: grabador .10 y cuatro cámaras .21–.24, si es compatible con el equipo. Cuatro flujos de 3 Mb/s suman 12 Mb/s nominales; revisa capacidad entrante y reserva. A tasa constante, 12 × 10,8 = 129,6 GB decimales/día; siete días, 907,2 GB antes de reserva. Verifica presupuesto PoE, máscara, ausencia de IP duplicadas y reproducción. Mide el consumo real durante una prueba y contrástalo con los cálculos. Entrega tabla de direcciones, bitácora y evidencia.$hts$),
('201',5,$hts$### Taller complementario HTS — borrador docente

**Acceso remoto seguro.** En un entorno autorizado, inventaría cuentas y asigna privilegios mínimos para operador y administrador. Revisa opciones de acceso remoto del fabricante, MFA cuando esté disponible, actualizaciones y canales cifrados; evita exponer puertos directamente a Internet. Utiliza exclusivamente cuentas de laboratorio. Antes de actualizar, verifica versión/modelo, procedencia oficial, notas y procedimiento de recuperación. Prueba acceso permitido y denegado; revoca una cuenta sintética y confirma el resultado. Entrega matriz de permisos, registro de cambio y plan de retorno sin secretos.$hts$),
('201',6,$hts$### Taller complementario HTS — borrador docente

**Acta de puesta en servicio.** Construye un sistema de prueba de dos a cuatro canales según disponibilidad. Presenta plan, lista de materiales, montaje, direccionamiento, grabación, reproducción, privacidad y bitácora. Ejecuta pruebas por canal, desconexión controlada de un cable y recuperación, con supervisor. Rubrica propuesta: montaje seguro 25 %, configuración 25 %, pruebas documentadas 30 %, entrega y privacidad 20 %. Registra resultados observados, no supuestos. Los fallos de seguridad o incompatibilidad deben corregirse antes de aceptar el sistema.$hts$),
('301',1,$hts$### Taller complementario HTS — borrador docente

**Diagnóstico metódico de video.** Simula un fallo de conexión en un banco autorizado. Define el síntoma, identifica si afecta un canal o todos, revisa alimentación nominal y conexiones sin manipular tensión de red, prueba con componentes compatibles conocidos y cambia una sola variable por vez. No sustituyas equipos por intuición. Registra hipótesis, medición, resultado y acción. Contrasta fallo de alimentación, cable y configuración. Criterio: localizar causa reproducible y verificar recuperación con grabación de prueba.$hts$),
('301',2,$hts$### Taller complementario HTS — borrador docente

**Diagnóstico de conectividad.** En red aislada documenta topología, IP, máscara, puerto y velocidad negociada. Comprueba enlace físico y, cuando esté permitido, conectividad con ping a equipos propios; una ausencia de respuesta no demuestra por sí sola pérdida de conexión. Mide latencia y pérdida de paquetes con una muestra de prueba y contrasta tráfico del grabador. Simula una máscara errónea, restaura la configuración y verifica recuperación. Entrega tabla antes/después y árbol de diagnóstico; no escanear redes ajenas.$hts$),
('301',3,$hts$### Taller complementario HTS — borrador docente

**Calidad y retención real.** Compara escenas de prueba con luz variable, movimiento y compresión. Anota resolución, tasa de bits, frecuencia de cuadros y resultado visual; modifica un ajuste por vez. Por ejemplo, seis cámaras a 2,5 Mb/s consumen 162 GB decimales/día a tasa constante y 2.268 GB en 14 días. Verifica capacidad utilizable y margen, estado de disco y grabación efectiva; no formatear datos reales. Entrega comparativo, estimación y medición de un intervalo conocido.$hts$),
('301',4,$hts$### Taller complementario HTS — borrador docente

**Mantenimiento y recuperación.** Prepara un calendario de inspección según condiciones ambientales y recomendaciones del fabricante. Revisa fijación, limpieza segura, ventilación, almacenamiento, hora, eventos y estado de equipos. Exporta una configuración de laboratorio por método autorizado, protege el archivo y prueba restauración solo en un equipo de prueba compatible. Antes de actualizar, registra versión, notas, respaldo y plan de recuperación. Entrega checklist, frecuencia justificada, evidencias y registro de incidencias.$hts$),
('301',5,$hts$### Taller complementario HTS — borrador docente

**Segmentación y control de accesos.** Diseña una red de laboratorio con segmentos de cámaras, grabador y administración separados según las capacidades del equipo. Define una matriz origen–destino–servicio–permitido/denegado, con denegación por defecto y excepciones necesarias documentadas. Usa roles diferenciados, credenciales únicas y registro de cambios. Comprueba que un operador autorizado accede a las funciones necesarias y un usuario sin permiso no puede administrar. No publicar servicios a Internet. Entrega topología lógica y resultados de pruebas autorizadas.$hts$),
('301',6,$hts$### Taller complementario HTS — borrador docente

**Proyecto de diagnóstico y entrega.** Recibe un escenario sintético con pérdida intermitente de video y retención insuficiente. Documenta estado inicial, prioridades de seguridad, hipótesis, cálculos, pruebas, corrección y estado final. Incluye inventario, plan preventivo y acta de entrega con limitaciones pendientes. Rúbrica propuesta: diagnóstico basado en evidencias 35 %, corrección y verificación 30 %, seguridad 20 %, documentación 15 %. No certificar que un equipo funciona sin evidencias de prueba; escalar los riesgos eléctricos a personal competente.$hts$))
UPDATE public.lessons l SET content=coalesce(l.content,'') || E'\n\n' || extra.body,updated_at=now()
FROM extra,public.courses c WHERE l.course_id=c.course_id AND split_part(c.title,' — ',1)='HTS-'||extra.code AND c.title IN ('HTS-201 — Instalación y configuración de sistemas CCTV','HTS-301 — Especialización, diagnóstico y mantenimiento') AND c.status='draft' AND l.status='draft' AND l.sequence=extra.sequence AND strpos(coalesce(l.content,''),'### Taller complementario HTS — borrador docente')=0;
COMMIT;
