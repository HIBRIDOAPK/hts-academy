-- HTS-101: append workshop material to existing unpublished lessons. Idempotent; no exam or publication changes.
BEGIN;
DO $guard$ BEGIN
IF (SELECT count(*) FROM public.courses WHERE title='HTS-101 — Fundamentos de CCTV y redes' AND status='draft') <> 1 THEN RAISE EXCEPTION 'Expected exactly one draft HTS-101'; END IF;
IF (SELECT count(*) FROM public.lessons l JOIN public.courses c ON c.course_id=l.course_id WHERE c.title='HTS-101 — Fundamentos de CCTV y redes' AND l.status='draft' AND l.sequence BETWEEN 1 AND 6) <> 6 THEN RAISE EXCEPTION 'Expected six draft units'; END IF;
END $guard$;
WITH extra(sequence,body) AS (VALUES (1, $hts$### Taller complementario HTS-101 (borrador docente)

**Caso:** una tienda ficticia de 8 × 12 m tiene acceso principal, caja, pasillo y almacén. Define qué evento debe observarse en cada zona. Excluye baños, vestuarios y espacios ajenos; evita captar conversaciones innecesarias. Dibuja el campo de visión y documenta alternativas de ubicación menos intrusivas.

**Actividad:** dedica 30 minutos a comparar dos diseños, 45 minutos a construir una matriz zona–objetivo–riesgo–control y 30 minutos a defenderla. Establece responsables de acceso, conservación y eliminación de imágenes. Los plazos deben justificarse y revisarse conforme a la normativa aplicable, no asumirse como universales.

**Autoevaluación:** ¿qué diferencia existe entre observar y reconocer? ¿por qué debe limitarse la captura? ¿cómo se documentaría una solicitud autorizada de acceso a grabaciones? Entrega una matriz con al menos cuatro zonas y una justificación por cada cámara.$hts$),
(2, $hts$### Taller complementario HTS-101 (borrador docente)

**Caso:** comparar dos cámaras compatibles para un acceso de 4 m y un almacén de 12 m de ancho. Si una imagen de 1920 píxeles cubre 8 m de ancho en el plano del objeto, la densidad teórica es 240 px/m. Es una estimación geométrica, no una garantía de identificación; revisa enfoque, compresión, movimiento, luz y perspectiva.

**Actividad:** crea una tabla con tecnología, resolución, lente, iluminación, ancho de escena, distancia, compatibilidad y evidencia obtenida. Evalúa la misma carta de detalle en dos posiciones y con dos condiciones de iluminación. Ajusta solamente parámetros permitidos en los equipos de laboratorio.

**Autoevaluación:** distingue resolución de detalle útil; explica por qué un alcance IR nominal no garantiza identificación; compara las ventajas y limitaciones de IP y analógico para un caso concreto. Entrega capturas de objetos de prueba, tabla y recomendación justificada.$hts$),
(3, $hts$### Taller complementario HTS-101 (borrador docente)

**Cálculo guiado:** para una tasa constante, GB decimales por día = cámaras × tasa en Mb/s × 10,8. Cuatro cámaras a 2 Mb/s requieren 86,4 GB/día; siete días requieren 604,8 GB; con reserva adicional de 20 %, 725,76 GB. No confundir GB con GiB. La grabación por eventos o tasa variable exige medición real.

**Actividad:** calcula para cuatro cámaras a 1,5 y 4 Mb/s durante 7 y 15 días. Comprueba capacidad utilizable, compatibilidad de discos, límites del grabador y ancho de banda. Reproduce un clip de prueba y registra hora, cámara y duración; compara volumen observado con estimación.

**Autoevaluación:** ¿qué cambia al duplicar la tasa de bits? ¿cómo inciden el audio y la actividad? ¿qué diferencia hay entre capacidad nominal y utilizable? Entrega hoja de cálculo con supuestos, reserva y prueba de reproducción.$hts$),
(4, $hts$### Taller complementario HTS-101 (borrador docente)

**Caso:** un switch alimenta cuatro cámaras con consumo máximo declarado de 8 W cada una. La suma es 32 W; con margen orientativo de 25 %, 40 W de presupuesto disponible. Comprueba estándar PoE, límite por puerto, consumo máximo del fabricante y condiciones de arranque. No conectar fuentes de tensión o polaridad desconocidas.

**Actividad:** identifica coaxial, par trenzado, balun y conectores; diferencia transporte analógico de Ethernet. Prueba el mapa de pares de un cable desconectado, registra resultado y corrige defectos antes de conectar. Usa componentes certificados y trabaja únicamente en banco de baja tensión bajo supervisión.

**Autoevaluación:** explica por qué un balun no convierte automáticamente un enlace en Ethernet; diferencia potencia por puerto y presupuesto total; describe las verificaciones previas a energizar. Entrega inventario de materiales, mapa de pares y cálculo de potencia.$hts$),
(5, $hts$### Taller complementario HTS-101 (borrador docente)

**Caso:** red de laboratorio aislada 192.168.50.0/24, equipo de prueba .10 y cámaras .21 y .22; máscara 255.255.255.0. No se requiere puerta de enlace para comunicación dentro de esta red aislada. Reserva direcciones y evita conflictos con redes existentes; no expongas interfaces administrativas.

**Actividad:** dibuja la topología, completa inventario IP/MAC/puerto y verifica enlace y conectividad. Si falla, comprueba primero alimentación, cable, puerto, dirección y máscara. Simula una máscara incorrecta en un entorno autorizado, documenta el síntoma y restaura la configuración.

**Autoevaluación:** diferencia switch y router; explica función de DHCP y puerta de enlace; identifica efectos de IP duplicada. Entrega diagrama y bitácora de diagnóstico sin credenciales ni datos personales.$hts$),
(6, $hts$### Taller complementario HTS-101 (borrador docente)

**Proyecto:** diseña dos alternativas de videovigilancia para un almacén ficticio de cuatro zonas. Cada alternativa debe incluir cámaras compatibles, grabador, almacenamiento, cableado, alimentación, red cuando corresponda, criterios de privacidad y plan de pruebas. No inventes precios: registra cotizaciones fechadas o deja valores pendientes.

**Entregables:** memoria técnica, plano anotado, diagrama de bloques, lista de materiales, cálculos de almacenamiento y energía, matriz de riesgos y acta de aceptación. Contrasta ventajas, limitaciones y costo total de las alternativas. Verifica en laboratorio las funciones disponibles con equipos autorizados.

**Rúbrica del proyecto:** justificación técnica 30 %, seguridad y orden 30 %, comprobaciones documentadas 30 %, claridad del informe 10 %. La evaluación integradora existente no se altera; el docente debe revisar los criterios de aprobación antes de publicar.$hts$))
UPDATE public.lessons l SET content=coalesce(l.content,'') || E'\n\n' || extra.body, updated_at=now()
FROM extra,public.courses c WHERE l.course_id=c.course_id AND c.title='HTS-101 — Fundamentos de CCTV y redes' AND c.status='draft' AND l.status='draft' AND l.sequence=extra.sequence AND strpos(coalesce(l.content,''),'### Taller complementario HTS-101 (borrador docente)')=0;
COMMIT;
