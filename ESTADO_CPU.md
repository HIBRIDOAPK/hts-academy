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
