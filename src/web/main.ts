/** R-23: `npm run web`. Port from PORT (9180), bound to 127.0.0.1 unless HOST is set. */
import { Quota, quotaOptionsFromEnv } from "./quota.ts";
import { createServer } from "./server.ts";

const port = Number(process.env.PORT ?? 9180);
const host = process.env.HOST ?? "127.0.0.1";
// R-27: the quota's secret is replaced at 00:00 UTC even when no request arrives
const quota = new Quota(quotaOptionsFromEnv());
setInterval(() => quota.rotate(), 60_000).unref();
createServer({ quota, log: {} }).listen(port, host, () => {
	process.stdout.write(`poe2gc web listening on http://${host}:${port}/\n`);
});
