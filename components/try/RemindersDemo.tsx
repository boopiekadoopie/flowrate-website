"use client";
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, useTransform } from "framer-motion";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { Fingertip, HomeBar, StatusBar, SYS } from "@/components/kit/Device";
import { useTimers } from "@/components/playground/kit";
import { Check } from "@/components/ui";
import { WHATSAPP_NUMBER } from "@/lib/site";
import { useReduceAfterMount } from "@/lib/useReduceAfterMount";

/* the job on the invoice (?j=), so each link fits the prospect's trade */
const JobCtx = createContext("Borehole pump repair");

/* No price on the page (Andrew, 14 Dec). Set to true to show the set-up price on the closing card. */
const SHOW_PRICE = false;

/*
 * /try/reminders: a payment reminder, tapped through as the prospect's own customer, then as the owner.
 * Nothing is sent or saved: every tap only changes local state. ?b= and ?n= put the prospect's business and a
 * customer's first name into the messages (the page passes them in already trimmed; React escapes them).
 * ?play=1 runs the whole flow on its own as a seamless loop, for recording the fallback video.
 *
 * Motion (motion-design-system, notes in the scratchpad DESIGN.md): Land (bubbles rise 12 px, spring), Sheet-up
 * (checkout and invoice detail rise over a 24% ink scrim), Lift-swap (customer phone <-> your phone, step text),
 * Settle (Pay turns into "Paid" in place), Reorder (the row slides to Paid, the total counts down).
 * Reduced motion keeps every change and drops only the movement.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const LAND = { type: "spring", stiffness: 420, damping: 32 } as const;
const r = (v: number) => "R" + Math.round(v).toLocaleString("en-US");

const AMOUNT = 6200;
const OTHERS = 1850 + 12400; // the two invoices still waiting: owed goes 20,450 -> 14,250

type Step = 1 | 2 | 3 | 4 | 5;
type K = 1 | 2 | 3 | 4;
type Msg = "reminder" | "receipt";
/* armed: the row is ready to tap (a beat after it lands); banner: "Now you're the owner"; opened: the detail was seen */
type S = { step: Step; msgs: Msg[]; sheet: boolean; paid: boolean; owner: boolean; moved: boolean; armed: boolean; banner: boolean; detail: boolean; opened: boolean };
type Target = "payInvoice" | "pay" | "done" | "row";
type TapState = { k: Target; down: boolean } | null;

const START: S = { step: 1, msgs: [], sheet: false, paid: false, owner: false, moved: false, armed: false, banner: false, detail: false, opened: false };
/* where each chapter starts when you jump to it (or swipe back to it) */
const AT: Record<Step, S> = {
  1: { ...START, msgs: ["reminder"] },
  2: { ...START, step: 2, msgs: ["reminder"], sheet: true },
  3: { ...START, step: 3, msgs: ["reminder"], sheet: true, paid: true },
  4: { ...START, step: 4, msgs: ["reminder", "receipt"], paid: true, owner: true, banner: true },
  5: { ...START, step: 5, msgs: ["reminder", "receipt"], paid: true, owner: true, moved: true, armed: true, detail: true, opened: true },
};

type Copy = { tab: string; title: string; story: string; task: string; doneText: string; why: string; target: Target };
const copy = (b: string, n: string, armed: boolean): Record<K, Copy> => ({
  1: {
    tab: "Reminder",
    title: "Your customer gets a reminder",
    story: `When an invoice is late, this lands on your customer's WhatsApp. It comes from ${b}, with the amount and a button to pay.`,
    task: "This went out by itself. Tap Pay invoice, as your customer would.",
    doneText: "The checkout opened.",
    why: "Nobody has to remember to chase. It goes out by itself, every week, until the invoice is paid.",
    target: "payInvoice",
  },
  2: {
    tab: "Payment",
    title: "One tap to pay",
    story: "The button opens a checkout for this one invoice, and the money goes straight to your account.",
    task: "Tap Pay R6,200.",
    doneText: "Paid. No bank details to look for.",
    why: "Your customer doesn't have to look for your bank details or ask how much they owe.",
    target: "pay",
  },
  3: {
    tab: "Thank-you",
    title: "Paid, and thanked",
    story: "The moment it's paid, a thank-you goes to your customer in the same chat.",
    task: "Tap Done to go back to the chat.",
    doneText: "The thank-you went out by itself. Nobody had to phone to check.",
    why: "Your customer knows the money went through, without having to ask.",
    target: "done",
  },
  4: {
    tab: "Your invoices",
    title: "You see it's paid",
    story: `Now you're the owner. On your phone, ${n}'s invoice moves to Paid and the reminders stop.`,
    task: armed ? `Tap ${n}'s invoice to see what happened.` : `Watch ${n}'s invoice.`,
    doneText: "Paid, thanked, reminders stopped. You didn't have to do a thing.",
    why: "No checking the bank and crossing names off a list. When they pay with the button, the reminders stop by themselves.",
    target: "row",
  },
});

const initials = (b: string) => {
  const w = b.split(/\s+/).filter(Boolean);
  const first = (x?: string) => (x ? Array.from(x)[0] ?? "" : "");
  return (first(w[0]) + first(w[1])).toUpperCase() || "?";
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
const Tick = ({ className = "w-[14px] h-[14px]" }: { className?: string }) => (
  <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 8.5l3 3 7-7.5" />
  </svg>
);
const PhoneIcon = () => (
  <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
    <rect x="4" y="1.5" width="8" height="13" rx="2" />
    <path d="M7 12.2h2" strokeLinecap="round" />
  </svg>
);
const ArrowR = () => (
  <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" aria-hidden>
    <path d="M3 10h13m0 0l-5-5m5 5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const WaGlyph = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="currentColor" aria-hidden>
    <path d="M12 2.2a9.8 9.8 0 0 0-8.5 14.7L2.2 21.8l5-1.3A9.8 9.8 0 1 0 12 2.2zm0 1.8a8 8 0 1 1-4.1 14.9l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 0 1 12 4z" />
    <path d="M9 7.3c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.2 5 4.4 2.5 1 3 .8 3.5.7.5 0 1.7-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.4l-2-1c-.3-.1-.5-.2-.7.1l-.9 1.2c-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.5.3-.5c.1-.2 0-.4 0-.5z" />
  </svg>
);

/* ------------------------------------------------------------------ the tap target: one 2 px ink ring + fingertip */
/* where the fingertip lands on each target: beside the label, never on it */
const FINGER: Record<Target, { left: string; top: string }> = {
  payInvoice: { left: "78%", top: "64%" },
  pay: { left: "80%", top: "66%" },
  done: { left: "92%", top: "88%" },
  row: { left: "66%", top: "62%" },
};
const ring = (on: boolean) => `outline-2 outline-offset-[3px] transition-[outline-color] duration-300 ${on ? "outline-[#101828]" : "outline-transparent"}`;

function Finger({ id, tap }: { id: Target; tap: TapState }) {
  const on = tap?.k === id;
  return (
    <span className="pointer-events-none absolute w-0 h-0" style={FINGER[id]}>
      <Fingertip show={on} down={!!tap?.down && on} />
    </span>
  );
}

function Tap({ id, hl, tap, children, className = "", radius = "rounded-[12px]" }: { id: Target; hl: Target | null; tap: TapState; children: ReactNode; className?: string; radius?: string }) {
  return (
    <div data-tap={id} className={`relative ${radius} ${ring(hl === id)} ${className}`}>
      {children}
      <Finger id={id} tap={tap} />
    </div>
  );
}

/* ------------------------------------------------------------------ the customer's chat */
function Bubble({ children, time, reduce, tail = false, footer }: { children: ReactNode; time: string; reduce: boolean; tail?: boolean; footer?: ReactNode }) {
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={LAND}
      style={{ transformOrigin: "0% 100%" }}
      className={`relative self-start ml-[7px] w-[86%] max-w-[300px] rounded-[10px] ${tail ? "rounded-tl-none" : ""} bg-white shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]`}
    >
      {tail && (
        <svg viewBox="0 0 8 13" className="absolute -left-[7px] top-0 w-2 h-[13px] text-white" fill="currentColor" aria-hidden>
          <path d="M8 0v10.5L.7 2.4C-.1 1.5.5 0 1.8 0z" />
        </svg>
      )}
      <p className="px-2.5 pt-1.5 text-[14px] leading-[1.38] text-[#111B21] [overflow-wrap:anywhere]">{children}</p>
      <p className="px-2.5 pb-1.5 text-right text-[11px] text-[#54656F] tabular-nums">{time}</p>
      {footer}
    </motion.div>
  );
}

function ChatScreen({ b, n, s, hl, tap, reduce, safe, onPayInvoice }: { b: string; n: string; s: S; hl: Target | null; tap: TapState; reduce: boolean; safe: boolean; onPayInvoice: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="shrink-0 flex items-center gap-2.5 px-3 h-[54px] bg-[#F6F6F6] border-b border-black/[0.07]">
        <svg viewBox="0 0 10 18" className="w-[9px] h-[16px] shrink-0 text-[#111B21] opacity-40" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8.5 1.5 1.5 9l7 7.5" /></svg>
        <span aria-hidden className="w-9 h-9 shrink-0 rounded-full bg-[#D5DDE3] text-[#33434D] text-[13px] font-semibold flex items-center justify-center">{initials(b)}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-[#111B21] truncate leading-tight">{b}</span>
          <span className="block text-[12px] text-[#54656F] leading-tight mt-0.5">Business account</span>
        </span>
      </div>

      {/* messages sit at the bottom, above the typing bar, like a real chat */}
      <div className="relative flex-1 min-h-0 bg-[#EFEAE2] flex flex-col justify-end gap-1.5 px-2.5 pb-3 pt-3 overflow-hidden">
        <span className="self-center mb-1 rounded-[7px] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#54656F] shadow-[0_1px_0.5px_rgba(11,20,26,0.1)]">Today</span>
        {s.msgs.includes("reminder") && (
          <Bubble
            time="09:00"
            reduce={reduce}
            tail
            footer={
              <Tap id="payInvoice" hl={hl} tap={tap} radius="rounded-b-[10px]">
                <button
                  type="button"
                  onClick={onPayInvoice}
                  className="w-full h-11 border-t border-black/[0.08] flex items-center justify-center gap-1.5 text-[14.5px] font-medium text-[#027EB5] cursor-pointer rounded-b-[10px] hover:bg-black/[0.02]"
                >
                  <Ext />
                  Pay invoice
                </button>
              </Tap>
            }
          >
            Hi {n}, this is a friendly reminder from {b} that invoice 0527 for R6,200 hasn&apos;t been paid yet. You can pay securely with the button below. If you&apos;ve already paid, please ignore this message. Thank you!
          </Bubble>
        )}
        {s.msgs.includes("receipt") && (
          <Bubble time="09:04" reduce={reduce}>
            Payment received, thank you. Invoice 0527 from {b} is paid in full.
          </Bubble>
        )}
      </div>

      {/* the typing bar: shown for realism, not part of the demo, so it's dimmed */}
      <div aria-hidden className={`shrink-0 bg-[#F6F6F6] border-t border-black/[0.07] ${safe ? "pb-[34px]" : ""}`}>
        <div className="h-[52px] px-2.5 flex items-center gap-2.5 text-[#54656F]">
          <svg viewBox="0 0 20 20" className="w-5 h-5 shrink-0 opacity-50" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M10 4v12M4 10h12" /></svg>
          <span className="flex-1 h-[34px] rounded-[17px] bg-white border border-black/[0.08] px-3 flex items-center text-[14px] text-[#54656F]/60">Message</span>
          <svg viewBox="0 0 20 20" className="w-5 h-5 shrink-0 opacity-50" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M2.5 6.5a1.5 1.5 0 0 1 1.5-1.5h2l1.3-2h5.4l1.3 2h2a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 15z" /><circle cx="10" cy="10.5" r="3.2" /></svg>
          <span className="w-[34px] h-[34px] shrink-0 rounded-full bg-[#1DAA61] text-white opacity-60 flex items-center justify-center">
            <svg viewBox="0 0 20 20" className="w-[15px] h-[15px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="7" y="2.5" width="6" height="10" rx="3" /><path d="M4.5 10a5.5 5.5 0 0 0 11 0M10 15.5v2.5" /></svg>
          </span>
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

/* ------------------------------------------------------------------ the checkout (a sheet over the dimmed chat) */
function PaySheet({ b, n, s, hl, tap, reduce, safe, payRef, doneRef, onPay, onDone }: { b: string; n: string; s: S; hl: Target | null; tap: TapState; reduce: boolean; safe: boolean; payRef: RefObject<HTMLButtonElement | null>; doneRef: RefObject<HTMLButtonElement | null>; onPay: () => void; onDone: () => void }) {
  const job = useContext(JobCtx);
  return (
    <motion.div
      role="dialog"
      aria-label="Secure checkout"
      initial={reduce ? false : { y: "105%" }}
      animate={{ y: 0 }}
      exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { y: "105%", transition: { duration: 0.28, ease: "easeInOut" } }}
      transition={{ duration: 0.38, ease: EASE }}
      className="absolute inset-x-0 bottom-0 z-20 max-h-[calc(100%-8px)] flex flex-col rounded-t-[14px] bg-[#F2F2F7] overflow-hidden"
    >
      <div className="shrink-0 flex justify-center pt-[6px]"><Grabber /></div>
      <div className="shrink-0 h-11 px-1.5 grid grid-cols-[72px_1fr_72px] items-center">
        <Tap id="done" hl={hl} tap={tap} className="justify-self-start" radius="rounded-[10px]">
          <button ref={doneRef} type="button" onClick={onDone} className="h-11 min-w-11 px-2.5 text-[16px] font-semibold text-[#0064D2] cursor-pointer rounded-[10px]">
            Done
          </button>
        </Tap>
        <span className="justify-self-center flex items-center gap-1.5 text-[13.5px] font-semibold text-[#101828] whitespace-nowrap">
          <Lock />
          Secure checkout
        </span>
        <span />
      </div>

      <div className={`min-h-0 overflow-y-auto px-3 pt-1 ${safe ? "pb-[34px]" : "pb-3"}`}>
        <div className="rounded-[14px] bg-white px-4 pt-3.5 pb-4">
          <p className="text-[15px] font-bold text-[#101828] leading-snug [overflow-wrap:anywhere]">{b}</p>
          <p className="text-[13px] text-[#475467] mt-0.5 [overflow-wrap:anywhere]">Invoice 0527 for {n}</p>
          <p className="mt-3 text-[34px] font-extrabold tracking-[-0.02em] text-[#101828] tabular-nums leading-none">R6,200</p>
          <p className="mt-1.5 text-[13px] text-[#475467]">{s.paid ? "Paid in full" : "Amount due"}</p>
          <div className="mt-3 text-[13.5px]">
            <div className="flex justify-between gap-3 py-2.5 border-t border-[#E4E4E8]"><span className="text-[#475467]">For</span><span className="text-[#101828] font-medium text-right [overflow-wrap:anywhere]">{job}</span></div>
            <div className="flex justify-between gap-3 py-2.5 border-t border-[#E4E4E8]"><span className="text-[#475467]">Pay with</span><span className="text-[#101828] font-medium text-right">Card or Instant EFT</span></div>
          </div>
          <Tap id="pay" hl={hl} tap={tap} className="mt-2">
            <button
              ref={payRef}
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
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ your phone: the owner's invoices */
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

type Row = { id: string; who: string; amount: number; sub: string; paid: boolean };

const PaidChip = () => (
  <span className="mt-0.5 inline-flex items-center h-4 px-1.5 rounded-[5px] bg-[#EAF8E6] text-[#1D6B2B] text-[10.5px] leading-4 font-bold whitespace-nowrap">Paid</span>
);

/* one row in a grouped list: white, hairline between rows, the group's corners on its first and last row */
function RowBody({ row }: { row: Row }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] leading-[20px] font-semibold text-[#101828] truncate">{row.who}</span>
        <span className="block text-[12px] leading-[16px] text-[#475467] truncate mt-0.5">{row.sub}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-[14.5px] leading-[20px] font-bold text-[#101828] tabular-nums">{r(row.amount)}</span>
        {row.paid && <PaidChip />}
      </span>
    </>
  );
}
const corners = (first: boolean, last: boolean) => `${first ? "rounded-t-[12px]" : ""} ${last ? "rounded-b-[12px]" : ""}`;
const Hairline = ({ show }: { show: boolean }) => (show ? <span aria-hidden className="absolute top-0 left-3.5 right-0 h-px bg-[#E4E4E8]" /> : null);

function ListRow({ row, first, last, reduce }: { row: Row; first: boolean; last: boolean; reduce: boolean }) {
  return (
    <motion.div layout={reduce ? false : "position"} transition={{ duration: 0.38, ease: EASE }} className={`relative mx-3 h-[56px] bg-white px-3.5 flex items-center gap-3 ${corners(first, last)}`}>
      <Hairline show={!first} />
      <RowBody row={row} />
    </motion.div>
  );
}

const SectionHead = ({ children, reduce }: { children: ReactNode; reduce: boolean }) => (
  <motion.p layout={reduce ? false : "position"} transition={{ duration: 0.38, ease: EASE }} className="h-9 px-5 pt-3 text-[13px] leading-[18px] font-semibold text-[#475467]">
    {children}
  </motion.p>
);

function OwnerScreen({ b, n, s, hl, tap, reduce, safe, onRow, onClose }: { b: string; n: string; s: S; hl: Target | null; tap: TapState; reduce: boolean; safe: boolean; onRow: () => void; onClose: () => void }) {
  const job = useContext(JobCtx);
  const mine: Row = s.moved
    ? { id: "0527", who: n, amount: AMOUNT, sub: reduce ? "Moved to Paid" : "Reminders stopped", paid: true }
    : { id: "0527", who: n, amount: AMOUNT, sub: "Invoice 0527 · 8 days late", paid: false };
  const waiting: Row[] = [
    { id: "0531", who: "Thandi M.", amount: 1850, sub: "Invoice 0531 · 12 days late", paid: false },
    { id: "0524", who: "Van Wyk Farms", amount: 12400, sub: "Invoice 0524 · 23 days late", paid: false },
  ];
  const before: Row = { id: "0519", who: "Kgosi Builders", amount: 3600, sub: "Reminders stopped", paid: true };
  const headRef = useRef<HTMLSpanElement>(null);
  const rowBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (s.detail) {
      wasOpen.current = true;
      const t = setTimeout(() => headRef.current?.focus({ preventScroll: true }), 80);
      return () => clearTimeout(t);
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      rowBtnRef.current?.focus({ preventScroll: true });
    }
  }, [s.detail]);

  const mineRow = (first: boolean, last: boolean) => (
    <motion.div
      key="mine"
      data-tap="row"
      layoutId={reduce ? undefined : "row-0527"}
      layout={reduce ? false : "position"}
      initial={s.moved && !reduce ? { backgroundColor: "#EAF8E6" } : false}
      animate={{ backgroundColor: "#FFFFFF" }}
      transition={{ duration: 0.38, ease: EASE, backgroundColor: { duration: 1.4, delay: 0.5, ease: "easeOut" } }}
      className={`relative mx-3 bg-white ${corners(first, last)} ${ring(hl === "row")}`}
    >
      <Hairline show={!first} />
      <button ref={rowBtnRef} type="button" onClick={onRow} disabled={!s.moved} className="w-full h-[56px] px-3.5 flex items-center gap-3 text-left cursor-pointer disabled:cursor-default">
        <RowBody row={mine} />
      </button>
      <Finger id="row" tap={tap} />
    </motion.div>
  );

  return (
    <div className="absolute inset-0 flex flex-col bg-[#F2F2F7] text-[#101828]">
      <div inert={s.detail} className="flex-1 min-h-0 flex flex-col">
        <div className="shrink-0 bg-white">
          <div className="h-[48px] px-10 flex flex-col items-center justify-center">
            <p className="text-[16px] font-semibold leading-tight">Invoices</p>
            <p className="max-w-full text-[11.5px] text-[#475467] leading-tight mt-0.5 truncate">{b}</p>
          </div>
          <div className="h-[56px] px-4 flex items-center justify-between gap-3 border-b border-[#E4E4E8]">
            <span className="text-[13px] text-[#475467]">Owed to you</span>
            <span className="text-[24px] font-extrabold tracking-[-0.02em] leading-none"><Owed moved={s.moved} reduce={reduce} /></span>
          </div>
        </div>
        <LayoutGroup>
          <div className="flex-1 min-h-0 overflow-hidden pb-3">
            <SectionHead reduce={reduce}>Still to pay</SectionHead>
            {!s.moved && mineRow(true, false)}
            {waiting.map((w, i) => <ListRow key={w.id} row={w} first={s.moved && i === 0} last={i === waiting.length - 1} reduce={reduce} />)}
            <SectionHead reduce={reduce}>Paid</SectionHead>
            {s.moved && mineRow(true, false)}
            <ListRow row={before} first={!s.moved} last reduce={reduce} />
          </div>
        </LayoutGroup>
      </div>

      <AnimatePresence>
        {s.detail && <Scrim key="scrim" reduce={reduce} onClick={onClose} />}
        {s.detail && (
          <motion.div
            key="detail"
            role="dialog"
            aria-label={`${n}, invoice 0527`}
            initial={reduce ? false : { y: "105%" }}
            animate={{ y: 0 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { y: "105%", transition: { duration: 0.28, ease: "easeInOut" } }}
            transition={{ duration: 0.38, ease: EASE }}
            className={`absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-[14px] bg-white ${safe ? "top-[252px]" : "top-[104px]"}`}
          >
            <button type="button" onClick={onClose} aria-label="Close" className="relative shrink-0 mx-auto h-[22px] w-20 flex items-center justify-center cursor-pointer before:absolute before:-inset-x-2 before:-inset-y-2.5 before:content-['']">
              <Grabber />
            </button>
            <div className={`flex-1 min-h-0 overflow-y-auto px-4 pt-1.5 ${safe ? "pb-[34px]" : "pb-4"}`}>
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span ref={headRef} tabIndex={-1} className="block text-[16px] font-bold truncate outline-none">{n}</span>
                  <span className="block text-[12.5px] text-[#475467] mt-0.5 [overflow-wrap:anywhere]">Invoice 0527 · {job}</span>
                </span>
                <span className="shrink-0 text-[18px] font-extrabold tabular-nums">R6,200</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <span className="inline-flex items-center h-[22px] px-2 rounded-[6px] bg-[#EAF8E6] text-[#1D6B2B] text-[11.5px] font-bold">Paid in full</span>
                <span className="inline-flex items-center h-[22px] px-2 rounded-[6px] bg-[#F2F2F7] text-[#344054] text-[11.5px] font-semibold">Reminders stopped</span>
              </div>
              <ol className="mt-3.5 space-y-2.5">
                {(
                  [
                    ["Last Monday, 09:00", "Reminder sent", "said"],
                    ["Today, 09:00", "Reminder sent", "said"],
                    ["Today, 09:04", `${n} paid with the button`, "paid"],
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
                    <span className={`mt-px shrink-0 ${i >= 2 ? "text-[#1D6B2B]" : "text-[#667085]"}`}>{kind === "paid" ? <Tick /> : <Said />}</span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold leading-tight [overflow-wrap:anywhere]">{what}</span>
                      <span className="block text-[12px] text-[#475467] leading-tight mt-0.5">{when}</span>
                    </span>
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
type ScreenProps = { b: string; n: string; s: S; hl: Target | null; tap: TapState; reduce: boolean; safe: boolean; payRef: RefObject<HTMLButtonElement | null>; doneRef: RefObject<HTMLButtonElement | null>; act: (t: Target | "close") => void };
function Screen({ b, n, s, hl, tap, reduce, safe, payRef, doneRef, act }: ScreenProps) {
  const swap = {
    initial: reduce ? false : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    exit: reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -10, transition: { duration: 0.22 } },
    transition: { duration: 0.34, ease: EASE },
  } as const;
  return (
    <div className="absolute inset-0" style={{ fontFamily: SYS }}>
      <AnimatePresence mode="wait" initial={false}>
        {s.owner ? (
          <motion.div key="owner" {...swap} className="absolute inset-0">
            <OwnerScreen b={b} n={n} s={s} hl={hl} tap={tap} reduce={reduce} safe={safe} onRow={() => act("row")} onClose={() => act("close")} />
          </motion.div>
        ) : (
          <motion.div key="chat" {...swap} className="absolute inset-0">
            <div inert={s.sheet} className="absolute inset-0">
              <ChatScreen b={b} n={n} s={s} hl={hl} tap={tap} reduce={reduce} safe={safe} onPayInvoice={() => act("payInvoice")} />
            </div>
            <AnimatePresence>
              {s.sheet && <Scrim key="scrim" reduce={reduce} />}
              {s.sheet && <PaySheet key="sheet" b={b} n={n} s={s} hl={hl} tap={tap} reduce={reduce} safe={safe} payRef={payRef} doneRef={doneRef} onPay={() => act("pay")} onDone={() => act("done")} />}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* the switch, said on the screen itself */}
      <AnimatePresence>
        {s.banner && (
          <motion.p
            key="banner"
            role="status"
            initial={reduce ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -8, transition: { duration: 0.3 } }}
            transition={{ duration: 0.34, ease: EASE }}
            className="absolute z-30 top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#101828] text-white text-[13px] font-semibold px-3.5 h-8 flex items-center shadow-[0_6px_16px_rgba(16,24,40,0.25)]"
          >
            Now you&apos;re the owner
          </motion.p>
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

/* wide = the two-column layout with the full phone; below that the screen sits in a shorter frame under the steps.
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
const SCREEN = "relative w-full h-full rounded-[34px] overflow-hidden [isolation:isolate] [container-type:inline-size] bg-white text-[#101828]";
const ScreenEdge = () => <span aria-hidden className="pointer-events-none absolute inset-0 z-40 rounded-[34px] ring-1 ring-inset ring-[#101828]/[0.08]" />;

const PHONE_W = 316;
const PHONE_H = 664;
const STATUS_H = 46;
const CARD_APP_H = 432; // the phone-layout screen: tall enough for the longest screen, no taller

function Device({ s, children, time }: { s: S; children: ReactNode; time: string }) {
  return (
    <div className={FRAME} style={{ width: PHONE_W, height: PHONE_H }}>
      <div className={SCREEN} data-theme="light" style={{ fontFamily: SYS }}>
        <div className={`absolute inset-x-0 top-0 transition-colors duration-300 ${s.owner ? "bg-white" : "bg-[#F6F6F6]"}`} style={{ height: STATUS_H }}>
          <span aria-hidden className={`absolute inset-0 bg-[#101828]/[0.24] transition-opacity duration-300 ${s.sheet || s.detail ? "opacity-100" : "opacity-0"}`} />
          <StatusBar time={time} h={STATUS_H} />
        </div>
        <div className="absolute inset-x-0 bottom-0" style={{ top: STATUS_H }}>{children}</div>
        <HomeBar />
        <ScreenEdge />
      </div>
    </div>
  );
}

function WhoseLabel({ owner, reduce }: { owner: boolean; reduce: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-paper border border-line text-[13px] font-semibold text-heading whitespace-nowrap shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
      <PhoneIcon />
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={owner ? "you" : "them"} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -6 }} transition={{ duration: 0.2, ease: EASE }}>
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
  const [did, setDid] = useState(0); // the steps the visitor actually did, as bits; skipped steps stay plain numbers
  const [tap, setTap] = useState<TapState>(null);
  const [busy, setBusy] = useState(false);
  const { later, clear } = useTimers();
  const wide = useWide();
  const C = copy(b, n, s.armed);
  const sRef = useRef(s);
  const barRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const endHeadRef = useRef<HTMLHeadingElement>(null);
  const taskPhoneRef = useRef<HTMLParagraphElement>(null);
  const taskWideRef = useRef<HTMLParagraphElement>(null);
  const payRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { sRef.current = s; });

  const focusTask = useCallback(() => {
    (window.matchMedia(WIDE).matches ? taskWideRef : taskPhoneRef).current?.focus({ preventScroll: true });
  }, []);

  /* guided: the reminder lands a moment after the page opens */
  useEffect(() => {
    if (play) return;
    const t = setTimeout(() => setS((p) => (p.step === 1 && p.msgs.length === 0 ? { ...p, msgs: ["reminder"] } : p)), reduce ? 0 : 700);
    return () => clearTimeout(t);
  }, [play, reduce]);

  /* step 4 opens on your phone; a beat later the invoice moves to Paid (with reduced motion it waits a second and
     swaps without moving), then the row becomes the thing to tap */
  useEffect(() => {
    if (play || s.step !== 4 || s.moved) return;
    const t = setTimeout(() => setS((p) => (p.step === 4 ? { ...p, moved: true } : p)), reduce ? 1000 : 900);
    return () => clearTimeout(t);
  }, [play, s.step, s.moved, reduce]);
  useEffect(() => {
    if (play || s.step !== 4 || !s.moved || s.armed) return;
    const t = setTimeout(() => setS((p) => (p.step === 4 && p.moved ? { ...p, armed: true } : p)), 400);
    return () => clearTimeout(t);
  }, [play, s.step, s.moved, s.armed]);
  useEffect(() => {
    if (play || !s.banner) return;
    const t = setTimeout(() => setS((p) => ({ ...p, banner: false })), 2300);
    return () => clearTimeout(t);
  }, [play, s.banner]);

  /* every tap shows its result first ("Done"), then the next step slides in */
  const act = useCallback(
    (t: Target | "close") => {
      if (play) return;
      if (t === "payInvoice") {
        setS((p) => (!p.sheet && !p.owner && p.msgs.includes("reminder") ? { ...p, sheet: true } : p));
        setDid((d) => d | 2);
        later(reduce ? 0 : 1000, () => setS((p) => (p.sheet && p.step === 1 ? { ...p, step: 2 } : p)));
      } else if (t === "pay") {
        setS((p) => (p.sheet && !p.paid ? { ...p, paid: true } : p));
        setDid((d) => d | 4);
        /* no sheet check here: Done may already have closed it (that was the round-1 dead end) */
        later(reduce ? 0 : 1700, () => setS((p) => (p.paid && p.step <= 2 ? { ...p, step: 3 } : p)));
      } else if (t === "done") {
        /* closing the checkout without paying goes back to the reminder; after paying it's the thank-you step */
        if (sRef.current.paid) setDid((d) => d | 8);
        setS((p) => (p.sheet ? { ...p, sheet: false, step: p.paid ? (Math.max(p.step, 3) as Step) : 1 } : p));
        later(reduce ? 0 : 420, () => setS((p) => (p.paid && !p.sheet && !p.msgs.includes("receipt") ? { ...p, msgs: [...p.msgs, "receipt"] } : p)));
      } else if (t === "row") {
        if (sRef.current.owner && sRef.current.moved) setDid((d) => d | 16);
        setS((p) => (p.owner && p.moved ? { ...p, detail: true, opened: true } : p));
      } else if (t === "close") {
        setS((p) => ({ ...p, detail: false }));
      }
    },
    [play, later, reduce],
  );

  const didStep = (k: K) => (did & (1 << k)) !== 0;
  /* step 3 counts as done once it's paid and thanked, so opening the checkout again can't undo it */
  const stepDone = (k: K) => (k === 1 ? s.sheet || s.step > 1 : k === 2 ? s.paid : k === 3 ? s.paid && s.msgs.includes("receipt") : s.opened);

  const cur = s.step === 5 ? null : (s.step as K);
  const hl: Target | null = play || !cur || stepDone(cur) || busy ? null : cur === 4 && !s.armed ? null : C[cur].target;

  /* Show me: the fingertip lands beside the exact thing, presses, and the real action runs on the lift */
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
  const startAgain = () => { setDid(0); goTo(1); };
  const focusAfter = useRef<"task" | "end" | null>(null);
  const next = () => {
    if (s.step === 3) { focusAfter.current = "task"; goTo(4); }
    else if (s.step === 4) { focusAfter.current = "end"; setS((p) => ({ ...p, step: 5, banner: false })); }
  };

  /* focus: into the checkout when it opens (then to Done once it's paid), back to the task when it closes,
     and to the new task (or the closing card) after Next */
  useEffect(() => {
    if (play || !s.sheet) return;
    const t = setTimeout(() => (s.paid ? doneRef : payRef).current?.focus({ preventScroll: true }), 80);
    return () => clearTimeout(t);
  }, [play, s.sheet, s.paid]);
  const hadSheet = useRef(false);
  useEffect(() => {
    if (!play && hadSheet.current && !s.sheet) {
      const t = setTimeout(focusTask, 80);
      hadSheet.current = s.sheet;
      return () => clearTimeout(t);
    }
    hadSheet.current = s.sheet;
  }, [play, s.sheet, focusTask]);
  useEffect(() => {
    const f = focusAfter.current;
    if (!f) return;
    focusAfter.current = null;
    const t = setTimeout(() => (f === "end" ? endHeadRef.current?.focus({ preventScroll: true }) : focusTask()), 380);
    return () => clearTimeout(t);
  }, [s.step, focusTask]);

  /* one history entry per step, so swiping back goes to the step before instead of leaving the page */
  const fromPop = useRef(false);
  const histStep = useRef<Step | null>(null);
  useEffect(() => {
    if (play) return;
    const onPop = (e: PopStateEvent) => {
      const k = (e.state as { tryStep?: unknown } | null)?.tryStep;
      if (typeof k !== "number" || k < 1 || k > 5) return;
      if (sRef.current.step !== k) fromPop.current = true;
      clear();
      setTap(null);
      setBusy(false);
      setS(AT[k as Step]);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [play, clear]);
  useEffect(() => {
    if (play) return;
    if (histStep.current === null) window.history.replaceState({ ...(window.history.state ?? {}), tryStep: s.step }, "");
    else if (fromPop.current) fromPop.current = false;
    else if (histStep.current !== s.step) window.history.pushState({ tryStep: s.step }, "");
    histStep.current = s.step;
  }, [s.step, play]);

  /* desktop: the closing card can run below a short laptop screen, so bring it up (never past its top) */
  useEffect(() => {
    if (play || !wide || s.step !== 5) return;
    const t = setTimeout(() => {
      const el = endRef.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      const by = Math.min(box.bottom - window.innerHeight + 24, box.top - 76);
      if (by > 0) window.scrollBy({ top: by, behavior: reduce ? "instant" : "smooth" });
    }, 380);
    return () => clearTimeout(t);
  }, [s.step, play, wide, reduce]);

  /* on phones, when the step changes, bring the step bar and the screen into view (or the closing card) */
  const seenStep = useRef<Step>(1);
  useEffect(() => {
    if (play || wide || seenStep.current === s.step) return;
    seenStep.current = s.step;
    /* the closing card mounts after the last step card has left, so wait for it */
    const t = setTimeout(() => {
      const el = s.step === 5 ? endRef.current : barRef.current;
      if (!el) return;
      const y = el.getBoundingClientRect().top + window.scrollY - 64; // just under the 56 px header
      window.scrollTo({ top: Math.max(0, y), behavior: reduce ? "instant" : "smooth" });
    }, s.step === 5 ? 320 : 0);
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
  const fit = useFit(PHONE_H, play ? 220 : 170);
  const screen = (safe: boolean) => <Screen b={b} n={n} s={view} hl={hl} tap={still ? null : tap} reduce={reduce} safe={safe} payRef={payRef} doneRef={doneRef} act={act} />;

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
            <JobCtx.Provider value={j}>
              <Device s={view} time={statusTime}>{screen(true)}</Device>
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

  /* Show me until it's done, then Next (steps 1 and 2 move on by themselves). Same labels on phone and desktop. */
  const action = (k: K) => {
    if (s.step === 5) return null;
    if (!stepDone(k)) {
      return (
        <button
          type="button"
          onClick={showMe}
          disabled={busy || (k === 4 && !s.armed) || (k === 1 && s.msgs.length === 0)}
          className="shrink-0 inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[10px] border border-line-strong bg-paper text-heading text-[14px] font-semibold cursor-pointer hover:bg-soft disabled:opacity-50 disabled:cursor-default"
        >
          <Hand />
          Show me
        </button>
      );
    }
    if (k < 3) return null;
    return (
      <button type="button" onClick={next} className="shrink-0 inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[10px] bg-[#101828] text-white dark:bg-white dark:text-[#101828] text-[14px] font-bold cursor-pointer hover:bg-black dark:hover:bg-white/90">
        {k === 3 ? "Next: your phone" : "Next"}
        <ArrowR />
      </button>
    );
  };
  /* "Done" is marked by weight (and an ink tick), never by colour */
  const taskText = (k: K) =>
    stepDone(k) ? (
      <span className="font-bold">
        <Tick className="inline-block w-4 h-4 -mt-[3px] mr-1.5 align-middle" />
        {C[k].doneText}
      </span>
    ) : (
      C[k].task
    );

  const kBar: K = cur ?? 4;
  const why = cur && (
    <p className="text-[14.5px] leading-[1.5] text-body [text-wrap:pretty]">
      <span className="font-semibold text-heading">Why it helps: </span>
      {C[cur].why}
    </p>
  );

  return (
    <JobCtx.Provider value={j}>
      <main className="bg-canvas min-h-svh">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-8 pt-[66px] sm:pt-24 lg:pt-[92px] pb-10 lg:grid lg:grid-cols-[minmax(0,580px)_auto] lg:justify-center lg:gap-x-20 xl:gap-x-28 lg:items-start">
          {/* left: what's happening, and what to tap */}
          <div className="lg:pt-4 min-w-0">
            <motion.h1
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE }}
              className="font-display uppercase text-heading text-[26px] sm:text-[36px] lg:text-[37px] xl:text-[40px] leading-[1.04] tracking-[-0.02em] [text-wrap:balance]"
            >
              Still chasing customers to pay you?
            </motion.h1>
            <p className="mt-2.5 sm:mt-4 text-[15px] sm:text-[17px] leading-[1.5] sm:leading-[1.55] text-body [text-wrap:pretty]">
              Chasing people for money is awkward, and it takes time you don&apos;t have. Here&apos;s the other way: a friendly WhatsApp from{" "}
              <span className="font-semibold text-heading [overflow-wrap:anywhere]">{b}</span> every week until they pay. First you&apos;re the customer, then you&apos;re the owner. It takes about a minute.
            </p>

            {/* desktop: the four steps as tiles (a tick only for steps you actually did) */}
            <ol className="hidden lg:grid mt-7 grid-cols-4 gap-1.5" aria-label="Steps">
              {steps.map((k) => {
                const done = didStep(k);
                const now = s.step === k;
                return (
                  <li key={k} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => goTo(k)}
                      aria-current={now ? "step" : undefined}
                      aria-label={stepLabel(k)}
                      className={`w-full text-left rounded-[10px] px-2.5 py-2 flex items-center gap-2 transition-colors cursor-pointer ${now ? "bg-paper ring-1 ring-line shadow-[0_1px_2px_rgba(16,24,40,0.05)]" : "hover:bg-paper/60"}`}
                    >
                      <span className={`w-6 h-6 shrink-0 rounded-[7px] flex items-center justify-center text-[12px] font-bold ${done ? "bg-heading text-paper" : now ? "border-[1.5px] border-heading text-heading" : "bg-line text-body"}`}>
                        {done ? <Check className="w-3.5 h-3.5" /> : k}
                      </span>
                      <span className={`min-w-0 truncate text-[13px] font-semibold leading-tight ${now || done ? "text-heading" : "text-body"}`}>{C[k].tab}</span>
                    </button>
                  </li>
                );
              })}
            </ol>

            {/* phones: one compact bar (progress, step, task, button), the screen right under it, then why */}
            {!wide && (
              <div className="lg:hidden max-w-[440px] mx-auto min-h-[calc(100svh-52px)]">
                <div ref={barRef} className="mt-3 rounded-[16px] bg-paper border border-line px-3.5 pt-2.5 pb-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
                  <ol className="grid grid-cols-4 gap-1.5" aria-label="Steps">
                    {steps.map((k) => (
                      <li key={k}>
                        <button
                          type="button"
                          onClick={() => goTo(k)}
                          aria-current={s.step === k ? "step" : undefined}
                          aria-label={stepLabel(k)}
                          className="relative block w-full h-3 cursor-pointer before:absolute before:inset-x-0 before:-inset-y-4 before:content-['']"
                        >
                          <span className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] rounded-full transition-colors duration-300 ${k <= s.step ? "bg-heading" : "bg-line"}`} />
                        </button>
                      </li>
                    ))}
                  </ol>
                  <div className="relative mt-1 min-h-11 flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-[13px] font-semibold text-body tabular-nums">
                      {kBar} of 4 · <span className="text-heading">{C[kBar].tab}</span>
                    </p>
                    {action(kBar)}
                  </div>
                  <p ref={taskPhoneRef} tabIndex={-1} aria-live="polite" className="mt-1 text-[15px] leading-[1.45] text-heading outline-none [overflow-wrap:anywhere]">
                    {taskText(kBar)}
                  </p>
                </div>

                <div className="relative mt-5 mx-auto w-full max-w-[380px]">
                  <div className="absolute z-10 -top-4 left-1/2 -translate-x-1/2">
                    <WhoseLabel owner={s.owner} reduce={reduce} />
                  </div>
                  <div className={`${FRAME} w-full`} style={{ height: CARD_APP_H + 24 }}>
                    <div className={SCREEN} data-theme="light">
                      {screen(false)}
                      <ScreenEdge />
                    </div>
                  </div>
                </div>
                <div className="mt-3 px-1 space-y-1">
                  {why}
                  {s.sheet && <p className="text-[13px] text-body">Demo only: no money moves.</p>}
                </div>
              </div>
            )}

            {/* desktop: the step card (title, story, the task with its button, why) or the closing card */}
            <div ref={endRef} className="mt-4 lg:mt-3 max-w-[440px] lg:max-w-none mx-auto" aria-live={wide ? "polite" : undefined}>
              <AnimatePresence mode="wait" initial={false}>
                {cur ? (
                  <motion.div
                    key={cur}
                    initial={reduce ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -10, transition: { duration: 0.2 } }}
                    transition={{ duration: 0.34, ease: EASE }}
                    className="hidden lg:block rounded-2xl bg-paper border border-line p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                  >
                    <h2 className="text-[23px] font-bold text-heading leading-tight">{C[cur].title}</h2>
                    <p className="mt-1.5 text-[16px] leading-[1.55] text-body [overflow-wrap:anywhere]">{C[cur].story}</p>
                    <div className={`mt-4 rounded-xl border px-4 py-3 flex items-center gap-4 transition-colors duration-300 ${stepDone(cur) ? "bg-paper border-[#101828]/[0.12] dark:border-line-strong" : "bg-soft border-line"}`}>
                      <p ref={taskWideRef} tabIndex={-1} className="min-w-0 flex-1 text-[15.5px] leading-snug text-heading outline-none [overflow-wrap:anywhere]">
                        {taskText(cur)}
                      </p>
                      {action(cur)}
                    </div>
                    <div className="mt-3.5">{why}</div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="end"
                    initial={reduce ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.34, ease: EASE }}
                    className="rounded-2xl bg-paper border border-line p-5 sm:p-7 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                  >
                    <h2 ref={endHeadRef} tabIndex={-1} className="font-display uppercase text-heading text-[24px] sm:text-[32px] leading-[1.06] tracking-[-0.02em] [text-wrap:balance] [overflow-wrap:anywhere] outline-none">
                      {named ? `Want this for ${b}?` : "Want this for your business?"}
                    </h2>
                    <p className="mt-2.5 text-[15.5px] sm:text-[16.5px] leading-[1.55] text-body">
                      Flowrate builds this around the invoices you already send. The reminders do the chasing, so you don&apos;t have to.
                    </p>
                    <ul className="mt-4 border-y border-line divide-y divide-line text-[15px] leading-[1.45] text-heading">
                      <li className="py-2.5">The money goes straight to your own account, through your own Yoco or bank link.</li>
                      <li className="py-2.5">Paid by EFT or cash? Tap Mark paid and the reminders stop.</li>
                    </ul>
                    {SHOW_PRICE && <p className="mt-3 text-[15px] font-semibold text-heading">Set up from R6,500, then R650 a month.</p>}

                    {/* the message the button gets ready, as it will look in WhatsApp */}
                    <figure className="mt-5 rounded-[14px] bg-[#EFEAE2] px-3 py-3" data-theme="light" style={{ fontFamily: SYS }}>
                      <figcaption className="sr-only">The message the button gets ready for you to send</figcaption>
                      <div className="relative ml-auto mr-[7px] w-fit max-w-[88%] rounded-[10px] rounded-tr-none bg-[#D9FDD3] px-2.5 py-2 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                        <svg viewBox="0 0 8 13" className="absolute -right-[7px] top-0 w-2 h-[13px] text-[#D9FDD3]" fill="currentColor" aria-hidden>
                          <path d="M0 0v10.5l7.3-8.1C8.1 1.5 7.5 0 6.2 0z" />
                        </svg>
                        <p className="text-[14px] leading-[1.4] text-[#111B21] [overflow-wrap:anywhere]">{waText}</p>
                      </div>
                    </figure>

                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 w-full sm:w-auto inline-flex items-center justify-center gap-2.5 bg-green text-[#0C1A0D] font-bold uppercase tracking-[0.025em] text-[14px] px-6 py-4 rounded-lg hover:bg-green-light transition-colors cursor-pointer"
                    >
                      <WaGlyph />
                      Message us on WhatsApp
                    </a>
                    <p className="mt-3 text-[14px] leading-[1.5] text-body">We&apos;ll ask how you invoice now and tell you exactly what it would cost. No obligation.</p>
                    <button type="button" onClick={startAgain} className="mt-5 inline-flex items-center h-11 px-4 rounded-[10px] border border-line-strong bg-paper text-[14px] font-semibold text-heading hover:bg-soft cursor-pointer">
                      Start again
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <p className="mt-4 max-w-[440px] lg:max-w-none mx-auto px-1 lg:px-0 text-[13px] leading-[1.5] text-body">
              {named ? `A made-up example for ${b}.` : "A made-up example."} Nothing you tap is sent or saved.
            </p>
          </div>

          {/* right, on wide screens: the phone */}
          <div className="hidden lg:flex flex-col items-center gap-3 sticky top-[76px]">
            <WhoseLabel owner={s.owner} reduce={reduce} />
            <div style={{ zoom: fit }}>
              <Device s={s} time={statusTime}>{wide ? screen(true) : null}</Device>
            </div>
            <p aria-hidden={!s.sheet} className={`h-5 text-[13px] text-body transition-opacity duration-300 ${s.sheet ? "opacity-100" : "opacity-0"}`}>
              Demo only: no money moves.
            </p>
          </div>
        </div>
      </main>
    </JobCtx.Provider>
  );
}
