import { notFound } from "next/navigation";
import { ToastProvider } from "@/components/ui";
import { Demo } from "./Demo";

export const metadata = { title: "Components" };

export default function ComponentsPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ToastProvider>
      <main className="mx-auto w-full flex max-w-5xl flex-col gap-8 p-10">
        <h1 className="text-4xl font-extrabold tracking-tight">Components</h1>
        <Demo />
      </main>
    </ToastProvider>
  );
}
