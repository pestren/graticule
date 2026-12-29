/**
 * The moderator queue asks for a second factor (SECURITY: moderators use 2FA). Clerk reports how
 * long ago each factor was verified; -1 means never in this session. Turned on with
 * GRATICULE_MOD_REQUIRE_2FA=1 once moderators have set up an authenticator app in Clerk.
 */
export function needsSecondFactor(a: { factorVerificationAge?: [number, number] | null }): boolean {
  if (process.env.GRATICULE_MOD_REQUIRE_2FA !== "1") return false;
  const second = a.factorVerificationAge?.[1] ?? -1;
  return second < 0;
}
