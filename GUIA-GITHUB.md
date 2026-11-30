# AQUA VITA — Compilación Android

1. Extraer este ZIP. Crear un repositorio privado en GitHub.
2. Subir todo el contenido de la carpeta extraída, incluida `.github/workflows/build-apk.yml`. Si la interfaz web omite carpetas ocultas, crear ese archivo manualmente con su contenido o usar Git.
3. El servidor Next.js original debe estar publicado en HTTPS, con sus variables de entorno y base de datos persistente. GitHub Actions no aloja el servidor.
4. Abrir Actions > Compilar AQUA VITA APK > Run workflow. Introducir la URL HTTPS real en app_url, o configurar APP_URL en Settings > Secrets and variables > Actions > Variables.
5. Al finalizar, descargar AQUA-VITA-ANDROID en Artifacts, extraer AQUA-VITA.apk e instalarlo en Android.

El APK es Debug, requiere internet y usa Capacitor con URL remota (configuración destinada principalmente a desarrollo). La biometría WebAuthn, sesiones y demás funciones deben probarse en el dispositivo. No se ha ejecutado Gradle en GitHub. Para distribución comercial se necesita firma permanente y revisión de seguridad. El icono Android es el predeterminado.

El archivo .env original se excluyó por seguridad. Conservarlo fuera de GitHub y configurar sus valores en el servidor. No usar contraseñas iniciales ni secretos de respaldo en producción. No ejecutar comandos de reinicio o pérdida de datos sobre una base existente.
