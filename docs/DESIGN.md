# App design

The approved design is the Claude Design canvas "GrowthDialer Dialer redesign" (23 December 2026):
https://claude.ai/artifact/FYWrHAu8PfTVN8oqkZvoJ3

- Dark menu (#111118), white work area, the brand kit's violet #5A49E6 as the one accent (it matches the logo; changed from #6D28D9 on 24 Dec 2026), Inter everywhere.
- Every page is a full-width work surface: a 64px bar, a tool row, then rows with hairlines. No stacked cards.
- Phone numbers always show the flag of their country (`components/v2/phone-number.tsx`).
- Dropdowns, pop-ups and menus come from `components/v2/controls.tsx`, never the browser's own.
- Status colours come from `StatusTag` and `Result` in `components/v2/lead.tsx`.
- Never show a number, place or feature without real data behind it.
- The menu is grouped (Calling, Results, Setup) from `lib/nav.ts`. It folds to a 62px strip and opens over the page on hover, so the page never moves.
- During a call or a dialing session the menu folds itself and Upgrade is hidden (`useFocusMode`). Nothing may compete with the call.
- One violet button per screen. The account line shows the plan ("Trial"); the phone line is a dot and speaks only when something is wrong.
- AI features get their own pages under the "AI" group in the menu (Receptionist first; the AI Caller and the rest join it when they work). They are not rows in Settings.
- Home is "Today": everyone who needs you in one list (messages, promised calls, missed calls, new texts), one action per row, then Start dialing. Charts live in Reports, not on Home.
- Top right of every page, in the title row: help, notifications, account (`components/v2/top-tools.tsx`). The bell lists who is waiting and shows a dot only for arrivals since it was last opened. The account picture carries the phone-line dot. During a call only the account stays. On a phone these are hidden: the bottom bar shows who is waiting and More holds Sign out. The side menu ends with Upgrade only.
- The menu has one level: groups and places, nothing under a place. Pages of a place are tabs under its title. (Lines under a place were tried on 24 Dec 2026 and removed the same day: they repeated what the page already shows.)
- The Dialer names its two ways of calling: Power (one at a time) and Parallel (several lines).
- The user decides: a caller can be marked as done (Home, Inbox, key E) and brought back; sort orders are remembered per device (`useSaved`).
- Plans: `lib/v2/plan.ts` is the one table of what each plan opens. The server refuses what a plan lacks; the app shows the feature with a lock and names the plan that has it. Never hide a locked feature, never show a price that is not charged.
- The free trial is for calling: power dialer, leads, reports (owner, 25 Dec 2026). Minutes left stand beside Help, days on the Upgrade button, all of it with the number in the account menu. Call tools in Settings show `PlanLock` instead of a switch; `hasCallTools` refuses them on the server.
- Repeated actions in rows ("Add name") appear on hover, not on every row.

## Website and sign-up (25 December 2026)
Studied: PlusVibe, HappierLeads, Nooks, Orum, Salesfinity. Home page in `app/(marketing)/home.css` and `components/marketing/home`, account pages in `app/(auth)/auth.css`.
- Two colors: the brand violet, and green (the dot in the logo) for a real person on the line and for good news (saved, available, included). Bricolage Grotesque for headings.
- Right under the headline on the home page is a dialer the visitor can use, drawn like the ringing stage in the app. It says it is a sample.
- No customer logos, reviews or counts until they are real. Prices of other dialers are in `lib/marketing/public-prices.ts` with the day they were read.
- One action per screen: Start free trial. The sign-up form asks for name, email and password, nothing else.

Everything below is the earlier reference. It is kept for history; where it differs, the notes above win.

---

# GrowthDialer design

`demo.html` is the reference. Open it and play the whole loop first: P, someone answers, N, Esc, Space, 1-8, then open Calls. Where this file and the demo differ, the demo wins.

## Rules for the codebase
- Change the look only. Keep all calling, billing, consent, DNC, calling-hours and number-cap logic.
- Real data only. If something in the demo has no data source (openers, "why call", summary, next steps, cost per conversation), hide it and list it for the owner.
- Never show vendor names.

## Three ideas that hold the product together
1. **Orange means a real person is on the line.** Never use it for anything else decorative.
2. **A live call looks like the call record.** Same two tracks (you in ink, them in orange) and same transcript on the Dialer and on Calls. Build them once, as shared components.
3. **One key to the next call.** Saving an outcome dials the next people; Undo is available for 5 seconds.

## Tokens
bg #F3F4F4, panel #FFFFFF, ink #15181A, muted #5E6669, line #E3E6E7, strong line #CFD4D6, soft #F0F2F2, orange #FF5A1F, after-call tint #FFF0EA, end call red #D9363E.
Hanken Grotesk, tabular numbers, Lucide icons. Primary button is ink black. Radius: panel 12, call card 14, button 8. No gradients, glow or emoji.

## Layout
Sidebar 212px, one white panel, a 58px top bar with the title and page actions.
- Dialer: working area + 292px context column.
- Calls: 340px list + detail (name, track card, transcript, summary and next steps).
- Lists are rows with hairlines, not cards.

## Adding a feature
- Action on the live call: button in the control row, with a shortcut. End call stays last and red.
- Information about the person: row in the right column.
- Something learned from a call: in the call record, under Summary / Next steps.
- A whole new area: a sidebar item and a page with the same top bar, using list + detail or a table.
No floating widgets and no modals over a live call.

## Build order
1. Tokens, font, sidebar and panel. 2. Track and transcript components. 3. Dialer: ready, ringing, live. Stop and show screenshots.
4. Outcome and Calls. 5. Home, Leads, Numbers, Coaching.

## Data on Home and Reports (24 December 2026)
Studied: Nooks (dialer, reporting), JustCall dashboard, Aircall outbound report, Orum glossary.
- Reports: a number has the change against the time before (`Delta`) and a note. No little trend lines and no chart where there are too few calls to say something.
- All numbers come from `lib/v2/insights.ts` through `/api/v2/insights`. A conversation is a pick-up of 30 seconds or more, or a shorter one with a good result.
- Charts and tables share `components/v2/charts.tsx`: gridlines with round numbers, two shades of violet, a dark tip on hover and on arrow keys.
- Advice (`adviceFrom`) needs enough calls before it speaks, and always has one action.
- Lists that hold data can be exported, show the columns the user picks, and keep saved views on the device.
- A lead's status is read and written only through `lib/v2/lead-status.ts`: the database has no word for "interested".
- The person behind a number is one block everywhere (`PersonCard`): status, work, list, notes, Edit. Used in Inbox and Calls.
- The Dialer calls exactly the people on screen in the order on screen. Default order "Best to call" is `bestFirst` in `lib/v2/queue-view.ts`. Numbers that cannot be dialed sit in their own folded group with the way to fix them.
- Lists: the name given at import is kept in the lead's `source`. Leads, Dialer and Reports can all be read by list.
- Numbers in Reports open the calls behind them: `/v2/calls?days=&show=&outcome=&line=&place=&wd=&hour=`.

## Home (24 December 2026, second version)
The first version (five number boxes, bar chart, funnel) repeated Reports and looked like any dashboard. Home now answers three questions and nothing else:
- How is my day going? One sentence and the day line (`DayLine`): every call is a mark at its time, as tall as the talk was long, incoming calls under the line. This is the one picture only a dialer can draw; keep it the only picture on Home.
- Who do I call now? Five people from the real order, each with the reason in plain words and the time where they are.
- Who waits for me, and which talks have no result yet?
No boxes, tinted panels, icon circles or trends on Home. Trends live in Reports.
- Hours of the day are always on the clock of the person called (`theirTime`), never the clock of the user. Never advise a call before 8 AM or after 9 PM there.
- A lead without a name shows its number or "No name", never "Unknown Lead". "New" is only for people never called.
- Always check a page with the shape of real data: missing names, few calls, hidden callers. Full, tidy sample data hides the faults.

## One person (24 December 2026)
- Opening a lead shows who they are on the left and everything that happened on the right (`LeadTimeline`): calls, texts, notes, messages the receptionist took, status changes, when they were added. A phone shows History first, Details one tap away.
- The same history is used in Leads, Dialer, Inbox and Calls. Do not build another list of past calls.
- Unanswered calls in a row are one line ("You called 3 times, no answer"). A call with a note or a result is never folded away.
- Notes are rows in `activities` (type `note`), so each has its own time. Removing one hides it (`metadata.removed`), so Undo works. A lead's own `notes` field ("About them") is for what stays true: who to ask for, what they use.

## Team, the bell and moving pictures (24 December 2026)
- Team is one page (`/v2/team`) for the owner and managers: the list of people is also the comparison of their numbers. Reports and Calls have one extra choice, whose they are. A rep never sees Team, other people's numbers or anything to buy.
- What someone did before joining stays private. A colleague's call can be heard and read, not changed. Do-not-call counts for the whole team.
- All rights are checked on the server (`lib/v2/team-server.ts`, table `team_people`). Do not use the older `workspace_*` tables: their rules let every member read everything.
- The bell has two tabs. Notifications are things that happened; To-Do is what is still to do, in the order to do it, one line per person. A to-do is a sentence ("Call Maya Ortiz back") and can be finished right there.
- Pictures (`components/v2/pic.tsx`) are drawn by us, in the app's colors, about calling. They stand on pages with nothing to show and at the end of work, never next to data. Things arrive once; anything that keeps moving is slow and rests long. Everything stands still for people who ask for less motion.
- New CSS class names: check first that `v2.css` does not already use them. `.pick` was taken by the drop-downs, and a second `.pick` changed every one of them.

## Quiet by default (24 December 2026, after the owner's review)
- Messages are a small white line at the bottom (`AppToaster`), and only for something that can be undone or went wrong. What was saved says so where it was changed: the button turns to "Saved" (`useFlash`), the copy icon to a tick, Settings says "Saved" in its header. Never a strip across the top.
- One control for one question. The Dialer asks "how do you want to call" in one place (power or parallel, how many people, from which numbers); the choice is kept, and the Start button repeats it.
- No keyboard hints on ordinary buttons or in footers. Keys work and are listed under Help. In a live call the keys stay visible, because there speed counts.
- No search box in the menu. Ctrl K and Help open the search.
- A list with something open beside it uses `.split` with `SplitHandle` (drag, arrow keys, double click to reset) and `SplitClose`. Closed means the list gets the whole page and more columns. Both are remembered.
- A colored tag means something happened. "New" is plain text.
- Numbers: every number says how it is doing and why, from its own calls (`lib/v2/number-care.ts`): people stop answering before any lookup shows a warning. "Where your leads are" turns that into the next number to get.
- Reports has five parts under one header. The number you click is the number the chart shows; the dashed line is what was usual before. "Conversations" counts words in transcripts (`lib/v2/talk-stats.ts`): who talks, questions asked, what people say. Nothing is shown as an average from fewer than three talks.
- Voicemail is not a person: `lib/v2/greeting.ts` hears a greeting (live words, or the transcript after the call) and marks the call "Voicemail" so reports stay true. In a call the line under the header turns to "This is their voicemail" with one button, "Leave my message" (V): the message plays, the call ends, the result is saved and the list moves on. A phone that screens calls gets its own hint.
- Advice only names a difference that is more than chance (`sureGap`). Numbers and Reports use the same rule, so they never disagree.
- Calling several people at once uses ONE open line (`lib/parallel-dial/line.ts`): the browser's line opens when the round starts and stays open. Whoever picks up is joined to it at once and checked for voicemail while you greet them; a voicemail is taken off and the next one comes. The line is parked between people, never rung again. Only with "Leave my message on voicemails" does the check come first. State lives on the server; `tests/v2-open-line.test.mjs` plays whole rounds against it, so change the rules there first.
- Your picture: Google's by itself, your own when you upload one, initials when you take it away (`lib/v2/person.ts`). What someone chose here is kept apart (`own_name`, `own_picture`), because Google writes over the account's name and picture at every sign-in. The account menu shows the face with a dot for the phone line; words about the line appear only when it does not work.
