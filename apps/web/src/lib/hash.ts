/** A 0x-prefixed hash shortened for a row or a link: the first 8 hex digits and the last `tail`. Full value goes in a title. */
export const shortHash = (h: string, tail = 6): string => `${h.slice(0, 10)}…${h.slice(-tail)}`;

/** Explorer link for a CKB testnet transaction, from the config template (`{tx}` placeholder). */
export const txUrl = (template: string, tx: string): string => template.replace("{tx}", tx);
