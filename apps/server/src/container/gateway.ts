import { lookup as lookupName } from "node:dns/promises";
import { BlockList, connect, createServer, isIPv6, type Server, type Socket } from "node:net";

/*
 * The only way out of a container's network. The server sends this file as text into a container of its own, so it
 * uses nothing but Node.
 */

export const GATEWAY_PORT = 3128;
export const GATEWAY_READY = "gateway is listening";

const MAX_HEAD = 64 * 1024;
const PORTS = new Set([80, 443]);

type Resolve = (host: string) => Promise<ReadonlyArray<string>>;

export type GatewayOptions = {
  hosts: ReadonlyArray<string>;
  port?: number;
  resolve?: Resolve;
};

/** Addresses of this computer, its network and the other containers. A name that leads there is refused. */
function closedAddresses(): BlockList {
  const list = new BlockList();
  const networks: Array<[string, number]> = [
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.0.0.0", 24],
    ["192.168.0.0", 16],
    ["198.18.0.0", 15],
    ["224.0.0.0", 3]
  ];
  for (const [network, prefix] of networks) list.addSubnet(network, prefix, "ipv4");
  return list;
}

const CLOSED = closedAddresses();

/** Of the newer addresses only the public ones, without those that carry an older one inside. */
export function isPublic(address: string): boolean {
  if (!isIPv6(address)) return !CLOSED.check(address, "ipv4");
  const open = new BlockList();
  open.addSubnet("2000::", 3, "ipv6");
  const carrying = new BlockList();
  carrying.addSubnet("2002::", 16, "ipv6");
  carrying.addSubnet("2001::", 32, "ipv6");
  return open.check(address, "ipv6") && !carrying.check(address, "ipv6");
}

async function resolveName(host: string): Promise<ReadonlyArray<string>> {
  const found = await lookupName(host, { all: true });
  return found.map(({ address }) => address);
}

function refuse(client: Socket, status: string, reason: string): void {
  const head = `HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Type: text/plain\r\n`;
  client.end(`${head}Content-Length: ${Buffer.byteLength(reason)}\r\n\r\n${reason}`);
}

/**
 * A proxy that connects to the named hosts and to nothing else. The name is looked up here and the connection goes to
 * the address that was checked, so a name cannot mean one thing in the check and another afterwards.
 */
export function startGateway({ hosts, port = GATEWAY_PORT, resolve = resolveName }: GatewayOptions): Server {
  const allowed = new Set(hosts);

  async function forward(client: Socket, head: string, rest: Buffer): Promise<void> {
    const [requestLine = "", ...headers] = head.split("\r\n");
    const [method = "", address = "", version = ""] = requestLine.split(" ");
    const isTunnel = method === "CONNECT";
    const target = URL.parse(isTunnel ? `https://${address}` : address);
    const host = target?.hostname.toLowerCase().replace(/\.$/, "") ?? "";
    const targetPort = Number(target?.port || (isTunnel || target?.protocol === "https:" ? 443 : 80));
    if (!(target && allowed.has(host) && PORTS.has(targetPort))) {
      refuse(client, "403 Forbidden", `${host || "This address"} is not among the allowed addresses.`);
      return;
    }
    const addresses = await resolve(host).catch(() => []);
    const [first] = addresses;
    if (first === undefined) {
      refuse(client, "502 Bad Gateway", `${host} cannot be found.`);
      return;
    }
    if (!addresses.every(isPublic)) {
      refuse(client, "403 Forbidden", `${host} leads to a private address.`);
      return;
    }
    const server = connect(targetPort, first, () => {
      if (isTunnel) client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      else {
        /** One request to a connection, so that the next one is looked at like the first. */
        const kept = headers.filter((header) => !/^(connection|host|keep-alive|proxy-[\w-]+):/i.test(header));
        const lines = [`${method} ${target.pathname}${target.search} ${version}`, `Host: ${target.host}`, ...kept];
        server.write(`${lines.join("\r\n")}\r\nConnection: close\r\n\r\n`, "latin1");
      }
      server.write(rest);
      client.pipe(server);
      server.pipe(client);
    });
    server.on("error", () => client.destroy());
    client.once("close", () => server.destroy());
  }

  const gateway = createServer((client) => {
    client.on("error", () => client.destroy());
    let received = Buffer.alloc(0);
    function receive(chunk: Buffer): void {
      received = Buffer.concat([received, chunk]);
      const end = received.indexOf("\r\n\r\n");
      if (end === -1) {
        if (received.length > MAX_HEAD) client.destroy();
        return;
      }
      client.off("data", receive).pause();
      void forward(client, received.subarray(0, end).toString("latin1"), received.subarray(end + 4)).catch(() =>
        client.destroy()
      );
    }
    client.on("data", receive);
  });
  return gateway.listen(port);
}
