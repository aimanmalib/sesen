# Design

The contract the interface follows. Parts that can be measured are enforced by tests (`tests/web.test.ts`,
`e2e/floor.spec.ts`).

## Who and where

Workers are university students on phones, often in the evening; judges arrive on laptops with a few minutes.
Dark is the default theme (product decision K-14), light is one tap away and remembered.

## The first screen

1. The promise, as one sentence the worker cares about (`hero.title`).
2. Who it is for and what it costs them (`hero.lead`).
3. The product itself: the worker's task card replaying the latest paid task (locked, five judgments, paid) with its
   real amount, payment hash and settle time from `/api/live`. The caption says when that task was a scripted run and
   that the question is a sample. With no answer or no paid task the card plays an example and says so. On a laptop it
   sits in a drawn phone; on a phone the card stands alone above the button.
4. One accent button that starts the worker app, one outlined button for "how it works".
5. The mechanism in one sentence (`hero.how`) and the network note (CKB testnet).

At 1440 x 900 items 1 to 4 are on the first screen on a first visit, in both languages (`e2e/hero.spec.ts`).

Behind the hero runs the world of the product: a field of one-sen cells. A cell is outlined when pay is locked
and filled when it settles, then fades. It is drawn on a canvas with opacity only, and pauses when off screen,
in a hidden tab, or with reduced motion.

## Worker setup (`/work`)

An operate screen: one accent button (start setup), everything else quiet. A short name, and an invite code while
the gate is on. Then two columns on a laptop, one on a phone: the setup panel and the eligibility quiz. The panel
lists the four real steps as a column of sen cells, the hero's motif: outlined while waiting, the outline breathing
(opacity only) while working, filled with the accent when done, joined by a rule that turns accent as steps finish.
The seed and channel steps link their transaction hashes (mono, shortened) to the testnet explorer. The lead and the note under the steps
are two sentences each; the rest sits under a «More» disclosure. The channel reserve sentence stays on the channel step itself. Each step opens with its
title at the top of the screen (ADR 0033). Quiz questions
are Malay first with the English gloss quiet underneath; each option is a full-width row of at least 44 px.
Under the title one line says which step runs and about how long is left (typical step times from config, ADR 0025);
past a step's typical time it says «taking longer than usual» in the quiet ink. A failure or a stalled step starts
setup again by itself after a short wait, shown in plain text with its count and an outlined «Try now» button; no box
inside the panel. After the automatic retries, errors say what happened and offer one retry; finished steps are kept.

## Paid task (`/work`, after setup)

The task card replaces the ready message's back link once the quiz is passed. One flat card: the state line in
heavy type (the PRD's own words, "LOCKED FOR YOU: n CKB", then "PAID" or "NOT PAID"), the payment hash in mono,
and a row of five sen cells, one per judgment, filled as each is done. The card's border turns accent while pay is
locked. A sentence is a wrapping row of word buttons (44 px minimum both ways); a tapped word takes the soft accent.
The ask is Malay with the English gloss quiet beside it. One accent button (next / send), one outlined button
("show me a failed check"), and "leave this task" as a quiet underlined text button. The result is a stamp, the
card's one authored moment (scale and opacity, once): accent-filled "PAID" with the settle time in ms, or an
outlined "Nothing moved" with the reason.

## Task kinds and practice (`/work`)

Above the start button sits a row of three pills for the kind of the next task (English words, better translation,
customer intent); the chosen pill takes the soft accent. T1 shows the English line large, then the two Malay
readings as full-width stacked choices, each led by a small outlined letter in mono, and a quieter "both read
equally well" choice under them. T3 shows the customer's message as a chat bubble (one tight corner), then the
five intents as pills. A choice is needed before next/send. Practice is the same card without the accent border
or the lock line: a heavy title, four items, then the score and a row of cells, hollow with a cross-line for a
wrong item.

## Wallet (`/work`, under the task card)

Separated from the card by a rule, not another card. The balance in heavy display type with tabular figures, the
node's own figure; one quiet line under it. After the first payment and before a backup, a soft-accent note asks
for the recovery file and the download button becomes the one accent button; otherwise both actions are outlined.
Withdraw opens an inline form (address field, the amount in the hint, one accent button). History is a plain list
of rows: amount, kind, time, short hash in mono at the end.

## Requester workspace (`/request`)

An operate screen for language-model teams on laptops. Before a workspace exists: one name field and one accent
button. After: two columns on a laptop (batches and the new-batch form on the left, the workspace on the right and
sticky), one column on a phone with the workspace first. The workspace shows the balance in heavy display type with
tabular figures, the custody note, "Add money" (the demo button carries a small outlined DEMO tag in mono; the Fiber
invoice opens inline and shows the invoice in a mono box), and the secret link in the same mono box. Batches are rows
separated by rules, not cards: the name in heavy type with a status pill (soft accent while running), then the
judgments as a row of sen cells (filled accent per judgment done, at most 40 cells), then five figures as a
definition list (judgments, pass rate, agreement, spent, locked now), then outlined buttons and "End batch" as a
quiet text button. Under them, while the batch is not ended, the worker link in the same mono box with an outlined
"Copy worker link", and a quiet "Show answers" text button that opens the answers table: item, answers (worker number
in small mono, the answer in words; a scripted vote dimmed with the outlined mono tag), majority, agreement. Rules
between rows, no cards; below 640 px each row becomes a stack with the column name before each value. From 1024 px the workspace reads at body size: notes, figure names, status pills, worker numbers, task-kind chips and the answers table use `--fs-body`, and each answer row is at least `--touch` tall with three spacing units between columns. The form's
outlined "Load n sample sentences" sits beside "Upload CSV". The new-batch form's one accent button is "Create batch"; the cost preview is the form's one
figure in display type, on the soft accent.

## Judge guide (every page but /admin)

A band in the page flow under the header, on the soft accent, never an overlay. It opens by itself on the first
visit as one row (title toggle, an outlined "Start step 1" button, close), so the hero stays on the first screen. The
title opens one line of lead and the five steps of the judge path (four as a worker, the last on `/request`) as a real ordered list, each a link with an outlined
cell (filled accent for the step whose page is open, with a "You are here" pill). On a laptop the steps sit in five
columns with their text; on a phone the list shows titles only, plus the text of the current step.
Picking a step folds the band to one row ("Step n of 5"); the cross button hides it for good; the footer opens it
again.

## Proof wall (`/live`), How it works (`/how`), Real and simulated (`/real`)

Read pages. The headline in display type, a lead, then the content. `/live`: four totals as a definition list
(rule above each, accent rule on the first, figures in mono), then the field: one sen cell per locked task, newest
first (filled accent = paid, crossed = lock cancelled, breathing outline = locked now); a cell that arrives while
the page is open plays one scale-and-opacity entrance. Payments are a table on a laptop and labelled rows on a
phone; scripted live-check runs carry a small outlined "scripted" tag. Funding transactions are mono links to the
testnet explorer. Both lists open with ten rows and an outlined «Show more» button under them (ADR 0033). `/how`: a sequence between two lifelines drawn in HTML and CSS (labels reflow, readable at
320 px); the pass path is accent, the failure path dashed and quiet. `/real`: the declared real/simulated split,
then the build status table the start page also shows.

## Pilot (`/work?pilot=CODE`, under the task card, `/admin`)

Consent lives inside the start form, between the invite code and the start button, framed by two rules rather than a
card: a sub-heading, one quiet line, four plain points each led by a small hollow accent sen cell, and one full-width
checkbox row (44 px+) that takes the soft accent when ticked. The start button stays the one accent button. The
survey sits under the task card, separated by a rule like the wallet: four 1–5 questions as rows of sen cells (mono
numerals; hollow until chosen, then filled with the accent), the scale's ends named under the row, one open question
in a plain text area, and an outlined send button so the task card keeps the screen's accent button. After sending,
one line confirms. Admin adds a pilot checkbox to the invite form (the new code is shown with its link), a pilot tag
in the code list, a pilot column in the workers table and a pilot block of five facts in the admin fact style.

## Admin (`/admin`)

An operate screen behind basic auth. Four facts (node, seed wallet, channels, seeds in 24 h), then blocks
separated by rules: pause (the one accent button while running), invite codes (inline form, list), workers
(scrollable table), config in force (mono, scrollable).

## Tokens

All colour, font and size values live in `apps/web/src/styles/tokens.css`; no other file may hold a colour
literal (tested).

| Role | Dark | Light |
|---|---|---|
| Page | `#0b1010` | `#fffcf6` |
| Ink | `#fafafa` | `#181818` |
| Quiet ink | `#a7b0ae` | `#55524c` |
| Accent (one per screen as a button) | `#ff2f00` | `#ff2f00` |
| Accent soft | `#2d140e` | `#ffdfd4` |
| Rule | `#282c2c` | `#e3e1db` |

Text on the accent is the page's dark ink (higher contrast than white). Type: Figtree for everything, Geist
Mono for amounts, hashes and counts only; both self-hosted (no third-party font host, required by the
cross-origin isolation the browser node needs). Sizes are fluid between a 390 px phone and a 1440 px desktop:
headline 53 to 96 px, section titles 26 to 35 px, sub-headings 22 px, body 16 to 17.6 px. Spacing is on an
8 px unit, 65 px between sections, 1280 px content width.

## Motion

One authored moment per page: the headline's words rise in once, and the example task plays once and stays
on "Paid". The field behind it moves slowly. Only `transform` and `opacity` animate; no animated blur or
backdrop filter (it crashes WebKit), no glass header. Reduced motion shows end states.

## Floor

No horizontal overflow at 320 px in either language; every tappable thing at least 44 px; clean console;
focus moves to the heading when a page changes; status text is `aria-live`.

## Not here

Purple or blue gradients, emoji as icons, grids of identical cards, eyebrow labels in capitals, decorative
numbering, stock photos, fonts or scripts from a third-party host, fiat conversions of testnet amounts.
