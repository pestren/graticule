import { Suspense } from "react";
import { requireMember } from "@/lib/viewer";
import { DeleteAccount } from "./DeleteAccount";

export const metadata = { title: "Account" };

async function Body() {
  const me = await requireMember();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[30px] font-bold tracking-[-0.02em]">Account</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-[17px]">
        <dt className="text-faint">Email</dt>
        <dd>{me.email ?? "—"}</dd>
        <dt className="text-faint">Sign-in</dt>
        <dd>Google or a one-time email code. Graticule never uses passwords.</dd>
        <dt className="text-faint">Member since</dt>
        <dd>{me.createdAt.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</dd>
      </dl>
      <div className="rounded-[20px] border border-line p-5">
        <b className="block">Download your data</b>
        <p className="mt-1 text-muted">
          Email{" "}
          <a
            href="mailto:core@pestren.com?subject=Graticule%20data%20request"
            className="underline"
          >
            core@pestren.com
          </a>{" "}
          from this address and we&apos;ll send you a copy within 30 days.
        </p>
      </div>
      {me.role !== "admin" && (
        <div className="flex flex-col gap-3 rounded-[20px] border border-line p-5">
          <b className="block">Delete your account</b>
          <DeleteAccount handle={me.handle ?? ""} />
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}
