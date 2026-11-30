# HTS Academy — preparación del alta institucional privada

Este procedimiento no crea cuentas ni modifica datos automáticamente.

## Requisitos de inicio
- Confirmar el proyecto Supabase y la institución de destino antes de escribir.
- Mantener el registro público desactivado y Cloudflare Access activo.
- Confirmar el correo del primer administrador con el propietario de HTS.
- No usar las identidades de las pruebas E2E ni sus contraseñas.
- No almacenar credenciales o enlaces de recuperación en GitHub.

## Alta inicial
1. Desde Supabase Auth, crear o invitar exclusivamente al correo autorizado utilizando el flujo administrativo oficial. Verificar la configuración de entrega de correo y redirección de Auth.
2. Confirmar la identidad y existencia del perfil correspondiente.
3. Asociar el usuario a la institución de destino con el rol institucional de administrador y estado activo, después de verificar el usuario y la institución. No conceder el rol de superadministrador de plataforma sin una autorización separada.
4. Comprobar la selección de tenant y la actualización de claims mediante el flujo de autenticación real. El usuario debe establecer su propia contraseña de forma privada.
5. Comprobar inicio de sesión, cierre de sesión, recuperación y separación de permisos. No introducir datos de prueba en producción.

## Catálogo inicial
- Importar únicamente contenidos docentes revisados, como borradores, mediante las acciones autorizadas del LMS.
- Verificar duración, secuencia, objetivos, preguntas y claves de corrección; conservar las claves fuera del material estudiantil.
- Comprobar el límite del plan antes de crear cursos.
- Configurar precios y cuentas de pago solo después de su aprobación expresa. No activar cobros reales de prueba.

## Condiciones de publicación
- Pruebas unitarias, de roles, de certificados y E2E relevantes aprobadas.
- Despliegue privado con credenciales de alcance mínimo y sin costes adicionales.
- Prueba real de autenticación y paneles en el dominio final.
- Verificación de matrículas, pagos y certificados con datos ficticios en entorno aislado.
- Revisión docente y aprobación de la oferta comercial antes de publicar.
- Mantener procedimientos de recuperación y registro de cambios.

Referencias oficiales:
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail
