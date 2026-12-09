# Modelo de base de datos (implementado)

Este documento explica **la base de datos que usa hoy el proyecto**: qué tablas hay, qué guarda cada columna, cómo se relacionan y cómo la usa la aplicación. Acompaña a la imagen [modelo-base-de-datos-actual.png](modelo-base-de-datos-actual.png) (también en [SVG](modelo-base-de-datos-actual.svg)).

> **Fuente de verdad:** el código en `src/lib/db/schema/*.ts` (Drizzle) y las migraciones en `drizzle/`. Las tablas de columnas de este documento se generaron desde ese código, así que coinciden con lo que se crea en Supabase.
>
> **No confundir con** [modelo-base-de-datos.md](modelo-base-de-datos.md): ese es la **propuesta de diseño** para producción (con ManageGo, Dropbox Sign, importaciones, etc.) y su `schema.sql`. Lo implementado es una versión más acotada para la demo compartida entre portal y panel.

## Índice

1. [Visión general](#1-visión-general)
2. [Convenciones](#2-convenciones)
3. [Mapa de relaciones](#3-mapa-de-relaciones)
4. [Cómo usa la aplicación la base de datos](#4-cómo-usa-la-aplicación-la-base-de-datos)
5. [Integridad: lo que la base de datos garantiza por sí sola](#5-integridad-lo-que-la-base-de-datos-garantiza-por-sí-sola)
6. [Qué pasa al borrar (ON DELETE)](#6-qué-pasa-al-borrar-on-delete)
7. [Flujos de ejemplo, tabla por tabla](#7-flujos-de-ejemplo-tabla-por-tabla)
8. [Diccionario de tablas](#8-diccionario-de-tablas)
9. [Enumeraciones](#9-enumeraciones)
10. [Seguridad y acceso](#10-seguridad-y-acceso)
11. [Migraciones, seed y mantenimiento](#11-migraciones-seed-y-mantenimiento)
12. [Limitaciones y diferencias con la propuesta](#12-limitaciones-y-diferencias-con-la-propuesta)

---

## 1. Visión general

- **Motor:** PostgreSQL en Supabase.
- **Esquema:** `app` (todas las tablas viven en `app.*`, separadas de las tablas internas de Supabase).
- **Tamaño:** 43 tablas, 21 enumeraciones, 1 secuencia (`app.ref_seq`), 2 triggers.
- **Quién la usa:** solo el servidor de Next.js. El portal de residentes (`/resident-portal/*`) y el panel de staff (`/admin/*`) leen y escriben **las mismas tablas**, así que un cambio hecho en uno aparece en el otro.
- **Archivos:** los PDF e imágenes no están en la base de datos. Están en un bucket **privado** de Supabase Storage (`jaygroup-files`); las tablas solo guardan la clave del archivo (`storage_key`) y sus metadatos.

Las tablas se agrupan en siete áreas (los mismos colores de la imagen):

| Área | Tablas | Para qué |
|---|---|---|
| **Propiedades y personas** | `buildings`, `units`, `leases`, `lease_residents`, `residents`, `portal_accounts` | El núcleo: edificios, apartamentos, contratos y quién vive en cada uno. |
| **Staff y comunicación** | `staff_users`, `staff_building_access`, `announcements`, `announcement_audiences`, `announcement_reads`, `feedback`, `feedback_replies` | Empleados y sus edificios; anuncios y opiniones de residentes. |
| **Renta y documentos** | `rent_charges`, `rent_payments`, `documents`, `document_buildings` | Libro de renta (espejo demo) y documentos para el residente. |
| **Renovaciones** | `renewal_offers`, `renewal_offer_options`, `renewal_questions`, `renewal_signings`, `renewal_signers`, `renewal_visits`, `renewal_uploads`, `renewal_upload_files` | Todo el proceso de renovar un contrato. |
| **Espacios y reservas** | `spaces`, `space_price_versions`, `space_agreements`, `space_blocked_dates`, `bookings`, `booking_checklist_items`, `booking_notes` | Espacios comunes, precios versionados y reservas. |
| **Llaves y pagos** | `key_requests`, `key_request_notes`, `payments`, `payment_events`, `payment_refunds`, `stripe_events`, `mock_checkout_sessions` | Llaves extra y pagos con tarjeta (Stripe sandbox o simulador). |
| **Sistema** | `audit_log`, `outbox`, `settings`, `email_templates` | Auditoría, correos (no se envían), configuración y plantillas. |

---

## 2. Convenciones

| Convención | Detalle | Por qué |
|---|---|---|
| **Dos identificadores** | `id` (uuid, generado por Postgres) + `ref` (texto legible y único: `BK-10023`, `PAY-10042`, `AU-10077`). | Las relaciones usan el uuid, que nunca cambia ni se adivina. La interfaz, los enlaces y la auditoría usan el `ref`. |
| **Secuencia compartida** | `app.ref_seq` (empieza en 10000) numera los `ref` nuevos de todas las áreas. | El portal y el panel nunca generan el mismo número. Se pide dentro del bloqueo de escritura. |
| **Dinero en centavos** | Columnas `*_cents` de tipo `bigint`. `$25.00` = `2500`. | Sin errores de redondeo con decimales. |
| **Fechas de negocio** | Tipo `date` en formato `AAAA-MM-DD`, interpretadas en Nueva York (`event_date`, `start_date`, `period`). | Un "día" del negocio no depende de la zona horaria del servidor. |
| **Momentos exactos** | `timestamptz` (`created_at`, `paid_at`, `approval_deadline`). | Ordenar eventos y fechas límite sin ambigüedad. |
| **Nombres** | Tablas y columnas en inglés y `snake_case`; tablas en plural. | Convención de Postgres. |
| **Tablas puente** | Clave primaria compuesta (`lease_residents`, `staff_building_access`, `announcement_audiences`…). | Una relación muchos-a-muchos no necesita uuid propio. |
| **Orden manual** | Columna `position` en listas que el usuario ve en un orden concreto (notas, eventos de pago, firmantes). | Mantener el orden de presentación. |
| **JSON solo para lo decorativo** | `jsonb` solo en datos que se leen enteros y nunca se filtran: `spaces.rules`, `payments.line_items`, `payment_events.data`, `settings.value`, `mock_checkout_sessions.state`. | Todo lo que se busca, se relaciona o se valida tiene columnas normales con restricciones. |
| **Copias intencionadas** | Algunas tablas copian datos de otras (la cotización en `bookings`, la renta actual en `renewal_offers`, `unit_label` en `payments`). | Son una "foto" del momento: si el original cambia después, la reserva, la oferta o el recibo no deben cambiar. |

---

## 3. Mapa de relaciones

![Modelo de base de datos](modelo-base-de-datos-actual.png)

### Cómo leer la imagen

- Cada recuadro es una tabla. El color indica el área.
- Cada fila es una columna, con su tipo a la derecha.
- **PK** = clave primaria, **FK** = clave foránea, **U** = valor único, **\*** = obligatorio (`NOT NULL`).
- Las flechas salen de la columna FK y apuntan a la tabla referenciada.
- La línea discontinua es `units.current_lease_id → leases` (clave diferible, ver sección 8).

### El esqueleto, en palabras

```
buildings ─┬─ units ─── leases ─┬─ lease_residents ─── residents ─── portal_accounts
           │                    ├─ rent_charges ─── rent_payments
           │                    ├─ documents (privados) ─── (o) document_buildings
           │                    └─ renewal_offers ─┬─ renewal_offer_options
           │                                       ├─ renewal_questions
           │                                       └─ renewal_signings ─┬─ renewal_signers
           │                                                            ├─ renewal_visits
           │                                                            └─ renewal_uploads ─── renewal_upload_files
           ├─ spaces ─┬─ space_price_versions ┐
           │          ├─ space_agreements ────┼─ bookings ─┬─ booking_checklist_items
           │          └─ space_blocked_dates  │            ├─ booking_notes
           │                                  │            └─ payments ─┬─ payment_events
           │                       residents ─┴─ key_requests ─┘        └─ payment_refunds
           ├─ feedback ─── feedback_replies          (key_request_notes)
           ├─ announcement_audiences ─── announcements ─── announcement_reads ─── residents
           ├─ staff_building_access ─── staff_users
           └─ audit_log (building_id opcional)

Sin relaciones: outbox, settings, email_templates, stripe_events, mock_checkout_sessions
```

### Cardinalidades clave

| Relación | Tipo | Cómo se garantiza |
|---|---|---|
| Edificio → unidades, contratos, espacios | 1 a muchos | FK `building_id`. |
| Unidad → contratos | 1 a muchos (historial); 1 contrato vigente | `leases.unit_id` + `units.current_lease_id`. |
| Contrato ↔ residentes | Muchos a muchos con restricciones | `lease_residents`: un residente en **un** contrato; **un** titular por contrato. |
| Residente → cuenta del portal | 1 a 0..1 | `portal_accounts.resident_id` único. |
| Espacio → versiones de precio y de acuerdo | 1 a muchos | Únicos (`space_id`, `version`). |
| Reserva o pedido de llaves → pago | 1 a 0..1 en la práctica | `payments_one_origin_chk` (un pago tiene un solo origen). |
| Pago → eventos y reembolsos | 1 a muchos | FK `payment_id`. |
| Contrato → renovación | 1 a muchos (en la práctica, una por contrato) | `renewal_offers.lease_id`. |
| Oferta → proceso de firma vigente | 1 a 1 vigente (más históricos) | Índice parcial `renewal_signings_one_current`. |
| Proceso de firma → visita | 1 a 0..1 | `renewal_visits.signing_id` único. |
| Feedback → residente | 0..1 (null si es anónimo) | `feedback_anonymous_chk`. |

---

## 4. Cómo usa la aplicación la base de datos

### 4.1 Conexión

- `src/lib/db/client.ts`: Drizzle ORM sobre postgres.js, **solo en el servidor** (`server-only`).
  - `DATABASE_URL`: pooler de **transacciones** de Supabase (puerto 6543). Con este pooler hace falta `prepare: false` (sin sentencias preparadas).
  - `max: 1`: una conexión por instancia del servidor; el pooler reparte las conexiones reales.
- `DATABASE_URL_DIRECT`: pooler de **sesión** (puerto 5432), solo para `db:migrate`, `db:seed` y `db:reset`.
- Todas las consultas son **parametrizadas** (Drizzle nunca concatena texto del usuario en el SQL).

### 4.2 Escritura segura: transacción + bloqueo

Toda escritura pasa por `withWriteLock` (`src/lib/db/tx.ts`):

```
BEGIN
  SELECT pg_advisory_xact_lock(4270311);   -- espera si otro proceso está escribiendo
  ... leer, validar, escribir ...
COMMIT                                      -- el bloqueo se libera solo
```

- El *advisory lock* es un candado con nombre (un número) que no bloquea tablas, solo a quien pide el mismo número.
- Así, si un residente reserva el salón en el mismo instante en que el staff aprueba otra reserva para la misma hora, una operación espera a la otra y la segunda ve los datos ya actualizados (por ejemplo, el solape).
- Es una demo con poco tráfico; para producción con mucho volumen se podría bloquear por edificio o por fila.

### 4.3 Lectura del "mundo" y guardado por diferencias (panel de staff)

El panel trabaja con un estado completo en memoria (`AdminState`):

1. **`readWorld(tx)`** (`src/lib/db/mappers/world.ts`) lee las tablas y arma ese estado, traduciendo uuids a `ref` y centavos y fechas a los formatos del dominio.
2. Un **comando puro** (por ejemplo `approveBooking`) produce un estado nuevo.
3. **`writeWorldDiff(tx, antes, después)`** (`src/lib/db/mappers/persist.ts`) compara ambos estados y escribe **solo lo que cambió**: inserta filas nuevas, actualiza las modificadas y borra las eliminadas.
4. En la misma transacción se insertan `audit_log` y, si corresponde, `outbox`.

Antes de enviar el estado al navegador, `scopeStateFor` lo recorta a los edificios del perfil del staff.

### 4.4 Repositorios (portal y pagos)

El portal usa funciones más directas sobre las mismas tablas:

| Repositorio | Archivo | Tablas |
|---|---|---|
| Solicitudes del portal | `src/lib/portal/db-repository.ts` | `key_requests`, `bookings`, `feedback`, notas |
| Pagos | `src/lib/payments/db-repository.ts` | `payments`, `payment_events`, `payment_refunds`, `stripe_events` |
| Simulador de pagos | `src/lib/payments/mock-store-db.ts` | `mock_checkout_sessions` |
| Renovaciones | `src/lib/renewals/db.ts` | `renewal_*`, `outbox`, `audit_log` |
| Anuncios leídos | `src/lib/portal/announcements.ts` | `announcement_reads` |

### 4.5 Control optimista en pagos

`payments.version` evita que dos procesos (el webhook de Stripe y una acción del staff, por ejemplo) se pisen:

```sql
UPDATE app.payments SET status = 'captured', version = version + 1, ...
WHERE id = $1 AND version = $2;   -- si devuelve 0 filas, alguien lo cambió antes
```

### 4.6 Idempotencia del webhook

```sql
INSERT INTO app.stripe_events (id, type) VALUES ($1, $2)
ON CONFLICT DO NOTHING RETURNING id;   -- sin fila devuelta = evento ya procesado
```

Si el procesamiento falla, se borra la fila para que Stripe reintente.

### 4.7 Reloj demo

`settings.demo_clock` guarda la "fecha de hoy" de toda la aplicación (`src/lib/demo-clock.ts`: `getToday`, `getNow`). Empieza el 4 de diciembre de 2026 a las 09:00 (Nueva York) y solo avanza. Al avanzarlo se publican anuncios programados y se crean los cargos de renta del mes nuevo.

---

## 5. Integridad: lo que la base de datos garantiza por sí sola

Aunque el código tuviera un error, Postgres rechazaría estas situaciones:

| Regla | Restricción |
|---|---|
| Un contrato termina después de empezar y su renta es positiva | `leases_dates_chk`, `leases_rent_chk` |
| Un residente vive en un solo contrato | `lease_residents_resident_key` (único) |
| Un contrato tiene un solo titular | `lease_residents_one_primary` (único parcial) |
| No hay dos unidades con la misma etiqueta en un edificio | `units_building_label_key` |
| Correos únicos de residentes y staff (sin distinguir mayúsculas) | `residents_email_key`, `staff_users_email_key` sobre `lower(email)` |
| Total de llaves = precio × cantidad; cantidad 1-10 | `key_requests_total_chk`, `key_requests_qty_chk` |
| Un pago tiene exactamente un origen (llave o reserva) | `payments_one_origin_chk` |
| Lo reembolsado está entre 0 y el monto | `payments_refund_chk`, `payments_amount_chk` |
| Cada reembolso tiene monto positivo y motivo | `payment_refunds_amount_chk`, `payment_refunds_reason_chk` |
| Un objeto de Stripe pertenece a un solo pago | `payments_checkout_session_key`, `payments_payment_intent_key` |
| Una reserva tiene la cotización completa o ninguna | `bookings_quote_chk` |
| Acuerdo aceptado ⇔ fecha de aceptación | `bookings_agreement_chk` |
| Horas de reserva válidas | `bookings_hours_chk` |
| Una versión de precio o de acuerdo no se repite por espacio | `space_price_versions_key`, `space_agreements_key` |
| Un cargo de renta por contrato y mes, con formato `AAAA-MM` | `rent_charges_lease_period_key`, `rent_charges_period_chk` |
| Condonar un recargo exige motivo | `rent_charges_waive_reason_chk` |
| Un documento de contrato tiene contrato; uno de edificio, no | `documents_scope_chk` |
| Archivos de 10 MB como máximo | `documents_bytes_chk` (y el límite del bucket) |
| Un solo anuncio destacado publicado | `announcements_one_featured` (único parcial) |
| Título ≤ 80, descripción ≤ 280, rango de pisos válido | `announcements_title_chk`, `announcements_floors_chk` |
| Feedback anónimo ⇔ sin remitente; calificación 1-5; mensaje 1-1000 | `feedback_anonymous_chk`, `feedback_rating_chk`, `feedback_message_chk` |
| No se responde a feedback anónimo | Trigger `feedback_replies_identified_only` |
| Un solo proceso de firma vigente por oferta | `renewal_signings_one_current` (único parcial) |
| La auditoría no se edita ni se borra | Trigger `audit_log_no_update_delete` |

Además, cada valor de estado o tipo solo puede ser uno de los de su **enumeración** (sección 9).

---

## 6. Qué pasa al borrar (ON DELETE)

| Comportamiento | Dónde | Significado |
|---|---|---|
| **CASCADE** (se borran los hijos) | Detalles que no tienen sentido solos: notas, eventos de pago, reembolsos, opciones y firmas de una renovación, versiones de un espacio, cargos de renta de un contrato, lecturas de anuncios, `lease_residents`, `portal_accounts`… | Borrar el padre limpia todo su detalle. |
| **NO ACTION** (se impide el borrado) | Referencias a residentes, edificios y espacios desde `bookings`, `key_requests`, `payments`, `feedback`, `renewal_offers.resident_id`, `renewal_signers.resident_id`, `leases.building_id` / `unit_id` | No se puede borrar un residente o edificio que tiene pagos, reservas o contratos: el historial financiero se conserva. |
| **SET NULL** | `audit_log.building_id`, `units.current_lease_id` | La auditoría sobrevive aunque desaparezca el edificio; la unidad queda sin contrato vigente. |

En la práctica la aplicación no borra residentes ni edificios: los marca (`status`, `active`). Los borrados reales solo ocurren en `db:reset`.

---

## 7. Flujos de ejemplo, tabla por tabla

### 7.1 Reserva pagada del Resident Lounge

| Paso | Quién | Qué pasa en la base de datos |
|---|---|---|
| 1 | Residente abre Amenities | Lee `spaces`, la versión vigente de `space_price_versions`, el `space_agreements` publicado y `space_blocked_dates`. |
| 2 | Confirma la reserva | `INSERT bookings` (`BK-…`, estado `pending_payment`) con la **cotización copiada** y el acuerdo aceptado. `INSERT payments` (`space_booking`, `pending_payment`) + `payment_events`. |
| 3 | Stripe autoriza la tarjeta | Webhook: `INSERT stripe_events`; `payments` → `authorized` (con `capture_before` y `approval_deadline`); `bookings` → `pending_approval`. |
| 4 | Staff aprueba | Bajo el bloqueo: comprueba solapes con otras `bookings` aprobadas del mismo espacio y día; captura en Stripe; `payments` → `captured`; `bookings` → `approved`; `payment_events`, `audit_log`, `outbox`. |
| 5a | Residente cancela tarde | Reembolso según las condiciones **copiadas** en `bookings`: `INSERT payment_refunds`; `payments.refunded_cents` sube y el estado pasa a `partially_refunded`. |
| 5b | Nadie aprueba a tiempo | "Expire holds": libera la retención; `payments` → `released`; `bookings` → `declined`. |

### 7.2 Llave extra

| Paso | Qué pasa |
|---|---|
| Pedido | `INSERT key_requests` (precio de `settings.policies.keyPriceCents`) + `INSERT payments` (`extra_key`). |
| Pago | `payments` → `paid`; `key_requests` → `paid_pending_pickup`, `paid_at`. |
| Staff prepara | `key_requests` → `ready_for_pickup` (+ `key_request_notes` si anota algo). |
| Entrega | `key_requests` → `picked_up`, `picked_up_by` (debe ser alguien del mismo contrato según `lease_residents`). |
| Reembolso | `payment_refunds`, `payments` → `refunded`, `key_requests` → `refunded`. |

### 7.3 Renovación subiendo el contrato firmado

| Paso | Qué pasa |
|---|---|
| Antes de la oferta | `renewal_offers` existe con `has_offer = false` y etapa `not_due`. |
| Staff crea la oferta | `renewal_offers.has_offer = true`, etapa `offer`; `INSERT renewal_offer_options` (por ejemplo, 12 y 24 meses); `outbox`; `audit_log`. |
| Residente acepta 12 meses | `accepted_term_months`, `accepted_rent_cents`; etapa `method`. |
| Elige "subir" | `INSERT renewal_signings` (`upload`, vigente) + `renewal_signers` (uno por residente del contrato); etapa `upload`. |
| Sube los archivos | Los bytes van al bucket. Tras verificarlos: `INSERT renewal_uploads` (versión 1) + `renewal_upload_files` con `storage_key`; etapa `upload_review`. |
| Staff pide cambios | `renewal_signings.change_reasons` / `change_comment`; etapa `changes`. La siguiente entrega es la versión 2. |
| Staff contrafirma | Etapa `countersign` → `completed`; `leases.end_date` se actualiza; `INSERT documents` (alcance `lease`, `auto = true`) con el contrato renovado. |

### 7.4 Anuncio segmentado

`INSERT announcements` (`scheduled`, `all_buildings = false`, `floor_min`/`floor_max`) + `announcement_audiences` → al llegar `publish_on` (reloj demo) pasa a `published` → el portal lo muestra a los residentes cuyo contrato está en esos edificios y cuya unidad está en esos pisos → al pulsar "View all" se insertan `announcement_reads`.

### 7.5 Renta del mes

Al avanzar el reloj a un mes nuevo: `INSERT rent_charges` por cada contrato activo; los contratos con `autopay` reciben un `rent_payments` (`autopay_ach`) el día 1; pasados `lateFeeGraceDays` sin pago completo se pone `late_fee_cents`. El staff puede registrar pagos manuales o condonar el recargo con motivo.

---

## 8. Diccionario de tablas

Leyenda de las columnas: **Clave** = PK / FK / U (único); **Obl.** = obligatorio (`NOT NULL`); **Def.** = tiene valor por defecto.

### 8.1 Propiedades y personas

#### `buildings`

Edificios de The Jay Group. Es la tabla raíz: unidades, contratos, espacios, feedback, pagos y permisos del staff cuelgan de aquí.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Slug del proyecto (`the-fleet`), el mismo que usa la web pública en `src/lib/data/buildings.ts`. |
| `name` | `text` |  | sí |  | Nombre comercial. |
| `hood` | `text` |  | sí |  | Barrio. |
| `address` | `text` |  | sí |  | Dirección. |
| `photo` | `text` |  |  |  | Ruta de la foto (carpeta `public/`). |
| `in_development` | `boolean` |  | sí | sí | Edificio en construcción: no entra en el portal. |
| `sample_units` | `integer` |  | sí | sí | Número de unidades de ejemplo que genera el seed. |
| `manager_name` | `text` |  | sí |  | Manager del edificio (se muestra en el portal y en las ofertas de renovación). |
| `team_phone` | `text` |  | sí |  | Teléfono del equipo. |
| `team_email` | `text` |  | sí |  | Correo del equipo (destino de los avisos al staff). |
| `position` | `integer` |  | sí | sí | Orden de presentación. |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**La referencian:** `announcement_audiences.building_id`, `audit_log.building_id`, `bookings.building_id`, `document_buildings.building_id`, `feedback.building_id`, `key_requests.building_id`, `leases.building_id`, `payments.building_id`, `spaces.building_id`, `staff_building_access.building_id`, `units.building_id`.

#### `units`

Apartamentos de cada edificio.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | `<edificio>:<etiqueta>`, por ejemplo `the-fleet:14C`. |
| `building_id` | `uuid` | FK → `buildings` | sí |  | Edificio al que pertenece. |
| `label` | `text` |  | sí |  | Etiqueta visible (`14C`). Única dentro del edificio. |
| `floor` | `integer` |  | sí |  | Piso (sirve para segmentar anuncios). |
| `status` | `unit_status` |  | sí |  | `occupied`, `notice` (aviso de salida) o `vacant`. |
| `current_lease_id` | `uuid` | FK → `leases` |  |  | Contrato vigente de la unidad (puede ser null). |

**Apunta a:** `building_id` → `buildings` (al borrar: CASCADE); `current_lease_id` → `leases` (al borrar: SET NULL, diferible).

**La referencian:** `leases.unit_id`.

**Restricciones:** Índices: `units_building_label_key` (único).

- `current_lease_id` y `leases.unit_id` forman un ciclo (la unidad apunta a su contrato actual y el contrato a su unidad). Por eso esa clave foránea se crea aparte en la migración `0001` como `DEFERRABLE INITIALLY DEFERRED`: se comprueba al final de la transacción, cuando ambas filas ya existen. Si se borra el contrato, queda en `null`.

#### `leases`

Contratos de alquiler. Es el eje del portal: el residente siempre trabaja dentro de su contrato, que sale de la cookie de sesión.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `building_id` | `uuid` | FK → `buildings` | sí |  | Edificio al que pertenece. |
| `unit_id` | `uuid` | FK → `units` | sí |  | Unidad alquilada. |
| `account_number` | `text` | U | sí |  | Número de cuenta mostrado al residente. Único. |
| `start_date` | `date` |  | sí |  | Inicio del contrato. |
| `end_date` | `date` |  | sí |  | Fin del contrato (la contrafirma de una renovación lo mueve). |
| `monthly_rent_cents` | `bigint` |  | sí |  | Renta mensual en centavos. |
| `security_deposit_cents` | `bigint` |  | sí |  | Depósito en centavos. |
| `autopay` | `boolean` |  | sí | sí | Si paga la renta con débito automático. |
| `bank_label` | `text` |  |  |  | Texto de la cuenta bancaria (por ejemplo `Chase ···· 4321`), solo para mostrar. |
| `status` | `lease_status` |  | sí |  | `active`, `notice`, `moving_out` o `former`. |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**Apunta a:** `building_id` → `buildings` (al borrar: NO ACTION); `unit_id` → `units` (al borrar: NO ACTION).

**La referencian:** `documents.lease_id`, `lease_residents.lease_id`, `renewal_offers.lease_id`, `rent_charges.lease_id`, `units.current_lease_id`.

**Restricciones:** CHECK: `leases_dates_chk`, `leases_rent_chk`. Índices: `leases_building_idx`.

#### `residents`

Personas que viven en los contratos. Solo datos de contacto; a qué contrato pertenecen está en `lease_residents`.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `full_name` | `text` |  | sí |  | Nombre completo. |
| `email` | `text` |  |  |  | Correo (único sin distinguir mayúsculas; también sirve para el login demo). |
| `phone` | `text` |  |  |  | Teléfono. |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**La referencian:** `announcement_reads.resident_id`, `bookings.resident_id`, `feedback.resident_id`, `key_requests.resident_id`, `lease_residents.resident_id`, `payments.resident_id`, `portal_accounts.resident_id`, `renewal_offers.resident_id`, `renewal_signers.resident_id`.

**Restricciones:** Índices: `residents_email_key` (único).

#### `lease_residents`

Tabla puente entre contratos y residentes: quién vive en cada contrato y con qué rol.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `lease_id` | `uuid` | PK · FK → `leases` | sí |  | Contrato relacionado. |
| `resident_id` | `uuid` | PK · FK → `residents` | sí |  | Residente relacionado. |
| `role` | `lease_resident_role` |  | sí |  | `primary` (titular) o `co_resident`. |
| `position` | `integer` |  | sí | sí | Orden de presentación. |

**Apunta a:** `lease_id` → `leases` (al borrar: CASCADE); `resident_id` → `residents` (al borrar: CASCADE).

**Restricciones:** Índices: `lease_residents_resident_key` (único), `lease_residents_one_primary` (único, parcial).

- Clave primaria compuesta (`lease_id`, `resident_id`).
- Índice único `lease_residents_resident_key`: cada residente está en **un solo** contrato.
- Índice único parcial `lease_residents_one_primary`: cada contrato tiene **un solo** titular (`role = 'primary'`).

#### `portal_accounts`

Acceso de cada residente al portal. Como mucho una fila por residente.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `resident_id` | `uuid` | FK → `residents` · U | sí |  | Residente relacionado. |
| `status` | `portal_access` |  | sí |  | `invited`, `active` o `disabled`. Con `disabled` no puede entrar. |
| `last_visit_on` | `date` |  |  |  | Último día que entró (lo muestra el panel). |
| `last_login_at` | `timestamptz` |  |  |  | Momento exacto del último login. |
| `demo_login` | `boolean` |  | sí | sí | Si aparece como botón en `/resident-portal/login` (solo con `DEMO_MODE`). |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**Apunta a:** `resident_id` → `residents` (al borrar: CASCADE).


### 8.2 Staff

#### `staff_users`

Empleados que usan el panel `/admin`. Cada petición del panel vuelve a leer esta fila: si se desactiva, el acceso se corta al instante.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `name` | `text` |  | sí |  | Nombre. |
| `email` | `text` |  | sí |  | Correo de trabajo `@jaygroupny.com` (único sin distinguir mayúsculas). |
| `initials` | `text` |  | sí |  | Iniciales para el avatar. |
| `role` | `staff_role` |  | sí |  | `admin`, `manager`, `staff` o `readonly`. Define las capacidades (`src/lib/admin/demo-profiles.ts`). |
| `role_label` | `text` |  | sí |  | Nombre del puesto que se muestra. |
| `all_buildings` | `boolean` |  | sí | sí | Si ve todos los edificios. Si es `false`, ve solo los de `staff_building_access`. |
| `active` | `boolean` |  | sí | sí | Usuario activo. |
| `demo_profile` | `boolean` |  | sí | sí | Si aparece como botón en `/admin/login` (solo con `DEMO_MODE`). |
| `position` | `integer` |  | sí | sí | Orden de presentación. |
| `invited_on` | `date` |  |  |  | Fecha de invitación (lista demo en Settings). |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**La referencian:** `staff_building_access.staff_id`.

**Restricciones:** Índices: `staff_users_email_key` (único).

#### `staff_building_access`

Edificios que puede ver un empleado cuando no tiene `all_buildings`. Clave primaria compuesta (`staff_id`, `building_id`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `staff_id` | `uuid` | PK · FK → `staff_users` | sí |  | Empleado. |
| `building_id` | `uuid` | PK · FK → `buildings` | sí |  | Edificio al que pertenece. |

**Apunta a:** `staff_id` → `staff_users` (al borrar: CASCADE); `building_id` → `buildings` (al borrar: CASCADE).


### 8.3 Espacios y reservas

#### `spaces`

Espacios comunes reservables (Resident Lounge, terraza, gimnasio…).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `building_id` | `uuid` | FK → `buildings` | sí |  | Edificio al que pertenece. |
| `category` | `text` |  | sí |  | Categoría visible. |
| `name` | `text` |  | sí |  | Nombre. |
| `icon` | `text` |  | sí | sí | Icono del portal. |
| `hours_label` | `text` |  | sí | sí | Texto del horario. |
| `open_hour` | `integer` |  | sí |  | Hora de apertura (0-24). |
| `close_hour` | `integer` |  | sí |  | Hora de cierre (0-24). |
| `active` | `boolean` |  | sí | sí | Si se puede reservar. |
| `position` | `integer` |  | sí | sí | Orden de presentación. |
| `rules` | `jsonb` |  | sí | sí | Reglas de la casa (jsonb, solo para mostrar). Marcadores como `{lateFee}` se rellenan con la versión de precio vigente. |

**Apunta a:** `building_id` → `buildings` (al borrar: CASCADE).

**La referencian:** `bookings.space_id`, `space_agreements.space_id`, `space_blocked_dates.space_id`, `space_price_versions.space_id`.

#### `space_price_versions`

Historial de precios de cada espacio. Cambiar un precio **crea una versión nueva**; las viejas nunca se editan. La vigente es la de mayor versión cuya `effective_on` ya llegó.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `space_id` | `uuid` | FK → `spaces` | sí |  | Espacio. |
| `version` | `integer` |  | sí |  | Número de versión (1, 2…). |
| `effective_on` | `date` |  | sí |  | Desde qué fecha aplica. |
| `hourly_rate_cents` | `bigint` |  | sí |  | Tarifa por hora (0 = gratis). |
| `min_hours` | `integer` |  | sí |  | Mínimo de horas. |
| `cleaning_fee_cents` | `bigint` |  | sí |  | Tarifa de limpieza. |
| `max_guests` | `integer` |  | sí |  | Invitados máximos. |
| `overtime_minutes` | `integer` |  | sí |  | Bloque de tiempo extra. |
| `overtime_cents` | `bigint` |  | sí |  | Precio de cada bloque extra. |
| `late_cancellation_fee_cents` | `bigint` |  | sí |  | Lo que se retiene si se cancela tarde. |
| `free_cancellation_days` | `integer` |  | sí |  | Días de antelación para cancelar gratis. |

**Apunta a:** `space_id` → `spaces` (al borrar: CASCADE).

**La referencian:** `bookings.price_version_id`.

**Restricciones:** Índices: `space_price_versions_key` (único).

- Índice único (`space_id`, `version`).

#### `space_agreements`

Versiones del acuerdo de uso (PDF) de cada espacio. El residente acepta la versión publicada al reservar.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `space_id` | `uuid` | FK → `spaces` | sí |  | Espacio. |
| `version` | `text` |  | sí |  | Versión (`v1`, `v2`…). |
| `status` | `agreement_status` |  | sí |  | `draft` o `published`. |
| `created_on` | `date` |  | sí |  | Fecha de creación. |
| `file_name` | `text` |  |  |  | Nombre original del PDF (solo metadato). |
| `storage_key` | `text` |  |  |  | Clave del archivo en el bucket privado. |
| `mime` | `text` |  |  |  | Tipo de archivo. |
| `bytes` | `integer` |  |  |  | Tamaño. |

**Apunta a:** `space_id` → `spaces` (al borrar: CASCADE).

**La referencian:** `bookings.agreement_id`.

**Restricciones:** Índices: `space_agreements_key` (único).

- Índice único (`space_id`, `version`).

#### `space_blocked_dates`

Días en que un espacio no se puede reservar (mantenimiento, eventos del edificio). Clave primaria (`space_id`, `blocked_on`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `space_id` | `uuid` | PK · FK → `spaces` | sí |  | Espacio. |
| `blocked_on` | `date` | PK | sí |  | Día bloqueado. |
| `reason` | `text` |  | sí |  | Motivo visible. |

**Apunta a:** `space_id` → `spaces` (al borrar: CASCADE).

#### `bookings`

Reservas de espacios. Guarda una **copia de la cotización** y del acuerdo aceptado, para que los cambios de precio posteriores no afecten a reservas existentes.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `resident_id` | `uuid` | FK → `residents` | sí |  | Residente relacionado. |
| `building_id` | `uuid` | FK → `buildings` | sí |  | Edificio al que pertenece. |
| `space_id` | `uuid` | FK → `spaces` | sí |  | Espacio reservado. |
| `event_date` | `date` |  | sí |  | Día del evento. |
| `start_hour` | `integer` |  | sí |  | Hora de inicio. |
| `duration_hours` | `integer` |  | sí |  | Duración en horas. |
| `guests` | `text` |  | sí |  | Número de invitados (texto del formulario, por ejemplo `10-20`). |
| `status` | `booking_status` |  | sí |  | Estado (ver enumeración `booking_status`). |
| `price_version_id` | `uuid` | FK → `space_price_versions` |  |  | Versión de precio usada para cotizar. |
| `pricing_version` | `integer` |  |  |  | Número de esa versión (copia). |
| `hourly_rate_cents` | `bigint` |  |  |  | Tarifa copiada. |
| `quoted_hours` | `integer` |  |  |  | Horas cotizadas. |
| `rental_cents` | `bigint` |  |  |  | Alquiler (tarifa × horas). |
| `cleaning_cents` | `bigint` |  |  |  | Limpieza copiada. |
| `total_cents` | `bigint` |  |  |  | Total cotizado. |
| `late_cancellation_fee_cents` | `bigint` |  |  |  | Recargo por cancelación tardía copiado. |
| `free_cancellation_days` | `integer` |  |  |  | Días de cancelación gratis copiados. |
| `agreement_id` | `uuid` | FK → `space_agreements` |  |  | Acuerdo aceptado. |
| `agreement_version` | `text` |  |  |  | Versión aceptada (copia). |
| `agreement_accepted_at` | `timestamptz` |  |  |  | Momento de la aceptación. |
| `approval_deadline` | `timestamptz` |  |  |  | Hasta cuándo puede aprobar el staff antes de que se libere la retención. |
| `decline_reason` | `text` |  |  |  | Motivo de rechazo o cancelación. |
| `created_at` | `timestamptz` |  | sí |  | Momento de creación. |

**Apunta a:** `resident_id` → `residents` (al borrar: NO ACTION); `building_id` → `buildings` (al borrar: NO ACTION); `space_id` → `spaces` (al borrar: NO ACTION); `price_version_id` → `space_price_versions` (al borrar: NO ACTION); `agreement_id` → `space_agreements` (al borrar: NO ACTION).

**La referencian:** `booking_checklist_items.booking_id`, `booking_notes.booking_id`, `payments.booking_id`.

**Restricciones:** CHECK: `bookings_hours_chk`, `bookings_quote_chk`, `bookings_agreement_chk`. Índices: `bookings_space_date_idx`, `bookings_resident_idx`.

- `bookings_quote_chk`: la cotización está completa o vacía (`total_cents` y `pricing_version` son ambos null o ambos con valor). Las reservas de espacios gratuitos no tienen cotización.
- `bookings_agreement_chk`: si hay versión de acuerdo, hay fecha de aceptación, y viceversa.
- `bookings_hours_chk`: hora de inicio entre 0 y 24 y duración entre 1 y 24 horas.
- Índice `bookings_space_date_idx` (`space_id`, `event_date`): acelera la búsqueda de solapes al aprobar.

#### `booking_checklist_items`

Lista de verificación del staff para cada reserva (llaves entregadas, limpieza revisada…). Clave primaria (`booking_id`, `item`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `booking_id` | `uuid` | PK · FK → `bookings` | sí |  | Reserva. |
| `item` | `text` | PK | sí |  | Clave del paso. |
| `done` | `boolean` |  | sí |  | Hecho o no. |

**Apunta a:** `booking_id` → `bookings` (al borrar: CASCADE).

#### `booking_notes`

Notas internas del staff sobre una reserva. Nunca las ve el residente.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `booking_id` | `uuid` | FK → `bookings` | sí |  | Reserva. |
| `position` | `integer` |  | sí |  | Orden de presentación. |
| `body` | `text` |  | sí |  | Texto de la nota. |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**Apunta a:** `booking_id` → `bookings` (al borrar: CASCADE).

**Restricciones:** Índices: `booking_notes_position_key` (único).


### 8.4 Llaves

#### `key_requests`

Pedidos de llaves extra. Se cobran al momento (ver `payments`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `resident_id` | `uuid` | FK → `residents` | sí |  | Residente relacionado. |
| `building_id` | `uuid` | FK → `buildings` | sí |  | Edificio al que pertenece. |
| `key_type` | `key_type` |  | sí |  | `apartment`, `mailbox` o `fob`. |
| `quantity` | `integer` |  | sí |  | Cantidad. |
| `unit_price_cents` | `bigint` |  | sí |  | Precio por llave calculado por el servidor con `settings.policies`. |
| `total_cents` | `bigint` |  | sí |  | Total. |
| `status` | `key_request_status` |  | sí |  | Estado (ver `key_request_status`). |
| `reason` | `text` |  |  |  | Motivo del pedido o del reembolso. |
| `paid_at` | `timestamptz` |  |  |  | Momento del pago. |
| `picked_up_by` | `text` |  |  |  | Quién la recogió (debe ser alguien del mismo contrato). |
| `created_at` | `timestamptz` |  | sí |  | Momento de creación. |

**Apunta a:** `resident_id` → `residents` (al borrar: NO ACTION); `building_id` → `buildings` (al borrar: NO ACTION).

**La referencian:** `key_request_notes.key_request_id`, `payments.key_request_id`.

**Restricciones:** CHECK: `key_requests_qty_chk`, `key_requests_total_chk`. Índices: `key_requests_resident_idx`.

- `key_requests_qty_chk`: cantidad entre 1 y 10 (la política actual limita a 4).
- `key_requests_total_chk`: `total_cents = unit_price_cents × quantity`. Un total manipulado es imposible.

#### `key_request_notes`

Notas internas del staff sobre un pedido de llaves.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `key_request_id` | `uuid` | FK → `key_requests` | sí |  | Pedido. |
| `position` | `integer` |  | sí |  | Orden de presentación. |
| `body` | `text` |  | sí |  | Texto. |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**Apunta a:** `key_request_id` → `key_requests` (al borrar: CASCADE).

**Restricciones:** Índices: `key_request_notes_position_key` (único).


### 8.5 Pagos

#### `payments`

Pagos con tarjeta del portal: llaves extra (cobro inmediato) y reservas (retención y cobro al aprobar). La renta **no** pasa por aquí.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `purpose` | `payment_purpose` |  | sí |  | `extra_key` o `space_booking`. |
| `key_request_id` | `uuid` | FK → `key_requests` |  |  | Pedido de llaves (si es de llaves). |
| `booking_id` | `uuid` | FK → `bookings` |  |  | Reserva (si es de reserva). |
| `resident_id` | `uuid` | FK → `residents` | sí |  | Residente relacionado. |
| `building_id` | `uuid` | FK → `buildings` | sí |  | Edificio al que pertenece. |
| `unit_label` | `text` |  | sí |  | Unidad, copiada para recibos. |
| `currency` | `text` |  | sí | sí | Moneda (`usd`). |
| `amount_cents` | `bigint` |  | sí |  | Monto total. |
| `refunded_cents` | `bigint` |  | sí | sí | Total reembolsado hasta ahora. |
| `status` | `payment_status` |  | sí |  | Estado (ver `payment_status`). |
| `line_items` | `jsonb` |  | sí | sí | Líneas del recibo (jsonb, solo para mostrar). |
| `checkout_session_id` | `text` |  |  |  | Sesión de Stripe Checkout (`cs_…`) o del simulador. |
| `checkout_url` | `text` |  |  |  | URL para volver a pagar si el residente reintenta. |
| `checkout_expires_at` | `timestamptz` |  |  |  | Caducidad de la sesión. |
| `payment_intent_id` | `text` |  |  |  | PaymentIntent de Stripe (`pi_…`). Null en los pagos del seed. |
| `capture_before` | `timestamptz` |  |  |  | Límite de Stripe para capturar una retención. |
| `approval_deadline` | `timestamptz` |  |  |  | Límite interno de aprobación (el menor entre `capture_before` − 1 día y creación + `bookingApprovalDays`). |
| `card_brand` | `text` |  |  |  | Marca de la tarjeta. |
| `card_last4` | `text` |  |  |  | Últimos 4 dígitos. |
| `dispute_id` | `text` |  |  |  | Disputa de Stripe, si la hay. |
| `needs_review` | `boolean` |  | sí | sí | Marcado para revisión (por ejemplo, tras una disputa). |
| `version` | `integer` |  | sí | sí | Contador del control optimista. |
| `created_at` | `timestamptz` |  | sí |  | Momento de creación. |
| `updated_at` | `timestamptz` |  | sí |  | Momento del último cambio. |

**Apunta a:** `key_request_id` → `key_requests` (al borrar: NO ACTION); `booking_id` → `bookings` (al borrar: NO ACTION); `resident_id` → `residents` (al borrar: NO ACTION); `building_id` → `buildings` (al borrar: NO ACTION).

**La referencian:** `payment_events.payment_id`, `payment_refunds.payment_id`.

**Restricciones:** CHECK: `payments_one_origin_chk`, `payments_amount_chk`, `payments_refund_chk`. Índices: `payments_checkout_session_key` (único), `payments_payment_intent_key` (único), `payments_resident_idx`, `payments_status_idx`.

- `payments_one_origin_chk`: un pago de `extra_key` apunta a `key_requests` y no a `bookings`; uno de `space_booking`, al revés. Siempre exactamente un origen.
- `payments_refund_chk`: `0 ≤ refunded_cents ≤ amount_cents`.
- Únicos: `checkout_session_id` y `payment_intent_id` (un objeto de Stripe nunca se asocia a dos pagos).
- **Control optimista:** se actualiza con `WHERE version = <esperada>` y se suma 1. Si otro proceso cambió el pago antes, la actualización no afecta filas y se reintenta o se informa del conflicto.

#### `payment_events`

Línea de tiempo de cada pago (creado, autorizado, capturado, reembolsado, disputa…). **Solo se añaden filas**, nunca se editan.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `payment_id` | `uuid` | FK → `payments` | sí |  | Pago. |
| `position` | `integer` |  | sí |  | Orden de presentación. |
| `occurred_at` | `timestamptz` |  | sí |  | Cuándo pasó. |
| `type` | `text` |  | sí |  | Tipo técnico del evento. |
| `label` | `text` |  | sí |  | Texto visible. |
| `ref` | `text` |  |  |  | Referencia relacionada (por ejemplo, un reembolso). |
| `stripe_event_id` | `text` |  |  |  | Evento de Stripe que lo originó. |
| `data` | `jsonb` |  |  |  | Detalle crudo (jsonb, para soporte). |

**Apunta a:** `payment_id` → `payments` (al borrar: CASCADE).

**Restricciones:** Índices: `payment_events_position_key` (único).

#### `payment_refunds`

Cada reembolso hecho a un pago. Se crea una fila cada vez que `refunded_cents` sube.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `payment_id` | `uuid` | FK → `payments` | sí |  | Pago. |
| `amount_cents` | `bigint` |  | sí |  | Monto de este reembolso. |
| `reason` | `text` |  | sí |  | Motivo (obligatorio). |
| `actor` | `text` |  | sí |  | Quién lo hizo (`staff:…`, `resident:…`, `system`). |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**Apunta a:** `payment_id` → `payments` (al borrar: CASCADE).

**Restricciones:** CHECK: `payment_refunds_amount_chk`, `payment_refunds_reason_chk`. Índices: `payment_refunds_payment_idx`.

- `payment_refunds_amount_chk`: monto mayor que 0.
- `payment_refunds_reason_chk`: el motivo no puede estar vacío.

#### `stripe_events`

Idempotencia del webhook de Stripe. El webhook inserta el `id` del evento **antes** de procesarlo; si ya existía, lo ignora. Si el proceso falla, borra la fila para que Stripe reintente.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `text` | PK | sí |  | Id del evento de Stripe (`evt_…`). |
| `type` | `text` |  | sí |  | Tipo de evento. |
| `received_at` | `timestamptz` |  | sí | sí | Cuándo llegó. |

#### `mock_checkout_sessions`

Estado del simulador de pagos (`PAYMENTS_MODE=mock`). Al guardarlo en la base de datos, una sesión simulada sobrevive a reinicios y funciona con varias instancias del servidor.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `session_id` | `text` | PK | sí |  | Id de la sesión simulada. |
| `payment_intent_id` | `text` | U | sí |  | Id simulado del intent. |
| `state` | `jsonb` |  | sí |  | Sesión completa (jsonb). |
| `updated_at` | `timestamptz` |  | sí | sí | Último cambio. |


### 8.6 Renta

#### `rent_charges`

Cargo mensual de renta de cada contrato (espejo demo: no se cobra renta real).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `lease_id` | `uuid` | FK → `leases` | sí |  | Contrato relacionado. |
| `period` | `text` |  | sí |  | Mes, `AAAA-MM`. |
| `rent_cents` | `bigint` |  | sí |  | Renta del mes. |
| `late_fee_cents` | `bigint` |  | sí | sí | Recargo por atraso (tras `lateFeeGraceDays`). |
| `late_fee_waived` | `boolean` |  | sí | sí | Si se condonó el recargo. |
| `waived_reason` | `text` |  |  |  | Motivo de la condonación. |

**Apunta a:** `lease_id` → `leases` (al borrar: CASCADE).

**La referencian:** `rent_payments.charge_id`.

**Restricciones:** CHECK: `rent_charges_period_chk`, `rent_charges_amounts_chk`, `rent_charges_waive_reason_chk`. Índices: `rent_charges_lease_period_key` (único).

- Índice único (`lease_id`, `period`): un cargo por contrato y mes.
- `rent_charges_period_chk`: formato `AAAA-MM`.
- `rent_charges_waive_reason_chk`: condonar el recargo exige motivo.

#### `rent_payments`

Pagos aplicados a un cargo de renta. Un cargo puede tener varios (pagos parciales). El saldo es `rent_cents + late_fee_cents (si no se condonó) − suma de pagos`.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `charge_id` | `uuid` | FK → `rent_charges` | sí |  | Cargo pagado. |
| `amount_cents` | `bigint` |  | sí |  | Monto (mayor que 0). |
| `paid_on` | `date` |  | sí |  | Fecha del pago. |
| `method` | `rent_method` |  | sí |  | `autopay_ach`, `manual` u `other`. |
| `position` | `integer` |  | sí | sí | Orden de presentación. |

**Apunta a:** `charge_id` → `rent_charges` (al borrar: CASCADE).

**Restricciones:** CHECK: `rent_payments_amount_chk`. Índices: `rent_payments_charge_idx`.


### 8.7 Renovaciones

#### `renewal_offers`

Renovación de un contrato. Existe una fila por contrato aunque todavía no haya oferta (`has_offer = false`, etapa `not_due`), para que el panel pueda listar los contratos que vencen.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | `JG-REN-1042`, o `pending-<contrato>` antes de que exista oferta. |
| `offer_key` | `text` |  | sí |  | Id de dominio que usa el portal (`RenewalOffer.id`). |
| `lease_id` | `uuid` | FK → `leases` | sí |  | Contrato relacionado. |
| `resident_id` | `uuid` | FK → `residents` | sí |  | Titular del contrato. |
| `has_offer` | `boolean` |  | sí | sí | Si el staff ya creó la oferta. |
| `stage` | `renewal_stage` |  | sí |  | Etapa (ver `renewal_stage`). |
| `current_rent_cents` | `bigint` |  | sí |  | Renta actual (copia). |
| `current_end_date` | `date` |  | sí |  | Fin actual (copia). |
| `respond_by` | `date` |  |  |  | Fecha límite para responder. |
| `sign_by` | `date` |  |  |  | Fecha límite para firmar. |
| `est_offer_label` | `text` |  | sí | sí | Texto "oferta estimada" antes de crearla. |
| `manager_name` | `text` |  | sí |  | Manager que firma la oferta. |
| `manager_initials` | `text` |  | sí |  | Iniciales. |
| `manager_role` | `text` |  | sí |  | Puesto. |
| `manager_phone` | `text` |  | sí |  | Teléfono. |
| `manager_email` | `text` |  | sí |  | Correo (recibe preguntas y avisos). |
| `selected_term_months` | `integer` |  |  |  | Plazo que el residente está mirando. |
| `accepted_term_months` | `integer` |  |  |  | Plazo aceptado. |
| `accepted_rent_cents` | `bigint` |  |  |  | Renta aceptada. |
| `method` | `signing_method` |  |  |  | Método de firma elegido. |
| `decline_reason` | `text` |  |  |  | Motivo si la rechazó. |
| `viewed_at` | `timestamptz` |  |  |  | Primera vez que el residente abrió la oferta. |
| `created_at` | `timestamptz` |  |  |  | Momento de creación. |
| `created_by` | `text` |  |  |  | Quién creó la oferta. |
| `updated_at` | `timestamptz` |  | sí |  | Momento del último cambio. |

**Apunta a:** `lease_id` → `leases` (al borrar: CASCADE); `resident_id` → `residents` (al borrar: NO ACTION).

**La referencian:** `renewal_offer_options.offer_id`, `renewal_questions.offer_id`, `renewal_signings.offer_id`.

**Restricciones:** Índices: `renewal_offers_lease_idx`.

#### `renewal_offer_options`

Opciones de plazo de una oferta (por ejemplo 12, 18 y 24 meses). Índice único (`offer_id`, `term_months`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `offer_id` | `uuid` | FK → `renewal_offers` | sí |  | Oferta. |
| `term_months` | `integer` |  | sí |  | Plazo en meses. |
| `monthly_rent_cents` | `bigint` |  | sí |  | Renta propuesta. |
| `start_date` | `date` |  | sí |  | Inicio del nuevo periodo. |
| `end_date` | `date` |  | sí |  | Fin del nuevo periodo. |
| `start_label` | `text` |  | sí |  | Texto de inicio. |
| `end_label` | `text` |  | sí |  | Texto de fin. |
| `fixed_until_label` | `text` |  | sí |  | Texto "renta fija hasta". |

**Apunta a:** `offer_id` → `renewal_offers` (al borrar: CASCADE).

**Restricciones:** Índices: `renewal_offer_options_key` (único).

#### `renewal_signings`

Proceso de firma de una oferta. Si el residente cambia de método se crea uno nuevo y el anterior deja de estar vigente. Índice único parcial `renewal_signings_one_current`: **solo uno vigente por oferta**.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `offer_id` | `uuid` | FK → `renewal_offers` | sí |  | Oferta. |
| `method` | `signing_method` |  |  |  | `esign`, `visit` o `upload`. |
| `is_current` | `boolean` |  | sí | sí | Si es el proceso vigente. |
| `change_reasons` | `text[]` |  | sí | sí | Motivos cuando el staff pide correcciones (lista de texto). |
| `change_comment` | `text` |  |  |  | Comentario para el residente. |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**Apunta a:** `offer_id` → `renewal_offers` (al borrar: CASCADE).

**La referencian:** `renewal_signers.signing_id`, `renewal_uploads.signing_id`, `renewal_visits.signing_id`.

**Restricciones:** Índices: `renewal_signings_one_current` (único, parcial).

#### `renewal_signers`

Personas que deben firmar (todos los residentes del contrato). Índice único (`signing_id`, `resident_id`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `signing_id` | `uuid` | FK → `renewal_signings` | sí |  | Proceso de firma. |
| `resident_id` | `uuid` | FK → `residents` | sí |  | Firmante. |
| `name` | `text` |  | sí |  | Nombre (copia). |
| `initials` | `text` |  | sí |  | Iniciales. |
| `email` | `text` |  | sí | sí | Correo para la firma electrónica. |
| `signed` | `boolean` |  | sí | sí | Si ya firmó. |
| `reminder_sent` | `boolean` |  | sí | sí | Si se le envió recordatorio. |
| `position` | `integer` |  | sí | sí | Orden de presentación. |

**Apunta a:** `signing_id` → `renewal_signings` (al borrar: CASCADE); `resident_id` → `residents` (al borrar: NO ACTION).

**Restricciones:** Índices: `renewal_signers_key` (único).

#### `renewal_visits`

Cita para firmar en persona (método `visit`). Una por proceso de firma.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `signing_id` | `uuid` | FK → `renewal_signings` · U | sí |  | Proceso de firma (único). |
| `visit_date` | `date` |  | sí |  | Día. |
| `window_start` | `text` |  | sí |  | Inicio de la franja (`10:00`). |
| `window_label` | `text` |  | sí |  | Texto de la franja. |
| `phone` | `text` |  | sí | sí | Teléfono de contacto. |
| `language` | `text` |  | sí | sí | Idioma preferido. |
| `attendee_refs` | `text[]` |  | sí | sí | Refs de los residentes que asistirán. |
| `notes` | `text` |  | sí | sí | Notas. |

**Apunta a:** `signing_id` → `renewal_signings` (al borrar: CASCADE).

#### `renewal_uploads`

Cada entrega del contrato firmado (método `upload`). Si el staff pide cambios, el residente sube la versión 2, 3… Índice único (`signing_id`, `version`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `signing_id` | `uuid` | FK → `renewal_signings` | sí |  | Proceso de firma. |
| `version` | `integer` |  | sí |  | Número de entrega. |
| `submitted_at` | `timestamptz` |  | sí |  | Momento de la entrega. |

**Apunta a:** `signing_id` → `renewal_signings` (al borrar: CASCADE).

**La referencian:** `renewal_upload_files.upload_id`.

**Restricciones:** Índices: `renewal_uploads_key` (único).

#### `renewal_upload_files`

Archivos de cada entrega (PDF, JPG o PNG).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `text` | PK | sí |  | Id del archivo (texto; es el mismo id que usa el dominio). |
| `upload_id` | `uuid` | FK → `renewal_uploads` | sí |  | Entrega. |
| `position` | `integer` |  | sí | sí | Orden de presentación. |
| `name` | `text` |  | sí |  | Nombre original (solo metadato; nunca se usa como clave). |
| `mime` | `text` |  | sí |  | Tipo verificado por el servidor. |
| `bytes` | `integer` |  | sí |  | Tamaño verificado. |
| `storage_key` | `text` |  |  |  | Clave en el bucket: `uploads/renewals/...`. |

**Apunta a:** `upload_id` → `renewal_uploads` (al borrar: CASCADE).

#### `renewal_questions`

Preguntas del residente al manager sobre la oferta, con su respuesta. Índice único (`offer_id`, `ref`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` |  | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `offer_id` | `uuid` | FK → `renewal_offers` | sí |  | Oferta. |
| `from_name` | `text` |  | sí |  | Quién pregunta. |
| `asked_at` | `timestamptz` |  | sí |  | Cuándo. |
| `body` | `text` |  | sí |  | Pregunta. |
| `reply_at` | `timestamptz` |  |  |  | Cuándo se respondió. |
| `reply_by` | `text` |  |  |  | Quién respondió. |
| `reply_body` | `text` |  |  |  | Respuesta. |

**Apunta a:** `offer_id` → `renewal_offers` (al borrar: CASCADE).

**Restricciones:** Índices: `renewal_questions_ref_key` (único).


### 8.8 Documentos

#### `documents`

Documentos que ve el residente: de edificio (reglamento, guías) o privados de un contrato (contrato renovado, recibos subidos por el staff).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `scope` | `document_scope` |  | sí |  | `building` o `lease`. |
| `all_buildings` | `boolean` |  | sí | sí | Documento de edificio para todos los edificios. Si es `false`, ver `document_buildings`. |
| `lease_id` | `uuid` | FK → `leases` |  |  | Contrato (solo si el alcance es `lease`). |
| `title` | `text` |  | sí |  | Título. |
| `meta` | `text` |  | sí | sí | Texto secundario. |
| `updated_on` | `date` |  | sí |  | Fecha de actualización visible. |
| `version` | `integer` |  | sí | sí | Versión (sube al reemplazar el archivo). |
| `flag` | `text` |  | sí | sí | Etiqueta corta ("Updated", "Keep handy"). |
| `visible` | `boolean` |  | sí | sí | Si el residente lo ve. |
| `downloads` | `integer` |  | sí | sí | Contador de descargas del portal (no cuenta en "View as resident"). |
| `lead` | `boolean` |  | sí | sí | Destacado arriba de la lista. |
| `auto` | `boolean` |  | sí | sí | Creado automáticamente (por ejemplo, al contrafirmar una renovación). |
| `source` | `document_source` |  | sí |  | `sample` (PDF de ejemplo), `public` (archivo de `public/`) o `upload` (subido por el staff). |
| `storage_key` | `text` |  |  |  | Clave en el bucket privado. |
| `file_name` | `text` |  |  |  | Nombre original (solo metadato). |
| `mime` | `text` |  |  |  | Tipo. |
| `bytes` | `integer` |  |  |  | Tamaño. |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**Apunta a:** `lease_id` → `leases` (al borrar: CASCADE).

**La referencian:** `document_buildings.document_id`.

**Restricciones:** CHECK: `documents_scope_chk`, `documents_bytes_chk`. Índices: `documents_lease_idx`.

- `documents_scope_chk`: alcance `lease` ⇔ `lease_id` con valor. Un documento de edificio nunca tiene contrato.
- `documents_bytes_chk`: tamaño ≤ 10 MB (10 485 760 bytes).

#### `document_buildings`

Edificios en los que se muestra un documento de edificio que no es para todos. Clave primaria (`document_id`, `building_id`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `document_id` | `uuid` | PK · FK → `documents` | sí |  | Documento. |
| `building_id` | `uuid` | PK · FK → `buildings` | sí |  | Edificio al que pertenece. |

**Apunta a:** `document_id` → `documents` (al borrar: CASCADE); `building_id` → `buildings` (al borrar: CASCADE).


### 8.9 Comunicación

#### `announcements`

Anuncios del portal (cortes de agua, eventos, avisos de pago).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `category` | `text` |  | sí |  | Categoría visible. |
| `icon` | `announcement_icon` |  | sí |  | Icono (ver `announcement_icon`). |
| `title` | `text` |  | sí |  | Título. |
| `description` | `text` |  | sí |  | Texto. |
| `date_label` | `text` |  | sí |  | Fecha visible. |
| `featured` | `boolean` |  | sí | sí | Destacado. |
| `featured_amount` | `text` |  | sí | sí | Cifra grande del destacado (por ejemplo, un importe). |
| `status` | `announcement_status` |  | sí |  | `draft`, `scheduled`, `published` o `archived`. |
| `publish_on` | `date` |  | sí |  | Día de publicación (los programados se publican al avanzar el reloj demo). |
| `expire_on` | `date` |  |  |  | Día de caducidad. |
| `send_email` | `boolean` |  | sí | sí | Si genera correo (va al `outbox`). |
| `read_pct` | `integer` |  | sí | sí | Porcentaje de lectura de ejemplo. |
| `all_buildings` | `boolean` |  | sí | sí | Para todos los edificios; si no, ver `announcement_audiences`. |
| `floor_min` | `integer` |  |  |  | Piso mínimo (segmentación). |
| `floor_max` | `integer` |  |  |  | Piso máximo. |
| `created_at` | `timestamptz` |  | sí | sí | Momento de creación. |

**La referencian:** `announcement_audiences.announcement_id`, `announcement_reads.announcement_id`.

**Restricciones:** CHECK: `announcements_title_chk`, `announcements_floors_chk`. Índices: `announcements_one_featured` (único, parcial).

- `announcements_one_featured`: índice único parcial sobre una constante, filtrado por `featured and status = 'published'`. Resultado: **como mucho un anuncio destacado publicado** a la vez.
- `announcements_title_chk`: título ≤ 80 y descripción ≤ 280 caracteres.
- `announcements_floors_chk`: `floor_min` y `floor_max` van juntos y `floor_min ≤ floor_max`.

#### `announcement_audiences`

Edificios destino de un anuncio que no es para todos. Clave primaria (`announcement_id`, `building_id`).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `announcement_id` | `uuid` | PK · FK → `announcements` | sí |  | Anuncio. |
| `building_id` | `uuid` | PK · FK → `buildings` | sí |  | Edificio al que pertenece. |

**Apunta a:** `announcement_id` → `announcements` (al borrar: CASCADE); `building_id` → `buildings` (al borrar: CASCADE).

#### `announcement_reads`

Qué residente leyó qué anuncio. Alimenta el aviso de "no leídos" de la campanita. Clave primaria (`announcement_id`, `resident_id`). Solo se insertan lecturas de anuncios que el residente puede ver.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `announcement_id` | `uuid` | PK · FK → `announcements` | sí |  | Anuncio. |
| `resident_id` | `uuid` | PK · FK → `residents` | sí |  | Residente relacionado. |
| `read_at` | `timestamptz` |  | sí | sí | Cuándo lo marcó como leído. |

**Apunta a:** `announcement_id` → `announcements` (al borrar: CASCADE); `resident_id` → `residents` (al borrar: CASCADE).

#### `feedback`

Opiniones de los residentes. Pueden ser anónimas.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | Referencia legible y única que ve la interfaz y la auditoría. |
| `building_id` | `uuid` | FK → `buildings` | sí |  | Edificio al que pertenece. |
| `resident_id` | `uuid` | FK → `residents` |  |  | Remitente (null si es anónimo). |
| `anonymous` | `boolean` |  | sí |  | Si es anónimo. |
| `rating` | `integer` |  | sí |  | Calificación 1-5. |
| `topic` | `text` |  | sí |  | Tema (de una lista cerrada en el servidor). |
| `message` | `text` |  | sí |  | Mensaje. |
| `status` | `feedback_status` |  | sí |  | `new`, `in_review`, `resolved` o `archived`. |
| `created_at` | `timestamptz` |  | sí |  | Momento de creación. |

**Apunta a:** `building_id` → `buildings` (al borrar: NO ACTION); `resident_id` → `residents` (al borrar: NO ACTION).

**La referencian:** `feedback_replies.feedback_id`.

**Restricciones:** CHECK: `feedback_anonymous_chk`, `feedback_rating_chk`, `feedback_message_chk`. Índices: `feedback_building_idx`.

- `feedback_anonymous_chk`: `anonymous = (resident_id is null)`. Un feedback anónimo **no guarda ningún enlace** al remitente.
- `feedback_rating_chk`: calificación de 1 a 5.
- `feedback_message_chk`: mensaje de 1 a 1000 caracteres.

#### `feedback_replies`

Respuestas del staff a un feedback. El trigger `feedback_replies_identified_only` **impide responder a un feedback anónimo**.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `feedback_id` | `uuid` | FK → `feedback` | sí |  | Feedback. |
| `position` | `integer` |  | sí |  | Orden de presentación. |
| `replied_at` | `timestamptz` |  | sí |  | Cuándo. |
| `replied_by` | `text` |  | sí |  | Quién respondió. |
| `body` | `text` |  | sí |  | Texto. |

**Apunta a:** `feedback_id` → `feedback` (al borrar: CASCADE).

**Restricciones:** Índices: `feedback_replies_position_key` (único).


### 8.10 Sistema

#### `audit_log`

Registro de auditoría: quién hizo qué, cuándo y sobre qué. El trigger `audit_log_no_update_delete` **rechaza cualquier UPDATE o DELETE**: el historial no se puede alterar (solo `db:reset` lo vacía con TRUNCATE).

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | `AU-<n>`. |
| `at` | `timestamptz` |  | sí |  | Momento. |
| `actor` | `text` |  | sí |  | `staff:<ref>`, `resident:<ref>` o `system` (simulaciones y procesos automáticos). |
| `entity` | `audit_entity` |  | sí |  | Tipo de objeto (ver `audit_entity`). |
| `target_ref` | `text` |  | sí |  | Ref del objeto afectado (`BK-1001`, `PAY-10042`…). |
| `action` | `text` |  | sí |  | Qué se hizo, en texto. |
| `change` | `text` |  |  |  | Cambio, por ejemplo `pending_approval → approved`. |
| `building_id` | `uuid` | FK → `buildings` |  |  | Edificio (null = todos). Si el edificio se borra, queda null. |

**Apunta a:** `building_id` → `buildings` (al borrar: SET NULL).

**Restricciones:** Índices: `audit_log_at_idx`, `audit_log_target_idx`.

#### `outbox`

Correos que la aplicación enviaría. **Nada se entrega**: quedan con estado `not_sent` (o `failed` si no hay destinatario válido). El panel los muestra en `/admin/outbox`.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `uuid` | PK | sí | sí | Identificador interno (uuid). Lo usan las relaciones; la interfaz no lo muestra. |
| `ref` | `text` | U | sí |  | `OB-<n>`. |
| `to_address` | `text` |  | sí |  | Destinatario. |
| `subject` | `text` |  | sí |  | Asunto. |
| `body` | `text` |  | sí |  | Cuerpo. |
| `source` | `text` |  | sí |  | Qué lo generó (aprobación, oferta, recordatorio…). |
| `status` | `outbox_status` |  | sí | sí | `not_sent`, `queued` o `failed`. |
| `attempts` | `integer` |  | sí | sí | Reintentos. |
| `created_at` | `timestamptz` |  | sí |  | Momento de creación. |

**Restricciones:** Índices: `outbox_created_idx`.

#### `email_templates`

Plantillas de correo editables en Settings → Email templates.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `id` | `text` | PK | sí |  | Clave de la plantilla. |
| `name` | `text` |  | sí |  | Nombre. |
| `subject` | `text` |  | sí |  | Asunto. |
| `body` | `text` |  | sí |  | Cuerpo. |
| `position` | `integer` |  | sí | sí | Orden de presentación. |

#### `settings`

Configuración global en formato clave → JSON. Hay dos claves.

| Columna | Tipo | Clave | Obl. | Def. | Descripción |
|---|---|---|---|---|---|
| `key` | `text` | PK | sí |  | `policies` o `demo_clock`. |
| `value` | `jsonb` |  | sí |  | Valor (jsonb). |
| `updated_at` | `timestamptz` |  | sí | sí | Último cambio. |

- `policies`: `bookingApprovalDays`, `lateFeeCents`, `lateFeeGraceDays`, `keySlaBusinessDays`, `keyPriceCents`, `maxKeysPerRequest`, `renewalLeadDays`. El servidor las usa para calcular precios, recargos y plazos.
- `demo_clock`: fecha y hora de la demo, compartida por portal y panel. Solo avanza.


---

## 9. Enumeraciones

Tipos `enum` de Postgres: una columna con uno de estos tipos solo acepta los valores listados.

| Enumeración | Uso | Valores |
|---|---|---|
| `agreement_status` | Estado de un acuerdo de uso. Usada en `space_agreements.status`. | `draft`, `published` |
| `announcement_icon` | Icono de un anuncio. Usada en `announcements.icon`. | `drop`, `cal`, `therm`, `dollar`, `mega` |
| `announcement_status` | Estado de un anuncio. Usada en `announcements.status`. | `draft`, `scheduled`, `published`, `archived` |
| `audit_entity` | Tipo de objeto auditado. Usada en `audit_log.entity`. | `payment`, `request`, `renewal`, `announcement`, `document`, `resident`, `rent`, `feedback`, `space`, `building`, `settings`, `demo`, `session` |
| `booking_status` | Estado de una reserva. Usada en `bookings.status`. | `requested`, `pending_payment`, `pending_approval`, `approved`, `declined`, `cancelled`, `payment_not_completed` |
| `document_scope` | Alcance de un documento. Usada en `documents.scope`. | `building`, `lease` |
| `document_source` | Origen del archivo de un documento. Usada en `documents.source`. | `sample`, `public`, `upload` |
| `feedback_status` | Estado de un feedback. Usada en `feedback.status`. | `new`, `in_review`, `resolved`, `archived` |
| `key_request_status` | Estado de un pedido de llaves. Usada en `key_requests.status`. | `pending_payment`, `paid_pending_pickup`, `ready_for_pickup`, `picked_up`, `payment_not_completed`, `refunded` |
| `key_type` | Tipo de llave. Usada en `key_requests.key_type`. | `apartment`, `mailbox`, `fob` |
| `lease_resident_role` | Rol en el contrato. Usada en `lease_residents.role`. | `primary`, `co_resident` |
| `lease_status` | Estado de un contrato. Usada en `leases.status`. | `active`, `notice`, `moving_out`, `former` |
| `outbox_status` | Estado de un correo en el outbox. Usada en `outbox.status`. | `not_sent`, `queued`, `failed` |
| `payment_purpose` | Para qué es el pago. Usada en `payments.purpose`. | `extra_key`, `space_booking` |
| `payment_status` | Estado de un pago con tarjeta. Usada en `payments.status`. | `pending_payment`, `paid`, `authorized`, `captured`, `released`, `expired`, `failed`, `refunded`, `partially_refunded` |
| `portal_access` | Acceso al portal. Usada en `portal_accounts.status`. | `invited`, `active`, `disabled` |
| `renewal_stage` | Etapa de una renovación. Usada en `renewal_offers.stage`. | `not_due`, `offer`, `method`, `esign_requested`, `esign_sent`, `visit_requested`, `visit_scheduled`, `upload`, `upload_review`, `changes`, `countersign`, `completed`, `declined` |
| `rent_method` | Método de pago de renta. Usada en `rent_payments.method`. | `autopay_ach`, `manual`, `other` |
| `signing_method` | Método de firma. Usada en `renewal_offers.method`, `renewal_signings.method`. | `esign`, `visit`, `upload` |
| `staff_role` | Rol del staff. Usada en `staff_users.role`. | `admin`, `manager`, `staff`, `readonly` |
| `unit_status` | Estado de una unidad. Usada en `units.status`. | `occupied`, `notice`, `vacant` |

---

## 10. Seguridad y acceso

- **RLS activado en todas las tablas y sin políticas.** La API pública de Supabase (la que usa la llave publicable `sb_publishable_…`) no puede leer ni escribir nada. Solo el servidor, conectado con el rol propietario de las tablas, accede a los datos.
- **`REVOKE ALL ON SCHEMA app FROM PUBLIC`**: ningún rol genérico tiene permisos sobre el esquema.
- **Credenciales solo en el servidor:** `DATABASE_URL`, `DATABASE_URL_DIRECT` y `SUPABASE_SECRET_KEY` nunca llevan el prefijo `NEXT_PUBLIC_`, el código que los usa importa `server-only`, y se verificó que no aparecen en los archivos que llegan al navegador.
- **Logs sin secretos:** `src/lib/log.ts` registra solo el nombre y el código del error, no el mensaje del driver (puede repetir parámetros de la consulta). Los scripts ocultan cualquier cadena `postgres://…` en sus mensajes.
- **Autorización en el servidor, no en la base de datos:** como RLS no tiene políticas, quién ve qué lo decide el servidor (sesión firmada, rol, edificios con `scopeStateFor`, contrato tomado de la cookie). La base de datos asegura la **integridad** de los datos (sección 5).
- **Archivos:** el bucket es privado; las claves (`storage_key`) son aleatorias y nunca usan el nombre del usuario; las descargas pasan por rutas del servidor que redirigen a enlaces firmados de 60 segundos.

---

## 11. Migraciones, seed y mantenimiento

### Migraciones (`drizzle/`)

| Archivo | Contenido |
|---|---|
| `0000_init.sql` | Esquema `app`, enumeraciones, tablas, claves, índices y CHECKs (generado por `npm run db:generate` desde `src/lib/db/schema`). |
| `0001_constraints_rls.sql` | Lo que Drizzle no expresa: FK diferible `units.current_lease_id`, secuencia `app.ref_seq`, triggers de `audit_log` y `feedback_replies`, RLS en todas las tablas y `REVOKE` del esquema. |

Para cambiar el modelo: editar `src/lib/db/schema/*.ts` → `npm run db:generate` (crea una migración nueva) → revisar el SQL → `npm run db:migrate`.

### Comandos

```bash
npm run db:migrate   # aplica las migraciones pendientes (DATABASE_URL_DIRECT)
npm run db:seed      # crea o ajusta el bucket privado y carga el seed; idempotente
npm run db:reset     # TRUNCATE de las tablas, borra archivos subidos y vuelve a sembrar
```

- El **seed** (`src/lib/db/seed.ts`) carga un mundo ficticio coherente: edificios, unidades, contratos, residentes, staff demo, espacios con precios y acuerdos, reservas, llaves, pagos, renta, renovaciones en varias etapas, anuncios, feedback, documentos con PDFs de ejemplo, plantillas, políticas y el reloj demo. Ejecutarlo dos veces no duplica nada.
- El **reset** también está disponible desde el panel (solo perfil admin y con `DEMO_MODE=true`) y afecta a todos los usuarios.

### Pruebas

`npm test` aplica las migraciones reales sobre **PGlite** (Postgres en memoria) y comprueba ida y vuelta del estado, idempotencia del seed, secuencia de refs, reservas con cotización, versiones de pago, reclamo de eventos de Stripe, sesiones simuladas, outbox y ofertas de renovación.

---

## 12. Limitaciones y diferencias con la propuesta

- **Datos de demostración.** Residentes, contratos y renta son ficticios. No hay sincronización con ManageGo ni importación desde Excel (sí están en la propuesta).
- **La renta es un espejo.** `rent_charges` y `rent_payments` no cobran nada; sirven para mostrar saldos y probar recargos.
- **Firma electrónica anotada, no integrada.** Las etapas `esign_*` registran envíos y firmas; no hay conexión con Dropbox Sign.
- **Correos sin envío.** `outbox` acumula mensajes con estado `not_sent`.
- **Sin invitaciones reales de staff ni proveedor de identidad.** `staff_users` es una lista demo; no hay tablas de invitaciones ni de sesiones (las sesiones viven en cookies firmadas).
- **Un único bloqueo global de escritura.** Suficiente para la demo; en producción convendría un bloqueo más fino.
- **El límite de 5 pagos cada 10 minutos** se cuenta en la memoria del servidor, no en una tabla.
- **Tablas de la propuesta que no existen aquí:** por ejemplo `staff_invitations`, `building_settings`, `ledger_entries`, `rent_payment_methods` y las de importación. Ver [modelo-base-de-datos.md](modelo-base-de-datos.md) y [matriz-cobertura.md](matriz-cobertura.md).
