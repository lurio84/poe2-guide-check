/** R-23: `npm run web`. Port from PORT (9180), bound to 127.0.0.1 unless HOST is set. */
import { createServer } from "./server.ts";

const port = Number(process.env.PORT ?? 9180);
const host = process.env.HOST ?? "127.0.0.1";
createServer().listen(port, host, () => {
	process.stdout.write(`poe2gc web listening on http://${host}:${port}/\n`);
});
