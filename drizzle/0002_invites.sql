-- Invite rules (PRODUCT_RULES "Invites"): 25 for life, 5 a day, 12 in the first 7 days, codes expire after 14 days.
-- Both functions lock a row FOR UPDATE, so parallel requests can't slip past a limit.
-- A code revoked before anyone used it goes back to the inviter (it isn't counted toward 25 or 12).
CREATE FUNCTION create_invite(p_inviter uuid, p_id uuid, p_code_hash bytea) RETURNS timestamptz
LANGUAGE plpgsql AS $$
DECLARE
  joined timestamptz;
  lifetime int;
  today int;
  expires timestamptz := now() + interval '14 days';
BEGIN
  SELECT created_at INTO joined FROM users WHERE id = p_inviter AND status = 'active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invite_inviter_inactive' USING ERRCODE = 'P0001'; END IF;

  SELECT count(*) INTO lifetime FROM invites
   WHERE inviter_id = p_inviter AND (revoked_at IS NULL OR used_at IS NOT NULL);
  SELECT count(*) INTO today FROM invites
   WHERE inviter_id = p_inviter AND created_at >= date_trunc('day', now());

  IF lifetime >= 25 THEN RAISE EXCEPTION 'invite_limit_lifetime' USING ERRCODE = 'P0001'; END IF;
  IF today >= 5 THEN RAISE EXCEPTION 'invite_limit_daily' USING ERRCODE = 'P0001'; END IF;
  IF joined > now() - interval '7 days' AND lifetime >= 12 THEN
    RAISE EXCEPTION 'invite_limit_first_week' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO invites (id, inviter_id, code_hash, expires_at) VALUES (p_id, p_inviter, p_code_hash, expires);
  RETURN expires;
END $$;--> statement-breakpoint

CREATE FUNCTION redeem_invite(p_code_hash bytea, p_user uuid) RETURNS uuid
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
  RETURN inv.inviter_id;
END $$;
