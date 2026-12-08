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
- **Expo EAS Build** para builds de preview (el dueño recibe QR, no instala herramientas)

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

La app consume el backend Humetría (`../humetria/`) mediante su API REST. Las rutas del portal de la persona trabajadora viven bajo `/me/{slug}/` en el backend. Autenticación por passkey (WebAuthn) o enlace de un solo uso (OTP por correo).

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

## Flujo de trabajo

- Una rama por feature, un PR por trabajo completo
- Commits atómicos: un comportamiento = un commit en verde
- El push siempre pide permiso a Victor
- Nada a `main` sin PR aprobado
