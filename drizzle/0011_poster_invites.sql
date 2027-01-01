ALTER TABLE "invites" ADD COLUMN "can_post" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "can_post" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Poster invites: only admins can make them, 25 in all (unused revoked ones don't count), and they last 30 days.
-- Whoever joins with one may post maps before reaching 100 karma.
CREATE FUNCTION create_poster_invite(p_inviter uuid, p_id uuid, p_code_hash bytea) RETURNS timestamptz
LANGUAGE plpgsql AS $$
DECLARE
  inviter_role text;
  made int;
  expires timestamptz := now() + interval '30 days';
BEGIN
  SELECT role INTO inviter_role FROM users WHERE id = p_inviter AND status = 'active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invite_inviter_inactive' USING ERRCODE = 'P0001'; END IF;
  IF inviter_role IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'invite_poster_admin_only' USING ERRCODE = 'P0001'; END IF;

  SELECT count(*) INTO made FROM invites
   WHERE can_post AND (revoked_at IS NULL OR used_at IS NOT NULL);
  IF made >= 25 THEN RAISE EXCEPTION 'invite_poster_limit' USING ERRCODE = 'P0001'; END IF;

  INSERT INTO invites (id, inviter_id, code_hash, expires_at, can_post)
  VALUES (p_id, p_inviter, p_code_hash, expires, true);
  RETURN expires;
END $$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION redeem_invite(p_code_hash bytea, p_user uuid) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE
  inv invites%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM invites WHERE code_hash = p_code_hash FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invite_not_found' USING ERRCODE = 'P0001'; END IF;
  IF inv.used_at IS NOT NULL THEN RAISE EXCEPTION 'invite_used' USING ERRCODE = 'P0001'; END IF;
  IF inv.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'invite_revoked' USING ERRCODE = 'P0001'; END IF;
  IF inv.expires_at < now() THEN RAISE EXCEPTION 'invite_expired' USING ERRCODE = 'P0001'; END IF;
  IF inv.inviter_id = p_user THEN RAISE EXCEPTION 'invite_self' USING ERRCODE = 'P0001'; END IF;

  UPDATE invites SET used_by = p_user, used_at = now() WHERE id = inv.id;
  UPDATE users SET invited_by = inv.inviter_id WHERE id = p_user AND invited_by IS NULL;
  IF inv.can_post THEN UPDATE users SET can_post = true WHERE id = p_user; END IF;
  RETURN inv.inviter_id;
END $$;
