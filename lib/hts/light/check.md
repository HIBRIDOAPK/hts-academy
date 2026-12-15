# Integración aislada

No hay rutas públicas ni despliegue automático. Entregar el Worker únicamente mediante la entrada de integración, detrás del mismo origen privado. Configurar ORIGIN y SUPABASE_URL de ensayo de forma fija, TENANT_ID, PUBLIC_KEY publicable, ACCESS_ISSUER (origen https del equipo de Access), ACCESS_AUD (aplicación administrativa) y LIGHT_ENABLED. Proteger con la misma política de Access tanto el documento administrativo como su API. No utilizar secretos del laboratorio, nombres de host seleccionados por el visitante ni credenciales de producción.

Aplicar primero identity.sql y después dashboard.sql únicamente en un proyecto de ensayo autorizado. Ambas son propuestas para el proyecto aislado. Requiere revisar el esquema y aplicar la función expresamente. No está en el directorio de migraciones automáticas. La integración falla cerrada si no existe la función o el usuario no tiene sesión y membresía vigentes. Para retirar el piloto desactivar LIGHT_ENABLED y conservar el manejador anterior. Tras comprobar que no quedan consumidores, en el entorno de ensayo se puede retirar public.hts_dashboard_snapshot(uuid,text) y después public.hts_current_session().



## Preparación de una candidata

Usar una copia del paquete anterior producida con los valores de compilación del proyecto de ensayo, sin referencias a producción. No reutilizar una compilación con URLs, claves o contenido del proyecto operativo. Mantener las protecciones de origen y de Access sobre el host de ensayo, las rutas /es/dashboard/admin y /en/dashboard/admin con todas sus subrutas, y /api/hts/admin-summary.

Configurar LIGHT_QA_ORIGIN, LIGHT_QA_DATABASE, LIGHT_QA_PUBLIC_KEY, LIGHT_QA_TENANT, LIGHT_QA_ACCESS_AUD y LIGHT_QA_ACCESS_ISSUER en el proceso de preparación. Ejecutar `node scripts/hts/stage-light.mjs <directorio-de-ensayo>` genera wrangler.light.json con LIGHT_ENABLED desactivado. Preservar los secretos del servidor anterior únicamente como enlaces protegidos de ensayo. No apuntar la configuración de reserva a producción. El comando no publica. La navegación RSC y los formularios siguen en el servidor anterior. El panel HTML ligero requiere acceso directo a su documento, por lo que la equivalencia de transiciones internas sigue abierta.

## Pruebas locales

Solo en un laboratorio descartable con Supabase local en 127.0.0.1 puerto 55321, esquemas de HTS y datos semilla de pruebas. El código de verificación usa las variables locales LAB_DB, LAB_ANON, LAB_ADMIN, CPU_WORK y HTS_RESULTS. Para la referencia original se requiere CPU_LAB con los directorios bundle y assets. No registrar los valores ni empaquetar artefactos de compilación locales. Las pruebas de navegador requieren Chromium de Playwright y PowerShell en Windows.

1. Ejecutar compile.mjs en scripts/hts/light-tests para generar el paquete local en CPU_WORK/candidate.
2. Ejecutar identity.mjs teacher student admin y concurrency.mjs para permisos y carga acotada.
3. Ejecutar browser.mjs teacher student admin para vistas y acciones. original.mjs acepta los mismos roles y compara el paquete previo. La opción --integrated comprueba los enlaces al manejador anterior.
4. Ejecutar compare.mjs para calcular percentiles y comparar capturas. mdx.mjs verifica la frontera de renderizado por separado.
