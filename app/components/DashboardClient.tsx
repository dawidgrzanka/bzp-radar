"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Tender {
  id: string;
  bzp_number: string;
  notice_type: string;
  title: string;
  buyer_name: string | null;
  buyer_city: string | null;
  investment_city: string | null;
  zone: "P1" | "P2";
  score: number;
  match_reason: string;
  awarded_value: number | null;
  source_url: string;
  tender_url: string | null;
  published_at: string;
}

interface Draft {
  id: string;
  recipient_email: string | null;
  subject: string;
  body_text: string;
  status: string;
  error_message: string | null;
  sent_at: string | null;
  tenders?: {
    title: string;
    buyer_city: string | null;
    investment_city: string | null;
    zone: string;
    awarded_value: number | null;
    source_url: string;
  };
  contractors?: {
    name: string;
    nip: string;
    city: string | null;
    phone: string | null;
    website: string | null;
  };
}

interface Contractor {
  id: string;
  nip: string;
  name: string;
  city: string | null;
  vat_status: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  do_not_contact: boolean;
  last_contacted_at: string | null;
}

export default function DashboardClient({
  initialTenders,
  initialDrafts,
  initialContractors,
  lastRun,
  highlightedDraftId,
  dbError,
}: {
  initialTenders: Tender[];
  initialDrafts: Draft[];
  initialContractors: Contractor[];
  lastRun: {
    finished_at: string | null;
    fetched_count: number;
    matched_count: number;
    new_drafts_count: number;
  } | null;
  highlightedDraftId: string | null;
  dbError: string | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"drafts" | "tenders" | "contractors">("drafts");
  const [pin, setPin] = useState("");
  const [hours, setHours] = useState("48");
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<"ALL" | "P1" | "P2">("ALL");

  const [edits, setEdits] = useState<
    Record<string, { email: string; subject: string; body: string }>
  >({});

  useEffect(() => {
    const saved = sessionStorage.getItem("bzp_admin_pin");
    if (saved) setPin(saved);
  }, []);

  function updatePin(val: string) {
    setPin(val);
    sessionStorage.setItem("bzp_admin_pin", val);
  }

  function getEdit(d: Draft) {
    return (
      edits[d.id] ?? {
        email: d.recipient_email || "",
        subject: d.subject,
        body: d.body_text,
      }
    );
  }

  async function handleManualSync() {
    if (!pin) {
      setStatusMsg("Wpisz ADMIN_PIN przed uruchomieniem skanu.");
      return;
    }
    setSyncing(true);
    setStatusMsg(`Skanowanie API BZP (PL02 + PL16, ostatnie ${hours} h)...`);
    try {
      const res = await fetch(`/api/cron/sync-bzp?hours=${hours}`, {
        method: "POST",
        headers: { "x-admin-pin": pin },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Błąd synchronizacji");
      setStatusMsg(
        `Gotowe: pobrano ${data.fetchedCount} ogłoszeń, dopasowano ${data.matchedCount}, nowe szkice: ${data.newDraftsCount}.`
      );
      router.refresh();
    } catch (err) {
      setStatusMsg(`Błąd: ${(err as Error).message}`);
    } finally {
      setSyncing(false);
    }
  }

  async function handleDraftAction(draft: Draft, action: "send" | "reject") {
    if (!pin) {
      setStatusMsg("Wpisz ADMIN_PIN, aby wysłać lub odrzucić szkic.");
      return;
    }
    const edited = getEdit(draft);
    setStatusMsg(action === "send" ? "Wysyłanie SMTP..." : "Odrzucanie...");
    try {
      const res = await fetch("/api/outreach/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pin,
        },
        body: JSON.stringify({
          draftId: draft.id,
          action,
          recipientEmail: edited.email,
          subject: edited.subject,
          bodyText: edited.body,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Błąd akcji");
      setStatusMsg(
        action === "send"
          ? `Wysłano ofertę do ${edited.email}.`
          : "Szkic odrzucony."
      );
      router.refresh();
    } catch (err) {
      setStatusMsg(`Błąd: ${(err as Error).message}`);
    }
  }

  const pendingDrafts = initialDrafts.filter((d) => d.status === "draft");
  const filteredTenders = initialTenders.filter(
    (t) => zoneFilter === "ALL" || t.zone === zoneFilter
  );

  const orderedDrafts = highlightedDraftId
    ? [
        ...initialDrafts.filter((d) => d.id === highlightedDraftId),
        ...initialDrafts.filter((d) => d.id !== highlightedDraftId),
      ]
    : initialDrafts;

  return (
    <div className="container">
      <div className="header">
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>BZP Radar</h1>
          <div className="muted">
            Ostatni skan:{" "}
            {lastRun?.finished_at
              ? `${new Date(lastRun.finished_at).toLocaleString("pl-PL")} (pobrano ${lastRun.fetched_count}, trafień ${lastRun.matched_count})`
              : "brak"}
          </div>
        </div>
        <div className="controls">
          <input
            type="password"
            className="input"
            style={{ width: 150 }}
            placeholder="ADMIN_PIN"
            value={pin}
            onChange={(e) => updatePin(e.target.value)}
          />
          <select
            className="input"
            style={{ width: 130 }}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
          >
            <option value="48">Ostatnie 48h</option>
            <option value="168">Ostatnie 7 dni</option>
          </select>
          <button
            className="btn"
            disabled={syncing}
            onClick={handleManualSync}
          >
            {syncing ? "Skanuję..." : "🔄 Skanuj BZP"}
          </button>
        </div>
      </div>

      {dbError && (
        <div className="card" style={{ marginBottom: 16, borderColor: "#ef4444" }}>
          Błąd bazy Supabase: {dbError}. Upewnij się, że uruchomiłeś plik{" "}
          <code>supabase/schema.sql</code> w Supabase SQL Editor.
        </div>
      )}

      {statusMsg && (
        <div className="card" style={{ marginBottom: 16, borderColor: "#f59e0b" }}>
          {statusMsg}
        </div>
      )}

      <div className="stats">
        <div className="card">
          <div className="muted">Szkice do akceptacji</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{pendingDrafts.length}</div>
        </div>
        <div className="card">
          <div className="muted">Przetargi Strefa P1</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>
            {initialTenders.filter((t) => t.zone === "P1").length}
          </div>
        </div>
        <div className="card">
          <div className="muted">Wykonawcy w bazie (NIP)</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{initialContractors.length}</div>
        </div>
      </div>

      <div className="tabs">
        <button
          className={tab === "drafts" ? "btn" : "btn btn-ghost"}
          onClick={() => setTab("drafts")}
        >
          Szkice ofert ({pendingDrafts.length})
        </button>
        <button
          className={tab === "tenders" ? "btn" : "btn btn-ghost"}
          onClick={() => setTab("tenders")}
        >
          Przetargi ({initialTenders.length})
        </button>
        <button
          className={tab === "contractors" ? "btn" : "btn btn-ghost"}
          onClick={() => setTab("contractors")}
        >
          Wykonawcy ({initialContractors.length})
        </button>
      </div>

      {tab === "drafts" && (
        <div className="stack">
          {orderedDrafts.length === 0 && (
            <div className="card muted">
              Brak szkiców. Wybierz „Ostatnie 7 dni” i kliknij „Skanuj BZP”, aby pobrać pierwsze dane.
            </div>
          )}
          {orderedDrafts.map((d) => {
            const val = getEdit(d);
            const isEditable = d.status === "draft" || d.status === "failed";
            const isHighlighted = d.id === highlightedDraftId;
            const invCity = d.tenders?.investment_city || d.tenders?.buyer_city;
            return (
              <div
                key={d.id}
                className={`card stack ${isHighlighted ? "card-highlight" : ""}`}
              >
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <div>
                    <span className={`badge ${d.tenders?.zone === "P1" ? "badge-p1" : "badge-p2"}`}>
                      {d.tenders?.zone || "P1"}
                    </span>
                    <span className="badge badge-ok">{d.status.toUpperCase()}</span>
                    {invCity && (
                      <span className="badge badge-city">📍 Inwestycja: {invCity}</span>
                    )}
                    <strong>{d.contractors?.name}</strong>{" "}
                    <span className="muted">
                      (NIP {d.contractors?.nip}, siedziba: {d.contractors?.city || "-"})
                    </span>
                  </div>
                  {d.tenders?.source_url && (
                    <a href={d.tenders.source_url} target="_blank" rel="noreferrer">
                      Ogłoszenie BZP ↗
                    </a>
                  )}
                </div>

                <div className="muted">
                  Przetarg: {d.tenders?.title}
                  {d.contractors?.phone ? ` | Tel: ${d.contractors.phone}` : ""}
                  {d.contractors?.website ? ` | WWW: ${d.contractors.website}` : ""}
                </div>

                {d.error_message && (
                  <div style={{ color: "#fca5a5", fontSize: 13 }}>
                    Błąd wysyłki: {d.error_message}
                  </div>
                )}

                <input
                  className="input"
                  disabled={!isEditable}
                  placeholder="Adres e-mail odbiorcy (uzupełnij jeśli brak)"
                  value={val.email}
                  onChange={(e) =>
                    setEdits({ ...edits, [d.id]: { ...val, email: e.target.value } })
                  }
                />
                <input
                  className="input"
                  disabled={!isEditable}
                  value={val.subject}
                  onChange={(e) =>
                    setEdits({ ...edits, [d.id]: { ...val, subject: e.target.value } })
                  }
                />
                <textarea
                  rows={7}
                  disabled={!isEditable}
                  value={val.body}
                  onChange={(e) =>
                    setEdits({ ...edits, [d.id]: { ...val, body: e.target.value } })
                  }
                />

                {isEditable && (
                  <div className="controls">
                    <button
                      className="btn btn-ok"
                      onClick={() => handleDraftAction(d, "send")}
                    >
                      ✅ Wyślij mail SMTP
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={() => handleDraftAction(d, "reject")}
                    >
                      Odrzuć
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "tenders" && (
        <div className="stack">
          <div className="controls">
            {(["ALL", "P1", "P2"] as const).map((z) => (
              <button
                key={z}
                className={zoneFilter === z ? "btn" : "btn btn-ghost"}
                onClick={() => setZoneFilter(z)}
              >
                {z === "ALL" ? "Wszystkie" : `Strefa ${z}`}
              </button>
            ))}
          </div>
          {filteredTenders.map((t) => {
            const invCity = t.investment_city || t.buyer_city || "-";
            return (
              <div key={t.id} className="card">
                <div style={{ marginBottom: 6 }}>
                  <span className={`badge ${t.zone === "P1" ? "badge-p1" : "badge-p2"}`}>
                    {t.zone}
                  </span>
                  <span className="badge badge-ok">
                    {t.notice_type === "ContractNotice" ? "NOWY" : "WYNIK"}
                  </span>
                  <span className="badge badge-city">📍 {invCity}</span>
                  <span className="muted">
                    Score {t.score}/100 | {new Date(t.published_at).toLocaleDateString("pl-PL")}
                  </span>
                </div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{t.title}</div>
                <div className="muted" style={{ marginBottom: 8 }}>
                  Miasto inwestycji: <strong>{invCity}</strong> | Zamawiający: {t.buyer_name} ({t.buyer_city || "-"}) — {t.match_reason}
                  {t.awarded_value
                    ? ` | Kwota: ${t.awarded_value.toLocaleString("pl-PL")} PLN`
                    : ""}
                </div>
                <div className="controls">
                  <a href={t.source_url} target="_blank" rel="noreferrer">
                    Ogłoszenie BZP ↗
                  </a>
                  {t.tender_url && (
                    <a href={t.tender_url} target="_blank" rel="noreferrer">
                      Postępowanie / SWZ ↗
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "contractors" && (
        <div className="card" style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Nazwa</th>
                <th>NIP</th>
                <th>Miasto</th>
                <th>VAT</th>
                <th>E-mail / Tel</th>
                <th>WWW</th>
              </tr>
            </thead>
            <tbody>
              {initialContractors.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.name} {c.do_not_contact ? "⛔" : ""}
                  </td>
                  <td>{c.nip}</td>
                  <td>{c.city || "-"}</td>
                  <td>{c.vat_status || "-"}</td>
                  <td>
                    {c.email || "-"}
                    {c.phone ? ` / ${c.phone}` : ""}
                  </td>
                  <td>
                    {c.website ? (
                      <a href={c.website} target="_blank" rel="noreferrer">
                        link ↗
                      </a>
                    ) : (
                      "-"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
