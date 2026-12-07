-- =====================================================================
-- The Jay Group · Sitio público, portal de residentes y panel
-- Propuesta para PostgreSQL 15+. Ejecutar sobre una base vacía.
--
-- Basado en el borrador de la raíz, el código y docs/admin-panel.md.
-- El catálogo v2.1 se conserva desde el borrador. Véanse las fuentes faltantes
-- y diferencias en modelo-base-de-datos.md.
--
-- Convenciones:
--   * Dinero en centavos (bigint), nunca float.
--   * Fechas de negocio en America/New_York; timestamps en timestamptz.
--   * Filas que vienen de ManageGo guardan su id externo (managego_*_id)
--     para que la siguiente importación actualice en vez de duplicar.
--   * Referencias legibles (JG-REN-1042, BK-2041, KR-311, PAY-7790) en "ref".
--   * TODO(client) = dato por confirmar con The Jay Group.
-- =====================================================================

BEGIN;
SET LOCAL TIME ZONE 'America/New_York';

-- ---------------------------------------------------------------------
-- 0. Tipos
-- ---------------------------------------------------------------------
CREATE TYPE building_status      AS ENUM ('completed', 'now_leasing', 'in_development');
CREATE TYPE regulation_type      AS ENUM ('market', 'rent_stabilized', 'affordable');
CREATE TYPE lease_status         AS ENUM ('active', 'notice', 'moving_out', 'former');
CREATE TYPE lease_resident_role  AS ENUM ('primary', 'co_resident');
CREATE TYPE portal_status        AS ENUM ('invited', 'active', 'disabled');
CREATE TYPE staff_role           AS ENUM ('admin', 'manager', 'staff', 'readonly');
CREATE TYPE record_source        AS ENUM ('managego', 'excel');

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
  regulation_type   regulation_type,                   -- TODO(client): clasificación validada por unidad
  managego_unit_id  text UNIQUE,                        -- solo si el export lo trae
  source            record_source NOT NULL DEFAULT 'excel',
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (building_id, id),
  UNIQUE (building_id, label)
);

-- Reglas por edificio: renovaciones, métodos de firma, SLA (plan v2.1 §7 / Fase 1)
CREATE TABLE building_settings (
  building_id               uuid PRIMARY KEY REFERENCES buildings(id) ON DELETE CASCADE,
  renewal_terms_months      integer[] NOT NULL DEFAULT '{12,24}',
  default_increase_pct      jsonb,                      -- {"12": 2.0, "24": 4.0} sugerencia editable, no precio final
  offer_lead_days           integer CHECK (offer_lead_days >= 0), -- TODO(client)
  response_window_days      integer,                    -- TODO(client)
  sign_by_days_before_end   integer,                    -- TODO(client)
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
  slots         integer NOT NULL CHECK (slots > 0),
  UNIQUE (building_id, weekday, window_start, window_end),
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
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CHECK (source IN ('excel','managego'))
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
  status                   lease_status NOT NULL,
  autopay                  boolean,                     -- copia de ManageGo
  balance_cents            bigint,                      -- copia de ManageGo (solo lectura)
  managego_lease_id        text UNIQUE,
  source                   record_source NOT NULL,
  synced_at                timestamptz,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date > start_date),
  CHECK (security_deposit_cents >= 0),
  CHECK (source IN ('excel','managego'))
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
  CHECK (source = 'managego'),
  CHECK (amount_cents > 0),
  CHECK (EXTRACT(DAY FROM period) = 1),
  CHECK (entry_type <> 'late_fee_waiver' OR NULLIF(btrim(note), '') IS NOT NULL)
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
  captured_cents              bigint NOT NULL DEFAULT 0,
  refund_committed_cents      bigint NOT NULL DEFAULT 0, -- incluye pendientes
  refunded_cents              bigint NOT NULL DEFAULT 0, -- confirmados por Stripe
  status                      payment_status NOT NULL DEFAULT 'pending_payment',
  stripe_checkout_session_id  text UNIQUE,
  stripe_payment_intent_id    text UNIQUE,
  card_brand                  text,                     -- solo marca y últimos 4; nunca el número
  card_last4                  char(4),
  capture_deadline            timestamptz,              -- retención (hold) de reservas
  livemode                    boolean NOT NULL DEFAULT false,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now(),
  version                     bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
  checkout_expires_at         timestamptz,
  stripe_charge_id            text UNIQUE,
  CHECK (card_last4 ~ '^[0-9]{4}$'),
  CHECK (0 <= refunded_cents AND refunded_cents <= refund_committed_cents
     AND refund_committed_cents <= captured_cents AND captured_cents <= amount_cents)
);

CREATE TABLE payment_refunds (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id         uuid NOT NULL REFERENCES payments(id),
  amount_cents       bigint NOT NULL CHECK (amount_cents > 0),
  reason             text,                              -- obligatorio si lo inicia staff
  staff_id           uuid REFERENCES staff_users(id),
  stripe_refund_id   text UNIQUE,
  operation_key      uuid NOT NULL UNIQUE,
  status             text NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed', 'canceled')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (staff_id IS NULL OR NULLIF(btrim(reason), '') IS NOT NULL)
);

-- Avisos de Stripe (webhooks): idempotencia + línea de tiempo del pago
CREATE TABLE stripe_events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id   text NOT NULL UNIQUE,
  type              text NOT NULL,                      -- 'payment_intent.amount_capturable_updated' ...
  payment_id        uuid REFERENCES payments(id),
  payload           jsonb NOT NULL, -- conservar solo campos necesarios
  livemode          boolean NOT NULL,
  attempts          integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error        text,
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
  lease_id                uuid NOT NULL REFERENCES leases(id),
  event_date              date NOT NULL,
  start_time              time NOT NULL,
  duration_hours          numeric(4,1) NOT NULL CHECK (duration_hours > 0),
  guest_range             text,                         -- '21–30 guests'
  status                  booking_status NOT NULL DEFAULT 'requested',
  price_version_id        uuid REFERENCES space_price_versions(id),
  rental_cents            bigint NOT NULL DEFAULT 0 CHECK (rental_cents >= 0),
  cleaning_cents          bigint NOT NULL DEFAULT 0 CHECK (cleaning_cents >= 0),
  total_cents             bigint NOT NULL DEFAULT 0 CHECK (total_cents = rental_cents + cleaning_cents),
  quoted_late_cancel_fee_cents bigint CHECK (quoted_late_cancel_fee_cents >= 0),
  quoted_free_cancel_days integer CHECK (quoted_free_cancel_days >= 0),
  agreement_id            uuid REFERENCES space_agreements(id),
  agreement_accepted_at   timestamptz,
  approval_deadline       timestamptz,                  -- vence la retención
  decision_reason         text,                         -- motivo de rechazo (lo ve el residente)
  decision_message        text,
  decided_by              uuid REFERENCES staff_users(id),
  decided_at              timestamptz,
  cancelled_by_staff      boolean,
  cancellation_fee_cents  bigint CHECK (cancellation_fee_cents BETWEEN 0 AND total_cents),
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bookings_space_day_idx ON bookings (space_id, event_date);
-- El comando de aprobación existente rechaza solapes y fechas bloqueadas.
-- Adquirir el bloqueo de spaces.id al aprobar o bloquear fechas.

-- ---------------------------------------------------------------------
-- 7. Llaves extra
-- ---------------------------------------------------------------------
CREATE TABLE key_requests (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref                text NOT NULL UNIQUE,              -- 'KR-311'
  resident_id        uuid NOT NULL REFERENCES residents(id),
  lease_id           uuid NOT NULL REFERENCES leases(id),
  key_type           key_type NOT NULL,
  quantity           integer NOT NULL CHECK (quantity > 0),   -- máx. por solicitud en settings
  unit_price_cents   bigint NOT NULL CHECK (unit_price_cents >= 0),
  total_cents        bigint NOT NULL CHECK (total_cents = unit_price_cents * quantity),
  reason             text,
  status             key_request_status NOT NULL DEFAULT 'pending_payment',
  ready_at           timestamptz,
  ready_by           uuid REFERENCES staff_users(id),
  picked_up_at       timestamptz,
  picked_up_by_id    uuid,                              -- persona del mismo hogar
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
  bytes            bigint NOT NULL CHECK (bytes BETWEEN 1 AND 10485760),
  auto_generated   boolean NOT NULL DEFAULT false,      -- recibos, contrato renovado
  download_count   integer NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  file_name        text NOT NULL,
  replaces_id      uuid REFERENCES documents(id),
  uploaded_by      uuid REFERENCES staff_users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK ((scope = 'lease' AND lease_id IS NOT NULL AND building_id IS NULL)
      OR (scope = 'building' AND lease_id IS NULL))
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
  version               bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
  current_end_date      date NOT NULL,
  unsigned_document_id  uuid REFERENCES documents(id),
  signed_document_id    uuid REFERENCES documents(id),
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
  term_months          integer NOT NULL CHECK (term_months IN (12, 24)),
  monthly_rent_cents   bigint NOT NULL CHECK (monthly_rent_cents > 0),
  term_start           date NOT NULL,
  term_end             date NOT NULL,
  notice_required      boolean,                        -- TODO(legal): aplicar regla validada
  UNIQUE (offer_id, term_months),
  UNIQUE (offer_id, id),
  CHECK (term_end > term_start)
);

ALTER TABLE renewal_offers
  ADD CONSTRAINT renewal_offers_accepted_option_fk
    FOREIGN KEY (id, accepted_option_id) REFERENCES renewal_offer_options(offer_id, id);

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
  cancel_reason      text,
  esign_sent_at      timestamptz,
  esign_sent_by      uuid REFERENCES staff_users(id),
  CHECK (esign_provider IS NULL OR (method = 'esign' AND esign_provider = 'dropbox_sign')),
  CHECK (status <> 'cancelled' OR NOT is_current),
  CHECK (CASE method
    WHEN 'esign' THEN status IN ('esign_requested','esign_sent','partially_signed','tenant_signed','countersigned','cancelled')
    WHEN 'visit' THEN status IN ('visit_requested','visit_scheduled','visit_no_show','partially_signed','tenant_signed','countersigned','cancelled')
    WHEN 'upload' THEN status IN ('awaiting_upload','upload_under_review','changes_requested','approved','countersigned','cancelled')
  END)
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
  bytes         bigint NOT NULL CHECK (bytes BETWEEN 1 AND 10485760),
  file_index    smallint NOT NULL CHECK (file_index BETWEEN 1 AND 10),
  sha256        text CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  UNIQUE (upload_id, file_index)
);

-- Bandeja de trabajo en Overview y campana del panel.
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
  body             varchar(280),
  display_date     text,                                -- 'Pinned', 'Dec 3'
  highlight        text,                                -- '$50'
  is_featured      boolean NOT NULL DEFAULT false,
  status           announcement_status NOT NULL DEFAULT 'draft',
  publish_at       timestamptz,
  expires_at       timestamptz,
  send_email       boolean NOT NULL DEFAULT false,
  created_by       uuid REFERENCES staff_users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at IS NULL OR publish_at IS NULL OR expires_at > publish_at)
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
  floor_to          integer,
  CHECK ((floor_from IS NULL AND floor_to IS NULL)
      OR (floor_from IS NOT NULL AND floor_to IS NOT NULL AND floor_from <= floor_to)),
  UNIQUE NULLS NOT DISTINCT (announcement_id, building_id, floor_from, floor_to)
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
  CHECK (is_anonymous = (resident_id IS NULL))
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
  body                 text NOT NULL,
  source               text NOT NULL,                   -- Key, Booking, Rent, Announcement, Renewal, Invite, Feedback
  template_key         text REFERENCES email_templates(key),
  status               outbox_status NOT NULL DEFAULT 'queued',
  scheduled_for        timestamptz,
  sent_at              timestamptz,
  provider_message_id  text,
  error                text,
  attempts             integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  dedupe_key           text UNIQUE,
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
  file_sha256     text NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
  mapping_version text NOT NULL,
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

-- Operaciones del núcleo añadidas después de las tablas del borrador.
CREATE TABLE staff_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES staff_users(id),
  invited_by uuid NOT NULL REFERENCES staff_users(id),
  token_digest text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  CHECK (expires_at > created_at),
  CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);
CREATE UNIQUE INDEX staff_invitations_one_open ON staff_invitations (staff_id)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE TABLE rent_payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id uuid NOT NULL REFERENCES leases(id),
  managego_method_ref text,
  method_label text NOT NULL, -- etiqueta enmascarada, nunca cuenta completa ni credenciales
  last4 char(4) CHECK (last4 ~ '^[0-9]{4}$'),
  is_current boolean NOT NULL DEFAULT true,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lease_id, managego_method_ref)
);
CREATE UNIQUE INDEX rent_payment_methods_one_current ON rent_payment_methods (lease_id) WHERE is_current;

CREATE TABLE space_blocked_dates (
  space_id uuid NOT NULL REFERENCES spaces(id),
  day date NOT NULL,
  reason text,
  blocked_by uuid NOT NULL REFERENCES staff_users(id),
  blocked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (space_id, day)
);

CREATE TABLE booking_checklist_items (
  booking_id uuid NOT NULL REFERENCES bookings(id),
  item_key text NOT NULL,
  checked boolean NOT NULL DEFAULT false,
  updated_by uuid NOT NULL REFERENCES staff_users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (booking_id, item_key)
);

CREATE TABLE booking_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id),
  staff_id uuid NOT NULL REFERENCES staff_users(id),
  body text NOT NULL CHECK (btrim(body) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booking_notes_timeline_idx ON booking_notes (booking_id, created_at);

CREATE TABLE key_request_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_request_id uuid NOT NULL REFERENCES key_requests(id),
  staff_id uuid NOT NULL REFERENCES staff_users(id),
  body text NOT NULL CHECK (btrim(body) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX key_request_notes_timeline_idx ON key_request_notes (key_request_id, created_at);

ALTER TABLE bookings
  ADD UNIQUE (id, resident_id, lease_id, total_cents),
  ADD FOREIGN KEY (lease_id, resident_id) REFERENCES lease_residents(lease_id, resident_id),
  ADD CHECK ((agreement_id IS NULL) = (agreement_accepted_at IS NULL));
ALTER TABLE key_requests
  ADD UNIQUE (id, resident_id, lease_id, total_cents),
  ADD FOREIGN KEY (lease_id, resident_id) REFERENCES lease_residents(lease_id, resident_id),
  ADD FOREIGN KEY (lease_id, picked_up_by_id) REFERENCES lease_residents(lease_id, resident_id),
  ADD CHECK (status <> 'picked_up' OR (picked_up_by_id IS NOT NULL AND picked_up_at IS NOT NULL));
ALTER TABLE payments
  ALTER COLUMN lease_id SET NOT NULL,
  ADD COLUMN booking_id uuid,
  ADD COLUMN key_request_id uuid,
  ADD CONSTRAINT payment_purpose_target CHECK (
    (purpose = 'space_booking' AND booking_id IS NOT NULL AND key_request_id IS NULL)
    OR (purpose = 'extra_key' AND key_request_id IS NOT NULL AND booking_id IS NULL)),
  ADD FOREIGN KEY (booking_id, resident_id, lease_id, amount_cents)
    REFERENCES bookings(id, resident_id, lease_id, total_cents),
  ADD FOREIGN KEY (key_request_id, resident_id, lease_id, amount_cents)
    REFERENCES key_requests(id, resident_id, lease_id, total_cents);
CREATE UNIQUE INDEX payments_booking_live ON payments (booking_id)
  WHERE booking_id IS NOT NULL AND status NOT IN ('expired','failed','released');
CREATE UNIQUE INDEX payments_key_live ON payments (key_request_id)
  WHERE key_request_id IS NOT NULL AND status NOT IN ('expired','failed','released');
CREATE INDEX payments_resident_history_idx ON payments (resident_id, created_at DESC);
CREATE INDEX payment_refunds_payment_idx ON payment_refunds (payment_id);
CREATE INDEX stripe_events_pending_idx ON stripe_events (received_at) WHERE processed_at IS NULL;

CREATE TABLE payment_disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id),
  stripe_dispute_id text NOT NULL UNIQUE,
  stripe_status text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  reason text,
  opened_at timestamptz NOT NULL,
  evidence_due_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES staff_users(id),
  internal_note text,
  CHECK ((reviewed_at IS NULL) = (reviewed_by IS NULL))
);
CREATE INDEX payment_disputes_payment_idx ON payment_disputes (payment_id);
CREATE INDEX payment_disputes_unreviewed_idx ON payment_disputes (opened_at) WHERE reviewed_at IS NULL;

CREATE TABLE payment_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), -- clave idempotente del proveedor
  payment_id uuid NOT NULL REFERENCES payments(id),
  action text NOT NULL CHECK (action IN ('checkout','capture','release','expire')),
  status text NOT NULL CHECK (status IN ('pending','succeeded','failed')),
  requested_by uuid REFERENCES staff_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  last_error text,
  CHECK ((status = 'pending') = (resolved_at IS NULL))
);
CREATE INDEX payment_operations_payment_idx ON payment_operations (payment_id, created_at);
CREATE UNIQUE INDEX payment_operations_one_pending ON payment_operations (payment_id) WHERE status = 'pending';

CREATE FUNCTION protect_payment_refund_totals() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.refund_committed_cents <> 0 OR NEW.refunded_cents <> 0 THEN
      RAISE EXCEPTION 'Los acumulados de reembolso se inicializan en cero';
    END IF;
  ELSIF pg_trigger_depth() = 1 AND
    ROW(NEW.refund_committed_cents, NEW.refunded_cents)
      IS DISTINCT FROM ROW(OLD.refund_committed_cents, OLD.refunded_cents) THEN
    RAISE EXCEPTION 'Los acumulados se actualizan desde payment_refunds';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER payments_refund_totals_guard BEFORE INSERT OR UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION protect_payment_refund_totals();

CREATE FUNCTION track_payment_refund() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  committed_delta bigint := 0;
  succeeded_delta bigint := 0;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Conservar el historial de reembolsos';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW.id, NEW.payment_id, NEW.amount_cents, NEW.operation_key)
       IS DISTINCT FROM ROW(OLD.id, OLD.payment_id, OLD.amount_cents, OLD.operation_key)
       OR (OLD.stripe_refund_id IS NOT NULL
           AND OLD.stripe_refund_id IS DISTINCT FROM NEW.stripe_refund_id)
       OR (OLD.status <> 'pending' AND NEW.status <> OLD.status) THEN
      RAISE EXCEPTION 'Identidad o estado terminal del reembolso inmutable';
    END IF;
    IF OLD.status IN ('pending', 'succeeded') THEN committed_delta := -OLD.amount_cents; END IF;
    IF OLD.status = 'succeeded' THEN succeeded_delta := -OLD.amount_cents; END IF;
  END IF;
  IF NEW.status IN ('pending', 'succeeded') THEN committed_delta := committed_delta + NEW.amount_cents; END IF;
  IF NEW.status = 'succeeded' THEN succeeded_delta := succeeded_delta + NEW.amount_cents; END IF;
  -- La actualización bloquea la fila del pago. El CHECK del padre limita la suma
  -- incluso cuando llegan dos solicitudes sobre el mismo cobro en paralelo.
  UPDATE payments SET refund_committed_cents = refund_committed_cents + committed_delta,
                      refunded_cents = refunded_cents + succeeded_delta
   WHERE id = NEW.payment_id;
  RETURN NEW;
END $$;
CREATE TRIGGER payment_refund_totals AFTER INSERT OR UPDATE OR DELETE ON payment_refunds
  FOR EACH ROW EXECUTE FUNCTION track_payment_refund();

ALTER TABLE space_price_versions
  ADD UNIQUE (space_id, id),
  ADD UNIQUE (space_id, effective_from),
  ADD CHECK (hourly_rate_cents >= 0 AND cleaning_fee_cents >= 0 AND overtime_block_cents >= 0
    AND late_cancel_fee_cents >= 0 AND free_cancel_days >= 0 AND min_hours > 0
    AND max_hours >= min_hours AND max_guests > 0 AND overtime_block_minutes > 0);
ALTER TABLE space_agreements
  ADD UNIQUE (space_id, id),
  ADD CHECK (is_draft OR (document_id IS NOT NULL AND effective_from IS NOT NULL));
ALTER TABLE bookings
  ADD COLUMN agreement_version_label text,
  ADD COLUMN quoted_hourly_rate_cents bigint CHECK (quoted_hourly_rate_cents >= 0),
  ADD FOREIGN KEY (space_id, price_version_id) REFERENCES space_price_versions(space_id, id),
  ADD FOREIGN KEY (space_id, agreement_id) REFERENCES space_agreements(space_id, id),
  ADD CHECK ((agreement_id IS NULL) = (agreement_version_label IS NULL)),
  ADD CHECK (total_cents = 0 OR price_version_id IS NOT NULL);

CREATE FUNCTION protect_booking_quote() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  space spaces%ROWTYPE;
  agreement space_agreements%ROWTYPE;
  price space_price_versions%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW.space_id, NEW.event_date, NEW.start_time, NEW.duration_hours, NEW.guest_range,
           NEW.price_version_id, NEW.rental_cents, NEW.cleaning_cents, NEW.total_cents,
           NEW.quoted_hourly_rate_cents, NEW.quoted_late_cancel_fee_cents, NEW.quoted_free_cancel_days,
           NEW.agreement_id, NEW.agreement_version_label, NEW.agreement_accepted_at)
       IS DISTINCT FROM
       ROW(OLD.space_id, OLD.event_date, OLD.start_time, OLD.duration_hours, OLD.guest_range,
           OLD.price_version_id, OLD.rental_cents, OLD.cleaning_cents, OLD.total_cents,
           OLD.quoted_hourly_rate_cents, OLD.quoted_late_cancel_fee_cents, OLD.quoted_free_cancel_days,
           OLD.agreement_id, OLD.agreement_version_label, OLD.agreement_accepted_at) THEN
      RAISE EXCEPTION 'Cotización y aceptación registradas son inmutables';
    END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO STRICT space FROM spaces WHERE id = NEW.space_id FOR SHARE;
  IF space.requires_payment AND (NEW.price_version_id IS NULL OR NEW.total_cents <= 0) THEN
    RAISE EXCEPTION 'Falta la cotización del espacio de pago';
  END IF;
  IF NEW.price_version_id IS NOT NULL THEN
    SELECT * INTO STRICT price FROM space_price_versions
      WHERE id = NEW.price_version_id AND space_id = NEW.space_id;
    NEW.quoted_hourly_rate_cents := price.hourly_rate_cents;
    NEW.quoted_late_cancel_fee_cents := price.late_cancel_fee_cents;
    NEW.quoted_free_cancel_days := price.free_cancel_days;
  ELSE
    NEW.quoted_hourly_rate_cents := NULL;
    NEW.quoted_late_cancel_fee_cents := NULL;
    NEW.quoted_free_cancel_days := NULL;
  END IF;
  IF space.requires_agreement AND NEW.agreement_id IS NULL THEN
    RAISE EXCEPTION 'Falta el acuerdo aceptado';
  END IF;
  IF NEW.agreement_id IS NOT NULL THEN
    SELECT * INTO STRICT agreement FROM space_agreements
      WHERE id = NEW.agreement_id AND space_id = NEW.space_id FOR SHARE;
    IF agreement.is_draft OR NEW.agreement_accepted_at IS NULL
       OR agreement.effective_from > NEW.agreement_accepted_at THEN
      RAISE EXCEPTION 'El acuerdo debe estar publicado y vigente al aceptarlo';
    END IF;
    NEW.agreement_version_label := agreement.version_label;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER bookings_quote_guard BEFORE INSERT OR UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION protect_booking_quote();

CREATE FUNCTION prevent_row_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Operación % no permitida en %', TG_OP, TG_TABLE_NAME;
END $$;
CREATE TRIGGER space_prices_immutable BEFORE UPDATE OR DELETE ON space_price_versions
  FOR EACH ROW EXECUTE FUNCTION prevent_row_change();
CREATE TRIGGER agreements_published_immutable BEFORE UPDATE OR DELETE ON space_agreements
  FOR EACH ROW WHEN (NOT OLD.is_draft) EXECUTE FUNCTION prevent_row_change();

CREATE FUNCTION protect_document_file() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.storage_key, NEW.mime, NEW.bytes, NEW.file_name)
    IS DISTINCT FROM ROW(OLD.storage_key, OLD.mime, OLD.bytes, OLD.file_name) THEN
    RAISE EXCEPTION 'Reemplazar el archivo con una nueva fila';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER documents_file_guard BEFORE UPDATE ON documents
  FOR EACH ROW EXECUTE FUNCTION protect_document_file();

-- Compatibilidad con alcance de un edificio del borrador y listas de edificios en el admin.
ALTER TABLE documents ADD UNIQUE (id, scope);
ALTER TABLE documents ADD UNIQUE (lease_id, id);
CREATE TABLE document_building_audiences (
  document_id uuid NOT NULL,
  scope document_scope NOT NULL DEFAULT 'building' CHECK (scope = 'building'),
  building_id uuid NOT NULL REFERENCES buildings(id),
  PRIMARY KEY (document_id, building_id),
  FOREIGN KEY (document_id, scope) REFERENCES documents(id, scope) ON DELETE CASCADE
);

ALTER TABLE ledger_entries
  ADD COLUMN receipt_document_id uuid,
  ADD FOREIGN KEY (lease_id, receipt_document_id) REFERENCES documents(lease_id, id);
ALTER TABLE payments
  ADD COLUMN receipt_document_id uuid,
  ADD FOREIGN KEY (lease_id, receipt_document_id) REFERENCES documents(lease_id, id);

ALTER TABLE renewal_offers
  ADD UNIQUE (id, lease_id),
  ADD FOREIGN KEY (lease_id, unsigned_document_id) REFERENCES documents(lease_id, id),
  ADD FOREIGN KEY (lease_id, signed_document_id) REFERENCES documents(lease_id, id),
  ADD CHECK (contract_version > 0 AND current_rent_cents >= 0),
  ADD CHECK (sign_by IS NULL OR respond_by IS NULL OR sign_by >= respond_by),
  ADD CHECK (status NOT IN ('accepted','docs_pending','signing','completed')
     OR (accepted_option_id IS NOT NULL AND accepted_at IS NOT NULL)),
  ADD CHECK (status <> 'completed' OR (completed_at IS NOT NULL AND signed_document_id IS NOT NULL));
CREATE INDEX renewal_offers_lease_idx ON renewal_offers (lease_id, created_at DESC);

CREATE FUNCTION protect_accepted_renewal_terms() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.accepted_at IS NOT NULL AND
    ROW(NEW.lease_id, NEW.accepted_at, NEW.accepted_option_id, NEW.current_rent_cents,
        NEW.current_end_date, NEW.new_term_start, NEW.contract_version, NEW.unsigned_document_id)
    IS DISTINCT FROM
    ROW(OLD.lease_id, OLD.accepted_at, OLD.accepted_option_id, OLD.current_rent_cents,
        OLD.current_end_date, OLD.new_term_start, OLD.contract_version, OLD.unsigned_document_id) THEN
    RAISE EXCEPTION 'Los términos y el archivo aceptados son inmutables';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER renewal_accepted_terms_guard BEFORE UPDATE ON renewal_offers
  FOR EACH ROW EXECUTE FUNCTION protect_accepted_renewal_terms();

CREATE FUNCTION protect_accepted_renewal_option() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  selected_option uuid;
BEGIN
  SELECT accepted_option_id INTO selected_option FROM renewal_offers WHERE id = OLD.offer_id FOR UPDATE;
  IF selected_option = OLD.id THEN RAISE EXCEPTION 'La opción aceptada es inmutable'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER renewal_accepted_option_guard BEFORE UPDATE OR DELETE ON renewal_offer_options
  FOR EACH ROW EXECUTE FUNCTION protect_accepted_renewal_option();

CREATE TABLE renewal_document_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id uuid NOT NULL REFERENCES renewal_offers(id),
  requirement_key text NOT NULL,
  label text NOT NULL,
  submitted_document_id uuid REFERENCES documents(id),
  submitted_by uuid REFERENCES residents(id),
  submitted_at timestamptz,
  reviewed_by uuid REFERENCES staff_users(id),
  reviewed_at timestamptz,
  review_result upload_review_result,
  review_comment text,
  UNIQUE (offer_id, requirement_key),
  CHECK ((submitted_document_id IS NULL AND submitted_by IS NULL AND submitted_at IS NULL)
    OR (submitted_document_id IS NOT NULL AND submitted_by IS NOT NULL AND submitted_at IS NOT NULL)),
  CHECK ((review_result IS NULL AND reviewed_at IS NULL AND reviewed_by IS NULL)
    OR (review_result IS NOT NULL AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND submitted_at IS NOT NULL))
);

CREATE TABLE renewal_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id uuid NOT NULL,
  lease_id uuid NOT NULL,
  resident_id uuid NOT NULL,
  topic text NOT NULL,
  body text NOT NULL CHECK (btrim(body) <> ''),
  asked_at timestamptz NOT NULL DEFAULT now(),
  reply text,
  replied_by uuid REFERENCES staff_users(id),
  replied_at timestamptz,
  FOREIGN KEY (offer_id, lease_id) REFERENCES renewal_offers(id, lease_id),
  FOREIGN KEY (lease_id, resident_id) REFERENCES lease_residents(lease_id, resident_id),
  CHECK ((reply IS NULL AND replied_by IS NULL AND replied_at IS NULL)
      OR (NULLIF(btrim(reply),'') IS NOT NULL AND replied_by IS NOT NULL AND replied_at IS NOT NULL))
);
CREATE INDEX renewal_questions_offer_idx ON renewal_questions (offer_id, asked_at);

CREATE TABLE renewal_esign_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id uuid NOT NULL,
  lease_id uuid NOT NULL,
  resident_id uuid NOT NULL,
  disclosure_version text NOT NULL, -- TODO(legal): texto, versión y evidencia oficial
  action text NOT NULL CHECK (action IN ('consented','withdrawn')),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (offer_id, lease_id) REFERENCES renewal_offers(id, lease_id),
  FOREIGN KEY (lease_id, resident_id) REFERENCES lease_residents(lease_id, resident_id)
);
CREATE INDEX renewal_esign_consents_history_idx ON renewal_esign_consents (offer_id, resident_id, recorded_at DESC);
CREATE TRIGGER renewal_esign_consents_history BEFORE UPDATE OR DELETE ON renewal_esign_consents
  FOR EACH ROW EXECUTE FUNCTION prevent_row_change();

CREATE TABLE renewal_paper_copy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id uuid NOT NULL,
  lease_id uuid NOT NULL,
  resident_id uuid NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  fulfilled_at timestamptz,
  fulfilled_by uuid REFERENCES staff_users(id),
  FOREIGN KEY (offer_id, lease_id) REFERENCES renewal_offers(id, lease_id),
  FOREIGN KEY (lease_id, resident_id) REFERENCES lease_residents(lease_id, resident_id),
  CHECK ((fulfilled_at IS NULL) = (fulfilled_by IS NULL))
);
CREATE INDEX renewal_paper_copy_pending_idx ON renewal_paper_copy_requests (offer_id) WHERE fulfilled_at IS NULL;

ALTER TABLE renewal_visits ADD CHECK (window_end > window_start AND reschedule_count >= 0);
ALTER TABLE renewal_uploads ADD CHECK (version_no > 0);
ALTER TABLE renewal_signers ADD COLUMN last_reminder_at timestamptz;

ALTER TABLE feedback ADD UNIQUE (id, is_anonymous);
ALTER TABLE feedback_replies
  ADD COLUMN is_anonymous boolean NOT NULL DEFAULT false CHECK (NOT is_anonymous),
  ADD FOREIGN KEY (feedback_id, is_anonymous) REFERENCES feedback(id, is_anonymous);
CREATE FUNCTION protect_feedback_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.resident_id, NEW.is_anonymous) IS DISTINCT FROM ROW(OLD.resident_id, OLD.is_anonymous) THEN
    RAISE EXCEPTION 'La identidad de una opinión no cambia después del envío';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER feedback_identity_guard BEFORE UPDATE ON feedback
  FOR EACH ROW EXECUTE FUNCTION protect_feedback_identity();

-- Indexar claves de acceso para portal, admin e importación.
CREATE INDEX leases_unit_idx ON leases (unit_id);
CREATE INDEX lease_residents_by_person_idx ON lease_residents (resident_id, lease_id);
CREATE INDEX bookings_resident_idx ON bookings (resident_id, created_at DESC);
CREATE INDEX key_requests_resident_idx ON key_requests (resident_id, created_at DESC);
CREATE INDEX documents_lease_idx ON documents (lease_id) WHERE scope = 'lease' AND visible;
CREATE INDEX documents_building_idx ON documents (building_id) WHERE scope = 'building' AND visible;
CREATE INDEX feedback_building_status_idx ON feedback (building_id, status, created_at DESC);
CREATE INDEX notifications_resident_unread_idx ON notifications (resident_id, created_at DESC) WHERE read_at IS NULL;
CREATE INDEX notifications_staff_unread_idx ON notifications (staff_id, created_at DESC) WHERE read_at IS NULL;
CREATE INDEX outbox_queue_idx ON outbox (scheduled_for, created_at) WHERE status = 'queued';
CREATE UNIQUE INDEX one_applied_excel ON import_runs (source) WHERE source = 'excel' AND status = 'applied';
CREATE UNIQUE INDEX import_runs_applied_hash ON import_runs (source, file_sha256) WHERE status = 'applied';
CREATE INDEX import_issues_run_idx ON import_issues (import_run_id, row_number);

-- Alias verificados cuando la fuente no trae un identificador estable.
CREATE TABLE import_building_aliases (
  source import_source NOT NULL,
  source_key text NOT NULL,
  building_id uuid NOT NULL REFERENCES buildings(id),
  verified_by uuid NOT NULL REFERENCES staff_users(id),
  PRIMARY KEY (source, source_key)
);
CREATE TABLE import_unit_aliases (
  source import_source NOT NULL,
  building_id uuid NOT NULL REFERENCES buildings(id),
  source_key text NOT NULL,
  unit_id uuid NOT NULL,
  verified_by uuid NOT NULL REFERENCES staff_users(id),
  PRIMARY KEY (source, building_id, source_key),
  FOREIGN KEY (building_id, unit_id) REFERENCES units(building_id, id)
);

CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION prevent_row_change();
REVOKE ALL ON audit_log FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;

-- La aplicación usa roles de servidor separados del propietario de las tablas.
-- Autorización y proyecciones privadas: véase modelo-base-de-datos.md.
-- No otorgar TRUNCATE ni propiedad a roles de ejecución. El importador es
-- el único escritor de residentes, contratos, membresías y ledger importado.
COMMIT;

-- OPCIONAL 1 · CMS público. Activar si el Panel gestionará contenido.
-- Las tablas viven aparte para publicar por proyección, sin permisos sobre datos privados.
 /*
BEGIN;
CREATE SCHEMA site_cms;
CREATE TABLE site_cms.properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid UNIQUE REFERENCES public.buildings(id),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  neighborhood text,
  borough text,
  address text,
  published_unit_count integer CHECK (published_unit_count >= 0),
  unit_count_label text,
  stories integer CHECK (stories > 0),
  status_label text,
  investment_cents bigint CHECK (investment_cents >= 0),
  investment_label text,
  investment_note text,
  tags text[],
  features text[],
  image_path text,
  cutout_path text,
  cutout_aspect_ratio numeric CHECK (cutout_aspect_ratio > 0),
  property_url text,
  apply_url text,
  portfolio_order integer,
  published_at timestamptz,
  updated_by uuid REFERENCES public.staff_users(id)
);
CREATE TABLE site_cms.news_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  category text NOT NULL CHECK (category IN ('residential','commercial','sales')),
  category_label text NOT NULL,
  building_tag text,
  neighborhood text,
  featured boolean NOT NULL DEFAULT false,
  title text NOT NULL,
  excerpt text NOT NULL,
  author text,
  publication text NOT NULL,
  credit text,
  article_date date NOT NULL,
  image_path text,
  image_alt text,
  image_object_position text,
  paragraphs text[] NOT NULL,
  external_url text NOT NULL,
  published_at timestamptz,
  updated_by uuid REFERENCES public.staff_users(id)
);
CREATE INDEX news_category_date_idx ON site_cms.news_articles (category, article_date DESC);
CREATE TABLE site_cms.directory_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid REFERENCES site_cms.properties(id),
  display_name text NOT NULL,
  neighborhood text,
  borough text,
  category text NOT NULL CHECK (category IN ('res','mix','dev')),
  footnote text,
  image_path text,
  sort_order integer,
  published_at timestamptz,
  updated_by uuid REFERENCES public.staff_users(id)
);
CREATE TABLE site_cms.retail_spaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid REFERENCES site_cms.properties(id),
  display_name text NOT NULL,
  neighborhood text,
  space_type text,
  sqft integer CHECK (sqft > 0),
  status_label text,
  status_kind text CHECK (status_kind IN ('done','tbd')),
  image_path text,
  published_at timestamptz,
  updated_by uuid REFERENCES public.staff_users(id)
);
COMMIT;
*/

-- OPCIONAL 2 · Disponibilidad local de solo lectura. Activar si habrá un feed.
-- ManageGo, management u otro se configuran como fuente confirmada.
 /*
BEGIN;
CREATE SCHEMA availability;
CREATE TABLE availability.sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key text NOT NULL UNIQUE, -- TODO(client): fuente, permisos y cadencia
  last_successful_sync_at timestamptz
);
CREATE TABLE availability.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES availability.sources(id),
  external_ref text NOT NULL,
  unit_id uuid REFERENCES public.units(id),
  public_building_label text,
  public_unit_label text,
  available_on date,
  bedrooms smallint CHECK (bedrooms >= 0),
  bathrooms numeric CHECK (bathrooms >= 0),
  sqft integer CHECK (sqft > 0),
  asking_rent_cents bigint CHECK (asking_rent_cents >= 0),
  listing_url text,
  source_status text NOT NULL,
  observed_at timestamptz NOT NULL,
  unpublished_at timestamptz,
  UNIQUE (source_id, external_ref)
);
CREATE INDEX listings_current_idx ON availability.listings (available_on) WHERE unpublished_at IS NULL;
COMMIT;
*/

-- OPCIONAL 3 · Portal de brokers propio. Independiente del feed público.
 /*
BEGIN;
CREATE SCHEMA brokers;
CREATE TABLE brokers.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_subject text UNIQUE,
  email text NOT NULL,
  organization text,
  approved_at timestamptz,
  approved_by uuid REFERENCES public.staff_users(id),
  disabled_at timestamptz
);
CREATE UNIQUE INDEX broker_email_idx ON brokers.accounts (lower(email));
CREATE TABLE brokers.applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_id uuid NOT NULL REFERENCES brokers.accounts(id),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  status_key text NOT NULL, -- TODO(client): flujo y estados
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX broker_applications_owner_idx ON brokers.applications (broker_id, created_at DESC);
CREATE TABLE brokers.application_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES brokers.applications(id),
  storage_key text NOT NULL UNIQUE,
  file_name text NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE brokers.holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES brokers.applications(id),
  held_at timestamptz NOT NULL,
  expires_at timestamptz,
  released_at timestamptz,
  CHECK (expires_at >= held_at AND released_at >= held_at)
);
CREATE TABLE brokers.application_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES brokers.applications(id),
  stage_key text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  external_ref text -- contrato, pago o mudanza; confirmar fuente de cada etapa
);
COMMIT;
*/

-- OPCIONAL 4 · Leads del sitio. Activar para guardar y dar seguimiento.
 /*
BEGIN;
CREATE SCHEMA leads;
CREATE TABLE leads.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_kind text NOT NULL CHECK (form_kind IN ('tour','contact','broker_access','retail_leasing')),
  building_id uuid REFERENCES public.buildings(id),
  contact_email text,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'), -- TODO(client): campos permitidos por formulario
  stage_key text, -- TODO(client): pipeline y responsables
  assigned_to uuid REFERENCES public.staff_users(id),
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX leads_queue_idx ON leads.submissions (stage_key, received_at DESC);
CREATE TABLE leads.activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES leads.submissions(id),
  staff_id uuid NOT NULL REFERENCES public.staff_users(id),
  action_key text NOT NULL,
  note text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
*/

-- OPCIONAL 5 · Espejo de tickets de ManageGo. Solo lectura en el Portal.
 /*
BEGIN;
CREATE SCHEMA maintenance;
CREATE TABLE maintenance.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  managego_ref text NOT NULL UNIQUE,
  lease_id uuid NOT NULL REFERENCES public.leases(id),
  source_status text NOT NULL,
  title text,
  resident_visible_summary text,
  opened_at timestamptz,
  synced_at timestamptz NOT NULL
);
CREATE INDEX maintenance_by_lease_idx ON maintenance.tickets (lease_id, opened_at DESC);
COMMIT;
*/

-- OPCIONAL 6 · Importar resultados de SurveyMonkey aprobados para conservación.
 /*
BEGIN;
CREATE SCHEMA surveys;
CREATE TABLE surveys.surveys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_survey_ref text NOT NULL UNIQUE,
  title text,
  synced_at timestamptz NOT NULL
);
CREATE TABLE surveys.result_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  survey_id uuid NOT NULL REFERENCES surveys.surveys(id),
  batch_ref text NOT NULL,
  captured_at timestamptz NOT NULL,
  results jsonb NOT NULL, -- TODO(client), TODO(legal): nivel de detalle y campos aprobados
  UNIQUE (survey_id, batch_ref)
);
COMMIT;
*/

-- OPCIONAL 7 · RENT_LEDGER_MODE con registro local y conciliación.
-- El modo de lectura se cubre con public.ledger_entries y public.rent_periods.
 /*
BEGIN;
CREATE SCHEMA rent_admin;
CREATE TABLE rent_admin.entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_key uuid NOT NULL UNIQUE,
  lease_id uuid NOT NULL REFERENCES public.leases(id),
  period date NOT NULL CHECK (EXTRACT(DAY FROM period) = 1),
  entry_type public.ledger_entry_type NOT NULL CHECK (entry_type <> 'rent_charge'),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  occurred_on date NOT NULL,
  method text,
  note text,
  recorded_by uuid NOT NULL REFERENCES public.staff_users(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL CHECK (state IN ('pending','reconciled','rejected')),
  imported_entry_id uuid UNIQUE REFERENCES public.ledger_entries(id),
  CHECK ((state = 'reconciled') = (imported_entry_id IS NOT NULL)),
  CHECK (entry_type <> 'late_fee_waiver' OR NULLIF(btrim(note),'') IS NOT NULL)
);
CREATE INDEX rent_admin_reconciliation_idx ON rent_admin.entries (state, lease_id, period);
COMMIT;
*/
