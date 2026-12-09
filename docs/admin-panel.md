# Panel de staff (`/admin`)

> **Estado:** demo con datos ficticios sobre la **misma base de datos** que el portal de residentes (ver `docs/database/demo-db.md`). Lo que el staff cambia aquí lo ve el residente en el portal, y al revés.
> No hay correos reales (el Outbox queda en `not_sent`), ni firma electrónica real, ni dinero real (Stripe sandbox o gateway simulado).

---

## 1. Cómo entrar

- **URL:** `/admin`. Sin sesión de staff, `src/proxy.ts` redirige a `/admin/login?next=…` (el `next` se valida: solo rutas internas de `/admin`).
- No hay enlace "Admin" en el menú público, a propósito. Las páginas llevan `robots: noindex`.

### Perfiles demo

La pantalla de login muestra los perfiles demo guardados en la tabla `staff_users`. También se puede escribir el correo `@jaygroupny.com` de un usuario activo; la contraseña se ignora y nunca se guarda ni se registra.

| Perfil | Edificios | Rol |
|---|---|---|
| Admin | Todos | `admin`: todo, incluido Demo tools y reset |
| Leasing manager | The Fleet Brooklyn | `manager` |
| Front desk | The Fleet Brooklyn | `staff` (llaves; no ve feedback anónimo) |
| Read only | Todos | `readonly` |

### Sesión y autorización (en el servidor)

- Cookie `jg_staff_session` (httpOnly, `SameSite=Lax`, `Secure` en producción, `path=/admin`), firmada con HMAC (`SESSION_SECRET`). Solo lleva el id del staff y la expiración. Cada lectura vuelve a comprobar en la base de datos que el usuario existe y está activo.
- Es independiente de `jg_session` (residentes).
- **Login demo y Demo tools:** si `NODE_ENV=production` y `DEMO_MODE` no es `true`, no existen. El servidor los rechaza aunque alguien llame a la acción a mano.
- Cada acción del staff pasa por `runAdminCommand` (sección 3), que comprueba rol (`can`) y edificios (`inScope`) en el servidor. Los botones deshabilitados en la interfaz son solo ayuda visual.
- **"View as resident"** (admin y manager, edificio dentro del alcance): abre el portal real del residente en **solo lectura**, con una franja "Staff preview" y un botón para salir. Toda acción de escritura del portal se rechaza en el servidor durante la vista previa. Entrar y salir quedan en la auditoría.

---

## 2. Rutas

Todas viven bajo `src/app/admin/`. El grupo `(panel)` comparte el shell (sidebar, buscador, campana, selector de edificio).

| Ruta | Vista | Qué se puede hacer |
|---|---|---|
| `/admin/login` | Login demo | Elegir perfil (solo con `DEMO_MODE`) |
| `/admin` | Overview | KPIs, tareas, agenda de la semana, historial de renta, actividad reciente |
| `/admin/residents` | Residentes | Filtros, exportar CSV, alta manual, importar CSV (con archivo de ejemplo) |
| `/admin/residents/[residentId]` | Ficha del hogar | 7 pestañas, "View as resident" (portal real en solo lectura), editar, subir PDF privado, mensaje, acceso al portal, autopay, aviso de salida |
| `/admin/buildings` | Edificios y unidades | Tarjetas, grilla de unidades (`?building=`), editar edificio |
| `/admin/rent-ledger` | Libro de renta | Periodo, KPIs, registrar pago, recordatorio, condonar recargo, revisión de recargos, CSV |
| `/admin/card-payments` | Pagos con tarjeta (ficticios) | Reembolso total o parcial, expirar checkout, marcar disputa revisada |
| `/admin/bookings` | Reservas | Lista o calendario (`?view=cal&week=`), aprobar, rechazar o cancelar, checklist, notas, liberar holds vencidos |
| `/admin/extra-keys` | Llaves extra | Kanban: lista para recoger, recogida (por alguien del hogar), reembolso, notas, SLA en días hábiles |
| `/admin/renewals` | Renovaciones | Pipeline o tabla, filtro "needs staff", crear oferta (`?create=`) |
| `/admin/renewals/[renewalId]` | Detalle | Stepper, acciones por etapa, editar oferta, preguntas, firmantes, "Simular al residente", `.ics` demo |
| `/admin/announcements` | Anuncios | Lista y vista previa en vivo por edificio, publicar ya, archivar |
| `/admin/announcements/new` | Crear o editar (`?id=`) | Audiencia (edificios y pisos), programar, expirar, destacado único, e-mail simulado |
| `/admin/documents` | Documentos | Pestañas de edificio o contrato, subir, reemplazar, visibilidad, etiqueta, descargar |
| `/admin/feedback` | Feedback | Estados, responder (bloqueado si es anónimo), promedio y distribución por tema |
| `/admin/spaces` | Espacios y precios | Activar o desactivar, versiones de precio, versiones de acuerdo (PDF), bloquear o desbloquear fechas |
| `/admin/outbox` | Outbox | Ver cuerpo; nada se envía (`not_sent`) |
| `/admin/audit-log` | Auditoría | Filtro por entidad, paginación, CSV |
| `/admin/settings` | Configuración | Staff (lista demo), políticas, pagos (modo simulado), plantillas de e-mail |
| `/admin/demo-tools` | Herramientas demo | Reset (admin), expirar holds, generar 5 solicitudes, simular disputa, reloj demo. Solo con `DEMO_MODE` |

El estado de la interfaz (filtros, pestañas, drawers `?open=<id>`) va en el query string, así que los enlaces se pueden compartir y el botón atrás funciona.

---

## 3. Arquitectura

```
src/lib/admin/              Lógica pura (sin React)
  types.ts                  Modelo normalizado (AdminState)
  time.ts                   Reloj demo y formato (America/New_York, fechas "naive")
  demo-profiles.ts          Matriz de capacidades por rol
  selectors.ts              Lecturas derivadas (alcance, saldos, conflictos, KPIs…)
  commands.ts               Mutaciones puras: (state, ctx, …) → CommandResult
  files.ts                  CSV y chequeo rápido de PDF en el navegador
src/lib/admin/server/       Solo servidor ("server-only")
  registry.ts               Lista blanca de comandos y validadores de argumentos
  actions.ts                Server Actions: runAdminCommand, subidas, reset, view-as
  scope.ts                  Recorta el estado a los edificios del perfil
  load.ts                   Sesión de staff + estado para el layout
src/components/admin/       Cliente: store (contexto), provider, shell, UI, drawers y vistas
src/app/admin/              Rutas; (panel)/layout.tsx es un Server Component
src/app/admin/files/        Descargas de staff (URL firmada de 60 s)
```

### Flujo de una acción

1. El layout `(panel)` (servidor) lee la sesión de staff, carga el estado desde la base de datos (`readWorld`) y lo recorta con `scopeStateFor`. El cliente recibe solo eso.
2. La vista llama `act("approveBooking", "BK-1001")`. **El cliente solo envía el nombre del comando, ids, decisiones y texto libre** (motivos ≤ 500 caracteres, mensajes ≤ 1000). Nunca montos calculados ni estado.
3. `runAdminCommand` (Server Action):
   - exige sesión de staff;
   - comprueba que el comando esté en la **lista blanca** y valida cada argumento (`registry.ts`); los comandos de demo exigen `DEMO_MODE`;
   - bajo un *advisory lock*: lee el estado, ejecuta el comando puro con el perfil del servidor, aplica efectos del gateway (capturar, liberar, reembolsar o expirar en Stripe o en el simulado), guarda **solo el diff**, escribe la auditoría y, si corresponde, el Outbox;
   - llama `revalidatePath` del panel y del portal;
   - devuelve `{ok, message, state}` (estado ya recortado) o un error genérico.
4. El cliente reemplaza su estado con el que devolvió el servidor y muestra el toast.

- **Comandos:** cada uno trabaja sobre una copia, valida, y devuelve `{ok, state, message}` o `{ok:false, error}`. Nunca mutan la entrada.
- **Errores:** la interfaz muestra mensajes genéricos; los logs del servidor no llevan secretos ni datos personales.
- **Estilos:** `src/app/admin/admin.css`, todo bajo `.adm`.

---

## 4. Datos, archivos y alcance

- **Persistencia:** Supabase Postgres compartido (`docs/database/demo-db.md`). No se usa `localStorage`; solo el edificio elegido en el selector se recuerda por pestaña (`sessionStorage`).
- **Subir PDF** (documentos, versiones de acuerdo): el navegador hace un chequeo rápido, pide una subida firmada (`requestAdminUpload`), sube **directo al bucket privado** y luego el comando recibe un ticket. El servidor vuelve a leer el archivo, comprueba tamaño ≤ 10 MB y firma `%PDF`, y lo borra si no pasa. Al reemplazar o borrar, el archivo viejo se elimina después del commit.
- **Abrir archivos:** `/admin/files/...` comprueba la sesión y el alcance, y redirige a una URL firmada de 60 s.
- **Reset demo** (barra PREVIEW o Demo tools, solo admin y con `DEMO_MODE`): vuelve al seed **para todos** (panel y portal), incluido el reloj, la auditoría, el Outbox y los archivos subidos.
- Las simulaciones de Demo tools quedan en la auditoría como `system`.

---

## 5. Escenarios cubiertos

- **Reservas:** aprobar bloquea si hay solape con otra aprobada, fecha bloqueada, espacio inactivo, fecha pasada u hold vencido. Al cancelar se aplica la política guardada en la cotización (días de cancelación gratis o recargo). Expirar holds rechaza y libera.
- **Llaves:** SLA en días hábiles. "Recogida" exige que la persona pertenezca al hogar. Reembolso por el gateway (Stripe sandbox o simulado).
- **Renta:** periodo de gracia, recargo después del día N, pago parcial o total, condonación con motivo. Al avanzar el reloj demo se generan cargos del nuevo mes, y los contratos con autopay quedan pagados el día 1.
- **Pagos con tarjeta:** el reembolso no puede superar el saldo reembolsable y se ejecuta en el servidor contra el gateway (los pagos del seed, `cs_demo_…` y `pi_demo_…`, no existen en Stripe y solo cambian en la base de datos). Hay disputas y checkouts expirados. Settings → Payments no muestra claves.
- **Renovaciones:** crear oferta (sugerencias de +3 % y +5 %), recordatorio, e-sign marcado como enviado o reenviado, firma registrada, visita (confirmar, proponer, completar), subida aprobada o con cambios, contrafirma (actualiza el fin de contrato y añade el documento firmado), y preguntas respondidas. La tarjeta "Simular al residente" permite aceptar, rechazar, elegir método o subir archivo.
- **Documentos:** al subir se hace un **chequeo básico** (tipo, tamaño ≤ 10 MB, no vacío y firma `%PDF`). No es una validación completa ni un antivirus, y la interfaz no dice lo contrario. El contador de descargas sube cuando el residente descarga desde el portal (no durante "View as resident").
- **Anuncios:** un solo destacado, título ≤ 80 y cuerpo ≤ 280 caracteres. Publicar para "todos los edificios" requiere un perfil con alcance total. Los anuncios programados se publican al avanzar el reloj.
- **Feedback anónimo:** no guarda remitente en ningún lado (vista, drawer, auditoría ni Outbox). No se puede responder, y el perfil front desk ni siquiera lo ve.
- **Outbox:** los mensajes quedan como `not_sent`. No se entrega nada.

---

## 6. Coherencia del seed (cambios respecto al HTML de referencia)

- Las reservas de The Fleet se reasignaron a residentes de The Fleet.
- La renta de noviembre impaga reemplaza un recargo que caía dentro del periodo de gracia de diciembre.
- Sunrose Tower se ubicó en Hamilton Heights.
- Se evitó mostrar textos como "charged $0.00".
- Los ids de edificio de la referencia se mapearon a los ids del proyecto.
- Los estados de llaves se extendieron mediante `adapters.ts`.
- **Reloj demo:** empieza el viernes 4 de diciembre de 2026 a las 09:00 (Nueva York) y solo avanza.
- **"Saltar renovación a cualquier etapa"** (presente en la referencia) **no se implementó**: las renovaciones solo se mueven por transiciones válidas. La pantalla Demo tools lo explica.

---

## 7. Referencias que no estaban disponibles

- El encargo menciona `C:\Users\Allan\Documents\jaygropu\JayGroup\reference/the-jay-group-admin-panel.html`. Esa ruta de Windows no existe en este entorno y no se pudo verificar. Se usó la copia del HTML adjunta en la conversación, que no se versiona en el repo.
- `docs/lease-renewal-plan-v2.md` y `docs/resident-portal.md` se citan, pero **no existen** en el repositorio. El comportamiento se tomó del código (`src/lib/renewals/*`, portal) y de `docs/payments.md`.

---

## 8. Pendientes del cliente (`TODO(client)`)

- Valores de política: ventana de aprobación de reservas, recargo por atraso (en NY el máximo es $50 o el 5 % de la renta), SLA de llaves, precio por llave y antelación de renovaciones.
- Qué edificios entran al portal y quién gestiona cada uno.
- Sistema real de cobro de renta (el libro de renta es solo un espejo demo).
- Criterio real para proponer la renta de renovación.
- Proveedor de identidad del staff (Microsoft 365 o Google).
- Listado real de inquilinos y unidades.

---

## 9. Puntos de reemplazo para producción

| Hoy (demo) | Mañana |
|---|---|
| Perfiles demo, contraseña ignorada | Proveedor de identidad (Microsoft 365 o Google) detrás de `AUTH_MODE` |
| Outbox `not_sent` | Proveedor de e-mail con cola y reintentos |
| Stripe sandbox o gateway simulado | Stripe en vivo (requiere `PAYMENTS_ALLOW_LIVE`, no habilitado) |
| Chequeo de tamaño y firma de bytes | Escaneo antivirus y validación completa de PDF |
| Seed ficticio | Importación de los datos reales de inquilinos |

---

## 10. Verificación

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Las pruebas cubren: seed, lista blanca y validadores de comandos, perfiles de solo lectura y de un solo edificio, feedback anónimo, pureza de los comandos, conflictos de reservas, límites de reembolso, pago de renta, reloj solo hacia adelante, alcance de anuncios, flujo de renovación, CSV, chequeo de PDF y el guardado en Postgres (PGlite).
