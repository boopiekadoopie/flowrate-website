/*
 * Guides (/blog). Each one grew out of a Flowrate carousel. Covers are drawn in the site's own style (public/blog/<slug>/cover.jpg, 1600 x 900);
 * the carousel slides are reused inside, trimmed of their social footer. Their sizes live in blog-image-sizes.json.
 * Plain words, no invented stats. Names and numbers inside the pictures are made-up examples.
 */
import sizes from "./blog-image-sizes.json";

export type Block =
  | { t: "p"; text: string }
  | { t: "h2"; text: string }
  | { t: "list"; items: [string, string][] }
  | { t: "img"; src: string; alt: string; w: number; h: number }
  | { t: "see"; href: string; text: string }; // a link to a demo or industry page, on its own line

export type Post = {
  slug: string;
  title: string;
  seoTitle?: string; // shorter title for search results when the full one runs past about 50 characters
  description: string;
  date: string; // ISO
  cover: string;
  coverAlt: string;
  body: Block[];
};

const img = (slug: string, f: string, alt: string): Block => {
  const src = `/blog/${slug}/${f}-web.jpg`; // "-web": trimmed of the carousel footer
  const [w, h] = (sizes as Record<string, number[]>)[src];
  return { t: "img", src, alt, w, h };
};

export const posts: Post[] = [
  {
    slug: "customer-changed-the-order",
    title: "When a customer changes the order, and the old one still gets made",
    seoTitle: "When a customer changes their order",
    description: "A customer changes the order by phone, and the old version still gets made. Five simple habits that make sure every change reaches the people doing the work.",
    date: "2026-12-12",
    cover: "/blog/customer-changed-the-order/cover.jpg",
    coverAlt: "Order 0731 for six crates: the old quantity, 10, is struck through and 6 is shown instead, changed at 14:05. Beside it, the workshop board already says build 6, was 10, with 4 of 6 made, and a confirmation is ready to send to the customer.",
    body: [
      { t: "p", text: "The phone rings. It's a customer: \"Can we make that six crates instead of ten?\" No problem, says the office. Then the call ends, the day carries on, and nobody tells the workshop. By Friday there are ten crates on the floor. Four of them nobody wants, and the wood, the time and the wages that went into them are gone." },
      { t: "p", text: "Nobody here was careless. The change simply lived in one person's head, or on a sticky note, or in a WhatsApp chat the workshop never sees. The people doing the work were following the last thing they were told." },
      { t: "h2", text: "Why changes get lost" },
      { t: "list", items: [
        ["By phone:", "the change is said out loud, and only the person who answered heard it."],
        ["On paper:", "the job card was printed on Monday. The change came on Wednesday."],
        ["In two places:", "the order says one thing, a chat or an email says another, and nobody is sure which one is current."],
        ["Out of the office:", "the person who took the call is on leave, on site or asleep when the question comes up."],
      ] },
      { t: "p", text: "Here are five habits that close those gaps. None of them needs new software to start." },
      { t: "h2", text: "1. Write every change on the order itself" },
      { t: "p", text: "A change belongs on the order, not next to it. If the order lives in a book, cross out the old number and write the new one there. If it lives in a spreadsheet, change the row. A separate note or chat message is how two versions of the same order start." },
      { t: "list", items: [
        ["Do", "change the order the moment you put the phone down, before anything else."],
        ["Don't", "leave the change in a chat, a voice note or a sticky note and plan to update it later."],
      ] },
      { t: "h2", text: "2. Send the change back to the customer" },
      { t: "p", text: "Before anyone acts on it, read the change back in writing. It takes a minute, it catches misunderstandings while they're still cheap, and it gives you something to point to if there's a question later." },
      { t: "list", items: [
        ["Say", "\"Just to confirm: 6 crates instead of 10, same delivery date of Friday. Reply YES and we'll update your order.\""],
        ["Then", "act on the change once they've said yes, not before."],
      ] },
      { t: "h2", text: "3. Make sure the people doing the work see it" },
      { t: "p", text: "The change has to reach whoever is cutting, building, packing or driving, and it has to reach them before they start, not after. A printed job card can't update itself, so if the workshop works from paper, reprint it and take the old one away." },
      { t: "list", items: [
        ["Show", "what changed, not just the new number: \"Was 10, now 6.\" A new number on its own is easy to miss."],
        ["Ask", "the person doing the work to confirm they've seen it, even with a thumbs up."],
      ] },
      { t: "h2", text: "4. Agree when changes stop being free" },
      { t: "p", text: "Most customers don't mind a cut-off, as long as they know about it up front. Put it on the quote or the order confirmation, in plain words, so nobody is surprised when a late change costs something." },
      { t: "list", items: [
        ["Add", "\"Changes are free until we start making your order. After that, we'll quote for anything already made.\""],
        ["Keep", "it friendly. It's there to explain, not to catch anyone out."],
      ] },
      { t: "see", href: "/blog/why-quotes-go-quiet", text: "Why your quotes go quiet, and four fixes" },
      { t: "h2", text: "5. Keep the old version, and who changed it" },
      { t: "p", text: "When there's a disagreement later, \"I'm sure they said ten\" doesn't settle anything. A short record does: what the order said before, what it says now, who changed it and when. Even a line in the margin, \"changed to 6, 14:05 Wed, by Sam, customer confirmed\", is enough." },
      { t: "h2", text: "When the change depends on someone remembering" },
      { t: "p", text: "Every one of these habits works. The trouble is doing all five, for every change, on the busiest day of the week, when the change arrives by phone while someone has their hands full." },
      { t: "p", text: "That's the kind of thing we build at Flowrate: order systems where a change made in the office shows on the workshop's screen straight away, marked \"was 10, now 6\", with a confirmation sent to the customer and a record of who changed what. Custom software for any business, built around how you already work." },
      { t: "see", href: "/for/manufacturing", text: "What we'd build for manufacturing and workshops" },
      { t: "see", href: "/sketch", text: "Sketch the app that would carry every change to the workshop" },
      { t: "see", href: "/work", text: "Try working demos of apps we've built" },
    ],
  },
  {
    slug: "why-quotes-go-quiet",
    title: "Why your quotes go quiet, and four fixes",
    description: "A quiet quote is rarely a no. Four reasons quotes go quiet, and a fix for each: follow up on day 3, send it the same day, make yes easy, add an end date.",
    date: "2026-12-04",
    cover: "/blog/why-quotes-go-quiet/cover.jpg",
    coverAlt: "A quote for a fridge repair, total 1,240.00, valid until Friday 18 December, with a green Yes, book it button and a day 3 check-in message beside it.",
    body: [
      { t: "p", text: "You send a quote, and then nothing. No yes, no no. It's easy to read the silence as a no and move on. Usually it's something smaller: the customer got busy, the quote got buried, or saying yes took more effort than they had that day. A quiet quote is often still a job waiting to happen." },
      { t: "p", text: "Here are four common reasons quotes go quiet, and a simple fix for each." },
      { t: "h2", text: "1. Nobody followed up" },
      { t: "p", text: "Most people mean to reply to a quote. Then their day happens, and your email slides down the inbox. If nobody checks in, it stays there. One short, friendly message a few days later brings it back to the top, and it often answers a question they hadn't got round to asking." },
      img("why-quotes-go-quiet", "slide-02-nobody-followed-up", "Reason 1, nobody followed up: a phone sealed in a lost-property bag with tag 1. The fix: check in on day 3."),
      { t: "list", items: [
        ["Say", "\"Hi [name], just checking the quote reached you. Happy to answer any questions.\""],
        ["Don't", "wait for them to come back to you, or send \"just following up\" with nothing else in it."],
      ] },
      { t: "h2", text: "2. It arrived too late" },
      { t: "p", text: "When someone asks for a quote, they're ready to decide now. Every day it takes to reach them, the job cools down, and someone else's quote may land first. Same day doesn't have to mean perfect. A clear price for the main job, sent today, beats a detailed one next week. Extras can follow." },
      img("why-quotes-go-quiet", "slide-03-too-late", "Reason 2, it arrived too late: an hourglass with the sand run out, with tag 2. The fix: send it the same day."),
      { t: "list", items: [
        ["Do", "send the quote the same day you're asked, even if it's a short one."],
        ["Skip", "saving every quote for one long admin evening at the end of the week."],
      ] },
      { t: "h2", text: "3. Saying yes was hard" },
      { t: "p", text: "A thick quote full of fine print, where accepting means printing, signing, scanning and emailing it back, asks a lot of a busy person. Make yes the easiest thing on the page: one clear total, and one simple way to accept it." },
      img("why-quotes-go-quiet", "slide-04-yes-was-hard", "Reason 3, saying yes was hard: a thick stapled business quote full of fine print, with tag 3. The fix: add a Yes, book it button."),
      { t: "list", items: [
        ["Add", "a \"Yes, book it\" button, or a line that says \"Reply YES and we'll book you in.\""],
        ["Keep", "the fine print, but put it after the price, not in front of it."],
      ] },
      { t: "h2", text: "4. It had no end date" },
      { t: "p", text: "A quote with no end date can wait forever, so it often does. \"Valid until Friday\" gives the customer a reason to decide, and gives you a natural reason to check in before it runs out. It also protects you if your own prices change in the meantime." },
      img("why-quotes-go-quiet", "slide-05-no-end-date", "Reason 4, it had no end date: a desk calendar with tag 4. The fix: add valid until Friday. We build quotes that follow up for you."),
      { t: "list", items: [
        ["Add", "\"This quote is valid until [date].\" Two weeks is plenty for most jobs."],
        ["Then", "if the date passes, send a fresh quote with a new date instead of letting the old one hang."],
      ] },
      { t: "see", href: "/blog/tell-customers-prices-going-up", text: "Prices going up? How to tell customers" },
      { t: "h2", text: "Three check-ins, then stop" },
      { t: "p", text: "Put together: send the quote the same day, give it an end date and an easy yes, then check in no more than three times. Each message is short, and each one makes it easy to reply." },
      { t: "list", items: [
        ["Day 3:", "\"Just checking the quote reached you. Any questions?\""],
        ["Day 7:", "\"Would you like us to pencil you in for [date]?\""],
        ["Day 14:", "\"Should I close this quote, or keep it open for you?\""],
      ] },
      { t: "p", text: "The last one is an easy question to answer either way, which is the point. If there's still no reply, close the quote politely and leave the door open. Then stop. A fourth chase starts to feel like pressure." },
      { t: "h2", text: "When the follow-up depends on someone remembering" },
      { t: "p", text: "None of these fixes is hard. The hard part is doing them for every quote, every week, when the follow-ups live in someone's head or on a sticky note. On a busy week, they're the first thing to slip." },
      { t: "p", text: "That's the kind of thing we build at Flowrate: quote tools that go out the same day with an end date and a button to say yes, and that remind you on day 3, 7 and 14 so no quote is left to go quiet. Custom software for any business, built around how you already work." },
      { t: "see", href: "/sketch", text: "Sketch the app that would follow up your quotes for you" },
      { t: "see", href: "/work", text: "Try working demos of apps we've built" },
    ],
  },
  {
    slug: "tell-customers-prices-going-up",
    title: "How to tell customers your prices are going up",
    description: "Raising your prices? Give customers a date a month ahead, say why and what stays the same, and give them a reason to book now. With wording to copy.",
    date: "2026-11-30",
    cover: "/blog/tell-customers-prices-going-up/cover.jpg",
    coverAlt: "An email to all customers with the subject Our prices from 1 January, ready to schedule, next to a crossed-out first draft that said effective immediately.",
    body: [
      { t: "p", text: "Sooner or later every business has to put its prices up. Costs go up, and a price you set a couple of years ago may not cover the work any more. The rise itself is rarely what annoys customers. How they hear about it is. A short, honest message sent in good time is easy to accept. A cold notice that lands out of nowhere is what gets people shopping around." },
      { t: "h2", text: "The message most businesses send" },
      { t: "p", text: "It usually looks like the one in the picture above: \"Dear valued customer\", \"due to rising costs\", \"effective immediately\", \"we apologise for any inconvenience\". Every line works against you. \"Effective immediately\" gives nobody time to plan. \"Rising costs\" says nothing. And the apology makes a fair business decision sound like something you did wrong." },
      { t: "p", text: "The fix is the same email, rewritten in three steps." },
      { t: "h2", text: "1. Give a date, a month ahead" },
      { t: "p", text: "Pick the day the new prices start and tell customers about a month before. That gives them time to plan, budget or book, and it shows you're not springing it on them. Put the date in the subject line too, so the message is clear before anyone opens it." },
      img("tell-customers-prices-going-up", "slide-02-give-a-date", "Step 1, give a date a month ahead: the subject reads Our prices from 1 January, and the first line says From 1 January, our prices go up by 8%."),
      { t: "list", items: [
        ["Say", "\"From [date], our prices go up by [amount].\""],
        ["Don't", "write \"effective immediately\", or hide the date at the bottom of the message."],
      ] },
      { t: "h2", text: "2. Say why, and what stays the same" },
      { t: "p", text: "One honest sentence on why is enough: your costs went up. Then say the part customers actually care about, which is what isn't changing. The same people, the same service, the same standard of work. Honest beats sorry. You don't need to apologise for charging what the work costs." },
      img("tell-customers-prices-going-up", "slide-03-say-why", "Step 2, say why and what stays the same: Our costs went up this year. Your service won't change."),
      { t: "list", items: [
        ["Say", "\"Our costs went up this year. Your service won't change.\""],
        ["Skip", "the long list of everything that got more expensive. One plain reason reads better than five."],
      ] },
      { t: "h2", text: "3. Give them a reason to book now" },
      { t: "p", text: "The month before the new prices start is a chance, not only a warning. Anyone who books or orders before the date keeps this year's price. Customers who were putting something off now have a reason to do it, so the weeks before the change can fill up instead of going quiet." },
      img("tell-customers-prices-going-up", "slide-04-book-now", "Step 3, give them a reason to book now: Book before 1 January and you keep this year's price. The email is marked Sent."),
      { t: "list", items: [
        ["Say", "\"Book before [date] and you keep this year's price.\""],
        ["Then", "keep your word. If someone books in time, they pay the old price, even if the work happens after the date."],
      ] },
      { t: "h2", text: "The whole message" },
      { t: "p", text: "Put together, it's five short lines. Send it from your own name, and send everyone the same message so nobody hears a different story." },
      { t: "list", items: [
        ["Subject:", "Our prices from [date]"],
        ["Message:", "\"Hi [name], from [date], our prices go up by [amount]. Our costs went up this year. Your service won't change. Book before [date] and you keep this year's price. Thank you for choosing us.\""],
      ] },
      { t: "h2", text: "A few things that make it go smoothly" },
      { t: "list", items: [
        ["Tell your best customers first", "A quick call before the email goes out, with the same news, shows them they matter."],
        ["Decide what happens to open quotes", "Will a quote sent last week keep the old price? Decide now, and make sure everyone on the team gives the same answer."],
        ["Change every price before the date", "Your price list, your quotes, your booking page and your invoices should all say the same thing on day one."],
      ] },
      { t: "h2", text: "When one price change means five updates" },
      { t: "p", text: "For a lot of businesses, the message is the easy part. The hard part is changing the price everywhere it lives: the price list, the quote template, the booking page, the invoice items and the spreadsheet someone keeps on the side. Miss one, and a customer gets quoted last year's price a month after the change." },
      { t: "p", text: "That's the kind of thing we build at Flowrate: quote, booking and invoicing tools that work from one price list, so a price changed once is changed everywhere. Custom software for any business, built around how you already work." },
      { t: "see", href: "/sketch", text: "Sketch the app that would keep your prices in one place" },
      { t: "see", href: "/work", text: "Try working demos of apps we've built" },
    ],
  },
  {
    slug: "three-messages-late-payment",
    title: "A customer hasn't paid. The three messages to send, and when",
    seoTitle: "A customer hasn't paid? Three messages to send",
    description: "What to send when an invoice goes unpaid: a friendly nudge on day 1, a clear date on day 7, and a firm but kind message on day 14, with wording to copy.",
    date: "2026-11-09",
    cover: "/blog/three-messages-late-payment/cover.jpg",
    coverAlt: "Payment reminders for one invoice: the day 1 and day 7 messages sent, and day 14 not needed because the invoice was paid after the day 7 message.",
    body: [
      { t: "p", text: "An invoice is past its due date and the money hasn't come in. Most owners do one of two things: they say nothing and hope, or they wait until they're annoyed and send something sharp. Neither gets you paid faster. What works better is boring: three short messages, sent on set days, each one a little firmer than the last." },
      { t: "h2", text: "Why a set plan beats chasing when you remember" },
      { t: "p", text: "Late payers are usually not villains. Often the invoice got buried, or the person who pays the bills never saw it. A calm message on a fixed day fixes most of those. The plan also takes the feeling out of it for you: you're not deciding whether it's rude to ask, you're just sending day 7's message because it's day 7." },
      { t: "h2", text: "Day 1: a friendly nudge" },
      { t: "p", text: "The day after it was due. Keep it light and make paying easy: the invoice number, the amount, and the link or bank details right there in the message, so they can pay in the time it takes to read it." },
      img("three-messages-late-payment", "slide-02-day-1-friendly-nudge", "Day 1 message: Hi name, just a reminder that invoice number for amount was due yesterday. Here's the link to pay. Thanks!"),
      { t: "list", items: [
        ["Say", "\"Hi [name], just a reminder that invoice [#] for [amount] was due yesterday. Here's the link to pay: [link]. Thanks!\""],
        ["Don't", "apologise for asking, or leave out the amount and make them go and look it up."],
      ] },
      { t: "h2", text: "Day 7: ask for one clear date" },
      { t: "p", text: "A week late, the question changes from \"did you see it?\" to \"when?\". Ask for a specific day. A vague \"soon\" is easy to forget; a date they chose is one they tend to keep." },
      img("three-messages-late-payment", "slide-03-day-7-a-clear-date", "Day 7 message: Hi name, invoice number is a week late now. Could you pay it by day and date? Here's the link."),
      { t: "list", items: [
        ["Say", "\"Hi [name], invoice [#] is a week late now. Could you pay it by [day and date]? Here's the link: [link].\""],
        ["Then", "write the date they give you down somewhere you'll actually see it, and check on that day."],
      ] },
      { t: "h2", text: "Day 14: firm, but kind" },
      { t: "p", text: "Two weeks late, say what happens next, and offer a way out. Pausing new work until it's paid is fair and easy to explain. Offering to split the amount into two payments often unsticks a customer who wants to pay but can't do it all at once." },
      img("three-messages-late-payment", "slide-04-day-14-firm-but-kind", "Day 14 message: Hi name, invoice number is two weeks late. Please pay by date, or we'll pause new work until it's paid. Happy to split it into two payments."),
      { t: "list", items: [
        ["Say", "\"Hi [name], invoice [#] is two weeks late. Please pay by [date], or we'll pause new work until it's paid. Happy to split it into two payments: [link].\""],
        ["Only promise", "what you'll really do. If you won't pause the work, don't say you will."],
      ] },
      { t: "see", href: "/chase.pdf", text: "Get all three messages on one printable page" },
      { t: "h2", text: "A few things that make every message work better" },
      { t: "list", items: [
        ["Send it where they read", "If they answer WhatsApp and ignore email, send it on WhatsApp."],
        ["Always include the link or bank details", "Every extra step between reading and paying is a reason to do it later."],
        ["Keep a note of what you sent", "So you know which message is next, and nobody in your team sends the same one twice."],
        ["Agree the terms before the job", "A due date that was agreed upfront is much easier to hold someone to."],
      ] },
      { t: "h2", text: "When chasing becomes a job in itself" },
      { t: "p", text: "Three messages are easy to send for one invoice. With twenty open invoices, remembering who's on day 1 and who's on day 14 becomes somebody's whole Friday. That's the point where a system can do it for you: it knows each invoice's due date, sends the right message on the right day in your words, and stops as soon as the payment lands." },
      { t: "p", text: "That's the kind of thing we build at Flowrate: custom software shaped around how your business already works, so the chasing happens on time without anyone having to remember it." },
      { t: "see", href: "/for/trades", text: "See a job app where the invoice is ready the moment the job is done" },
      { t: "see", href: "/work", text: "Try working demos of apps we've built" },
    ],
  },
  {
    slug: "should-you-build-an-app",
    title: "Do you need a custom app for your business? Six honest questions",
    seoTitle: "Do you need a custom app for your business?",
    description: "Six plain questions to ask before you pay anyone to build an app for your business, with when it's worth it, when to wait, and how to score yourself.",
    date: "2026-11-02",
    cover: "/blog/should-you-build-an-app/cover.jpg",
    coverAlt: "A six-question checklist, Should you build an app?, answered yes five times, with a score card that says worth a conversation.",
    body: [
      { t: "p", text: "Custom software isn't the answer for every business. Sometimes a good template, a spreadsheet or an off-the-shelf tool does the job, and paying for more would be a waste. These six questions help you tell the difference before you pay anyone. Including us." },
      { t: "h2", text: "1. Do you do the same task most days?" },
      { t: "p", text: "Repeated work is where software pays for itself first. If the same quote email, the same job sheet or the same report gets typed out by hand several times a day, that's a strong sign. If it happens once a month, a good template might be all you need." },
      img("should-you-build-an-app", "slide-02-same-task", "A sent folder with the same quote email typed by hand four times in one day."),
      { t: "h2", text: "2. Do several people need the same information?" },
      { t: "p", text: "When the office, the team and the customer all ask about the same job, the answer should live in one place they can all see. If it's just you, a notebook you trust beats an app you don't need." },
      { t: "h2", text: "3. Does it cost you money when it goes wrong?" },
      { t: "p", text: "Count the mistakes, not the minutes. Double bookings, forgotten follow-ups and work that never gets billed are the real cost. If mistakes are rare and cheap to fix, don't pay to solve a problem you don't have." },
      img("should-you-build-an-app", "slide-04-costs-money", "A diary with two jobs double booked at 10:00."),
      { t: "h2", text: "4. Have you tried an off-the-shelf tool?" },
      { t: "p", text: "Try the cheap option first. Custom is for when you've outgrown it: you're using two or three tools and still copying the same customer from one into the next. If you haven't tried one yet, start there, and note what didn't fit." },
      img("should-you-build-an-app", "slide-05-off-the-shelf", "The same customer typed into a bookings app, an invoicing app and a notes app."),
      { t: "h2", text: "5. Do customers have to call you for everything?" },
      { t: "p", text: "If most calls are the same few questions (when are you coming, how much is it, is it done, is it paid), customers could see, book or pay for it themselves and your phone would ring less. If your customers like calling and you like taking the calls, that's good service, not a problem." },
      img("should-you-build-an-app", "slide-06-customers-call", "A call log of customers asking what time someone is coming and whether a job is paid."),
      { t: "see", href: "/for/salons", text: "See a booking app where clients book and get reminders themselves" },
      { t: "h2", text: "6. Can you sketch how your business works?" },
      { t: "p", text: "You don't need a technical spec. If you can draw your process on one page (who does what, in what order), that's the plan an app gets built from. If the way you work changes every week, settle it first, then build." },
      img("should-you-build-an-app", "slide-07-sketch-it", "A hand sketch: customer asks, we quote, they book, we do the job, get paid."),
      { t: "h2", text: "Score yourself" },
      { t: "list", items: [
        ["Four or more yes:", "it's worth a conversation. Software built around how you work will usually pay its way."],
        ["Three or fewer:", "keep what you've got. If a simple tool or a spreadsheet does the job, use it."],
      ] },
      img("should-you-build-an-app", "slide-08-score-yourself", "Score yourself: four or more yes is worth a conversation, three or fewer keep what you've got."),
      { t: "p", text: "Flowrate builds custom apps, dashboards, portals and websites for any business, around how you already work. If you scored four or more, tell us how your work runs on a free call. If you scored less, we'll tell you that too." },
      { t: "see", href: "/work", text: "Try working demos of apps we've built" },
    ],
  },
  {
    slug: "wheres-the-job-right-now",
    title: "Where's the job right now? Ask your business and count the answers",
    seoTitle: "Where's the job right now? Count the answers",
    description: "Ask the team chat, the whiteboard, the spreadsheet and the job sheet where one job is, and you'll often get four answers. Here's why, and what fixes it.",
    date: "2026-10-19",
    cover: "/blog/wheres-the-job-right-now/cover.jpg",
    coverAlt: "Job 0418 showing On site since 10:42, and a customer's text, Is someone still coming today?, answered straight away.",
    body: [
      { t: "p", text: "A customer sends a simple text: is someone still coming today? It should take ten seconds to answer. In a lot of businesses it takes ten minutes, because the answer lives in five places at once." },
      { t: "h2", text: "Five places, five answers" },
      img("wheres-the-job-right-now", "slide-02-team-chat", "The team chat says Dan's got the job."),
      { t: "list", items: [
        ["The team chat", "says somebody's got it. The real update is 200 messages further up."],
        ["The whiteboard", "says Tuesday. It was moved to Wednesday, then somebody leaned on it."],
        ["The spreadsheet", "says \"in progress\". It was last edited three days ago, and there are two rows for the same job."],
        ["The paper job sheet", "says done. It's right, but it's on the dashboard of a van until Friday."],
        ["The person doing the job", "says nothing, because they're on a roof with their phone in the van."],
      ] },
      img("wheres-the-job-right-now", "slide-04-spreadsheet", "The spreadsheet says in progress, with two rows for the same job."),
      { t: "h2", text: "Nobody got it wrong on purpose" },
      { t: "p", text: "Every one of those places was a sensible choice when it started. The trouble is they can't see each other. Each holds a piece of the truth, and someone in the office spends part of every day stitching the pieces together by hand." },
      img("wheres-the-job-right-now", "slide-07-five-answers", "Five answers, one job."),
      { t: "h2", text: "One place, one answer" },
      { t: "p", text: "The fix isn't another tool on top. It's one simple app where the job lives from start to finish: booked, moved, on site, done, invoiced. The person doing the work taps it on their phone; everyone else sees it straight away." },
      img("wheres-the-job-right-now", "slide-08-one-answer", "One app, one answer: the job's timeline on a phone."),
      { t: "p", text: "That's what we build at Flowrate: an app shaped around how your business already works, so the next time a customer asks, the answer is one tap away." },
      { t: "see", href: "/work", text: "Try working demos of apps we've built" },
    ],
  },
  {
    slug: "five-signs-youve-outgrown-your-spreadsheet",
    title: "5 signs you've outgrown your spreadsheet",
    description: "A quick self-check for business owners: five signs a spreadsheet has stopped helping and started running you, and what to do about it.",
    date: "2026-10-19",
    cover: "/blog/five-signs-youve-outgrown-your-spreadsheet/cover.jpg",
    coverAlt: "A spreadsheet called Jobs_FINAL_v3 (2) with tabs Jobs, Jobs (2), Jobs OLD and DON'T USE, a total that should be 6,490.00 but says 1,200.00, and a note asking which tab is the real one.",
    body: [
      { t: "p", text: "Spreadsheets are brilliant for getting started. At some point, though, a lot of businesses notice the spreadsheet is running them, not the other way round. Count how many of these you nod at." },
      { t: "list", items: [
        ["More than one person edits it", "and you're never quite sure whose version is the latest."],
        ["There's a file called FINAL_v3 (2)", "and someone is still working in FINAL_v2."],
        ["There's a column nobody's allowed to touch", "because one wrong edit breaks the formulas."],
        ["The same numbers get typed in twice", "once on paper or in a chat, then again into the sheet."],
        ["Nobody trusts the total", "so someone checks it by hand before every invoice run."],
      ] },
      img("five-signs-youve-outgrown-your-spreadsheet", "slide-03-final-v3", "A spreadsheet file called FINAL_v3."),
      img("five-signs-youve-outgrown-your-spreadsheet", "slide-05-typed-twice", "The same numbers typed in twice."),
      { t: "h2", text: "Two or more? Here's what usually helps" },
      { t: "p", text: "That's normally the point where a simple app beats the sheet. Everyone adds things in one place, from their phone or the office. Everyone sees the same thing. The totals add themselves up, and nobody has to retype a thing." },
      img("five-signs-youve-outgrown-your-spreadsheet", "slide-06-nobody-trusts-the-total", "Nobody trusts the total."),
      { t: "p", text: "And if your spreadsheet still does the job? Keep it. We'd rather tell you that on a free call than build something you don't need." },
      { t: "see", href: "/sketch", text: "Tell us in one sentence what your spreadsheet does, and see a first sketch of the app" },
    ],
  },
  {
    slug: "tech-words-in-plain-english",
    title: "Tech words, in plain English: 12 terms you'll hear when you get an app built",
    seoTitle: "12 app-building terms in plain English",
    description: "Offline mode, sync, the cloud, user roles, automation and seven more words you'll hear when you get an app built, each explained in one plain sentence.",
    date: "2026-10-19",
    cover: "/blog/tech-words-in-plain-english/cover.jpg",
    coverAlt: "A plain-English word list: offline mode, sync, dashboard, audit trail and backup, each explained in one sentence.",
    body: [
      { t: "p", text: "When someone builds software for your business, the conversation fills up with words that sound more complicated than they are. Here are twelve of the most common, each in one plain sentence. Save it for the next time someone says \"sync\" at you." },
      img("tech-words-in-plain-english", "slide-02-offline-mode", "Offline mode, explained."),
      { t: "list", items: [
        ["Offline mode", "The app keeps working with no signal, and sends everything the moment signal is back."],
        ["Sync", "Change something on one screen and everyone else's screen shows it a moment later."],
        ["The cloud", "Your information is kept on secure computers online, not on one laptop in the office."],
        ["Integration", "Two programs passing information to each other, so nobody types the same thing twice."],
        ["Dashboard", "One screen that shows how things stand right now, without phoning anyone to ask."],
        ["User roles", "Each person sees only what their job needs."],
      ] },
      img("tech-words-in-plain-english", "slide-03-sync", "Sync, explained."),
      img("tech-words-in-plain-english", "slide-06-dashboard", "Dashboard, explained."),
      { t: "h2", text: "Six more" },
      { t: "list", items: [
        ["Database", "One organised place where every record lives, so you can find any job in seconds."],
        ["Automation", "The app does the boring next step by itself. A job gets finished; the paperwork just happens."],
        ["Notifications", "A short message on your phone the moment something needs you, so nobody has to keep checking."],
        ["Backup", "A copy of everything, made every night, so a mistake can be undone."],
        ["Audit trail", "A record of who changed what, and when. Nobody has to remember."],
        ["Export", "Your information out as a spreadsheet or PDF, whenever you want it. It's yours."],
      ] },
      img("tech-words-in-plain-english", "slide-03-automation", "Automation, explained."),
      img("tech-words-in-plain-english", "slide-06-audit-trail", "Audit trail, explained."),
      { t: "p", text: "You don't need to know any of these to get a system built. Tell us how your work runs, in your own words, and we'll do the translating." },
      { t: "see", href: "/work#driver-app", text: "See offline mode for yourself: switch the signal off in our driver app demo" },
    ],
  },
  {
    slug: "paper-job-sheet-to-phone",
    title: "From paper job sheet to phone: where each box ends up",
    seoTitle: "Paper job sheet to phone: where each box ends up",
    description: "Follow a paper job sheet onto a phone, box by box: customer, work done, hours, parts, photos and signature, and why nothing needs retyping afterwards.",
    date: "2026-10-19",
    cover: "/blog/paper-job-sheet-to-phone/cover.jpg",
    coverAlt: "A handwritten paper job sheet beside the same job on a phone, with every box filled in and ticked.",
    body: [
      { t: "p", text: "Paper job sheets work, until someone has to read the handwriting, chase the missing photos and type it all into the invoice. Here's what happens to each box when the same sheet becomes an app." },
      img("paper-job-sheet-to-phone", "slide-02-customer", "The customer box, on paper and on the phone."),
      { t: "list", items: [
        ["The customer", "Picked from your list, address included. No more guessing at a scribbled name."],
        ["The work done", "Ticked from a short list, so nothing gets missed off the bill."],
        ["The hours", "Start and finish tapped in; the total is worked out for you."],
        ["The parts", "Chosen from your list, with your prices already on."],
        ["The photos", "Taken inside the job, with the time on them, and saved to it."],
        ["The signature", "Signed on the screen, and the office knows the job's done."],
      ] },
      img("paper-job-sheet-to-phone", "slide-06-photos", "Photos taken inside the job."),
      { t: "h2", text: "Same job, nothing to retype" },
      { t: "p", text: "The point isn't to get rid of the sheet. It's to keep the sheet your team already understands and stop typing it twice. We build the app around the boxes you already use, so the switch feels familiar on day one." },
      img("paper-job-sheet-to-phone", "slide-08-nothing-to-retype", "Same job. Nothing to retype."),
      { t: "see", href: "/for/trades", text: "See what a job app for a trade business looks like" },
    ],
  },
  {
    slug: "why-off-the-shelf-software-doesnt-fit",
    title: "Why off-the-shelf software doesn't fit (and what to do instead)",
    seoTitle: "Why off-the-shelf software doesn't fit",
    description: "Most software makes every business work the same way. Here's why that rarely fits, and how an app built around your business is different.",
    date: "2026-10-19",
    cover: "/blog/why-off-the-shelf-software-doesnt-fit/cover.jpg",
    coverAlt: "A generic New record form asking for a patient ID, ticket priority, SKU and department, with a sticky note: We fix fridges. Which box is the job?",
    body: [
      { t: "p", text: "Off-the-shelf software is built for the average business. Yours isn't average. So you end up bending your work around the software: extra steps, workarounds, a second app for the bit the first one can't do, and a monthly bill that grows every time you need one more feature." },
      { t: "h2", text: "Do it the other way round" },
      { t: "p", text: "Start with how your business actually works, then build the app around it. A plumber's app looks nothing like a salon's, and it shouldn't. Each one speaks the language of the job and shows only what that team needs." },
      img("why-off-the-shelf-software-doesnt-fit", "slide-03-plumbers", "An app for your plumbers."),
      img("why-off-the-shelf-software-doesnt-fit", "slide-07-sawmill", "An app for your sawmill."),
      { t: "h2", text: "What that looks like" },
      { t: "list", items: [
        ["For trades", "job cards, photos and sign-off on site, and invoices drafted from the job."],
        ["For transport", "load sheets and documents from the cab, and a live board for the office."],
        ["For farms", "daily tasks, readings and stock counts that work with no signal."],
        ["For salons", "online booking, client notes and reminders that send themselves."],
        ["For workshops", "batch and quality records on a tablet, searchable in seconds."],
      ] },
      img("why-off-the-shelf-software-doesnt-fit", "slide-08-built-around-you", "Built around your business."),
      { t: "p", text: "That's what Flowrate does, for any business: custom apps, dashboards, portals and websites, built around how you already work." },
      { t: "see", href: "/work", text: "Try working demos of apps we've built for different businesses" },
    ],
  },
];

export const postBySlug = (slug: string) => posts.find((p) => p.slug === slug);
export const fmtDate = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/* Minutes to read, at an easy 220 words a minute (pictures not counted). */
export const readMinutes = (p: Post) => {
  const words = p.body.reduce((n, b) => n + (b.t === "p" || b.t === "h2" ? b.text : b.t === "list" ? b.items.flat().join(" ") : "").split(/\s+/).filter(Boolean).length, 0);
  return Math.max(1, Math.ceil(words / 220));
};
/* The guide after this one (older first, then round to the newest), for the "Read next" card. */
export const nextPost = (slug: string) => {
  const i = posts.findIndex((p) => p.slug === slug);
  return posts[(i + 1) % posts.length];
};
