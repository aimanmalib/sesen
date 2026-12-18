import { openDb } from "./db.js";
import { paymentProofs } from "./proofs.js";

/**
 * Prints every paid task's payment hash and preimage as JSON (ADR 0037). Read only; run inside the app container
 * (scripts/export-proofs.sh does this and writes docs/proofs/payments.json).
 */
const db = openDb();
console.log(JSON.stringify(paymentProofs(db, Date.now()), null, 2));
db.close();
