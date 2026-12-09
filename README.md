# The Jay Group — Web

Sitio web corporativo de **The Jay Group** (desarrolladora inmobiliaria en Nueva York).

## Stack

- **Next.js** 16.2.9 (App Router, Turbopack)
- **React / React DOM** 19.2.4
- **TypeScript** 5 (`strict: true`)
- **Tailwind CSS** v4 (`@tailwindcss/postcss`, configuración en CSS con `@theme`)
- **ESLint** (`eslint-config-next`)
- **Supabase** Postgres (Drizzle ORM + postgres.js) y Storage privado

## Requisitos

- **Node.js** 20.9 o superior (`.nvmrc` fijado en `20`)

## Variables de entorno

Copia `.env.example` a `.env.local` antes de iniciar el servidor. Nunca subas `.env.local` al repositorio.

| Variable | Pública | Descripción |
| --- | --- | --- |
| `DATA_MODE` | no | `db` (por defecto): Supabase Postgres compartido por portal y panel. `memory`: solo pruebas. |
| `DATABASE_URL` | no | Pooler de transacciones de Supabase (puerto 6543). La usa la app. |
| `DATABASE_URL_DIRECT` | no | Pooler de sesión (puerto 5432). Solo para `db:migrate`, `db:seed` y `db:reset`. |
| `NEXT_PUBLIC_SUPABASE_URL` | sí | URL del proyecto Supabase. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sí | Llave publicable; el navegador solo la usa para subir a URLs firmadas. |
| `SUPABASE_SECRET_KEY` | no | Llave secreta de Supabase (solo servidor). |
| `STORAGE_BUCKET` | no | Bucket **privado** de archivos (`jaygroup-files`). |
| `SESSION_SECRET` | no | Clave HMAC (≥ 32 caracteres) de las cookies `jg_session` y `jg_staff_session`. |
| `AUTH_MODE` | no | `mock`: perfiles demo (`src/lib/auth/provider.ts`). |
| `DEMO_MODE` | no | Con `NODE_ENV=production`, el login demo, Demo tools y el reset existen solo si vale `true`. |
| `PAYMENTS_MODE`, `STRIPE_*`, `APP_URL`, `BOOKING_APPROVAL_DAYS` | no | Pagos: ver `docs/payments.md`. |

## Base de datos demo

```bash
npm run db:migrate   # aplica las migraciones de drizzle/
npm run db:seed      # crea el bucket privado si falta y carga el seed (idempotente)
npm run db:reset     # vuelve al seed (datos y archivos subidos)
```

Detalles en `docs/database/demo-db.md`. Panel de staff: `docs/admin-panel.md`. Pagos: `docs/payments.md`.

## Scripts

```bash
npm run dev        # Servidor de desarrollo (http://localhost:3000)
npm run build      # Build de producción
npm run start      # Servidor de producción
npm run lint       # ESLint
npm run typecheck  # Verificación de tipos TypeScript (tsc --noEmit)
npm test           # Pruebas (node:test + PGlite, sin red)
```

## Estructura de carpetas

```text
JayGroup/
├─ public/
│  ├─ brand/          # logos (fase 1)
│  ├─ images/         # renders y fotos (fase 1)
│  └─ videos/         # clips del hero (fase 1)
├─ reference/         # HTML de vista previa (ignorado por git)
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx
│  │  ├─ page.tsx
│  │  ├─ not-found.tsx
│  │  └─ globals.css
│  ├─ components/
│  │  ├─ layout/      # Header.tsx, Footer.tsx
│  │  ├─ sections/    # Hero, Story, Portfolio, Approach, InDevelopment,
│  │  │               # Directory, FindHome, AmenitySpotlight, Retail,
│  │  │               # Locations, Residents
│  │  └─ ui/          # Container, Eyebrow, Button, ArrowIcon, Section
│  └─ lib/
│     ├─ fonts.ts
│     ├─ types.ts
│     └─ data/        # site.ts, buildings.ts, directory.ts, retail.ts
├─ next.config.ts
├─ postcss.config.mjs
├─ eslint.config.mjs
├─ tsconfig.json
└─ README.md
```
