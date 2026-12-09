-- Custom constraints that Drizzle cannot express, the shared reference sequence and RLS.

-- units ↔ leases form a cycle: check it at commit time.
ALTER TABLE "app"."units"
  ADD CONSTRAINT "units_current_lease_id_fk"
  FOREIGN KEY ("current_lease_id") REFERENCES "app"."leases"("id")
  ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint

-- Readable references (BK-…, KR-…, PAY-…, AU-…) come from one server-side sequence.
CREATE SEQUENCE IF NOT EXISTS "app"."ref_seq" START WITH 10000 INCREMENT BY 1;
--> statement-breakpoint

-- Audit log is insert-only. TRUNCATE stays possible for `npm run db:reset` (demo only).
CREATE OR REPLACE FUNCTION "app"."audit_log_insert_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is insert-only';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "audit_log_no_update_delete"
  BEFORE UPDATE OR DELETE ON "app"."audit_log"
  FOR EACH ROW EXECUTE FUNCTION "app"."audit_log_insert_only"();
--> statement-breakpoint

-- Anonymous feedback can never get an individual reply.
CREATE OR REPLACE FUNCTION "app"."feedback_reply_identified_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "app"."feedback" f WHERE f.id = NEW.feedback_id AND f.anonymous) THEN
    RAISE EXCEPTION 'anonymous feedback cannot be replied to';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "feedback_replies_identified_only"
  BEFORE INSERT OR UPDATE ON "app"."feedback_replies"
  FOR EACH ROW EXECUTE FUNCTION "app"."feedback_reply_identified_only"();
--> statement-breakpoint

-- RLS on, no policies: the Supabase Data API (anon/authenticated) gets nothing.
-- The server connects with the database role, which owns the tables.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'app' AND tablename <> '__drizzle_migrations' LOOP
    EXECUTE format('ALTER TABLE "app".%I ENABLE ROW LEVEL SECURITY', r.tablename);
  END LOOP;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON SCHEMA "app" FROM PUBLIC;
