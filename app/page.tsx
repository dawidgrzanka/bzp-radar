import { getSupabaseAdmin, hasSupabaseConfig } from "@/lib/supabase";
import DashboardClient from "./components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ draft?: string }>;
}) {
  const params = await searchParams;

  if (!hasSupabaseConfig()) {
    return (
      <div className="container">
        <div className="card">
          <h1 style={{ marginTop: 0 }}>BZP Radar — wymagana konfiguracja</h1>
          <p>
            Dodaj zmienne środowiskowe <code>NEXT_PUBLIC_SUPABASE_URL</code> oraz{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> w pliku <code>.env.local</code>{" "}
            (lokalnie) lub w <strong>Vercel → Settings → Environment Variables</strong>,
            a następnie uruchom migrację <code>supabase/schema.sql</code> w Supabase.
          </p>
        </div>
      </div>
    );
  }

  const supabase = getSupabaseAdmin();

  const [tendersRes, draftsRes, contractorsRes, lastRunRes] = await Promise.all([
    supabase
      .from("tenders")
      .select("*")
      .order("published_at", { ascending: false })
      .limit(80),
    supabase
      .from("outreach_drafts")
      .select(
        "*, tenders(title, buyer_city, investment_city, zone, awarded_value, source_url), contractors(name, nip, city, phone, website)"
      )
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("contractors")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("sync_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const dbError =
    tendersRes.error?.message ||
    draftsRes.error?.message ||
    contractorsRes.error?.message ||
    null;

  return (
    <DashboardClient
      initialTenders={tendersRes.data ?? []}
      initialDrafts={draftsRes.data ?? []}
      initialContractors={contractorsRes.data ?? []}
      lastRun={lastRunRes.data ?? null}
      highlightedDraftId={params.draft ?? null}
      dbError={dbError}
    />
  );
}
