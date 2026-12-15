import type { Metadata } from "next";
import { RemindersDemo } from "@/components/try/RemindersDemo";
import { TryHeader } from "@/components/try/TryHeader";
import { OG_IMAGES } from "@/lib/site";

/*
 * A payment reminder, tapped through as the prospect's own customer. Unlisted: sent as a link
 * (/try/reminders?b=<their business>&n=<a customer's first name>&j=<the job on the invoice>), noindex, not in the sitemap or the nav.
 * ?play=1 plays the whole flow on its own as a loop, for recording a video of it.
 */

type SP = Promise<{ [key: string]: string | string[] | undefined }>;

/* plain text only, one line, at most 40 characters (React escapes it when it renders) */
function clean(v: string | string[] | undefined, fallback: string) {
  const raw = (Array.isArray(v) ? v[0] : v) ?? "";
  const t = raw.replace(/[\u0000-\u001F\u007F<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40).trim();
  return t || fallback;
}

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const b = clean((await searchParams).b, "");
  /* what the link preview says in WhatsApp (the owner's own problem first). There's no share image made for this
     page yet, so it keeps the home page's. */
  const title = b ? `Still chasing customers to pay you? A demo for ${b}` : "Still chasing customers to pay you? | Flowrate";
  const description = "One minute: the WhatsApp your customer gets, paying with one tap, and the invoice moving to Paid on your phone.";
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    alternates: { canonical: "/try/reminders" },
    openGraph: { title, description, url: "/try/reminders", siteName: "Flowrate", type: "website", images: OG_IMAGES },
    twitter: { card: "summary_large_image", title, description, images: OG_IMAGES.map((i) => i.url) },
  };
}

export default async function TryRemindersPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const named = clean(sp.b, "") !== "";
  const b = clean(sp.b, "Your business");
  const n = clean(sp.n, "Pieter");
  const j = clean(sp.j, "Call-out and repairs");
  const play = sp.play === "1";
  return (
    <>
      {!play && <TryHeader />}
      <RemindersDemo b={b} n={n} j={j} play={play} named={named} />
    </>
  );
}
