# HTS Academy · Integración ligera

Rama `integration/hts-light-b882b044` creada desde `b882b0448727dfdae89afece6c851606c5c9b006`. Recuperación del prototipo en `3181dc56`. Para conocer el commit exacto que contiene este estado usar `git log -1 --format=%H -- ESTADO_CPU.md`.

Etapa A abierta. El ZIP previo coincide con SHA-256 `32097f30b27c401ec6778f8af5671648461095fbd8ff8b4cffa3a7e0f58bcc56`. La referencia permanece en scripts/hts/cpu-lab/README.md. No hay cambio de tráfico ni despliegue. Producción aa849240, reserva 54b280a8.

Pendiente separar los tres paneles de los adaptadores, validar identidad y funciones, comparar seis anchos, medir y decidir si avanzar a cursos. Bloqueada la prueba remota integrada hasta disponer de un Supabase de ensayo aislado y un host QA con Access administrativo. No usar datos de producción. Etapas B–E pendientes.


## Control de identidad · Etapa A

Desde 40c10b54 se separaron las tres API en lib/hts/light. Los adaptadores están en scripts/hts/light-tests. La función de sesión se aplicó exclusivamente al contenedor local. No se utiliza service_role en la aplicación ligera. Pruebas locales con Auth, PostgreSQL y workerd, 10 docente, 10 estudiante y 15 administración. Incluyen renovación y denegación de ambas cookies tras cierre. La firma de Access se prueba con un emisor sintético separado.

La petición de 8,822 ms fue la primera en una instancia con 19,928 ms de inicialización. Las otras dos presentaron 10,074 y 10,186 ms. En las tres se observaron 564 bytes, cero recolecciones completas y el mismo uso de memoria máximo. Correlación de arranque, causalidad sin confirmar. Próximo paso, interfaz, navegación y comparación por ancho.


## Paneles integrables · Etapa A, revisión 2

Base de identidad 16528faa. La plantilla y el código por rol ya no importan el laboratorio. Se comparte el menú con la barra original. Worker listo para conectar detrás de la bandera. El paquete de sesión se solicita al ejecutar funciones que lo necesitan. Se corrigió el cierre del menú en móvil. Las 36 aperturas locales verificaron datos visibles y menú con JWT de Supabase local. Perfil, tema, avisos y cierre de sesión probados por rol. Guía y persistencia de lista probadas en estudiante y docente. Capturas originales y candidatas a 360, 390, 430, 768, 1366 y 1920 px. Los datos y credenciales de prueba permanecen fuera del código distribuible.

Pendientes revisar las diferencias de las capturas, validar integración con el manejador de respaldo, paridad completa y aceptación remota. La migración de rutas posteriores depende de estas comprobaciones. No promover.


## Integración de ensayo · Etapa A, revisión 3

Sobre 7c9ba432. Adaptador opcional scripts/hts/light-entry.mjs y preparación de entorno QA deshabilitada de origen. Comparación con el manejador anterior en local, 12 transiciones. En la prueba inicial falló la apertura de curso del estudiante porque el adaptador de pruebas bloqueaba has_course_access. Se autorizó únicamente esa lectura de curso y la comprobación corregida llegó al curso en 2147 ms. La lista docente tardó 2127 ms y la de estudiantes 1344 ms. Los recorridos heredados superan ampliamente los objetivos. La lección produjo EvalError en el SSR de MDX del paquete anterior. Siguiente paso guardar la corrección puntual probada y ejecutar controles de consolidación.


## Corrección de compatibilidad MDX

Base d47c1562. Solo para la vista estudiantil de HTS privado se difiere el renderizador existente de MDX hasta la hidratación. Se conserva el renderizado de las otras instituciones y el compilador original. La discusión comunitaria deshabilitada deja de consultarse en esta vista. Prueba aislada de React y Chromium superada. No se validó aún el cuerpo completo de la lección en una compilación integrada. No considerar el tiempo del encabezado como tiempo de apertura.


## Carga progresiva local

Base d798ddb7. Primer recorrido integrado de API con usuarios sintéticos distintos en Supabase local y firma Access de ensayo. En 1, 5, 10 y 25 los p75 fueron 334, 332, 452 y 969 ms. Los 25 usuarios recibieron respuestas completas, pero necesitaron 190 peticiones a PostgREST. Suspensión y sesión de otra institución rechazadas. Siguiente ajuste, consolidar lecturas sin privilegios adicionales. Evidencias previas en registros/pre-rpc.


## Una lectura por panel · Etapa A

Desde 753ff976 se consolidaron las lecturas en public.hts_dashboard_snapshot mediante SECURITY INVOKER y RLS. Se usa has_course_access para los cursos estudiantiles. La función se instaló solo en Supabase local. Se repitieron los controles del contrato modificado. Pasaron las 35 pruebas de identidad, suspensión, doble pertenencia, 36 aperturas visibles y 16 comprobaciones de interacción. Los 18 pares de capturas mantuvieron todos los destinos registrados de navegación del panel original.

API local con 25 cuentas distintas, 190 a 25 peticiones a PostgREST, p75 de 969 a 409 ms. Aperturas p75 PC y móvil de docente 225 y 385 ms, estudiante 231 y 416 ms, administración 201 y 313 ms. Falta acreditar CPU de esta versión y navegación con servicios alojados. No promocionar. Siguiente acción revisar resultados de consolidación y validar el paquete completo en una copia de ensayo sin producción.
