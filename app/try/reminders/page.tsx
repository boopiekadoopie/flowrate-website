import type { Metadata } from "next";
import { RemindersDemo } from "@/components/try/RemindersDemo";
import { TryHeader } from "@/components/try/TryHeader";

/*
 * A payment reminder, tapped through as the prospect's own customer. Unlisted: sent as a link
 * (/try/reminders?b=<their business>&n=<a customer's first name>&j=<the job on the invoice>), noindex, not in the sitemap or the nav.
 * ?play=1 plays the whole flow on its own as a loop, for recording a video of it.
 */

type SP = Promise<{ [key: string]: string | string[] | undefined }>;

/* plain text only, one line, at most 40 characters (React escapes it when it renders). What's inside a script or
   style tag goes first, then whole tags, then any stray angle bracket. A longer value is cut at a word break, then loses
   a word left hanging ("and", "for", "the"...) and any punctuation at the end ("Geyser replacement and new taps in the
   main bathroom" reads "Geyser replacement and new taps"). One long word with no break is cut at 40.
   name: also drops a surname's first half left at the end ("Pieter van der" reads "Pieter").
   word: a value with no letter or digit left in it (only "&&&", say) is the fallback. */
const DANGLING = /(?:\s+(?:and|or|&|with|of|for|to|the|a|an|in|on|at))+$/i;
const PARTICLE = /(?:\s+(?:van|der|de|du|von))+$/i;
function clean(v: string | string[] | undefined, fallback: string, { name = false, word = false } = {}) {
  const raw = (Array.isArray(v) ? v[0] : v) ?? "";
  const s = raw
    .replace(/<(script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001F\u007F<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const ok = (t: string) => (t && (!word || /[\p{L}\p{N}]/u.test(t)) ? t : fallback);
  if (s.length <= 40) return ok(s);
  let t = (s[40] === " " ? s.slice(0, 40) : s.slice(0, 40).replace(/\s+\S*$/, "")).trim();
  for (let i = 0; i < 3; i++) {
    t = t.replace(/[\s,;:.\-–—/&+]+$/, "").replace(DANGLING, "");
    if (name) t = t.replace(PARTICLE, "");
  }
  return ok(t.trim());
}

/* this page's own share picture: the headline over the reminder ("Hi Tanya", the demo's own customer) with its Pay invoice button, no ask */
const OG = [{ url: "/og-try-reminders.jpg", width: 1200, height: 630, alt: "Still chasing customers to pay you? A WhatsApp payment reminder with a Pay invoice button." }];

/* a tap on Pay invoice before the page's script has run (a slow phone's first seconds) is noted here, and the demo
   does it once it's ready (RemindersDemo, window.__early) */
const EARLY = `window.__early=null;document.addEventListener("click",function(e){if(window.__hyd)return;var t=e.target;t=t&&t.closest?t.closest("[data-tap]"):null;if(t)window.__early=t.getAttribute("data-tap")},true);`;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const b = clean((await searchParams).b, "");
  /* what the link preview says in WhatsApp (the owner's own problem first), with this page's own picture */
  const title = b ? `Still chasing customers to pay you? A demo for ${b}` : "Still chasing customers to pay you? | Flowrate";
  const description = "One minute: the WhatsApp your customer gets, how they pay straight from it, and the invoice moving to Paid on your phone.";
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    alternates: { canonical: "/try/reminders" },
    openGraph: { title, description, url: "/try/reminders", siteName: "Flowrate", type: "website", images: OG },
    twitter: { card: "summary_large_image", title, description, images: OG.map((i) => i.url) },
  };
}

export default async function TryRemindersPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const named = clean(sp.b, "") !== "";
  const b = clean(sp.b, "Your business");
  const n = clean(sp.n, "Tanya", { name: true });
  const j = clean(sp.j, "Call-out and repairs", { word: true });
  const play = sp.play === "1";
  return (
    <>
      {!play && <TryHeader />}
      {!play && <script dangerouslySetInnerHTML={{ __html: EARLY }} />}
      <RemindersDemo b={b} n={n} j={j} play={play} named={named} />
    </>
  );
}
