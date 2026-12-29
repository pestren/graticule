-- Admins (the founder, GRATICULE_ADMIN_EMAILS) are exempt from the invite limits; everyone else keeps 25 / 5 a day / 12 in week one.
CREATE OR REPLACE FUNCTION create_invite(p_inviter uuid, p_id uuid, p_code_hash bytea) RETURNS timestamptz
LANGUAGE plpgsql AS $$
DECLARE
  joined timestamptz;
  inviter_role text;
  lifetime int;
  today int;
  expires timestamptz := now() + interval '14 days';
BEGIN
  SELECT created_at, role INTO joined, inviter_role FROM users WHERE id = p_inviter AND status = 'active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invite_inviter_inactive' USING ERRCODE = 'P0001'; END IF;

  IF inviter_role IS DISTINCT FROM 'admin' THEN
    SELECT count(*) INTO lifetime FROM invites
     WHERE inviter_id = p_inviter AND (revoked_at IS NULL OR used_at IS NOT NULL);
    SELECT count(*) INTO today FROM invites
     WHERE inviter_id = p_inviter AND created_at >= date_trunc('day', now());

    IF lifetime >= 25 THEN RAISE EXCEPTION 'invite_limit_lifetime' USING ERRCODE = 'P0001'; END IF;
    IF today >= 5 THEN RAISE EXCEPTION 'invite_limit_daily' USING ERRCODE = 'P0001'; END IF;
    IF joined > now() - interval '7 days' AND lifetime >= 12 THEN
      RAISE EXCEPTION 'invite_limit_first_week' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO invites (id, inviter_id, code_hash, expires_at) VALUES (p_id, p_inviter, p_code_hash, expires);
  RETURN expires;
END $$;
