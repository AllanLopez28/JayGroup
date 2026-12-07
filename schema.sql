-- =====================================================================
-- The Jay Group · Portal de residentes + Panel de admin
-- Modelo de base de datos sugerido (PostgreSQL 15+) · borrador v0.1 · 2026-12-04
--
-- Basado en:
--   * Panel de admin (vista previa HTML, 18 vistas, datos demo)
--   * Doc "Panel de admin — Fuentes de datos, sincronización y almacenamiento"
--   * claude/lease-renewal-plan-v2.md (v2.1, 3 métodos de firma)
--   * Prompt de renovaciones Fase 1 (tipos de dominio, dinero en centavos)
--
-- Convenciones:
--   * Dinero en centavos (bigint), nunca float.
--   * Fechas de negocio en America/New_York; timestamps en timestamptz.
--   * Filas que vienen de ManageGo guardan su id externo (managego_*_id)
--     para que la siguiente importación actualice en vez de duplicar.
--   * Referencias legibles (JG-REN-1042, BK-2041, KR-311, PAY-7790) en "ref".
--   * TODO(client) = dato por confirmar con The Jay Group.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- ---------------------------------------------------------------------
-- 0. Tipos
-- ---------------------------------------------------------------------
CREATE TYPE building_status      AS ENUM ('completed', 'now_leasing', 'in_development');
CREATE TYPE regulation_type      AS ENUM ('market', 'rent_stabilized', 'affordable');
CREATE TYPE lease_status         AS ENUM ('active', 'notice', 'former');
CREATE TYPE lease_resident_role  AS ENUM ('primary', 'co_resident');
CREATE TYPE portal_status        AS ENUM ('invited', 'active', 'disabled');
CREATE TYPE staff_role           AS ENUM ('admin', 'manager', 'staff', 'readonly');
CREATE TYPE record_source        AS ENUM ('managego', 'excel', 'portal', 'staff');

CREATE TYPE ledger_entry_type    AS ENUM ('rent_charge', 'payment', 'late_fee', 'late_fee_waiver');
CREATE TYPE payment_purpose      AS ENUM ('extra_key', 'space_booking');
CREATE TYPE payment_status       AS ENUM ('pending_payment', 'paid', 'authorized', 'captured', 'released',
                                          'expired', 'failed', 'refunded', 'partially_refunded');

CREATE TYPE booking_status       AS ENUM ('requested', 'pending_payment', 'pending_approval', 'approved',
                                          'declined', 'cancelled', 'payment_not_completed');
CREATE TYPE key_type             AS ENUM ('apartment_key', 'building_fob', 'mailbox_key');
CREATE TYPE key_request_status   AS ENUM ('pending_payment', 'paid_pending_pickup', 'ready_for_pickup',
                                          'picked_up', 'payment_not_completed', 'refunded');

CREATE TYPE renewal_status       AS ENUM ('offer_draft', 'offer_sent', 'viewed', 'accepted', 'docs_pending',
                                          'signing', 'completed', 'declined', 'expired');
CREATE TYPE signing_method       AS ENUM ('esign', 'visit', 'upload');
CREATE TYPE signing_status       AS ENUM ('esign_requested', 'esign_sent', 'tenant_signed',
                                          'visit_requested', 'visit_scheduled', 'visit_no_show', 'partially_signed',
                                          'awaiting_upload', 'upload_under_review', 'changes_requested', 'approved',
                                          'countersigned', 'cancelled');
CREATE TYPE visit_status         AS ENUM ('requested', 'confirmed', 'proposed_new_time', 'cancelled', 'no_show', 'completed');
CREATE TYPE upload_review_result AS ENUM ('approved', 'changes_requested');
CREATE TYPE task_type            AS ENUM ('send_esign', 'resend_esign', 'check_email', 'remind_signer',
                                          'confirm_visit', 'review_upload', 'countersign');
CREATE TYPE task_status          AS ENUM ('open', 'done', 'cancelled');

CREATE TYPE document_scope       AS ENUM ('building', 'lease');
CREATE TYPE announcement_status  AS ENUM ('draft', 'scheduled', 'published', 'expired', 'archived');
CREATE TYPE feedback_status      AS ENUM ('new', 'in_review', 'resolved', 'archived');
CREATE TYPE outbox_status        AS ENUM ('queued', 'sent', 'failed');
CREATE TYPE actor_type           AS ENUM ('system', 'staff', 'resident', 'stripe_webhook', 'import');
CREATE TYPE import_source        AS ENUM ('managego_export', 'excel');
CREATE TYPE import_status        AS ENUM ('running', 'review', 'applied', 'failed');

-- ---------------------------------------------------------------------
-- 1. Staff y permisos  (se crea antes porque otras tablas lo referencian)
-- ---------------------------------------------------------------------
CREATE TABLE staff_users (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL,
  email            text NOT NULL UNIQUE,
  role             staff_role NOT NULL,
  all_buildings    boolean NOT NULL DEFAULT false,      -- admin / viewer = todos los edificios
  auth_subject     text UNIQUE,                         -- id en el proveedor de login (Microsoft 365 o Google: TODO(client))
  active           boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 2. Edificios y unidades
-- ---------------------------------------------------------------------
CREATE TABLE buildings (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                 text NOT NULL UNIQUE,            -- 'the-fleet', '99-fleet' ...
  name                 text NOT NULL,
  neighborhood         text,
  address              text,
  status               building_status NOT NULL,
  website_url          text,
  team_phone           text,
  team_email           text,
  leasing_manager_id   uuid REFERENCES staff_users(id),
  photo_path           text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE staff_building_access (
  staff_id      uuid NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  building_id   uuid NOT NULL REFERENCES buildings(id)  ON DELETE CASCADE,
  PRIMARY KEY (staff_id, building_id)
);

CREATE TABLE units (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id       uuid NOT NULL REFERENCES buildings(id),
  label             text NOT NULL,                      -- '14C'
  floor             integer,                            -- para anuncios por piso ("Floors 10–16")
  regulation_type   regulation_type NOT NULL DEFAULT 'market',  -- TODO(client): qué unidades son rent stabilized
  managego_unit_id  text UNIQUE,                        -- solo si el export lo trae
  source            record_source NOT NULL DEFAULT 'excel',
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (building_id, label)
);

-- Reglas por edificio: renovaciones, métodos de firma, SLA (plan v2.1 §7 / Fase 1)
CREATE TABLE building_settings (
  building_id               uuid PRIMARY KEY REFERENCES buildings(id) ON DELETE CASCADE,
  renewal_terms_months      integer[] NOT NULL DEFAULT '{12,24}',
  default_increase_pct      jsonb,                      -- {"12": 2.0, "24": 4.0} sugerencia editable, no precio final
  offer_lead_days           integer NOT NULL DEFAULT 120,
  response_window_days      integer,                    -- TODO(client)
  sign_by_days_before_end   integer,                    -- TODO(client)
  required_docs             text[] NOT NULL DEFAULT '{}',  -- vacío = sin docs_pending
  lease_template_ref        text,                       -- plantilla oficial del contrato: TODO(client)
  signing_methods_enabled   signing_method[] NOT NULL DEFAULT '{esign,visit,upload}',
  esign_template_ref        text,                       -- plantilla en Dropbox Sign
  countersigner_staff_id    uuid REFERENCES staff_users(id),  -- TODO(client): quién contrafirma
  sla_esign_hours           integer,                    -- TODO(client)
  sla_visit_confirm_hours   integer,                    -- TODO(client)
  sla_upload_review_hours   integer,                    -- TODO(client)
  updated_at                timestamptz NOT NULL DEFAULT now()
);

-- Disponibilidad para visitas de firma (Opción B)
CREATE TABLE visit_availability (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id   uuid NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  weekday       smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  window_start  time NOT NULL,
  window_end    time NOT NULL,
  slots         integer NOT NULL DEFAULT 1,
  CHECK (window_end > window_start)
);

CREATE TABLE visit_blackout_dates (
  building_id   uuid NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  day           date NOT NULL,
  reason        text,
  PRIMARY KEY (building_id, day)
);

-- ---------------------------------------------------------------------
-- 3. Residentes, contratos y acceso al portal
-- ---------------------------------------------------------------------
CREATE TABLE residents (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name           text NOT NULL,
  last_name            text NOT NULL,
  email                text,
  phone                text,
  managego_tenant_id   text UNIQUE,
  source               record_source NOT NULL,
  synced_at            timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE leases (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id                  uuid NOT NULL REFERENCES units(id),
  account_number           text,                        -- 'JG-104827'
  start_date               date NOT NULL,
  end_date                 date NOT NULL,
  term_months              integer,
  move_in_date             date,                        -- antigüedad para el aviso RPL §226-c
  monthly_rent_cents       bigint NOT NULL CHECK (monthly_rent_cents >= 0),
  security_deposit_cents   bigint,
  status                   lease_status NOT NULL DEFAULT 'active',
  autopay                  boolean,                     -- copia de ManageGo
  balance_cents            bigint,                      -- copia de ManageGo (solo lectura)
  managego_lease_id        text UNIQUE,
  source                   record_source NOT NULL,
  synced_at                timestamptz,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date > start_date)
);
CREATE INDEX leases_end_date_idx ON leases (end_date) WHERE status <> 'former';

CREATE TABLE lease_residents (
  lease_id      uuid NOT NULL REFERENCES leases(id)    ON DELETE CASCADE,
  resident_id   uuid NOT NULL REFERENCES residents(id) ON DELETE CASCADE,
  role          lease_resident_role NOT NULL DEFAULT 'co_resident',
  PRIMARY KEY (lease_id, resident_id)
);

CREATE TABLE portal_accounts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resident_id      uuid NOT NULL UNIQUE REFERENCES residents(id) ON DELETE CASCADE,
  auth_subject     text UNIQUE,                         -- la contraseña la guarda el proveedor de login, nunca esta tabla
  status           portal_status NOT NULL DEFAULT 'invited',
  invited_at       timestamptz,
  activated_at     timestamptz,
  last_login_at    timestamptz
);

-- ---------------------------------------------------------------------
-- 4. Renta (copia de ManageGo; en el panel es solo lectura si ManageGo sigue cobrando)
-- ---------------------------------------------------------------------
CREATE TABLE ledger_entries (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id          uuid NOT NULL REFERENCES leases(id),
  period            date NOT NULL,                      -- primer día del mes: 2026-12-01
  entry_type        ledger_entry_type NOT NULL,
  amount_cents      bigint NOT NULL,                    -- cargos +, pagos y exenciones +, el tipo define el signo
  occurred_on       date NOT NULL,
  method            text,                               -- 'Autopay ACH', 'Manual', 'Other'
  note              text,                               -- motivo obligatorio en late_fee_waiver
  staff_id          uuid REFERENCES staff_users(id),
  managego_ref      text UNIQUE,
  source            record_source NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (entry_type <> 'late_fee_waiver' OR note IS NOT NULL)
);
CREATE INDEX ledger_lease_period_idx ON ledger_entries (lease_id, period);

-- Estado por mes que muestra el Rent ledger (due / paid / partial / overdue / late_fee_applied / waived)
CREATE VIEW rent_periods AS
SELECT
  lease_id,
  period,
  SUM(amount_cents) FILTER (WHERE entry_type = 'rent_charge')     AS rent_cents,
  SUM(amount_cents) FILTER (WHERE entry_type = 'late_fee')        AS late_fee_cents,
  SUM(amount_cents) FILTER (WHERE entry_type = 'late_fee_waiver') AS waived_cents,
  SUM(amount_cents) FILTER (WHERE entry_type = 'payment')         AS paid_cents,
  MAX(occurred_on)  FILTER (WHERE entry_type = 'payment')         AS last_paid_on
FROM ledger_entries
GROUP BY lease_id, period;
-- El estado (due/paid/partial/overdue/late_fee_applied/waived) se calcula en la app
-- con la regla de Settings (late fee $50 después del día 5, según la vista previa).

-- ---------------------------------------------------------------------
-- 5. Pagos con tarjeta (Stripe Checkout; hoy solo sandbox)
-- ---------------------------------------------------------------------
CREATE TABLE payments (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref                         text NOT NULL UNIQUE,     -- 'PAY-7790'
  resident_id                 uuid NOT NULL REFERENCES residents(id),
  lease_id                    uuid REFERENCES leases(id),
  purpose                     payment_purpose NOT NULL,
  amount_cents                bigint NOT NULL CHECK (amount_cents >= 0),
  refunded_cents              bigint NOT NULL DEFAULT 0 CHECK (refunded_cents >= 0),
  status                      payment_status NOT NULL DEFAULT 'pending_payment',
  stripe_checkout_session_id  text UNIQUE,
  stripe_payment_intent_id    text UNIQUE,
  card_brand                  text,                     -- solo marca y últimos 4; nunca el número
  card_last4                  char(4),
  capture_deadline            timestamptz,              -- retención (hold) de reservas
  livemode                    boolean NOT NULL DEFAULT false,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now(),
  CHECK (refunded_cents <= amount_cents)
);

CREATE TABLE payment_refunds (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id         uuid NOT NULL REFERENCES payments(id),
  amount_cents       bigint NOT NULL CHECK (amount_cents > 0),
  reason             text NOT NULL,                     -- motivo obligatorio en el panel
  staff_id           uuid REFERENCES staff_users(id),
  stripe_refund_id   text UNIQUE,
  created_at         timestamptz NOT NULL DEFAULT now()
);

-- Avisos de Stripe (webhooks): idempotencia + línea de tiempo del pago
CREATE TABLE stripe_events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id   text NOT NULL UNIQUE,
  type              text NOT NULL,                      -- 'payment_intent.amount_capturable_updated' ...
  payment_id        uuid REFERENCES payments(id),
  payload           jsonb NOT NULL,
  received_at       timestamptz NOT NULL DEFAULT now(),
  processed_at      timestamptz
);

-- ---------------------------------------------------------------------
-- 6. Espacios comunes y reservas
-- ---------------------------------------------------------------------
CREATE TABLE spaces (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id          uuid NOT NULL REFERENCES buildings(id),
  slug                 text NOT NULL,                   -- 'resident-lounge'
  name                 text NOT NULL,
  category             text,                            -- 'Outdoor', 'Private events', 'Indoor', 'Wellness'
  open_time            time,
  close_time           time,                            -- NULL + open NULL = 24 h
  is_bookable          boolean NOT NULL DEFAULT true,
  requires_payment     boolean NOT NULL DEFAULT false,
  requires_agreement   boolean NOT NULL DEFAULT false,
  UNIQUE (building_id, slug)
);

-- Versiones de precio: un cambio crea versión nueva con fecha; la anterior no se borra
CREATE TABLE space_price_versions (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id                  uuid NOT NULL REFERENCES spaces(id),
  hourly_rate_cents         bigint NOT NULL,
  min_hours                 numeric(4,1),
  max_hours                 numeric(4,1),
  earliest_start            time,
  latest_start              time,
  cleaning_fee_cents        bigint,
  max_guests                integer,
  overtime_block_minutes    integer,
  overtime_block_cents      bigint,
  late_cancel_fee_cents     bigint,
  free_cancel_days          integer,
  effective_from            timestamptz NOT NULL DEFAULT now(),
  created_by                uuid REFERENCES staff_users(id),
  created_at                timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX space_price_current_idx ON space_price_versions (space_id, effective_from DESC);

CREATE TABLE space_agreements (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id         uuid NOT NULL REFERENCES spaces(id),
  version_label    text NOT NULL,                       -- 'v1'
  document_id      uuid,                                -- FK a documents (se agrega abajo)
  effective_from   timestamptz,
  is_draft         boolean NOT NULL DEFAULT true,       -- el v1 actual está "draft for review"
  UNIQUE (space_id, version_label)
);

CREATE TABLE bookings (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref                     text NOT NULL UNIQUE,         -- 'BK-2041'
  space_id                uuid NOT NULL REFERENCES spaces(id),
  resident_id             uuid NOT NULL REFERENCES residents(id),
  lease_id                uuid REFERENCES leases(id),
  event_date              date NOT NULL,
  start_time              time NOT NULL,
  duration_hours          numeric(4,1) NOT NULL CHECK (duration_hours > 0),
  guest_range             text,                         -- '21–30 guests'
  status                  booking_status NOT NULL DEFAULT 'requested',
  price_version_id        uuid REFERENCES space_price_versions(id),
  total_cents             bigint NOT NULL DEFAULT 0,    -- copia: nadie paga distinto a lo que vio
  agreement_id            uuid REFERENCES space_agreements(id),
  agreement_accepted_at   timestamptz,
  payment_id              uuid REFERENCES payments(id),
  approval_deadline       timestamptz,                  -- vence la retención
  decision_reason         text,                         -- motivo de rechazo (lo ve el residente)
  decision_message        text,
  decided_by              uuid REFERENCES staff_users(id),
  decided_at              timestamptz,
  cancelled_by_staff      boolean,
  cancellation_fee_cents  bigint,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bookings_space_day_idx ON bookings (space_id, event_date);
-- El panel avisa de choques de horario pero no los bloquea; si se quiere bloquear,
-- agregar una restricción EXCLUDE con btree_gist sobre (space_id, tsrange) para status = 'approved'.

-- ---------------------------------------------------------------------
-- 7. Llaves extra
-- ---------------------------------------------------------------------
CREATE TABLE key_requests (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref                text NOT NULL UNIQUE,              -- 'KR-311'
  resident_id        uuid NOT NULL REFERENCES residents(id),
  lease_id           uuid REFERENCES leases(id),
  key_type           key_type NOT NULL,
  quantity           integer NOT NULL CHECK (quantity > 0),   -- máx. por solicitud en settings
  unit_price_cents   bigint NOT NULL,                   -- copia del precio vigente
  total_cents        bigint NOT NULL,
  status             key_request_status NOT NULL DEFAULT 'pending_payment',
  payment_id         uuid REFERENCES payments(id),
  ready_at           timestamptz,
  ready_by           uuid REFERENCES staff_users(id),
  picked_up_at       timestamptz,
  picked_up_by_name  text,                              -- quién recogió (puede ser el co-residente)
  handed_by          uuid REFERENCES staff_users(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 8. Documentos (PDF en almacenamiento privado; aquí solo los datos)
-- ---------------------------------------------------------------------
CREATE TABLE documents (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope            document_scope NOT NULL,
  building_id      uuid REFERENCES buildings(id),       -- scope=building y NULL = todos los edificios
  lease_id         uuid REFERENCES leases(id),          -- scope=lease
  title            text NOT NULL,
  description      text,
  flag             text,                                -- 'Keep handy'
  is_pinned        boolean NOT NULL DEFAULT false,
  visible          boolean NOT NULL DEFAULT true,
  storage_key      text NOT NULL,
  mime             text NOT NULL DEFAULT 'application/pdf',
  bytes            bigint CHECK (bytes <= 10485760),    -- 10 MB
  auto_generated   boolean NOT NULL DEFAULT false,      -- recibos, contrato renovado
  download_count   integer NOT NULL DEFAULT 0,
  uploaded_by      uuid REFERENCES staff_users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK ((scope = 'lease' AND lease_id IS NOT NULL) OR (scope = 'building' AND lease_id IS NULL))
);

ALTER TABLE space_agreements
  ADD CONSTRAINT space_agreements_document_fk FOREIGN KEY (document_id) REFERENCES documents(id);

-- ---------------------------------------------------------------------
-- 9. Renovaciones (plan v2.1)
-- ---------------------------------------------------------------------
-- "not_due" y "upcoming" no son filas: se calculan desde leases.end_date y building_settings.offer_lead_days.
CREATE TABLE renewal_offers (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref                   text NOT NULL UNIQUE,           -- 'JG-REN-1042'
  lease_id              uuid NOT NULL REFERENCES leases(id),
  status                renewal_status NOT NULL DEFAULT 'offer_draft',
  current_rent_cents    bigint NOT NULL,                -- copia al crear la oferta
  new_term_start        date NOT NULL,
  respond_by            date,
  sign_by               date,
  contract_version      integer NOT NULL DEFAULT 1,     -- 'v{n}' del pie de página
  accepted_option_id    uuid,                           -- FK abajo
  sent_at               timestamptz,
  viewed_at             timestamptz,
  accepted_at           timestamptz,
  completed_at          timestamptz,
  declined_reason       text,
  internal_notes        text,
  created_by            uuid REFERENCES staff_users(id),
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE renewal_offer_options (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id             uuid NOT NULL REFERENCES renewal_offers(id) ON DELETE CASCADE,
  term_months          integer NOT NULL,                -- 12 o 24
  monthly_rent_cents   bigint NOT NULL CHECK (monthly_rent_cents > 0),
  term_start           date NOT NULL,
  term_end             date NOT NULL,
  notice_required      boolean NOT NULL DEFAULT false,  -- aumento ≥ 5 %
  UNIQUE (offer_id, term_months)
);

ALTER TABLE renewal_offers
  ADD CONSTRAINT renewal_offers_accepted_option_fk FOREIGN KEY (accepted_option_id) REFERENCES renewal_offer_options(id);

-- Un "track" por método de firma; si el inquilino cambia de método se cancela el anterior.
CREATE TABLE renewal_signings (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id           uuid NOT NULL REFERENCES renewal_offers(id) ON DELETE CASCADE,
  method             signing_method NOT NULL,
  status             signing_status NOT NULL,
  is_current         boolean NOT NULL DEFAULT true,
  esign_provider     text,                              -- 'dropbox_sign'
  esign_request_ref  text,                              -- id de la solicitud pegado por el staff (opcional)
  countersigned_by   uuid REFERENCES staff_users(id),
  countersigned_at   timestamptz,
  started_at         timestamptz NOT NULL DEFAULT now(),
  cancelled_at       timestamptz,
  cancel_reason      text
);
CREATE UNIQUE INDEX renewal_signings_one_current ON renewal_signings (offer_id) WHERE is_current;

CREATE TABLE renewal_signers (
  signing_id    uuid NOT NULL REFERENCES renewal_signings(id) ON DELETE CASCADE,
  resident_id   uuid NOT NULL REFERENCES residents(id),
  signed_at     timestamptz,
  PRIMARY KEY (signing_id, resident_id)
);

CREATE TABLE renewal_visits (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signing_id          uuid NOT NULL REFERENCES renewal_signings(id) ON DELETE CASCADE,
  visit_date          date NOT NULL,
  window_start        time NOT NULL,
  window_end          time NOT NULL,
  contact_phone       text NOT NULL,
  attendee_ids        uuid[] NOT NULL DEFAULT '{}',     -- residentes que estarán presentes
  notes               text,
  language            text,                             -- TODO(client): ¿atención en español?
  status              visit_status NOT NULL DEFAULT 'requested',
  assigned_staff_id   uuid REFERENCES staff_users(id),
  proposed_date       date,
  proposed_start      time,
  proposed_end        time,
  reschedule_count    integer NOT NULL DEFAULT 0,
  decline_reason      text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE renewal_uploads (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signing_id              uuid NOT NULL REFERENCES renewal_signings(id) ON DELETE CASCADE,
  version_no              integer NOT NULL,
  uploaded_by             uuid NOT NULL REFERENCES residents(id),
  confirmed_all_signed    boolean NOT NULL,             -- casilla "I confirm all residents signed"
  uploaded_at             timestamptz NOT NULL DEFAULT now(),
  review_result           upload_review_result,
  review_reasons          text[],                       -- 'Missing pages', 'Missing signature', 'Wrong version' ...
  review_comment          text,
  reviewed_by             uuid REFERENCES staff_users(id),
  reviewed_at             timestamptz,
  UNIQUE (signing_id, version_no)
);

CREATE TABLE renewal_upload_files (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_id     uuid NOT NULL REFERENCES renewal_uploads(id) ON DELETE CASCADE,
  storage_key   text NOT NULL,
  file_name     text NOT NULL,
  mime          text NOT NULL CHECK (mime IN ('application/pdf', 'image/jpeg', 'image/png')),
  bytes         bigint NOT NULL CHECK (bytes <= 10485760)
);

-- Bandeja /admin/tasks
CREATE TABLE staff_tasks (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type           task_type NOT NULL,
  status         task_status NOT NULL DEFAULT 'open',
  building_id    uuid REFERENCES buildings(id),
  offer_id       uuid REFERENCES renewal_offers(id),
  signing_id     uuid REFERENCES renewal_signings(id),
  assigned_to    uuid REFERENCES staff_users(id),
  due_at         timestamptz,
  created_by_resident uuid REFERENCES residents(id),    -- p. ej. "I didn't get the email"
  created_at     timestamptz NOT NULL DEFAULT now(),
  completed_at   timestamptz,
  completed_by   uuid REFERENCES staff_users(id)
);
CREATE INDEX staff_tasks_open_idx ON staff_tasks (status, due_at) WHERE status = 'open';

-- ---------------------------------------------------------------------
-- 10. Comunicación
-- ---------------------------------------------------------------------
CREATE TABLE announcements (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref              text UNIQUE,                         -- 'AN-15'
  category         text NOT NULL,                       -- Maintenance, Office hours, Heat season, Rent policy, Event, Other
  icon             text,
  title            varchar(80) NOT NULL,
  body             text,
  display_date     text,                                -- 'Pinned', 'Dec 3'
  highlight        text,                                -- '$50'
  is_featured      boolean NOT NULL DEFAULT false,
  status           announcement_status NOT NULL DEFAULT 'draft',
  publish_at       timestamptz,
  expires_at       timestamptz,
  send_email       boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES staff_users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
-- Solo un anuncio destacado a la vez
CREATE UNIQUE INDEX announcements_one_featured ON announcements (is_featured)
  WHERE is_featured AND status = 'published';

-- Audiencia: sin filas = todos los edificios; floor_from/floor_to opcionales
CREATE TABLE announcement_audiences (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id   uuid NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  building_id       uuid NOT NULL REFERENCES buildings(id),
  floor_from        integer,
  floor_to          integer
);

CREATE TABLE announcement_reads (
  announcement_id   uuid NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  resident_id       uuid NOT NULL REFERENCES residents(id) ON DELETE CASCADE,
  read_at           timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, resident_id)
);

-- Feedback: si es anónimo NO se guarda resident_id (así nunca se puede mostrar quién lo mandó)
CREATE TABLE feedback (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref            text UNIQUE,                           -- 'FB-88'
  building_id    uuid NOT NULL REFERENCES buildings(id),
  resident_id    uuid REFERENCES residents(id),
  is_anonymous   boolean NOT NULL DEFAULT false,
  rating         smallint CHECK (rating BETWEEN 1 AND 5),
  topic          text NOT NULL,                         -- Amenities, Noise, Building team, Packages and mail, Maintenance, Other
  message        text NOT NULL,
  status         feedback_status NOT NULL DEFAULT 'new',
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT is_anonymous OR resident_id IS NULL)
);

CREATE TABLE feedback_replies (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_id   uuid NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  staff_id      uuid NOT NULL REFERENCES staff_users(id),
  message       text NOT NULL,
  sent_at       timestamptz NOT NULL DEFAULT now()
);

-- Campana del staff y avisos del portal
CREATE TABLE notifications (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id        uuid REFERENCES staff_users(id) ON DELETE CASCADE,
  resident_id     uuid REFERENCES residents(id)   ON DELETE CASCADE,
  kind            text NOT NULL,
  entity_type     text,
  entity_id       uuid,
  message         text NOT NULL,
  read_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK ((staff_id IS NULL) <> (resident_id IS NULL))
);

-- ---------------------------------------------------------------------
-- 11. Sistema
-- ---------------------------------------------------------------------
CREATE TABLE email_templates (
  key            text PRIMARY KEY,                      -- 'booking_approved', 'rent_reminder' ...
  subject        text NOT NULL,
  body           text NOT NULL,
  updated_by     uuid REFERENCES staff_users(id),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE outbox (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  to_address           text NOT NULL,                   -- email o etiqueta de audiencia
  resident_id          uuid REFERENCES residents(id),
  subject              text NOT NULL,
  source               text NOT NULL,                   -- Key, Booking, Rent, Announcement, Renewal, Invite, Feedback
  template_key         text REFERENCES email_templates(key),
  status               outbox_status NOT NULL DEFAULT 'queued',
  scheduled_for        timestamptz,
  sent_at              timestamptz,
  provider_message_id  text,
  error                text,
  entity_type          text,
  entity_id            uuid,
  created_at           timestamptz NOT NULL DEFAULT now()
);

-- Registro de auditoría: solo se agregan filas, nunca se editan ni se borran
CREATE TABLE audit_log (
  id            bigserial PRIMARY KEY,
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  actor_type    actor_type NOT NULL,
  actor_id      uuid,                                   -- staff_users.id o residents.id
  entity_type   text NOT NULL,                          -- request, payment, announcement, renewal, rent, feedback, document, space, settings
  entity_id     uuid,
  entity_ref    text,                                   -- 'BK-2038', 'JG-REN-1042'
  action        text NOT NULL,
  from_status   text,
  to_status     text,
  building_id   uuid REFERENCES buildings(id),          -- NULL = todos
  data          jsonb                                   -- valor anterior / nuevo
);
CREATE INDEX audit_entity_idx ON audit_log (entity_type, entity_id, occurred_at DESC);

-- Políticas (Settings → Policies); building_id NULL = valor general
CREATE TABLE settings (
  key           text NOT NULL,                          -- 'late_fee', 'key_price', 'max_keys_per_request', 'key_pickup_sla',
                                                        -- 'booking_approval_window', 'renewal_offer_lead_days'
  building_id   uuid REFERENCES buildings(id),
  value         jsonb NOT NULL,
  updated_by    uuid REFERENCES staff_users(id),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX settings_key_scope ON settings (key, COALESCE(building_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- Importaciones desde ManageGo / Excel
CREATE TABLE import_runs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source          import_source NOT NULL,
  file_name       text NOT NULL,
  started_by      uuid REFERENCES staff_users(id),
  started_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz,
  status          import_status NOT NULL DEFAULT 'running',
  rows_total      integer,
  rows_created    integer,
  rows_updated    integer,
  rows_conflict   integer
);

CREATE TABLE import_issues (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  import_run_id   uuid NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
  row_number      integer,
  building_label  text,
  unit_label      text,
  field           text,
  file_value      text,
  db_value        text,
  resolution      text,                                 -- 'keep_file', 'keep_db', 'skip'
  resolved_by     uuid REFERENCES staff_users(id),
  resolved_at     timestamptz
);
