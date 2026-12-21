// Local-only preview. Never reads or writes the configured production cluster.
import { MongoMemoryServer } from "mongodb-memory-server-core";
import next from "next";
import http from "node:http";
import { randomUUID } from "node:crypto";
const hostname = "127.0.0.1",
  port = Number(process.env.LEDGERS_REVIEW_PORT || 3002);
const password = randomUUID();
const db = await MongoMemoryServer.create({
  instance: { ip: hostname, launchTimeout: 90000 },
  auth: { enable: true, customRootName: "review", customRootPwd: password },
});
const uri = new URL(db.getUri("admin"));
uri.username = "review";
uri.password = password;
process.env.MONGODB_URI = uri.toString();
const app = next({ dev: false, hostname, port });
try {
  await app.prepare();
  const server = http.createServer(app.getRequestHandler());
  server.listen(port, hostname, () =>
    console.log("Disposable Ledgers review at http://127.0.0.1:" + port),
  );
  async function shutdown() {
    server.closeAllConnections();
    server.close();
    await app.close();
    await db.stop();
    process.exit();
  }
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
} catch (e) {
  await db.stop();
  throw e;
}
