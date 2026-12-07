# Modelo de base de datos de The Jay Group

## Resumen y decisiones

Una base PostgreSQL sirve al portal y al panel. El [SQL](schema.sql) amplía el borrador de la raíz y se instala vacío. El núcleo cubre identidad operativa, edificios y unidades, contratos importados, renta de lectura, Stripe Checkout para llaves y reservas, documentos, renovaciones, comunicación e importación. Los siete bloques comentados modelan alternativas que requieren decisión de la empresa. La [matriz](matriz-cobertura.md) vincula las tablas con las funcionalidades verificadas o solicitadas.

- **ManageGo** mantiene la autoridad sobre residentes, composición del hogar, contratos, renta, autopay y datos de pago de renta disponibles. **Excel** aporta una carga inicial única. El panel administra acceso, contactos operativos del edificio, trabajo interno y ofertas. Contrafirmar genera el documento y cierra la oferta local. El cambio de contrato entra en la siguiente sincronización autorizada.
- **Stripe Checkout** se usa en sandbox. Llaves se cobran al completar Checkout. Reservas de pago usan autorización y captura después de aprobación. Una reserva gratuita sigue el flujo de aprobación sin un intento Stripe. La renta sigue el flujo de ManageGo.
- **Dropbox Sign** se opera manualmente. El panel anota envío, reenvío, firmas y evidencia. También se puede firmar en visita al apartamento o descargar, firmar y subir. Los documentos previos para renovar tienen su propio flujo.
- Dinero en centavos `bigint`. Las proporciones y superficies usan tipos numéricos según el dato. Días, periodos y horas de negocio siguen `America/New_York`. Auditoría, webhooks, vencimientos precisos y entregas usan `timestamptz`. El servidor convierte explícitamente al calcular fechas locales y define cómo tratar horas ambiguas o inexistentes al cambiar el horario.
- Identificadores internos UUID. Las referencias operativas legibles se generan en servidor, se protegen con `UNIQUE` y se conservan en los reintentos. Los archivos se almacenan privadamente con claves de objeto inmutables. El PDF del acuerdo disponible hoy en `public/` sirve de referencia. La copia que se consulte como evidencia de una aceptación debe estar versionada en almacenamiento.

## Mapa general

```mermaid
erDiagram
  staff_users ||--o{ staff_building_access : tiene
  staff_users ||--o{ staff_invitations : recibe
  buildings ||--o{ staff_building_access : limita
  buildings ||--o| building_settings : configura
  buildings ||--o{ units : contiene
  units ||--o{ leases : identifica
  leases ||--o{ lease_residents : agrupa
  residents ||--o{ lease_residents : pertenece
  residents ||--o| portal_accounts : habilita
  leases ||--o{ ledger_entries : importa
  leases ||--o{ rent_payment_methods : muestra
  buildings ||--o{ spaces : contiene
  spaces ||--o{ space_price_versions : tarifa
  spaces ||--o{ space_agreements : versiona
  spaces ||--o{ space_blocked_dates : bloquea
  spaces ||--o{ bookings : recibe
  residents ||--o{ bookings : reserva
  bookings ||--o{ booking_checklist_items : controla
  bookings ||--o{ booking_notes : comenta
  bookings o|--o{ payments : genera
  residents ||--o{ key_requests : solicita
  key_requests o|--o{ payments : genera
  payments ||--o{ payment_refunds : reembolsa
  payments ||--o{ payment_disputes : disputa
  payments ||--o{ payment_operations : ejecuta
  payments o|--o{ stripe_events : concilia
  leases o|--o{ documents : protege
  documents ||--o{ document_building_audiences : distribuye
  leases ||--o{ renewal_offers : renueva
  renewal_offers ||--o{ renewal_offer_options : propone
  renewal_offers ||--o{ renewal_document_requirements : exige
  renewal_offers ||--o{ renewal_questions : recibe
  renewal_offers ||--o{ renewal_esign_consents : registra
  renewal_offers ||--o{ renewal_paper_copy_requests : atiende
  renewal_offers ||--o{ renewal_signings : conserva
  renewal_signings ||--o{ renewal_signers : registra
  renewal_signings ||--o{ renewal_visits : agenda
  renewal_signings ||--o{ renewal_uploads : revisa
  renewal_uploads ||--o{ renewal_upload_files : contiene
  renewal_offers o|--o{ staff_tasks : asigna
  announcements ||--o{ announcement_audiences : segmenta
  announcements ||--o{ announcement_reads : registra
  buildings ||--o{ feedback : recibe
  feedback ||--o{ feedback_replies : responde
  import_runs ||--o{ import_issues : detecta
```

Cada pago tiene exactamente un origen, reserva o llaves. Los intentos vencidos o fallidos conservan su historial y permiten un reintento según estado de la solicitud. La relación contrato–residentes da acceso de hogar a datos compartidos y acceso individual a datos personales.

## Núcleo y dueño del dato

| Área y tablas | Qué persiste y quién escribe | Fuente y cobertura |
| --- | --- | --- |
| `staff_users`, `staff_building_access`, `staff_invitations` | Panel: rol, identidad externa, alcance, activación e invitaciones de un solo uso con digest, vencimiento, consumo o revocación. | A01, A23. `demo-profiles.ts`, Settings. |
| `buildings`, `units` | Excel inicial y catálogo del sitio como insumos sujetos a reconciliación. ManageGo mapea unidades al importar, si la fuente las expone. Panel escribe metadatos operativos permitidos del edificio, por ejemplo contacto y responsable. Clasificación de unidad solo de fuente validada. | P02, A03–A07. `data/buildings.ts`, `admin/types.ts`, vista Buildings. |
| `residents`, `leases`, `lease_residents`, `portal_accounts` | ManageGo escribe personas, fechas, renta, autopay y membresía tras el Excel inicial. Panel habilita/revoca acceso al portal y autoriza invitaciones. Portal registra el acceso verificado por proveedor. | P01–P04, A03–A07. `auth/`, ficha y Overview. |
| `ledger_entries`, `rent_payment_methods` | ManageGo: movimientos por contrato/periodo y método enmascarado, cuando existan en el export. Los perfiles de ambos productos leen el espejo. | P04, A05, A08. Payments, ficha y documentos de renta. |
| `spaces`, `space_price_versions`, `space_agreements`, `space_blocked_dates` | Panel: catálogo, horario, día bloqueado, vigencias, tarifas y versiones de PDF. El contenido del sitio aporta el acuerdo de referencia. | P08, A10, A20. `portal-demo.ts`, checkout, Settings. |
| `bookings`, `booking_checklist_items`, `booking_notes` | Portal solicita, acepta términos y pide cancelación. Panel decide, registra checklist y notas internas. Stripe confirma resultados monetarios. | P08–P09, A02, A10–A11. `AmenityForm`, `OperationsViews`, drawers. |
| `key_requests`, `key_request_notes` | Portal solicita llave, cantidad y motivo. Stripe confirma cobro/reembolso. Panel prepara, identifica entrega a miembro del hogar y anota internamente. | P07, A02, A12. `ExtraKeyForm`, `OperationsViews`. |
| `payments`, `payment_operations`, `payment_refunds`, `payment_disputes`, `stripe_events` | Portal inicia Checkout. Panel solicita operaciones y registra revisión de disputas. Stripe confirma estado, importe capturado y reembolsos, y origina disputas y eventos. | P04–P05, P07–P09, P18, A09–A10, A12. `PaymentRepository` y webhook. |
| `documents`, `document_building_audiences` | Panel publica o reemplaza PDF con otra fila, ajusta visibilidad/etiqueta y archiva lógicamente. Portal entrega evidencia, registra descargas cuando aplique. Importador puede enlazar un recibo externo autorizado. | P06, P12, P16, A05–A06, A16, A18. Documents y rutas de archivo. |
| `building_settings`, `visit_availability`, `visit_blackout_dates`, `settings` | Panel configura términos sugeridos, métodos habilitados, citas y políticas de cada edificio. `building_settings` guarda las reglas de renovación. `settings` guarda otras políticas globales o por edificio. Cada clave JSON permitida tiene contrato de tipo y alcance en servidor. | P07–P08, P11, P13, P15, A20, A23. `rules.ts`, `SystemViews` y borrador. |
| `renewal_offers`, `renewal_offer_options`, `renewal_document_requirements` | Panel crea oferta, opciones y requisitos de esa oferta y verifica evidencias. Portal registra vista y decisión y presenta documentos. La opción aceptada pertenece a la oferta y se conserva con la renta, plazo y fechas acordadas. | P11–P12, A13–A14. `RenewalRepository`, plan citado por el borrador, `RenewalStage`. |
| `renewal_signings`, `renewal_signers`, `renewal_visits`, `renewal_uploads`, `renewal_upload_files` | Portal elige método, solicita visita y sube versiones. Panel agenda, revisa y contrafirma. Para e-sign, Personal autorizado transcribe desde Dropbox Sign el envío, evidencia y resultado por firmante. | P13–P16, A15–A16. `renewals/state.ts`, acciones y archivos. |
| `renewal_questions`, `renewal_esign_consents`, `renewal_paper_copy_requests`, `staff_tasks` | Portal pregunta, solicita ayuda, consiente/retira y pide papel. Panel responde, registra entrega, gestiona correcciones y tareas. | P12–P16, A01–A02, A13–A16. Diálogos, comandos y encargo. |
| `announcements`, `announcement_audiences`, `announcement_reads` | Panel compone, publica y archiva. Portal registra lectura si se implementa. Audiencia por edificio y piso. | P03, A17. `AnnouncementsCard`, `CommunicationViews`. |
| `feedback`, `feedback_replies` | Portal escribe opinión propia o anónima. Panel cambia estado y responde a la identificada. | P10, A19. `FeedbackForm`, `replyFeedback`. |
| `notifications`, `outbox`, `email_templates`, `audit_log` | Panel configura plantillas y puede reintentar. Portal, Panel, importador y procesos de Stripe generan los eventos autorizados. El proceso de correo registra el intento y el resultado. Se guarda asunto y cuerpo ya renderizados. | P02–P03, P07–P18, A01–A02, A06, A08–A23. Campanas, Outbox y Audit log. |
| `import_runs`, `import_issues`, `import_building_aliases`, `import_unit_aliases` | Importador registra lote y conflictos. Staff autorizado valida mapeos y decisiones. El origen de filas aplicadas es Excel o ManageGo. | A04 y refresco de P02/P04. [Migración](migracion.md). |

El SQL declara columnas, tipos, FKs, índices, enums y checks. La vista `rent_periods` suma cargos, pagos, recargos y ajustes por mes. Un saldo de fuente guardado en `leases.balance_cents` es una fotografía de ManageGo con fecha de sincronización. Las métricas de cobro y el saldo derivado del espejo se calculan por separado y las diferencias se concilian. Se calculan la ocupación con unidades distintas y contrato vigente a la fecha consultada, la vacancia, el próximo vencimiento, el SLA, los conflictos, los conteos de campana, los promedios de feedback, las etapas sin oferta y el estado del periodo de renta. Los conteos de marketing son datos editoriales y se mantienen independientes del inventario operativo.

### Repositorios y acceso

Se conserva la nomenclatura del borrador y la correspondencia solicitada `ResidentRepository → residents`. `PaymentRepository → payments` usa también los cuatro registros relacionados con pagos. `PortalRepository → key_requests, bookings, feedback, notifications`. `RenewalRepository → renewal_offers` y tablas dependientes. `AdminRepository` usa las mismas tablas mediante los repositorios de servidor y proyecciones agregadas. Para los demás límites del dominio, `BuildingRepository → buildings`, `LeaseRepository → leases`, `BookingRepository → bookings`, `DocumentRepository → documents`, `AnnouncementRepository → announcements`, `FeedbackRepository → feedback` y `OutboxRepository → outbox` son correspondencias propuestas. El prompt de repositorios está pendiente de cotejo.

La propuesta usa **autorización en capa de servidor**. El SQL no concede acceso a `PUBLIC`. El despliegue configura un propietario de migraciones y roles no propietarios para portal, admin, importador y procesos; estos reciben permisos explícitos de menor alcance. La base se conecta únicamente desde el servidor. El rol del importador es el único con escritura en tablas fuente de ManageGo. Webhook y trabajador de pagos tienen permisos operativos, mientras el panel solicita acciones por su capacidad. Auditoría concede `INSERT` a procesos autorizados y lectura por alcance al repositorio admin. Sin permiso de `TRUNCATE`, ni credenciales del propietario en ejecución.

| Lectura o escritura | Verificación obligatoria del repositorio de servidor |
| --- | --- |
| Identidad portal | Validar sesión y resolver `portal_accounts.auth_subject` activo a `resident_id`; los IDs recibidos por URL/formulario sirven solo para seleccionar el recurso. |
| Filas individuales | Filtrar `resident_id` en solicitudes, pagos con tarjeta, respuestas privadas, consentimientos, preguntas e inbox. Con joins, filtrar también la fila objetivo, incluidos callbacks y descargas. Excluir notas, checklist interno, disputas, outbox, auditoría y datos de login del staff de las proyecciones de residente. |
| Filas del hogar | Verificar `lease_residents(lease_id, resident_id)` para contrato, renta, documentos privados y oferta. Mostrar a cofirmantes solo la proyección autorizada. TODO(client) confirmar acceso después de terminar un contrato o cambiar de unidad. |
| General de edificio | Resolver edificio/piso desde el contrato elegible. Filtrar documento visible por `building_id` o su lista de audiencias. Si ambos están vacíos, el documento es global. Para anuncios, filtrar estado publicado, ventana y audiencias; sin audiencia explícita es global. Publicación global requiere alcance total. |
| Archivos | Autorizar la fila padre antes de leer el objeto o crear URL temporal. Descargar contrato aceptado, contrato firmado e ICS solo en las etapas permitidas. Comprobar ámbito de archivo al enlazar recibo, evidencia o documento firmado. |
| Staff | Validar identidad del proveedor, cuenta activa, rol y permiso por acción más edificio, también en relaciones, exportaciones, búsquedas y accesos directos. Front desk se limita a llaves según la matriz demo. La vista previa se deriva en sesión de staff. |
| Feedback anónimo | Autorizar la pertenencia a edificio antes de guardar. Evitar el vínculo con la persona en auditoría, correo, logs, metadatos de trazabilidad y analytics. Sin respuesta individual. Limitar acceso del staff según capacidad. |

La aprobación de reserva toma un bloqueo por espacio y comprueba solapes con aprobadas y capturas pendientes, fechas bloqueadas, vigencia y permisos antes de crear la operación de cobro. Bloquear fechas y desactivar un espacio usan el mismo bloqueo. En renovar, el repositorio usa el bloqueo de la oferta y control optimista al editar, aceptar, resolver requisitos y cambiar método. Antes de firmar verifica que los requisitos aprobados estén completos. Antes de completar exige todas las firmas, contrafirma y documento final. La aceptación congela los valores de la opción y el documento base en la transacción de servidor. Los cambios posteriores de oferta se registran como nueva oferta con historia.

### Invariantes en PostgreSQL

| Regla | Implementación |
| --- | --- |
| Un método activo por oferta | Índice único parcial sobre `renewal_signings.offer_id WHERE is_current`. Se cierra el track previo y se abre el siguiente en la misma transacción. Se conservan historial y firmantes de los anteriores. |
| Un anuncio destacado | Índice único parcial para anuncios publicados destacados en todo el sistema. Al promover otro, el publicador desmarca el anterior en esa transacción. Borradores o programados pueden solicitar destaque. |
| Feedback anónimo | `CHECK` exige que `resident_id` sea nulo exactamente cuando la opinión es anónima. El trigger protege la identidad registrada y la FK impide responder a opiniones anónimas. El repositorio mantiene el anonimato al producir eventos relacionados. |
| Reembolsos dentro del cobro | `payment_refunds` actualiza contadores del pago bajo bloqueo de fila. Pendientes y exitosos consumen saldo, y la suma nunca supera `captured_cents`. Un hold sin captura tiene cero saldo reembolsable y se libera. |
| Copia de cotización y acuerdo | Reserva guarda monto desglosado, versión de precio, tarifa, política de cancelación, versión del acuerdo y fecha de aceptación. FKs validan que ambas versiones sean del espacio. Los triggers conservan lo aceptado y el archivo que respalda la versión publicada. |
| Auditoría de solo inserción | Triggers rechazan `UPDATE`, `DELETE` y `TRUNCATE`. El propietario de migraciones se reserva para despliegue. |

### Estados de renovación

Se usa la nomenclatura v2.1 conservada en el borrador. `src/lib/admin/status.ts` y `src/lib/renewals/types.ts` fijan la equivalencia con el código. Reservas, llaves, pagos, feedback, anuncios y outbox preservan los valores del diccionario. Para renta, `due`, `paid`, `partial`, `overdue`, `late_fee_applied` y `waived` son estados calculados.

| Código / vista demo | Persistencia propuesta |
| --- | --- |
| `not_due`, próxima oferta, `upcoming` | Derivados con fin del contrato, reloj de negocio y antelación configurada. |
| `offer`, `review` | `offer_sent` o `viewed`. La vista review usa el término seleccionado en UI. `offer_draft` existe antes de publicar. |
| `method` | `accepted`. Cuando hay evidencia exigida y pendiente, `docs_pending` hasta completar la revisión. |
| `esign_requested`, `esign_sent` | Oferta `signing` con igual subestado. La firma parcial se representa por firmante y subestado compatible. |
| `visit_pick`, `visit_requested`, `visit_scheduled` | Track visit, con selección en UI y cita `requested`, `confirmed` o `proposed_new_time`. También hay cancelación, inasistencia y finalización. |
| `upload`, `upload_review`, `changes` | `awaiting_upload`, `upload_under_review`, `changes_requested`. |
| `countersign` | Oferta `signing` con firmantes completos y subestado `tenant_signed` vía visita/e-sign o `approved` para subida. La bandeja se deriva con la tarea de contrafirma. |
| `completed`, `declined` | Estados de oferta. En `completed` debe haber PDF final y método `countersigned`. `expired` lo aplica el cierre de ofertas según política confirmada. |

## Módulos opcionales

Cada bloque de [schema.sql](schema.sql) es independiente después del núcleo. La activación de uno no habilita las otras opciones.

| Decisión | Opción con código o sistema externo | Opción con datos locales y dueño |
| --- | --- | --- |
| CMS público | El sitio conserva noticias, edificios, directorio y retail en código. | Panel escribe `site_cms.properties`, `news_articles`, `directory_entries`, `retail_spaces`. La ficha pública puede enlazar el edificio operativo. Marketing publica cifras y descripción aprobadas. |
| Find a Home | Enlace o consulta directa a ManageGo, management.jaygroupny.com u otro, si el proveedor lo permite. | Fuente elegida alimenta `availability.sources` y `availability.listings`. Modelo candidato: referencia estable, unidad, fecha disponible, estatus, habitaciones, baños, superficie, renta anunciada y enlace. TODO(client) confirmar campos, autorización, frescura y si se muestran datos de unidad. |
| Brokers | Se mantiene la bienvenida con acceso a management.jaygroupny.com. | Panel autoriza `brokers.accounts`. El portal de brokers escribe `applications`, `application_files`, `holds`; staff y fuentes confirmadas alimentan `application_events` para revisión, contrato, pago y mudanza. TODO(client) estados, reglas de exclusividad y sistema de cada etapa. |
| Leads | Redirigir fuera, usar correo o mantener CTAs sin formulario según alcance confirmado. | Formulario del sitio crea `leads.submissions` para tour, contacto, acceso broker o retail leasing. Panel asigna y escribe `leads.activities`. TODO(client) esquema de cada formulario y responsable. |
| Mantenimiento | Enlaces y operación en ManageGo. | ManageGo alimenta `maintenance.tickets` y Portal muestra el estado autorizado de cada contrato. TODO(client) campos y frecuencia. |
| Encuestas | SurveyMonkey recibe y conserva respuestas. | SurveyMonkey alimenta `surveys.surveys` y `surveys.result_snapshots`. El bloque guarda lotes aprobados. TODO(client) y TODO(legal) determinar si se permiten datos individuales, agregados y su retención. |
| Renta | `RENT_LEDGER_MODE` de lectura sobre el núcleo y recordatorios del panel. | Panel registra movimientos locales en `rent_admin.entries` para conciliación. ManageGo sigue siendo la autoridad. Cada fila conciliada apunta al movimiento externo correspondiente. La vista oficial no suma ambos. TODO(client) si se permite registrar pago manual, condonación y revisión de recargos, y quién aprueba. |

## Diferencias y fuentes faltantes

| Tema | Evidencia y efecto |
| --- | --- |
| Fuentes ausentes | No se encontraron `PROJECT.md`, `project-overview.md`, `docs/lease-renewal-plan-v2.md`, `claude/prompt-admin-panel.md`, directorio `reference/` ni HTML para revisar `seed()`, `STATUS`, `ROLES`, `PERM` y `data-a` originales. Se usaron `admin-demo.ts`, `admin/status.ts`, `admin/demo-profiles.ts` y `admin/commands.ts` como sustitutos verificables. |
| Documentos desplazados | Se usaron los borradores homónimos de la raíz en lugar de `claude/modelo-base-de-datos.md` y `claude/schema.sql`. `docs/resident-portal.md` no está en el árbol actual. Se leyó el histórico `8526b91:docs/resident-portal.md`; su mención de ausencia de cobros precede a `docs/payments.md` y al webhook actual. |
| Organización de código | No aparecen `src/lib/data/demo/`, `src/lib/store/` ni `src/lib/status.ts`. Los módulos demo están en `src/lib/data/*-demo.ts`, el store admin en `src/components/admin/store.ts` y STATUS en `src/lib/admin/status.ts`. |
| Pantallas de staff | `docs/admin-panel.md` lista `/admin/rent-ledger` y `/admin/card-payments`. Se encontraron comandos y tipos para ambos, pero sus `page.tsx` no están presentes. La bandeja `/admin/tasks` citada por el borrador corresponde hoy a tareas integradas en Overview/campana. |
| Inventario y barrios | El sitio tiene seis proyectos destacados, con 1.447 hogares publicados, y Greenpoint Waterfront como proyecto siguiente de 800 hogares. El admin usa siete edificios y una muestra de unidades. El borrador menciona 16 propiedades de directorio, cuyo catálogo está vacío en el código actual. Sunrose Tower está en Hamilton Heights en código actual; el borrador atribuye Brooklyn al HTML ausente. No se estableció el universo operativo ni se corrigieron fuentes. |
| Contrato del lounge | `residentDashboard.ts` incluye términos de cargo a la cuenta después del evento, mientras `docs/payments.md` usa hold y captura al aprobar. El seed etiqueta el acuerdo como borrador. TODO(legal) conciliar qué PDF/versionado se muestra y cuándo se cobra. |
| Llaves y renta | `residentDashboard.ts` conserva cantidad hasta 3 y cargo al estado de renta. El flujo actual usa hasta 4 en demo y Stripe inmediato. El panel demo cambia autopay, estado del contrato, el fin al contrafirmar y simula pagos/recargos. En producción los datos de ManageGo llegan por importación, y se mantiene abierta la captura local separada de movimientos. |
| Controles y políticas | Cifras auxiliares de demo como plazo del hold, recargos, SLA, sugerencias de aumento y antelación de oferta quedan pendientes de confirmación. El dominio `jaygroupny.com` está en código con un pendiente de confirmación. El histórico del portal y el borrador reflejan etapas de UI distintas del catálogo v2.1. |
| Alcance público | Directorio, Find a Home, retail y locations existen como componentes desactivados. Solo noticias y el resto de secciones enlazadas en la matriz se verificaron en el sitio actual. Los formularios de tour/contacto/broker/retail y el enlace SurveyMonkey se incluyeron por encargo, sin contenido HTML o formulario verificado. |

## Verificación

- El núcleo y los siete bloques opcionales se cargaron en PGlite con motor PostgreSQL 19.0. Se usaron filas sintéticas para probar un solo método activo y su reemplazo, destacado único, anonimato, inmutabilidad de la cotización, el archivo y los términos aceptados, límite de reembolsos acumulados, auditoría de solo inserción y carga única del Excel.
- Se comprobaron las 62 filas de cobertura, los 44 archivos de rutas solicitados y la presencia de cada tabla y vista en la matriz. La verificación se acotó a SQL y documentación. Quedan pendientes las pruebas con conexiones concurrentes y con los roles reales del servidor en el entorno de despliegue.

Las decisiones, formatos de export y políticas siguen en [preguntas-cliente.md](preguntas-cliente.md). La carga y la conciliación se detallan en [migracion.md](migracion.md).
