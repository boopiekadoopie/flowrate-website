"use client";
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, useTransform } from "framer-motion";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import Image from "next/image";
import { Bars, HomeBar, StatusBar, SYS, Wifi } from "@/components/kit/Device";
import { useTimers } from "@/components/playground/kit";
import { WHATSAPP_NUMBER } from "@/lib/site";
import { useReduceAfterMount } from "@/lib/useReduceAfterMount";

/* the job on the invoice (?j=), so each link fits the prospect's trade; a neutral line when it's missing.
   A short job keeps its words together ("DB board repair" never leaves "repair" alone on a 320 phone's line);
   a longer one keeps its last two. */
const JobCtx = createContext("Call-out and repairs");
const jobLine = (j: string) => (j.length <= 24 && j.split(" ").length <= 3 ? j.replace(/ /g, "\u00a0") : j.replace(/ (\S+)$/, "\u00a0$1"));

/* the dates follow the visitor's today: a reminder on the same weekday three weeks running (two weeks ago, last week,
   today), the invoice due the day before the first one, and the next reminder a week from today */
type Dates = { due: string; wk2: string; wk1: string; next: string };
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const day = (d: Date) => `${d.getDate()} ${MO[d.getMonth()]}`;
const wday = (d: Date) => `${WD[d.getDay()]} ${day(d)}`;
const LATE = 15; // days late today (the invoice in the demo)
function datesFor(key: string): Dates {
  if (!key) return { due: "", wk2: "2 weeks ago", wk1: "Last week", next: "Next week" }; // only before hydration
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(y, m, d);
  return { due: day(plus(t, -LATE)), wk2: wday(plus(t, -14)), wk1: wday(plus(t, -7)), next: wday(plus(t, 7)) };
}
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
const noSub = () => () => {};
const DatesCtx = createContext<Dates>(datesFor(""));

/* No price on the page (Andrew, 14 Dec). Set to true to show the set-up price on the closing card. */
const SHOW_PRICE = false;

/* the closing card's facts, money first: a cold reader skims the bold leads only, so each lead has to say a gain on
   its own ("A minute per invoice." read as more admin). The last two are Andrew's commitments (15 Dec): Mark paid and
   a pause for any customer, and a separate reminders number in the business's name (sharing the owner's own number
   isn't offered for South African numbers), with every reply going to the owner. Short on purpose: four longer facts
   push Message us on WhatsApp off a 390 x 844 phone's first screen when the business name is long. Round 10 (copy and
   cold-viewer notes): fact 2 says cash, the same word as step 4's line; fact 3 says what the new number is for; fact 4
   says where it opens. "Replies come to you." never breaks, so it can't leave "come to you." alone on a line. */
const FACTS = [
  { lead: "Money goes straight to you.", text: "Customers pay into your own Yoco or Paystack account, never through us. We take no\u00a0cut." },
  { lead: "You can step in.", text: "Paid cash or straight into your bank? Tap Mark\u00a0paid. Someone needs more time? Pause their\u00a0reminders." },
  { lead: "Sent in your business name.", text: "We set up a new WhatsApp number just for the reminders, so your own WhatsApp stays as\u00a0it\u00a0is. Replies\u00a0come\u00a0to\u00a0you." },
  { lead: "Nothing to install.", text: "Your invoice list opens in your phone's browser. Adding an invoice takes about a\u00a0minute." },
];

/*
 * /try/reminders: a payment reminder, tapped through as the prospect's own customer, then as the owner.
 * Nothing is sent or saved: every tap only changes local state. ?b= and ?n= put the prospect's business and a
 * customer's first name into the messages (the page passes them in already trimmed; React escapes them).
 * ?play=1 runs the whole flow on its own as a seamless loop, for recording the fallback video.
 *
 * Motion (motion-design-system, notes in the scratchpad DESIGN.md): Land (bubbles rise 12 px, spring), Page-up
 * (the checkout rises over the chat like an in-app browser; the invoice detail rises over a 24% ink scrim),
 * Lift-swap (customer phone <-> your phone, step text), Settle (Pay turns into "Paid" in place), Reorder (the row
 * slides to Paid, the total counts down). Reduced motion keeps every change, and every pause, and drops only the movement.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const LAND = { type: "spring", stiffness: 420, damping: 32 } as const;
const r = (v: number) => "R" + Math.round(v).toLocaleString("en-US");

const HEADER = 56; // the /try header
const GAP = 16; // how far under the header a block lands when the page scrolls to it
const CARD_AIR = 10; // the least room between the header and the step card's top when the card is parked under it

/* ---------------- phones: the one rule for every scroll the page makes by itself
   1. A target that's on screen doesn't move under a thumb: each caller scrolls in the same frame as the change that
      calls for it (before anything new can be aimed at), by as little as it can, and names what has to be on screen
      after it (hard) or should be when there's room (soft).
   2. The header's bottom edge never lands on text. If it would, the page scrolls on (down) until that text is wholly
      under the header; only if that would push something that has to be on screen off it, up instead, until the
      text is wholly below the edge. "Text" is each block's lines as drawn, and the block's own box when that is only
      a little more (a label's padding, a task line's minimum height); what an overflow clips away doesn't count.
      All of it where it will rest: a list that's sliding to its new place (the step card above it just grew) counts
      where it's going, not where it's passing. */
type Box = { top: number; bottom: number };
const FREE: Box = { top: -Infinity, bottom: Infinity };
/* how far the translates on an element and everything around it have it from where it rests (+ is lower) */
const liftOf = (el: Element | null, cache?: Map<Element, number>): number => {
  if (!el || el === document.body || el === document.documentElement) return 0;
  const hit = cache?.get(el);
  if (hit !== undefined) return hit;
  const tf = getComputedStyle(el).transform;
  const v = liftOf(el.parentElement, cache) + (tf && tf !== "none" ? new DOMMatrixReadOnly(tf).m42 : 0);
  cache?.set(el, v);
  return v;
};
function textBands(root: Element | null): Box[] {
  if (!root) return [];
  const ih = window.innerHeight;
  const lifts = new Map<Element, number>();
  const clips = new Map<Element, Box>();
  const clipOf = (el: Element | null): Box => {
    if (!el || el === document.body || el === document.documentElement) return FREE;
    const hit = clips.get(el);
    if (hit) return hit;
    const up = clipOf(el.parentElement);
    const cs = getComputedStyle(el);
    let box = up;
    if (cs.overflowY !== "visible" || cs.overflowX !== "visible") {
      const r = el.getBoundingClientRect();
      const lift = liftOf(el, lifts);
      box = { top: Math.max(up.top, r.top - lift), bottom: Math.min(up.bottom, r.bottom - lift) };
    }
    clips.set(el, box);
    return box;
  };
  const blocks = new Map<Element, Element>();
  const blockOf = (el: Element): Element => {
    const hit = blocks.get(el);
    if (hit) return hit;
    const b = el !== root && el.parentElement && getComputedStyle(el).display.startsWith("inline") ? blockOf(el.parentElement) : el;
    blocks.set(el, b);
    return b;
  };
  const bands = new Map<Element, Box>();
  const range = document.createRange();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const el = t.parentElement;
    if (!el || !t.nodeValue?.trim()) continue;
    if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true })) continue;
    const clip = clipOf(el);
    const lift = liftOf(el, lifts);
    range.selectNodeContents(t);
    for (const r of range.getClientRects()) {
      const top = Math.max(r.top - lift, clip.top);
      const bottom = Math.min(r.bottom - lift, clip.bottom);
      if (r.width < 2 || bottom - top < 2 || bottom < -ih || top > 2 * ih) continue;
      const k = blockOf(el);
      const g = bands.get(k);
      bands.set(k, g ? { top: Math.min(g.top, top), bottom: Math.max(g.bottom, bottom) } : { top, bottom });
    }
  }
  for (const [k, g] of bands) {
    const r = k.getBoundingClientRect();
    const lift = liftOf(k, lifts);
    const c = clipOf(k.parentElement);
    const top = Math.max(r.top - lift, c.top);
    const bottom = Math.min(r.bottom - lift, c.bottom);
    if (bottom - top - (g.bottom - g.top) <= 24) bands.set(k, { top: Math.min(g.top, top), bottom: Math.max(g.bottom, bottom) });
  }
  return [...bands.values()];
}
/* how far to scroll (from where the page is now, in px, + is down): the caller's wish, moved as little as needed.
   still: the target the page is waiting for, if it's already settled on screen; then the wish (which holds it still)
   is all that happens, because a thumb may be on its way to it. */
function settle(want: number, root: Element | null, hard: Box[] = [], soft: Box[] = [], still?: Box): number {
  const ih = window.innerHeight;
  if (still && still.top - want >= HEADER && still.bottom - want <= ih) return Math.round(want);
  const pageLo = -window.scrollY;
  const pageHi = Math.max(0, document.documentElement.scrollHeight - ih) - window.scrollY;
  /* each box wholly between the header (+8) and the screen's bottom (-8); one taller than that keeps its top */
  const keep = (bs: Box[], lo: number, hi: number): [number, number] => {
    for (const b of bs) {
      const top = b.top - HEADER - 8;
      hi = Math.min(hi, top);
      lo = Math.max(lo, Math.min(top, b.bottom - ih + 8));
    }
    return [lo, hi];
  };
  let [lo, hi] = keep(hard, pageLo, pageHi);
  if (lo > hi) lo = hi = Math.min(Math.max(want, pageLo), pageHi);
  const [hardLo, hardHi] = [lo, hi];
  const [sl, sh] = keep(soft, lo, hi);
  if (sl <= sh) [lo, hi] = [sl, sh];
  /* the nearest place to `from` (moving down past what's cut first, then up) where the header's edge cuts none of bs */
  const clear = (bs: Box[], a: number, z: number, nearest: boolean, from = want): number | null => {
    const x = Math.round(Math.min(Math.max(from, a), z));
    const cut = (v: number) => bs.find((g) => g.top - HEADER + 0.5 < v && v < g.bottom - HEADER - 0.5);
    let g: Box | undefined;
    let d = x;
    for (let i = 0; i < 40 && (g = cut(d)); i++) d = Math.ceil(g.bottom - HEADER);
    let u = x;
    for (let i = 0; i < 40 && (g = cut(u)); i++) u = Math.floor(g.top - HEADER);
    const okD = d <= z;
    const okU = u >= a;
    if (okD && okU) return nearest && x - u < d - x ? u : d;
    return okD ? d : okU ? u : null;
  };
  const bands = textBands(root);
  /* the step card is one block: the edge lands above it, below it, or in the gap between its step label and its
     task line, never inside it (6 px above Next, say). That comes before keeping the soft boxes on screen; if
     there's no such place, the edge only keeps off text, as everywhere else. When the soft boxes can't all be on
     screen, the search starts from as close to them as the hard boxes allow (the thank-you's first line, say),
     rather than giving them up. */
  const card = cardBlocks(root);
  const all = card.length ? [...bands, ...card] : null;
  const toward = sl <= sh ? want : Math.min(sl, hardHi);
  return (all && (clear(all, lo, hi, true) ?? clear(all, hardLo, hardHi, true, toward))) ?? clear(bands, lo, hi, false) ?? Math.round(Math.min(Math.max(want, lo), hi));
}
/* the step card (phones) as two solid blocks: from 10 px above its top to its step label's last line (the header never
   sits flush on the card), and from its task line's first line to its bottom (the gap between the two is the one
   place inside it the header's edge may land) */
function cardBlocks(root: Element | null): Box[] {
  const card = root?.querySelector("[data-stepbar]");
  const label = card?.querySelector("[data-steplabel]");
  const task = card?.querySelector("[data-steptask]");
  if (!card || !label || !task) return [];
  const lines = (el: Element) => {
    const rg = document.createRange();
    rg.selectNodeContents(el);
    const rs = [...rg.getClientRects()].filter((q) => q.width > 1 && q.height > 1);
    const lift = liftOf(el);
    return rs.length ? { top: Math.min(...rs.map((q) => q.top)) - lift, bottom: Math.max(...rs.map((q) => q.bottom)) - lift } : null;
  };
  const r = card.getBoundingClientRect();
  const cl = liftOf(card);
  const c = { top: r.top - cl, bottom: r.bottom - cl, height: r.height };
  const l = lines(label);
  const t = lines(task);
  if (!l || !t || c.height < 2) return [];
  return [
    { top: c.top - CARD_AIR, bottom: l.bottom },
    { top: Math.max(l.bottom, t.top - 2), bottom: c.bottom },
  ];
}
/* where a box will rest once the entrances it's part of have played out: the translates on it and on everything
   around it (the checkout rises from the bottom, a new screen enters 14 px low, a message 12 px low) */
const resting = (el: Element | null | undefined): Box | undefined => {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  const lift = liftOf(el);
  return { top: r.top - lift, bottom: r.bottom - lift };
};

/* the small viewport height (browser bars shown): steady while Safari's bars come and go */
const svh = () => {
  const d = document.createElement("div");
  d.style.cssText = "position:fixed;top:0;left:0;width:1px;height:100svh;visibility:hidden;pointer-events:none";
  document.body.appendChild(d);
  const h = d.offsetHeight || window.innerHeight;
  d.remove();
  return h;
};

const AMOUNT = 6200;
const THANDI = 1850;
const VANWYK = 12400; // owed: 20,450 -> 14,250 when the invoice is paid; each Mark paid takes that row off too, down to R0

type Step = 1 | 2 | 3 | 4 | 5;
type K = 1 | 2 | 3 | 4;
type Msg = "reminder" | "receipt";
/* the owner's other unpaid invoices, each with its own Mark paid: Thandi M. (0531) and Van Wyk Farms (0524) */
type Mk = "0531" | "0524";
const WHO: Record<Mk, string> = { "0531": "Thandi M.", "0524": "Van Wyk Farms" };
const OWES: Record<Mk, number> = { "0531": THANDI, "0524": VANWYK };
const owedFor = (moved: boolean, marked: Mk[]) => (moved ? 0 : AMOUNT) + (Object.keys(OWES) as Mk[]).reduce((t, id) => t + (marked.includes(id) ? 0 : OWES[id]), 0);
/* banner: "Now you're the owner" in the step text; armed: the row is ready to tap (a beat after it lands); opened: the detail was seen;
   marked: the rows the owner marked paid, in the order they were marked */
type S = { step: Step; msgs: Msg[]; sheet: boolean; paid: boolean; owner: boolean; moved: boolean; armed: boolean; banner: boolean; detail: boolean; opened: boolean; marked: Mk[] };
type Target = "payInvoice" | "pay" | "done" | "row";
type TapState = { k: Target; down: boolean } | null;

const START: S = { step: 1, msgs: [], sheet: false, paid: false, owner: false, moved: false, armed: false, banner: false, detail: false, opened: false, marked: [] };
/* where each chapter starts when you jump to it (or swipe back to it) */
const AT: Record<Step, S> = {
  1: { ...START, msgs: ["reminder"] },
  2: { ...START, step: 2, msgs: ["reminder"], sheet: true },
  3: { ...START, step: 3, msgs: ["reminder"], sheet: true, paid: true },
  4: { ...START, step: 4, msgs: ["reminder", "receipt"], paid: true, owner: true, banner: true },
  5: { ...START, step: 5, msgs: ["reminder", "receipt"], paid: true, owner: true, moved: true, armed: true, opened: true },
};

type Copy = { tab: string; task: string; doneText: string; why: string; target: Target };
/* what a Mark paid did: step 4's line under the phone, and (phones) the step card for a moment, where it's seen */
const MARKED_LINE = "Marked paid. Their reminders stop\u00a0too.";
/* how long a phone's step card says MARKED_LINE before it gives the next task back: long enough to read, short
   enough that the next thing to do is never far off */
const MARK_NOTE = 1500;
/* keeps the last two words of a line together, so no line ends on one lonely word */
const nb = (t: string) => t.replace(/ (\S+)$/, "\u00a0$1");
const glue = (c: Copy): Copy => ({ ...c, task: nb(c.task), doneText: nb(c.doneText), why: nb(c.why) });
/* a "\n" in a line is a break on wide screens and a space on phones; [[...]] marks words a phone under 360 px leaves out */
const flat = (t: string) => t.replace(/\n/g, " ").replace(/\[\[|\]\]/g, "");
/* one span (only when there's something to leave out): the task line is a flex column, where each bare text node
   would be a line of its own */
const narrow = (t: string) =>
  t.includes("[[") ? <span>{t.split(/\[\[|\]\]/).map((part, i) => (i % 2 ? <span key={i} className="max-[359px]:hidden">{part}</span> : part))}</span> : t;
const copy = (n: string, banner: boolean, sheet: boolean, marked = false): Record<K, Copy> => {
  const C: Record<K, Copy> = {
    1: {
      tab: "Reminder",
      /* [[...]]: left out on phones under 360 px, where it would take the step card to three lines */
      task: "This [[WhatsApp ]]went out by itself. Tap Pay invoice, as your customer would.",
      doneText: "The checkout opened.",
      /* "every week until they pay" is the intro's line, and the earlier weeks' reminders show it in the thread */
      why: "No awkward calls, and nothing for you to remember.",
      target: "payInvoice",
    },
    2: {
      tab: "Payment",
      task: "Tap Pay R6,200.",
      doneText: "Paid, straight from the message.",
      why: "Your customer doesn't have to look for your bank details or ask how much they owe.",
      target: "pay",
    },
    3: {
      tab: "Thank-you",
      task: "Tap Done to see the WhatsApp they get.",
      doneText: "The thank-you went out by itself, straight after they paid.",
      why: sheet ? "They can pay the moment they read it, instead of saying 'I'll do it later'." : "Your customer knows the money went through, without having to ask.",
      target: "done",
    },
    4: {
      tab: "Your invoices",
      /* after a Mark paid (its note gone, MARK_NOTE) the task comes back, shorter: the ring is still on her row */
      task: banner ? "Now you're the owner.\nThis is your phone." : marked ? `Now tap ${n}'s invoice.` : `Tap ${n}'s invoice to see what happened.`,
      doneText: "Paid, thanked, reminders stopped.\nNobody had to chase.",
      /* one instruction at a time: the step text says what to tap, this line only explains */
      why: marked ? MARKED_LINE : "Paid online? It moves to Paid by itself. Paid cash or straight into your bank? Tap Mark paid.",
      target: "row",
    },
  };
  return { 1: glue(C[1]), 2: glue(C[2]), 3: glue(C[3]), 4: glue(C[4]) };
};

/* is step k done in this state; the task line this state shows (empty on the closing card) */
const doneIn = (st: S, k: K) => (k === 1 ? st.sheet || st.step > 1 : k === 2 ? st.paid : k === 3 ? st.paid && st.msgs.includes("receipt") : st.opened);
const lineOf = (st: S, n: string) => {
  if (st.step === 5) return "";
  const k = st.step as K;
  const c = copy(n, st.banner, st.sheet)[k];
  return flat(doneIn(st, k) ? c.doneText : c.task);
};

/* ------------------------------------------------------------------ icons (all 24 px or smaller) */
const Ext = () => (
  <svg viewBox="0 0 16 16" className="w-[13px] h-[13px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" />
  </svg>
);
const Lock = () => (
  <svg viewBox="0 0 16 16" className="w-3 h-3" fill="currentColor" aria-hidden>
    <path d="M4.5 7V5.2a3.5 3.5 0 0 1 7 0V7h.5a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.6 0h3.8V5.2a1.9 1.9 0 0 0-3.8 0z" />
  </svg>
);
const Said = () => (
  <svg viewBox="0 0 16 16" className="w-[14px] h-[14px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
    <path d="M2.5 4.2c0-1 .8-1.7 1.7-1.7h7.6c1 0 1.7.8 1.7 1.7v5.1c0 1-.8 1.7-1.7 1.7H7l-3 2.5V11h0c-.9 0-1.5-.8-1.5-1.7z" />
  </svg>
);
const Tick = ({ className = "w-[14px] h-[14px]" }: { className?: string }) => (
  <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 8.5l3 3 7-7.5" />
  </svg>
);
const ArrowR = () => (
  <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" fill="none" aria-hidden>
    <path d="M3 10h13m0 0l-5-5m5 5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const WaGlyph = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="currentColor" aria-hidden>
    <path d="M12 2.2a9.8 9.8 0 0 0-8.5 14.7L2.2 21.8l5-1.3A9.8 9.8 0 1 0 12 2.2zm0 1.8a8 8 0 1 1-4.1 14.9l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 0 1 12 4z" />
    <path d="M9 7.3c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.2 5 4.4 2.5 1 3 .8 3.5.7.5 0 1.7-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.4l-2-1c-.3-.1-.5-.2-.7.1l-.9 1.2c-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.5.3-.5c.1-.2 0-.4 0-.5z" />
  </svg>
);
/* WhatsApp's own default picture for a business with no photo: a grey circle with a white shopfront.
   It is what a real business without a logo shows, and it fits any ?b= name. */
const BizAvatar = () => (
  <span aria-hidden className="w-[34px] h-[34px] shrink-0 rounded-full bg-[#DFE5E7] flex items-center justify-center">
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#FFFFFF">
      <path d="M3 4h18v4.9a2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0 2.25 2.25 0 0 1-4.5 0z" />
      <path fillRule="evenodd" d="M4.5 12.3h15V20h-15zm5.6 2.3h3.8V20h-3.8z" />
    </svg>
  </span>
);
const VideoIcon = () => (
  <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden>
    <rect x="2.5" y="6" width="13" height="12" rx="2.6" />
    <path d="M15.5 10.4 21 7.2v9.6l-5.5-3.2z" />
  </svg>
);
const PhoneIcon = () => (
  <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden>
    <path d="M7.2 3.5 9.4 7.8c.3.6.1 1.3-.4 1.7L7.6 10.6a11.6 11.6 0 0 0 5.8 5.8l1.1-1.4c.4-.5 1.1-.7 1.7-.4l4.3 2.2c.6.3.9 1 .7 1.6l-.6 1.8c-.3.9-1.2 1.4-2.1 1.3C10.6 20.8 3.2 13.4 2.5 5.5c-.1-.9.4-1.8 1.3-2.1l1.8-.6c.6-.2 1.3.1 1.6.7z" />
  </svg>
);
const Battery = () => (
  <svg viewBox="0 0 25 12" className="w-[22px] h-[11px]" fill="none" aria-hidden>
    <rect x="0.5" y="0.5" width="21" height="11" rx="3" stroke="currentColor" opacity="0.4" />
    <rect x="2" y="2" width="15" height="8" rx="1.6" fill="currentColor" />
    <path d="M23 4v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2z" fill="currentColor" opacity="0.45" />
  </svg>
);

/* ------------------------------------------------------------------ the tap target: one 2 px ink ring + fingertip */
/* the Show me fingertip: 40 px, a light ink fill with a white edge, landing on the centre of the target */
function Tip({ show, down, dark }: { show: boolean; down: boolean; dark: boolean }) {
  return (
    <motion.span
      aria-hidden
      initial={false}
      animate={show ? { opacity: 1, scale: down ? 0.84 : 1, y: 0 } : { opacity: 0, scale: 1.15, y: 10 }}
      transition={{ type: "spring", stiffness: 520, damping: 32 }}
      className={`pointer-events-none absolute z-40 w-[40px] h-[40px] -ml-[20px] -mt-[20px] rounded-full border-2 shadow-[0_2px_6px_rgba(16,24,40,0.25)] ${dark ? "bg-[rgba(255,255,255,0.24)] border-white" : "bg-[rgba(16,24,40,0.18)] border-white/90"}`}
    >
      {down && (
        <motion.span initial={{ scale: 0.6, opacity: 0.7 }} animate={{ scale: 2.2, opacity: 0 }} transition={{ duration: 0.6, ease: EASE }} className="absolute inset-0 rounded-full border-2 border-white/80" />
      )}
    </motion.span>
  );
}
/* the guide ring (what to tap next) is its own layer over the target, so nothing next to it can paint over it. It is
   never a focus ring: keyboard focus anywhere on the page is the browser's own ring, the one focus style. When the
   target itself has keyboard focus the guide ring steps aside at once (one ring on it, not two, in every frame). From
   one target to the next it fades out in 200 ms. */
const Ring = ({ on, className }: { on: boolean; className: string }) => (
  <span aria-hidden className={`pointer-events-none absolute z-10 border-2 transition-colors duration-200 group-has-[:focus-visible]/tap:border-transparent group-has-[:focus-visible]/tap:transition-none ${className} ${on ? "border-[#101828]" : "border-transparent"}`} />
);

/* at: where the fingertip lands, the target's centre unless a button's words would be under it */
function Finger({ id, tap, dark = false, at = "left-1/2" }: { id: Target; tap: TapState; dark?: boolean; at?: string }) {
  const on = tap?.k === id;
  return (
    <span className={`pointer-events-none absolute z-20 w-0 h-0 top-1/2 ${at}`}>
      <Tip show={on} down={!!tap?.down && on} dark={dark} />
    </span>
  );
}

const pressed = (tap: TapState, id: Target) => tap?.k === id && tap.down;
function Tap({ id, hl, tap, children, className = "", ring, dark = false, at }: { id: Target; hl: Target | null; tap: TapState; children: ReactNode; className?: string; ring?: string; dark?: boolean; at?: string }) {
  return (
    <div data-tap={id} className={`group/tap relative transition-transform duration-150 ease-out ${pressed(tap, id) ? "scale-[0.98]" : ""} ${className}`}>
      {children}
      {ring && <Ring on={hl === id} className={ring} />}
      <Finger id={id} tap={tap} dark={dark} at={at} />
    </div>
  );
}

/* ------------------------------------------------------------------ the customer's chat */
function Bubble({ children, time, reduce, delay = 0, tail = false, footer, receipt = false }: { children: ReactNode; time: string; reduce: boolean; delay?: number; tail?: boolean; footer?: ReactNode; receipt?: boolean }) {
  return (
    <motion.div
      data-bubble
      data-receipt={receipt || undefined}
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ ...LAND, delay }}
      style={{ transformOrigin: "0% 100%" }}
      className={`relative self-start ml-[7px] w-[90%] max-w-[300px] rounded-[10px] ${tail ? "rounded-tl-none" : ""} bg-white shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]`}
    >
      {tail && (
        <svg viewBox="0 0 8 13" className="absolute -left-[7px] top-0 w-2 h-[13px] text-white" fill="currentColor" aria-hidden>
          <path d="M8 0v10.5L.7 2.4C-.1 1.5.5 0 1.8 0z" />
        </svg>
      )}
      {/* the time sits at the end of the last line when it fits there, the way WhatsApp does it (a spacer keeps room for it) */}
      <p data-text className="relative px-2.5 pt-1.5 pb-[7px] text-[14px] leading-[1.36] text-[#111B21] [overflow-wrap:anywhere] [text-wrap:pretty]">
        {children}
        <span aria-hidden className="inline-block w-[42px]" />
        <span className="absolute right-2.5 bottom-[5px] text-[11px] leading-4 text-[#54656F] tabular-nums">{time}</span>
      </p>
      {footer}
    </motion.div>
  );
}

/* the date chip WhatsApp puts over each day's messages: in the thread only, never pinned over it (round 10's pinned
   chip sat on message text) */
/* today: "Today" leaves a phone screen that is only as tall as its messages (data-tight on the screen, see TIGHT):
   no earlier weeks show above it there, and the 28 px it takes would push Pay invoice down */
const DayChip = ({ children, today = false }: { children: ReactNode; today?: boolean }) => (
  <span data-chip data-today={today || undefined} className={`self-center h-[22px] ${today ? "[[data-tight]_&]:hidden" : ""} inline-flex items-center rounded-[7px] bg-white px-2.5 text-[11.5px] font-medium text-[#54656F] shadow-[0_1px_0.5px_rgba(11,20,26,0.1)]`}>{children}</span>
);
/* the reminder's button, attached to the bubble: a 1 px divider on top, the bubble's radius only at the bottom */
const PAY_BTN = "relative w-full h-11 border-t border-[#E9EDEF] flex items-center justify-center gap-1.5 text-[14.5px] font-medium text-[#027EB5] rounded-b-[10px]";

/* ---------------- the chat's thread, parked: where its top edge (just under the chat header) cuts it.
   The thread sits on the bottom, as WhatsApp opens a chat, so the top edge cuts whatever is there. Two things move
   to change that: the earlier weeks (o px higher: a wider gap above "Today"; they're only there for the story) and
   the whole thread (lift px higher, or lower when negative: the room under the newest message). The cheapest place
   wins where:
   - a date chip is 12 px or more under the edge, or wholly above it;
   - the edge cuts no line of text (a bubble's lines, the Pay invoice words): it lands between bubbles, in a bubble's
     padding, or between two lines.
   If no place cuts no text, the chips still keep their rule and a 16 px fade in the chat's colour softens the cut.
   A chip that can't keep it (a held 3b screen) is hidden. On a phone the screen never changes height for this, and at
   step 1 only the earlier weeks move, so Pay invoice stays exactly where the page put it: the whole thread moves only
   on a screen it overflows (the held 3b screen). */
const CHIP_AIR = 12;
const BASE_GAP = 6; // the gap above "Today"
/* a phone screen as tall as its messages (the first-screen fill doesn't reach that far) is "tight": "Today" leaves it.
   Worked out with "Today" counted in, so leaving doesn't flip it back. Set before the first paint (FILL_JS) and kept by
   the chat (park) at step 1 only: the pay sheet and the thank-you (3b holds the screen at step 1's height) keep step
   1's answer. */
const tight = (fill: HTMLElement, view: HTMLElement, stack: HTMLElement, lift: number) => {
  const m = fill.firstElementChild as HTMLElement | null;
  const today = view.querySelector<HTMLElement>("[data-today]");
  if (!m || !today) return false;
  const hidden = !today.offsetParent;
  const chip = hidden ? 22 + (parseFloat(getComputedStyle(today.parentElement!).rowGap) || 0) : 0;
  const natural = m.offsetHeight - view.offsetHeight + stack.offsetHeight - lift + chip;
  /* no fill (a tablet, 768 px and wider): nothing to make room for */
  const min = parseFloat(getComputedStyle(m).minHeight) || 0;
  return min > 0 && natural > min + 0.5;
};
/* an earlier week's reminder never shows its words without its date: the same reminder twice, one undated, reads as a
   glitch or spam. At step 1 (first: no sheet yet) the earlier weeks park so each one's date chip is in view (CHIP_AIR
   under the edge) or its words are all above the edge (only its Pay invoice row shows). Where no place does that (a
   tall phone: an earlier reminder fits whole, its date doesn't, and hiding its words would take more than O_MAX) the
   earlier weeks aren't drawn at all ("gone", on the older block): the thread starts at "Today". Kept from step 1 to
   the thank-you, as "tight" is, so nothing comes or goes in the middle; set before the first paint too (FILL_JS). */
/* how far the earlier weeks can move up: a chip's whole no-go band */
const O_MAX = 34;
type Park = { o: number; lift: number };
function parkChat(view: HTMLElement, stack: HTMLElement, older: HTMLElement | null, was: Park, fixed: boolean, first: boolean): Park & { fade: boolean; hide: Set<Element>; gone: boolean } {
  /* y from the chat's top edge, from layout alone (the bubbles' landing transforms don't count) */
  const yOf = (el: HTMLElement) => {
    let y = 0;
    let e: HTMLElement | null = el;
    while (e && e !== view) {
      y += e.offsetTop;
      e = e.offsetParent as HTMLElement | null;
    }
    return y;
  };
  /* everything as it would be with nothing moved */
  type It = { top: number; bottom: number; old: boolean; el?: Element };
  const at = (el: HTMLElement): It => {
    const old = !!older && older.contains(el);
    const y = yOf(el) + was.lift + (old ? was.o : 0);
    return { top: y, bottom: y + el.offsetHeight, old, el };
  };
  /* the earlier weeks: each one's date chip, and its reminder's words (as in blocks: the time included) */
  const weeks = older
    ? [...older.children].flatMap((g) => {
        const c = g.querySelector<HTMLElement>("[data-chip]");
        const t = g.querySelector<HTMLElement>("[data-text]");
        if (!c || !t) return [];
        const w = at(t);
        return [{ chip: at(c), words: { ...w, top: w.top + (parseFloat(getComputedStyle(t).paddingTop) || 0), bottom: w.bottom - 5 } }];
      })
    : [];
  /* the room the thread has over its messages (< 0: more thread than screen, the 3b hold). On a phone the thread
     only lifts into a screen it overflows (3b): at step 1 Pay invoice stays exactly where the page put it, and the
     earlier weeks alone move (up to 34 px: a chip's whole no-go band) */
  const room = view.clientHeight - (stack.offsetHeight - was.lift - (fixed ? was.o : 0));
  let lo = -6;
  let hi = 12;
  if (!fixed && room > -1) lo = hi = 0;
  else if (!fixed) lo = Math.max(lo, Math.ceil(room));
  const y = (it: It, o: number, l: number) => it.top - l - (it.old ? o : 0);
  const dated = (o: number, l: number) => weeks.every((w) => y(w.chip, o, l) >= CHIP_AIR || y(w.words, o, l) + (w.words.bottom - w.words.top) <= 0.5);
  /* gone: phones only (the wide screen's thread always has a dated place) */
  let gone = !fixed && !!older && older.hasAttribute("data-gone");
  if (first && weeks.length && !fixed) {
    gone = true;
    for (let l = lo; l <= hi && gone; l++) for (let o = 0; o <= O_MAX && gone; o++) if (dated(o, l)) gone = false;
  }
  /* gone, the earlier weeks count for nothing */
  const live = (el: HTMLElement) => !(gone && older?.contains(el));
  const chips = [...view.querySelectorAll<HTMLElement>("[data-chip]")].filter((c) => c.offsetParent && live(c)).map(at);
  /* a bubble's shadow reaches 2 px under it */
  const bubbles = [...view.querySelectorAll<HTMLElement>("[data-bubble]")].filter(live).map(at).map((x) => ({ ...x, bottom: x.bottom + 2 }));
  const lines: It[] = [];
  const blocks: It[] = [];
  view.querySelectorAll<HTMLElement>("[data-text]").forEach((p) => {
    if (!live(p)) return;
    const b = at(p);
    const cs = getComputedStyle(p);
    const pt = parseFloat(cs.paddingTop) || 0;
    const pb = parseFloat(cs.paddingBottom) || 0;
    const lh = parseFloat(cs.lineHeight) || 19;
    const n = Math.max(1, Math.round((b.bottom - b.top - pt - pb) / lh));
    for (let k = 0; k < n; k++) lines.push({ top: b.top + pt + k * lh, bottom: k === n - 1 ? Math.max(b.top + pt + n * lh, b.bottom - 5) : b.top + pt + (k + 1) * lh, old: b.old });
    blocks.push({ top: b.top + pt, bottom: b.bottom - 5, old: b.old });
  });
  /* the button's words, centred in its 44 px */
  view.querySelectorAll<HTMLElement>("[data-btn]").forEach((x) => {
    if (!live(x)) return;
    const b = at(x);
    lines.push({ top: b.top + 12, bottom: b.bottom - 12, old: b.old });
  });
  /* best first: (at step 1) every earlier reminder dated, then chips clear and no text cut, then chips clear, then the
     rest; then the cheapest */
  const rank = (c: { text: boolean; chips: boolean; dated: boolean }) => (c.dated ? 0 : 4) + (c.chips ? 0 : 2) + (c.text ? 0 : 1);
  const chipOk = (c: It, o: number, l: number) => {
    const t = y(c, o, l);
    return t + (c.bottom - c.top) <= 0.5 || t >= CHIP_AIR;
  };
  let best: { o: number; l: number; cost: number; text: boolean; chips: boolean; dated: boolean } | null = null;
  for (let l = lo; l <= hi; l++) {
    for (let o = 0; o <= O_MAX; o++) {
      const chipsOk = chips.every((c) => chipOk(c, o, l));
      const textOk = lines.every((t) => {
        const a = y(t, o, l);
        return a >= -1 || a + (t.bottom - t.top) <= 1;
      });
      /* the edge inside a bubble, or between two of its lines, costs a little; a sliver of a bubble (under 16 px
         showing) looks like a glitch, so it costs more than moving the earlier weeks up 20 px to hide it */
      let cut = 0;
      bubbles.forEach((b) => {
        const a = y(b, o, l);
        const show = a + (b.bottom - b.top);
        if (a < 0 && show > 0) cut += show < 16 ? 24 : 3;
      });
      blocks.forEach((b) => {
        const a = y(b, o, l);
        if (a < 0 && a + (b.bottom - b.top) > 0) cut += 3;
      });
      const cost = o + Math.max(0, o - 14) + 1.5 * Math.abs(l) + cut;
      const cand = { o, l, cost, text: textOk, chips: chipsOk, dated: !first || gone || dated(o, l) };
      if (!best || rank(cand) < rank(best) || (rank(cand) === rank(best) && cost < best.cost)) best = cand;
    }
  }
  const b = best ?? { o: 0, l: 0, text: true, chips: true, dated: true };
  const hide = new Set<Element>();
  chips.forEach((c) => {
    if (!chipOk(c, b.o, b.l) && c.el) hide.add(c.el);
  });
  return { o: b.o, lift: b.l, fade: !b.text, hide, gone };
}

function ChatScreen({ b, n, s, hl, tap, reduce, safe, fixed, intro, onPayInvoice }: { b: string; n: string; s: S; hl: Target | null; tap: TapState; reduce: boolean; safe: boolean; fixed: boolean; intro: boolean; onPayInvoice: () => void }) {
  const dates = useContext(DatesCtx);
  /* the thread is cut at the top, the way WhatsApp opens a chat: the newest message always sits on the bottom (the
     thank-you at 3b too), and the earlier weeks' reminders, each under its date, run up under the chat header
     ("every week"). On phones they hang above today's messages and add nothing to the phone's height: they show only
     where the screen has room for them, and never without their date (parkChat, "gone"). */
  const text = (
    <>
      Hi {n}, a friendly reminder from {b}: invoice 0527 for R6,200 is still unpaid. Pay securely with the button below. Already paid? Please ignore{"\u00a0"}this.
    </>
  );
  /* the inner ring sits inside the button (3 px in), so it never pokes past the bubble */
  const ringOn = hl === "payInvoice";

  /* parked (parkChat) in the frame anything in the thread changes size, and whenever the screen does: written to the
     elements straight away, so no frame shows it unparked */
  const viewRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const olderRef = useRef<HTMLDivElement>(null);
  const nowRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLSpanElement>(null);
  const parked = useRef<Park>({ o: 0, lift: 0 });
  const park = useCallback(() => {
    const view = viewRef.current;
    const stack = stackRef.current;
    const older = olderRef.current;
    if (!view || !stack) return;
    const fill = fixed ? null : view.closest<HTMLElement>("[data-fill]");
    if (fill && s.step === 1 && !s.sheet) {
      const t = tight(fill, view, stack, parked.current.lift);
      if (t !== fill.hasAttribute("data-tight")) fill.toggleAttribute("data-tight", t);
    }
    const p = parkChat(view, stack, older, parked.current, fixed, s.step === 1 && !s.sheet);
    parked.current = { o: p.o, lift: p.lift };
    if (older && p.gone !== older.hasAttribute("data-gone")) older.toggleAttribute("data-gone", p.gone);
    stack.style.paddingBottom = `calc(0.625rem + ${p.lift}px)`;
    /* in the thread on a tall screen; on a phone hung above "Today" (the stack's top padding is CHIP_AIR: Today's chip
       12 px under the edge on a screen sized to its messages). Both are written, so a layout change leaves nothing
       stale. */
    if (older) {
      older.style.marginBottom = fixed ? `${BASE_GAP + p.o}px` : "";
      older.style.bottom = fixed ? "" : `calc(100% - ${CHIP_AIR - BASE_GAP}px + ${p.o}px)`;
    }
    view.querySelectorAll<HTMLElement>("[data-chip]").forEach((c) => {
      c.style.visibility = p.hide.has(c) ? "hidden" : "";
    });
    if (fadeRef.current) fadeRef.current.style.opacity = p.fade ? "1" : "0";
  }, [fixed, s.step, s.sheet]);
  useLayoutEffect(park);
  useEffect(() => {
    const ro = new ResizeObserver(() => park());
    [viewRef.current, nowRef.current, olderRef.current].forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [park]);

  return (
    <div className="h-full flex flex-col">
      <div className="shrink-0 flex items-center gap-2.5 px-3 h-[44px] bg-[#F6F6F6] border-b border-black/[0.07]">
        <svg viewBox="0 0 10 18" className="w-[9px] h-[16px] shrink-0 text-[#111B21] opacity-40" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8.5 1.5 1.5 9l7 7.5" /></svg>
        <BizAvatar />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-[#111B21] truncate leading-tight">{b}</span>
          <span className="block text-[12px] text-[#54656F] leading-tight mt-0.5 truncate">Business account</span>
        </span>
        {/* below 360 px only the call icon, so the business name keeps its room */}
        <span aria-hidden className="shrink-0 flex items-center gap-[18px] max-[359px]:gap-3 pr-1 text-[#111B21]/72">
          <span className="flex max-[359px]:hidden"><VideoIcon /></span>
          <PhoneIcon />
        </span>
      </div>

      {/* parked by `park` (above): the stack's bottom padding, the earlier weeks' bottom (or margin), the fade. A clip,
          not a scroll box (overflow: clip where the browser has it): no drag, wheel, key or focus can scroll the thread,
          so on a tall phone, where the earlier weeks are hidden, a drag on the chat moves the page, never the thread */}
      <div ref={viewRef} data-chat className="relative flex-1 min-h-0 bg-[#EFEAE2] overflow-hidden supports-[overflow:clip]:overflow-clip flex flex-col justify-end">
        {/* transition-none: under reduced motion the site gives every element a 0.01 ms transition (globals.css), which
            would leave the parked values a frame behind what parkChat reads */}
        <div ref={stackRef} className="relative shrink-0 flex flex-col px-2.5 pt-[12px] pb-2.5 transition-none">
          <div ref={olderRef} data-older aria-hidden suppressHydrationWarning className={`flex flex-col gap-1.5 transition-none data-[gone]:invisible ${fixed ? "mb-[6px]" : "absolute inset-x-2.5 bottom-[calc(100%-6px)]"}`}>
            {[dates.wk2, dates.wk1].map((d) => (
              <div key={d} className="flex flex-col gap-1.5 pt-1">
                <DayChip>{d}</DayChip>
                <Bubble time="09:00" reduce tail footer={<div data-btn className={PAY_BTN}><Ext />Pay invoice</div>}>{text}</Bubble>
              </div>
            ))}
          </div>
          <div ref={nowRef} className="flex flex-col gap-1.5">
            <DayChip today>Today</DayChip>
            {s.msgs.includes("reminder") && (
              <Bubble
                time="09:00"
                reduce={reduce}
                delay={intro ? 0.7 : 0}
                tail
                footer={
                  <Tap id="payInvoice" hl={hl} tap={tap}>
                    {/* the guide ring sits inside the button (3 px in); keyboard focus is the page's one focus ring, and
                        the guide ring steps aside for it */}
                    <button
                      data-btn
                      type="button"
                      onClick={onPayInvoice}
                      className={`${PAY_BTN} cursor-pointer focus-visible:after:border-transparent after:pointer-events-none after:absolute after:inset-[3px] after:rounded-[4px_4px_9px_9px] after:border-2 after:transition-colors after:duration-200 after:content-[''] ${ringOn ? "after:border-[#101828]" : "after:border-transparent"}`}
                    >
                      <Ext />
                      Pay invoice
                    </button>
                  </Tap>
                }
              >
                {text}
              </Bubble>
            )}
            {s.msgs.includes("receipt") && (
              <Bubble time="09:04" reduce={reduce} receipt>
                Payment received, thank you. Invoice 0527 from {b} is paid in{"\u00a0"}full.
              </Bubble>
            )}
          </div>
        </div>
        {/* only when the edge can't help cutting a line (parkChat): 16 px of the chat's own colour under the header */}
        <span ref={fadeRef} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-[16px] bg-gradient-to-b from-[#EFEAE2] to-[#EFEAE2]/0 opacity-0" />
      </div>

      {/* the typing bar: shown for realism, not part of the demo, so it's dimmed */}
      <div aria-hidden className={`shrink-0 bg-[#F6F6F6] border-t border-black/[0.07] ${safe ? "pb-[34px]" : ""}`}>
        <div className="h-[50px] px-2.5 flex items-center gap-2.5 text-[#54656F]">
          <svg viewBox="0 0 20 20" className="w-5 h-5 shrink-0 opacity-50" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M10 4v12M4 10h12" /></svg>
          <span className="flex-1 h-[34px] rounded-[17px] bg-white border border-black/[0.08] px-3 flex items-center text-[14px] text-[#54656F]/60">Message</span>
          <svg viewBox="0 0 20 20" className="w-5 h-5 shrink-0 opacity-50" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M2.5 6.5a1.5 1.5 0 0 1 1.5-1.5h2l1.3-2h5.4l1.3 2h2a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 15z" /><circle cx="10" cy="10.5" r="3.2" /></svg>
          <svg viewBox="0 0 20 20" className="w-5 h-5 shrink-0 opacity-50" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><rect x="7" y="2.5" width="6" height="10" rx="3" /><path d="M4.5 10a5.5 5.5 0 0 0 11 0M10 15.5v2.5" /></svg>
        </div>
      </div>
    </div>
  );
}

function Scrim({ reduce, onClick }: { reduce: boolean; onClick?: () => void }) {
  return (
    <motion.div
      aria-hidden
      onClick={onClick}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: 0.26 } }}
      transition={{ duration: 0.3, ease: EASE }}
      className="absolute inset-0 z-10 bg-[#101828]/[0.24]"
    />
  );
}

const Grabber = () => <span aria-hidden className="block w-9 h-[5px] rounded-full bg-[#C7C7CC]" />;

/* ------------------------------------------------------------------ the checkout: WhatsApp opens the link in its in-app browser */
function PaySheet({ b, n, s, hl, tap, reduce, safe, payRef, doneRef, onPay, onDone }: { b: string; n: string; s: S; hl: Target | null; tap: TapState; reduce: boolean; safe: boolean; payRef: RefObject<HTMLButtonElement | null>; doneRef: RefObject<HTMLButtonElement | null>; onPay: () => void; onDone: () => void }) {
  const job = useContext(JobCtx);
  const dates = useContext(DatesCtx);
  const row = "flex justify-between gap-3 py-2 border-t border-[#E4E4E8]";
  /* how they pay: a real toggle (it changes nothing else in the demo); once paid it's a plain row saying which */
  const [via, setVia] = useState<"Card" | "Instant EFT">("Card");
  return (
    <motion.div
      role="dialog"
      aria-label="Secure checkout"
      initial={reduce ? false : { y: "100%" }}
      animate={{ y: 0 }}
      exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { y: "100%", transition: { duration: 0.28, ease: "easeInOut" } }}
      transition={{ duration: 0.38, ease: EASE }}
      className="[grid-area:1/1] relative z-20 min-w-0 min-h-0 flex flex-col bg-[#F2F2F7]"
    >
      {/* the in-app browser bar: Done sits 16 px in, with a 44 px target and its ring kept inside the page */}
      <div className="shrink-0 h-14 px-4 grid grid-cols-[1fr_auto_1fr] items-center bg-[#F9F9F9] border-b border-black/[0.07]">
        <Tap id="done" hl={hl} tap={tap} className="justify-self-start -ml-2" ring="-inset-[2px] rounded-[10px]">
          <button ref={doneRef} type="button" onClick={onDone} className="h-11 min-w-11 px-2 max-[359px]:px-1.5 rounded-[8px] text-[16px] font-semibold text-[#0064D2] cursor-pointer">
            Done
          </button>
        </Tap>
        <span className="flex items-center gap-1.5 max-[359px]:gap-1 text-[13.5px] max-[359px]:text-[12.5px] font-semibold text-[#101828] whitespace-nowrap">
          <Lock />
          Secure checkout
        </span>
        <span />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 pt-3 pb-3">
        <div className="rounded-[14px] bg-white px-4 pt-3.5 pb-4">
          <p className="text-[15px] font-bold text-[#101828] leading-snug [overflow-wrap:anywhere]">{b}</p>
          <p className="text-[13px] text-[#475467] mt-0.5 [overflow-wrap:anywhere]">Invoice 0527 for {n}</p>
          <p className="mt-3 text-[32px] font-extrabold tracking-[-0.02em] text-[#101828] tabular-nums leading-none">R6,200</p>
          <p className="mt-1.5 text-[13px] text-[#475467]">{s.paid ? "Paid in full" : "Amount due"}</p>
          <div className="mt-3 text-[13.5px] leading-5">
            <div className={row}><span className="text-[#475467]">For</span><span className="text-[#101828] font-medium text-right [overflow-wrap:anywhere]">{job}</span></div>
            <div className={row}><span className="text-[#475467]">Due</span><span className="text-[#101828] font-medium">{dates.due}</span></div>
            {/* most customers here pay by EFT: two ways to pay, Card picked to start. Each half is a 24 px button with
                a taller invisible target; picking one only moves the white thumb. */}
            {s.paid ? (
              /* as tall as the toggle row it replaces (28 px), so the button under it doesn't move */
              <div className={`${row} items-center`}><span className="text-[#475467]">Paid with</span><span className="leading-[28px] text-[#101828] font-medium">{via}</span></div>
            ) : (
              <div className={`${row} items-center`}>
                <span className="text-[#475467] whitespace-nowrap">Pay with</span>
                <span role="group" aria-label="Pay with" className="inline-flex shrink-0 rounded-[8px] bg-[#EEEEF2] p-[2px] text-[12.5px] leading-[24px] font-semibold whitespace-nowrap">
                  {(["Card", "Instant EFT"] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={via === v}
                      onClick={() => setVia(v)}
                      className={`relative rounded-[6px] px-2.5 max-[359px]:px-2 cursor-pointer transition-colors duration-200 before:absolute before:inset-x-0 before:-inset-y-[9px] before:content-[''] ${via === v ? "bg-white text-[#101828] shadow-[0_1px_2px_rgba(16,24,40,0.12)]" : "text-[#475467]"}`}
                    >
                      {v}
                    </button>
                  ))}
                </span>
              </div>
            )}
          </div>
          {/* the fingertip lands right of "Pay R6,200" (the words are about 95 px wide), clear of the amount, so it stays
              readable (and inside the button on a 320 phone) */}
          <Tap id="pay" hl={hl} tap={tap} className="mt-2" ring="-inset-[3px] rounded-[15px]" dark at="left-[calc(50%+78px)]">
            <button
              ref={payRef}
              type="button"
              onClick={onPay}
              disabled={s.paid}
              className={`w-full h-[50px] rounded-[12px] font-bold text-[16px] flex items-center justify-center gap-2 transition-colors duration-300 ${s.paid ? "bg-[#EAF8E6] text-[#1D6B2B] cursor-default" : `${pressed(tap, "pay") ? "bg-[#1D2939]" : "bg-[#101828]"} text-white cursor-pointer`}`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {s.paid ? (
                  <motion.span key="paid" initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: EASE }} className="flex items-center gap-2">
                    <svg viewBox="0 0 16 16" className="w-4 h-4" fill="none" aria-hidden>
                      <motion.path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3, ease: EASE, delay: 0.08 }} />
                    </svg>
                    Paid. Thank you!
                  </motion.span>
                ) : (
                  <motion.span key="pay" exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}>
                    Pay R6,200
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </Tap>
        </div>
      </div>
      {/* the hosted checkout's own footer, 24 px above the home bar (no provider named) */}
      {safe && <p className="shrink-0 pt-2 pb-[34px] text-center text-[12px] leading-4 text-[#101828]/48">Terms · Privacy</p>}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ your phone: the owner's invoices */
function Owed({ value, reduce }: { value: number; reduce: boolean }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, r);
  useEffect(() => {
    if (reduce) { mv.set(value); return; }
    const c = animate(mv, value, { duration: 0.5, ease: EASE });
    return () => c.stop();
  }, [value, reduce, mv]);
  return <motion.span className="tabular-nums">{text}</motion.span>;
}

/* sub: the grey line under the name. On a paid row it says how it was paid ("Paid online" or "Marked paid"); that the
   reminders stopped is said once, in the section's heading, so the line stays short on a 320 phone */
type Row = { id: string; who: string; amount: number; sub: string; paid: boolean; mark?: boolean };
const BY_BUTTON = "Paid online";
const BY_HAND = "Marked paid";

const PaidChip = () => (
  <span className="mt-0.5 inline-flex items-center h-4 px-1.5 rounded-[5px] bg-[#EAF8E6] text-[#1D6B2B] text-[10.5px] leading-4 font-bold whitespace-nowrap">Paid</span>
);

/* one row in a grouped list: white, hairline between rows, the group's corners on its first and last row.
   The amount column is as tall as the name column and starts at its top, so every amount lines up with its name. */
function RowBody({ row, onMark, markLook = false }: { row: Row; onMark?: (key: boolean) => void; markLook?: boolean }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] leading-[20px] font-semibold text-[#101828] truncate">{row.who}</span>
        <span className="block text-[12px] leading-[16px] text-[#475467] truncate mt-0.5">
          {row.sub.startsWith("Invoice ") ? (
            <>
              <span className="max-[359px]:hidden">Invoice </span>
              {row.sub.slice(8)}
            </>
          ) : (
            row.sub
          )}
        </span>
      </span>
      <span className="shrink-0 min-h-[38px] flex flex-col items-end text-right">
        <span className="block text-[14.5px] leading-[20px] font-bold text-[#101828] tabular-nums">{r(row.amount)}</span>
        {row.paid ? (
          <PaidChip />
        ) : row.mark && onMark ? (
          /* the owner's own button for cash and bank transfers: a 44 px target around the words */
          <button type="button" onClick={(e) => onMark(e.detail === 0)} aria-label={`Mark ${row.who} paid`} className="relative mt-0.5 block text-[12px] leading-4 font-semibold text-[#0064D2] whitespace-nowrap cursor-pointer before:absolute before:-inset-x-3 before:-inset-y-[14px] before:content-['']">
            Mark paid
          </button>
        ) : markLook ? (
          /* Tanya's row before she pays: the words only (her row is the tap target, and she pays with the button) */
          <span aria-hidden className="mt-0.5 block text-[12px] leading-4 font-semibold text-[#0064D2] whitespace-nowrap">Mark paid</span>
        ) : null}
      </span>
    </>
  );
}
const corners = (first: boolean, last: boolean) => `${first ? "rounded-t-[12px]" : ""} ${last ? "rounded-b-[12px]" : ""}`;
/* a row's divider is its own top edge: under its focus ring it goes (it would paint over the ring's inner half) */
const Hairline = ({ show }: { show: boolean }) => (show ? <span aria-hidden className="absolute top-0 left-3.5 right-0 h-px bg-[#E4E4E8] [:focus-visible>&]:hidden" /> : null);

/* focusable: a row just marked paid, which keyboard focus follows to Paid. Its focus ring is the page's one focus
   style (the browser's own ring), never the ink guide ring, which marks the next thing to tap (Tanya's row) and stays
   there after a Mark paid. Focused, the row paints over the rows next to it, so its ring shows whole. */
function ListRow({ row, first, last, reduce, onMark, focusable = false }: { row: Row; first: boolean; last: boolean; reduce: boolean; onMark?: (key: boolean) => void; focusable?: boolean }) {
  return (
    <motion.div
      tabIndex={focusable ? -1 : undefined}
      data-row={row.id}
      layoutId={reduce ? undefined : `row-${row.id}`}
      layout={reduce ? false : "position"}
      transition={{ duration: 0.38, ease: EASE }}
      className={`relative ${row.mark ? "z-[2]" : ""} focus-visible:z-[3] mx-3 h-[56px] bg-white px-3.5 flex items-center gap-3 ${corners(first, last)}`}
    >
      <Hairline show={!first} />
      <RowBody row={row} onMark={onMark} />
    </motion.div>
  );
}

/* sq: px taken from the heading's top padding (a phone whose list is a little short for it: OwnerCap.sq) */
const SectionHead = ({ children, reduce, sq = 0 }: { children: ReactNode; reduce: boolean; sq?: number }) => (
  <motion.p data-head layout={reduce ? false : "position"} transition={{ duration: 0.38, ease: EASE }} style={sq ? { height: `calc(2.25rem - ${sq}px)`, paddingTop: `calc(0.75rem - ${sq}px)` } : undefined} className="h-9 px-5 pt-3 text-[13px] leading-[18px] font-semibold text-[#475467]">
    {children}
  </motion.p>
);

/* the home bar's zone: the bottom 34 px of every phone screen, where nothing comes to rest (the bar sits in it) */
const HOME = 34;
/* your phone on a phone: its screen's height from step 4 on (max, fixed: it never grows), the "Owed to you" row 16 px
   shorter (trim), the invoice detail's three reminders in one row (short: 600 px tall and less), and sq: when the list
   is up to 14 px short of showing everything, the px each of the Paid and Next reminders headings gives up, so the
   list fits without scrolling ("Still to pay" stays where it is under "Owed to you") */
type OwnerCap = { max: number; trim: boolean; short: boolean; sq: number };
/* how long "Still to pay" takes to fold away once nothing is owed */
const FOLD = 200;

/* your phone's list scrolls inside the phone, the way an app's list does (only the demo scrolls it; a swipe over it
   scrolls the page). From `from`, the least move that shows each kept row whole, 16 px clear of the home bar's zone and
   8 px under the list's top (the first row wins if they can't all be), then the last card (who gets the next
   reminders) whole, END_AIR clear of that zone, when it's already partly in view and that keeps them. The list's top edge never lands on a section
   heading's words (heads: headWords; it moves up above them when that keeps the rows, else past them). h: the list's
   height; full: its content's; boxes in list px. The page predicts it too (spot4). */
/* a section heading's words (its top padding pt, then an 18 px line), from the heading's top, in list px */
const headWords = (top: number, pt: number): Box => ({ top: top + pt - 1, bottom: top + pt + 19 });
/* the last card (the next reminders) ends this far above the home bar's zone, which is HOME px of its own */
const END_AIR = 4;
function listScroll(h: number, full: number, keep: Box[], end: Box | null, heads: Box[], from: number): number {
  const max = Math.max(0, full - h);
  let lo = 0;
  let hi = max;
  keep.forEach((b, i) => {
    const l = Math.max(lo, b.bottom + 16 - h);
    const u = Math.min(hi, b.top - 8);
    if (i === 0 || l <= u) [lo, hi] = [l, Math.max(l, u)];
  });
  let to = Math.min(Math.max(from, lo), hi);
  let whole = false;
  if (end && end.top < to + h && end.bottom > to + h - END_AIR) {
    const w = Math.min(max, end.bottom + END_AIR - h);
    if (w <= hi) [to, whole] = [Math.max(to, w), true];
  }
  const head = heads.find((g) => g.top < to && to < g.bottom);
  if (head) {
    const down = head.bottom <= Math.min(hi, max) ? head.bottom : null;
    const up = head.top >= lo ? head.top : null;
    to = (whole ? (down ?? up) : (up ?? down)) ?? to;
  }
  return Math.round(Math.min(Math.max(0, to), max));
}

function OwnerScreen({ b, n, s, hl, tap, reduce, fixed, cap, keyCloseRef, onRow, onClose, onMark, reveal }: { b: string; n: string; s: S; hl: Target | null; tap: TapState; reduce: boolean; fixed: boolean; cap: OwnerCap | null; keyCloseRef: RefObject<boolean>; onRow: () => void; onClose: () => void; onMark: (id: Mk) => void; reveal: (el: HTMLElement) => void }) {
  const job = useContext(JobCtx);
  const dates = useContext(DatesCtx);
  const mine: Row = s.moved
    ? { id: "0527", who: n, amount: AMOUNT, sub: BY_BUTTON, paid: true }
    : { id: "0527", who: n, amount: AMOUNT, sub: `Invoice 0527 · ${LATE} days late`, paid: false };
  /* every other unpaid invoice has its own Mark paid (cash, bank transfer): it moves to Paid and off the next reminders */
  const other = (id: Mk, late: number): Row =>
    s.marked.includes(id)
      ? { id, who: WHO[id], amount: OWES[id], sub: BY_HAND, paid: true }
      : { id, who: WHO[id], amount: OWES[id], sub: `Invoice ${id} · ${late} days late`, paid: false, mark: true };
  const rows: Record<Mk, Row> = { "0531": other("0531", 12), "0524": other("0524", 23) };
  const before: Row = { id: "0519", who: "Kgosi Builders", amount: 3600, sub: BY_BUTTON, paid: true };
  const waiting = (["0531", "0524"] as Mk[]).filter((id) => !s.marked.includes(id)).map((id) => rows[id]);
  /* Paid, newest first under the invoice that was just paid online */
  const markedRows = [...s.marked].reverse().map((id) => rows[id]);
  const owed = owedFor(s.moved, s.marked);
  /* nothing owed: "Still to pay" folds away (FOLD; at once under reduced motion) and the list goes back to its top */
  const none = s.moved && waiting.length === 0;
  const sq = cap?.sq ?? 0;
  /* the next reminders go to everyone still owing: Tanya drops off as she moves to Paid, each row as it's marked paid */
  const nextFor = [s.moved ? "" : n, ...waiting.map((w) => w.who)].filter(Boolean).join(", ");

  /* the row last marked paid in this visit to step 4 (kept in view by the list; a fresh step 4, after Back from the
     closing card say, starts over) */
  const [acted, setActed] = useState<Mk | null>(null);
  const [movedSeen, setMovedSeen] = useState(s.moved);
  if (movedSeen !== s.moved) {
    setMovedSeen(s.moved);
    if (!s.moved) setActed(null);
  }

  const listRef = useRef<HTMLDivElement>(null);
  const mineRef = useRef<HTMLDivElement>(null);
  /* the list's own scroll (listScroll): where it's going, and the glide under way */
  const listTo = useRef(0);
  const glide = useRef<{ stop: () => void } | null>(null);
  /* nothing owed: the list goes back to its top (while "Still to pay" folds away), whatever it was keeping */
  const toTop = (ms: number) => {
    const L = listRef.current;
    listTo.current = 0;
    glide.current?.stop();
    if (!L || L.scrollTop < 1) return 0;
    if (reduce || !ms) {
      L.scrollTop = 0;
      return 0;
    }
    glide.current = animate(L.scrollTop, 0, { duration: ms / 1000, ease: EASE, onUpdate: (v) => { L.scrollTop = v; } });
    return ms;
  };
  const fitList = (keep: (HTMLElement | null | undefined)[], ms: number) => {
    const L = listRef.current;
    if (!L) return 0;
    if (none) return toTop(ms);
    const box = (el: HTMLElement): Box => ({ top: el.offsetTop, bottom: el.offsetTop + el.offsetHeight });
    const end = s.moved ? (L.lastElementChild as HTMLElement | null) : null;
    const heads = [...L.querySelectorAll<HTMLElement>("[data-head]")].map((g) => headWords(g.offsetTop, parseFloat(getComputedStyle(g).paddingTop) || 0));
    const to = listScroll(L.clientHeight, L.scrollHeight, keep.filter((el): el is HTMLElement => !!el).map(box), end && box(end), heads, listTo.current);
    listTo.current = to;
    glide.current?.stop();
    if (Math.abs(to - L.scrollTop) < 1) return 0;
    if (reduce || !ms) L.scrollTop = to;
    else glide.current = animate(L.scrollTop, to, { duration: ms / 1000, ease: EASE, onUpdate: (v) => { L.scrollTop = v; } });
    return reduce ? 0 : ms;
  };
  const rowOf = (id: string | undefined) => (id ? listRef.current?.querySelector<HTMLElement>(`[data-row="${id}"]`) : null);
  /* what the list keeps in view: Tanya's row while she's the one to tap (it wears the ring), then the row last marked
     paid */
  const kept = () => [s.moved && !s.opened ? mineRef.current : null, rowOf(acted ?? undefined)];
  /* as your phone comes on (or changes size): placed at once. As the invoice moves to Paid: with it (its 0.38 s). */
  useLayoutEffect(() => {
    fitList(kept(), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cap?.max]);
  const wasMoved = useRef(s.moved);
  useLayoutEffect(() => {
    const was = wasMoved.current;
    wasMoved.current = s.moved;
    if (s.moved && !was) fitList(kept(), 380);
    /* back to a fresh step 4 (Back from the closing card): the list starts from its top again */
    if (!s.moved && was) {
      listTo.current = 0;
      fitList([], 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.moved]);
  useEffect(() => () => glide.current?.stop(), []);

  /* the list's last 16 px fade out, so a row it cuts off reads as more list below. A row, card or heading whose
     first line would sit faint in that fade (a smudge) is left out instead, and whatever is above it stays whole and
     full strength, with the ring on it (the guide ring is inside a row; a focus ring reaches up to 3 px out of it):
     under a row the list ends 4 px into the next row's top (its divider and a 1 px edge); under a heading, a row or
     card ends 2 px into its top (only that sliver fades); a heading fades out over its top padding, above its words.
     Where the list is headed (listTo), not where a glide has got to; again once "Still to pay" has folded away. */
  const trimEnd = () => {
    const L = listRef.current;
    if (!L) return;
    const V = L.clientHeight;
    let end = V;
    let from = V;
    L.querySelectorAll<HTMLElement>("[data-row], [data-tap='row'], [data-next], [data-head]").forEach((el) => {
      const top = el.offsetTop - listTo.current;
      const head = el.hasAttribute("data-head");
      const pt = head ? parseFloat(getComputedStyle(el).paddingTop) || 0 : 0;
      const line = head ? top + pt - 1 : top + 9;
      if (line + 20 <= V - 16 || line >= V - 1) return;
      const row = !head && !!el.previousElementSibling?.matches("[data-row], [data-tap='row']");
      const e = head ? top + pt - 3 : row ? top + 4 : top + 2;
      if (e >= end) return;
      end = e;
      from = head ? Math.max(e - 12, top + 3) : row ? top + 3 : top;
    });
    const m = end < V - 0.5 ? `linear-gradient(to bottom, #000 ${Math.max(0, from)}px, transparent ${Math.max(0, end)}px)` : "";
    L.style.maskImage = m;
    L.style.webkitMaskImage = m;
  };

  /* after Mark paid the list keeps that row in view ('flow', 280 ms). From the keyboard, focus follows the row to
     Paid once it has landed, and the page brings it on screen if it isn't (reveal). A tap leaves focus alone. */
  const wasMarked = useRef(s.marked);
  const markKey = useRef(false);
  const mark = (id: Mk, key: boolean) => {
    markKey.current = key;
    setActed(id);
    onMark(id);
  };
  useLayoutEffect(() => {
    const fresh = s.marked.find((id) => !wasMarked.current.includes(id));
    wasMarked.current = s.marked;
    if (!fresh) return;
    const ms = fitList(kept(), 280);
    const key = markKey.current;
    markKey.current = false;
    if (!key) return;
    const t = setTimeout(() => {
      const el = rowOf(fresh);
      el?.focus({ preventScroll: true });
      if (el) reveal(el);
    }, Math.max(60, ms + 20));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.marked]);
  /* after every change (and after the list has scrolled, above), and again once "Still to pay" has folded away */
  useLayoutEffect(trimEnd);
  useEffect(() => {
    const t = setTimeout(trimEnd, (reduce ? 0 : FOLD) + 20);
    return () => clearTimeout(t);
  }, [none, reduce]);

  const headRef = useRef<HTMLSpanElement>(null);
  const rowBtnRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  /* Tab stays inside the open detail: Done is the one control in it. (Focus someone moved elsewhere on purpose,
     like the desktop card's Next, is left alone.) */
  useEffect(() => {
    if (!s.detail) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const dlg = closeRef.current?.closest('[role="dialog"]');
      const a = document.activeElement;
      if (!dlg || (a && a !== document.body && !dlg.contains(a))) return;
      e.preventDefault();
      closeRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s.detail]);
  /* focus into the detail as it opens, back to Tanya's row as it closes; closed from the keyboard (Escape, or Done
     pressed), the page brings the row on screen if it isn't */
  useEffect(() => {
    if (s.detail) {
      wasOpen.current = true;
      const t = setTimeout(() => headRef.current?.focus({ preventScroll: true }), 80);
      /* a phone on its side (under 500 px tall): the page can't hold the card and the whole phone, so once the sheet is
         up the page brings it on screen if it isn't */
      const t2 = setTimeout(() => {
        const d = closeRef.current?.closest<HTMLElement>('[role="dialog"]');
        if (d && window.innerHeight < 500) reveal(d);
      }, reduce ? 20 : 420);
      return () => {
        clearTimeout(t);
        clearTimeout(t2);
      };
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      const el = rowBtnRef.current;
      el?.focus({ preventScroll: true });
      if (el && keyCloseRef.current) reveal(el);
      keyCloseRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.detail]);
  const close = (key: boolean) => {
    keyCloseRef.current = key;
    onClose();
  };

  const mineRow = (first: boolean, last: boolean) => (
    <motion.div
      ref={mineRef}
      key="mine"
      data-tap="row"
      layoutId={reduce ? undefined : "row-0527"}
      layout={reduce ? false : "position"}
      transition={{ duration: 0.38, ease: EASE }}
      className={`group/tap relative z-[1] has-[:focus-visible]:z-[3] mx-3 bg-white ${corners(first, last)}`}
    >
      <Hairline show={!first} />
      <button ref={rowBtnRef} type="button" onClick={() => { if (s.moved) onRow(); }} aria-disabled={!s.moved || undefined} className={`relative w-full h-[56px] px-3.5 flex items-center gap-3 text-left cursor-pointer aria-disabled:cursor-default ${corners(first, last)} transition-transform duration-150 ease-out ${pressed(tap, "row") ? "scale-[0.98]" : ""}`}>
        <RowBody row={mine} markLook={!s.moved} />
      </button>
      {/* drawn inside the row, so the row under it can't cover it and it never sticks out of the list. It marks the next
          thing to tap, so it stays here after a Mark paid, in full and reduced motion. */}
      <Ring on={hl === "row"} className="inset-[3px] rounded-[9px]" />
      <Finger id="row" tap={tap} />
    </motion.div>
  );

  /* the timeline: the same weekday at 09:00 since the invoice fell due, then today's payment. On a phone 600 px tall
     or less the three reminders are one row, so the paid and thank-you rows come up onto the first screen at 4b. */
  type Ev = { when: ReactNode; what: string; paid: boolean; green: boolean };
  /* the merged row's date leaves out the weekday under 360 px ("2 Dec – today"), so "3 reminders sent" never ellipsises */
  const sp = dates.wk2.indexOf(" ");
  const since = WD.includes(dates.wk2.slice(0, sp)) ? (
    <>
      <span className="max-[359px]:hidden">{dates.wk2.slice(0, sp)} </span>
      {dates.wk2.slice(sp + 1)}
    </>
  ) : (
    dates.wk2
  );
  const timeline: Ev[] = [
    ...(cap?.short
      ? [{ when: <>{since} – today</>, what: "3 reminders sent", paid: false, green: false }]
      : [
          { when: `${dates.wk2}, 09:00`, what: "Reminder sent", paid: false, green: false },
          { when: `${dates.wk1}, 09:00`, what: "Reminder sent", paid: false, green: false },
          { when: "Today, 09:00", what: "Reminder sent", paid: false, green: false },
        ]),
    { when: "Today, 09:04", what: BY_BUTTON, paid: true, green: true },
    { when: "Today, 09:04", what: "Thank-you sent", paid: false, green: true },
  ];

  return (
    <div className={`relative flex flex-col bg-[#F2F2F7] text-[#101828] ${fixed ? "h-full" : ""}`} style={cap ? { height: cap.max } : undefined}>
      <div inert={s.detail} className="flex-1 min-h-0 flex flex-col">
        <div className="shrink-0 bg-white">
          <div className="h-[48px] px-10 flex flex-col items-center justify-center">
            <p className="text-[16px] font-semibold leading-tight">Invoices</p>
            <p className="max-w-full text-[11.5px] text-[#475467] leading-tight mt-0.5 truncate">{b}</p>
          </div>
          <div className={`${cap?.trim ? "h-[40px]" : "h-[56px]"} px-4 flex items-center justify-between gap-3 border-b border-[#E4E4E8]`}>
            <span className="text-[13px] text-[#475467]">Owed to you</span>
            <span className="text-[24px] font-extrabold tracking-[-0.02em] leading-none"><Owed value={owed} reduce={reduce} /></span>
          </div>
        </div>
        <LayoutGroup>
          {/* the list ends at the home bar's zone and fades out over its last 16 px, so a row it cuts off reads as more
              list below (layoutScroll: the rows' moves stay right while it scrolls) */}
          <motion.div ref={listRef} data-list layoutScroll className="relative flex-1 min-h-0 overflow-hidden mb-[34px] pb-4 [mask-image:linear-gradient(to_bottom,#000_calc(100%_-_16px),transparent)]">
            {/* nothing owed: the section folds away (FOLD, 'settle'; at once under reduced motion) and the Next reminders
                card says so. Clipped only while it folds, so a focus ring in it is never cut. */}
            <motion.div
              data-owed
              aria-hidden={none || undefined}
              initial={false}
              animate={none ? { height: 0, opacity: 0 } : { height: "auto", opacity: 1 }}
              transition={{ duration: reduce ? 0 : FOLD / 1000, ease: EASE }}
              style={{ overflow: none ? "hidden" : undefined }}
            >
              <SectionHead reduce={reduce}>Still to pay</SectionHead>
              {!s.moved && mineRow(true, waiting.length === 0)}
              {waiting.map((w, i) => <ListRow key={w.id} row={w} first={s.moved && i === 0} last={i === waiting.length - 1} reduce={reduce} onMark={(key) => mark(w.id as Mk, key)} />)}
            </motion.div>
            <SectionHead reduce={reduce} sq={sq}>Paid · reminders stopped</SectionHead>
            {s.moved && mineRow(true, false)}
            {markedRows.map((m, i) => <ListRow key={m.id} row={m} first={!s.moved && i === 0} last={false} reduce={reduce} focusable />)}
            <ListRow row={before} first={!s.moved && markedRows.length === 0} last reduce={reduce} />
            {/* the system keeps going for everyone who hasn't paid */}
            <SectionHead reduce={reduce} sq={sq}>Next reminders</SectionHead>
            <motion.div data-next layout={reduce ? false : "position"} transition={{ duration: 0.38, ease: EASE }} className="relative mx-3 h-[56px] bg-white rounded-[12px] px-3.5 flex items-center gap-3">
              <span aria-hidden className="shrink-0 text-[#667085]"><Said /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] leading-[20px] font-semibold text-[#101828]">{nextFor ? `${dates.next}, 09:00` : "None due"}</span>
                <span className="block text-[12px] leading-[16px] text-[#475467] truncate mt-0.5">{nextFor || "Nothing left to chase"}</span>
              </span>
            </motion.div>
          </motion.div>
        </LayoutGroup>
      </div>

      <AnimatePresence>
        {s.detail && <Scrim key="scrim" reduce={reduce} onClick={() => close(false)} />}
        {s.detail && (
          <motion.div
            key="detail"
            role="dialog"
            aria-modal="true"
            aria-label={`${n}, invoice 0527`}
            initial={reduce ? false : { y: "105%" }}
            animate={{ y: 0 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { y: "105%", transition: { duration: 0.28, ease: "easeInOut" } }}
            transition={{ duration: 0.38, ease: EASE }}
            className={`absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-[14px] bg-white ${cap ? "max-h-[calc(100%-48px)]" : "max-h-[calc(100%-104px)]"}`}
          >
            {/* the sheet's top: the grabber (a tap on it closes, as a swipe down would) and Done, top right, 16 px in,
                40 px tall with a 44 px target, the same blue Done as the checkout's */}
            <div className="relative shrink-0 h-[40px]">
              <span aria-hidden onClick={() => close(false)} className="absolute left-1/2 top-0 -translate-x-1/2 h-[22px] w-20 flex items-center justify-center cursor-pointer">
                <Grabber />
              </span>
              <button ref={closeRef} type="button" onClick={(e) => close(e.detail === 0)} className="absolute right-2 top-0 h-[40px] px-2 rounded-[8px] text-[16px] font-semibold text-[#0064D2] cursor-pointer before:absolute before:inset-x-0 before:top-0 before:-bottom-1 before:content-['']">
                Done
              </button>
            </div>
            {/* as tall as what's in it, from the bottom up, and never into the home bar's zone (it ends 34 px above the
                bottom); on a phone cut short (cap) it may cover the "Owed to you" row (under the scrim anyway) */}
            <div className="min-h-0 overflow-y-auto px-4 mb-[34px]">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span ref={headRef} tabIndex={-1} className="block text-[16px] font-bold truncate outline-none">{n}</span>
                  <span className="block text-[12.5px] text-[#475467] mt-0.5 [overflow-wrap:anywhere]"><span className="max-[339px]:hidden">Invoice </span>0527 · {job}</span>
                </span>
                <span className="shrink-0 text-[18px] font-extrabold tabular-nums">R6,200</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <span className="inline-flex items-center h-[22px] px-2 rounded-[6px] bg-[#EAF8E6] text-[#1D6B2B] text-[11.5px] font-bold">Paid in full</span>
                <span className="inline-flex items-center h-[22px] px-2 rounded-[6px] bg-[#F2F2F7] text-[#344054] text-[11.5px] font-semibold">Reminders stopped</span>
              </div>
              {/* one line each: what happened on the left, when on the right (28 px rows, 26 under 700 px tall); a touch
                  smaller below 360 */}
              <ol className="mt-2.5">
                {timeline.map((ev, i) => (
                  <motion.li
                    key={`${i}-${ev.what}`}
                    initial={reduce ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, ease: EASE, delay: reduce ? 0 : 0.18 + i * 0.05 }}
                    className={`${cap?.trim ? "h-[26px]" : "h-[28px]"} flex items-center gap-1.5`}
                  >
                    <span className={`shrink-0 ${ev.green ? "text-[#1D6B2B]" : "text-[#667085]"}`}>{ev.paid ? <Tick /> : <Said />}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] min-[360px]:text-[13.5px] leading-[18px] font-semibold text-[#101828]">{ev.what}</span>
                    <span className="shrink-0 text-[11.5px] min-[360px]:text-[12px] leading-4 font-medium text-[#101828]/48 tabular-nums">{ev.when}</span>
                  </motion.li>
                ))}
              </ol>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------ the screen: customer's chat or your phone */
/* fixed: the screen fills a set height (the tall phone). Otherwise it is as tall as what's on it (the phone layout). */
/* keyCloseRef: the invoice detail is closing from the keyboard (Escape, or Done pressed); reveal: bring something focus
   moved to on screen (the page's showFocus) */
type ScreenProps = { b: string; n: string; s: S; hl: Target | null; tap: TapState; reduce: boolean; safe: boolean; fixed: boolean; intro: boolean; cap?: OwnerCap | null; keyCloseRef: RefObject<boolean>; reveal: (el: HTMLElement) => void; payRef: RefObject<HTMLButtonElement | null>; doneRef: RefObject<HTMLButtonElement | null>; act: (t: Target | "close" | "mark", id?: Mk) => void };
function Screen({ b, n, s, hl, tap, reduce, safe, fixed, intro, cap = null, keyCloseRef, reveal, payRef, doneRef, act }: ScreenProps) {
  const swap = {
    initial: reduce ? false : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    exit: reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -10, transition: { duration: 0.22 } },
    transition: { duration: 0.34, ease: EASE },
  } as const;
  return (
    /* one grid row that may be shorter than what's in it: on the tall phone it's the screen's height (the chat has more
       in it than fits); on phones it's the content's, unless the screen is held shorter (3b), when the chat's thread
       is cut at the top */
    <div className={`${fixed ? "absolute inset-0" : "relative flex-1 min-h-0"} grid grid-rows-[minmax(0,1fr)]`} style={{ fontFamily: SYS }}>
      <AnimatePresence mode="wait" initial={false}>
        {s.owner ? (
          <motion.div key="owner" {...swap} data-screen="owner" className="[grid-area:1/1] relative min-w-0 min-h-0">
            <OwnerScreen b={b} n={n} s={s} hl={hl} tap={tap} reduce={reduce} fixed={fixed} cap={cap} keyCloseRef={keyCloseRef} onRow={() => act("row")} onClose={() => act("close")} onMark={(id) => act("mark", id)} reveal={reveal} />
          </motion.div>
        ) : (
          <motion.div key="chat" {...swap} className="[grid-area:1/1] relative min-w-0 min-h-0 grid grid-rows-[minmax(0,1fr)]">
            <div inert={s.sheet} className="[grid-area:1/1] min-w-0 min-h-0">
              <ChatScreen b={b} n={n} s={s} hl={hl} tap={tap} reduce={reduce} safe={safe} fixed={fixed} intro={intro} onPayInvoice={() => act("payInvoice")} />
            </div>
            <AnimatePresence>
              {s.sheet && <PaySheet key="sheet" b={b} n={n} s={s} hl={hl} tap={tap} reduce={reduce} safe={safe} payRef={payRef} doneRef={doneRef} onPay={() => act("pay")} onDone={() => act("done")} />}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* the phone on wide screens, scaled down to fit short laptop screens */
function useFit(h: number, reserve: number) {
  const [k, setK] = useState(1);
  useEffect(() => {
    const f = () => setK(Math.max(0.62, Math.min(1, (window.innerHeight - reserve) / h)));
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, [h, reserve]);
  return k;
}

/* wide = the two-column layout with the full phone; below that the screen sits in a frame sized to its content.
   The server and the first render say "narrow", so the screen mounts once, in one place (layout ids must not exist twice). */
const WIDE = "(min-width: 1024px)";
function useWide() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/* the brand screen frame (BRAND-SYSTEM §5): radius 46 outside, 34 for the screen, 1 px ink at 12%. No island, no keys. */
const FRAME = "relative shrink-0 rounded-[46px] bg-paper border border-[#101828]/[0.12] dark:border-white/[0.16] p-[11px] shadow-[0_36px_64px_-30px_rgba(16,24,40,0.34),0_10px_22px_-12px_rgba(16,24,40,0.14)]";
const SCREEN = "relative w-full rounded-[34px] overflow-hidden [isolation:isolate] bg-white text-[#101828]";
const ScreenEdge = () => <span aria-hidden className="pointer-events-none absolute inset-0 z-40 rounded-[34px] ring-1 ring-inset ring-[#101828]/[0.08]" />;

const PHONE_W = 316;
const PHONE_H = 664;
const STATUS_H = 46;
/* phones (below md): your customer's screen is one height from the reminder to the thank-you: as tall as the checkout
   (508 px at most: 528 less the 20 px the demo line under "Your customer's phone" added above it, so Pay invoice is
   where it was on a tall phone), unless that would put Pay invoice (96 px above the screen's bottom) less than 16 px above the
   bottom of the first screen; then as tall as that allows (and never shorter than the reminder needs). The earlier
   weeks' reminders fill the room above today's, never without their date (parkChat, "gone"). --fill-top is where the
   screen starts on the page at step 1. At 3b the screen is held at the height it had at step 1 (the thank-you pushes
   the thread up under the chat header). */
const FILL = "max-md:min-h-[min(508px,calc(100svh_-_var(--fill-top)_+_80px))]";
/* and, the same way as `tight` (the chip is still in here), whether "Today" leaves the screen; then, as parkChat does
   on a phone at step 1, whether the earlier weeks are gone (last week's words can't be in view without its date, and
   moving them up O_MAX doesn't take them out of view) */
const FILL_JS = `(function(){var w=document.currentScript&&document.currentScript.previousElementSibling,e=w&&w.querySelector("[data-fill]");if(!e)return;w.style.setProperty("--fill-top",Math.round(e.getBoundingClientRect().top+scrollY)+"px");var m=e.firstElementChild,h=m?parseFloat(getComputedStyle(m).minHeight)||0:0;if(h>0&&m.offsetHeight>h+0.5)e.setAttribute("data-tight","");var o=e.querySelector("[data-older]"),v=o&&o.closest("[data-chat]");if(!v)return;var c=o.querySelectorAll("[data-chip]"),t=o.querySelectorAll("[data-text]");if(!c.length||!t.length)return;var y=v.getBoundingClientRect().top;if(c[c.length-1].getBoundingClientRect().top-y<${CHIP_AIR}&&t[t.length-1].getBoundingClientRect().bottom-5-y>${O_MAX + 0.5})o.setAttribute("data-gone","")})()`;

/* the status bar takes the colour of the app bar under it, and dims with the scrim */
const statusBg = (s: S) => (s.owner ? "#FFFFFF" : s.sheet ? "#F9F9F9" : "#F6F6F6");

function Device({ s, children, time }: { s: S; children: ReactNode; time: string }) {
  return (
    <div className={FRAME} style={{ width: PHONE_W, height: PHONE_H }}>
      <div className={`${SCREEN} h-full [container-type:inline-size]`} data-theme="light" style={{ fontFamily: SYS }}>
        <div aria-hidden className="absolute inset-x-0 top-0 transition-colors duration-300" style={{ height: STATUS_H, background: statusBg(s) }}>
          <span aria-hidden className={`absolute inset-0 bg-[#101828]/[0.24] transition-opacity duration-300 ${s.detail ? "opacity-100" : "opacity-0"}`} />
          <StatusBar time={time} h={STATUS_H} />
        </div>
        <div className="absolute inset-x-0 bottom-0" style={{ top: STATUS_H }}>{children}</div>
        <HomeBar />
        <ScreenEdge />
      </div>
    </div>
  );
}

/* the slim status bar on the phone-layout screen, so the clock still reads 09:00 -> 09:04 -> 09:05 */
function MiniStatus({ s, time }: { s: S; time: string }) {
  return (
    <div aria-hidden data-ministatus className="relative h-5 px-[26px] flex items-center justify-between text-[11px] font-semibold text-[#0B0C0E] tabular-nums transition-colors duration-300" style={{ background: statusBg(s), fontFamily: SYS }}>
      <span>{time}</span>
      <span className="flex items-center gap-[5px]" style={{ fontSize: 10 }}>
        <Bars c="#0B0C0E" />
        <Wifi c="#0B0C0E" />
        <Battery />
      </span>
      <span aria-hidden className={`absolute inset-0 bg-[#101828]/[0.24] transition-opacity duration-300 ${s.detail ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}

/* whose phone this is: a plain caption over the frame, the same on both layouts */
/* whose phone this is, in ink so nobody takes the invoice for their own, and under it, that it's a demo (the first
   screen has pay buttons and a business they don't know). One line each at every width: 38 px in all, 20
   more than the label alone (the customer's screen gives those back on a tall phone, FILL). */
/* the demo line is for the customer's screens (the reminder and the pay sheet): on your phone (steps 4 and 5) it goes.
   fold: the phone layout, where it gives its 18 px back to your phone's screen, so the list needn't scroll at step 4
   (sizeOwner measures without it); on wide screens it keeps its place, so the phone under it doesn't move */
function Whose({ owner, reduce, fold = false }: { owner: boolean; reduce: boolean; fold?: boolean }) {
  return (
    <div className="text-center">
      <p className="h-[20px] text-[15px] leading-[20px] font-semibold text-heading">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={owner ? "you" : "them"} className="inline-block" initial={reduce ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -5 }} transition={{ duration: 0.2, ease: EASE }}>
            {owner ? "Your phone" : "Your customer's phone"}
          </motion.span>
        </AnimatePresence>
      </p>
      <p data-demo className={`mt-[2px] h-[16px] whitespace-nowrap text-[12.5px] leading-[16px] text-body ${owner ? (fold ? "hidden" : "invisible") : ""}`}>
        Demo only. No real message or payment.
      </p>
    </div>
  );
}

/* the phone-layout frame follows its content's height (measured), with a short ease when a step changes it */
function useContentHeight() {
  const [h, setH] = useState<number | null>(null);
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    ro.current = null;
    if (!el) return;
    const o = new ResizeObserver(() => setH(el.offsetHeight));
    o.observe(el);
    ro.current = o;
  }, []);
  return [ref, h] as const;
}

/* ------------------------------------------------------------------ the page */
export function RemindersDemo({ b, n, j, play, named }: { b: string; n: string; j: string; play: boolean; named: boolean }) {
  const reduce = useReduceAfterMount();
  const [s, setS] = useState<S>(play ? START : AT[1]);
  const [did, setDid] = useState(0); // the steps the visitor actually did, as bits; skipped steps aren't marked done
  const [tap, setTap] = useState<TapState>(null);
  const [busy, setBusy] = useState(false);
  const [intro, setIntro] = useState(!play); // the reminder lands a moment after the page opens
  const { later, clear } = useTimers();
  const wide = useWide();
  const dates = datesFor(useSyncExternalStore(noSub, todayKey, () => ""));
  /* before the page's script runs (a slow phone's first seconds) nothing is ringed and Show me waits: a tap would do nothing yet */
  const mounted = useSyncExternalStore(noSub, () => true, () => false);
  const C = copy(n, s.banner, s.sheet, s.marked.length > 0);
  /* phones: after Mark paid the step card says "Marked paid. Their reminders stop too." (markNote below), so the line
     under the phone keeps explaining the step instead of saying it a second time */
  const whyPhone = (k: K) => (k === 4 ? copy(n, s.banner, s.sheet)[4].why : C[k].why);
  const [hush, setHush] = useState<string | null>(null);
  /* one live region for screen readers (nothing that takes focus is live): the task line, or what a tap just did */
  const [note, setNote] = useState<{ text: string; on: string } | null>(null);
  /* phones: "Marked paid. Their reminders stop too." in the step card for MARK_NOTE after a Mark paid (h: the task
     line's height before it, kept, so the card doesn't change height), then the next task, "Now tap Tanya's invoice."
     (or, once her invoice has been seen, the step's done line). The task line is never less than 2 lines tall
     (min-h-[2.8em]), so the note, 2 lines on narrow phones, giving way to the 1-line task doesn't move the phone */
  const [markNote, setMarkNote] = useState<{ k: number; h: number } | null>(null);
  useEffect(() => {
    if (!markNote) return;
    const t = setTimeout(() => setMarkNote(null), MARK_NOTE);
    return () => clearTimeout(t);
  }, [markNote]);
  const taskLineRef = useRef("");
  const sRef = useRef(s);
  const barRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const endHeadRef = useRef<HTMLHeadingElement>(null);
  const taskPhoneRef = useRef<HTMLParagraphElement>(null);
  const taskWideRef = useRef<HTMLParagraphElement>(null);
  const payRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const [measureRef, contentH] = useContentHeight();
  /* the customer's screen at step 1, which 3b keeps (FILL) */
  const [custH, setCustH] = useState<number | null>(null);
  if (contentH && s.step === 1 && !s.sheet && !s.owner && contentH !== custH) setCustH(contentH);
  const fillRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { sRef.current = s; }); // before the bar's observer reads it (same frame)
  useEffect(() => {
    if (!intro) return;
    const t = setTimeout(() => setIntro(false), 1600);
    return () => clearTimeout(t);
  }, [intro]);

  /* focus the task line of the current step. On wide screens the step text cross-fades, so wait for the new line
     (the old one is still in the page for a moment) */
  const focusTask = useCallback(() => {
    let n = 0;
    const go = () => {
      const isWide = window.matchMedia(WIDE).matches;
      const el = (isWide ? taskWideRef : taskPhoneRef).current;
      if (el && el.isConnected && (!isWide || el.dataset.k === String(sRef.current.step))) el.focus({ preventScroll: true });
      else if (n++ < 15) setTimeout(go, 60);
    };
    go();
  }, []);

  /* step 4 opens on your phone, with "Now you're the owner" in the step text for 1.5 s. The invoice moves to Paid
     1.2 s in (with reduced motion it swaps without moving), and the row becomes the thing to tap as the text changes. */
  useEffect(() => {
    if (play || s.step !== 4 || s.moved) return;
    const t = setTimeout(() => setS((p) => (p.step === 4 ? { ...p, moved: true } : p)), 1200);
    return () => clearTimeout(t);
  }, [play, s.step, s.moved]);
  useEffect(() => {
    if (play || s.step !== 4 || !s.moved || s.armed) return;
    const t = setTimeout(() => setS((p) => (p.step === 4 && p.moved ? { ...p, armed: true } : p)), 300);
    return () => clearTimeout(t);
  }, [play, s.step, s.moved, s.armed]);
  useEffect(() => {
    if (play || !s.banner) return;
    const t = setTimeout(() => setS((p) => ({ ...p, banner: false })), 1500);
    return () => clearTimeout(t);
  }, [play, s.banner]);

  /* every tap shows its result first ("Done"), then the next step slides in. The pauses stay with reduced motion. */
  const replaceNext = useRef(false);
  const backNext = useRef(false);
  const nRef = useRef(n);
  const act = useCallback(
    (t: Target | "close" | "mark", id?: Mk) => {
      if (play) return;
      if (t === "mark") {
        const cur0 = sRef.current;
        if (!id || !cur0.owner || cur0.marked.includes(id)) return;
        const marked = [...cur0.marked, id];
        setS((p) => (p.marked.includes(id) ? p : { ...p, marked: [...p.marked, id] }));
        setNote({ text: `${WHO[id]} marked paid. Their reminders stop. Owed to you: ${r(owedFor(cur0.moved, marked))}.`, on: taskLineRef.current });
        /* phones: the step card says what it did for a moment, at the height it already had */
        if (!window.matchMedia(WIDE).matches) {
          const h = taskPhoneRef.current?.offsetHeight ?? 0;
          setMarkNote((v) => ({ k: (v?.k ?? 0) + 1, h: v ? v.h : h }));
        }
        return;
      }
      if (t === "payInvoice") {
        setS((p) => (!p.sheet && !p.owner && p.msgs.includes("reminder") ? { ...p, sheet: true } : p));
        setDid((d) => d | 2);
        later(1000, () => setS((p) => (p.sheet && p.step === 1 ? { ...p, step: 2 } : p)));
      } else if (t === "pay") {
        setS((p) => (p.sheet && !p.paid ? { ...p, paid: true } : p));
        setDid((d) => d | 4);
        /* no sheet check here: Done may already have closed it (that was the round-1 dead end) */
        later(1700, () => setS((p) => (p.paid && p.step <= 2 ? { ...p, step: 3 } : p)));
      } else if (t === "done") {
        /* closing the checkout without paying goes back to the reminder (stepping back in the history too, so Back
           doesn't open it again); after paying it's the thank-you step. The line focus is about to read stays out
           of the live region. */
        const cur0 = sRef.current;
        if (cur0.paid) setDid((d) => d | 8);
        else if (cur0.step === 2) backNext.current = true;
        if (cur0.sheet) setHush(lineOf(cur0.paid ? { ...cur0, sheet: false, step: Math.max(cur0.step, 3) as Step, msgs: ["reminder", "receipt"] } : { ...cur0, sheet: false, step: 1 }, nRef.current));
        setS((p) => (p.sheet ? { ...p, sheet: false, step: p.paid ? (Math.max(p.step, 3) as Step) : 1 } : p));
        later(420, () => setS((p) => (p.paid && !p.sheet && !p.msgs.includes("receipt") ? { ...p, msgs: [...p.msgs, "receipt"] } : p)));
      } else if (t === "row") {
        if (sRef.current.owner && sRef.current.moved) setDid((d) => d | 16);
        setS((p) => (p.owner && p.moved ? { ...p, detail: true, opened: true } : p));
      } else if (t === "close") {
        setS((p) => ({ ...p, detail: false }));
      }
    },
    [play, later],
  );

  /* a tap on Pay invoice before this script ran (a slow phone's first seconds) was noted by the page's inline script
     (window.__early, app/try/reminders/page.tsx): do it now. From here on taps go straight to React. */
  useEffect(() => {
    if (play) return;
    const w = window as Window & { __early?: string | null; __hyd?: boolean };
    w.__hyd = true;
    if (w.__early === "payInvoice") {
      w.__early = null;
      act("payInvoice");
    }
  }, [play, act]);

  /* Escape closes the checkout (as Done does) and the invoice detail (as Close does) */
  useEffect(() => {
    if (play || (!s.sheet && !s.detail)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (sRef.current.detail) {
        keyCloseRef.current = true;
        act("close");
      } else act("done");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [play, s.sheet, s.detail, act]);

  const didStep = (k: K) => (did & (1 << k)) !== 0;
  /* step 3 counts as done once it's paid and thanked, so opening the checkout again can't undo it */
  const stepDone = (k: K) => doneIn(s, k);

  const cur = s.step === 5 ? null : (s.step as K);
  const hl: Target | null = play || !mounted || !cur || stepDone(cur) || busy ? null : cur === 4 && !s.armed ? null : C[cur].target;
  /* what the live region says: the task line, or what a tap just did (until the task line changes). A line that focus
     is about to read (after Done, Next, Start again) stays out of it, so it isn't read twice. */
  const taskLine = lineOf(s, n);
  const live = note && note.on === taskLine ? note.text : taskLine === hush ? "" : taskLine;
  useEffect(() => { taskLineRef.current = taskLine; nRef.current = n; });
  /* what the live region holds: each new line for 1.5 s, then nothing, so someone reading the page from the top
     meets the H1 first, not a stale instruction. The first line isn't announced (the page is just opening). */
  const [said, setSaid] = useState("");
  const lastLive = useRef(live);
  useEffect(() => {
    if (live === lastLive.current) return;
    lastLive.current = live;
    setSaid(live);
    if (!live) return;
    const t = setTimeout(() => setSaid(""), 1500);
    return () => clearTimeout(t);
  }, [live]);

  /* Where do I tap?: if the target is off screen, scroll the least that shows it (16 px clear of the edge, never centred),
     then the fingertip lands on it, presses, and the real action runs on the lift */
  /* phones: every scroll the page makes by itself goes through settle() (top of the file) */
  const mainRef = useRef<HTMLElement>(null);
  /* the invoice detail is closing from the keyboard (Escape, or Done pressed): focus goes back to Tanya's row, and the
     page brings it on screen if it isn't */
  const keyCloseRef = useRef(false);
  /* Next was pressed from the keyboard: the new task line, where focus goes, is kept out from under the header */
  const kbNext = useRef(false);
  /* step 4's park (place, park4): for 600 ms after the step changes, a change in the step card's height parks the page
     again instead of holding still (the reduced-motion jump of round 9) */
  const parkRef = useRef<{ until: number; run: () => void; kb: boolean } | null>(null);
  /* the step card's height as last seen (the bar's layout effect and observer, below) */
  const barH = useRef(0);
  /* phones, steps 4 and 5: your phone's screen height, fixed from step 4 on (it never grows as rows are marked paid):
     as tall as everything it can show, or less, so the step card (parked CARD_AIR under the header, at its 4b height
     with Next), the phone and the detail's last row fit one screen. Never under 360 px of screen. The list scrolls
     inside the phone (as in a real app) and ends at the home bar's zone; the detail sits on the bottom at its own
     height. trim: under 700 px the "Owed to you" row is 16 px shorter. short: 600 px and under, the detail's three
     reminders are one row. */
  const capRef = useRef<OwnerCap | null>(null);
  const [ownerCap, setOwnerCap] = useState<OwnerCap | null>(null);
  const sizeOwner = () => {
    const bar = barRef.current;
    const fill = document.querySelector<HTMLElement>("[data-fill]");
    const status = fill?.querySelector<HTMLElement>("[data-ministatus]");
    const task = bar?.querySelector<HTMLElement>("[data-steptask]");
    if (!bar || !fill || !status || !task) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    /* the card at 4b: the success line in place of the task line, and Next's row (mt-2.5 + h-11) under it */
    const m = bar.querySelector<HTMLElement>("[data-done-measure]");
    const card = m ? bar.offsetHeight - task.offsetHeight + Math.max(Math.ceil(2.8 * 15), m.scrollHeight) + 3.375 * rem : bar.offsetHeight;
    const gap = fill.getBoundingClientRect().top + status.offsetHeight - bar.getBoundingClientRect().bottom;
    const vh = svh();
    /* 16: the frame's own 12 px under the screen, and 4 px of page */
    const room = Math.floor(vh - HEADER - CARD_AIR - card - gap - 16);
    const trim = vh < 700;
    /* everything it can show at once: the header, "Owed to you", three section headings, five rows (once nothing is
       owed, "Still to pay" folds away), the list's 1 rem at the end and the home bar's zone */
    const owedH = trim ? 40 : 56;
    const content = 3 * 2.25 * rem + 5 * 56 + rem;
    const natural = Math.ceil(48 + owedH + content + HOME);
    const max = Math.min(natural, Math.max(360 - status.offsetHeight, room));
    /* up to 14 px short: the Paid and Next reminders headings give it up between them, so the list needn't scroll
       (the last card ends END_AIR above the home bar's zone; the list's 1 rem under it is only for scrolling) */
    const over = content - rem + END_AIR - (max - 48 - owedH - HOME);
    const cp: OwnerCap = { max, trim, short: vh <= 600, sq: over > 0.5 && over <= 14 ? Math.ceil(over / 2) : 0 };
    capRef.current = cp;
    setOwnerCap(cp);
  };
  useEffect(() => {
    if (wide || play || !s.owner) return;
    let w = window.innerWidth;
    const on = () => {
      if (window.innerWidth === w) return;
      w = window.innerWidth;
      sizeOwner();
    };
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [wide, play, s.owner]);
  /* phones: the page is never shorter than where it's scrolled to needs. Otherwise, scrolled to the bottom, a sheet
     closing or Next going (the phone or the bar getting shorter) would pull the page up by itself (the browser
     clamps the scroll), moving what's on screen and landing the header's edge anywhere. The spare room goes as the
     person scrolls back up. */
  /* where a smooth scroll the page started is headed (and until when): the room for it is kept while it runs, or the
     scroll listener below (which gives spare room back as the page moves) would take it away under the scroll, and
     the browser would stop it short (step 4 on a tall phone: parked before your phone's list makes the page longer) */
  const glideTo = useRef({ y: 0, until: 0 });
  const holdFor = (y: number) => {
    const m = mainRef.current;
    if (!m || wide || play) return;
    const top = m.getBoundingClientRect().top + window.scrollY;
    m.style.minHeight = `max(100svh, ${Math.ceil(y + window.innerHeight - top)}px)`;
  };
  const move = (by: number, smooth = false) => {
    if (!by) return;
    holdFor(Math.max(window.scrollY, window.scrollY + by));
    const glide = smooth && !reduce;
    glideTo.current = glide ? { y: window.scrollY + by, until: performance.now() + 1000 } : { y: 0, until: 0 };
    window.scrollBy({ top: by, behavior: glide ? "smooth" : "instant" });
  };
  const scrollBy = (want: number, hard: Box[] = [], soft: Box[] = [], smooth = false, still?: Box) =>
    move(settle(want, mainRef.current, hard, soft, still), smooth);
  /* how far to scroll to bring a target on: nothing if it's on screen already (a thumb may be aiming at it);
     otherwise the step bar and the target together if they fit, or the target resting low on the screen */
  const aimBy = (tgt: Box) => {
    const bar = barRef.current?.getBoundingClientRect();
    if (!bar || (tgt.top >= HEADER && tgt.bottom <= window.innerHeight)) return 0;
    const top = HEADER + GAP;
    const bottom = window.innerHeight - 16;
    return tgt.bottom - bar.top <= bottom - top ? bar.top - top : tgt.bottom - bottom;
  };
  const nextBox = () => [...(barRef.current?.querySelectorAll("button") ?? [])].find((x) => /^Next/.test(x.textContent?.trim() ?? ""))?.getBoundingClientRect();
  /* what the page is waiting for the person to tap right now (whether or not it's on screen) */
  const liveBox = (): Box | undefined => {
    const st = sRef.current;
    const k = st.sheet ? (st.paid ? "done" : "pay") : st.step === 1 ? "payInvoice" : st.step === 4 && st.armed && !st.opened && !st.detail ? "row" : null;
    if (k) return document.querySelector(`[data-tap="${k}"]`)?.getBoundingClientRect();
    return (st.step === 3 && st.paid) || (st.step === 4 && st.opened && !st.detail) ? nextBox() : undefined;
  };

  /* phones: focus the demo moved (to a row marked paid from the keyboard, or back to Tanya's row when the detail is
     closed from the keyboard) is brought on screen if it isn't, the least move, keeping `soft` on when it can */
  const showFocus = (el: HTMLElement | null, soft: Box[] = []) => {
    if (!el || wide || play) return;
    const r = resting(el);
    if (!r || (r.top >= HEADER && r.bottom <= window.innerHeight)) return;
    const want = r.top < HEADER ? r.top - HEADER - 8 : r.bottom - window.innerHeight + 16;
    holdFor(window.scrollY + Math.max(0, want));
    move(settle(want, mainRef.current, [r], soft));
  };
  const revealFocus = (el: HTMLElement) => {
    const st = sRef.current;
    const nx = st.step === 4 && st.opened ? nextBox() : undefined;
    showFocus(el, nx ? [nx] : []);
  };
  /* step 4: where the invoice will rest on the page once it has moved to Paid. Your phone's list scrolls by itself to
     keep it 16 px clear of the home bar's zone (OwnerScreen, listScroll), so that's counted in. From the list when
     it's drawn; in the frame Next is tapped (the list isn't drawn yet), from where your phone's screen starts and the
     list's fixed sizes (a 48 px app bar, "Owed to you", 2.25 rem headings, 56 px rows). */
  const spot4 = (): Box | null => {
    const st = sRef.current;
    const L = document.querySelector<HTMLElement>('[data-screen="owner"] [data-list]');
    if (st.moved) return resting(L?.querySelector('[data-tap="row"]')) ?? null;
    const cp = capRef.current;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const owedH = cp?.trim ? 40 : 56;
    let top: number;
    let h: number;
    if (L) {
      const r = resting(L);
      if (!r) return null;
      top = r.top;
      h = L.clientHeight;
    } else {
      const fill = document.querySelector("[data-fill]");
      const status = fill?.querySelector<HTMLElement>("[data-ministatus]");
      if (!fill || !status || !cp) return null;
      top = fill.getBoundingClientRect().top + status.offsetHeight + 48 + owedH;
      h = cp.max - 48 - owedH - HOME;
    }
    const H = 2.25 * rem;
    /* the Paid and Next reminders headings, squeezed on a phone whose list is a little short (OwnerCap.sq) */
    const sq = cp?.sq ?? 0;
    const Hq = H - sq;
    const pq = 0.75 * rem - sq;
    /* once it has moved: the rows left under "Still to pay" (none left: the section folds away), and under Paid: her,
       the ones marked paid, Kgosi Builders */
    const owing = 2 - st.marked.length;
    const sec1 = owing > 0 ? H + owing * 56 : 0;
    const paid = 2 + st.marked.length;
    const land = { top: sec1 + Hq, bottom: sec1 + Hq + 56 };
    const h3 = sec1 + Hq + paid * 56;
    const heads = [...(owing > 0 ? [headWords(0, 0.75 * rem)] : []), headWords(sec1, pq), headWords(h3, pq)];
    const end = { top: h3 + Hq, bottom: h3 + Hq + 56 };
    const by = listScroll(h, end.bottom + rem, [land], end, heads, 0);
    return { top: top + land.top - by, bottom: top + land.bottom - by };
  };
  /* step 4 parks the step card CARD_AIR under the header (your phone is sized for that, see sizeOwner), so the card,
     Next when it comes, the phone and the detail fit one screen. The spot the invoice lands on has to be on screen
     whatever that costs; after a keyboard Next, the task line (where focus goes) too, or the card stays parked. */
  const park4 = () => {
    const bar = barRef.current?.getBoundingClientRect();
    if (!bar) return;
    const sp = spot4();
    const hard: Box[] = sp ? [sp] : [];
    const t = parkRef.current?.kb ? taskPhoneRef.current?.getBoundingClientRect() : undefined;
    if (t) hard.unshift({ top: t.top, bottom: t.bottom });
    const want = bar.top - HEADER - CARD_AIR;
    holdFor(window.scrollY + Math.max(0, want, sp ? sp.bottom - window.innerHeight + 8 : 0));
    scrollBy(want, hard, [], true);
  };
  /* turned sideways and back at step 4: the step card (the task or success line, and Next) comes back out from under
     the header if it went under it */
  useEffect(() => {
    if (wide || play || !s.owner) return;
    let w = window.innerWidth;
    let raf = 0;
    const on = () => {
      if (window.innerWidth === w) return;
      w = window.innerWidth;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(() => {
          const t = taskPhoneRef.current?.getBoundingClientRect();
          if (!t || sRef.current.step !== 4 || t.top >= HEADER) return;
          const nx = nextBox();
          scrollBy(t.top - HEADER - 8, [{ top: t.top, bottom: nx ? Math.max(nx.bottom, t.bottom) : t.bottom }]);
        });
      });
    };
    window.addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", on);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wide, play, s.owner]);

  const showMe = () => {
    if (!cur || busy) return;
    const k = C[cur].target;
    const el = document.querySelector<HTMLElement>(`[data-tap="${k}"]`);
    let wait = 0;
    if (el) {
      const box = el.getBoundingClientRect();
      let dy: number | null = null;
      if (box.bottom > window.innerHeight) dy = box.bottom - window.innerHeight + 16;
      else if (box.top < HEADER) dy = box.top - HEADER - 16;
      if (dy !== null) {
        if (wide) window.scrollTo({ top: Math.max(0, window.scrollY + dy), behavior: reduce ? "instant" : "smooth" });
        else scrollBy(dy, [box], [], true);
        wait = reduce ? 0 : 420;
      }
    }
    if (reduce) { act(k); return; }
    setBusy(true);
    later(wait, () => setTap({ k, down: false }));
    later(wait + 380, () => setTap({ k, down: true }));
    later(wait + 620, () => { act(k); setTap(null); setBusy(false); });
  };

  const goTo = (k: Step, keep = true) => {
    clear();
    setTap(null);
    setBusy(false);
    const to = { ...AT[k], marked: keep ? sRef.current.marked : [] };
    /* closing the checkout this way moves focus to the task line (below), which reads it */
    setHush(sRef.current.sheet && !to.sheet ? lineOf(to, n) : null);
    setS(to);
  };
  const focusAfter = useRef<"task" | "end" | null>(null);
  const startAgain = () => { setDid(0); focusAfter.current = "task"; goTo(1, false); setHush(lineOf(AT[1], n)); };
  const next = () => {
    if (s.step === 3) { focusAfter.current = "task"; goTo(4); setHush(lineOf(AT[4], n)); }
    else if (s.step === 4) { focusAfter.current = "end"; setS((p) => ({ ...p, step: 5, banner: false })); }
  };

  /* focus: into the checkout when it opens (then to Done once it's paid), back to the task when it closes,
     and to the new task (or the closing card) after Next or Start again */
  useEffect(() => {
    if (play || !s.sheet) return;
    /* the checkout may still be waiting for your phone's screen to leave (Back from step 4): try again until it's there */
    let n = 0;
    let t: ReturnType<typeof setTimeout>;
    const go = () => {
      const el = (s.paid ? doneRef : payRef).current;
      if (el && el.isConnected) el.focus({ preventScroll: true });
      else if (n++ < 15) t = setTimeout(go, 60);
    };
    t = setTimeout(go, 80);
    return () => clearTimeout(t);
  }, [play, s.sheet, s.paid]);
  const hadSheet = useRef(false);
  useEffect(() => {
    if (!play && hadSheet.current && !s.sheet) {
      const t = setTimeout(focusTask, s.paid ? 480 : 80);
      hadSheet.current = s.sheet;
      return () => clearTimeout(t);
    }
    hadSheet.current = s.sheet;
  }, [play, s.sheet, s.paid, focusTask]);
  useEffect(() => {
    const f = focusAfter.current;
    if (!f) return;
    focusAfter.current = null;
    /* after a keyboard Next the task line focus goes to is brought on screen if it's under the header */
    const kb = kbNext.current;
    const t = setTimeout(() => {
      if (f === "end") endHeadRef.current?.focus({ preventScroll: true });
      else {
        focusTask();
        if (kb) showFocus(taskPhoneRef.current);
      }
    }, 420);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step, focusTask]);

  /* one history entry per step, so swiping back goes to the step before instead of leaving the page */
  const fromPop = useRef(false);
  const histStep = useRef<Step | null>(null);
  /* the invoice detail has its own history entry, so Back closes it instead of going back a step. Closed any other
     way, that entry is stepped back over (ignorePop: that popstate is ours) */
  const detailEntry = useRef(false);
  const ignorePop = useRef(false);
  /* landing back on step 4's entry must not put the page back where it was when the detail opened: the browser
     restores that scroll after popstate, so it would undo the scroll that brought the focused row into view. Step 4's
     entry is set to manual before the detail's entry is pushed (the mode is kept per entry), and set back once we've
     landed on it again. */
  const restoreMode = useRef<ScrollRestoration | null>(null);
  const unpinScroll = useCallback((now: boolean) => {
    const m = restoreMode.current;
    if (!m) return;
    restoreMode.current = null;
    const put = () => {
      window.history.scrollRestoration = m;
    };
    if (now) put();
    else requestAnimationFrame(() => requestAnimationFrame(put));
  }, []);
  useEffect(
    () => () => {
      if (restoreMode.current) window.history.scrollRestoration = restoreMode.current;
    },
    [],
  );
  useEffect(() => {
    if (play) return;
    const onPop = (e: PopStateEvent) => {
      if (ignorePop.current) {
        ignorePop.current = false;
        unpinScroll(false);
        return;
      }
      if (detailEntry.current && sRef.current.detail) {
        detailEntry.current = false;
        unpinScroll(false);
        setS((p) => ({ ...p, detail: false }));
        return;
      }
      /* Forward onto the detail's own entry (after Back closed it): the detail opens again, so that entry is never a
         dead one that the next Back seems to ignore */
      const cur = sRef.current;
      if ((e.state as { tryDetail?: unknown } | null)?.tryDetail && cur.step === 4 && cur.owner && cur.moved && !cur.detail) {
        detailEntry.current = true;
        setS((p) => ({ ...p, detail: true, opened: true }));
        return;
      }
      const k = (e.state as { tryStep?: unknown } | null)?.tryStep;
      if (typeof k !== "number" || k < 1 || k > 5) return;
      /* our own step back after an unpaid Done lands on the step we're already on: nothing to change */
      if (sRef.current.step === k) return;
      fromPop.current = true;
      clear();
      setTap(null);
      setBusy(false);
      const to = { ...AT[k as Step], marked: sRef.current.marked };
      /* focus goes where Next and Start again put it (the task line, or the closing card's heading) and reads the
         line, so it stays out of the live region. Into the checkout, focus goes to its button, as it does from a chip. */
      focusAfter.current = to.sheet ? null : k === 5 ? "end" : "task";
      setHush(to.sheet ? null : lineOf(to, nRef.current));
      setS(to);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [play, clear, unpinScroll]);
  useEffect(() => {
    if (play) return;
    if (histStep.current === null) window.history.replaceState({ ...(window.history.state ?? {}), tryStep: s.step }, "");
    else if (fromPop.current) fromPop.current = false;
    else if (histStep.current !== s.step) {
      /* a step changed with the invoice detail open (Next at 4b): the new step takes the detail's entry */
      if (detailEntry.current) {
        detailEntry.current = false;
        window.history.replaceState({ tryStep: s.step, from: histStep.current }, "");
        unpinScroll(true);
      }
      /* closing the checkout unpaid: step back to the reminder's own entry when there is one (Back then leaves the
         demo's first step, not a copy of it); otherwise take the checkout's place */
      else if (backNext.current && (window.history.state as { from?: unknown } | null)?.from === s.step) window.history.back();
      else if (replaceNext.current || backNext.current) window.history.replaceState({ ...(window.history.state ?? {}), tryStep: s.step }, "");
      else window.history.pushState({ tryStep: s.step, from: histStep.current }, "");
    }
    replaceNext.current = false;
    backNext.current = false;
    histStep.current = s.step;
  }, [s.step, play, unpinScroll]);
  useEffect(() => {
    if (play) return;
    if (s.detail && s.step === 4 && !detailEntry.current) {
      if (!restoreMode.current) restoreMode.current = window.history.scrollRestoration;
      window.history.scrollRestoration = "manual";
      window.history.pushState({ tryStep: 4, tryDetail: true }, "");
      detailEntry.current = true;
    } else if (!s.detail && detailEntry.current) {
      detailEntry.current = false;
      ignorePop.current = true;
      window.history.back();
    }
  }, [s.detail, s.step, play]);

  /* scrolling. Phones: each step brings the step bar to 16 px under the header (step 1: the top, step 5: the
     closing card). Wide screens: the hero folds away at step 5, so the closing card sits 24 px under the header.
     On phones every scroll the page makes by itself goes through settle() (above): nothing aimed at moves, and the
     header's edge never lands on text. */
  /* phones: the page holds still only where this code says so. Chrome's scroll anchoring would also move it by
     itself (Safari has none), so it's turned off, and every phone browser does the same thing. Not before the web
     fonts are in, though (or the first tap, if that comes sooner): until then anchoring is what keeps Pay invoice
     still under a thumb when the headline re-wraps in its own font. */
  useEffect(() => {
    if (wide || play) return;
    const els = [document.documentElement, document.body];
    const was = els.map((e) => e.style.overflowAnchor);
    let live = true;
    const drop = () => {
      window.removeEventListener("pointerdown", off, true);
      window.removeEventListener("keydown", off, true);
    };
    function off() {
      drop();
      if (live) els.forEach((e) => (e.style.overflowAnchor = "none"));
    }
    window.addEventListener("pointerdown", off, true);
    window.addEventListener("keydown", off, true);
    /* two frames after the fonts are in, so the re-wrap they cause is laid out (and anchored) first */
    const wait = () => {
      if (!live) return;
      if (document.fonts.status === "loaded") requestAnimationFrame(() => requestAnimationFrame(off));
      else document.fonts.ready.then(wait);
    };
    wait();
    return () => {
      live = false;
      drop();
      els.forEach((e, i) => (e.style.overflowAnchor = was[i]));
    };
  }, [wide, play]);

  useEffect(() => {
    const m = mainRef.current;
    if (!m || wide || play) return;
    let raf = 0;
    const on = () => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          const g = glideTo.current;
          holdFor(g.until > performance.now() ? Math.max(window.scrollY, g.y) : window.scrollY);
        });
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      m.style.minHeight = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wide, play]);

  /* phones: where the customer's screen starts at step 1 (FILL). Measured again when the width changes, and once the
     web fonts are in if nothing has been tapped yet (the headline may wrap differently in its own font): then the
     screen grows by what the text above it shrank, and the messages at its bottom (Pay invoice) don't move. Not
     when the page is scrolled and the browser's scroll anchoring is on: that already holds them still. Safari has
     none, and Chrome's is off once the person has touched the page. */
  useLayoutEffect(() => {
    const w = fillRef.current;
    if (!w || wide || play) return;
    const measure = () => {
      const el = w.querySelector("[data-fill]");
      if (el) w.style.setProperty("--fill-top", `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
    };
    const first = () => sRef.current.step === 1 && !sRef.current.sheet;
    if (first()) measure();
    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      measure();
    };
    window.addEventListener("resize", onResize);
    let live = true;
    document.fonts.ready.then(() => {
      const anchored = CSS.supports("overflow-anchor", "auto") && document.documentElement.style.overflowAnchor !== "none";
      if (live && first() && (window.scrollY === 0 || !anchored)) measure();
    });
    return () => {
      live = false;
      window.removeEventListener("resize", onResize);
    };
  }, [wide, play]);

  const seenStep = useRef<Step>(1);
  useEffect(() => {
    if (play || seenStep.current === s.step) return;
    seenStep.current = s.step;
    const behavior = reduce ? "instant" : "smooth";
    if (wide) {
      if (s.step === 5 || s.step === 1) window.scrollTo({ top: 0, behavior });
      return;
    }
    const step = s.step;
    const place = () => {
      if (step === 1) { window.scrollTo({ top: 0, behavior }); return; }
      if (step === 5) {
        const e = endRef.current?.getBoundingClientRect();
        if (e) scrollBy(e.top - HEADER - GAP, [{ top: e.top, bottom: e.top + 40 }], [], true);
        return;
      }
      /* step 4: parked in the frame Next was tapped (below). Nothing moves as the list is drawn unless the spot the
         invoice lands on isn't on screen after all. */
      if (step === 4) {
        const sp = spot4();
        if (parkRef.current && sp && sp.top >= HEADER + 8 && sp.bottom <= window.innerHeight - 8) return;
        park4();
        return;
      }
      /* where it will rest: the checkout may still be rising */
      const r0 = resting(document.querySelector<HTMLElement>(`[data-tap="${copy("", false, false)[step as K].target}"]`));
      if (!r0) return;
      const dy = aimBy(r0);
      if (dy) scrollBy(dy, [r0], [], true);
    };
    /* steps 2-4: the moment the target is drawn. The checkout and your phone's list both arrive after the screen
       before them has gone (from your phone back to the checkout, say), so the page has stopped before the target
       can be aimed at, rather than moving it once it's been on screen. */
    /* step 4, every phone: park in the frame Next is tapped, before your phone's list is drawn (from where it will be,
       spot4), so nothing a thumb goes for moves after it's on screen. place() still runs when the list is drawn and
       the step card has its height; it does nothing if the park got there. */
    parkRef.current = step === 4 ? { until: performance.now() + 600, run: park4, kb: kbNext.current } : null;
    kbNext.current = false;
    if (step === 4) park4();
    if (step >= 2 && step <= 4) {
      const sel = step === 4 ? '[data-screen="owner"] [data-row]' : `[data-tap="${copy("", false, false)[step as K].target}"]`;
      let n = 0;
      let raf = 0;
      const ready = () => !!document.querySelector(sel) && (step !== 4 || barRef.current?.offsetHeight === barH.current);
      const wait = () => {
        if (ready() || n++ > 90) place();
        else raf = requestAnimationFrame(wait);
      };
      raf = requestAnimationFrame(wait);
      return () => cancelAnimationFrame(raf);
    }
    const t = setTimeout(place, step === 5 ? 320 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step, play, wide, reduce]);

  /* phones, 4b: when the invoice detail closes, Next is the only way on, so it's always brought on if it isn't (the
     bar went up under the header while the person scrolled to the phone): in the same frame the detail starts to
     close, under the fading scrim, before anything under it can be aimed at again. Tanya's name line (she's just
     been seen in full) stays on screen when there's room. */
  const hadDetail = useRef(false);
  useLayoutEffect(() => {
    const was = hadDetail.current;
    hadDetail.current = s.detail;
    if (play || wide || !was || s.detail || s.step !== 4) return;
    const nx = nextBox();
    if (!nx || (nx.top >= HEADER && nx.bottom <= window.innerHeight)) return;
    const want = nx.top < HEADER ? nx.top - HEADER - 8 : nx.bottom - window.innerHeight + 16;
    const row = document.querySelector('[data-tap="row"]')?.getBoundingClientRect();
    move(settle(want, mainRef.current, [nx], row ? [{ top: row.top, bottom: row.top + 30 }] : []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.detail, s.step, play, wide]);

  /* phones, 3b, a fallback: Next and the thank-you are placed the moment they arrive (the bar's observer, below);
     if Next still isn't on screen half a second after the checkout closed, it's brought on */
  const sheetWas = useRef(false);
  useEffect(() => {
    const was = sheetWas.current;
    sheetWas.current = s.sheet;
    if (play || wide || !was || s.sheet || s.step !== 3 || !s.paid) return;
    const t = setTimeout(() => {
      const nx = nextBox();
      if (!nx || (nx.top >= HEADER && nx.bottom <= window.innerHeight)) return;
      scrollBy(nx.top < HEADER ? nx.top - HEADER - 8 : nx.bottom - window.innerHeight + 16, [nx]);
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.sheet, s.step, s.paid, play, wide]);

  /* phones: when the step bar changes height, what's under it stays where it is: the page scrolls by the change in
     the same frame, so nothing in the phone moves under a thumb (unless the bar is below the screen, where nothing
     on screen moves anyway).
     - Inside a step (Next arrives under the task), the bar's observer does it. At 3b Next has to be on screen and
       the thank-you that arrives with it should be when there's room; at 4b the detail's top (Close) stays on.
     - At a new step, the same for a taller bar; a shorter one gives the difference back only when the bar's top is up
       under the header, so the new task and Show me are on screen (that happens as the phone swaps one screen for
       the other, so no target on screen moves).
     When the target being waited for is already settled on screen, holding still is all that happens (no nudge off
     a line of text: that would move it under a thumb). */
  const ownerFrom = useRef(false);
  useLayoutEffect(() => {
    const el = barRef.current;
    const h = el?.offsetHeight ?? 0;
    const was = barH.current;
    const d = h - was;
    barH.current = h;
    /* your phone's height is set as your phone comes on (step 4, or a jump to step 5), for the rest of those steps */
    const own = s.step >= 4;
    if (own && !ownerFrom.current && !wide && !play) sizeOwner();
    ownerFrom.current = own;
    if (!el || wide || play || was === 0 || d === 0) return; // was 0: the bar has only just been drawn
    if (s.step === 4) return; // step 4 parks the page itself (the step effect, park4)
    const bar = el.getBoundingClientRect();
    const want = d < 0 ? Math.min(0, Math.max(d, bar.top - HEADER - GAP)) : bar.bottom - d < window.innerHeight ? d : 0;
    if (want) scrollBy(want, [], [], false, liveBox());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step, wide, play]);

  /* phones: the checkout's button is placed the moment the checkout opens, in the frame it starts to rise, where it
     will rest (Pay R6,200 after Pay invoice; Done when a chip opens it already paid). Not a second later, when the
     step changes: by then a thumb may be on its way to it. */
  const sheetOpen = useRef(false);
  useLayoutEffect(() => {
    const was = sheetOpen.current;
    sheetOpen.current = s.sheet;
    if (play || wide || was || !s.sheet) return;
    const el = barRef.current;
    const r0 = resting(document.querySelector(`[role="dialog"][aria-label="Secure checkout"] [data-tap="${s.paid ? "done" : "pay"}"]`));
    if (!el || !r0) return; // from your phone the checkout comes after your phone has gone: the step's own placing does it
    /* a change in the bar's height in this same frame (the task line saying the checkout opened): what the bar's
       observer would do for it is done here instead, as part of the one move */
    const h = el.offsetHeight;
    const d = h - barH.current;
    barH.current = h;
    const keep = d && el.getBoundingClientRect().bottom - d < window.innerHeight ? d : 0;
    const on = r0.top - keep >= HEADER && r0.bottom - keep <= window.innerHeight;
    const dy = on ? keep : aimBy(r0);
    if (dy) scrollBy(dy, on ? [] : [r0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.sheet, s.paid, play, wide]);
  useEffect(() => {
    const el = barRef.current;
    if (!el || wide || play) return;
    barH.current = el.offsetHeight;
    const ro = new ResizeObserver(() => {
      const h = el.offsetHeight;
      const d = h - barH.current;
      barH.current = h;
      if (d === 0) return;
      const st = sRef.current;
      /* just after step 4 began: park again rather than hold still (the card's height settling must not move the
         page off the park, then back) */
      const pk = parkRef.current;
      if (pk && st.step === 4 && !st.detail && performance.now() < pk.until) {
        pk.run();
        return;
      }
      const bar = el.getBoundingClientRect();
      let want = bar.bottom - d < window.innerHeight ? d : 0;
      const hard: Box[] = [];
      const soft: Box[] = [];
      if (d > 0 && st.step === 3 && st.paid) {
        const nx = nextBox();
        if (nx) hard.push(nx);
        /* the thank-you's first line, at least: the step card says it went out */
        const rc = resting(document.querySelector("[data-receipt]"));
        if (rc) soft.push({ top: rc.top, bottom: Math.min(rc.bottom, rc.top + 40) });
      } else if (d > 0 && st.step === 4 && st.detail) {
        /* 4b: Next arrives under the success line. Step 4 parked the card under the header and sized your phone so the
           card at this height, the phone and the detail's last row fit one screen, so the card grows and pushes the
           phone down while the page holds still. Whatever happens, the success line and Next are on screen; then the
           detail's top and its last row (the thank-you) when there's room (a 320 x 568 phone shows them in part). */
        want = 0;
        const task = el.querySelector("[data-steptask]")?.getBoundingClientRect();
        const nx = nextBox();
        if (task && nx) hard.push({ top: task.top, bottom: nx.bottom });
        const dl = document.querySelector('[role="dialog"][aria-modal="true"]');
        const dlg = resting(dl);
        const li = resting(dl?.querySelector("ol li:last-child"));
        if (dlg) soft.push({ top: dlg.top, bottom: dlg.top + 48 });
        if (li) soft.push(li);
      }
      if (want || hard.length) scrollBy(want, hard, soft, false, hard.length ? undefined : liveBox());
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wide, play]);

  /* ---------------- ?play=1: the same flow on its own, as a loop */
  const [cap, setCap] = useState(0);
  const [fade, setFade] = useState(false);
  const runRef = useRef<() => void>(() => {});
  useEffect(() => {
    runRef.current = () => {
      clear();
      setFade(false);
      setTap(null);
      setCap(0);
      setS(START);
      later(500, () => setS((p) => ({ ...p, msgs: ["reminder"] })));
      later(3400, () => setTap({ k: "payInvoice", down: false }));
      later(3700, () => setTap({ k: "payInvoice", down: true }));
      later(3900, () => { setTap(null); setS((p) => ({ ...p, step: 2, sheet: true })); setCap(1); });
      later(5900, () => setTap({ k: "pay", down: false }));
      later(6200, () => setTap({ k: "pay", down: true }));
      later(6400, () => { setTap(null); setS((p) => ({ ...p, step: 3, paid: true })); setCap(2); });
      later(7600, () => setTap({ k: "done", down: false }));
      later(7900, () => setTap({ k: "done", down: true }));
      later(8000, () => { setTap(null); setS((p) => ({ ...p, sheet: false })); });
      later(8300, () => setS((p) => ({ ...p, msgs: ["reminder", "receipt"] })));
      later(10100, () => { setS((p) => ({ ...p, step: 4, owner: true })); setCap(3); });
      later(10700, () => setS((p) => ({ ...p, moved: true })));
      later(14500, () => setFade(true));
      later(15000, () => runRef.current());
    };
  });
  useEffect(() => {
    if (!play) return;
    if (reduce) { clear(); return; } // reduced motion: the play layout shows the payoff, still (see `view` below)
    runRef.current();
    return clear;
  }, [play, reduce, clear]);

  const still = play && reduce;
  const view = still ? AT[5] : s;
  const statusTime = view.owner ? "09:05" : view.paid ? "09:04" : "09:00";
  /* the guided page's 20 more: the demo line under the phone's label (play mode shows no label) */
  const fit = useFit(PHONE_H, play ? 220 : 170);
  const ownCap = view.owner && !play ? ownerCap : null;
  const screen = (fixed: boolean) => <Screen b={b} n={n} s={view} hl={hl} tap={still ? null : tap} reduce={reduce} safe fixed={fixed} intro={intro} cap={fixed ? null : ownCap} keyCloseRef={keyCloseRef} reveal={revealFocus} payRef={payRef} doneRef={doneRef} act={act} />;

  /* ---------------- play layout: the phone and a caption, nothing else */
  if (play) {
    const caps = ["Your customer gets a reminder", "Pay straight from the message", "Paid, and thanked", "You see it's paid. Reminders stop."];
    return (
      <main className="min-h-svh bg-canvas flex flex-col items-center justify-center gap-6 px-5 py-8 overflow-hidden" data-play-loop="15000">
        <motion.div animate={{ opacity: fade && !still ? 0 : 1 }} transition={{ duration: fade ? 0.5 : 0.3, ease: "easeInOut" }} className="flex flex-col items-center gap-6">
          <div className="h-[86px] flex items-end justify-center text-center max-w-[560px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={still ? 3 : cap}
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10, transition: { duration: 0.22 } }}
                transition={{ duration: 0.34, ease: EASE }}
                className="font-display uppercase text-heading text-[30px] sm:text-[38px] leading-[1.05] tracking-[-0.02em] [text-wrap:balance]"
              >
                {caps[still ? 3 : cap]}
              </motion.p>
            </AnimatePresence>
          </div>
          <div style={{ zoom: fit }}>
            <JobCtx.Provider value={jobLine(j)}>
              <DatesCtx.Provider value={dates}>
                <Device s={view} time={statusTime}>{screen(true)}</Device>
              </DatesCtx.Provider>
            </JobCtx.Provider>
          </div>
          <p className="text-[14px] font-semibold text-body">flowrate.agency</p>
        </motion.div>
      </main>
    );
  }

  /* ---------------- guided layout */
  const waText = `Hi, I tried the payment reminder demo. What would it take to set this up for ${named ? b : "my business"}?`;
  const waHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waText)}`;
  const steps: K[] = [1, 2, 3, 4];
  const stepLabel = (k: K) => `Step ${k} of 4: ${C[k].tab}${didStep(k) ? ", done" : ""}`;
  const kBar: K = cur ?? 4;
  const showMark = !!markNote && s.step === 4;
  /* on phones Next gets its own full-width row under the task (a big target, and the step name never gets squeezed) */
  const longAction = kBar >= 3 && stepDone(kBar);

  /* the progress line: four thin segments, each one jumps to its step */
  const progress = (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Steps">
      {steps.map((k) => (
        <li key={k}>
          <button
            type="button"
            onClick={() => {
              if (k !== s.step) replaceNext.current = true;
              goTo(k);
            }}
            aria-current={s.step === k ? "step" : undefined}
            aria-label={stepLabel(k)}
            className="relative block w-full h-2.5 cursor-pointer before:absolute before:inset-x-0 before:-top-3 before:-bottom-2 before:content-['']"
          >
            <span className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] rounded-full transition-colors duration-300 ${k <= s.step ? "bg-heading" : "bg-line"}`} />
          </button>
        </li>
      ))}
    </ol>
  );
  /* the name says what's on screen: step 3 opens on the checkout saying it's paid, so it's "Paid" until Done shows the
     thank-you (the progress line's own labels keep the step's name) */
  const stepName = (k: K) => (
    <>
      {k} of 4 · <span className="text-heading">{k === 3 && s.sheet ? "Paid" : C[k].tab}</span>
    </>
  );

  /* "Where do I tap?" (it shows you) until it's done (quiet: the ring inside the phone stays the loudest thing), then Next.
     Steps 1 and 2 move on by themselves. Same labels on phone and desktop. */
  const action = (k: K) => {
    if (s.step === 5) return null;
    if (!stepDone(k)) {
      return (
        <button
          type="button"
          onClick={showMe}
          disabled={!mounted || busy || (k === 4 && !s.armed)}
          className="group relative shrink-0 h-7 inline-flex items-center px-1 -mx-1 text-[14px] font-semibold text-heading/72 cursor-pointer hover:text-heading disabled:opacity-45 disabled:cursor-default before:absolute before:inset-x-0 before:-inset-y-2 before:content-['']"
        >
          <span className="whitespace-nowrap underline decoration-heading/24 underline-offset-[3px] group-hover:decoration-heading/60">Where do I tap?</span>
        </button>
      );
    }
    if (k < 3) return null;
    return (
      <button
        type="button"
        onClick={(e) => {
          kbNext.current = e.detail === 0;
          next();
        }}
        className="shrink-0 max-w-full inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[10px] bg-[#101828] text-white dark:bg-white dark:text-[#101828] text-[14px] font-bold cursor-pointer hover:bg-black dark:hover:bg-white/90">
        <span className="min-w-0 truncate">{k === 3 ? "Next: your phone" : "Next: what we'd set up"}</span>
        <ArrowR />
      </button>
    );
  };
  /* "Done" is marked by weight (and an ink tick), never by colour. On phones a second sentence never breaks
     ("Nobody had to chase." stays one line) */
  const ticked = (body: ReactNode) => (
    <span className="font-bold grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 items-start">
      <Tick className="w-[0.95em] h-[0.95em] mt-[0.2em]" />
      <span>{body}</span>
    </span>
  );
  const doneLine = (k: K, isWide = false) => {
    const [first, ...rest] = C[k].doneText.split("\n");
    return ticked(
      isWide
        ? C[k].doneText.split("\n").map((line, i) => (
            <span key={i}>
              {i > 0 && <br />}
              {line}
            </span>
          ))
        : rest.length
          ? <>{nb(first)} <span className="whitespace-nowrap">{rest.join(" ")}</span></>
          : first,
    );
  };
  const taskText = (k: K, isWide = false) =>
    stepDone(k) ? (
      doneLine(k, isWide)
    ) : isWide ? (
      flat(C[k].task.replace(/\n/g, "\u2028")).split("\u2028").map((line, i) => (
        <span key={i}>
          {i > 0 && <br />}
          {line}
        </span>
      ))
    ) : (
      narrow(C[k].task.replace(/\n/g, " "))
    );

  const collapse = wide && s.step === 5;
  const phoneStyle = contentH === null ? undefined : { height: contentH, transition: reduce ? "none" : "height 340ms cubic-bezier(0.22, 1, 0.36, 1)" };

  return (
    <JobCtx.Provider value={jobLine(j)}>
      <DatesCtx.Provider value={dates}>
      <main ref={mainRef} className="bg-canvas min-h-svh">
        <div className="max-w-[1072px] mx-auto px-4 sm:px-8 pt-[80px] lg:pt-[64px] pb-10 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-20 xl:gap-x-24 lg:items-start">
          {/* left: what's happening, and what to tap */}
          <div className="lg:pt-[16px] min-w-0">
            {/* the hero folds away at step 5 on wide screens, so the closing card sits at the top */}
            <motion.div
              initial={false}
              animate={{ height: collapse ? 0 : "auto", opacity: collapse ? 0 : 1 }}
              /* folding away, it's gone (0.14 s) well before the closing card's top edge comes up to it; coming back,
                 it shows once there's room for it */
              transition={
                reduce
                  ? { duration: 0 }
                  : collapse
                    ? { height: { duration: 0.36, ease: EASE }, opacity: { duration: 0.14, ease: "easeOut" } }
                    : { height: { duration: 0.36, ease: EASE }, opacity: { duration: 0.24, delay: 0.12, ease: EASE } }
              }
              className="overflow-hidden"
              aria-hidden={collapse || undefined}
              inert={collapse}
            >
              <h1
                className="font-display uppercase text-heading text-[length:clamp(21px,6.2vw,26px)] sm:text-[36px] lg:text-[37px] xl:text-[40px] leading-[1.04] tracking-[-0.02em] [text-wrap:balance]"
              >
                Still chasing customers to pay you?
              </h1>
              {/* phones: the cost first, then the other way (the same story as the wide screens' line, shorter) */}
              <p className="sm:hidden mt-2 text-[14.5px] leading-[1.42] text-body [text-wrap:pretty]">
                It&apos;s awkward. Here&apos;s the other way: a friendly WhatsApp from <span className="font-semibold text-heading [overflow-wrap:anywhere]">{b}</span> every week until they{"\u00a0"}pay.
              </p>
              <p className="hidden sm:block mt-4 text-[17px] leading-[1.55] text-body [text-wrap:pretty]">
                Chasing people for money is awkward, and it takes time you don&apos;t have. Here&apos;s the other way: a friendly WhatsApp from{" "}
                <span className="font-semibold text-heading [overflow-wrap:anywhere]">{b}</span> every week until they pay. First see what your customer gets. Then see what you get. It&apos;s four quick{"\u00a0"}steps.
              </p>
            </motion.div>

            {/* phones: one compact bar (progress, step, task, button), the screen right under it, then why */}
            {!wide && (
              <div className="lg:hidden max-w-[440px] mx-auto sm:min-h-[calc(100svh-56px)]">
                <div ref={barRef} data-stepbar className="mt-2.5 rounded-[16px] bg-paper border border-line px-3.5 pt-2 pb-2 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
                  {progress}
                  {/* the task comes before the button in reading and tab order; the grid puts the button top right */}
                  <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 items-center">
                    {/* as tall as Show me (28 px), so the bar keeps its height when Show me goes */}
                    <p data-steplabel className="[grid-area:1/1] min-w-0 min-h-7 truncate py-1 text-[13px] font-semibold text-body tabular-nums">{stepName(kBar)}</p>
                    <p ref={taskPhoneRef} data-steptask tabIndex={-1} style={showMark ? { minHeight: markNote.h } : undefined} className="[grid-area:2/1/3/3] min-h-[2.8em] flex flex-col text-[15px] leading-[1.4] font-semibold text-heading outline-none transition-none [overflow-wrap:anywhere] [text-wrap:pretty]">
                      {showMark ? ticked(MARKED_LINE) : taskText(kBar)}
                    </p>
                    {/* keyed by kind, so Show me and Next are never the same element: under reduced motion the site's
                        0.01 ms transitions (globals.css) would carry Next's height and margin into Show me for a frame,
                        and the card would be 27 px too tall in the frame step 4 parks the page */}
                    {action(kBar) && (
                      <div key={longAction ? "next" : "show"} className={longAction ? "[grid-area:3/1/4/3] mt-2.5 flex [&>button]:w-full" : "[grid-area:1/2] flex justify-end"}>{action(kBar)}</div>
                    )}
                    {/* step 4: the success line it will show at 4b, unseen and 0 px tall, so your phone can be sized for the
                        card's 4b height before it gets there (sizeOwner) */}
                    {kBar === 4 && !longAction && (
                      <p aria-hidden data-done-measure className="[grid-area:2/1/3/3] invisible h-0 overflow-hidden text-[15px] leading-[1.4] font-semibold [overflow-wrap:anywhere] [text-wrap:pretty]">
                        {doneLine(4)}
                      </p>
                    )}
                  </div>
                </div>

                {/* the customer's phone fills the first screen, down to 16 px above its bottom (at most 508 px of screen),
                    and keeps that shape from the reminder to the thank-you, messages at the bottom as in WhatsApp.
                    --fill-top: where the screen starts, set before the first paint (FILL_JS) and again by the page */}
                <div ref={fillRef} suppressHydrationWarning inert={s.step === 5} className="mt-2 mx-auto w-full max-w-[380px]">
                  <Whose owner={s.owner} reduce={reduce} fold />
                  <div className={`${FRAME} mt-2 w-full max-md:shadow-[0_10px_20px_-10px_rgba(16,24,40,0.18)]`}>
                    <div data-fill suppressHydrationWarning className={SCREEN} data-theme="light" style={phoneStyle}>
                      <div ref={measureRef} className={`flex flex-col ${ownCap ? "" : FILL}`} style={custH && s.step === 3 && !s.sheet && !s.owner ? { maxHeight: custH } : undefined}>
                        <MiniStatus s={s} time={statusTime} />
                        {screen(false)}
                      </div>
                      <span aria-hidden className="pointer-events-none absolute z-30 left-1/2 -translate-x-1/2 bottom-[8px] w-[134px] h-[5px] rounded-full bg-[#0B0C0E]/85" />
                      <ScreenEdge />
                    </div>
                  </div>
                </div>
                <script dangerouslySetInnerHTML={{ __html: FILL_JS }} />
                {/* at least two lines tall, so a shorter why doesn't pull the page up under a thumb at the bottom */}
                {/* step 4 keeps three lines, so Mark paid (a shorter why) doesn't pull the page up */}
                {cur && <p className={`mt-3 ${cur === 4 ? "min-h-[4.5em]" : "min-h-[3em]"} text-[14.5px] leading-[1.5] text-body [text-wrap:pretty]`}>{whyPhone(cur)}</p>}
              </div>
            )}

            {/* desktop: the step card (progress, step, what's happening, the task with its button, why) or the closing card */}
            <div ref={endRef} className={`${cur ? "" : "mt-12 md:mt-4"} ${collapse ? "lg:mt-0" : "lg:mt-7"} max-w-[440px] lg:max-w-none mx-auto`}>
              <AnimatePresence mode="wait" initial={false}>
                {cur ? (
                  <motion.div
                    key="steps"
                    initial={reduce ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -10, transition: { duration: 0.2 } }}
                    transition={{ duration: 0.34, ease: EASE }}
                    className="hidden lg:block rounded-2xl bg-paper border border-line p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                  >
                    {progress}
                    <p className="mt-2.5 text-[13px] font-semibold text-body tabular-nums">{stepName(cur)}</p>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={cur}
                        initial={reduce ? false : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -8, transition: { duration: 0.18 } }}
                        transition={{ duration: 0.3, ease: EASE }}
                      >
                        {/* while it's to do, "Where do I tap?" sits beside the task; once it's done (3b, 4b) it's the task, the why,
                            then Next closing the card */}
                        <div className={`mt-3 ${cur >= 3 && stepDone(cur) ? "" : "flex flex-wrap items-start justify-between gap-x-5 gap-y-3"}`}>
                          <p ref={taskWideRef} data-k={cur} tabIndex={-1} className="min-w-0 basis-[280px] flex-1 text-[20px] leading-[1.35] font-semibold text-heading outline-none [overflow-wrap:anywhere] [text-wrap:pretty]">
                            {taskText(cur, true)}
                          </p>
                          {action(cur) && !(cur >= 3 && stepDone(cur)) && <div className="shrink-0 max-w-full pt-1">{action(cur)}</div>}
                        </div>
                        <p className="mt-3 text-[14.5px] leading-[1.5] text-body [text-wrap:pretty]">{C[cur].why}</p>
                        {cur >= 3 && stepDone(cur) && action(cur) && <div className="mt-5">{action(cur)}</div>}
                      </motion.div>
                    </AnimatePresence>
                  </motion.div>
                ) : (
                  <motion.div
                    key="end"
                    initial={reduce ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.34, ease: EASE }}
                    className="relative z-[1] rounded-2xl bg-paper border border-line p-5 sm:p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                  >
                    {/* a long business name one size down, so no word ends up alone on a line */}
                    <h2 ref={endHeadRef} tabIndex={-1} className={`font-display uppercase text-heading ${named && b.length > 24 ? "text-[21px] sm:text-[24px]" : "text-[24px] sm:text-[28px]"} leading-[1.06] tracking-[-0.02em] [text-wrap:balance] [overflow-wrap:anywhere] outline-none`}>
                      {named ? `Want this for ${b}?` : "Want this for your business?"}
                    </h2>
                    <p className="mt-3 text-[16px] leading-[1.55] text-heading [text-wrap:pretty]">Flowrate sets all of this up for{"\u00a0"}you.</p>
                    {/* four facts, each a bold lead and then the detail (15.5 px on 22 px lines, 8 px apart), with a small ink tick */}
                    <ul className="mt-3 space-y-2 text-[15.5px] leading-[22px] font-medium text-heading">
                      {FACTS.map((f) => (
                        <li key={f.lead} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 items-start [text-wrap:pretty]">
                          <Tick className="w-[14px] h-[14px] mt-[4px] text-heading/48" />
                          <span>
                            <b className="font-bold">{f.lead}</b> {f.text}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {SHOW_PRICE && <p className="mt-3 text-[15px] font-semibold text-heading">Set up from R6,500, then R650 a month.</p>}

                    {/* the message the button gets ready, as it will look in WhatsApp: the bubble alone, right-aligned on the card */}
                    <p className="mt-4 md:mt-[25px] lg:mt-4 text-[14px] leading-5 font-semibold text-heading/72">Your message, ready to go:</p>
                    <figure className="mt-2" style={{ fontFamily: SYS }}>
                      <figcaption className="sr-only">Preview of your WhatsApp message</figcaption>
                      <div className="relative ml-auto mr-[7px] w-fit max-w-[85%] rounded-[10px] rounded-tr-none bg-[#D9FDD3] dark:bg-[#005C4B] px-2.5 py-2 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                        <svg viewBox="0 0 8 13" className="absolute -right-[7px] top-0 w-2 h-[13px] text-[#D9FDD3] dark:text-[#005C4B]" fill="currentColor" aria-hidden>
                          <path d="M0 0v10.5l7.3-8.1C8.1 1.5 7.5 0 6.2 0z" />
                        </svg>
                        <p className="text-[14px] leading-[1.4] text-[#111B21] dark:text-[#E9EDEF] [overflow-wrap:anywhere] [text-wrap:pretty]">{waText}</p>
                      </div>
                    </figure>

                    {/* the site's PrimaryButton look (uppercase, green, 8 px radius), with the WhatsApp glyph in place of the arrow.
                        One line on every phone: 374 px and narrower say it shorter */}
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 md:mt-5 lg:mt-4 w-full sm:w-auto inline-flex items-center justify-center gap-2.5 bg-green text-[#0C1A0D] font-bold uppercase tracking-[0.025em] text-[14px] px-6 py-4 rounded-lg hover:bg-green-light transition-colors cursor-pointer"
                    >
                      <WaGlyph />
                      <span className="max-[374px]:hidden">Message us on WhatsApp</span>
                      <span className="min-[375px]:hidden">WhatsApp us</span>
                    </a>
                    {/* a real person answers: Andrew's photo (a 3 KB crop) and name, a small caption under the button */}
                    <div className="mt-3 flex items-center gap-2.5">
                      <Image src="/andrew-replies-128.webp" alt="" width={32} height={32} unoptimized className="w-[32px] h-[32px] shrink-0 rounded-full object-cover" />
                      <p className="text-[13px] leading-[18px] text-body">
                        <span className="font-semibold text-heading">Andrew from Flowrate</span> replies{"\u00a0"}on{"\u00a0"}WhatsApp
                        <span className="block text-[12.5px] leading-[17px] text-heading/64">Flowrate builds simple tools that take admin off business owners&apos;{"\u00a0"}hands.</span>
                      </p>
                    </div>
                    <p className="mt-3 lg:mt-2 text-[14px] leading-[1.5] text-heading/72 [text-wrap:pretty]">We&apos;ll ask how you invoice now, then give you a fixed set-up price and a fixed monthly price before anything starts. No{"\u00a0"}obligation.</p>
                    <button type="button" onClick={startAgain} className="mt-1 lg:mt-0.5 -ml-1 px-1 inline-flex items-center h-11 text-[14px] font-semibold text-heading underline decoration-heading/30 underline-offset-4 hover:decoration-heading cursor-pointer">
                      Start again
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <p className="mt-6 lg:mt-4 max-w-[440px] lg:max-w-none mx-auto text-[13px] leading-[1.5] text-body [text-wrap:pretty]">
              {/* never "a made-up example for <their business>": that reads as if their business is the made-up part */}
              A made-up customer and invoice.
            </p>
          </div>

          {/* right, on wide screens: the phone */}
          {/* the same top at every step, step 5 included */}
          <div inert={s.step === 5} className="hidden lg:flex flex-col items-center gap-2 self-start mt-[16px] sticky top-[80px]">
            <Whose owner={s.owner} reduce={reduce} />
            <div style={{ zoom: fit }}>
              <Device s={s} time={statusTime}>{wide ? screen(true) : null}</Device>
            </div>
          </div>
        </div>
        {/* the one live region, last in the page (see `said`) */}
        <p className="sr-only" aria-live="polite">{said}</p>
      </main>
      </DatesCtx.Provider>
    </JobCtx.Provider>
  );
}
