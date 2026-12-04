# Resident Portal

Implementación local del rediseño de las dos referencias de `reference/`. Los HTML son material de consulta: no se ejecutan ni se importan en la aplicación.

## Ejecutar y revisar

```sh
npm run dev
npm run typecheck
npm run test:portal
npm run build
```

Abra `/resident-portal/login`. Con `AUTH_MODE=mock`, cualquier email válido y contraseña no vacía crean una sesión **demo** asociada a Daniel Reyes. La cookie HTTP-only `jg_session` conserva el path `/resident-portal`. Solo se aceptan identificadores de sesión emitidos por el proveedor; un UUID inventado no inicia sesión.

Configuración disponible en `.env.example`:

```dotenv
AUTH_MODE=mock
RENEWALS_REPO=mock
RENEWALS_STORAGE=memory
NOTIFY_MODE=mock
ESIGN_MODE=manual
```

No hay envíos reales de correo, firma electrónica, cobros ni integración con ManageGo. Sus enlaces externos existentes siguen abriendo ManageGo. Los textos de la referencia sobre envío y firma representan el flujo futuro; en este entorno solo se registran eventos internos. Para producción hacen falta proveedores reales de autenticación, persistencia transaccional, almacenamiento, notificaciones y firmas. Los adaptadores desconocidos fallan explícitamente.

## Arquitectura y rutas

Cada página obtiene la sesión, el contrato y los datos en el servidor. Los componentes cliente se reservan para interacción; los formularios usan `useActionState` y `usePortalAction`. El hook lleva el foco al primer campo inválido y conserva banners de resultado. Los importes se calculan en el servidor.

| Ruta después de /resident-portal/dashboard | Función |
| --- | --- |
| / | Overview, próxima renta y solicitudes compartidas |
| /payments | Autopay, cargos de llaves e historial con recibos |
| /documents | Búsqueda inmediata y documentos por grupo |
| /renewal | Las 15 vistas de renovación |
| /extra-key | Tipos, cantidad 1–4 y total calculado |
| /amenities | Reserva, horarios, cotización y términos del lounge |
| /feedback | Calificación, mensaje y opción anónima |

`src/components/portal/ui/` contiene los controles compartidos. `PortalShell` usa el pathname para navegación activa, el drawer nativo para móvil y el popover de notificaciones. `renewalStatusSummary` alimenta Overview y notificaciones; `requiresAction` deriva el badge de esa misma información. Los tokens `portal-*` de `globals.css` preservan los colores del sitio público. Se reutilizan los next/font existentes y el logo de `public/brand`.

La foto de The Fleet Brooklyn ya existía en `public/images/story/the-fleet.jpg`; es la misma fotografía embebida en la referencia del portal. La ruta se obtiene del edificio y se comparte entre Overview, Your home y completed. No se utiliza la foto de 99 Fleet Place ni se duplica el archivo.

## Datos demo

Los valores se centralizan en `src/lib/data/portal.ts`, `renewalContent.ts` y `residentDashboard.ts`:

- Daniel Reyes (DR) y Ana Reyes, Unit 14C, The Fleet Brooklyn; direcciones de email de ejemplo.
- Renta actual $3,250; contrato vigente hasta 2027-08-31.
- Cuenta JG-104827; próximo cobro 2026-12-01; autopay desde checking ending in 4417.
- Cuatro meses de historial de pagos: agosto a noviembre de 2026. Ningún recibo acredita un pago real.
- Renovación JG-REN-1042: 12 meses a $3,296 hasta 2028-08-31 o 24 meses a $3,360 hasta 2029-08-31; inicio 2027-09-01.
- Oferta estimada early May 2027, respuesta antes de 2027-06-15 y firma antes de 2027-08-01.
- Mimi, Leasing Manager, y los contactos de la referencia.
- Ventanas de visita 09–11, 11–13, 14–16 y 16–18; días/ventanas llenas y visita propuesta de ejemplo.
- Documentos, guías, nombres de archivos, cambios solicitados y textos de seguimiento de la referencia.
- Llaves a $25 cada una, máximo cuatro y preparación en dos días hábiles.
- Espacios y horarios: rooftop 08–22, lounge hasta 23, game room 09–22, fitness 24 h; inicios 9/11/13/16/18/20, duraciones 3/4/5 h y rangos 1–10/11–20/21–30 personas.
- Las tarifas y el acuerdo original del lounge se conservan: $250/h, mínimo 3 h, limpieza $150, máximo 30 personas, cancelación con 10 días y cargo tardío de $200. La sección Reservation terms conserva su contenido y PDF público original.

`now(scope, clock?)` permite inyectar el reloj. Por defecto, el repositorio mock usa 2026-12-02 para el portal y 2027-05-06 para renovación. Los días se comparan y formatean en America/New_York; todas las fechas almacenadas son ISO y las rentas son centavos enteros.

## Dominio de renovación

`src/lib/renewals/state.ts` contiene tablas explícitas de oferta y de cada método. `deriveView` es la única resolución de vista; el servidor valida `?step=review&term=12|24` y `?step=visit_pick` antes de renderizar.

| Vista | Estado |
| --- | --- |
| not_due | Sin oferta publicada |
| offer / review | Oferta disponible / revisión validada por query |
| method | Oferta aceptada sin método |
| esign_requested / esign_sent | Preparación / espera de firmas individuales |
| visit_pick / visit_requested / visit_scheduled | Selección / solicitud / visita o propuesta |
| upload / changes / upload_review | Selección / correcciones / revisión de una versión |
| countersign | Todos los residentes firmaron |
| completed | Administración añadió la firma final |
| declined | Residente indicó que no renovará |

Al aceptar se toma una copia del catálogo de plazo, precio y fechas. Ese snapshot es inmutable en las transiciones siguientes. Cambiar de método desde cualquier subestado no final limpia firmas y trabajo pendiente, conserva los términos aceptados y exige confirmación en la UI. No se completa la renovación sin todas las firmas y la contrafirma final.

Cada transición genera un AuditEvent con actor, estado anterior/siguiente, fecha y comando. La transacción del repositorio compara la revisión y guarda oferta, audit y archivos en una sola llamada, sin esperas entre comparación y escritura. Una actualización concurrente obsoleta falla sin dejar archivos huérfanos.

Las acciones comprueban sesión y pertenencia al contrato **antes** de validar los campos, aplican la máquina, guardan, notifican por el adaptador y revalidan las páginas. Los errores inesperados se detallan solo en logs y la UI recibe un mensaje genérico. El residente no envía importes, fechas de contrato ni la lista de firmantes.

## Archivos, descargas y calendario

La misma validación de archivos corre en cliente y servidor: PDF/JPG/PNG, 1 byte a 10 MiB por archivo y máximo diez. Se valida extensión/MIME, y en el servidor también magic bytes. Se conservan versiones con tamaño, MIME, hash SHA-256 y fecha. La memoria y todos sus archivos se pierden al reiniciar el proceso; no hay almacenamiento duradero ni integración externa. El tamaño de transporte de Server Actions y proxy es 105 MB para permitir el máximo admitido, con los límites por archivo siempre aplicados por el servidor.

Rutas privadas con sesión y verificación de pertenencia:

- `/renewal/lease`: PDF de ocho páginas del plazo aceptado.
- `/renewal/signed-lease`: disponible únicamente en completed.
- `/renewal/visit.ics`: disponible únicamente para una visita confirmada, no una propuesta; incluye TZID=America/New_York y VTIMEZONE.
- `/documents/download/[id]`: catálogo cerrado de documentos.
- `/documents/receipt/[id]`: catálogo cerrado de recibos.

Las respuestas de documentos son private/no-store y no usan rutas de archivo proporcionadas por el cliente. Los PDF privados se incluyen en el tracing del build.

Las referencias no incluyen un contrato de renovación real. Se crearon PDF **claramente marcados DEMO ONLY** en `src/lib/renewals/assets/`: renovación 12/24 meses y sus versiones de firma simulada (ocho páginas cada uno), contrato/guías y cuatro recibos. Son muestras de funcionamiento, no contratos, guías oficiales ni comprobantes reales. El acuerdo original del lounge permanece sin cambios en `public/documents/the-fleet-resident-lounge-agreement.pdf`.

## Panel de demo

`PortalDemoPanel` aparece solamente con RENEWALS_REPO=mock y NODE_ENV distinto de production. `demo-actions.ts` vuelve a comprobar esta condición y lanza error en el servidor fuera de ella.

Permite cargar las 15 vistas y simular envío e-sign, siguiente firma, confirmación/propuesta de visita, visita firmada, aprobación/corrección de archivos y contrafirma. Usa la misma máquina con actor staff:demo. Reset devuelve la oferta a not_due y elimina solicitudes, feedback, notificaciones internas y archivos de demo; el audit de transiciones se conserva.

## Verificación

`tests/portal.test.cjs` usa el runner nativo de Node y TypeScript instalado, sin dependencias nuevas. Verifica las transiciones, términos inmutables, actores, concurrencia, versiones de archivos, reloj, reglas de visitas, tipos/tamaños de archivo, privacidad anónima y sesiones emitidas. El stub de server-only existe solo dentro del runner de pruebas.

Para revisar manualmente: cargar offer, aceptar un plazo, recorrer cada método, completar y descargar; comprobar keys en Payments/Overview/campana; reservar con y sin términos; enviar feedback anónimo; probar búsqueda, drawer/Escape, foco y ausencia de overflow en 390 px. El panel se oculta en el build de producción.
