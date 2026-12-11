# Market

Who Sesen is for, what they use today, and what that costs them. Every number has a source URL; all pages were
opened on **2026-12-11** (UTC). Quotes are verbatim. Where a fact could not be checked it is not here. Pilot results
with real users: [research/PILOT.md](research/PILOT.md) (none yet). Plan built on this:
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
| Students will do the tasks | Not yet tested with outside users ([research/PILOT.md](research/PILOT.md)) |
| Requesters will pay for Malay judgements | No outside requester yet |

## Acquisition

Campus organisers with invite codes, requesters who share their own batch links, and open datasets as the public
face. Details and the conditions for each step: [GTM-ROADMAP.md](GTM-ROADMAP.md).
