import { adminCredentialsFromEnv } from "./admin-auth.js";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { FnnAdapter } from "./fnn.js";
import { startLockSweep } from "./lock-sweep.js";
import { CccSeeder } from "./seeder.js";
import { TaskService } from "./tasks.js";

const config = loadConfig();
const db = openDb();
// The platform node's RPC (private docker network) and the seed wallet key file are set by the deployment.
// Either one missing leaves the endpoints that need it answering 503; nothing else is affected.
const fiber = process.env.SESEN_FNN_RPC ? new FnnAdapter(process.env.SESEN_FNN_RPC) : undefined;
const seeder = process.env.SESEN_SEEDER_KEY_FILE ? new CccSeeder(config.ckb_rpc_url, process.env.SESEN_SEEDER_KEY_FILE) : undefined;
const app = await buildApp({ config, db, fiber, seeder, admin: adminCredentialsFromEnv(), logger: process.env.SESEN_LOG !== "0" });
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "0.0.0.0";

let stopSweep = () => {};
const stop = async () => {
  stopSweep();
  await app.close();
  db.close();
  process.exit(0);
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

await app.listen({ port, host });
if (fiber) stopSweep = startLockSweep(db, new TaskService({ db, config, fiber }), config.tugasan.sapu_kunci_s, (err) => app.log.warn(err));
