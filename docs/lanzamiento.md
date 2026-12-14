# Lanzar una versión a las tiendas

La regla: **todo build de tienda (App Store, Play, TestFlight, pruebas de Play) sale de EAS** con el perfil `production`.
Nunca de Xcode (Product › Archive / Organizer) ni de Gradle en la Mac.

Por qué: la URL de la API se fija al compilar con `EXPO_PUBLIC_API_URL`, y solo el perfil `production` de `eas.json` la trae
(`https://humetria.com.mx`). Un archive de Xcode no lee `eas.json`. Así salió iOS 1.1.1 (build 2) el 2026-12-09: apuntaba a
`localhost`, nunca llegó al servidor y todo iPhone que actualizó vio «Revise su conexión».

## Lo que lo hace cumplir

- `scripts/release/check-release-build.sh` falla si el build no viene de EAS o si el perfil `production` no trae la URL de
  producción. Corre:
  - en **todo archive de iOS** (fase «Require EAS for store archives» que agrega `plugins/with-release-guard.js`); correr en
    Release en un teléfono (`build`, no `archive`) no se toca;
  - en EAS, antes de instalar (`eas-build-pre-install` de `package.json`).
- `lib/api.ts`: un build de release sin URL usa producción, y uno con `localhost`, una IP local, `.local` o `http://` también
  usa producción. Solo para un Release a mano contra la Mac: `EXPO_PUBLIC_ALLOW_LOCAL_API=1` en `.env.local` (nunca en EAS).
- Escape para un archive a mano que no va a tiendas: `HUMETRIA_LOCAL_ARCHIVE=1`. Jamás para subir a App Store Connect o Play.

## Lista antes de mandar a revisión

1. `app.json`: `version` nueva y, en iOS, `buildNumber` mayor que el último subido (en EAS, `autoIncrement`).
2. `lib/api.ts`: `APP_VERSION` igual a `app.json` (lo amarra un test desde el PR de OTA).
3. Build en EAS: `eas build --platform ios --profile production` (y `android`). El log debe decir
   `API del build: https://humetria.com.mx`.
4. Instalar ese mismo build (TestFlight o prueba interna de Play) en un teléfono real y **entrar con el código de revisión**
   (`/mnt/project-files/play-store/acceso-revisores.md`). Abrir Hoy y marcar.
5. Comprobar en el log de producción que llegaron peticiones con el build nuevo: iOS manda `Humetria/<buildNumber>` en el
   User-Agent (p. ej. `Humetria/3`). Sin esas peticiones, no se manda a revisión.
6. En ese mismo build, recorrer en **iPhone y en Android, en modo claro y en oscuro**, las pantallas que cambiaron en esta
   versión y los formularios (Sus datos, Corregir, Aclarar): que cada campo se distinga de su fondo y que se lea todo.
7. Revisar cada pantalla previa a un permiso (cámara, ubicación, notificaciones) contra la regla de `CLAUDE.md`: en iPhone, un
   solo botón «Continuar» y nada que diga qué responder. Apple rechazó la 1.2.0 (3) el 2026-12-10 por un «Permitir la cámara».
8. Hasta entonces, «Enviar a revisión» y publicar (siempre manual).
