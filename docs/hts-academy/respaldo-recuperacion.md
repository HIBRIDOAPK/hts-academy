# HTS Academy — respaldo y recuperación (procedimiento)
Estado: ensayo automatizado de laboratorio aprobado en el commit 583069b, ejecución 46370610694. No equivale a un respaldo de producción.
## Producción
- Solo proyecto autorizado yaygrlfqfkjamlvbdhjq; confirmar proyecto y permisos antes de leer datos.
- Exportar roles, esquema y datos con Supabase CLI, siguiendo https://supabase.com/docs/guides/self-hosting/restore-from-platform . Consultar primero `supabase db dump --help`. Usar conexión directa o pooler de sesión, nunca publicar contraseña ni cadena de conexión.
- Comandos de referencia: `supabase db dump --db-url "$HTS_DB_URL" --role-only -f roles.sql`, `supabase db dump --db-url "$HTS_DB_URL" -f schema.sql`, `supabase db dump --db-url "$HTS_DB_URL" --data-only --use-copy -f data.sql`. Ejecutar en equipo de confianza, fuera del repositorio y sin registro de secretos. No usar la URL de producción como destino de restauración.
- Exportar por separado objetos reales de Storage mediante API autorizada; incluir buckets privados, sus rutas, tamaños, SHA-256 y correspondencia con lesson_resources y comprobantes. El volcado de PostgreSQL no contiene los bytes.
- Guardar las exportaciones cifradas y con permisos restringidos; comprobar integridad y mantener una segunda copia protegida. Nunca incluir datos, usuarios, claves, respaldos ni comprobantes en GitHub público o artefactos CI.
- Propuesta operativa: respaldo antes de cambios de esquema/publicación y diario durante el piloto; retención 7 diarios y 4 semanales si la capacidad local lo permite. Objetivos propuestos RPO 24 h y RTO 4 h, sujetos a prueba y aprobación.
- Para recuperar: restaurar a un PostgreSQL/Supabase aislado y compatible; validar extensiones, roles, permisos, políticas, cuentas, matrículas, pagos y certificados. Restaurar los objetos usando Storage API y comprobar descargas. JWT, SMTP, URLs de autenticación, secretos del Worker y funciones externas se configuran por separado. No restaurar sobre producción hasta tener una validación y autorización explícitas.
## Cloudflare
- Registrar versión activa y candidata antes del cambio; conservar una versión conocida estable.
- En caso de regresión crítica, detener nuevas altas y cobros, revertir a la última versión validada mediante Cloudflare Deployments y comprobar login, rutas protegidas y métricas. No revertir automáticamente migraciones de datos.
- V8 era la versión activa antes de este ensayo. Verificar el estado real antes de cualquier cambio.
## Laboratorio
El workflow de recuperación usa únicamente un Supabase local desechable. Exporta y repone un objeto sintético privado, crea un volcado de datos de public, auth y storage y restaura los datos tras reconstruir el esquema local con las migraciones oficiales; compara un conjunto de recuentos y controles. No prueba restauración de roles o extensiones de plataforma desde un volcado de producción ni recuperación completa de un proyecto gestionado, correo real ni recuperación de los materiales de producción. No sube volcados a GitHub.
