import { redirect } from "next/navigation";
import { getContext } from "@/lib/session";

export default async function Home() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  if (ctx.orgs.length === 0) redirect("/onboarding");
  redirect(ctx.canAnywhere("dashboard.view") ? "/dashboard" : "/pos");
}
