# 0035. A batch for people from given sentences

Date: 2026-12-17. Status: accepted.

## Why

The batch kept for people (ADR 0032) can only take the template's sample sentences. The team's second set of T2
sentences (`data/t2-rojak-batch-2.txt`, 102 lines) runs in an ordinary batch that scripted live checks also draw from,
and on 2026-12-17 98 of those 102 sentences had no answer from a person. A second batch kept for people needs to be
made from a chosen part of that file.

## Decision

- `createPeopleBatch` takes an optional list of lines; without it, it uses the sample sentences as before.
- `batch-cli.js people-lines <requester-id> <template-id> <answers-each> <name>` reads one sentence per line on stdin,
  so the file never has to be inside the image (`data/` stays out of it). The number of sentences is the number of
  non-empty lines; lines that do not parse cleanly stop the command and create nothing.
- The batch is people-only and launched, at the configured task pay, in the given workspace, like `people`.

## Testing

`apps/api/test/people-batch.test.ts`: a batch built from three given lines holds those sentences in order, two
answers each, people-only and running; lines that give fewer clean sentences than stated throw and leave no batch.

## How to undo

`batch-cli.js end <batch-id>` the batch, or revert the commit; batches already made stay valid.
