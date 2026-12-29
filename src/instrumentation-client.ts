/** Browser error reporting (J3). Off until NEXT_PUBLIC_SENTRY_DSN is set; personal data is scrubbed. */
import { beforeSend } from "@/lib/scrub";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  void import("@sentry/nextjs").then((Sentry) =>
    Sentry.init({
      dsn,
      tracesSampleRate: 0,
      beforeSend: (e) => beforeSend(e),
    }),
  );
}
