import { once } from "node:events";
import { createServer, type IncomingMessage, request, type ServerResponse } from "node:http";
import { type AddressInfo, connect } from "node:net";
import type { Duplex } from "node:stream";
import { pipeline } from "node:stream";

const REFUSAL = "Only the app itself can be opened.";

export type AppProxy = { url: string; close(): void };

/**
 * The only way out of the browser that looks at the app. It knows one address and refuses every other, so it does not
 * matter how a request came about: a redirect, a new window and a socket all arrive here as requests of their own.
 */
export async function startAppProxy(appUrl: string): Promise<AppProxy> {
  const app = new URL(appUrl);
  const port = Number(app.port || (app.protocol === "https:" ? 443 : 80));
  const hostname = app.hostname.replace(/^\[|\]$/g, "");

  function isApp(address: string): boolean {
    const target = URL.parse(address);
    return target?.hostname === app.hostname && Number(target.port || 80) === port;
  }

  function forward(incoming: IncomingMessage, answer: ServerResponse): void {
    const target = URL.parse(incoming.url ?? "");
    if (!(target && isApp(target.href))) {
      answer.writeHead(403, { "Content-Type": "text/plain" }).end(REFUSAL);
      return;
    }
    const { "proxy-connection": _, ...headers } = incoming.headers;
    const outgoing = request({
      headers,
      hostname,
      method: incoming.method,
      path: `${target.pathname}${target.search}`,
      port
    });
    outgoing.on("response", (response) => {
      answer.writeHead(response.statusCode ?? 502, response.statusMessage, response.rawHeaders);
      pipeline(response, answer, () => undefined);
    });
    outgoing.on("error", () => (answer.headersSent ? answer.destroy() : answer.writeHead(502).end()));
    answer.on("close", () => outgoing.destroy());
    incoming.pipe(outgoing);
  }

  /** What the browser asks for when it wants a raw connection: a socket, or an app served over TLS. */
  function tunnel(incoming: IncomingMessage, browser: Duplex, head: Buffer): void {
    browser.on("error", () => undefined);
    if (!isApp(`http://${incoming.url}`)) {
      browser.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    const socket = connect(port, hostname, () => {
      browser.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      socket.write(head);
      pipeline(browser, socket, browser, () => undefined);
    });
    socket.on("error", () => browser.destroy());
  }

  const server = createServer(forward).on("connect", tunnel).listen(0, "127.0.0.1");
  await once(server, "listening");
  const open = new Set<Duplex>();
  server.on("connection", (socket) => {
    open.add(socket);
    socket.once("close", () => open.delete(socket));
  });
  return {
    close() {
      server.close();
      for (const socket of open) socket.destroy();
    },
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  };
}
