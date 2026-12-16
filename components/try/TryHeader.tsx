"use client";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WinkMascot } from "@/components/WinkMascot";

/*
 * The header on /try pages. These pages have one ask (the WhatsApp button at the end), so the header is only the
 * brand: the mascot beside the FLOWRATE wordmark (the "Side" lockup), plus the theme switch. No nav links, no
 * "Book a free call". Opaque, so nothing smears through it while the page scrolls. The same width as the page
 * under it, so the mascot lines up with the left column. Exactly 56 px tall, border included (h-14 is 59.5 px on
 * this site's 17 px root): the demo's scrolling keeps text clear of a 56 px edge (HEADER in RemindersDemo.tsx).
 */
export function TryHeader() {
  return (
    <header className="fixed top-0 inset-x-0 z-50 h-[56px] bg-paper border-b border-line">
      <div className="max-w-[1072px] h-full mx-auto px-4 sm:px-8 flex items-center justify-between">
        <Link href="/" prefetch={false} aria-label="Flowrate home" className="flex items-center gap-2 min-h-11">
          <WinkMascot alt="" priority sizes="32px" intro idle role="nav" className="h-10" />
          <span className="font-display uppercase text-[19px] leading-none tracking-[-0.02em] pt-[3px] bg-[linear-gradient(180deg,#101828,#7D8798)] dark:bg-[linear-gradient(180deg,#FFFFFF,rgba(255,255,255,0.4))] bg-clip-text text-transparent">
            Flowrate
          </span>
        </Link>
        <ThemeToggle compact />
      </div>
    </header>
  );
}
