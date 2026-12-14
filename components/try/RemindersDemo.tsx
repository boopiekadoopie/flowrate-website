"use client";
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, useTransform } from "framer-motion";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Fingertip, HdPhone, HomeBar, StatusBar, SYS } from "@/components/kit/Device";
import { useTimers } from "@/components/playground/kit";
import { Check, PrimaryButton } from "@/components/ui";
import { WHATSAPP_NUMBER } from "@/lib/site";
import { useReduceAfterMount } from "@/lib/useReduceAfterMount";

/* the job on the invoice (?j=), so each link fits the prospect's trade */
const JobCtx = createContext("Borehole pump repair");

/*
 * /try/reminders: a payment reminder, tapped through as the prospect's own customer.
 * Nothing is sent or saved: every tap only changes local state. ?b= and ?n= put the prospect's business and a
 * customer's first name into the messages (the page passes them in already trimmed; React escapes them).
 * ?play=1 runs the whole flow on its own as a seamless loop, for recording the fallback video.
 *
 * Motion (motion-design-system, notes in the scratchpad DESIGN.md): Land (bubbles rise 12 px, spring), Sheet-up
 * (pay page and invoice detail), Lift-swap (customer phone <-> your phone, step text), Settle (Pay button turns
 * into "Paid" in place), Reorder (the row slides to Paid, the total counts down). Reduced motion = final states.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const LAND = { type: "spring", stiffness: 420, damping: 32 } as const;
const r = (v: number) => "R" + Math.round(v).toLocaleString("en-US");

const AMOUNT = 6200;
const OTHERS = 1850 + 12400; // the two invoices still waiting: owed goes 20,450 -> 14,250

type Step = 1 | 2 | 3 | 4 | 5;
type Msg = "reminder" | "receipt";
type S = { step: Step; msgs: Msg[]; sheet: boolean; paid: boolean; owner: boolean; moved: boolean; detail: boolean };
type Target = "payInvoice" | "pay" | "done" | "row";

const START: S = { step: 1, msgs: [], sheet: false, paid: false, owner: false, moved: false, detail: false };
/* where each chapter starts when you jump to it (jumping fills in the earlier steps) */
const AT: Record<Step, S> = {
  1: { ...START, msgs: ["reminder"] },
  2: { ...START, step: 2, msgs: ["reminder"], sheet: true },
  3: { ...START, step: 3, msgs: ["reminder"], sheet: true, paid: true },
  4: { step: 4, msgs: ["reminder", "receipt"], sheet: false, paid: true, owner: true, moved: false, detail: false },
  5: { step: 5, msgs: ["reminder", "receipt"], sheet: false, paid: true, owner: true, moved: true, detail: true },
};

type Copy = { tab: string; title: string; story: string; task: string; doneText: string; why: string; target: Target };
const copy = (b: string, n: string): Record<1 | 2 | 3 | 4, Copy> => ({
  1: {
    tab: "Reminder",
    title: "Your customer gets a reminder",
    story: `When an invoice is late, this lands on your customer's WhatsApp. It comes from ${b}, with the amount and a button to pay.`,
    task: "Tap Pay invoice, the way your customer would.",
    doneText: "The invoice opened.",
    why: "Nobody has to remember to chase. It goes out by itself, every week, until the invoice is paid.",
    target: "payInvoice",
  },
  2: {
    tab: "Paying",
    title: "One tap to pay",
    story: "The button opens the invoice, with the amount and one button to pay it.",
    task: "Tap Pay R6,200.",
    doneText: "Paid.",
    why: "Your customer doesn't have to look for your bank details or ask how much they owe.",
    target: "pay",
  },
  3: {
    tab: "Thank-you",
    title: "Paid, and thanked",
    story: "The moment it's paid, a thank-you goes to your customer in the same chat.",
    task: "Tap Done to go back to the chat.",
    doneText: "The thank-you arrived.",
    why: "Your customer knows the money went through. Nobody has to phone to check.",
    target: "done",
  },
  4: {
    tab: "Your view",
    title: "You see it's paid",
    story: "On your phone, the invoice moves to Paid in full and its reminders stop.",
    task: `Tap ${n}'s invoice to see what happened.`,
    doneText: "Every reminder and the payment, in one place.",
    why: "No checking the bank and crossing names off a list. A paid invoice stops by itself.",
    target: "row",
  },
});

/* ------------------------------------------------------------------ icons */
const Ext = () => (
  <svg viewBox="0 0 16 16" className="w-[13px] h-[13px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" />
  </svg>
);
const Lock = () => (
  <svg viewBox="0 0 16 16" className="w-[11px] h-[11px]" fill="currentColor" aria-hidden>
    <path d="M4.5 7V5.2a3.5 3.5 0 0 1 7 0V7h.5a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.6 0h3.8V5.2a1.9 1.9 0 0 0-3.8 0z" />
  </svg>
);
const Shop = () => (
  <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden>
    <path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5c0 1.4 1.1 2.5 2.7 2.5S9.3 10.9 9.3 9.5c0 1.4 1.2 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1.1 2.5 2.6 2.5S20 10.9 20 9.5M5.5 12v8h13v-8M10 20v-4.5h4V20" />
  </svg>
);
const Hand = () => (
  <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M7.5 9.5V3.8a1.3 1.3 0 0 1 2.6 0v5M10.1 8.2V7a1.3 1.3 0 0 1 2.6 0v2M12.7 8.6a1.3 1.3 0 0 1 2.6 0v3.6a5.3 5.3 0 0 1-5.3 5.3h-.6a5 5 0 0 1-4-2l-2.2-3a1.3 1.3 0 0 1 2-1.6l2.7 2.4" />
  </svg>
);
const Said = () => (
  <svg viewBox="0 0 16 16" className="w-[14px] h-[14px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
    <path d="M2.5 4.2c0-1 .8-1.7 1.7-1.7h7.6c1 0 1.7.8 1.7 1.7v5.1c0 1-.8 1.7-1.7 1.7H7l-3 2.5V11h0c-.9 0-1.5-.8-1.5-1.7z" />
  </svg>
);
const Tick = () => (
  <svg viewBox="0 0 16 16" className="w-[14px] h-[14px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 8.5l3 3 7-7.5" />
  </svg>
);
const PhoneIcon = () => (
  <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
    <rect x="4" y="1.5" width="8" height="13" rx="2" />
    <path d="M7 12.2h2" strokeLinecap="round" />
  </svg>
);

/* ------------------------------------------------------------------ the tap target: outline + fingertip */
function Tap({ id, hl, tap, children, className = "", radius = "rounded-[12px]" }: { id: Target; hl: Target | null; tap: { k: Target; down: boolean } | null; children: ReactNode; className?: string; radius?: string }) {
  const on = hl === id;
  const finger = tap?.k === id;
  return (
    <div data-tap={id} className={`relative ${radius} transition-shadow duration-300 ${on ? "shadow-[0_0_0_2.5px_#101828,0_0_0_6px_rgba(16,24,40,0.14)]" : ""} ${className}`}>
      {children}
      <span className="pointer-events-none absolute left-1/2 top-1/2 w-0 h-0">
        <Fingertip show={finger} down={!!tap?.down && finger} />
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ the customer's chat */
function Bubble({ children, time, reduce, footer }: { children: ReactNode; time: string; reduce: boolean; footer?: ReactNode }) {
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={LAND}
      style={{ transformOrigin: "0% 100%" }}
      className="self-start w-[88%] max-w-[300px] rounded-[12px] rounded-tl-[4px] bg-white shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]"
    >
      <p className="px-2.5 pt-2 text-[13.5px] leading-[1.42] text-[#111B21] [overflow-wrap:anywhere]">{children}</p>
      <p className="px-2.5 pb-1.5 pt-0.5 text-right text-[10.5px] text-[#667781] tabular-nums">{time}</p>
      {footer}
    </motion.div>
  );
}

function ChatScreen({ b, n, s, hl, tap, reduce, onPayInvoice }: { b: string; n: string; s: S; hl: Target | null; tap: { k: Target; down: boolean } | null; reduce: boolean; onPayInvoice: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col" style={{ fontFamily: SYS }}>
      <div className="shrink-0 flex items-center gap-2.5 px-3 h-[54px] bg-[#F6F6F6] border-b border-black/[0.07]">
        <svg viewBox="0 0 10 18" className="w-[9px] h-[16px] shrink-0 text-[#1DAA61]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8.5 1.5 1.5 9l7 7.5" /></svg>
        <span className="w-9 h-9 shrink-0 rounded-[10px] bg-[#DFE5E7] text-[#54656F] flex items-center justify-center"><Shop /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-[#111B21] truncate leading-tight">{b}</span>
          <span className="block text-[11.5px] text-[#667781] leading-tight mt-0.5">Business account</span>
        </span>
      </div>

      <div className="relative flex-1 min-h-0 bg-[#EFEAE2] flex flex-col gap-2 px-2.5 pb-3 pt-3 overflow-hidden">
        <span className="self-center mb-1 rounded-[7px] bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#54656F] shadow-[0_1px_0.5px_rgba(11,20,26,0.1)]">Today</span>
        {s.msgs.includes("reminder") && (
          <Bubble
            time="09:00"
            reduce={reduce}
            footer={
              <Tap id="payInvoice" hl={hl} tap={tap} radius="rounded-b-[12px]">
                <button
                  type="button"
                  onClick={onPayInvoice}
                  className="w-full h-10 border-t border-black/[0.08] flex items-center justify-center gap-1.5 text-[14px] font-medium text-[#027EB5] cursor-pointer rounded-b-[12px] hover:bg-black/[0.02]"
                >
                  <Ext />
                  Pay invoice
                </button>
              </Tap>
            }
          >
            Hi {n}, this is a friendly reminder from {b} that invoice 0527 for R6,200 is still open. You can pay securely with the button below. If you&apos;ve already paid, please ignore this message. Thank you!
          </Bubble>
        )}
        {s.msgs.includes("receipt") && (
          <Bubble time="09:04" reduce={reduce}>
            Payment received, thank you. Invoice 0527 from {b} is paid in full.
          </Bubble>
        )}
      </div>

      <div className="shrink-0 flex items-center gap-2 px-2.5 h-[52px] bg-[#F6F6F6] border-t border-black/[0.07]">
        <svg viewBox="0 0 20 20" className="w-5 h-5 shrink-0 text-[#54656F]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M10 4v12M4 10h12" /></svg>
        <span className="flex-1 h-[34px] rounded-[17px] bg-white border border-black/[0.08] px-3 flex items-center text-[13.5px] text-[#8696A0]">Message</span>
        <span className="w-[34px] h-[34px] shrink-0 rounded-[10px] bg-[#1DAA61] text-white flex items-center justify-center" aria-hidden>
          <svg viewBox="0 0 20 20" className="w-[15px] h-[15px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="7" y="2.5" width="6" height="10" rx="3" /><path d="M4.5 10a5.5 5.5 0 0 0 11 0M10 15.5v2.5" /></svg>
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the pay page (opens over the chat) */
function PaySheet({ b, n, s, hl, tap, reduce, onPay, onDone }: { b: string; n: string; s: S; hl: Target | null; tap: { k: Target; down: boolean } | null; reduce: boolean; onPay: () => void; onDone: () => void }) {
  const job = useContext(JobCtx);
  return (
    <motion.div
      key="sheet"
      initial={reduce ? false : { y: "102%" }}
      animate={{ y: 0 }}
      exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { y: "102%", transition: { duration: 0.28, ease: "easeInOut" } }}
      transition={{ duration: 0.38, ease: EASE }}
      className="absolute inset-x-0 bottom-0 top-[10px] z-20 flex flex-col rounded-t-[14px] bg-[#F2F2F7] shadow-[0_-8px_24px_rgba(16,24,40,0.18)] overflow-hidden"
      style={{ fontFamily: SYS }}
    >
      <div className="shrink-0 h-11 px-2 grid grid-cols-[64px_1fr_64px] items-center bg-white border-b border-black/[0.07]">
        <Tap id="done" hl={hl} tap={tap} className="justify-self-start" radius="rounded-[9px]">
          <button type="button" onClick={onDone} className="h-8 px-2 text-[15px] font-semibold text-[#007AFF] cursor-pointer">
            Done
          </button>
        </Tap>
        <span className="justify-self-center flex items-center gap-1 text-[11.5px] text-[#3C3C43]/70 whitespace-nowrap">
          <Lock />
          Secure payment page
        </span>
        <span />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-4">
        <div className="rounded-[16px] bg-white border border-[#E4E7EC] px-4 pt-4 pb-4">
          <p className="text-[15px] font-bold text-[#101828] leading-snug [overflow-wrap:anywhere]">{b}</p>
          <p className="text-[13px] text-[#667085] mt-0.5 [overflow-wrap:anywhere]">Invoice 0527 for {n}</p>
          <p className="mt-3.5 text-[36px] font-extrabold tracking-[-0.02em] text-[#101828] tabular-nums leading-none">R6,200</p>
          <p className="mt-1.5 text-[13px] text-[#667085]">{s.paid ? "Paid in full" : "Amount due"}</p>
          <div className="mt-3.5 text-[13.5px]">
            <div className="flex justify-between gap-3 py-2.5 border-t border-[#E4E7EC]"><span className="text-[#667085]">Invoice</span><span className="text-[#101828] font-medium tabular-nums">0527</span></div>
            <div className="flex justify-between gap-3 py-2.5 border-t border-[#E4E7EC]"><span className="text-[#667085]">For</span><span className="text-[#101828] font-medium text-right [overflow-wrap:anywhere]">{job}</span></div>
          </div>
          <Tap id="pay" hl={hl} tap={tap} className="mt-3">
            <button
              type="button"
              onClick={onPay}
              disabled={s.paid}
              className={`w-full h-[50px] rounded-[12px] font-bold text-[16px] flex items-center justify-center gap-2 transition-colors duration-300 ${s.paid ? "bg-[#EAF8E6] text-[#1D6B2B] cursor-default" : "bg-[#101828] text-white cursor-pointer hover:bg-black"}`}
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
        <p className="mt-3 text-center text-[11.5px] text-[#667085]">Demo only: no money moves.</p>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ your phone: the owner's list */
function Owed({ moved, reduce }: { moved: boolean; reduce: boolean }) {
  const mv = useMotionValue(moved ? OTHERS : OTHERS + AMOUNT);
  const text = useTransform(mv, r);
  useEffect(() => {
    const to = moved ? OTHERS : OTHERS + AMOUNT;
    if (reduce) { mv.set(to); return; }
    const c = animate(mv, to, { duration: 0.5, ease: EASE });
    return () => c.stop();
  }, [moved, reduce, mv]);
  return <motion.span className="tabular-nums">{text}</motion.span>;
}

type Row = { id: string; who: string; inv: string; amount: number; line: string };

function RowCard({ row, paid, reduce, chip, fresh = false }: { row: Row; paid: boolean; reduce: boolean; chip?: ReactNode; fresh?: boolean }) {
  return (
    <motion.div
      layoutId={reduce ? undefined : `row-${row.id}`}
      layout={reduce ? false : "position"}
      initial={fresh && !reduce ? { backgroundColor: "#EAF8E6" } : false}
      animate={{ backgroundColor: "#FFFFFF" }}
      transition={{ duration: 0.38, ease: EASE, backgroundColor: { duration: 1.4, delay: 0.5, ease: "easeOut" } }}
      className="rounded-[12px] bg-white border border-[#E4E7EC] px-3 py-2.5 flex items-center gap-3"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold text-[#101828] truncate">{row.who}</span>
        <span className="block text-[11.5px] text-[#667085] truncate mt-0.5">{paid ? "Reminders stopped" : row.line}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-[14px] font-bold text-[#101828] tabular-nums">{r(row.amount)}</span>
        {chip}
      </span>
    </motion.div>
  );
}

function OwnerScreen({ b, n, s, hl, tap, reduce, onRow }: { b: string; n: string; s: S; hl: Target | null; tap: { k: Target; down: boolean } | null; reduce: boolean; onRow: () => void }) {
  const job = useContext(JobCtx);
  const mine: Row = { id: "0527", who: n, inv: "0527", amount: AMOUNT, line: "Next reminder Monday" };
  const waiting: Row[] = [
    { id: "0531", who: "Thandi M.", inv: "0531", amount: 1850, line: "Next reminder Thursday" },
    { id: "0524", who: "Van Wyk Farms", inv: "0524", amount: 12400, line: "Next reminder Friday" },
  ];
  const paidBefore: Row = { id: "0519", who: "Kgosi Builders", inv: "0519", amount: 3600, line: "" };
  const paidChip = (
    <span className="mt-0.5 inline-flex items-center h-[18px] px-1.5 rounded-[5px] bg-[#EAF8E6] text-[#1D6B2B] text-[10.5px] font-bold whitespace-nowrap">Paid in full</span>
  );
  const mineCard = (
    <Tap id="row" hl={hl} tap={tap}>
      <button type="button" onClick={onRow} disabled={!s.moved} className="block w-full text-left cursor-pointer disabled:cursor-default">
        <RowCard row={mine} paid={s.moved} reduce={reduce} chip={s.moved ? paidChip : undefined} fresh={s.moved} />
      </button>
    </Tap>
  );
  return (
    <div className="absolute inset-0 flex flex-col bg-[#F4F4F2] text-[#101828]">
      <div className="shrink-0 px-4 pt-3 pb-3.5 bg-white border-b border-[#E4E7EC]">
        <p className="text-[16px] font-bold truncate">{b}</p>
        <div className="mt-2 flex items-end justify-between gap-3">
          <span className="text-[12px] text-[#667085]">Owed to you</span>
          <span className="text-[24px] font-extrabold tracking-[-0.02em] leading-none"><Owed moved={s.moved} reduce={reduce} /></span>
        </div>
      </div>
      <LayoutGroup>
        <div className="flex-1 min-h-0 overflow-hidden px-3 pt-3 space-y-2">
          <p className="px-1 text-[12px] font-semibold text-[#667085]">Still to pay</p>
          {!s.moved && mineCard}
          {waiting.map((w) => <RowCard key={w.id} row={w} paid={false} reduce={reduce} />)}
          <p className="px-1 pt-2 text-[12px] font-semibold text-[#667085]">Paid</p>
          {s.moved && mineCard}
          <RowCard row={paidBefore} paid reduce={reduce} chip={paidChip} />
        </div>
      </LayoutGroup>

      <AnimatePresence>
        {s.detail && (
          <motion.div
            key="detail"
            initial={reduce ? false : { y: "102%" }}
            animate={{ y: 0 }}
            exit={{ y: "102%", transition: { duration: 0.28, ease: "easeInOut" } }}
            transition={{ duration: 0.38, ease: EASE }}
            className="absolute inset-x-0 bottom-0 z-20 rounded-t-[16px] bg-white border-t border-[#E4E7EC] shadow-[0_-10px_28px_rgba(16,24,40,0.16)] px-4 pt-4 pb-6"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-[15px] font-bold truncate">{n}</span>
                <span className="block text-[12px] text-[#667085] mt-0.5">Invoice 0527 · {job}</span>
              </span>
              <span className="shrink-0 text-[17px] font-extrabold tabular-nums">R6,200</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <span className="inline-flex items-center h-[22px] px-2 rounded-[6px] bg-[#EAF8E6] text-[#1D6B2B] text-[11.5px] font-bold">Paid in full</span>
              <span className="inline-flex items-center h-[22px] px-2 rounded-[6px] bg-[#F2F4F7] text-[#344054] text-[11.5px] font-semibold">Reminders stopped</span>
            </div>
            <ol className="mt-3.5 space-y-2.5">
              {(
                [
                  ["Last Monday, 09:00", "Reminder sent", "said"],
                  ["Today, 09:00", "Reminder sent", "said"],
                  ["Today, 09:04", "Paid on the pay page", "paid"],
                  ["Today, 09:04", `Thank-you sent to ${n}`, "said"],
                ] as const
              ).map(([when, what, kind], i) => (
                <motion.li
                  key={i}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, ease: EASE, delay: reduce ? 0 : 0.18 + i * 0.06 }}
                  className="flex items-start gap-2.5"
                >
                  <span className={`mt-px shrink-0 ${i >= 2 ? "text-[#1D6B2B]" : "text-[#98A2B3]"}`}>{kind === "paid" ? <Tick /> : <Said />}</span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold leading-tight [overflow-wrap:anywhere]">{what}</span>
                    <span className="block text-[11.5px] text-[#667085] leading-tight mt-0.5">{when}</span>
                  </span>
                </motion.li>
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------ the screen: customer's chat or your phone */
function Screen(props: { b: string; n: string; s: S; hl: Target | null; tap: { k: Target; down: boolean } | null; reduce: boolean; act: (t: Target) => void }) {
  const { b, n, s, hl, tap, reduce, act } = props;
  return (
    <AnimatePresence mode="wait" initial={false}>
      {s.owner ? (
        <motion.div
          key="owner"
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -10, transition: { duration: 0.22 } }}
          transition={{ duration: 0.34, ease: EASE }}
          className="absolute inset-0"
        >
          <OwnerScreen b={b} n={n} s={s} hl={hl} tap={tap} reduce={reduce} onRow={() => act("row")} />
        </motion.div>
      ) : (
        <motion.div
          key="chat"
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -10, transition: { duration: 0.22 } }}
          transition={{ duration: 0.34, ease: EASE }}
          className="absolute inset-0"
        >
          <ChatScreen b={b} n={n} s={s} hl={hl} tap={tap} reduce={reduce} onPayInvoice={() => act("payInvoice")} />
          <AnimatePresence>
            {s.sheet && <PaySheet b={b} n={n} s={s} hl={hl} tap={tap} reduce={reduce} onPay={() => act("pay")} onDone={() => act("done")} />}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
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

/* wide = the two-column layout with the real phone; below that the screen is a framed card. The server and the
   first render say "narrow", so the screen mounts once, in one place (shared layout ids must not exist twice). */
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

const PHONE_H = 660;

function Device({ s, children, time }: { s: S; children: ReactNode; time: string }) {
  return (
    <HdPhone w={312} h={PHONE_H} screen={s.owner ? "#F4F4F2" : "#F6F6F6"}>
      <div className="absolute inset-0 text-[#101828]" data-theme="light">
        <div className={`absolute inset-x-0 top-0 transition-colors duration-300 ${s.owner ? "bg-white" : "bg-[#F6F6F6]"}`}>
          <StatusBar time={time} h={46} />
        </div>
        <div className="absolute inset-x-0 top-[46px] bottom-0">{children}</div>
      </div>
      <HomeBar />
    </HdPhone>
  );
}

function WhoseLabel({ owner }: { owner: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-paper border border-line text-[13px] font-semibold text-heading">
      <PhoneIcon />
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={owner ? "you" : "them"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2, ease: EASE }}>
          {owner ? "Your phone" : "Your customer's phone"}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ------------------------------------------------------------------ the page */
export function RemindersDemo({ b, n, j, play, named }: { b: string; n: string; j: string; play: boolean; named: boolean }) {
  const reduce = useReduceAfterMount();
  const [s, setS] = useState<S>(START);
  const [tap, setTap] = useState<{ k: Target; down: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const { later, clear } = useTimers();
  const C = copy(b, n);
  const barRef = useRef<HTMLOListElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const seenStep = useRef<Step>(1);

  /* guided: the reminder lands a moment after the page opens */
  useEffect(() => {
    if (play) return;
    const t = setTimeout(() => setS((p) => (p.step === 1 && p.msgs.length === 0 ? { ...p, msgs: ["reminder"] } : p)), reduce ? 0 : 700);
    return () => clearTimeout(t);
  }, [play, reduce]);

  /* step 4 opens on your phone; a beat later the invoice slides to Paid */
  useEffect(() => {
    if (play || s.step !== 4 || s.moved) return;
    const t = setTimeout(() => setS((p) => (p.step === 4 ? { ...p, moved: true } : p)), reduce ? 0 : 900);
    return () => clearTimeout(t);
  }, [play, s.step, s.moved, reduce]);

  /* every tap shows its result first ("Done"), then the next step slides in */
  const act = useCallback(
    (t: Target) => {
      if (play) return;
      if (t === "payInvoice") {
        setS((p) => (!p.sheet && !p.owner && p.msgs.includes("reminder") ? { ...p, sheet: true } : p));
        later(reduce ? 0 : 900, () => setS((p) => (p.sheet && p.step === 1 ? { ...p, step: 2 } : p)));
      } else if (t === "pay") {
        setS((p) => (p.sheet && !p.paid ? { ...p, paid: true } : p));
        later(reduce ? 0 : 1100, () => setS((p) => (p.paid && p.sheet && p.step === 2 ? { ...p, step: 3 } : p)));
      } else if (t === "done") {
        /* closing the page without paying goes back to the reminder */
        setS((p) => (p.sheet ? { ...p, sheet: false, step: p.paid ? p.step : 1 } : p));
        later(reduce ? 0 : 420, () => setS((p) => (p.paid && !p.sheet && !p.msgs.includes("receipt") ? { ...p, msgs: [...p.msgs, "receipt"] } : p)));
      } else if (t === "row") {
        setS((p) => (p.owner && p.moved ? { ...p, detail: true } : p));
      }
    },
    [play, later, reduce],
  );

  const stepDone = (k: Step) =>
    k === 1 ? s.sheet || s.step > 1 : k === 2 ? s.paid : k === 3 ? s.paid && !s.sheet && s.msgs.includes("receipt") : k === 4 ? s.detail : false;

  const cur = s.step === 5 ? null : (s.step as 1 | 2 | 3 | 4);
  const hl: Target | null = play || !cur || stepDone(cur) || busy ? null : cur === 4 && !s.moved ? null : C[cur].target;

  /* Show me: the fingertip lands on the exact thing, presses, and the real action runs on the lift */
  const showMe = () => {
    if (!cur || busy) return;
    const k = C[cur].target;
    if (reduce) { act(k); return; }
    setBusy(true);
    setTap({ k, down: false });
    later(380, () => setTap({ k, down: true }));
    later(620, () => { act(k); setTap(null); setBusy(false); });
  };

  const goTo = (k: Step) => {
    clear();
    setTap(null);
    setBusy(false);
    setS(AT[k]);
  };
  const next = () => {
    if (s.step === 3) goTo(4);
    else if (s.step === 4) setS((p) => ({ ...p, step: 5 }));
  };

  /* on phones, when the step changes, bring the steps bar, the task and the screen into view (or the closing card) */
  const wide = useWide();
  useEffect(() => {
    if (play || wide || seenStep.current === s.step) return;
    seenStep.current = s.step;
    /* the closing card mounts after the last step card has left, so wait for it (html has scroll-padding-top) */
    const t = setTimeout(() => {
      const el = s.step === 5 ? endRef.current : barRef.current;
      el?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }, s.step === 5 ? 280 : 0);
    return () => clearTimeout(t);
  }, [s.step, play, wide, reduce]);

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
  const fit = useFit(PHONE_H, play ? 220 : 190);
  const screen = <Screen b={b} n={n} s={view} hl={hl} tap={still ? null : tap} reduce={reduce} act={act} />;

  /* ---------------- play layout: the phone and a caption, nothing else */
  if (play) {
    const caps = ["Your customer gets a reminder", "One tap to pay", "Paid, and thanked", "You see it's paid. Reminders stop."];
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
            <Device s={view} time={statusTime}>{screen}</Device>
          </div>
          <p className="text-[14px] font-semibold text-muted">flowrate.agency</p>
        </motion.div>
      </main>
    );
  }

  /* ---------------- guided layout */
  const waText = named ? `Hi Andrew, I tried the payment reminder demo. I'd like reminders like this for ${b}.` : "Hi Andrew, I tried the payment reminder demo. I'd like reminders like this for my business.";
  const waHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waText)}`;
  const steps: (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];

  /* the task: what to tap, with Show me (or Next once it's done). On phones it sits right above the screen. */
  const task = (k: 1 | 2 | 3 | 4, compact: boolean) => {
    const done = stepDone(k);
    const btn = !done ? (
      <button
        type="button"
        onClick={showMe}
        disabled={busy || (k === 4 && !s.moved) || (k === 1 && s.msgs.length === 0)}
        className="shrink-0 inline-flex items-center gap-2 h-10 px-3.5 sm:px-4 rounded-lg border border-line-strong bg-paper text-heading text-[14px] font-semibold cursor-pointer hover:bg-soft disabled:opacity-50 disabled:cursor-default"
      >
        <Hand />
        Show me
      </button>
    ) : k >= 3 ? (
      <button
        type="button"
        onClick={next}
        className="shrink-0 inline-flex items-center gap-2 h-10 px-3.5 sm:px-4 rounded-lg bg-carbon text-white dark:bg-white dark:text-[#101828] text-[14px] font-bold cursor-pointer"
      >
        {compact ? "Next" : k === 3 ? "Next: your view" : "Next"}
        <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden><path d="M3 10h13m0 0l-5-5m5 5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    ) : null;
    return (
      <div className={`rounded-xl border transition-colors duration-300 ${done ? "border-[#BFE5C3] bg-ok-bg dark:bg-[#12301A] dark:border-[#1D6B2B]" : compact ? "border-line bg-paper" : "border-line bg-soft"} ${compact ? "min-h-[68px] px-3.5 py-2.5 flex items-center gap-3" : "px-3.5 py-3"}`}>
        <div className="min-w-0 flex-1">
          <p className={`text-[13px] font-bold ${done ? "text-ok dark:text-[#7EDC8A]" : "text-heading"}`}>
            {compact ? `Step ${k} of 4 · ` : ""}
            {done ? "Done" : "Your turn"}
          </p>
          <p className="mt-0.5 text-[15px] leading-snug text-heading [overflow-wrap:anywhere]">{done ? C[k].doneText : C[k].task}</p>
        </div>
        {btn && (compact ? btn : <div className="mt-2.5">{btn}</div>)}
      </div>
    );
  };

  return (
    <JobCtx.Provider value={j}>
    <main className="bg-canvas min-h-svh">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-8 pt-[88px] sm:pt-28 lg:pt-24 pb-10 lg:grid lg:grid-cols-[minmax(0,560px)_auto] lg:justify-center lg:gap-x-20 xl:gap-x-28 lg:items-start">
        {/* left: what's happening, and what to tap */}
        <div className="lg:pt-6">
          <motion.h1
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="font-display uppercase text-heading text-[27px] sm:text-[36px] lg:text-[34px] xl:text-[40px] leading-[1.04] tracking-[-0.02em] [text-wrap:balance]"
          >
            What your customers get when an invoice is late
          </motion.h1>
          <p className="mt-3 sm:mt-4 text-[15.5px] sm:text-[17px] leading-[1.55] text-body [text-wrap:pretty]">
            A friendly reminder on WhatsApp from <span className="font-semibold text-heading [overflow-wrap:anywhere]">{b}</span>, every week until it&apos;s paid. Tap through it as your customer. It takes about a minute.
          </p>

          {/* chapters */}
          <ol ref={barRef} className="mt-5 sm:mt-7 flex sm:grid sm:grid-cols-4 gap-1.5" aria-label="Steps">
            {steps.map((k) => {
              const done = s.step === 5 || stepDone(k) || s.step > k;
              const now = s.step === k;
              return (
                <li key={k} className={now ? "flex-1 min-w-0" : "shrink-0"}>
                  <button
                    type="button"
                    onClick={() => goTo(k)}
                    aria-current={now ? "step" : undefined}
                    className={`w-full h-full text-left rounded-[10px] px-2 sm:px-2.5 py-2 flex items-center gap-2 transition-colors cursor-pointer ${now ? "bg-paper ring-1 ring-line shadow-[0_1px_2px_rgba(16,24,40,0.05)]" : "hover:bg-paper/60"}`}
                  >
                    <span className={`w-6 h-6 shrink-0 rounded-[7px] flex items-center justify-center text-[12px] font-bold ${done ? "bg-ok text-white" : now ? "bg-heading text-paper" : "bg-line text-muted"}`}>
                      {done ? <Check className="w-3.5 h-3.5" /> : k}
                    </span>
                    <span className={`${now ? "block" : "hidden sm:block"} min-w-0 truncate text-[13px] font-semibold leading-tight whitespace-nowrap ${now || done ? "text-heading" : "text-muted"}`}>{C[k].tab}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          {/* phones: the task, then the screen right under it */}
          {!wide && (
            <div className="lg:hidden max-w-[460px] mx-auto">
              {cur && (
                <div className="mt-3" aria-live="polite">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={cur}
                      initial={reduce ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -8, transition: { duration: 0.18 } }}
                      transition={{ duration: 0.3, ease: EASE }}
                    >
                      {task(cur, true)}
                    </motion.div>
                  </AnimatePresence>
                </div>
              )}
              <div className="mt-3 relative w-full h-[clamp(420px,calc(100svh-220px),540px)] rounded-[24px] overflow-hidden border border-line bg-[#F6F6F6] shadow-[0_18px_40px_-12px_rgba(16,24,40,0.25)] [isolation:isolate]" data-theme="light">
                {screen}
              </div>
            </div>
          )}

          {/* the step card (phones: under the screen, without the task) */}
          <div ref={endRef} className="mt-3 max-w-[460px] lg:max-w-none mx-auto" aria-live={wide ? "polite" : undefined}>
            <AnimatePresence mode="wait" initial={false}>
              {cur ? (
                <motion.div
                  key={cur}
                  initial={reduce ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -10, transition: { duration: 0.2 } }}
                  transition={{ duration: 0.34, ease: EASE }}
                  className="rounded-2xl bg-paper border border-line p-4 sm:p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                >
                  <h2 className="text-[20px] sm:text-[24px] font-bold text-heading leading-tight">{C[cur].title}</h2>
                  <p className="mt-1.5 text-[15px] sm:text-[16px] leading-[1.55] text-body [overflow-wrap:anywhere]">{C[cur].story}</p>
                  <div className="hidden lg:block mt-4">{task(cur, false)}</div>
                  <p className="mt-3 lg:mt-3.5 text-[14px] leading-[1.5] text-body">
                    <span className="font-semibold text-heading">Why it helps: </span>
                    {C[cur].why}
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="end"
                  initial={reduce ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.34, ease: EASE }}
                  className="rounded-2xl bg-paper border border-line p-5 sm:p-7 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                >
                  <h2 className="font-display uppercase text-heading text-[24px] sm:text-[32px] leading-[1.06] tracking-[-0.02em] [text-wrap:balance] [overflow-wrap:anywhere]">
                    {named ? `Want this for ${b}?` : "Want this for your business?"}
                  </h2>
                  <p className="mt-2.5 text-[15.5px] sm:text-[16.5px] leading-[1.55] text-body">
                    We build it around the way you already send invoices. A reminder goes out every week until the invoice is paid, then it stops by itself.
                  </p>
                  <ul className="mt-4 space-y-2.5 text-[15px] text-heading">
                    {["Your business name on every message", "One tap for your customer to pay", "You see who has paid at a glance"].map((t) => (
                      <li key={t} className="flex items-center gap-2.5">
                        <span className="w-6 h-6 shrink-0 rounded-[7px] bg-ok-bg text-ok dark:bg-[#12301A] dark:text-[#7EDC8A] flex items-center justify-center"><Check className="w-3.5 h-3.5" /></span>
                        {t}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <PrimaryButton href={waHref}>Message us on WhatsApp</PrimaryButton>
                    <button type="button" onClick={() => goTo(1)} className="text-[14px] font-semibold text-heading underline underline-offset-4 decoration-line-strong hover:decoration-heading cursor-pointer">
                      Start again
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* right, on wide screens: the phone */}
        <div className="hidden lg:flex flex-col items-center gap-3 sticky top-24">
          <WhoseLabel owner={s.owner} />
          <div style={{ zoom: fit }}>
            <Device s={s} time={statusTime}>{wide ? screen : null}</Device>
          </div>
        </div>
      </div>

      <p className="max-w-[1240px] mx-auto px-4 sm:px-8 pb-10 text-[13px] text-muted">
        {named ? `A made-up example for ${b}.` : "A made-up example."} Nothing you tap is sent or saved.
      </p>
    </main>
    </JobCtx.Provider>
  );
}
