# Lienzo de diseño de la app

Todo diseño nuevo o rediseño de la app es una **página nueva en el lienzo de la app**, nunca un artefacto suelto, y se
construye solo con el visto bueno de Victor sobre esa página.

## Dónde vive

- En los artefactos de Claude de Victor, carpeta «Humetría > Diseño», tipo Design, con el título
  «Humetría — App móvil». Se busca por ese título; no se crea otro lienzo para la app.
- El panel y la landing tienen sus lienzos («Humetría — Panel de administración», «Humetría — Landing y marketing»);
  su regla vive en `../humetria/`.

## Qué guarda el lienzo, y nada más

- **Página 1, el índice:** una línea por página con su nombre, qué pantallas tiene y si está vigente o reemplazada. Con él
  una sesión sabe qué página abrir cuando Victor pide algo concreto.
- **Una página por cambio:** el antes y el después lado a lado, la fecha del cambio y notas tipo post-it con las
  decisiones (qué se aprobó, qué se descartó y por qué).
- Fuera todo lo demás: borradores, variantes sin decisión, capturas sueltas, textos largos, pruebas.

## Agregar un diseño

1. Abrir el lienzo y leer el índice; el antes es la pantalla como está hoy en la app, no un diseño viejo.
2. Página nueva «Área — AAAA-MM-DD» (p. ej. «Marcar — 2026-12-14»): antes y después con los estados que cambian
   (iPhone y Android, claro y oscuro, vacío, error, sin señal), la fecha y los post-its.
3. La página anterior del área no se borra: un post-it la marca «Reemplazada por "Área — fecha"».
4. El índice se actualiza en el mismo cambio; una página que no está en el índice no está terminada.
5. Al construir, el después se pone al día con lo construido. Los tableros que ya nombran los tests
   («Forma», «Movimiento», DsMarcar…) conservan su nombre.

- El lienzo usa el design system real de la app: `lib/tokens.ts`, `lib/palette.ts`, `lib/brand.ts` y las piezas de
  `lib/components/`. Si el lienzo y la app chocan, manda la app.
- El PR nombra el lienzo y la página por su título.
