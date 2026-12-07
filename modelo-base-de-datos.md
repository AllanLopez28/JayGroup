## Resumen

Una sola base de datos **PostgreSQL** para el portal de residentes y el panel de admin. Tiene 41 tablas en 10 módulos. El modelo sale de lo que ya está definido en el proyecto. No agrega pantallas ni funciones nuevas.

- **Fuentes revisadas:** la vista previa del panel de admin (18 vistas, roles y datos demo), el documento "Panel de admin — Fuentes de datos, sincronización y almacenamiento", el plan de renovaciones v2.1 (`claude/lease-renewal-plan-v2.md`), el prompt de renovaciones de la Fase 1 (tipos del dominio) y `PROJECT.md`.
- **Probado:** el archivo `schema.sql` adjunto se cargó en PostgreSQL 16 sin errores. También se probaron con datos de ejemplo las reglas principales: un solo método de firma activo por oferta, feedback anónimo sin residente, un solo anuncio destacado y motivo obligatorio para quitar un late fee.
- **Lo que no se inventó:** los valores que nadie ha confirmado quedan como `TODO(client)` en el SQL y aparecen en la lista del final.

### Convenciones

- Dinero en **centavos** (`bigint`), como pide el prompt de la Fase 1.
- Fechas de negocio en `America/New_York`.
- Cada fila que viene de ManageGo guarda su id (`managego_tenant_id`, `managego_lease_id`). Así, la siguiente importación actualiza a la misma persona en vez de duplicarla.
- Cada solicitud tiene un número legible (`ref`) con el formato de la vista previa: `JG-REN-1042`, `BK-2041`, `KR-311`, `PAY-7790`.
- Archivos (PDF, escaneos) en almacenamiento privado. La base solo guarda sus datos y la ruta.

## Mapa general

```mermaid
erDiagram
  buildings ||--o{ units : tiene
  buildings ||--|| building_settings : reglas
  buildings ||--o{ spaces : tiene
  units ||--o{ leases : tiene
  leases ||--o{ lease_residents : incluye
  residents ||--o{ lease_residents : firma
  residents ||--o| portal_accounts : accede
  leases ||--o{ ledger_entries : renta
  leases ||--o{ renewal_offers : renueva
  renewal_offers ||--o{ renewal_offer_options : opciones
  renewal_offers ||--o{ renewal_signings : firma
  renewal_signings ||--o{ renewal_signers : firmantes
  renewal_signings ||--o{ renewal_visits : visita
  renewal_signings ||--o{ renewal_uploads : subida
  spaces ||--o{ space_price_versions : precios
  spaces ||--o{ space_agreements : acuerdos
  spaces ||--o{ bookings : reservas
  residents ||--o{ bookings : reserva
  residents ||--o{ key_requests : pide
  bookings }o--o| payments : cobra
  key_requests }o--o| payments : cobra
  payments ||--o{ payment_refunds : reembolsos
  leases ||--o{ documents : privados
  buildings ||--o{ documents : generales
  announcements ||--o{ announcement_reads : lecturas
  buildings ||--o{ feedback : recibe
  staff_users ||--o{ staff_building_access : edificios
```

## Tablas por módulo

La columna "Dueño" dice quién escribe el dato: **ManageGo** (llega por importación y no se edita en el panel), **Excel** (carga inicial), **Panel** (staff), **Portal** (residente) o **Stripe**.

### 1. Staff y permisos

| Tabla | Qué guarda | Campos clave | Dueño | De dónde sale |
| --- | --- | --- | --- | --- |
| `staff_users` | Usuarios del staff | `role` (admin, manager, staff, readonly), `all_buildings`, `auth_subject`, `active` | Panel | Login y Settings → Staff users de la vista previa |
| `staff_building_access` | Qué edificios ve cada uno | `staff_id`, `building_id` | Panel | Mimi y front desk solo ven The Fleet; admin y viewer ven todos |

Lo que puede hacer cada rol (aprobar, reembolsar, publicar) queda en el código, igual que en la vista previa. La base solo guarda el rol.

### 2. Edificios y unidades

| Tabla | Qué guarda | Campos clave | Dueño | De dónde sale |
| --- | --- | --- | --- | --- |
| `buildings` | Edificios | `name`, `neighborhood`, `address`, `status` (completed, now_leasing, in_development), `website_url`, `team_phone`, `team_email`, `leasing_manager_id` | Excel / datos del sitio, después el Panel | `PROJECT.md` y Buildings & units |
| `units` | Unidades | `label` (14C), `floor`, `regulation_type` (market, rent_stabilized, affordable) | Excel o ManageGo | Prompt Fase 1. `floor` existe porque los anuncios van por piso ("Floors 10–16") |
| `building_settings` | Reglas por edificio | plazos 12/24, aumento sugerido, `offer_lead_days` (120), métodos de firma habilitados, plantilla de Dropbox Sign, quién contrafirma, SLA | Panel | Plan v2.1 §7 y `BuildingRenewalRules` |
| `visit_availability`, `visit_blackout_dates` | Horarios para visitas de firma y días bloqueados | día, rango, cupos | Panel | Plan v2.1 §3.2 |

La ocupación no se guarda en ninguna columna. Se calcula como unidades con contrato activo ÷ total de unidades.

### 3. Residentes y contratos

| Tabla | Qué guarda | Campos clave | Dueño | De dónde sale |
| --- | --- | --- | --- | --- |
| `residents` | Personas | nombre, email, teléfono, `managego_tenant_id` | ManageGo o Excel | Residents |
| `leases` | Contratos | `account_number`, fechas, `move_in_date`, `monthly_rent_cents`, depósito, `status` (active, notice, former), `autopay`, `balance_cents` | ManageGo o Excel | Ficha del residente. La renta es individual por contrato |
| `lease_residents` | Quién está en cada contrato | `role` (primary, co_resident) | ManageGo o Excel | Daniel y Ana Reyes comparten la unidad 14C. Todos deben firmar la renovación |
| `portal_accounts` | Acceso al portal | `status` (invited, active, disabled), `last_login_at` | Portal | Columna "Portal" de Residents |

### 4. Renta (copia de ManageGo)

| Tabla | Qué guarda | Dueño |
| --- | --- | --- |
| `ledger_entries` | Cargos de renta, pagos, late fees y exenciones (con motivo obligatorio) | ManageGo |
| vista `rent_periods` | Totales por contrato y mes para el Rent ledger y la gráfica de cobro | Se calcula |

El estado del mes (due, paid, partial, overdue, late_fee_applied, waived) lo calcula la app con la regla de Settings. No se guarda en la base.

### 5. Pagos con tarjeta (Stripe)

| Tabla | Qué guarda | Campos clave |
| --- | --- | --- |
| `payments` | Pagos de llaves y reservas | `purpose`, `amount_cents`, `refunded_cents`, `status` (pending_payment, paid, authorized, captured, released, expired, failed, refunded, partially_refunded), ids de Stripe, marca y últimos 4 de la tarjeta, `capture_deadline` |
| `payment_refunds` | Reembolsos parciales o totales | monto, `reason` obligatorio, quién lo hizo |
| `stripe_events` | Cada aviso de Stripe (webhook) | `stripe_event_id` único, para no procesar dos veces el mismo aviso |

Nunca se guarda el número de la tarjeta. `livemode = false` mientras Stripe siga en modo sandbox.

### 6. Espacios y reservas

| Tabla | Qué guarda | Campos clave |
| --- | --- | --- |
| `spaces` | Rooftop terrace, Resident lounge, Game room, Fitness center | horario, `is_bookable`, `requires_payment`, `requires_agreement` |
| `space_price_versions` | Tarifas con fecha de inicio. Un cambio crea una versión nueva y no borra la anterior | $250/h, mínimo 3 h, limpieza $150, 30 invitados, overtime $62.50 cada 15 min, cancelación tardía $200, 10 días sin costo |
| `space_agreements` | Versiones del acuerdo del Lounge (v1 en borrador) + PDF | `version_label`, `is_draft` |
| `bookings` | Reservas | fecha, hora, duración, rango de invitados, `status` (requested, pending_payment, pending_approval, approved, declined, cancelled, payment_not_completed), **copia del total y de la versión del precio y del acuerdo**, vencimiento de la retención, motivo de rechazo |

Cada reserva guarda el precio que vio el residente. Por eso las reservas ya hechas no cambian cuando el manager sube la tarifa.

Los choques de horario solo generan un aviso, como en la vista previa. Si se quiere bloquearlos, el SQL explica la restricción que habría que agregar.

### 7. Llaves extra

`key_requests`: tipo (apartment_key, building_fob, mailbox_key), cantidad, copia del precio por llave, `status` (pending_payment, paid_pending_pickup, ready_for_pickup, picked_up, payment_not_completed, refunded), quién la preparó, quién la recogió y quién la entregó.

### 8. Documentos

`documents`: alcance `building` (con `building_id` vacío = todos los edificios) o `lease` (privado de un contrato), título, descripción, `visible`, `is_pinned`, `auto_generated` (recibos, contrato renovado), contador de descargas y límite de 10 MB.

### 9. Renovaciones (plan v2.1)

| Tabla | Qué guarda |
| --- | --- |
| `renewal_offers` | Estado principal (offer_draft, offer_sent, viewed, accepted, docs_pending, signing, completed, declined, expired), renta actual copiada, *Respond by*, *Sign by*, versión del contrato |
| `renewal_offer_options` | Opción de 12 y 24 meses con su renta y si exige aviso por aumento ≥ 5 % |
| `renewal_signings` | Método de firma (esign, visit, upload) con su sub-estado. Solo uno activo por oferta; al cambiar de método se cancela el anterior |
| `renewal_signers` | Quién firmó y cuándo, por residente |
| `renewal_visits` | Cita: fecha, rango, teléfono, asistentes, idioma, personal asignado, reprogramaciones |
| `renewal_uploads`, `renewal_upload_files` | Cada versión subida, la casilla "all residents signed" y la revisión (resultado, motivos, comentario) |
| `staff_tasks` | Bandeja `/admin/tasks`: enviar por Dropbox Sign, reenviar, confirmar visita, revisar subida, contrafirmar |

"Not due" y "upcoming" no se guardan como filas. Se calculan con la fecha de fin del contrato y los 120 días de `building_settings`.

### 10. Comunicación y sistema

| Tabla | Qué guarda |
| --- | --- |
| `announcements` | Categoría, ícono, título (máx. 80), texto, fecha mostrada, destacado (solo uno a la vez), estado, publicación programada, vencimiento, enviar por correo |
| `announcement_audiences` | Edificio y, si aplica, rango de pisos. Sin filas = todos los edificios |
| `announcement_reads` | Quién leyó cada anuncio |
| `feedback`, `feedback_replies` | Calificación, tema, mensaje, estado y respuesta del staff. **Si es anónimo, no se guarda el residente** |
| `notifications` | Campana del staff y avisos en el portal |
| `outbox`, `email_templates` | Correos enviados, en cola o fallidos, y las 6 plantillas de Settings |
| `audit_log` | Quién cambió qué, cuándo, de qué estado a cuál y el valor anterior. Solo se agregan filas |
| `settings` | Políticas generales o por edificio: late fee, precio y máximo de llaves, SLA de llaves, ventana de aprobación, días para ofrecer renovación |
| `import_runs`, `import_issues` | Cada importación de ManageGo o Excel y las diferencias que hay que revisar con la empresa |

## Diferencias encontradas al cruzar los documentos

1. **Nombres de estados de renovación.** La vista previa usa `offer`, `method`, `upload`, `upload_review`, `changes` y `countersign`. El plan v2.1 usa `offer_sent` → `accepted` y los sub-estados `awaiting_upload`, `upload_under_review`, `changes_requested` y `countersigned`. En la base quedaron los nombres del plan; las etiquetas que ve el residente salen del diccionario de estados de la app.
2. **Registrar pagos de renta.** La vista previa permite "Record payment" y quitar el late fee. El documento de fuentes dice que, si ManageGo sigue cobrando, el ledger debe ser solo lectura. Hay que decidir uno de los dos.
3. **Late fee de $50 después del día 5.** Está en la vista previa y en el anuncio demo, pero falta que la empresa lo confirme. Queda en `settings`.
4. **Barrio de Sunrose Tower.** La vista previa del admin dice "Brooklyn"; `PROJECT.md` dice Hamilton Heights (620 West 153rd Street, en Manhattan). Hay que corregirlo antes de cargar los edificios.
5. **Edificios del portal.** El admin tiene 7 (incluye Greenpoint Waterfront, en desarrollo). El directorio del sitio tiene 16 propiedades. Falta confirmar cuáles entran al portal.
6. **Dominio de los correos del staff.** Se usa `@jaygroupny.com`, pero el dominio sigue por confirmar (`jaygroupny.com` o `thejaygroupnyc.com`).

## Por confirmar antes de crear la base en producción

- Columnas reales del export de ManageGo y del Excel. Con eso se hace la tabla de equivalencias y se confirma si existen `managego_unit_id` y `managego_lease_id`.
- Qué unidades son rent stabilized o affordable (`units.regulation_type`).
- Proveedor de login del staff (Microsoft 365 o Google) y del residente.
- Reglas por edificio: días para responder y para firmar, quién contrafirma, SLA, horarios de visita y si se atiende en español.
- Ventana de aprobación de reservas (la vista previa la marca como pendiente).
- Si se bloquean los choques de horario o solo se avisa.
- Proveedor de la base (Supabase, Neon o AWS RDS) y del almacenamiento de archivos.

## Siguientes pasos

1. Revisar este modelo con Allan y resolver las 6 diferencias de arriba.
2. Con el Excel y el export de ManageGo autorizados, llenar la tabla de equivalencias y ajustar las columnas.
3. Pasar `schema.sql` a migraciones en el repo (con la herramienta que elija el equipo) y sembrar los datos demo de la vista previa.
4. Conectar primero Spaces & pricing y Bookings, como dice el orden de trabajo del documento de fuentes.
