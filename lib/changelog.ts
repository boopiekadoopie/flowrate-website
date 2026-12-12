/*
 * What's new: plain one-liners about this site and its demos, newest first. Only things a visitor can see,
 * taken from what actually shipped (the git history). Client work stays private, so it is never listed here.
 */
export type ChangeDay = { date: string; items: string[] };

export const CHANGELOG: ChangeDay[] = [
  {
    date: "2026-12-04",
    items: [
      "New guide: Why your quotes go quiet, and four fixes.",
      "Every guide has a new cover that shows the moment it's about, drawn like the screens on the homepage.",
      "Cleaner on phones: the line drawings beside the questions and the guides list no longer take up the screen.",
    ],
  },
  {
    date: "2026-11-30",
    items: [
      "New guide: How to tell customers your prices are going up.",
      "Each industry page now lists the guides written for that kind of business, and each demo on Our work links to its industry page.",
    ],
  },
  {
    date: "2026-11-09",
    items: [
      "New guide: A customer hasn't paid. The three messages to send, and when.",
      "On the driver app demo, a load saved with no signal now shows Load submitted once it reaches the office.",
    ],
  },
  { date: "2026-11-06", items: ["You can now message Andrew on WhatsApp from the contact section, the chat and the footer."] },
  {
    date: "2026-11-05",
    items: [
      "New: Sketch my app. Say what eats your week in a sentence and see a first sketch of the app that would take it over. Pasting a spreadsheet's top row still works there.",
      "Dark mode is now a deep navy, the same as our posts.",
      "New on What we build: Tracking pages. One tap from the team updates the customer's page, and their WhatsApp lands.",
      "Reporting is now the Monday numbers screen: five numbers on one page, and work that was never invoiced drafted in one click. Press Invoice 4 to try it.",
      "New: short films. Our newest videos, playing on a phone below About.",
      "Every phone on the site is now the same realistic device.",
    ],
  },
  {
    date: "2026-11-02",
    items: [
      "New guide: Do you need a custom app for your business? Six honest questions.",
      "Guides now link to the demos and industry pages they mention.",
      "New question in the FAQ: Do you build websites too?",
    ],
  },
  {
    date: "2026-10-14",
    items: [
      "A few soft sounds for the moments that matter, and a switch in the footer to turn them off.",
      "A wink counter: see how many times you've made the mascot wink (it stays in your browser).",
      "New: paste the column names of a spreadsheet and see the simple app it would become.",
      "On the Reports example, each total opens the jobs behind it, and each job opens what was captured on site.",
      "The paperwork around the homepage headline can be picked up and thrown around. Point at the main button to tidy it.",
      "The printable checklist has a QR code that opens the same check on your phone.",
      "The checklist demo on Our work keeps going with your Wi-Fi off, then catches up when the signal is back.",
      "Section headings now rise out of a fine line of light, the same move as our logo.",
      "Sending the contact form folds it into one card of what you sent.",
      "The mascot blinks, winks, leans toward what you point at, and has a thinking face in the chat.",
    ],
  },
  { date: "2026-10-13", items: ["New: Our work, three real apps rebuilt as demos you can try."] },
  {
    date: "2026-10-09",
    items: [
      "A pause button for anyone who prefers the page to stand still.",
      "New Terms of Service and Privacy Policy, in plain language.",
      "Faster pages and accessibility fixes across the site.",
    ],
  },
  { date: "2026-10-08", items: ["Dark mode: switch it in the top bar."] },
  { date: "2026-10-07", items: ["A new homepage, built to show what we build rather than describe it."] },
];
