CREATE SCHEMA IF NOT EXISTS "app";
--> statement-breakpoint
CREATE TYPE "app"."agreement_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "app"."announcement_icon" AS ENUM('drop', 'cal', 'therm', 'dollar', 'mega');--> statement-breakpoint
CREATE TYPE "app"."announcement_status" AS ENUM('draft', 'scheduled', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "app"."audit_entity" AS ENUM('payment', 'request', 'renewal', 'announcement', 'document', 'resident', 'rent', 'feedback', 'space', 'building', 'settings', 'demo', 'session');--> statement-breakpoint
CREATE TYPE "app"."booking_status" AS ENUM('requested', 'pending_payment', 'pending_approval', 'approved', 'declined', 'cancelled', 'payment_not_completed');--> statement-breakpoint
CREATE TYPE "app"."document_scope" AS ENUM('building', 'lease');--> statement-breakpoint
CREATE TYPE "app"."document_source" AS ENUM('sample', 'public', 'upload');--> statement-breakpoint
CREATE TYPE "app"."feedback_status" AS ENUM('new', 'in_review', 'resolved', 'archived');--> statement-breakpoint
CREATE TYPE "app"."key_request_status" AS ENUM('pending_payment', 'paid_pending_pickup', 'ready_for_pickup', 'picked_up', 'payment_not_completed', 'refunded');--> statement-breakpoint
CREATE TYPE "app"."key_type" AS ENUM('apartment', 'mailbox', 'fob');--> statement-breakpoint
CREATE TYPE "app"."lease_resident_role" AS ENUM('primary', 'co_resident');--> statement-breakpoint
CREATE TYPE "app"."lease_status" AS ENUM('active', 'notice', 'moving_out', 'former');--> statement-breakpoint
CREATE TYPE "app"."outbox_status" AS ENUM('not_sent', 'queued', 'failed');--> statement-breakpoint
CREATE TYPE "app"."payment_purpose" AS ENUM('extra_key', 'space_booking');--> statement-breakpoint
CREATE TYPE "app"."payment_status" AS ENUM('pending_payment', 'paid', 'authorized', 'captured', 'released', 'expired', 'failed', 'refunded', 'partially_refunded');--> statement-breakpoint
CREATE TYPE "app"."portal_access" AS ENUM('invited', 'active', 'disabled');--> statement-breakpoint
CREATE TYPE "app"."renewal_stage" AS ENUM('not_due', 'offer', 'method', 'esign_requested', 'esign_sent', 'visit_requested', 'visit_scheduled', 'upload', 'upload_review', 'changes', 'countersign', 'completed', 'declined');--> statement-breakpoint
CREATE TYPE "app"."rent_method" AS ENUM('autopay_ach', 'manual', 'other');--> statement-breakpoint
CREATE TYPE "app"."signing_method" AS ENUM('esign', 'visit', 'upload');--> statement-breakpoint
CREATE TYPE "app"."staff_role" AS ENUM('admin', 'manager', 'staff', 'readonly');--> statement-breakpoint
CREATE TYPE "app"."unit_status" AS ENUM('occupied', 'notice', 'vacant');--> statement-breakpoint
CREATE TABLE "app"."buildings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"name" text NOT NULL,
	"hood" text NOT NULL,
	"address" text NOT NULL,
	"photo" text,
	"in_development" boolean DEFAULT false NOT NULL,
	"sample_units" integer DEFAULT 0 NOT NULL,
	"manager_name" text NOT NULL,
	"team_phone" text NOT NULL,
	"team_email" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "buildings_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "app"."lease_residents" (
	"lease_id" uuid NOT NULL,
	"resident_id" uuid NOT NULL,
	"role" "app"."lease_resident_role" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "lease_residents_lease_id_resident_id_pk" PRIMARY KEY("lease_id","resident_id")
);
--> statement-breakpoint
CREATE TABLE "app"."leases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"building_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"account_number" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"monthly_rent_cents" bigint NOT NULL,
	"security_deposit_cents" bigint NOT NULL,
	"autopay" boolean DEFAULT false NOT NULL,
	"bank_label" text,
	"status" "app"."lease_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leases_ref_unique" UNIQUE("ref"),
	CONSTRAINT "leases_account_number_unique" UNIQUE("account_number"),
	CONSTRAINT "leases_dates_chk" CHECK ("app"."leases"."end_date" > "app"."leases"."start_date"),
	CONSTRAINT "leases_rent_chk" CHECK ("app"."leases"."monthly_rent_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "app"."portal_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"resident_id" uuid NOT NULL,
	"status" "app"."portal_access" NOT NULL,
	"last_visit_on" date,
	"last_login_at" timestamp with time zone,
	"demo_login" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_accounts_resident_id_unique" UNIQUE("resident_id")
);
--> statement-breakpoint
CREATE TABLE "app"."residents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text,
	"phone" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "residents_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "app"."staff_building_access" (
	"staff_id" uuid NOT NULL,
	"building_id" uuid NOT NULL,
	CONSTRAINT "staff_building_access_staff_id_building_id_pk" PRIMARY KEY("staff_id","building_id")
);
--> statement-breakpoint
CREATE TABLE "app"."staff_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"initials" text NOT NULL,
	"role" "app"."staff_role" NOT NULL,
	"role_label" text NOT NULL,
	"all_buildings" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"demo_profile" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"invited_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_users_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "app"."units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"building_id" uuid NOT NULL,
	"label" text NOT NULL,
	"floor" integer NOT NULL,
	"status" "app"."unit_status" NOT NULL,
	"current_lease_id" uuid,
	CONSTRAINT "units_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "app"."rent_charges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"lease_id" uuid NOT NULL,
	"period" text NOT NULL,
	"rent_cents" bigint NOT NULL,
	"late_fee_cents" bigint DEFAULT 0 NOT NULL,
	"late_fee_waived" boolean DEFAULT false NOT NULL,
	"waived_reason" text,
	CONSTRAINT "rent_charges_ref_unique" UNIQUE("ref"),
	CONSTRAINT "rent_charges_period_chk" CHECK ("app"."rent_charges"."period" ~ '^[0-9]{4}-[0-9]{2}$'),
	CONSTRAINT "rent_charges_amounts_chk" CHECK ("app"."rent_charges"."rent_cents" >= 0 and "app"."rent_charges"."late_fee_cents" >= 0),
	CONSTRAINT "rent_charges_waive_reason_chk" CHECK (not "app"."rent_charges"."late_fee_waived" or ("app"."rent_charges"."waived_reason" is not null and length(btrim("app"."rent_charges"."waived_reason")) > 0))
);
--> statement-breakpoint
CREATE TABLE "app"."rent_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"charge_id" uuid NOT NULL,
	"amount_cents" bigint NOT NULL,
	"paid_on" date NOT NULL,
	"method" "app"."rent_method" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rent_payments_ref_unique" UNIQUE("ref"),
	CONSTRAINT "rent_payments_amount_chk" CHECK ("app"."rent_payments"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "app"."booking_checklist_items" (
	"booking_id" uuid NOT NULL,
	"item" text NOT NULL,
	"done" boolean NOT NULL,
	CONSTRAINT "booking_checklist_items_booking_id_item_pk" PRIMARY KEY("booking_id","item")
);
--> statement-breakpoint
CREATE TABLE "app"."booking_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"resident_id" uuid NOT NULL,
	"building_id" uuid NOT NULL,
	"space_id" uuid NOT NULL,
	"event_date" date NOT NULL,
	"start_hour" integer NOT NULL,
	"duration_hours" integer NOT NULL,
	"guests" text NOT NULL,
	"status" "app"."booking_status" NOT NULL,
	"price_version_id" uuid,
	"pricing_version" integer,
	"hourly_rate_cents" bigint,
	"quoted_hours" integer,
	"rental_cents" bigint,
	"cleaning_cents" bigint,
	"total_cents" bigint,
	"late_cancellation_fee_cents" bigint,
	"free_cancellation_days" integer,
	"agreement_id" uuid,
	"agreement_version" text,
	"agreement_accepted_at" timestamp with time zone,
	"approval_deadline" timestamp with time zone,
	"decline_reason" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "bookings_ref_unique" UNIQUE("ref"),
	CONSTRAINT "bookings_hours_chk" CHECK ("app"."bookings"."start_hour" between 0 and 24 and "app"."bookings"."duration_hours" between 1 and 24),
	CONSTRAINT "bookings_quote_chk" CHECK (("app"."bookings"."total_cents" is null) = ("app"."bookings"."pricing_version" is null)),
	CONSTRAINT "bookings_agreement_chk" CHECK (("app"."bookings"."agreement_version" is null) = ("app"."bookings"."agreement_accepted_at" is null))
);
--> statement-breakpoint
CREATE TABLE "app"."space_agreements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"space_id" uuid NOT NULL,
	"version" text NOT NULL,
	"status" "app"."agreement_status" NOT NULL,
	"created_on" date NOT NULL,
	"file_name" text,
	"storage_key" text,
	"mime" text,
	"bytes" integer
);
--> statement-breakpoint
CREATE TABLE "app"."space_blocked_dates" (
	"space_id" uuid NOT NULL,
	"blocked_on" date NOT NULL,
	"reason" text NOT NULL,
	CONSTRAINT "space_blocked_dates_space_id_blocked_on_pk" PRIMARY KEY("space_id","blocked_on")
);
--> statement-breakpoint
CREATE TABLE "app"."space_price_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"space_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"effective_on" date NOT NULL,
	"hourly_rate_cents" bigint NOT NULL,
	"min_hours" integer NOT NULL,
	"cleaning_fee_cents" bigint NOT NULL,
	"max_guests" integer NOT NULL,
	"overtime_minutes" integer NOT NULL,
	"overtime_cents" bigint NOT NULL,
	"late_cancellation_fee_cents" bigint NOT NULL,
	"free_cancellation_days" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."spaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"building_id" uuid NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"icon" text DEFAULT 'lounge' NOT NULL,
	"hours_label" text DEFAULT '' NOT NULL,
	"open_hour" integer NOT NULL,
	"close_hour" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"rules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "spaces_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "app"."key_request_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key_request_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."key_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"resident_id" uuid NOT NULL,
	"building_id" uuid NOT NULL,
	"key_type" "app"."key_type" NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_cents" bigint NOT NULL,
	"total_cents" bigint NOT NULL,
	"status" "app"."key_request_status" NOT NULL,
	"reason" text,
	"paid_at" timestamp with time zone,
	"picked_up_by" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "key_requests_ref_unique" UNIQUE("ref"),
	CONSTRAINT "key_requests_qty_chk" CHECK ("app"."key_requests"."quantity" between 1 and 10),
	CONSTRAINT "key_requests_total_chk" CHECK ("app"."key_requests"."total_cents" = "app"."key_requests"."unit_price_cents" * "app"."key_requests"."quantity")
);
--> statement-breakpoint
CREATE TABLE "app"."mock_checkout_sessions" (
	"session_id" text PRIMARY KEY NOT NULL,
	"payment_intent_id" text NOT NULL,
	"state" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mock_checkout_sessions_payment_intent_id_unique" UNIQUE("payment_intent_id")
);
--> statement-breakpoint
CREATE TABLE "app"."payment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"type" text NOT NULL,
	"label" text NOT NULL,
	"ref" text,
	"stripe_event_id" text,
	"data" jsonb
);
--> statement-breakpoint
CREATE TABLE "app"."payment_refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"amount_cents" bigint NOT NULL,
	"reason" text NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_refunds_amount_chk" CHECK ("app"."payment_refunds"."amount_cents" > 0),
	CONSTRAINT "payment_refunds_reason_chk" CHECK (length(btrim("app"."payment_refunds"."reason")) > 0)
);
--> statement-breakpoint
CREATE TABLE "app"."payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"purpose" "app"."payment_purpose" NOT NULL,
	"key_request_id" uuid,
	"booking_id" uuid,
	"resident_id" uuid NOT NULL,
	"building_id" uuid NOT NULL,
	"unit_label" text NOT NULL,
	"currency" text DEFAULT 'usd' NOT NULL,
	"amount_cents" bigint NOT NULL,
	"refunded_cents" bigint DEFAULT 0 NOT NULL,
	"status" "app"."payment_status" NOT NULL,
	"line_items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"checkout_session_id" text,
	"checkout_url" text,
	"checkout_expires_at" timestamp with time zone,
	"payment_intent_id" text,
	"capture_before" timestamp with time zone,
	"approval_deadline" timestamp with time zone,
	"card_brand" text,
	"card_last4" text,
	"dispute_id" text,
	"needs_review" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "payments_ref_unique" UNIQUE("ref"),
	CONSTRAINT "payments_one_origin_chk" CHECK (("app"."payments"."purpose" = 'extra_key' and "app"."payments"."key_request_id" is not null and "app"."payments"."booking_id" is null)
       or ("app"."payments"."purpose" = 'space_booking' and "app"."payments"."booking_id" is not null and "app"."payments"."key_request_id" is null)),
	CONSTRAINT "payments_amount_chk" CHECK ("app"."payments"."amount_cents" >= 0),
	CONSTRAINT "payments_refund_chk" CHECK ("app"."payments"."refunded_cents" >= 0 and "app"."payments"."refunded_cents" <= "app"."payments"."amount_cents")
);
--> statement-breakpoint
CREATE TABLE "app"."stripe_events" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."document_buildings" (
	"document_id" uuid NOT NULL,
	"building_id" uuid NOT NULL,
	CONSTRAINT "document_buildings_document_id_building_id_pk" PRIMARY KEY("document_id","building_id")
);
--> statement-breakpoint
CREATE TABLE "app"."documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"scope" "app"."document_scope" NOT NULL,
	"all_buildings" boolean DEFAULT false NOT NULL,
	"lease_id" uuid,
	"title" text NOT NULL,
	"meta" text DEFAULT '' NOT NULL,
	"updated_on" date NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"flag" text DEFAULT '' NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	"downloads" integer DEFAULT 0 NOT NULL,
	"lead" boolean DEFAULT false NOT NULL,
	"auto" boolean DEFAULT false NOT NULL,
	"source" "app"."document_source" NOT NULL,
	"storage_key" text,
	"file_name" text,
	"mime" text,
	"bytes" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_ref_unique" UNIQUE("ref"),
	CONSTRAINT "documents_scope_chk" CHECK (("app"."documents"."scope" = 'lease') = ("app"."documents"."lease_id" is not null)),
	CONSTRAINT "documents_bytes_chk" CHECK ("app"."documents"."bytes" is null or "app"."documents"."bytes" <= 10485760)
);
--> statement-breakpoint
CREATE TABLE "app"."renewal_offer_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offer_id" uuid NOT NULL,
	"term_months" integer NOT NULL,
	"monthly_rent_cents" bigint NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"start_label" text NOT NULL,
	"end_label" text NOT NULL,
	"fixed_until_label" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."renewal_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"offer_key" text NOT NULL,
	"lease_id" uuid NOT NULL,
	"resident_id" uuid NOT NULL,
	"has_offer" boolean DEFAULT false NOT NULL,
	"stage" "app"."renewal_stage" NOT NULL,
	"current_rent_cents" bigint NOT NULL,
	"current_end_date" date NOT NULL,
	"respond_by" date,
	"sign_by" date,
	"est_offer_label" text DEFAULT '' NOT NULL,
	"manager_name" text NOT NULL,
	"manager_initials" text NOT NULL,
	"manager_role" text NOT NULL,
	"manager_phone" text NOT NULL,
	"manager_email" text NOT NULL,
	"selected_term_months" integer,
	"accepted_term_months" integer,
	"accepted_rent_cents" bigint,
	"method" "app"."signing_method",
	"decline_reason" text,
	"viewed_at" timestamp with time zone,
	"created_at" timestamp with time zone,
	"created_by" text,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "renewal_offers_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "app"."renewal_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"offer_id" uuid NOT NULL,
	"from_name" text NOT NULL,
	"asked_at" timestamp with time zone NOT NULL,
	"body" text NOT NULL,
	"reply_at" timestamp with time zone,
	"reply_by" text,
	"reply_body" text
);
--> statement-breakpoint
CREATE TABLE "app"."renewal_signers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"signing_id" uuid NOT NULL,
	"resident_id" uuid NOT NULL,
	"name" text NOT NULL,
	"initials" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"signed" boolean DEFAULT false NOT NULL,
	"reminder_sent" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."renewal_signings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offer_id" uuid NOT NULL,
	"method" "app"."signing_method",
	"is_current" boolean DEFAULT true NOT NULL,
	"change_reasons" text[] DEFAULT '{}'::text[] NOT NULL,
	"change_comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."renewal_upload_files" (
	"id" text PRIMARY KEY NOT NULL,
	"upload_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"mime" text NOT NULL,
	"bytes" integer NOT NULL,
	"storage_key" text
);
--> statement-breakpoint
CREATE TABLE "app"."renewal_uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"signing_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"submitted_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."renewal_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"signing_id" uuid NOT NULL,
	"visit_date" date NOT NULL,
	"window_start" text NOT NULL,
	"window_label" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"language" text DEFAULT 'English' NOT NULL,
	"attendee_refs" text[] DEFAULT '{}'::text[] NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	CONSTRAINT "renewal_visits_signing_id_unique" UNIQUE("signing_id")
);
--> statement-breakpoint
CREATE TABLE "app"."announcement_audiences" (
	"announcement_id" uuid NOT NULL,
	"building_id" uuid NOT NULL,
	CONSTRAINT "announcement_audiences_announcement_id_building_id_pk" PRIMARY KEY("announcement_id","building_id")
);
--> statement-breakpoint
CREATE TABLE "app"."announcement_reads" (
	"announcement_id" uuid NOT NULL,
	"resident_id" uuid NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "announcement_reads_announcement_id_resident_id_pk" PRIMARY KEY("announcement_id","resident_id")
);
--> statement-breakpoint
CREATE TABLE "app"."announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"category" text NOT NULL,
	"icon" "app"."announcement_icon" NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"date_label" text NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"featured_amount" text DEFAULT '' NOT NULL,
	"status" "app"."announcement_status" NOT NULL,
	"publish_on" date NOT NULL,
	"expire_on" date,
	"send_email" boolean DEFAULT false NOT NULL,
	"read_pct" integer DEFAULT 0 NOT NULL,
	"all_buildings" boolean DEFAULT true NOT NULL,
	"floor_min" integer,
	"floor_max" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "announcements_ref_unique" UNIQUE("ref"),
	CONSTRAINT "announcements_title_chk" CHECK (length("app"."announcements"."title") <= 80 and length("app"."announcements"."description") <= 280),
	CONSTRAINT "announcements_floors_chk" CHECK (("app"."announcements"."floor_min" is null) = ("app"."announcements"."floor_max" is null) and ("app"."announcements"."floor_min" is null or "app"."announcements"."floor_min" <= "app"."announcements"."floor_max"))
);
--> statement-breakpoint
CREATE TABLE "app"."feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"building_id" uuid NOT NULL,
	"resident_id" uuid,
	"anonymous" boolean NOT NULL,
	"rating" integer NOT NULL,
	"topic" text NOT NULL,
	"message" text NOT NULL,
	"status" "app"."feedback_status" NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "feedback_ref_unique" UNIQUE("ref"),
	CONSTRAINT "feedback_anonymous_chk" CHECK ("app"."feedback"."anonymous" = ("app"."feedback"."resident_id" is null)),
	CONSTRAINT "feedback_rating_chk" CHECK ("app"."feedback"."rating" between 1 and 5),
	CONSTRAINT "feedback_message_chk" CHECK (length("app"."feedback"."message") between 1 and 1000)
);
--> statement-breakpoint
CREATE TABLE "app"."feedback_replies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"feedback_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"replied_at" timestamp with time zone NOT NULL,
	"replied_by" text NOT NULL,
	"body" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"actor" text NOT NULL,
	"entity" "app"."audit_entity" NOT NULL,
	"target_ref" text NOT NULL,
	"action" text NOT NULL,
	"change" text,
	"building_id" uuid,
	CONSTRAINT "audit_log_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "app"."email_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"to_address" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"source" text NOT NULL,
	"status" "app"."outbox_status" DEFAULT 'not_sent' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "outbox_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "app"."settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."lease_residents" ADD CONSTRAINT "lease_residents_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "app"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."lease_residents" ADD CONSTRAINT "lease_residents_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "app"."residents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."leases" ADD CONSTRAINT "leases_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."leases" ADD CONSTRAINT "leases_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "app"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."portal_accounts" ADD CONSTRAINT "portal_accounts_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "app"."residents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."staff_building_access" ADD CONSTRAINT "staff_building_access_staff_id_staff_users_id_fk" FOREIGN KEY ("staff_id") REFERENCES "app"."staff_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."staff_building_access" ADD CONSTRAINT "staff_building_access_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."units" ADD CONSTRAINT "units_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."rent_charges" ADD CONSTRAINT "rent_charges_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "app"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."rent_payments" ADD CONSTRAINT "rent_payments_charge_id_rent_charges_id_fk" FOREIGN KEY ("charge_id") REFERENCES "app"."rent_charges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."booking_checklist_items" ADD CONSTRAINT "booking_checklist_items_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "app"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."booking_notes" ADD CONSTRAINT "booking_notes_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "app"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."bookings" ADD CONSTRAINT "bookings_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "app"."residents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."bookings" ADD CONSTRAINT "bookings_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."bookings" ADD CONSTRAINT "bookings_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "app"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."bookings" ADD CONSTRAINT "bookings_price_version_id_space_price_versions_id_fk" FOREIGN KEY ("price_version_id") REFERENCES "app"."space_price_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."bookings" ADD CONSTRAINT "bookings_agreement_id_space_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "app"."space_agreements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."space_agreements" ADD CONSTRAINT "space_agreements_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "app"."spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."space_blocked_dates" ADD CONSTRAINT "space_blocked_dates_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "app"."spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."space_price_versions" ADD CONSTRAINT "space_price_versions_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "app"."spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."spaces" ADD CONSTRAINT "spaces_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."key_request_notes" ADD CONSTRAINT "key_request_notes_key_request_id_key_requests_id_fk" FOREIGN KEY ("key_request_id") REFERENCES "app"."key_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."key_requests" ADD CONSTRAINT "key_requests_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "app"."residents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."key_requests" ADD CONSTRAINT "key_requests_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."payment_events" ADD CONSTRAINT "payment_events_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "app"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."payment_refunds" ADD CONSTRAINT "payment_refunds_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "app"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."payments" ADD CONSTRAINT "payments_key_request_id_key_requests_id_fk" FOREIGN KEY ("key_request_id") REFERENCES "app"."key_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."payments" ADD CONSTRAINT "payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "app"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."payments" ADD CONSTRAINT "payments_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "app"."residents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."payments" ADD CONSTRAINT "payments_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."document_buildings" ADD CONSTRAINT "document_buildings_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "app"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."document_buildings" ADD CONSTRAINT "document_buildings_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."documents" ADD CONSTRAINT "documents_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "app"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_offer_options" ADD CONSTRAINT "renewal_offer_options_offer_id_renewal_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "app"."renewal_offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_offers" ADD CONSTRAINT "renewal_offers_lease_id_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "app"."leases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_offers" ADD CONSTRAINT "renewal_offers_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "app"."residents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_questions" ADD CONSTRAINT "renewal_questions_offer_id_renewal_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "app"."renewal_offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_signers" ADD CONSTRAINT "renewal_signers_signing_id_renewal_signings_id_fk" FOREIGN KEY ("signing_id") REFERENCES "app"."renewal_signings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_signers" ADD CONSTRAINT "renewal_signers_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "app"."residents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_signings" ADD CONSTRAINT "renewal_signings_offer_id_renewal_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "app"."renewal_offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_upload_files" ADD CONSTRAINT "renewal_upload_files_upload_id_renewal_uploads_id_fk" FOREIGN KEY ("upload_id") REFERENCES "app"."renewal_uploads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_uploads" ADD CONSTRAINT "renewal_uploads_signing_id_renewal_signings_id_fk" FOREIGN KEY ("signing_id") REFERENCES "app"."renewal_signings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."renewal_visits" ADD CONSTRAINT "renewal_visits_signing_id_renewal_signings_id_fk" FOREIGN KEY ("signing_id") REFERENCES "app"."renewal_signings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."announcement_audiences" ADD CONSTRAINT "announcement_audiences_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "app"."announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."announcement_audiences" ADD CONSTRAINT "announcement_audiences_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."announcement_reads" ADD CONSTRAINT "announcement_reads_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "app"."announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."announcement_reads" ADD CONSTRAINT "announcement_reads_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "app"."residents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."feedback" ADD CONSTRAINT "feedback_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."feedback" ADD CONSTRAINT "feedback_resident_id_residents_id_fk" FOREIGN KEY ("resident_id") REFERENCES "app"."residents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."feedback_replies" ADD CONSTRAINT "feedback_replies_feedback_id_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "app"."feedback"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."audit_log" ADD CONSTRAINT "audit_log_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "app"."buildings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lease_residents_resident_key" ON "app"."lease_residents" USING btree ("resident_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lease_residents_one_primary" ON "app"."lease_residents" USING btree ("lease_id") WHERE "app"."lease_residents"."role" = 'primary';--> statement-breakpoint
CREATE INDEX "leases_building_idx" ON "app"."leases" USING btree ("building_id");--> statement-breakpoint
CREATE UNIQUE INDEX "residents_email_key" ON "app"."residents" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "staff_users_email_key" ON "app"."staff_users" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "units_building_label_key" ON "app"."units" USING btree ("building_id","label");--> statement-breakpoint
CREATE UNIQUE INDEX "rent_charges_lease_period_key" ON "app"."rent_charges" USING btree ("lease_id","period");--> statement-breakpoint
CREATE INDEX "rent_payments_charge_idx" ON "app"."rent_payments" USING btree ("charge_id");--> statement-breakpoint
CREATE UNIQUE INDEX "booking_notes_position_key" ON "app"."booking_notes" USING btree ("booking_id","position");--> statement-breakpoint
CREATE INDEX "bookings_space_date_idx" ON "app"."bookings" USING btree ("space_id","event_date");--> statement-breakpoint
CREATE INDEX "bookings_resident_idx" ON "app"."bookings" USING btree ("resident_id");--> statement-breakpoint
CREATE UNIQUE INDEX "space_agreements_key" ON "app"."space_agreements" USING btree ("space_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "space_price_versions_key" ON "app"."space_price_versions" USING btree ("space_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "key_request_notes_position_key" ON "app"."key_request_notes" USING btree ("key_request_id","position");--> statement-breakpoint
CREATE INDEX "key_requests_resident_idx" ON "app"."key_requests" USING btree ("resident_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_events_position_key" ON "app"."payment_events" USING btree ("payment_id","position");--> statement-breakpoint
CREATE INDEX "payment_refunds_payment_idx" ON "app"."payment_refunds" USING btree ("payment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_checkout_session_key" ON "app"."payments" USING btree ("checkout_session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_payment_intent_key" ON "app"."payments" USING btree ("payment_intent_id");--> statement-breakpoint
CREATE INDEX "payments_resident_idx" ON "app"."payments" USING btree ("resident_id");--> statement-breakpoint
CREATE INDEX "payments_status_idx" ON "app"."payments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "documents_lease_idx" ON "app"."documents" USING btree ("lease_id");--> statement-breakpoint
CREATE UNIQUE INDEX "renewal_offer_options_key" ON "app"."renewal_offer_options" USING btree ("offer_id","term_months");--> statement-breakpoint
CREATE INDEX "renewal_offers_lease_idx" ON "app"."renewal_offers" USING btree ("lease_id");--> statement-breakpoint
CREATE UNIQUE INDEX "renewal_questions_ref_key" ON "app"."renewal_questions" USING btree ("offer_id","ref");--> statement-breakpoint
CREATE UNIQUE INDEX "renewal_signers_key" ON "app"."renewal_signers" USING btree ("signing_id","resident_id");--> statement-breakpoint
CREATE UNIQUE INDEX "renewal_signings_one_current" ON "app"."renewal_signings" USING btree ("offer_id") WHERE "app"."renewal_signings"."is_current";--> statement-breakpoint
CREATE UNIQUE INDEX "renewal_uploads_key" ON "app"."renewal_uploads" USING btree ("signing_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "announcements_one_featured" ON "app"."announcements" USING btree ((true)) WHERE "app"."announcements"."featured" and "app"."announcements"."status" = 'published';--> statement-breakpoint
CREATE INDEX "feedback_building_idx" ON "app"."feedback" USING btree ("building_id");--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_replies_position_key" ON "app"."feedback_replies" USING btree ("feedback_id","position");--> statement-breakpoint
CREATE INDEX "audit_log_at_idx" ON "app"."audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "audit_log_target_idx" ON "app"."audit_log" USING btree ("target_ref");--> statement-breakpoint
CREATE INDEX "outbox_created_idx" ON "app"."outbox" USING btree ("created_at");