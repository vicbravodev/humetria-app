# Humetría App — Aplicación móvil de la persona trabajadora

App de React Native + Expo para la persona trabajadora de Humetría: marcar asistencia, portal de vacaciones, firma de documentos con passkey, y más. Complementa el backend Laravel en `../humetria/`.

## Stack

- **React Native 0.88 + Expo SDK 58** con expo-router (rutas basadas en archivos)
- **TypeScript strictest** — `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`
- **TanStack Query** para fetching y cache
- **Zustand** para estado global (sesión, configuración)
- **expo-secure-store** para la sesión (`worker_session`)
- **MMKV (pendiente)** para almacenamiento offline rápido. `react-native-mmkv` v4 y `react-native-nitro-modules` usan código nativo (Nitro/C++) y rompen EAS Build en managed workflow; se desinstalaron. Reinstalarlos (con `--legacy-peer-deps`) cuando se configure un development build.
- **Jest + jest-expo + Testing Library** para tests
- **Expo EAS Build** para builds de preview (el dueño recibe QR, no instala herramientas) y para **todo build de tienda**:
  nunca un archive de Xcode ni un build de Gradle en la Mac (`docs/lanzamiento.md`, con la lista antes de mandar a revisión)

## Reglas no negociables

1. **TDD estricto.** Primero el test, verlo fallar, luego el código mínimo que lo pasa.
2. **TypeScript sin escapes.** Prohibido `as`, `!`, `@ts-ignore`, `@ts-expect-error`, `any`. Se arregla la causa.
3. **Sin dependencias nuevas sin aprobación de Victor.**
4. **Código e identificadores en inglés. UI en español (es-MX).** La app trata de «usted» a la persona trabajadora.
5. **Passkeys/WebAuthn** via `expo-local-authentication` + la API del backend en `../humetria/`. Nunca guardar credenciales en texto claro.
6. **Offline-first para marcas de asistencia.** Las marcas se guardan en MMKV si no hay red y se sincronizan al reconectar.

## Arquitectura

```
app/                   expo-router: rutas como archivos
  _layout.tsx          layout raíz (QueryClient, sesión)
  (auth)/              rutas sin sesión: login, link de un solo uso
  (worker)/            rutas con sesión: portal, marcas, firma
components/            componentes por dominio (attendance/, portal/, etc.)
hooks/                 lógica reutilizable (useSession, useMark, etc.)
lib/                   utilidades puras (api.ts, offline-queue.ts, etc.)
types/                 tipos compartidos
__tests__/             tests (mirror de la estructura del código)
```

## Conexión al backend

La app consume el backend Humetría (`../humetria/`) por su API JSON **`/api/worker/v1`** (no por las páginas `/me/{slug}/` del
portal web, que son Inertia). El contrato manda y vive en el backend: `docs/api/*.md` (hoy `registro-e-inicio.md`). Un cambio
de la API se hace primero allá, con su contrato, y la app lo sigue; nunca se inventa un campo aquí.

- Registro: la persona abre la invitación de RH (el enlace o, cuando exista, su código corto), la app crea una llave P-256 del
  teléfono y la registra firmando el reto. La llave privada vive en el Secure Enclave o el Android Keystore (`modules/hardware-key`, módulo propio) y nunca sale de ahí; solo donde el teléfono no puede guardarla (Android < 11, simulador) va en `expo-secure-store`.
- Entrada: Face ID o huella desbloquea la llave, la app firma un reto y recibe un token de sesión (Sanctum, `Bearer`).
- Base configurable con `EXPO_PUBLIC_API_URL` (siempre en la forma `process.env.EXPO_PUBLIC_API_URL`, que es la que Expo
  sustituye al compilar).

**Nunca** conectar directamente a la base de datos. Solo por HTTP al backend.

## Tests

- `npm test` — suite completa
- `npm run test:watch` — modo watch mientras se trabaja
- Tests en `__tests__/` espejando la estructura del código
- Cada componente con lógica tiene su test. Los componentes de solo layout no necesitan test.

## Definición de terminado

- Tests en verde
- `npm run types:check` limpio
- `npm run lint` limpio
- PR con CI en verde antes de merge a `main`
- Todo cambio visual se valida en **iPhone y Android, en modo claro y oscuro**, antes de dar el PR por terminado: las cuatro
  combinaciones, en teléfono o simulador, y se dice en el PR cuáles se vieron. iPhone y Android no usan los mismos tonos (en
  iPhone el Sheet es del color de la tarjeta): un campo o recuadro del color de su fondo no se ve (así salieron los campos de
  «Sus datos» el 2026-12-11). Los tests que dependen del color corren en las dos plataformas y los dos modos.
- Pantallas previas a un permiso del sistema (App Review 5.1.1(iv)): un solo botón, «Continuar», que abre la pregunta del
  sistema; sin «Cancelar», «Ahora no» ni cerrar, y sin palabras que digan qué responder («Permitir», «permita»). La salida
  aparece solo cuando el sistema ya no pregunta (ir a Ajustes). El aviso previo que pide Google Play va solo en Android.
- Los textos de permiso de `app.json` nombran todos los usos de ese permiso (App Review 5.1.1(ii)).

## Despliegue y actualizaciones (OTA)

- `runtimeVersion` = huella nativa (`fingerprint`): una OTA solo llega a builds con el mismo código nativo. JS, pantallas e
  imágenes van por OTA; dependencias nativas, `modules/`, widget, permisos, ícono, splash y enlaces exigen build de tienda.
- Canales: `development` (expo-dev-client), `preview` (instalación interna, contra staging) y `production` (tiendas).
- Merge a `main` → `preview.yml`: OTA a preview, o build de prueba si cambió la huella. Etiqueta `vX.Y.Z` (= `version` de
  `app.json` y `APP_VERSION`) → `release.yml`: builds de producción y envío a App Store Connect y a la prueba cerrada de Play.
  `ota-production.yml` (a mano): publicar a un porcentaje, ampliar o regresar; se niega si no hay build de tienda con la huella.
  `preview-branch.yml` (a mano, en cualquier rama): build de prueba de esa rama contra staging, en su propio canal
  `preview-branch` para que las OTA de main no le cambien el código; los avisos del run dan la página de EAS con el QR y
  el run espera el resultado con `scripts/release/wait-for-build.sh` (`eas build:view` no acepta `--non-interactive`).
- `eas update` no lee el `env` de los perfiles: se publica siempre con `scripts/release/publish-update.sh`.
- La app aplica una OTA al arrancar o al volver tras 15 min fuera (`hooks/use-fresh-update.ts`), nunca a mitad de un flujo.
  Una OTA no toca la sesión, la llave ni la cola sin conexión: si cambia cómo se lee lo guardado, lee también el formato viejo.
- Números de build en `app.json` (`appVersionSource: local`): el PR de cada salida a tienda sube `version`, `ios.buildNumber`,
  `android.versionCode` y `APP_VERSION` juntos. Se requiere el secreto `EXPO_TOKEN` (robot `github-actions` de humetriadev) en GitHub.

## Flujo de trabajo

- Una rama por feature, un PR por trabajo completo
- Commits atómicos: un comportamiento = un commit en verde
- El push siempre pide permiso a Victor
- Nada a `main` sin PR aprobado
