# Base de datos demo compartida (Supabase)

El portal de residentes (`/resident-portal/*`) y el panel de staff (`/admin/*`) leen y escriben **la misma** base de datos Postgres de Supabase. Un cambio hecho en un lado aparece en el otro en la siguiente carga.

> Son datos ficticios. No hay residentes, pagos ni correos reales.

---

## 1. Piezas

| Pieza | Dónde | Notas |
|---|---|---|
| Postgres | Supabase, esquema `app` | RLS activado en todas las tablas y **sin políticas**: nadie entra con la API pública de Supabase. Solo el servidor de Next.js, con la cadena de conexión. |
| Cliente SQL | `src/lib/db/client.ts` | Drizzle ORM + postgres.js, `prepare: false` (requisito del pooler de transacciones), `max: 1` conexión por instancia. `server-only`. |
| Esquema | `src/lib/db/schema/*` | Migraciones SQL en `drizzle/` (generadas con `npm run db:generate`). |
| Archivos | Supabase Storage, bucket privado `STORAGE_BUCKET` (`jaygroup-files`) | Acceso solo desde el servidor con `SUPABASE_SECRET_KEY`. Descargas con URL firmada de 60 s. |
| Seed | `src/lib/db/seed.ts` | Un único seed idempotente para portal y panel. |
| Reloj demo | `settings.demo_clock` | Compartido. Solo avanza (Demo tools → reloj). `src/lib/demo-clock.ts` (`getToday`, `getNow`). |

## 2. Variables

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Pooler de **transacciones** (puerto 6543). La usa la app. |
| `DATABASE_URL_DIRECT` | Pooler de **sesión** (puerto 5432). Solo para `db:migrate`, `db:seed` y `db:reset`. |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto (pública). |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Llave publicable (pública). El navegador solo la usa para subir a una URL firmada. |
| `SUPABASE_SECRET_KEY` | Llave secreta (`sb_secret_…`). **Solo servidor**, nunca `NEXT_PUBLIC_`. |
| `STORAGE_BUCKET` | Bucket privado. |
| `SESSION_SECRET` | Firma HMAC de las cookies de sesión y de los tickets de subida. |
| `DATA_MODE` | `db` (por defecto) o `memory` (solo pruebas). |
| `DEMO_MODE` | Con `NODE_ENV=production`, el login demo, Demo tools y el reset existen solo si vale exactamente `true`. El servidor rechaza esas acciones aunque se llamen a mano. |

Las cadenas de conexión y las llaves **nunca** se registran en logs ni se devuelven al cliente. `src/lib/log.ts` (`logError`) solo registra el nombre y el código del error, nunca el mensaje del driver, porque puede repetir parámetros.

## 3. Puesta en marcha

```bash
npm run db:migrate   # aplica drizzle/ con DATABASE_URL_DIRECT
npm run db:seed      # crea o ajusta el bucket privado y carga el seed (idempotente)
npm run db:reset     # borra datos y archivos subidos, y vuelve a sembrar
```

`db:seed` y `db:reset` crean el bucket si falta y lo dejan **privado**, con límite de 10 MB y tipos PDF, JPG y PNG.

## 4. Identificadores y escritura

- Las filas usan `uuid` internos y un `ref` legible (`BK-1001`, `PAY-…`, `AU-…`, `OB-…`). La interfaz solo ve los `ref`.
- Los números de `ref` salen de una secuencia compartida (`app.ref_seq`).
- Toda escritura corre en una transacción con un *advisory lock* (`withWriteLock`, `src/lib/db/tx.ts`). Así el portal y el panel no se pisan.
- Los pagos usan control optimista (`version`). Los eventos de Stripe se reclaman en `stripe_events` antes de procesarlos (idempotencia). Las sesiones del gateway simulado se guardan en `mock_checkout_sessions`.
- Los correos van a `outbox` con estado `not_sent`: no se envía nada.
- Solo consultas parametrizadas (Drizzle). No hay SQL armado con texto del usuario.

## 5. Archivos

- La clave de almacenamiento **nunca** usa el nombre del archivo del usuario: `uploads/<área>/<uuid>.<ext>` (renovaciones: `uploads/renewals/<ref>/<versión>/<uuid>.<ext>`). El nombre original se guarda aparte, solo como metadato.
- **Subidas:** el servidor emite una URL de subida firmada y un ticket HMAC (clave, tipo, tamaño, dueño, 15 min). El navegador sube los bytes **directo al bucket**. Luego el servidor *finaliza*: verifica el ticket y el dueño, vuelve a leer el objeto, comprueba tamaño ≤ 10 MB y la firma de bytes (magic bytes) y, si falla, lo borra. Ningún archivo pasa por una Server Action.
- **Descargas:** rutas del servidor que comprueban sesión y alcance y responden con un 302 a una URL firmada de 60 s:
  - Residente: `/resident-portal/dashboard/documents/download/[id]` (y recibos y contratos de renovación).
  - Staff: `/admin/files/document/<ref>`, `/admin/files/agreement/<espacio>/<versión>`, `/admin/files/renewal/<ref>/<archivo>`.

## 6. Pruebas

`npm test` corre con PGlite (Postgres en memoria) y `DATA_MODE=memory` cuando la prueba no fija otro modo. `tests/db-*.test.ts` aplican las migraciones reales y cubren: ida y vuelta del estado, seed idempotente, secuencia de refs, reservas con cotización copiada, versiones de pago, reclamo de eventos, sesiones simuladas persistidas, outbox y ofertas de renovación.
