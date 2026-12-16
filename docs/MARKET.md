# Market

Who Sesen is for, what they use today, and what that costs them. Every number has a source URL; pages were
opened on **2026-12-11** (UTC), and the sources in «Sizing the reachable market» on **2026-12-14**. Quotes are verbatim. Where a fact could not be checked it is not here. Pilot results
with real users: [research/PILOT.md](research/PILOT.md) (started 2026-12-15; by 2026-12-16, three worker accounts with a paid task, from two network addresses). Plan built on this:
[GTM-ROADMAP.md](GTM-ROADMAP.md).

## The problem in numbers

**Small online data work pays late and in lumps.** Platforms hold earnings until a minimum payout because each
payout through PayPal or a bank has a fixed cost.

| Platform | Minimum payout / how small amounts are handled | Payout methods | Source |
|---|---|---|---|
| Prolific | «You need at least £6.00 or $6.00 to cash out.» | PayPal: «You're paid to take studies in real money through PayPal.» | [cash-out help](https://participant-help.prolific.com/en/articles/445064-i-m-having-issues-cashing-out), [participants](https://www.prolific.com/participants) |
| Clickworker | €10 for PayPal and SEPA, $10 for ACH, €/$20 for Payoneer and some direct bank transfers; balances below the minimum carry over | PayPal, SEPA, ACH, Payoneer, bank transfer: «Not all payment methods are available for all Clickworkers.» | [payment methods](https://support-workplace.clickworker.com/en/support/solutions/articles/80000672350) |
| Appen Experts | No fixed minimum, but «we will hold your payment on your behalf where we know the payment is less than the fees» | PayPal, local bank transfer, Airtm, SWIFT, Payoneer, gift card | [payout options](https://appenexperts.com/faq/payments/flexible-payout-options-with-dots/) |
| Amazon Mechanical Turk | «Amazon Mechanical Turk permanently closed on September 30, 2026.» | — | [help](https://www.mturk.com/help) |

**Malaysia is outside the largest research panel.** Prolific: «Prolific is available to participants in most
Organisation for Economic Co-operation and Development (OECD) countries,» followed by a list of 50 countries that
includes Singapore and does not include Malaysia or Indonesia
([country list](https://participant-help.prolific.com/en/article/628d72)).

**Late and cut pay is common in this work.** Reporting on annotation workers in the Philippines: «Of 36 current and
former freelance workers interviewed, all but two said they’ve had payments from the platform delayed, reduced or
canceled after completing tasks.»
([Stars and Stripes / Washington Post, 2023-08-29](https://www.stripes.com/theaters/asia_pacific/2023-08-29/ai-boom-overseas-workers-11208813.html))

## What a small payout costs today

| Rail | Cost | Source |
|---|---|---|
| PayPal Malaysia, withdraw to a Malaysian bank | 3.00 MYR when the withdrawal is 400 MYR or less; «No Fee (when no currency conversion is involved) where MYR withdrawal amount is greater than 400.00 MYR» | [PayPal MY fees](https://www.paypal.com/my/webapps/mpp/merchant-fees) |
| PayPal Malaysia, receive an international commercial payment | 4.40 % + a fixed fee (2.00 MYR); currency conversion 2.5 % | [PayPal MY fees](https://www.paypal.com/my/webapps/mpp/merchant-fees) |
| PayPal Payouts (sender side, US page) | «2% of total transaction amount (not to exceed the maximum fee cap below)»; cap USD 20.00 for international payouts | [PayPal US fees](https://www.paypal.com/us/webapps/mpp/merchant-fees) |
| Wise, receive USD by wire or Swift into a Malaysian account | 6.11 USD per payment | [Wise MY receive pricing](https://wise.com/my/pricing/receive) |
| CHIP Send (Malaysian payouts to bank accounts) | «Transfer fee: RM 1.00 per successful transfer»; RM 1.00 one-time bank account verification | [CHIP pricing](https://chip-in.asia/pricing) |

A one-minute task worth a few sen cannot be paid one at a time on any of these rails; the fixed part of the fee is
larger than the payment. That is why platforms batch.

**On Fiber.** A Sesen task is paid over the worker's own channel with the platform node: no on-chain transaction per
task. On-chain transactions happen when the channel opens and when the worker withdraws (channel close, fee rate
`pengeluaran_kadar_yuran` in `config/sesen.json`). Measured on testnet, from the platform's «pass» to the worker's
invoice `Paid`: median 1003 ms, p95 2719 ms, n = 116 ([TEST-RESULTS.md](TEST-RESULTS.md), «Live measurements
H1–H3»). Testnet CKB has no value; the comparison is about the shape of the cost (none per task), not a price.

## Market size

«The data labeling market size stands at USD 2.61 billion in 2026 and is projected to climb to USD 7.02 billion by
2031, reflecting a robust 21.94% CAGR» — Mordor Intelligence
([data labeling market](https://www.mordorintelligence.com/industry-reports/data-labeling-market)). This is the
global market; the Malay-language share is not published.

## Sizing the reachable market (2026-12-14)

No published figure gives the Malay share of the market above, so this is my own estimate, built from the sources
below and a working price that is an **assumption**, not a price anyone has paid: 30 sen to the worker for a
one-minute task, 40 tasks an hour, and Sesen's 10 % fee on top (`yuran_platform_peratus` in `config/sesen.json`).

| Number | Source | Quote or method |
|---|---|---|
| Malaysia's minimum wage: RM 1,700 a month, RM 8.72 an hour, for all employers from 1 August 2025 | [Skrine, Minimum Wages Order 2024 gazetted](https://www.skrine.com/insights/alerts/december-2024/minimum-wages-order-2024-gazetted) | «On 1 August 2025, the minimum monthly wages of RM 1,700 will apply to all employers regardless of number of employees.» RM 8.72 is the hourly rate in the same page's table |
| 1,264,541 students in Malaysian higher education on 31 December 2025 | [Malay Mail, 2026-07-05](https://www.malaymail.com/news/malaysia/2026/07/05/mohe-international-students-form-126pc-of-ipt-enrolment-and-do-not-reduce-opportunities-for-malaysians/226435) | «Data from the MyMoHES system shows total enrolment at 1,264,541 students,» (Ministry of Higher Education) |
| Prolific: USD 8 an hour minimum participant pay; 42.8 % platform fee | [payment principles](https://researcher-help.prolific.com/en/articles/445230-prolifics-payment-principles); [pricing](https://www.prolific.com/pricing) | «the minimum pay allowed is £6.00 / $8.00 per hour»; «our platform fee is usually 42.8% for corporate customers» |
| 838 datasets tagged Malay, 2,358 tagged Indonesian | Hugging Face API, `https://huggingface.co/api/datasets?filter=language:ms` and `language:id`, following the `Link` header to the end | counted 2026-12-15T17:24Z (2026-12-14T21:11Z: 836 and 2,353) |
| USD 1 = RM 4.17 | [Bank Negara Malaysia API](https://api.bnm.gov.my/public/exchange-rate/usd/date/2026-12-11?session=1700&quote=rm) (header `Accept: application/vnd.BNM.API.v1+json`) | 11 December 2026, 17:00 session: buying 4.1660, selling 4.1690, middle 4.1675 |

Arithmetic, with the assumptions named:

- **Requester cost per participant-hour.** Prolific: USD 8 × 1.428 = USD 11.42, and Malaysia is not on its country
  list. Sesen at the working price: 40 × RM 0.30 = RM 12.00 to the worker, × 1.10 = RM 13.20, ÷ 4.17 = about USD 3.17.
  The worker's RM 12.00 an hour is above the RM 8.72 minimum wage.
- **One evaluation batch.** A task holds five items and one of them is Sesen's hidden check, so it carries four
  paid judgments. 2,000 items × 3 judgments ÷ 4 paid judgments per task = 1,500 tasks × RM 0.33 = RM 495
  (RM 450 to workers, RM 45 to Sesen). Batches hold up to 500 items (`kelompok_butir_maks`).
- **SAM, my estimate.** 838 + 2,358 = 3,196 datasets. Many are multilingual or from the same team, so this is a
  ceiling on teams working in these languages, not a count of buyers. If one team in ten buys two batches a year:
  3,196 × 10 % × 2 × RM 495 ≈ RM 316,000 a year. That is small.
- **SOM, first 12 months on mainnet.** 5 requester teams × 4 batches = 20 batches × 1,500 = 30,000 paid tasks
  × RM 0.33 ≈ RM 9,900 through the platform.
- **Acquisition.** If reaching a worker who completes ten paid tasks costs RM 2, the 3 sen fee pays it back after
  RM 2 ÷ RM 0.03 ≈ 67 tasks. The RM 2 is an assumption; acquisition cost is not measured.

Price is the lever: Sesen at the working price costs a requester about 28 % of Prolific's floor per participant-hour.
Whether a team buys at that price is the first thing to test with an outside requester.

## Demand for Malay and Indonesian data

Active open projects that build or evaluate models for Malay and Indonesian, i.e. teams that need human judgements in
these languages:

| Project | What it is | Source |
|---|---|---|
| Mesolitica | Malaysian lab publishing Malay models and datasets (speech, translation) | [huggingface.co/mesolitica](https://huggingface.co/mesolitica) |
| Malaya | «Natural Language Toolkit for Malaysian language» | [github.com/mesolitica/malaya](https://github.com/mesolitica/malaya) |
| SEA-LION (AI Singapore) | «a family of efficient, open-source, multilingual, multimodal language models»; its safety models cover Indonesian and Malay | [sea-lion.ai](https://sea-lion.ai/) |
| Sailor (Sea AI Lab) | Language models «focusing on languages such as Indonesian, Thai, Vietnamese, Malay, and Lao» | [github.com/sail-sg/sailor-llm](https://github.com/sail-sg/sailor-llm) |
| SEACrowd | «a joint collaboration to collect NLP datasets for Southeast Asian languages.» | [github.com/SEACrowd/seacrowd-datahub](https://github.com/SEACrowd/seacrowd-datahub) |
| IndoNLU | «a collection of Natural Language Understanding (NLU) resources for Bahasa Indonesia with 12 downstream tasks.» | [github.com/IndoNLP/indonlu](https://github.com/IndoNLP/indonlu) |

Every one of these needs evaluation data that a native speaker has judged. None of them is a Sesen customer;
outside requesters so far: **none**.

## Who Sesen serves

- **Workers:** university students in Malaysia, on phones, without crypto, who want to know the pay exists before they
  start and want it without a minimum.
- **Requesters:** small language-model and ML teams and researchers who need 100–5,000 Malay judgements (including
  mixed Malay-English) and will not sign a vendor contract for that size.

## Product-market fit: what is shown and what is not

| Claim | Evidence today |
|---|---|
| Per-task payment works end to end on Fiber | Yes, on testnet: [TEST-RESULTS.md](TEST-RESULTS.md) (H1–H3, payment hashes) |
| Students will do the tasks | Barely tested: the pilot opened on 2026-12-15; by 2026-12-16 06:13 UTC 3 worker accounts from 2 network addresses had each finished a paid task ([research/PILOT.md](research/PILOT.md)) |
| Requesters will pay for Malay judgements | No outside requester yet |

## Acquisition

Campus organisers with invite codes, requesters who share their own batch links, and open datasets as the public
face. Details and the conditions for each step: [GTM-ROADMAP.md](GTM-ROADMAP.md).
