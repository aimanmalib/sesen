# Security policy

Sesen runs on CKB testnet only. Testnet CKB has no value, but keys, invite codes, the admin login and the preimage
that releases each payment are still treated as secrets.

## Reporting a vulnerability

Report privately through
[GitHub private vulnerability reporting](https://github.com/aimanmalib/sesen/security/advisories/new). Do not open a
public issue. Please include the steps, what you could reach, and a payment or transaction hash if one is involved.
You will get an answer within seven days.

## In scope

- The hosted app at `https://sesen.sasateguh.com` and the API under it.
- A worker getting paid without passing the check, or reading a preimage before a task passes.
- Moving a requester's balance, or reading a requester workspace without its secret link.
- Reaching the Sesen node's RPC from outside its private network, or the admin screen without its login.
- Keys made in the worker's browser leaving the device.

## Out of scope

- Using the seed wallet up to its published daily limits (`config/sesen.json`).
- Denial of service, load tests, and social engineering.
- Findings in third-party packages without a path to exploit them in Sesen (report those upstream).

## How keys are kept

- The Sesen node key and the seed wallet key are created for testnet, stored outside the repository and the images
  with file mode 0600, and never logged.
- A worker's node key is made in the browser and kept in IndexedDB; it is never sent to the server. The recovery file
  is the worker's to keep.
- The Sesen node's RPC is reachable only on the private container network.
