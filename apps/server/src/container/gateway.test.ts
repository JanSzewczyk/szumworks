import { once } from "node:events";
import { type AddressInfo, connect, type Server } from "node:net";
import { afterEach, expect, test } from "vitest";
import { isPublic, startGateway } from "#container/gateway";

let gateway: Server | null = null;

afterEach(() => {
  gateway?.close();
});

/** The first line and the body of an answer. */
async function ask(request: string, addresses: Record<string, Array<string>> = {}): Promise<string> {
  gateway = startGateway({
    hosts: ["registry.npmjs.org", "inside.example.com", "gone.example.com"],
    port: 0,
    resolve: (host) => {
      const found = addresses[host];
      return found ? Promise.resolve(found) : Promise.reject(new Error(host));
    }
  });
  await once(gateway, "listening");
  const socket = connect((gateway.address() as AddressInfo).port, "127.0.0.1");
  socket.write(request);
  let text = "";
  socket.setEncoding("utf8").on("data", (chunk) => {
    text += chunk;
  });
  await once(socket, "close");
  return text;
}

test.each([
  ["a host nobody allowed", "CONNECT evil.example.com:443 HTTP/1.1", "evil.example.com is not among"],
  ["a part of an allowed name", "CONNECT npmjs.org:443 HTTP/1.1", "is not among"],
  ["a name that only begins the same", "CONNECT registry.npmjs.org.evil.com:443 HTTP/1.1", "is not among"],
  ["an address", "CONNECT 140.82.121.4:443 HTTP/1.1", "is not among"],
  ["another port", "CONNECT registry.npmjs.org:22 HTTP/1.1", "is not among"],
  ["a page over plain HTTP", "GET http://evil.example.com/ HTTP/1.1", "is not among"],
  ["no address at all", "GET / HTTP/1.1", "is not among"],
  ["an allowed name that leads inside", "CONNECT inside.example.com:443 HTTP/1.1", "leads to a private address"],
  ["a name nobody knows", "CONNECT gone.example.com:443 HTTP/1.1", "cannot be found"]
])("refuses %s", async (_, line, reason) => {
  const answer = await ask(`${line}\r\n\r\n`, { "inside.example.com": ["93.184.216.34", "192.168.1.1"] });
  expect(answer).toMatch(/^HTTP\/1\.1 (403|502)/);
  expect(answer).toContain(reason);
});

test.each([
  ["140.82.121.4", true],
  ["2606:50c0:8000::153", true],
  ["127.0.0.1", false],
  ["10.1.2.3", false],
  ["172.17.0.1", false],
  ["192.168.65.254", false],
  ["169.254.169.254", false],
  ["100.64.0.1", false],
  ["0.0.0.0", false],
  ["::1", false],
  ["::ffff:192.168.1.1", false],
  ["fd00::1", false],
  ["fe80::1", false],
  ["2002:c0a8:0101::1", false]
])("knows whether %s is public", (address, expected) => {
  expect(isPublic(address)).toBe(expected);
});
