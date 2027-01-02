import { once } from "node:events";
import { type AddressInfo, connect, createServer, type Socket } from "node:net";
import { pipeline } from "node:stream";

/** A longer head than this is no request of a page. */
const MAX_HEAD = 64 * 1024;
/** What concerns the connection to the proxy and not the app. */
const HOP_HEADER = /^(connection|keep-alive|proxy-connection):/i;

export type AppProxy = { url: string; close(): void };

function refusal(status: string): string {
  const text = "Only the app itself can be opened.";
  return `HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Type: text/plain\r\nContent-Length: ${text.length}\r\n\r\n${text}`;
}

/**
 * The only way out of the browser that looks at the app. It knows one address and refuses every other, so it does not
 * matter how a request came about: a redirect, a new window and a socket all arrive here as requests of their own.
 * Of a request only the head is read, and of an answer nothing: the bytes go through as they are.
 */
export async function startAppProxy(appUrl: string): Promise<AppProxy> {
  const app = new URL(appUrl);
  const port = Number(app.port || (app.protocol === "https:" ? 443 : 80));
  const hostname = app.hostname.replace(/^\[|\]$/g, "");

  /** A tunnel is what the browser asks for when it wants a raw connection: a socket, or an app served over TLS. */
  function forward(browser: Socket, head: string, rest: Buffer): void {
    const [requestLine = "", ...headers] = head.split("\r\n");
    const [method = "", address = "", version = ""] = requestLine.split(" ");
    const isTunnel = method === "CONNECT";
    const target = URL.parse(isTunnel ? `http://${address}` : address);
    if (!(target?.hostname === app.hostname && Number(target.port || 80) === port)) {
      browser.end(refusal("403 Forbidden"));
      return;
    }
    let isConnected = false;
    const socket = connect(port, hostname, () => {
      isConnected = true;
      if (isTunnel) browser.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      else {
        /** One request to a connection, so that the next one is looked at like the first. */
        const lines = [
          `${method} ${target.pathname}${target.search} ${version}`,
          ...headers.filter((header) => !HOP_HEADER.test(header)),
          "Connection: close"
        ];
        socket.write(`${lines.join("\r\n")}\r\n\r\n`, "latin1");
      }
      socket.write(rest);
      pipeline(browser, socket, browser, () => undefined);
    });
    socket.on("error", () => (isConnected ? browser.destroy() : browser.end(refusal("502 Bad Gateway"))));
    browser.once("close", () => socket.destroy());
  }

  const open = new Set<Socket>();
  function serve(browser: Socket): void {
    open.add(browser);
    browser.once("close", () => open.delete(browser));
    browser.on("error", () => undefined);
    let received = Buffer.alloc(0);
    function receive(chunk: Buffer): void {
      received = Buffer.concat([received, chunk]);
      const end = received.indexOf("\r\n\r\n");
      if (end === -1) {
        if (received.length > MAX_HEAD) browser.destroy();
        return;
      }
      browser.off("data", receive).pause();
      forward(browser, received.subarray(0, end).toString("latin1"), received.subarray(end + 4));
    }
    browser.on("data", receive);
  }

  const server = createServer(serve).listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    close() {
      server.close();
      for (const socket of open) socket.destroy();
    },
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  };
}
