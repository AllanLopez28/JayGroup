# Informe de la aplicación The Jay Group

Este documento explica, en lenguaje sencillo, **qué es la aplicación, cómo funciona por dentro y cómo está organizada la base de datos**. Está pensado para leerse de principio a fin, pero cada sección se entiende sola.

> **Estado al 9 de diciembre de 2026:** el código está terminado y compila. Typecheck, lint y las 37 pruebas pasan, y `npm run build` funciona. Todavía **no se ha conectado a la base de datos real de Supabase**: faltan las contraseñas y llaves secretas (sección 15). Hasta entonces nada se ha probado contra Supabase de punta a punta.

---

## 1. Resumen en una página

La aplicación tiene **tres partes** dentro del mismo proyecto Next.js:

| Parte | Dirección | Para quién | Qué hace |
|---|---|---|---|
| Sitio público | `/`, `/news`, `/commercial/...` | Cualquier visitante | Web corporativa: edificios, noticias, locales. No usa la base de datos. |
| Portal de residentes | `/resident-portal/...` | Inquilinos | Ver contrato y pagos, pedir llaves extra, reservar espacios, renovar el contrato, dar feedback, leer anuncios, descargar documentos. |
| Panel de staff | `/admin/...` | Empleados de The Jay Group | Gestionar todo lo anterior: aprobar reservas, entregar llaves, reembolsar, crear ofertas de renovación, publicar anuncios, subir documentos, ver la auditoría. |

**La idea central:** el portal y el panel leen y escriben **la misma base de datos** (Supabase Postgres). Si un residente reserva el salón, el staff lo ve en su panel en la siguiente carga. Si el staff lo aprueba, el residente lo ve aprobado.

Todo son **datos de demostración**: residentes ficticios, pagos con Stripe en modo prueba (o un simulador), y correos que **nunca se envían** (quedan guardados en una "bandeja de salida" con estado `not_sent`).

```
             Navegador del residente              Navegador del staff
                     │                                    │
          /resident-portal/*                         /admin/*
                     │                                    │
                     ▼                                    ▼
        ┌──────────────────────── Servidor Next.js ────────────────────────┐
        │  proxy.ts (¿hay sesión?)  →  páginas y Server Actions            │
        │  Comprueba quién eres, qué puedes hacer y sobre qué edificios    │
        └───────────────┬───────────────────────────────┬──────────────────┘
                        │                               │
                        ▼                               ▼
          Supabase Postgres (esquema "app")    Supabase Storage (bucket privado)
          datos: residentes, pagos, etc.       archivos: PDFs, fotos de firmas
                        │
                        ▼
               Stripe (sandbox) o simulador de pagos
```

---

## 2. Las piezas técnicas, explicadas

| Pieza | Qué es | Para qué se usa aquí |
|---|---|---|
| **Next.js 16** | Framework web de React | Genera las páginas en el servidor y ejecuta las "Server Actions" (funciones del servidor que el navegador puede llamar, como "aprobar reserva"). |
| **React 19** | Librería de interfaz | Todas las pantallas. |
| **Supabase Postgres** | Base de datos en la nube | Guarda todos los datos en el esquema `app`. |
| **Supabase Storage** | Almacén de archivos en la nube | Guarda los PDF e imágenes en un bucket **privado** (`jaygroup-files`). |
| **Drizzle ORM + postgres.js** | Traductor entre TypeScript y SQL | El código escribe consultas en TypeScript; Drizzle las convierte en SQL **parametrizado** (sin riesgo de inyección SQL). |
| **Stripe (sandbox)** | Pasarela de pagos | Cobros de llaves extra y retenciones de tarjeta para reservas. Solo claves de prueba (`sk_test_`). |
| **Simulador de pagos** | `MockGateway` | Alternativa a Stripe con botones "Pay / Decline / Cancel". Su estado se guarda en la base de datos. |
| **PGlite** | Postgres que corre en memoria | Solo en las pruebas automáticas: así se prueban las migraciones reales sin internet. |

### Dos modos de datos (`DATA_MODE`)

- **`db`** (normal): todo va a Supabase.
- **`memory`** (solo pruebas): los datos viven en la memoria del proceso y se pierden al reiniciar. Las pruebas automáticas lo usan por defecto.

---

## 3. Cómo entra cada persona (sesiones)

No hay contraseñas reales. Es una demo con **perfiles fijos** guardados en la base de datos.

### Residentes

1. En `/resident-portal/login` aparecen botones de residentes demo (los marcados con `portal_accounts.demo_login = true`). También se puede escribir el correo de un residente con acceso al portal; la contraseña se ignora y nunca se guarda ni se registra.
2. Al elegir uno, el servidor crea la cookie **`jg_session`**. La cookie:
   - es `httpOnly` (JavaScript del navegador no puede leerla);
   - está **firmada con HMAC** usando `SESSION_SECRET`, así que no se puede falsificar ni editar;
   - solo lleva el id del residente, su contrato (lease) y la fecha de caducidad.
3. **El contrato siempre sale de la cookie, nunca de lo que envía el navegador.** Un residente no puede pedir datos de otro contrato cambiando un id.

### Staff

1. En `/admin/login` aparecen los perfiles demo (`staff_users.demo_profile = true`), o se puede escribir un correo `@jaygroupny.com` de un usuario activo. La contraseña se ignora y nunca se guarda.
2. El servidor crea la cookie **`jg_staff_session`**, también firmada. Solo viaja a rutas `/admin` (`path=/admin`).
3. **En cada petición** el servidor vuelve a buscar al usuario en la base de datos. Si alguien lo desactiva, pierde el acceso al instante.

| Perfil demo | Rol | Edificios | Qué puede hacer |
|---|---|---|---|
| Admin | `admin` | Todos | Todo, incluido Demo tools y "Reset demo" |
| Leasing manager | `manager` | The Fleet Brooklyn | Editar, aprobar, reembolsar, llaves, renovaciones, publicar |
| Front desk | `staff` | The Fleet Brooklyn | Llaves. No ve el feedback anónimo |
| Read only | `readonly` | Todos | Solo mirar |

### El portero: `src/proxy.ts`

Antes de cargar cualquier página de `/resident-portal/dashboard/*` o `/admin/*`, el proxy mira si hay una sesión válida. Si no la hay, redirige al login con `?next=` (la página a la que querías ir). Ese `next` se valida: solo se aceptan rutas internas, para que nadie pueda usarlo para mandarte a otro sitio.

El proxy es solo la primera barrera: **cada página, ruta y acción vuelve a comprobar la sesión en el servidor.**

### "View as resident" (ver como residente)

Un admin o manager puede abrir el **portal real** de un residente de su edificio para ver exactamente lo que ese residente ve:

- Se crea una sesión de residente marcada como **vista previa del staff** (`viewAs`).
- Arriba aparece una franja "Staff preview" con un botón para salir.
- Es **solo lectura**: cualquier intento de escribir (reservar, pagar, enviar feedback) lo rechaza el servidor (`getWritableSession`).
- Las descargas en este modo no suben el contador de descargas.
- Entrar y salir quedan registrados en la auditoría.

### Modo demo y producción (`DEMO_MODE`)

Si la app corre en producción (`NODE_ENV=production`) y `DEMO_MODE` no vale exactamente `true`, **el login demo, Demo tools y el reset no existen**. El servidor los rechaza aunque alguien intente llamar a esas funciones a mano.

---

## 4. Cómo viaja una acción (de un clic a la base de datos)

### En el portal del residente (ejemplo: pedir 2 llaves extra)

1. El residente elige "2 llaves de apartamento" y pulsa **Send request**.
2. El navegador llama a una Server Action enviando **solo** el tipo de llave y la cantidad. Nunca envía precios.
3. El servidor:
   - lee la sesión (`requireResident`) y obtiene residente, contrato y edificio;
   - comprueba que el tipo de llave exista y la cantidad esté permitida;
   - **calcula el precio** con las políticas guardadas en la base de datos ($25 por llave);
   - pide un número de referencia (`KR-10023`) a la secuencia compartida;
   - guarda la solicitud y el pago bajo un **bloqueo de escritura** (sección 6);
   - crea la sesión de pago en Stripe o en el simulador y redirige al residente a pagar.
4. Cuando el pago se confirma (webhook de Stripe o botón del simulador), la solicitud pasa a `paid_pending_pickup` y el pago a `paid`.

### En el panel del staff (ejemplo: aprobar una reserva)

Todas las acciones del staff pasan por **una sola puerta**: `runAdminCommand`.

```
Navegador:   act("approveBooking", "BK-1001")
                 │  solo envía: nombre del comando + ids + decisiones + texto libre
                 ▼
Servidor:    runAdminCommand
             1. ¿Hay sesión de staff?                     → si no, error
             2. ¿El comando está en la lista blanca?      → registry.ts (~70 comandos)
             3. ¿Los argumentos son válidos?              → ids, fechas, textos ≤ 500/1000 caracteres
             4. ¿Es un comando de demo? → exige DEMO_MODE
             5. Bloqueo de escritura (nadie más escribe a la vez)
                a. Lee el estado completo de la base de datos
                b. Ejecuta el comando "puro" con el perfil del servidor
                   (comprueba rol y edificios: can / inScope)
                c. Efectos en la pasarela: capturar, liberar, reembolsar, expirar
                d. Guarda SOLO lo que cambió (diff) + auditoría + bandeja de salida
             6. Refresca las páginas del panel y del portal (revalidatePath)
             7. Devuelve { ok, mensaje, estado recortado a tus edificios }
                 │
                 ▼
Navegador:   reemplaza su estado con el que devolvió el servidor y muestra el aviso
```

**Comandos puros:** cada comando es una función que recibe el estado y devuelve un estado nuevo o un error, sin tocar nada más. Esto los hace fáciles de probar (hay 22 pruebas solo del panel). El servidor se encarga de leer, guardar y llamar a Stripe.

**El navegador nunca decide nada importante.** Solo envía ids, decisiones ("aprobar", "rechazar") y texto libre (motivos de hasta 500 caracteres, mensajes de hasta 1000). Los montos, permisos y estados los calcula el servidor.

**Recorte por edificio:** antes de mandar datos al navegador, `scopeStateFor` quita todo lo que no pertenece a los edificios del perfil. El front desk de The Fleet nunca recibe datos de otros edificios, ni siquiera ocultos.

---

## 5. La base de datos: principios generales

Antes de ver las tablas, estas reglas valen para todas:

| Regla | Qué significa | Por qué |
|---|---|---|
| **Esquema `app`** | Todas las tablas viven en `app.*`, separadas de las tablas internas de Supabase. | Orden y aislamiento. |
| **RLS activado y sin políticas** | Row Level Security está encendido en todas las tablas, sin reglas que den acceso. | La API pública de Supabase (la que usa la llave publicable) **no puede leer ni escribir nada**. Solo el servidor, con la cadena de conexión, accede a los datos. |
| **Dos identificadores** | Cada fila tiene un `id` (uuid interno) y un `ref` legible (`BK-1001`, `PAY-10042`). | Las relaciones entre tablas usan el uuid; la interfaz y la auditoría muestran el `ref`. |
| **Secuencia compartida** | `app.ref_seq` (empieza en 10000) da los números de los `ref` nuevos. | El portal y el panel nunca generan dos refs iguales. |
| **Dinero en centavos** | Columnas `*_cents` con enteros. | Evita errores de redondeo con decimales. |
| **Fechas "naive" de Nueva York** | Las fechas de negocio (`2026-12-04`) se guardan como fecha simple; los momentos exactos como `timestamp with time zone`. | Todo el negocio está en Nueva York. |
| **Bloqueo de escritura** | Toda escritura corre en una transacción con un *advisory lock* (número 4270311). | Si el residente y el staff escriben a la vez, uno espera al otro y nadie pisa cambios. |
| **Reglas dentro de la base de datos** | `CHECK`, índices únicos y triggers. | Aunque el código tuviera un error, la base de datos rechaza datos imposibles (sección 7.10). |
| **JSON solo para lo decorativo** | `jsonb` solo en datos que se leen enteros y nunca se filtran (reglas de un espacio, líneas de recibo, configuración). | Todo lo que se busca o relaciona tiene columnas normales. |

---

## 6. Mapa general de relaciones

El centro de todo es **edificio → unidad → contrato → residentes**. Casi todo lo demás cuelga del residente, del contrato o del edificio.

```mermaid
erDiagram
    buildings ||--o{ units : "tiene"
    buildings ||--o{ leases : "tiene"
    units ||--o{ leases : "se alquila con"
    leases ||--|{ lease_residents : "incluye"
    residents ||--|| lease_residents : "pertenece a un contrato"
    residents ||--o| portal_accounts : "acceso al portal"

    staff_users ||--o{ staff_building_access : "puede ver"
    buildings ||--o{ staff_building_access : ""

    buildings ||--o{ spaces : "tiene espacios"
    spaces ||--o{ space_price_versions : "precios por versión"
    spaces ||--o{ space_agreements : "acuerdos por versión"
    spaces ||--o{ space_blocked_dates : "fechas bloqueadas"
    spaces ||--o{ bookings : "se reserva"
    residents ||--o{ bookings : "reserva"
    bookings ||--o{ booking_checklist_items : ""
    bookings ||--o{ booking_notes : ""

    residents ||--o{ key_requests : "pide llaves"
    key_requests ||--o{ key_request_notes : ""

    key_requests ||--o| payments : "se paga con"
    bookings ||--o| payments : "se paga con"
    payments ||--o{ payment_events : "historial"
    payments ||--o{ payment_refunds : "reembolsos"

    leases ||--o{ rent_charges : "cargos mensuales"
    rent_charges ||--o{ rent_payments : "pagos de renta"

    leases ||--o{ renewal_offers : "renovación"
    renewal_offers ||--o{ renewal_offer_options : "opciones 12/18/24 meses"
    renewal_offers ||--o{ renewal_signings : "proceso de firma"
    renewal_signings ||--o{ renewal_signers : "firmantes"
    renewal_signings ||--o| renewal_visits : "visita"
    renewal_signings ||--o{ renewal_uploads : "subidas (versiones)"
    renewal_uploads ||--o{ renewal_upload_files : "archivos"
    renewal_offers ||--o{ renewal_questions : "preguntas"

    leases ||--o{ documents : "documentos privados"
    documents ||--o{ document_buildings : "documentos de edificio"

    announcements ||--o{ announcement_audiences : "para qué edificios"
    announcements ||--o{ announcement_reads : "quién lo leyó"
    buildings ||--o{ feedback : "recibe"
    residents |o--o{ feedback : "envía (null si anónimo)"
    feedback ||--o{ feedback_replies : "respuestas"
```

Tablas sueltas (sin relaciones fuertes): `audit_log`, `outbox`, `email_templates`, `settings`, `stripe_events`, `mock_checkout_sessions`.

---

## 7. Las tablas, una por una

### 7.1 Propiedades y personas (`core.ts`)

| Tabla | Qué guarda | Relaciones y reglas importantes |
|---|---|---|
| `buildings` | Edificios: nombre, barrio, dirección, foto, manager, teléfono y correo del equipo, si está en desarrollo. | `ref` es el slug del proyecto (`the-fleet`), el mismo que usa la web pública. |
| `units` | Apartamentos: etiqueta (`14C`), piso, estado (`occupied`, `notice`, `vacant`). | Pertenece a un edificio. No puede haber dos `14C` en el mismo edificio. `current_lease_id` apunta al contrato actual (relación circular con `leases`, resuelta con una clave "diferible"). |
| `leases` | Contratos: unidad, número de cuenta, fechas, renta mensual, depósito, autopay, estado. | La fecha de fin debe ser posterior a la de inicio y la renta mayor que cero (`CHECK`). |
| `residents` | Personas: nombre, correo, teléfono. | El correo es único sin importar mayúsculas. |
| `lease_residents` | Quién vive en cada contrato y con qué rol (`primary` o `co_resident`). | Une `leases` y `residents`. Cada residente está en **un solo** contrato y cada contrato tiene **un solo** titular. |
| `portal_accounts` | Acceso del residente al portal: estado (`invited`, `active`, `disabled`), último acceso, si aparece como botón demo. | Uno por residente como máximo. |
| `staff_users` | Empleados: nombre, correo, rol, si ve todos los edificios, si está activo, si es perfil demo. | Correo único. |
| `staff_building_access` | Qué edificios ve cada empleado (cuando no ve todos). | Une `staff_users` y `buildings`. |

**Cómo se lee:** "El residente Liam vive en el contrato L-1042 (titular), que es de la unidad 14C del edificio The Fleet".

### 7.2 Espacios y reservas (`spaces.ts`)

| Tabla | Qué guarda | Relaciones y reglas |
|---|---|---|
| `spaces` | Espacios comunes (Resident Lounge, gimnasio…): horario, si está activo, icono, reglas de la casa. | Pertenece a un edificio. |
| `space_price_versions` | **Versiones** de precio: tarifa por hora, mínimo de horas, limpieza, invitados máximos, recargo por cancelación tardía, días de cancelación gratis. | Un espacio tiene muchas versiones (v1, v2…). Cambiar el precio crea una versión nueva; nunca se edita la vieja. |
| `space_agreements` | **Versiones** del acuerdo de uso (PDF), en borrador o publicado. | Un espacio, muchas versiones. Guarda la clave del archivo en Storage. |
| `space_blocked_dates` | Días en que no se puede reservar, con motivo. | |
| `bookings` | Reservas: residente, espacio, fecha, hora, duración, invitados, estado. | Ver "cotización copiada" abajo. |
| `booking_checklist_items` | Lista de verificación del staff (llaves entregadas, limpieza revisada…). | |
| `booking_notes` | Notas internas del staff. | |

**Cotización copiada (importante):** cuando el residente reserva, la reserva **copia** el precio y las condiciones de cancelación vigentes (`price_version_id`, `hourly_rate_cents`, `total_cents`, `free_cancellation_days`, `late_cancellation_fee_cents`…) y el acuerdo que aceptó (`agreement_version`, `agreement_accepted_at`). Si mañana el staff sube el precio, **las reservas existentes no cambian**, y el reembolso por cancelación usa las condiciones que el residente aceptó. La base de datos obliga a que la cotización esté completa o vacía (`bookings_quote_chk`).

**Estados de una reserva:** `requested` → (`pending_payment`) → `pending_approval` → `approved` / `declined` / `cancelled` / `payment_not_completed`.

### 7.3 Llaves extra (`keys.ts`)

| Tabla | Qué guarda | Reglas |
|---|---|---|
| `key_requests` | Pedido de llaves: tipo (`apartment`, `mailbox`, `fob`), cantidad, precio unitario, total, estado, quién la recogió. | Cantidad entre 1 y 10. **El total debe ser exactamente precio × cantidad** (`CHECK`). |
| `key_request_notes` | Notas del staff. | |

**Estados:** `pending_payment` → `paid_pending_pickup` → `ready_for_pickup` → `picked_up` (o `refunded` / `payment_not_completed`).

### 7.4 Pagos con tarjeta (`payments.ts`)

| Tabla | Qué guarda | Reglas |
|---|---|---|
| `payments` | Un pago: propósito (`extra_key` o `space_booking`), monto, monto reembolsado, estado, ids de Stripe (sesión, intent), fechas límite, tarjeta (marca y últimos 4), disputa. | **Exactamente un origen:** si es de llave apunta a `key_requests`; si es de reserva, a `bookings`; nunca a los dos (`payments_one_origin_chk`). Lo reembolsado nunca puede superar el monto. Tiene `version` para el control optimista. |
| `payment_events` | Historial del pago (creado, autorizado, capturado, reembolsado…). | **Solo se añade**, nunca se edita. |
| `payment_refunds` | Cada reembolso: monto, motivo, quién lo hizo. | El motivo es obligatorio (`CHECK`). |
| `stripe_events` | Ids de eventos de Stripe ya recibidos. | Evita procesar dos veces el mismo aviso de Stripe. |
| `mock_checkout_sessions` | Estado del simulador de pagos. | Sobrevive a reinicios. |

**Control optimista (`version`):** para actualizar un pago, el código dice "cámbialo **solo si** sigue en la versión 3". Si otro proceso ya lo cambió (versión 4), la actualización falla en vez de pisar el cambio.

**Estados:** `pending_payment`, `paid` (llaves), `authorized` (retención de tarjeta para reservas), `captured` (cobrado al aprobar), `released` (retención liberada), `expired`, `failed`, `refunded`, `partially_refunded`.

### 7.5 Renta (`rent.ts`)

| Tabla | Qué guarda | Reglas |
|---|---|---|
| `rent_charges` | Cargo mensual de un contrato: periodo (`2026-12`), renta, recargo por atraso, si se condonó y por qué. | Un cargo por contrato y mes. Condonar el recargo **exige un motivo**. |
| `rent_payments` | Pagos aplicados a un cargo: monto, fecha, método (`autopay_ach`, `manual`, `other`). | Monto mayor que cero. |

El "libro de renta" es un **espejo demo**: no cobra renta real. Al avanzar el reloj demo se crean los cargos del mes nuevo, y los contratos con autopay quedan pagados el día 1.

### 7.6 Renovaciones de contrato (`renewals.ts`)

Es la parte más grande porque el proceso tiene muchos pasos.

| Tabla | Qué guarda |
|---|---|
| `renewal_offers` | La oferta: contrato, renta y fin actuales, fechas límite, etapa, plazo elegido y aceptado, método de firma, motivo de rechazo, datos del manager. |
| `renewal_offer_options` | Las opciones ofrecidas: 12, 18 o 24 meses, cada una con su renta y fechas. Un plazo por oferta. |
| `renewal_signings` | Un "proceso de firma". Solo uno está vigente por oferta (`is_current`). Guarda motivos de corrección si el staff pide cambios. |
| `renewal_signers` | Quién debe firmar (cada residente del contrato), si firmó y si se le recordó. |
| `renewal_visits` | Cita para firmar en persona: fecha, franja, teléfono, idioma, asistentes, notas. |
| `renewal_uploads` | Cada vez que el residente sube el contrato firmado (versión 1, 2…). |
| `renewal_upload_files` | Los archivos de cada subida: nombre original (solo como dato), tipo, tamaño y **clave en Storage**. |
| `renewal_questions` | Preguntas del residente al manager y sus respuestas. |

**Etapas** (`renewal_stage`):

```
not_due → offer → method ─┬─→ esign_requested → esign_sent ─────────┐
                          ├─→ visit_requested → visit_scheduled ────┤
                          └─→ upload → upload_review ─┬─────────────┤
                                         ↑            │             ▼
                                      changes ←───────┘        countersign → completed
                    (en cualquier momento de la oferta) → declined
```

- `offer`: el residente ve las opciones y elige una.
- `method`: elige cómo firmar: firma electrónica, visita o subir el PDF firmado.
- `upload_review`: el staff revisa los archivos subidos; puede aprobar o pedir cambios (`changes`).
- `countersign`: el staff contrafirma; al completarse se actualiza el fin del contrato y se añade el contrato firmado a los documentos.

Las transiciones válidas están programadas (`src/lib/renewals/state.ts`): **no se puede saltar etapas**.

### 7.7 Documentos (`documents.ts`)

| Tabla | Qué guarda | Reglas |
|---|---|---|
| `documents` | Un documento: alcance (`building` o `lease`), título, versión, etiqueta, visible, contador de descargas, origen (`sample`, `public`, `upload`), clave en Storage, nombre original, tipo y tamaño. | Si el alcance es `lease`, **debe** tener contrato; si es `building`, **no** (`CHECK`). Máximo 10 MB. |
| `document_buildings` | Para documentos de edificio que no son "para todos": a qué edificios aplican. | |

Ejemplos: el reglamento del edificio (alcance `building`, todos los edificios) o el contrato firmado de la unidad 14C (alcance `lease`, solo ese contrato).

### 7.8 Comunicación (`communication.ts`)

| Tabla | Qué guarda | Reglas |
|---|---|---|
| `announcements` | Anuncios: categoría, icono, título, descripción, destacado, estado (`draft`, `scheduled`, `published`, `archived`), fechas de publicación y expiración, rango de pisos. | Título ≤ 80 y descripción ≤ 280 caracteres. **Solo puede haber un destacado publicado a la vez** (índice único parcial). |
| `announcement_audiences` | A qué edificios va un anuncio (si no es para todos). | |
| `announcement_reads` | Qué residente leyó qué anuncio. | Alimenta la campanita de "no leídos" del portal. |
| `feedback` | Opiniones: edificio, calificación 1-5, tema, mensaje (1-1000 caracteres), estado. | **Si es anónimo, `resident_id` es null y viceversa** (`CHECK`). No hay forma de saber quién lo envió. |
| `feedback_replies` | Respuestas del staff. | Un **trigger** impide responder a un feedback anónimo. |

### 7.9 Sistema (`system.ts`)

| Tabla | Qué guarda | Reglas |
|---|---|---|
| `audit_log` | Quién hizo qué y cuándo: actor (`staff:…`, `resident:…`, `system`), entidad, ref afectado, acción, cambio (antes → después), edificio. | **Solo inserción:** un trigger rechaza cualquier `UPDATE` o `DELETE`. Nadie puede borrar el rastro. |
| `outbox` | Correos que la app "enviaría": destinatario, asunto, cuerpo, origen. | Estado `not_sent`: **no se envía nada**. |
| `email_templates` | Plantillas de correo editables desde Settings. | |
| `settings` | Configuración global en dos filas: `policies` (precio de llaves, periodo de gracia, recargo, SLA, antelación de renovaciones…) y `demo_clock` (fecha y hora de la demo). | |

### 7.10 Reglas que protege la base de datos por sí sola

Aunque el código fallara, Postgres rechazaría:

- un pago con dos orígenes o ninguno;
- un reembolso mayor que el pago, o sin motivo;
- un total de llaves que no sea precio × cantidad;
- dos titulares en un contrato, o un residente en dos contratos;
- feedback anónimo con remitente, o una respuesta a feedback anónimo;
- dos anuncios destacados publicados a la vez;
- condonar un recargo sin motivo;
- una reserva con la cotización a medias;
- editar o borrar la auditoría;
- un documento de contrato sin contrato, o un archivo de más de 10 MB.

---

## 8. Historias completas: cómo se relaciona todo

### 8.1 Reserva del Resident Lounge

1. **Residente** abre Amenities. El servidor lee `spaces` del edificio, la versión de precio vigente (`space_price_versions`), el acuerdo publicado (`space_agreements`) y las fechas bloqueadas.
2. Elige fecha y horas, acepta el acuerdo y pulsa **Confirm reservation**.
3. Servidor: crea `bookings` (`BK-…`) con la **cotización copiada** y el acuerdo aceptado, y crea `payments` (`PAY-…`, propósito `space_booking`) apuntando a esa reserva.
4. Stripe (o el simulador) pone una **retención** en la tarjeta: el pago pasa a `authorized` y la reserva a `pending_approval`, con una fecha límite de aprobación.
5. **Staff** ve la reserva en `/admin/bookings` y pulsa **Approve**.
   - `runAdminCommand("approveBooking")` comprueba que no se solape con otra aprobada, que la fecha no esté bloqueada ni pasada, y que la retención siga vigente.
   - Se **captura** el cobro en Stripe → pago `captured`, reserva `approved`.
   - Se añaden `payment_events`, una línea de `audit_log` y un correo en `outbox`.
6. Si el **residente cancela** después: el reembolso se calcula con las condiciones **copiadas** en el paso 3; se crea `payment_refunds` y el pago pasa a `partially_refunded` o `refunded`.
7. Si nadie aprueba a tiempo, "Expire holds now" (o la revisión automática) **libera** la retención → `released` / `declined`.

### 8.2 Llave extra

`key_requests` (`KR-…`) + `payments` (`extra_key`, cobro inmediato) → pago `paid`, llave `paid_pending_pickup` → staff: "Ready for pickup" → "Picked up by…" (debe ser alguien del mismo contrato, según `lease_residents`) → auditoría en cada paso.

### 8.3 Renovación con subida de PDF

1. **Staff** crea la oferta: `renewal_offers` + 2-3 `renewal_offer_options` (sugerencias de +3 % y +5 %), etapa `offer`, correo en `outbox`.
2. **Residente** acepta 12 meses → `accepted_term_months`; elige "subir" → etapa `upload`; se crean `renewal_signings` y `renewal_signers` (un firmante por residente del contrato).
3. Descarga el contrato (PDF generado), lo firma y lo sube:
   - el servidor da una **URL de subida firmada** por archivo;
   - el navegador sube los archivos **directo al bucket privado**;
   - el servidor verifica cada archivo (tamaño, tipo real por sus primeros bytes);
   - se crean `renewal_uploads` (versión 1) y `renewal_upload_files` con la clave en Storage → etapa `upload_review`.
4. **Staff** abre los archivos (`/admin/files/renewal/...`, enlace de 60 s) y aprueba, o pide cambios (`changes` → el residente sube la versión 2).
5. Contrafirma → `completed`: se actualiza `leases.end_date` y se crea un `documents` (alcance `lease`) con el contrato renovado.

### 8.4 Anuncio

Staff crea `announcements` (+ `announcement_audiences` si no es para todos) → al llegar la fecha de publicación (reloj demo) pasa a `published` → el portal lo muestra a los residentes de esos edificios y pisos → al pulsar "View all" se insertan `announcement_reads` y desaparece el aviso de no leído.

### 8.5 Feedback anónimo

Residente marca "anónimo" → `feedback` con `resident_id = null` → el staff lo ve en `/admin/feedback` (excepto el front desk) pero **no puede responder** (la interfaz lo bloquea, el comando lo rechaza y el trigger de la base de datos también).

---

## 9. Archivos (Supabase Storage)

- **Bucket privado** `jaygroup-files`: nadie puede abrir un archivo con una URL pública.
- **Nunca se usa el nombre del archivo del usuario como clave.** Las claves son aleatorias:
  - `uploads/documents/<uuid>.pdf`
  - `uploads/agreements/<uuid>.pdf`
  - `uploads/renewals/<ref>/<versión>/<uuid>.<ext>`
  - `seed/...` para los PDF de ejemplo del seed.

  El nombre original se guarda aparte, solo para mostrarlo.

### Subir un archivo (3 pasos)

```
1. Navegador → Servidor:  "quiero subir un PDF de 2 MB"
   Servidor: comprueba permiso, tipo y tamaño → devuelve URL de subida firmada + "ticket"
             (ticket firmado con HMAC: clave, tipo, tamaño, dueño, válido 15 min)

2. Navegador → Storage:   sube los bytes directamente al bucket (con la llave PUBLICABLE)

3. Navegador → Servidor:  "listo, aquí está el ticket"
   Servidor: verifica ticket y dueño, vuelve a leer el archivo de Storage,
             comprueba ≤ 10 MB y la firma de bytes (%PDF, PNG o JPG).
             Si algo falla → borra el archivo. Si está bien → lo enlaza a la fila.
```

Ningún archivo pasa por una Server Action. Al reemplazar o borrar un documento, el archivo viejo se elimina **después** de guardar el cambio.

### Descargar un archivo

Siempre por una ruta del servidor que comprueba la sesión y el alcance y luego **redirige a un enlace firmado que caduca en 60 segundos**:

| Quién | Ruta | Qué comprueba |
|---|---|---|
| Residente | `/resident-portal/dashboard/documents/download/[id]` | Que el documento sea de su contrato o de su edificio. Suma 1 al contador (excepto en "View as resident"). |
| Residente | `.../documents/receipt/[id]`, `.../renewal/lease`, `.../renewal/signed-lease` | Generan el PDF al momento. |
| Staff | `/admin/files/document/<ref>` | Que el documento esté en sus edificios. |
| Staff | `/admin/files/agreement/<espacio>/<versión>` | Que el espacio esté en sus edificios. |
| Staff | `/admin/files/renewal/<ref>/<archivo>` | Que la renovación esté en sus edificios. |

---

## 10. Pagos

- **Modo Stripe** (`PAYMENTS_MODE=stripe`): Stripe Checkout alojado, solo claves de prueba `sk_test_`. Tarjeta de prueba `4242 4242 4242 4242`.
- **Modo simulado** (`PAYMENTS_MODE=mock`): página propia con "Pay (test)", "Decline (test)" y "Cancel". En este modo la ruta del webhook responde 404.
- **El navegador nunca envía montos.** El servidor calcula todo en centavos.
- **Webhook de Stripe** (`/api/stripe/webhook`):
  1. verifica la firma de Stripe;
  2. **reclama** el `event.id` en `stripe_events` (si ya estaba, lo ignora);
  3. sincroniza el pago consultando a Stripe;
  4. si algo falla, libera el reclamo para que Stripe reintente.
- **Límite:** máximo 5 sesiones de pago por residente cada 10 minutos.
- **Pagos del seed:** no existen en Stripe (no tienen `payment_intent_id`). Si el staff los reembolsa, solo cambian en la base de datos.

---

## 11. Reloj demo, seed y reset

- **Reloj demo** (`settings.demo_clock`): la "fecha de hoy" de toda la app. Empieza el viernes 4 de diciembre de 2026 a las 09:00 (Nueva York) y **solo avanza**. Al avanzarlo se publican anuncios programados, se crean cargos de renta, etc. Portal y panel comparten el mismo reloj.
- **Seed** (`npm run db:seed`): carga edificios, unidades, contratos, residentes, staff, espacios, reservas, pagos, renovaciones, anuncios, documentos y PDFs de ejemplo. Es **idempotente**: ejecutarlo dos veces no duplica nada.
- **Reset demo** (solo admin, solo con `DEMO_MODE`): vacía las tablas, borra los archivos subidos y vuelve a sembrar. Afecta **a todos** (panel y portal).

---

## 12. Seguridad: resumen

| Regla | Dónde se aplica |
|---|---|
| Cookies `httpOnly` firmadas con HMAC; el contrato sale de la cookie | `src/lib/auth/session.ts`, `staff-session.ts` |
| Cada acción comprueba rol y edificio en el servidor | `runAdminCommand`, `requireResident` |
| Lista blanca de ~70 comandos con validadores | `src/lib/admin/server/registry.ts` |
| El navegador solo envía ids, decisiones y texto (≤ 500 / ≤ 1000) | Validadores |
| "View as resident" es de solo lectura y se audita | `getWritableSession` |
| Login demo y Demo tools no existen en producción sin `DEMO_MODE=true` | `src/lib/env.ts` + cada acción |
| Solo consultas parametrizadas | Drizzle |
| RLS sin políticas: la API pública de Supabase no ve nada | Migración `0001` |
| Llave secreta, contraseñas de BD y `SESSION_SECRET` solo en el servidor | `server-only` en db, storage y admin; build verificado |
| Logs sin secretos ni datos personales (solo nombre y código del error) | `src/lib/log.ts` |
| Errores genéricos en la interfaz | Todas las acciones |
| Sin `dangerouslySetInnerHTML` | Todo el código |
| Archivos privados, claves aleatorias, verificación de bytes, enlaces de 60 s | Sección 9 |
| Auditoría imposible de borrar | Trigger en `audit_log` |

**Comprobado en el build:** ningún archivo que llega al navegador contiene postgres, drizzle, `DATABASE_URL`, `SESSION_SECRET` ni la llave secreta. La única coincidencia de `sb_secret` es código de la librería supabase-js que comprueba el prefijo de una llave; no hay ninguna llave.

---

## 13. Pruebas automáticas

`npm test` ejecuta 37 pruebas sin internet:

| Archivo | Qué prueba |
|---|---|
| `tests/payments.test.ts` | Precios, cancelaciones y reembolsos, límite de 5 pagos, control de versión, flujo completo con el simulador. |
| `tests/admin-demo.test.ts` | Seed, lista blanca de comandos y validadores, perfiles de solo lectura y de un edificio, feedback anónimo, conflictos de reservas, límites de reembolso, renta, reloj, anuncios, renovación, CSV, chequeo de PDF. |
| `tests/db-roundtrip.test.ts` | Que el estado se guarda y se lee igual en Postgres (PGlite). |
| `tests/db-seed.test.ts` | Que el seed es idempotente, guarda archivos y se puede reiniciar. |
| `tests/db-portal.test.ts` | Refs, reserva con cotización, versiones de pago, reclamo de eventos de Stripe, sesiones simuladas, outbox, ofertas de renovación. |

---

## 14. Dónde está cada cosa en el código

```
JayGroup/
├─ drizzle/                       Migraciones SQL (0000_init, 0001_constraints_rls)
├─ scripts/db.ts                  db:migrate / db:seed / db:reset
├─ src/proxy.ts                   Portero: redirige al login si no hay sesión
├─ src/app/
│  ├─ resident-portal/            Portal: login, dashboard y sus páginas, descargas
│  ├─ admin/                      Panel: login, (panel)/ con todas las vistas, files/
│  └─ api/stripe/webhook/         Avisos de Stripe
├─ src/components/
│  ├─ portal/                     Pantallas del portal
│  └─ admin/                      Pantallas del panel (store, provider, vistas)
└─ src/lib/
   ├─ db/                         Conexión, esquema (schema/*), seed, transacciones, auditoría
   ├─ auth/                       Sesiones, tokens HMAC, directorio de usuarios
   ├─ portal/                     Datos y acciones del portal
   ├─ admin/                      Comandos puros, selectores, tipos
   │  └─ server/                  runAdminCommand, lista blanca, recorte por edificio
   ├─ payments/                   Precios, Stripe, simulador, repositorio de pagos
   ├─ renewals/                   Etapas y acciones de renovación
   ├─ storage/                    Bucket privado, subidas firmadas, descargas
   ├─ demo-clock.ts               Reloj demo
   ├─ env.ts                      Lectura y validación de variables
   └─ log.ts                      Logs sin secretos
```

---

## 15. Qué falta para que funcione con tu Supabase

1. Completar en `.env.local` (solo servidor, no subir nunca al repositorio):
   - `DATABASE_URL`: pooler de transacciones, puerto **6543**.
   - `DATABASE_URL_DIRECT`: pooler de sesión, puerto **5432**.
   - `SUPABASE_SECRET_KEY`: la llave `sb_secret_…`.
   - `SESSION_SECRET`: 32 caracteres aleatorios o más.

   Las variables públicas (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), `STORAGE_BUCKET`, `DATA_MODE`, `AUTH_MODE` y `DEMO_MODE` ya están puestas.
2. Crear las tablas y cargar los datos:
```powershell
npm run db:migrate
```
```powershell
npm run db:seed
```
3. Arrancar con `npm run dev` y probar a mano: entrar como residente y como staff, reservar, aprobar, subir un PDF, "View as resident".

---

## 16. Limitaciones conocidas y pendientes del cliente

- **No hay login real** (Microsoft 365 o Google): solo perfiles demo. Está preparado para conectarlo en `src/lib/auth/provider.ts` (`AUTH_MODE`).
- **No se envían correos:** todo queda en `outbox`.
- **La renta no se cobra:** el libro de renta es un espejo demo.
- **Los archivos no pasan por antivirus:** solo se comprueba tamaño y tipo real por los primeros bytes.
- **Stripe solo en modo prueba:** pasar a cobros reales exige `PAYMENTS_ALLOW_LIVE`, que no está habilitado.
- **El límite de 5 pagos cada 10 minutos** se cuenta en la memoria del servidor, no en la base de datos.
- **Decisiones pendientes del cliente (`TODO(client)`):** ventana de aprobación de reservas (hoy 5 días), recargo por atraso (en NY el máximo es $50 o el 5 % de la renta), SLA y precio de llaves, antelación de renovaciones, criterio de renta de renovación, qué edificios entran al portal y la lista real de inquilinos.
- **Finales de línea:** se convirtieron unos 131 archivos `.ts`/`.tsx` de CRLF a LF. La carpeta no es un repositorio git, así que no hay historial para comparar.

Más detalle técnico en `docs/database/demo-db.md`, `docs/admin-panel.md` y `docs/payments.md`.
