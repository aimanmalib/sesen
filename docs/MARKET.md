# Market

Who Sesen is for, what they use today, and what that costs them. Every number has a source URL; pages were
opened on **2026-12-11** (UTC), the sources in «Sizing the reachable market» on **2026-12-14**, and those in «Bottom-up market» on **2026-12-17**. Quotes are verbatim. Where a fact could not be checked it is not here. Pilot results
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
  RM 2 ÷ RM 0.03 ≈ 67 tasks. The RM 2 is an assumption; Sesen has no acquisition data yet.

Price is the lever: Sesen at the working price costs a requester about 28 % of Prolific's floor per participant-hour.
Whether a team buys at that price is the first thing to test with an outside requester.

## Bottom-up market (2026-12-18)

Built from the bottom: who buys Malay data today, what they pay elsewhere, how many students could do the work, and what
a payout costs. Every page below was opened on **2026-12-17** (UTC) unless a row says otherwise; the Fiber fee was
measured the same day on CKB testnet. Assumptions are marked **assumption**.

### Named buyers of Malay data

Organisations that build Malay language models or collect Malay data, from what they publish. None of them is a Sesen
customer. YTL AI Labs, AI Singapore (SEA-LION) and SEACrowd were sent a free-batch offer by email on 2026-12-16; none has
replied, so they are listed here as model builders from public sources, not as customers or as interested.

| Organisation | What they publish | Source (opened 2026-12-17) |
|---|---|---|
| YTL AI Labs | ILMU, launched 12 August 2025, «Malaysia’s first multimodal large language model (LLM)», built with Universiti Malaya; MalayMMLU, «a comprehensive benchmark designed to evaluate large language models (LLMs) in Bahasa Melayu» | [ILMU press release](https://www.ytlpowerinternational.com/press-releases/ytl-ai-labs-launches-ilmu-100-malaysian-ai-built-by-malaysians-for-malaysians/), [MalayMMLU press release](https://www.ytlpowerinternational.com/press-releases/ytl-ai-labs-releases-the-first-malaymmlu) |
| AI Singapore (SEA-LION) | Models and safety tools «across 8 regional languages», Malay among them | [sea-lion.ai](https://sea-lion.ai/) |
| Mesolitica | «We develop Multimodality AI, lab from Malaysia»; open models «including Malaysian context and dataset» | [huggingface.co/mesolitica](https://huggingface.co/mesolitica) |
| Sea AI Lab (Sailor) | «a suite of Open Language Models tailored for South-East Asia», Malay among the languages named | [github.com/sail-sg/sailor-llm](https://github.com/sail-sg/sailor-llm) (README) |
| SEACrowd | «a joint collaboration to collect NLP datasets for Southeast Asian languages» | [github.com/SEACrowd/seacrowd-datahub](https://github.com/SEACrowd/seacrowd-datahub) |

### Annotation prices today

What a team pays today for one human judgement, from public pricing pages.

| Service | Price | Source (opened 2026-12-17) |
|---|---|---|
| Prolific | Participant reward set by the requester, «the minimum pay allowed is £6.00 / $8.00 per hour», plus a platform fee: «usually 42.8% for corporate customers, and a discounted 33.3% for academic or non-profit customers» | [Prolific pricing](https://www.prolific.com/pricing) |
| Amazon Bedrock, human model evaluation with your own workers | «a charge of $0.21 per completed human task», model inference extra; the workers are your own and paid by you | [Amazon Bedrock pricing](https://aws.amazon.com/bedrock/pricing/) |
| Amazon Augmented AI (A2I) | Worked example: «$0.03 per image» for the first 100,000 human-reviewed images, then $0.02; with an outside workforce the reviewer payment is extra, e.g. «$0.012 per page» per reviewer | [Amazon A2I pricing](https://aws.amazon.com/augmented-ai/pricing/) |
| Sesen, working price (**assumption**, nobody has paid it) | 33 sen for a one-minute task of four paid judgements: 30 sen to the worker plus a 10 % fee (`harga_kerja`, `yuran_platform_peratus` in `config/sesen.json`) | this repository |

The same batch at each price, with 2,000 items × 3 judgements = 6,000 judgements, at USD 1 = RM 4.17 (Bank Negara
Malaysia, 11 December 2026, table above; the API refused this host on 2026-12-17):

- Sesen: 6,000 ÷ 4 = 1,500 tasks × RM 0.33 = **RM 495**, workers included.
- Prolific at its floor: 1,500 tasks at 40 an hour = 37.5 participant-hours × USD 8 × 1.428 = USD 428.40, about **RM 1,786**
  (and Malaysia is not on its participant country list, see above).
- Amazon Bedrock: 6,000 × USD 0.21 = USD 1,260, about **RM 5,254** in platform charges alone, before paying the workers.
  This counts one judgement as one «completed human task» (**assumption**: a task may hold more than one rating).
- Amazon A2I with outside reviewers: 2,000 × USD 0.03 + 6,000 × USD 0.012 = USD 132, about **RM 550**; its example
  workforce was Amazon Mechanical Turk, which «permanently closed on September 30, 2026» (see above).

### Student supply

Ministry of Higher Education, *Statistik Pendidikan Tinggi 2025*, chapter 1, Table 1.1 (enrolment by level of study in
2025): **1,367,929** students enrolled in Malaysian higher education institutions; **710,395** at bachelor's level, of
whom 401,172 in public universities; 372,944 at diploma level. The total includes international students.
Source: [mohe.gov.my, Bab 1 Makro 2025 (PDF)](https://mohe.gov.my/en/download/statistics/2025-1-1/1851-bab-1-makro-2025-pdf/file),
downloaded 2026-12-17. The ministry figure reported by Malay Mail from its MyMoHES system (1,264,541 on 31 December
2025, table above) is a different count; the published table is used from here on.

What one batch asks of them: 37.5 hours of work. If 1 % of bachelor's students (7,104, **assumption**) did ten tasks a
month, that is 71,040 tasks a month, 47 batches' worth. Workers are not the limit; buyers are.

### Payout fees compared

| Platform or payout method | Minimum before a worker is paid | Fee per payment | Source (opened 2026-12-17) |
|---|---|---|---|
| Prolific (participants) | «You need at least £6.00 or $6.00 to cash out.» Once every 24 hours | — | [cash-out help](https://participant-help.prolific.com/en/articles/445064-i-m-having-issues-cashing-out) |
| Clickworker | PayPal: «Minimum Payable Amount €10»; Payoneer €/$20; smaller balances «carried over» | set by the payment provider | [payment methods](https://support-workplace.clickworker.com/en/support/solutions/articles/80000672350) |
| Appen Experts | none fixed, but «we will hold your payment on your behalf where we know the payment is less than the fees» | by provider and country | [payout options](https://appenexperts.com/faq/payments/flexible-payout-options-with-dots/) |
| PayPal Malaysia | — | Payouts (sender): 2 % capped at 4.00 MYR domestic; receiving a domestic commercial payment: 3.90 % + 2.00 MYR | [PayPal MY fees](https://www.paypal.com/my/webapps/mpp/merchant-fees) |
| CHIP Send (Malaysian bank payouts) | — | «Transfer fee: RM 1.00 per successful transfer» | [CHIP pricing](https://chip-in.asia/pricing) |
| Wise, receiving USD by wire or Swift (Malaysian resident) | — | 6.11 USD per payment | [Wise MY receive pricing](https://wise.com/my/pricing/receive) |
| **Sesen on Fiber, per task (measured, testnet)** | **none: each task is paid on its own** | **0 shannons in 197 of 197 paid tasks** (median 0, max 0) | `bash scripts/payment-fees.sh`, [TEST-RESULTS.md](TEST-RESULTS.md) «Fiber fee per paid task» |

The Sesen row is fnn `get_payment` (field `fee`) for every task with status `passed`, read on 2026-12-17T20:24Z: 197
payments made between 2026-12-08 and 2026-12-17 (190 by scripted `smoke-…` workers, 7 to people). The platform pays the
worker over their own direct channel, so there is no routing hop to charge a fee. On-chain fees are paid when a channel
opens and when a worker withdraws (`pengeluaran_kadar_yuran` in `config/sesen.json`), not per task. Testnet CKB has no
value; this shows the shape of the cost, not a price.

At 33 sen a task, the fixed part of the cheapest payout above (CHIP, RM 1.00) is three times the task. That is why every
platform above batches pay, and why Sesen can pay each task.

### Year one, counted from the bottom

| Step | Number | Kind |
|---|---|---|
| Named buyers above | 5 | counted |
| Buyers who run paid batches in year one | 2 (under half) | **assumption**; none has replied yet |
| Batches per buyer per year | 4 | **assumption** |
| Price per batch (2,000 items × 3 judgements) | RM 495, of which RM 45 to Sesen | working price, **assumption** |
| Through the platform | 2 × 4 × RM 495 = **RM 3,960** | arithmetic |
| Sesen's revenue | 2 × 4 × RM 45 = **RM 360** | arithmetic |
| Paid tasks | 2 × 4 × 1,500 = 12,000 | arithmetic |

Year one from named buyers alone is small. What changes it is the number of buyers, not the price: each extra team at
four batches a year adds RM 1,980 through the platform. The first test is whether one of the five pays for a second batch.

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
