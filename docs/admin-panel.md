# Panel de staff (`/admin`): demo navegable

> **Estado:** demostración interactiva con datos ficticios. **No** es un panel de producción.
> Esto no incluye autenticación real, base de datos, correos, firma electrónica ni movimientos de dinero.
> Este documento reemplaza la especificación anterior de vistas (que proponía un store compartido en el servidor).

---

## 1. Cómo entrar

- **URL:** `/admin` (redirige a `/admin/login` si no hay identidad demo). En local: `http://localhost:3000/admin`.
- No hay enlace "Admin" en el menú público, a propósito. Comparte la URL directamente.
- Las páginas llevan `robots: noindex` y el título "Staff portal (demo)".

### Identidades demo

En la pantalla de login hay botones para cuatro perfiles fijos. También puedes escribir uno de sus correos; la contraseña se ignora.

| Perfil | Correo | Edificios | Capacidades demo |
|---|---|---|---|
| Admin | `admin@jaygroupny.com` | Todos | money, edit, approve, refund, keys, renew, publish, system, demo |
| Leasing manager | `mimi@jaygroupny.com` | The Fleet Brooklyn | money, edit, approve, refund, keys, renew, publish |
| Front desk | `frontdesk.fleet@jaygroupny.com` | The Fleet Brooklyn | keys (no ve feedback anónimo) |
| Read only | `viewer@jaygroupny.com` | Todos | money (solo lectura) |

### ⚠️ Esto NO es seguridad

- La contraseña **nunca** se valida, se envía ni se guarda: el campo se vacía al enviar.
- Lo único que se guarda es el correo del perfil, en `localStorage` (si marcas "remember") o en `sessionStorage`, bajo la clave `jg-admin-demo:identity`.
- Las restricciones por rol o edificio (botones deshabilitados, rutas bloqueadas por `CapabilityGate`, comandos que fallan por falta de capacidad o por estar fuera del edificio) **se ejecutan en el navegador y se pueden eludir** con las DevTools o editando el storage. **No son autorización real.**
- No se usa ni se modifica la cookie `jg_session` del portal de residentes. Salir o cambiar de perfil solo borra la identidad demo del staff; la sesión del residente sigue abierta.
- Tampoco hay RBAC, CRUD de permisos, invitaciones reales, proveedor de identidad ni middleware. La pestaña Settings → Staff users solo edita una lista demo.

---

## 2. Rutas

Todas viven bajo `src/app/admin/`. El grupo `(panel)` comparte el shell (sidebar, buscador, campana, selector de edificio).

| Ruta | Vista | Qué se puede hacer |
|---|---|---|
| `/admin/login` | Login demo | Elegir perfil |
| `/admin` | Overview | KPIs, tareas, agenda de la semana, historial de renta, actividad reciente |
| `/admin/residents` | Residentes | Filtros, exportar CSV, alta manual, importar CSV (con archivo de ejemplo) |
| `/admin/residents/[residentId]` | Ficha del hogar | 7 pestañas, vista previa "como residente", editar, subir PDF privado, mensaje, acceso al portal, autopay, aviso de salida |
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
| `/admin/outbox` | Outbox | Ver cuerpo, reenviar fallidos (simulado) |
| `/admin/audit-log` | Auditoría | Filtro por entidad, paginación, CSV |
| `/admin/settings` | Configuración | Staff (lista demo), políticas, pagos (modo simulado), plantillas de e-mail |
| `/admin/demo-tools` | Herramientas demo | Reset, expirar holds, generar 5 solicitudes, simular disputa, reloj demo |

El estado de la interfaz (filtros, pestañas, drawers `?open=<id>`) va en el query string, así que los enlaces se pueden compartir y el botón atrás funciona.

---

## 3. Arquitectura

```
src/lib/admin/            Lógica pura (sin React y sin módulos server-only)
  types.ts                Modelo normalizado (AdminState v1)
  time.ts                 Reloj demo y formato (America/New_York, fechas "naive")
  demo-profiles.ts        Perfiles y matriz de capacidades
  selectors.ts            Lecturas derivadas (alcance, saldos, conflictos, KPIs…)
  commands.ts             Mutaciones puras: (state, ctx, …) → CommandResult
  demo-repository.ts      Persistencia versionada (localStorage o memoria)
  files.ts                CSV, PDF de muestra, chequeo básico de PDF, registro de subidas en memoria
  status.ts, adapters.ts  Etiquetas de estado y puente con tipos existentes
src/lib/data/admin-demo.ts  Seed ficticio coherente
src/components/admin/     Cliente: store, provider, shell, UI, drawers y vistas
src/app/admin/            Rutas (layout Server Component + admin.css)
```

- **Store:** un singleton de módulo que se lee con `useSyncExternalStore`. En SSR el snapshot es `null` y `AdminRoot` muestra un placeholder hasta montar, así no se lee `window` ni `localStorage` en el servidor y no hay hydration mismatch. Los cambios se sincronizan entre pestañas con el evento `storage`.
- **Comandos:** cada uno trabaja sobre un `structuredClone`, valida, escribe una entrada de auditoría y, si corresponde, un mensaje en el Outbox, y devuelve `{ok, state, message}` o `{ok:false, error}`. Nunca mutan el estado de entrada.
- **Reutilización del dominio:** las transiciones de renovación usan `src/lib/renewals/state.ts`, y el chequeo de PDF reutiliza `validateFileMagicBytes` y `MAX_UPLOAD_FILE_BYTES`.
- **Aislamiento:** el layout raíz y el sitio público siguen igual. `/admin` no importa Server Actions, acciones ni gateways de `src/lib/payments/*`, Stripe ni `isDemoPanelEnabled()` (solo `import type` de `src/lib/payments/types.ts`, que no genera código). Por eso el simulador sigue siendo ficticio aunque el portal tenga `PAYMENTS_MODE=stripe`. No se tocaron `.env.local`, webhooks, cobros ni los relojes existentes.
- **Estilos:** `src/app/admin/admin.css`, todo bajo `.adm`. Las clases del HTML de referencia que chocaban con `globals.css` se renombraron (`.btn`→`.abtn`, `.eyebrow`→`.aeyebrow`, `.who`→`.awho`, keyframes `adm-*`, íconos `adm-i-*`). No se copiaron reglas globales de `body`, `button`, `table` ni `h2`, ni fuentes o imágenes en base64: se usan las fuentes de `next/font` y `/brand/blanco-12.png`.

---

## 4. Persistencia y alcance

- **Clave:** `jg-admin-demo:state`, en JSON, con `version: 1`.
- **Validación al cargar:** versión, fecha demo, contador, que cada colección tenga ids de texto, políticas, y que el feedback anónimo no tenga `residentId`. Si algo es incompatible o el JSON está corrupto, se carga el seed y se muestra un aviso de recuperación.
- **No se guardan:** contraseñas ni bytes de archivos. Los PDF subidos quedan solo en memoria de la pestaña (al recargar queda la metadata, y al abrirlos se avisa que el archivo se perdió).
- **Reset** (barra PREVIEW o Demo tools): vuelve al seed (datos, contadores, auditoría y Outbox) y borra las subidas en memoria. No toca nada del portal de residentes.
- **Ningún toast dice que el portal real se actualizó.** Los textos dicen "simulated" o "demo". La vista "View as resident" es un ejemplo derivado de los mismos datos demo: no suplanta a nadie ni cambia `jg_session`.

---

## 5. Escenarios cubiertos

- **Reservas:** aprobar bloquea si hay solape con otra aprobada, fecha bloqueada, espacio inactivo, fecha pasada u hold vencido. Al cancelar se aplica la política guardada en la cotización (días de cancelación gratis o recargo). Expirar holds rechaza y libera.
- **Llaves:** SLA en días hábiles. "Recogida" exige que la persona pertenezca al hogar. Reembolso simulado.
- **Renta:** periodo de gracia, recargo después del día N, pago parcial o total, condonación con motivo. Al avanzar el reloj demo se generan cargos del nuevo mes, y los contratos con autopay quedan pagados el día 1.
- **Pagos con tarjeta:** el reembolso no puede superar el saldo reembolsable. Hay disputas y checkouts expirados. Todo es ficticio (`cs_demo_…`, `pi_demo_…`) y la pestaña Settings → Payments muestra "simulated" sin leer claves.
- **Renovaciones:** crear oferta (sugerencias de +3 % y +5 %), recordatorio, e-sign marcado como enviado o reenviado, firma registrada, visita (confirmar, proponer, completar), subida aprobada o con cambios, contrafirma (actualiza el fin de contrato y añade el documento firmado), y preguntas respondidas. La tarjeta "Simular al residente" permite aceptar, rechazar, elegir método o subir archivo.
- **Documentos:** al subir se hace un **chequeo básico** (tipo, tamaño ≤ 10 MB, no vacío y firma `%PDF`). No es una validación completa ni un antivirus, y la interfaz no dice lo contrario. El contador de descargas solo sube desde la vista previa del residente.
- **Anuncios:** un solo destacado, título ≤ 80 y cuerpo ≤ 280 caracteres. Publicar para "todos los edificios" requiere un perfil con alcance total. Los anuncios programados se publican al avanzar el reloj.
- **Feedback anónimo:** no guarda remitente en ningún lado (vista, drawer, auditoría ni Outbox). No se puede responder, y el perfil front desk ni siquiera lo ve.
- **Outbox:** los mensajes quedan como "sent" (simulado) o "failed" si no hay destinatario válido. Reenviar los marca como enviados sin entregar nada.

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
| `LocalAdminRepository` (localStorage) | Repositorio en el servidor con base de datos, aplicando la misma interfaz `AdminRepository` |
| Comandos puros en el cliente | Server Actions o API con autorización por acción y edificio en el servidor (los comandos y validaciones se pueden portar) |
| Perfiles demo y `CapabilityGate` | Proveedor de identidad (SSO), sesión de staff separada de `jg_session` y middleware |
| Outbox simulado | Proveedor de e-mail con cola y reintentos |
| Pagos ficticios | Lectura desde el repositorio de pagos real; reembolsos solo por el gateway en el servidor |
| Subidas en memoria | Almacenamiento de objetos con escaneo antivirus y validación completa |
| Seed `admin-demo.ts` | Importación de los datos reales de inquilinos |

---

## 10. Verificación

```bash
npm test          # incluye tests/admin-demo.test.ts (node:test, sin dependencias nuevas)
npm run typecheck
npm run lint
npm run build
```

Las pruebas cubren: validez del seed, recuperación ante JSON corrupto o versión vieja, que no se guarden contraseñas ni bytes, perfiles de solo lectura y de un solo edificio, feedback anónimo, pureza de los comandos, conflictos de reservas, límites de reembolso, pago de renta, reloj solo hacia adelante, alcance de anuncios, flujo de renovación, neutralización de fórmulas en CSV y el chequeo básico de PDF.
