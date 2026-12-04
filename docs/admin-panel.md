# Panel de Administración — Especificación de vistas

> Estado: **propuesta / diseño previo a implementación**.
> Objetivo: definir qué vistas tendrá el panel de admin de The Jay Group, qué datos muestra cada una, qué acciones permite y **cómo se refleja cada acción en el Resident Portal**, para que ambos lados siempre coincidan.

---

## 0. Índice

1. [Principios de diseño](#1-principios-de-diseño)
2. [Mapa de correspondencia Residente ↔ Admin](#2-mapa-de-correspondencia-residente--admin)
3. [Roles y permisos](#3-roles-y-permisos)
4. [Estructura de navegación y rutas](#4-estructura-de-navegación-y-rutas)
5. [Vistas en detalle](#5-vistas-en-detalle)
   - 5.1 Login
   - 5.2 Resumen (Dashboard)
   - 5.3 Inquilinos
   - 5.4 Ficha de inquilino / unidad
   - 5.5 Edificios y unidades
   - 5.6 Pagos — Renta
   - 5.7 Pagos — Tarjeta (Stripe)
   - 5.8 Reservas de espacios
   - 5.9 Llaves extra
   - 5.10 Renovaciones de contrato
   - 5.11 Detalle de renovación
   - 5.12 Documentos
   - 5.13 Anuncios
   - 5.14 Feedback
   - 5.15 Espacios / Amenities (configuración)
   - 5.16 Bandeja de notificaciones enviadas (Outbox)
   - 5.17 Registro de auditoría
   - 5.18 Configuración y usuarios staff
   - 5.19 Herramientas de demo
6. [Diccionario de estados (fuente única de verdad)](#6-diccionario-de-estados-fuente-única-de-verdad)
7. [Matriz de sincronización](#7-matriz-de-sincronización)
8. [Modelo de datos necesario](#8-modelo-de-datos-necesario)
9. [Cambios requeridos en el código actual](#9-cambios-requeridos-en-el-código-actual)
10. [Datos demo (sin base de datos real)](#10-datos-demo-sin-base-de-datos-real)
11. [Fases de implementación](#11-fases-de-implementación)
12. [Preguntas abiertas para la empresa](#12-preguntas-abiertas-para-la-empresa)

---

## 1. Principios de diseño

1. **Una sola fuente de verdad.** El admin y el portal del residente leen y escriben **los mismos repositorios** (`PortalRepository`, `PaymentRepository`, `RenewalRepository` y los nuevos que se definen aquí). El admin nunca tiene "su copia" de los datos.
2. **Mismas reglas de negocio.** Toda acción del staff pasa por las funciones de dominio que ya existen:
   - Pagos: `approveBooking`, `declineBooking`, `cancelBookingByResident`, `refundKeyRequest`, `releaseExpiredAuthorizations` (`src/lib/payments/actions.ts`).
   - Renovaciones: transiciones puras de `src/lib/renewals/state.ts` (`markEsignSentTransition`, `recordSignerSignedTransition`, `confirmVisitTransition`, `completeVisitTransition`, `approveUploadTransition`, `requestChangesTransition`, `countersignTransition`).
   - Precios: `src/lib/payments/pricing.ts`. **El admin no escribe montos a mano** salvo en reembolsos parciales, que se validan en el servidor.
3. **Mismos estados y etiquetas.** El texto que ve el residente ("Card hold placed — awaiting approval", "Paid", etc.) y la etiqueta que ve el staff salen del **mismo diccionario** (sección 6), no de strings sueltos.
4. **Toda acción deja rastro.** Cada cambio hecho por el staff agrega una entrada `audit` (quién, cuándo, qué, nota) y, cuando aplica, una notificación en el outbox.
5. **Revalidación cruzada.** Después de cada acción del admin se revalidan también las rutas del residente afectadas (`revalidatePath("/resident-portal/dashboard", "layout")`, etc.), igual que hace hoy `revalidateAllPortal()` en `src/lib/renewals/demo-actions.ts`.
6. **Preparado para datos reales.** Las vistas dependen de interfaces, no del almacenamiento en memoria. Cuando la empresa entregue la base de datos o el listado de inquilinos, solo se reemplaza el adaptador.
7. **Mismo lenguaje visual.** Se reutilizan los tokens `portal-*` de `globals.css`, los primitivos de `src/components/portal/ui` (Card, Button, Dialog, Pill) y `ToastProvider`. El admin es una variante "densa" del portal: más tablas, menos hero.
8. **Idioma de la interfaz:** inglés, igual que el portal del residente (el staff es de NY). Este documento está en español.

---

## 2. Mapa de correspondencia Residente ↔ Admin

| Resident Portal (hoy) | Ruta residente | Vista(s) admin que la gestionan | Qué hace el staff |
|---|---|---|---|
| Overview | `/resident-portal/dashboard` | Resumen, Ficha de inquilino | Ve lo mismo que el residente ("ver como residente") |
| Payments (renta + tarjeta) | `/dashboard/payments` | Pagos — Renta, Pagos — Tarjeta | Registra pagos de renta, aplica late fees, reembolsa cargos con tarjeta |
| Documents | `/dashboard/documents` | Documentos | Sube y publica documentos del edificio o privados por unidad |
| Lease renewal | `/dashboard/renewal` | Renovaciones, Detalle de renovación | Crea oferta, mueve etapas, confirma visitas, revisa uploads, contrafirma |
| Extra key | `/dashboard/extra-key` | Llaves extra | Marca "lista para recoger", "entregada", reembolsa |
| Book a space | `/dashboard/amenities` | Reservas de espacios, Espacios (config) | Aprueba (captura) o rechaza (libera) retenciones; configura precios y reglas |
| Feedback | `/dashboard/feedback` | Feedback | Lee, clasifica, responde y cierra |
| Announcements (card en Overview) | `/dashboard` | Anuncios | Crea, programa, segmenta y archiva anuncios |
| Notificaciones (campana) | Topbar | Outbox, y se generan desde todas las vistas | Cada acción staff genera notificación al residente |
| Demo controls (`PortalDemoPanel`) | Topbar (no prod) | Herramientas de demo | Se mantiene para el residente; el admin hace lo mismo "de verdad" |

---

## 3. Roles y permisos

En el demo todos entran como `admin`, pero el modelo de sesión incluye el rol desde el inicio.

| Permiso | `admin` | `manager` (leasing / property manager) | `staff` (front desk / doorman) | `readonly` |
|---|:-:|:-:|:-:|:-:|
| Ver resumen e inquilinos | ✅ | ✅ (solo sus edificios) | ✅ (solo su edificio) | ✅ |
| Editar ficha de inquilino | ✅ | ✅ | ❌ | ❌ |
| Aprobar / rechazar reservas | ✅ | ✅ | ❌ | ❌ |
| Reembolsos | ✅ | ✅ (hasta un límite, p. ej. $500) | ❌ | ❌ |
| Marcar llave lista / entregada | ✅ | ✅ | ✅ | ❌ |
| Gestionar renovaciones | ✅ | ✅ | ❌ | ❌ |
| Contrafirmar contrato | ✅ | ✅ (si es el manager asignado) | ❌ | ❌ |
| Publicar anuncios | ✅ | ✅ (sus edificios) | ❌ | ❌ |
| Subir documentos | ✅ | ✅ | ❌ | ❌ |
| Leer feedback | ✅ | ✅ | ✅ (solo no anónimo de su edificio) | ✅ |
| Configurar espacios / precios | ✅ | ❌ | ❌ | ❌ |
| Gestionar usuarios staff | ✅ | ❌ | ❌ | ❌ |
| Herramientas de demo | ✅ (solo fuera de producción) | ❌ | ❌ | ❌ |

**Alcance por edificio:** cada usuario staff tiene `buildingIds: string[]`. Todas las consultas del admin se filtran por ese alcance en el servidor, no solo en la interfaz.

---

## 4. Estructura de navegación y rutas

```
/admin/login                          → 5.1 Login
/admin                                → 5.2 Resumen
/admin/residents                      → 5.3 Inquilinos
/admin/residents/[residentId]         → 5.4 Ficha de inquilino (pestañas)
/admin/buildings                      → 5.5 Edificios y unidades
/admin/buildings/[buildingId]         →     Detalle de edificio (unidades)
/admin/payments/rent                  → 5.6 Pagos — Renta
/admin/payments/card                  → 5.7 Pagos — Tarjeta
/admin/payments/card/[paymentId]      →     Detalle de pago
/admin/bookings                       → 5.8 Reservas (lista + calendario)
/admin/bookings/[requestId]           →     Detalle de reserva
/admin/keys                           → 5.9 Llaves extra
/admin/renewals                       → 5.10 Renovaciones (pipeline)
/admin/renewals/[offerId]             → 5.11 Detalle de renovación
/admin/documents                      → 5.12 Documentos
/admin/announcements                  → 5.13 Anuncios
/admin/announcements/new              →      Crear anuncio
/admin/feedback                       → 5.14 Feedback
/admin/spaces                         → 5.15 Espacios / Amenities
/admin/outbox                         → 5.16 Notificaciones enviadas
/admin/audit                          → 5.17 Auditoría
/admin/settings                       → 5.18 Configuración y staff
/admin/demo                           → 5.19 Herramientas de demo (no prod)
```

**Sidebar (agrupado):**

```
● Overview
PEOPLE
  ○ Residents
  ○ Buildings & units
MONEY
  ○ Rent ledger
  ○ Card payments
OPERATIONS
  ○ Space bookings    (badge: pendientes de aprobar)
  ○ Extra keys        (badge: por preparar)
  ○ Lease renewals    (badge: requieren acción staff)
COMMUNICATION
  ○ Announcements
  ○ Documents
  ○ Feedback          (badge: no leídos)
SYSTEM
  ○ Spaces & pricing
  ○ Outbox
  ○ Audit log
  ○ Settings
  ○ Demo tools        (solo fuera de producción)
```

**Topbar:** selector de edificio ("All buildings" / uno), buscador global (inquilino, unidad, ID de pago, ref de renovación), campana con tareas del staff y menú de usuario.

**Protección:**
- `src/proxy.ts`: añadir `/admin/:path*` al `matcher` (excepto `/admin/login`) y comprobar la cookie `jg_admin_session`.
- `src/app/admin/(panel)/layout.tsx`: verificar la sesión real con `getAdminSession()` y su rol; si no hay, `redirect("/admin/login")`.
- `robots: { index: false, follow: false }` en todo `/admin`.

---

## 5. Vistas en detalle

Cada vista se describe con: **Propósito · Contenido · Filtros · Acciones · Efecto en el portal del residente · Fuente de datos.**

---

### 5.1 Login — `/admin/login`

- **Propósito:** acceso del staff, separado del login de residentes.
- **Contenido:** email, contraseña, "remember me". Mismo look que `LoginPanel` del residente, pero con fondo y título "Staff portal".
- **Comportamiento demo:** `AdminAuthProvider` simulado. Acepta cualquier email `@jaygroupny.com` o una lista de usuarios demo (sección 10) y les asigna un rol.
- **Seguridad:** cookie `jg_admin_session` (httpOnly, `path=/admin`), limpieza del parámetro `next` igual que `sanitizeNextPath` del residente. Límite de intentos (pendiente también en el residente).
- **Efecto en residente:** ninguno. Las sesiones son independientes.

---

### 5.2 Resumen (Dashboard) — `/admin`

- **Propósito:** saber qué requiere atención hoy.

- **Contenido:**
  1. **Tarjetas de indicadores** (filtradas por el edificio seleccionado):
     | Indicador | Cálculo | Clic → |
     |---|---|---|
     | Occupancy | unidades con contrato activo / total | Edificios |
     | Rent collected (mes actual) | suma pagos de renta del mes / renta esperada | Pagos — Renta |
     | Overdue rent | inquilinos con saldo > 0 después del día 5 | Pagos — Renta (filtro "Overdue") |
     | Bookings awaiting approval | requests `booking` en `pending_approval` | Reservas |
     | Holds expiring < 48 h | pagos `authorized` con `approvalDeadline` cercano | Reservas (ordenado por vencimiento) |
     | Keys to prepare | requests `key` en `paid_pending_pickup` | Llaves |
     | Renewals needing staff action | ofertas en `esign_requested`, `visit_requested`, `upload_review`, `countersign` | Renovaciones |
     | Leases ending in 90 days | contratos con `currentEndIso` ≤ hoy + 90 | Renovaciones (filtro "Not offered") |
     | Unread feedback | feedback con `status = new` | Feedback |
  2. **"My tasks" (cola de trabajo):** lista unificada y ordenada por urgencia de todo lo que espera acción del staff. Cada fila tiene un botón de acción rápida (Approve / Mark ready / Confirm visit…).
  3. **Actividad reciente:** últimos 20 eventos de auditoría (residentes y staff).
  4. **Calendario mini:** reservas de los próximos 7 días por espacio.
  5. **Cobro de renta:** gráfico de barras de los últimos 6 meses, cobrado vs esperado.
- **Acciones:** acciones rápidas de la cola (abren el mismo diálogo de confirmación que la vista detallada).
- **Efecto en residente:** las acciones rápidas producen exactamente el mismo efecto que en su vista respectiva.
- **Fuente:** agregaciones sobre todos los repositorios. Conviene crear `src/lib/admin/metrics.ts` con funciones puras y testeables.

---

### 5.3 Inquilinos — `/admin/residents`

- **Propósito:** directorio de todos los residentes.
- **Contenido (tabla):**
  | Columna | Ejemplo |
  |---|---|
  | Residente (avatar con iniciales + nombre) | Daniel Reyes |
  | Co-residentes | + Ana Reyes |
  | Edificio · Unidad | The Fleet Brooklyn · 14C |
  | Estado | Active / Notice given / Moving out / Former / Invited (sin activar portal) |
  | Renta mensual | $3,250 |
  | Saldo | $0 · o en rojo $3,300 (incluye late fee) |
  | Autopay | On / Off |
  | Fin de contrato | Aug 31, 2027 |
  | Renovación | etiqueta corta de `renewalStatusSummary().shortLabel` |
  | Último acceso al portal | Dec 3, 2026 |
- **Filtros:** edificio, estado, saldo (al día / vencido), autopay, renovación (etapa), fin de contrato (rango), buscador por nombre / email / unidad / número de cuenta (`JG-104827`).
- **Acciones:**
  - Abrir ficha.
  - **Invitar al portal** (envía email de activación; en demo va al Outbox).
  - **Añadir residente** (formulario manual; útil mientras no hay integración).
  - **Importar CSV** (para cuando la empresa entregue el listado; ver sección 10).
  - Exportar CSV.
- **Efecto en residente:** un residente con estado `Former` no puede iniciar sesión; `Invited` recibe el email de activación.
- **Fuente:** nuevo `ResidentRepository` + `LeaseRepository` + saldos calculados desde `RentLedgerRepository`.

---

### 5.4 Ficha de inquilino / unidad — `/admin/residents/[residentId]`

- **Propósito:** ver todo lo de un hogar (household/lease) en un solo lugar. Es el **espejo** del portal del residente.
- **Encabezado:** foto del edificio, nombre, unidad, número de cuenta, estado, chips (Autopay, Renewal stage), botones:
  - **"View as resident"**: abre el portal del residente en modo lectura con los datos de este inquilino (en demo: cambia el residente activo, ver sección 9).
  - **Send message** (email en el outbox).
- **Pestañas:**
  | Pestaña | Contenido | Corresponde a (residente) |
  |---|---|---|
  | Overview | Datos de contacto, co-residentes, contrato actual (inicio, fin, renta, depósito), avisos activos que ve el residente, notificaciones pendientes | Overview |
  | Payments | Ledger de renta + pagos con tarjeta de este residente, con las mismas acciones que 5.6 y 5.7 | Payments |
  | Documents | Documentos privados de la unidad + documentos de edificio que ve; subir documento privado | Documents |
  | Renewal | Tarjeta de la oferta actual con acceso directo a 5.11 | Lease renewal |
  | Requests | Llaves y reservas de este residente con sus acciones | Extra key / Book a space |
  | Feedback | Mensajes no anónimos de este residente | Feedback |
  | Activity | Auditoría filtrada por este residente/lease | — |
- **Acciones de edición:** cambiar email/teléfono, añadir/quitar co-residente, activar/desactivar autopay (solo informativo en demo), cambiar estado.
- **Efecto en residente:** cambios de contacto se ven en su perfil; un co-residente añadido aparece en `residents` de la oferta de renovación y como firmante.

---

### 5.5 Edificios y unidades — `/admin/buildings`

- **Propósito:** inventario de edificios y unidades, y ocupación.
- **Contenido:**
  - Lista de edificios (de `src/lib/data/buildings.ts`: 99 Fleet Place, The Fleet Brooklyn, Inwood Living, The Dome Greenpoint, Sunrose Tower, 1889 Atlantic Avenue, Greenpoint Waterfront) con: nº de unidades, ocupación %, renta promedio, manager asignado, teléfono/email del equipo del edificio.
  - Detalle `/admin/buildings/[id]`: grilla de unidades por piso (ocupada / vacante / aviso de salida), espacios del edificio, equipo (`buildingTeam`), documentos de edificio.
- **Acciones:** editar datos de contacto del edificio, asignar manager, marcar unidad vacante/ocupada.
- **Efecto en residente:** el teléfono/email del equipo es el que aparece en el portal (`buildingTeam`); el manager asignado es quien aparece en la renovación (`RenewalOffer.manager`).

---

### 5.6 Pagos — Renta — `/admin/payments/rent`

> Hoy el historial de renta del residente es estático (`portalDemoData.paymentHistory`). Esta vista lo convierte en un **ledger** real (en memoria), y el portal del residente pasa a leerlo de ahí.

- **Propósito:** controlar la renta mensual: lo esperado, lo cobrado y lo vencido.
- **Contenido:**
  - Selector de mes.
  - Tabla por lease: residente, unidad, renta, monto pagado, fecha de pago, método (Autopay ACH / Manual / Other), estado (`Paid`, `Partial`, `Due`, `Overdue`, `Late fee applied`), saldo.
  - Totales: esperado, cobrado, pendiente, % de cobro.
- **Filtros:** edificio, estado, método.
- **Acciones:**
  - **Record payment** (registrar un pago manual: monto, fecha, método, nota).
  - **Apply late fee** ($50 después del día 5, regla del anuncio "Rent policy"; se puede automatizar con un botón "Run late-fee check").
  - **Waive fee** (con motivo obligatorio).
  - **Send reminder** (email al residente).
  - Exportar CSV del mes.
- **Efecto en residente:** el pago aparece en *Payments → History* con el mismo monto, fecha y estado; un late fee aparece como línea separada; el "Next due" del Overview se recalcula.
- **Fuente:** nuevo `RentLedgerRepository` (sección 8).
- **Nota:** el cobro real de renta se hace hoy fuera del portal (Manage Go, `buildingTeam.manageGoUrl`). En demo, el ledger es manual; en producción se integra o se importa de ese sistema. **Pregunta abierta.**

---

### 5.7 Pagos — Tarjeta (Stripe) — `/admin/payments/card`

- **Propósito:** todos los `PaymentRecord` (llaves y reservas) con su ciclo de vida en Stripe.
- **Contenido (tabla):** fecha, residente, unidad, concepto (`extra_key` / `space_booking`), monto, reembolsado, estado (`PaymentStatus`), tarjeta (`cardBrand •••• cardLast4`), `approvalDeadline`, marca `needsReview` (disputa).
- **Filtros:** propósito, estado, edificio, rango de fechas, "solo con disputa".
- **Detalle `/admin/payments/card/[paymentId]`:**
  - Línea de tiempo con `events[]` (creado, checkout completado, autorizado, capturado, liberado, reembolsado, webhook recibido, con `stripeEventId`).
  - Desglose de `lineItems`.
  - Enlace a la solicitud asociada (`requestId`) y al residente.
  - Enlace "Open in Stripe Dashboard" (solo modo `stripe`).
- **Acciones (según estado):**
  | Estado | Acciones disponibles | Función de dominio |
  |---|---|---|
  | `authorized` | Approve & capture · Decline & release | `approveBooking` / `declineBooking` |
  | `paid` (llave) | Refund (total o parcial) | `refundKeyRequest` |
  | `captured` (reserva) | Refund según política / monto libre | reembolso con `pricing.ts` |
  | `pending_payment` | Expire checkout | `gateway.expireCheckout` |
  | `needsReview` | Marcar revisado + nota | nuevo |
- **Efecto en residente:** el estado y la etiqueta de su solicitud cambian (ver sección 6), el pago aparece o se actualiza en *Payments → Card payments*, y se genera notificación.
- **Fuente:** `PaymentRepository.listAll()` (ya existe) + `PortalRepository` para enlazar la solicitud.

---

### 5.8 Reservas de espacios — `/admin/bookings`

- **Propósito:** gestionar las reservas hechas en *Book a space*.
- **Dos modos de vista:**
  1. **Lista:** fecha del evento, horario (`startHour` + `durationHours`), espacio, residente/unidad, invitados (`guests`), total, estado, vencimiento de aprobación (`approvalDeadlineIso`, con cuenta regresiva y color rojo < 48 h), versión del acuerdo aceptada (`agreementVersion`, `agreementAcceptedAtIso`).
  2. **Calendario:** semana/mes por espacio (Rooftop terrace, Resident lounge, Game room, Fitness center). Bloques coloreados por estado. Sirve para detectar choques de horario.
- **Filtros:** espacio, estado, rango de fechas, edificio.
- **Detalle `/admin/bookings/[requestId]`:** todos los datos de la solicitud, el pago asociado (link a 5.7), la auditoría de la solicitud (`audit[]`), el acuerdo del Lounge aceptado (enlace al PDF `public/documents/the-fleet-resident-lounge-agreement.pdf`), checklist operativa (lista de invitados recibida 48 h antes, depósito/limpieza, check-out).
- **Acciones:**
  | Estado de la reserva | Acción | Resultado |
  |---|---|---|
  | `requested` (espacio gratuito) | Approve / Decline | `approved` / `declined` (sin Stripe) |
  | `pending_approval` (retención) | **Approve & charge** | captura → `approved`, pago `captured` |
  | `pending_approval` | **Decline & release** (motivo obligatorio → `declineReason`) | `declined`, pago `released` |
  | `approved` | Cancel on behalf of resident | misma lógica que `cancelBookingByResident` (reembolso según `freeCancellationDays` / `lateCancellationFeeCents`) |
  | `approved` (después del evento) | Charge overtime (incrementos de 15 min, $62.50) | nuevo cobro (fase posterior) |
  | cualquiera | Add internal note | solo en `audit` |
- **Validaciones:** al aprobar, avisar si hay otra reserva aprobada que se solapa en el mismo espacio.
- **Efecto en residente:** en *Book a space → Your bookings* el estado cambia; si se rechaza, ve el motivo; recibe notificación en la campana y email.
- **Fuente:** `PortalRepository.listRequests("booking")` + `PaymentRepository`.

---

### 5.9 Llaves extra — `/admin/keys`

- **Propósito:** preparar y entregar las llaves pagadas en *Extra key*.
- **Contenido (tabla tipo kanban o lista con pestañas):**
  | Columna | Estado interno |
  |---|---|
  | Awaiting payment | `pending_payment` |
  | To prepare | `paid_pending_pickup` |
  | Ready for pickup | **nuevo** `ready_for_pickup` |
  | Picked up | **nuevo** `picked_up` |
  | Not completed / Refunded | `payment_not_completed` / `refunded` |
- Cada tarjeta: residente, unidad, tipo (`apartment` / `mailbox` / `fob`), cantidad (1–4), total, fecha de solicitud, "días desde el pago" (SLA: `pickupWindowLabel` = 2 días hábiles).
- **Acciones:** Mark ready (notifica al residente), Mark picked up (con nombre de quien recoge), Refund (`refundKeyRequest`), Add note.
- **Efecto en residente:** en *Extra key* la solicitud pasa de "Paid" a "Ready for pickup" y luego a "Picked up"; notificación al pasar a "Ready".
- **Fuente:** `PortalRepository.listRequests("key")` + `PaymentRepository`.

---

### 5.10 Renovaciones de contrato — `/admin/renewals`

- **Propósito:** ver todas las renovaciones como un **pipeline** y saber cuáles esperan al staff.
- **Vista kanban por fase** (columnas agrupando `RenewalStage`):
  | Columna | Etapas | ¿Quién debe actuar? |
  |---|---|---|
  | Not offered | `not_due` | Staff (crear oferta cuando faltan ~120 días) |
  | Offer sent | `offer` | Residente |
  | Choosing method | `method` | Residente |
  | E-sign | `esign_requested` (staff), `esign_sent` (residentes) | Mixto |
  | Visit | `visit_requested` (staff), `visit_scheduled` (staff tras la visita) | Staff |
  | Upload | `upload` (residente), `upload_review` (staff), `changes` (residente) | Mixto |
  | Countersign | `countersign` | Staff (manager) |
  | Renewed | `completed` | — |
  | Not renewing | `declined` | Staff (preparar salida) |
- **Vista tabla alternativa:** ref (`JG-REN-1042`), unidad, residentes, fin de contrato, opción aceptada (12/24 meses, renta), método, etapa, "responder antes de" (`respondByIso`), "firmar antes de" (`signByIso`), días restantes, ¿visto por el residente? (`viewedAtIso`).
- **Filtros:** edificio, etapa, "requiere acción staff", vence en N días.
- **Acciones masivas:** crear ofertas para todos los contratos que vencen en un rango.
- **Efecto en residente:** cada movimiento se refleja en *Lease renewal* (la vista se deriva con `deriveView`) y en la notificación/banner del Overview (`renewalStatusSummary`).
- **Fuente:** `RenewalRepository` (hoy guarda **una sola oferta**; se debe ampliar a varias, ver sección 9).

---

### 5.11 Detalle de renovación — `/admin/renewals/[offerId]`

- **Propósito:** trabajar una renovación concreta. Es la versión "staff" de la pantalla de renovación del residente.
- **Secciones:**
  1. **Encabezado:** ref, unidad, edificio, foto, manager asignado, etapa actual con la misma etiqueta que ve el residente.
  2. **Términos de la oferta:** renta actual, opciones (12 y 24 meses: renta, inicio, fin, `fixedUntilLabel`), opción elegida/aceptada. Editable **solo en `not_due` u `offer`** (crear/editar oferta).
  3. **Firmantes:** lista de `signers` con estado firmado / recordatorio enviado.
  4. **Método de firma** y su panel:
     - **E-sign:** botón "Mark sent via Dropbox Sign" (`markEsignSentTransition`), "Record signature" por firmante (`recordSignerSignedTransition`), reenviar si el residente reporta email no recibido (`reportEmailNotReceived` / `requestEmailCorrection`).
     - **Visit:** fecha/ventana solicitada, teléfono, idioma, asistentes, notas; botones "Confirm visit" (`confirmVisitTransition`), "Propose another time", "Mark signed at visit" (`completeVisitTransition`); descargar `.ics`.
     - **Upload:** versiones subidas (`uploads[]`) con descarga de cada archivo; "Approve" (`approveUploadTransition`) o "Request changes" (`requestChangesTransition`) con motivos (`changeReasons`) y comentario.
  5. **Contrafirma:** "Countersign" (`countersignTransition`) → `completed`; genera el contrato firmado descargable (`/dashboard/renewal/signed-lease`).
  6. **Preguntas del residente:** mensajes enviados con `askManager`, con caja de respuesta.
  7. **Motivo de no renovación** si `declined` (`declineReason`).
  8. **Línea de tiempo** con `AuditEvent[]` (`fromStage → toStage`, actor, detalle).
- **Acciones solo visibles en la etapa correcta.** La tabla `STAFF_ACTIONS_BY_STAGE` de `PortalDemoPanel.tsx` ya define cuáles; se mueve a `src/lib/renewals/rules.ts` para compartirla entre el demo y el admin.
- **Efecto en residente:** inmediato en *Lease renewal*, *Documents* (contrato firmado), Overview y notificaciones; cada paso envía email (outbox).

---

### 5.12 Documentos — `/admin/documents`

> Hoy los documentos son estáticos (`portalDemoData.documents`). Esta vista los convierte en registros gestionables.

- **Propósito:** publicar documentos del edificio y documentos privados por unidad.
- **Contenido:** dos pestañas.
  - **Building documents** (`group: "bld"`): House rules, Move-in guide, Amenity guidelines, Emergency procedures… Columnas: título, edificio(s), última actualización, `flag` ("Keep handy"), visible sí/no, descargas.
  - **Lease documents** (`group: "lease"`): por unidad/residente: lease agreement, renewal form, contrato renovado firmado, recibos.
- **Acciones:** subir (PDF, máx. 10 MB, validación de contenido real igual que `validateFileMagicBytes`), reemplazar versión, editar título/meta/flag, publicar/ocultar, asignar a edificio(s) o a una unidad, marcar como "lead" (destacado).
- **Efecto en residente:** el documento aparece/desaparece en *Documents* con el mismo título y meta; los recibos de pagos con tarjeta (`/documents/receipt/[id]`) se listan automáticamente.
- **Fuente:** nuevo `DocumentRepository` + reutiliza `FileStorage` de renewals.

---

### 5.13 Anuncios — `/admin/announcements`

> Hoy los anuncios son estáticos (`portalDemoData.announcements`). Pasan a ser registros.

- **Propósito:** comunicar avisos a los residentes (cortes de agua, horarios, temporada de calefacción, políticas).
- **Lista:** título, categoría (Maintenance, Office hours, Heat season, Rent policy, Event, Other), ícono (`droplet`, `calendar`, `thermometer`…), edificios / pisos destinatarios, estado (Draft / Scheduled / Published / Expired / Archived), fecha de publicación y de expiración, "destacado", % de leídos.
- **Crear/editar `/admin/announcements/new`:**
  - Campos: categoría, ícono, título, descripción, fecha visible (`dateLabel`), destacado (solo uno a la vez: es la tarjeta grande tipo "Rent is due on the 1st"), con monto y notas opcionales para el destacado.
  - Segmentación: todos / edificio(s) / rango de pisos (ej. "Floors 10–16") / unidades concretas.
  - Programación: publicar ahora / en fecha; expirar en fecha.
  - Opción "también enviar por email".
  - **Vista previa** usando el componente real `AnnouncementsCard`.
- **Efecto en residente:** aparece en la tarjeta de anuncios del Overview, marcado como no leído (`unread`); al abrirlo se registra la lectura (para el % de leídos).
- **Fuente:** nuevo `AnnouncementRepository` + `AnnouncementReadRepository` (lecturas por residente).

---

### 5.14 Feedback — `/admin/feedback`

- **Propósito:** leer y gestionar lo enviado desde *Feedback*.
- **Contenido:** lista con rating (1–5 con las etiquetas `Poor…Excellent`), tema (`Amenities`, `Maintenance`, `Building team`, `Noise`, `Packages and mail`, `Other`), extracto del mensaje, residente/unidad (o "Anonymous"), fecha, estado.
- **Métricas arriba:** rating promedio (30 días), distribución por tema, nº sin leer.
- **Estados de gestión (nuevos):** `new` → `in_review` → `resolved` / `archived`.
- **Acciones:** marcar leído, asignar a un miembro del staff, cambiar estado, nota interna, **responder** (solo si no es anónimo; envía email y aparece como notificación).
- **Privacidad:** si `anonymous = true`, **nunca** se muestra el residente, ni siquiera a `admin`. Solo se muestra el edificio.
- **Efecto en residente:** si se responde, recibe la respuesta en notificaciones/email. (Opcional: en *Feedback* ver "Your past feedback" con su estado.)
- **Fuente:** `PortalRepository` (hoy solo tiene `addFeedback`; hay que añadir `listFeedback` y `updateFeedback`).

---

### 5.15 Espacios / Amenities — `/admin/spaces`

- **Propósito:** configurar los espacios reservables y sus reglas. Hoy están fijos en `portalDemoData.spaces`.
- **Contenido por espacio:** nombre, categoría, edificio, horario (`openHour`–`closeHour`, `hoursLabel`), ícono, activo sí/no, y para los de pago, `pricing`: tarifa por hora, mínimo de horas, limpieza, máximo de invitados, incrementos de overtime, cargo por cancelación tardía, días de cancelación gratis.
- **Configuración del formulario de reserva:** horas de inicio disponibles (`startHours`), duraciones (`durations`), rangos de invitados (`guestRanges`).
- **Bloqueos:** fechas/horas no reservables (mantenimiento, eventos del edificio).
- **Reglas y acuerdo:** `loungeFacts`, `loungeRules` y versión del acuerdo (`loungeAgreementData`). Cambiar el acuerdo crea una **nueva versión**; las reservas existentes conservan la versión que aceptaron.
- **Efecto en residente:** el formulario de *Book a space* y el cálculo de precio (`pricing.ts`) usan esta configuración. **Los cambios de precio solo afectan reservas nuevas.**
- **Fuente:** nuevo `SpaceRepository` (al inicio sembrado con los valores actuales).

---

### 5.16 Notificaciones enviadas (Outbox) — `/admin/outbox`

- **Propósito:** ver qué correos/notificaciones salieron (en demo no se envían de verdad).
- **Contenido:** para, asunto, cuerpo, fecha, origen (renovación, reserva, llave, anuncio, feedback), estado (`queued` / `sent` / `failed`).
- **Acciones:** ver el contenido, reenviar.
- **Fuente:** `NotificationService.listOutbox()` (ya existe en `src/lib/renewals/index.ts`); se generaliza para todo el portal.

---

### 5.17 Registro de auditoría — `/admin/audit`

- **Propósito:** saber quién hizo qué y cuándo.
- **Contenido:** fecha, actor (`resident:dr`, `staff:mimi`, `system`, `stripe:webhook`), entidad (payment, request, renewal, announcement, document, resident), acción, detalle, antes/después.
- **Filtros:** actor, entidad, edificio, rango de fechas, ID.
- **Fuente:** unifica `RenewalRepository.getAuditLog`, `PortalRequestRecord.audit[]` y `PaymentRecord.events[]` en una vista; a futuro, una tabla única `audit_log`.

---

### 5.18 Configuración y usuarios staff — `/admin/settings`

- **Pestañas:**
  - **Staff users:** nombre, email, rol, edificios asignados, activo; invitar / desactivar.
  - **Policies:** `BOOKING_APPROVAL_DAYS` (hoy variable de entorno, pendiente de confirmar con la empresa), late fee ($50, día 5), SLA de llaves (2 días hábiles), precio por llave ($25), máximo de llaves (4), días antes del vencimiento para ofrecer renovación.
  - **Payments:** modo actual (`mock` / `stripe`), estado del webhook, nombre que aparece en Checkout ("The Jay Group" vs nombre del edificio, pregunta abierta).
  - **Email templates:** textos de las notificaciones.
- **Efecto en residente:** las políticas cambian textos y reglas del portal (p. ej., precio de la llave en *Extra key*).

---

### 5.19 Herramientas de demo — `/admin/demo` (solo fuera de producción)

- Reiniciar todos los datos al estado inicial sembrado (`demoResetPortal` + nuevos repos).
- Cambiar la "fecha de hoy" del demo (`clock.ts`).
- Simular eventos: residente paga una reserva, webhook de disputa, retención vencida (`demoExpireHoldsNowAction`).
- Saltar una renovación a cualquier etapa (`demoJumpStage`).
- Generar N solicitudes aleatorias para poblar las tablas.
- Cambiar el residente con el que se ve el portal ("View as").

---

## 6. Diccionario de estados (fuente única de verdad)

Crear `src/lib/portal/status.ts` con un mapa por estado: `{ residentLabel, adminLabel, tone, staffActionRequired }`. El portal y el admin **usan solo este archivo**.

### 6.1 Reservas (`BookingLifecycleStatus`)

| Estado | Etiqueta residente | Etiqueta admin | Tono | ¿Acción staff? |
|---|---|---|---|---|
| `requested` | Requested | New request | info | ✅ (gratuitos) |
| `pending_payment` | Payment pending | Awaiting card | neutral | ❌ |
| `pending_approval` | Card hold placed — awaiting approval | Hold placed · approve by {fecha} | warn | ✅ |
| `approved` | Approved — charged {total} | Approved · captured | ok | ❌ |
| `declined` | Declined — hold released | Declined · released | err | ❌ |
| `cancelled` | Cancelled | Cancelled by resident / by staff | neutral | ❌ |
| `payment_not_completed` | Payment not completed | Checkout abandoned | neutral | ❌ |

### 6.2 Llaves (`KeyLifecycleStatus`)

| Estado | Etiqueta residente | Etiqueta admin | ¿Acción staff? |
|---|---|---|---|
| `pending_payment` | Payment pending | Awaiting payment | ❌ |
| `paid_pending_pickup` | Paid | To prepare | ✅ |
| `ready_for_pickup` *(nuevo)* | Ready for pickup | Ready · waiting resident | ❌ |
| `picked_up` *(nuevo)* | Picked up | Delivered | ❌ |
| `payment_not_completed` | Payment not completed | Checkout abandoned | ❌ |
| `refunded` | Refunded | Refunded | ❌ |

### 6.3 Pagos con tarjeta (`PaymentStatus`)

`pending_payment`, `paid`, `authorized`, `captured`, `released`, `expired`, `failed`, `refunded`, `partially_refunded` — se usan tal cual; el admin los muestra con badge de color y el residente con la etiqueta de la solicitud asociada.

### 6.4 Renovaciones (`RenewalStage`)

Se reutiliza `renewalStatusSummary()` para la etiqueta del residente y se añade `renewalStaffSummary()` en `rules.ts`:

| Etapa | Residente ve (resumen) | Admin ve | ¿Acción staff? |
|---|---|---|---|
| `not_due` | Renewal offer expected {estOfferLabel} | Not offered yet | ✅ (cuando toque) |
| `offer` | Your renewal offer is ready | Offer sent · waiting resident | ❌ |
| `method` | Choose how to sign | Accepted · choosing method | ❌ |
| `esign_requested` | E-sign requested | Send e-sign envelope | ✅ |
| `esign_sent` | Sign via email | Waiting signatures (x/y) | ❌ |
| `visit_requested` | Visit requested | Confirm visit | ✅ |
| `visit_scheduled` | Visit confirmed | Visit on {fecha} · mark signed | ✅ |
| `upload` | Download, sign & upload | Waiting upload | ❌ |
| `upload_review` | Upload under review | Review upload | ✅ |
| `changes` | Changes requested | Changes requested · waiting resident | ❌ |
| `countersign` | Awaiting final signature | Countersign | ✅ |
| `completed` | Renewed | Renewed | ❌ |
| `declined` | Not renewing | Not renewing · plan move-out | ✅ |

### 6.5 Renta (nuevo)

`due`, `paid`, `partial`, `overdue`, `late_fee_applied`, `waived`.

### 6.6 Feedback (nuevo)

`new`, `in_review`, `resolved`, `archived`. El residente solo ve "Received" / "Resolved".

---

## 7. Matriz de sincronización

Qué dispara cada lado y qué ve el otro. Toda fila implica: **auditoría + revalidación de rutas + (si aplica) notificación**.

### 7.1 Residente → Admin

| Acción del residente | Dónde aparece en el admin |
|---|---|
| Solicita llave y paga | Llaves ("To prepare"), Pagos — Tarjeta (`paid`), contador del Resumen |
| Abandona el checkout de una llave | Llaves ("Checkout abandoned"), pago `expired` |
| Reserva espacio gratuito | Reservas (`requested`), cola "My tasks" |
| Reserva Lounge y se retiene la tarjeta | Reservas (`pending_approval` con cuenta regresiva), Pagos (`authorized`), Resumen |
| Cancela una reserva | Reservas (`cancelled`), Pagos (`released` o `refunded`/`partially_refunded`) |
| Acepta la oferta de renovación | Renovaciones (columna "Choosing method") |
| Elige e-sign | Renovaciones ("Send e-sign envelope", acción staff) |
| Pide visita | Renovaciones ("Confirm visit"), calendario |
| Sube contrato firmado | Renovaciones ("Review upload") |
| Reporta que no le llegó el email | Detalle de renovación (alerta) |
| Pregunta al manager (`askManager`) | Detalle de renovación → Preguntas; tarea del manager |
| No renueva | Renovaciones ("Not renewing"), ficha del inquilino (estado "Notice given") |
| Envía feedback | Feedback (`new`) |
| Lee un anuncio | % de leídos del anuncio |
| Inicia sesión | "Último acceso" en Inquilinos |

### 7.2 Admin → Residente

| Acción del staff | Qué ve el residente |
|---|---|
| Aprueba reserva con retención | *Book a space*: "Approved — charged $X"; notificación; recibo en *Documents*/*Payments* |
| Rechaza reserva | "Declined — hold released" + motivo; notificación |
| Cancela reserva por el residente | "Cancelled" + reembolso según política |
| Marca llave lista | *Extra key*: "Ready for pickup"; notificación |
| Marca llave entregada | "Picked up" |
| Reembolsa | Estado "Refunded" y línea de reembolso en *Payments* |
| Registra pago de renta | *Payments → History* nueva fila "Paid"; "Next due" se actualiza |
| Aplica late fee | Nueva línea en *Payments*; saldo en Overview |
| Crea oferta de renovación | *Lease renewal*: pasa de "not_due" a "offer"; banner en Overview; email |
| Envía e-sign / confirma visita / aprueba upload / pide cambios / contrafirma | Cambia la vista de *Lease renewal* a la etapa correspondiente; email |
| Publica anuncio | Aparece en la tarjeta de anuncios (no leído) |
| Sube documento | Aparece en *Documents* |
| Responde feedback | Notificación/email con la respuesta |
| Cambia precio de un espacio | Formulario de *Book a space* muestra el nuevo precio (solo reservas nuevas) |
| Desactiva un residente | No puede iniciar sesión |

---

## 8. Modelo de datos necesario

Repositorios nuevos (interfaz + adaptador en memoria sembrado), siguiendo el patrón de `src/lib/portal/repository.ts`:

```ts
// src/lib/admin/types.ts (borrador)

interface Building {
  id: string; name: string; address: string; neighborhood: string;
  photoUrl: string; managerStaffId: string;
  team: { phone: string; email: string };
}

interface Unit {
  id: string; buildingId: string; label: string; floor: number;
  bedrooms: number; status: "occupied" | "vacant" | "notice";
}

interface Resident {
  id: string; firstName: string; lastName: string; fullName: string;
  initials: string; email: string; phone?: string;
  leaseId: string; isPrimary: boolean;
  portalStatus: "invited" | "active" | "disabled";
  status: "active" | "notice" | "moving_out" | "former";
  lastLoginIso?: string;
}

interface Lease {
  id: string; unitId: string; residentIds: string[];
  accountNumber: string; startIso: string; endIso: string;
  monthlyRentCents: number; depositCents: number;
  autopayEnabled: boolean; bankLabel?: string;
}

interface RentLedgerEntry {
  id: string; leaseId: string; period: string; // "2026-12"
  kind: "rent" | "late_fee" | "credit" | "payment";
  amountCents: number; dateIso: string;
  method?: "ach_autopay" | "manual" | "other";
  status: "due" | "paid" | "partial" | "overdue" | "waived";
  note?: string; createdBy: string;
}

interface Announcement {
  id: string; category: string; icon: string;
  title: string; description: string; dateLabel: string;
  featured: boolean; featuredExtra?: { amount: string; noteLines: string[] };
  audience: { buildingIds: string[] | "all"; floors?: [number, number]; unitIds?: string[] };
  publishAtIso: string; expireAtIso?: string;
  status: "draft" | "scheduled" | "published" | "expired" | "archived";
  sendEmail: boolean; createdBy: string;
}

interface DocumentRecord {
  id: string; group: "lease" | "bld"; title: string; meta: string;
  buildingIds?: string[]; leaseId?: string; fileId: string;
  lead?: boolean; flag?: string; visible: boolean; updatedAtIso: string;
}

interface StaffUser {
  id: string; name: string; initials: string; email: string;
  role: "admin" | "manager" | "staff" | "readonly";
  buildingIds: string[] | "all"; active: boolean;
}
```

Cambios a registros existentes:

- `PortalRequestRecord`: añadir `leaseId`, `buildingId`; estados nuevos de llave (`ready_for_pickup`, `picked_up`); `pickedUpBy?`, `internalNotes?`.
- `PortalFeedbackRecord`: añadir `buildingId`, `status`, `assignedTo?`, `reply?`, `internalNotes?`.
- `RenewalOffer`: ya tiene `leaseId`; añadir `buildingId` y `managerStaffId`; preguntas al manager como lista (`questions[]`).
- `PaymentRecord`: ya tiene `residentId` y `unitLabel`; añadir `leaseId`, `buildingId`, `reviewedBy?`.

---

## 9. Cambios requeridos en el código actual

Para que admin y residente coincidan, el portal debe dejar de leer datos fijos:

| Hoy | Problema | Cambio |
|---|---|---|
| `portalDemoData.primaryResident` usado directo en páginas y acciones (`resolveResidentContext` en `src/lib/portal/actions.ts`) | Solo existe un residente | `getCurrentResident(session)` → busca en `ResidentRepository` por email de la sesión; en demo, si el email no existe, se usa el residente demo `dr` |
| `getRenewalRepository().getOffer(portalDemoData.leaseId)` | El store guarda **una** oferta | Store como `Map<leaseId, RenewalOffer>`; `listOffers()`; el residente pide la de su `leaseId` |
| `portalDemoData.paymentHistory` | Historial de renta estático | Leer de `RentLedgerRepository` |
| `portalDemoData.documents` | Documentos estáticos | Leer de `DocumentRepository` filtrando por edificio + lease |
| `portalDemoData.announcements` | Anuncios estáticos | Leer de `AnnouncementRepository` filtrando por audiencia y fecha |
| `portalDemoData.spaces` / `keys` | Configuración fija | Leer de `SpaceRepository` / settings |
| `PortalRepository` sin `listFeedback` | El admin no puede leer feedback | Añadir `listFeedback`, `updateFeedback` |
| `listRequests(kind, residentId)` incluye registros sin `residentId` | Mezclaría solicitudes de varios residentes | Exigir `residentId`/`leaseId` en todos los registros nuevos |
| `STAFF_ACTIONS_BY_STAGE` en `PortalDemoPanel.tsx` | Reglas en un componente | Mover a `src/lib/renewals/rules.ts` |
| Acciones staff de renovación solo en `demo-actions.ts` (con `assertDemoEnabled`) | No sirven en producción | Crear `src/lib/admin/actions/*.ts` con permisos por rol; el demo panel las reutiliza |
| Etiquetas de estado como strings sueltos (`status: "Payment pending"`) | Admin y residente pueden divergir | Usar el diccionario de `src/lib/portal/status.ts` |
| `revalidateAllPortal()` | Solo revalida residente | `revalidatePortalAndAdmin()` que revalida ambos |

**Regla de compatibilidad:** con los datos sembrados, el portal del residente demo (Daniel Reyes, The Fleet Brooklyn 14C) debe verse **idéntico** a como se ve hoy.

---

## 10. Datos demo (sin base de datos real)

Mientras la empresa no entregue datos:

1. **Archivo semilla** `src/lib/data/admin-seed.ts`:
   - 7 edificios (de `buildings.ts`), con 6–12 unidades cada uno (≈ 60 unidades).
   - ≈ 45 leases activos, 5 vacantes, 3 con aviso de salida.
   - Nombres y emails ficticios (`@example.com`); Daniel y Ana Reyes en The Fleet Brooklyn 14C, **exactamente** con los valores actuales de `portal-demo.ts` y `renewals-demo.ts`.
   - Ledger de renta de los últimos 6 meses (≈ 90 % pagado, algunos parciales y vencidos).
   - 10–15 reservas en distintos estados y 6–8 solicitudes de llaves.
   - Renovaciones repartidas por todas las etapas del pipeline.
   - 15–20 feedbacks (algunos anónimos), 5 anuncios, documentos del edificio.
   - 4 usuarios staff: `admin@jaygroupny.com` (admin), `mimi@jaygroupny.com` (manager, The Fleet), `frontdesk.fleet@jaygroupny.com` (staff), `viewer@jaygroupny.com` (readonly).
2. **Generación determinista:** usar una semilla fija para que los datos sean siempre los mismos y las capturas/demos sean reproducibles.
3. **Persistencia:** en memoria (`globalThis`), igual que hoy. Se reinicia al reiniciar el servidor; botón "Reset demo" en 5.19. *Si se necesita una URL compartida estable, sustituir los adaptadores por SQLite/Postgres sin tocar las vistas.*
4. **Importación futura:** el importador CSV de 5.3 debe aceptar como mínimo: `building, unit, first_name, last_name, email, phone, lease_start, lease_end, monthly_rent, account_number, is_primary`. Validación fila por fila con reporte de errores antes de confirmar.
5. **Marcado visual:** banner "Demo data" en el admin mientras se use la semilla.

---

## 11. Fases de implementación

| Fase | Contenido | Resultado visible |
|---|---|---|
| **0. Base compartida** | Tipos nuevos, `ResidentRepository`, `LeaseRepository`, semilla, `getCurrentResident`, ofertas de renovación por lease, diccionario de estados. Portal del residente sin cambios visibles. | Nada nuevo, pero todo listo |
| **1. Esqueleto admin** | Login staff, sesión con rol, proxy, layout (sidebar/topbar), Resumen con indicadores | Se puede entrar al panel |
| **2. Gente** | Inquilinos, Ficha (solo lectura), Edificios | Directorio navegable |
| **3. Operaciones con dinero** | Reservas (lista + calendario + aprobar/rechazar), Llaves, Pagos — Tarjeta | Flujo completo residente ↔ admin con Stripe/mock |
| **4. Renovaciones** | Pipeline + detalle con todas las acciones staff | Renovación de punta a punta desde el admin |
| **5. Comunicación** | Anuncios, Documentos, Feedback, Outbox | El staff publica y el residente lo ve |
| **6. Renta** | Ledger, late fees, recordatorios | Historial de renta real (demo) |
| **7. Sistema** | Espacios y precios, Settings, Auditoría, Herramientas demo | Configuración sin tocar código |
| **8. Producción** | Proveedor de auth real, base de datos, cron de retenciones, emails reales | Listo para datos reales |

Cada fase termina con: `npm run typecheck`, `npm run lint`, tests de las funciones nuevas (métricas, diccionario de estados, permisos) y una prueba manual del flujo cruzado residente ↔ admin.

---

## 12. Preguntas abiertas para la empresa

1. ¿Qué sistema usan hoy para cobrar la renta (Manage Go u otro)? ¿Se puede exportar o integrar el historial?
2. ¿Qué proveedor de login quieren para el staff (Microsoft 365, Google Workspace…)?
3. Roles reales: ¿quién aprueba reservas, quién contrafirma contratos, quién puede reembolsar y hasta qué monto?
4. Plazo final de aprobación de reservas (`BOOKING_APPROVAL_DAYS`, hoy 5 días).
5. Nombre en Stripe Checkout: "The Jay Group" o el del edificio.
6. ¿El portal se usará en todos los edificios o solo en The Fleet Brooklyn al inicio?
7. ¿Qué espacios tiene cada edificio y con qué precios?
8. ¿Usan Dropbox Sign (u otro) para la firma electrónica? ¿Se puede integrar?
9. Formato del listado de inquilinos que entregarán (columnas, archivo).
10. Política de late fee: monto, día de corte y si se aplica automáticamente.
