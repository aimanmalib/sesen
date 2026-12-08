// JSON-RPC to the platform Fiber node P. Its RPC listens only on the private docker network (PRD 5.1), so the spike reaches
// it from inside the sesen-fnn container. The request body goes over stdin; nothing secret is passed or printed.
import { spawn } from "node:child_process";

const CONTAINER = process.env.P0_FNN_CONTAINER ?? "sesen-fnn";
const SH = 'ip=$(getent hosts sesen-fnn-rpc | awk \'{print $1; exit}\'); exec curl -sS -m 60 -H content-type:application/json --data-binary @- "http://$ip:8227"';

let nextId = 1;

export function rpc(method, params = []) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params });
  return new Promise((resolve, reject) => {
    const child = spawn("docker", ["exec", "-i", CONTAINER, "sh", "-c", SH], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`${method}: docker exec exit ${code}: ${err.trim()}`));
      let msg;
      try {
        msg = JSON.parse(out);
      } catch {
        return reject(new Error(`${method}: not JSON: ${out.slice(0, 200)}`));
      }
      if (msg.error) return reject(new Error(`${method}: ${JSON.stringify(msg.error)}`));
      resolve(msg.result);
    });
    child.stdin.end(body);
  });
}
