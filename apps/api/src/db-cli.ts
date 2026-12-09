import Database from "better-sqlite3";
import { downgrade, MIGRATIONS } from "./migrations.js";

/**
 * Schema tools for deploy/deploy.sh --rollback. Run inside an app image with the data volume mounted, app stopped:
 *   node apps/api/dist/db-cli.js schema                 "<database version> <this build's version>"
 *   node apps/api/dist/db-cli.js backup <file>          consistent copy of the database
 *   node apps/api/dist/db-cli.js down <version>         undo migrations above <version> (see DOWN in migrations.ts)
 * Unlike the app it never migrates up on open.
 */
const [cmd, arg] = process.argv.slice(2);
const db = new Database(process.env.SESEN_DB ?? "state/sesen.db", { fileMustExist: true });
const version = () => db.pragma("user_version", { simple: true }) as number;
if (cmd === "schema") console.log(`${version()} ${MIGRATIONS.length}`);
else if (cmd === "backup" && arg) {
  await db.backup(arg);
  console.log(`backup ${arg} at schema ${version()}`);
} else if (cmd === "down" && arg && /^\d+$/.test(arg)) {
  const from = version();
  downgrade(db, Number(arg));
  console.log(`schema ${from} -> ${version()}`);
} else {
  console.error("usage: db-cli.js schema | backup <file> | down <version>");
  process.exitCode = 2;
}
db.close();
