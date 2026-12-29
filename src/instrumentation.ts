/**
 * Server error reporting (J3). Off until SENTRY_DSN is set in Vercel; nothing personal is sent
 * (see lib/scrub). Every request error carries the request id so a report can be matched to logs.
 */
import type { Instrumentation } from "next";

export async function register() {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  const { beforeSend } = await import("@/lib/scrub");
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? "development",
    tracesSampleRate: 0.05,
    beforeSend: (e) => beforeSend(e),
  });
}

export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.withScope((scope) => {
    const rid = (request.headers as Record<string, string | string[] | undefined>)["x-vercel-id"];
    if (rid) scope.setTag("request_id", String(rid));
    scope.setTag("route", context.routePath);
    Sentry.captureException(err);
  });
};
