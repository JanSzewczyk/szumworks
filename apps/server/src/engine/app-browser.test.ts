import { createSocket, type Socket } from "node:dgram";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Project } from "@szumworks/shared/schemas/project";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import type { Evidence } from "#discovery/evidence";
import { type RunningApp, startApp } from "#engine/app-browser";

/** Answers every path with a page that says so, sends `/out/*` to another program and `/in` to `/inside`. */
const APP = `import { createServer } from "node:http";
const pages = {
  "/unlabelled": "<html lang='en'><main><h1>Form</h1><input><img src='/x.png'></main><script>window.axe = { run: () => 1 };</script>",
  "/image": "<img src='/out/image'><img src='/inside-image'>",
  "/fetch": "<script>fetch('/out/fetch', { mode: 'no-cors' }).catch(() => 0).then(() => fetch('/in')).then((r) => r.text()).then((t) => { document.body.append('Fetched ' + t); });</script>",
  "/post": "<script>fetch('/echo?a=1', { method: 'POST', body: 'x'.repeat(3000000) }).then((r) => r.text()).then((t) => document.body.append(' Echoed ' + t));</script>",
  "/frame": "<iframe src='/out/frame'></iframe>",
  "/popup": "<button onclick=\\"window.open('/out/popup')\\">Open</button>",
  "/leave": "<button onclick=\\"location.href = '/out/leave'\\">Leave</button>",
  "/socket": "<script>for (const to of [location.origin + '/out/socket', '#other']) { const s = new WebSocket(to.replace('http', 'ws')); s.onopen = s.onerror = (e) => document.body.append(' ' + e.type); }</script>",
  "/peer": "<script>const p = new RTCPeerConnection({ iceServers: [{ urls: 'stun:127.0.0.1:#udp' }, { credential: 'a', urls: 'turn:127.0.0.1:#tcp?transport=tcp', username: 'a' }] }); p.onicegatheringstatechange = () => document.body.append(' ' + p.iceGatheringState); p.createDataChannel('x'); p.createOffer().then((o) => p.setLocalDescription(o));</script>"
};
const server = createServer((request, answer) => {
  const other = "http://127.0.0.1:" + process.env.OTHER;
  if (request.url.startsWith("/out/")) return answer.writeHead(302, { Location: other + request.url }).end();
  if (request.url === "/echo?a=1") {
    let length = 0;
    request.on("data", (chunk) => (length += chunk.length));
    return request.on("end", () => answer.end(request.method + " " + length));
  }
  if (request.url === "/in") return answer.writeHead(302, { Location: "/inside" }).end();
  answer.setHeader("Content-Type", "text/html");
  const body = pages[request.url] ?? "Page " + request.url;
  answer.end("<title>App</title><body>" + body.replace("#other", other + "/direct").replace("#udp", process.env.UDP).replace("#tcp", process.env.OTHER) + "</body>");
});
server.on("upgrade", (request, socket) => {
  const accept = request.headers["sec-websocket-key"];
  import("node:crypto").then(({ createHash }) => {
    const key = createHash("sha1").update(accept + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    socket.write("HTTP/1.1 101 Switching Protocols\\r\\nUpgrade: websocket\\r\\nConnection: Upgrade\\r\\nSec-WebSocket-Accept: " + key + "\\r\\n\\r\\n");
  });
});
server.listen(Number(process.env.PORT), "127.0.0.1");
`;

const reached: Array<string> = [];
let folder: string;
let other: Server;
let datagrams: Socket;
let app: RunningApp;

function portOf(address: unknown): string {
  return String((address as AddressInfo).port);
}

async function use(name: string, values: Record<string, unknown> = {}): Promise<{ isError: boolean; text: string }> {
  const answer = await app.tools.find((tool) => tool.name === name)?.run(values);
  return { isError: answer?.isError === true, text: answer?.text ?? "" };
}

/** The page is given time to do what it must not. */
async function readUntil(text: string): Promise<string> {
  await expect.poll(async () => (await use("read")).text, { timeout: 15_000 }).toContain(text);
  return (await use("read")).text;
}

async function open(onEvidence?: (evidence: Evidence) => void): Promise<RunningApp> {
  const started = await startApp({
    env: { ...process.env, OTHER: portOf(other.address()), UDP: portOf(datagrams.address()) },
    folder,
    nextScreen: () => ({ file: path.join(folder, "screen.png"), id: "1-1" }),
    onEvidence,
    project: { startCommand: "node serve.mjs", startUrl: "http://127.0.0.1:{port}" } as Project,
    signal: new AbortController().signal,
    timeoutMs: 60_000,
    wrapper: []
  });
  if (!("tools" in started)) throw new Error(started.reason);
  return started;
}

beforeAll(async () => {
  folder = mkdtempSync(path.join(tmpdir(), "app-browser-"));
  writeFileSync(path.join(folder, "serve.mjs"), APP);
  other = createServer((request, answer) => {
    reached.push(String(request.url));
    answer.setHeader("Content-Type", "text/html");
    answer.end("<body>Secret of another program</body>");
  });
  other.on("upgrade", (_, socket) => socket.destroy());
  /** Even one that never becomes a request. */
  other.on("connection", () => reached.push("connection"));
  other.listen(0, "127.0.0.1");
  datagrams = createSocket("udp4").on("message", () => reached.push("datagram"));
  datagrams.bind(0, "127.0.0.1");
  await Promise.all([once(other, "listening"), once(datagrams, "listening")]);
  app = await open();
}, 60_000);

beforeEach(() => {
  reached.length = 0;
});

afterAll(async () => {
  await app?.close();
  other.close();
  datagrams.close();
  rmSync(folder, { force: true, recursive: true });
});

test("a redirect inside the app is followed", async () => {
  expect((await use("open", { path: "/in" })).text).toContain("Page /inside");
  expect((await use("screenshot")).isError).toBe(false);
});

test("a large request and its answer pass whole", async () => {
  await use("open", { path: "/post" });
  expect(await readUntil("Echoed")).toContain("Echoed POST 3000000");
});

test("a page opened through a redirect to another program is neither reached nor shown", async () => {
  const opened = await use("open", { path: "/out/page" });
  const shown = await use("read");
  const picture = await use("screenshot");

  expect(reached).toEqual([]);
  expect([opened.isError, shown.isError, picture.isError]).toEqual([true, true, true]);
  expect(opened.text + shown.text).not.toContain("Secret");
  expect((await use("open", { path: "/" })).text).toContain("Page /");
});

test("images, frames and requests of a page do not get out through a redirect", async () => {
  await use("open", { path: "/image" });
  await use("open", { path: "/frame" });
  await use("open", { path: "/fetch" });
  await readUntil("Page /inside");

  expect(reached).toEqual([]);
});

test("a click and a new window do not get out through a redirect", async () => {
  await use("open", { path: "/popup" });
  await use("click", { name: "Open", role: "button" });
  await use("open", { path: "/leave" });
  expect((await use("click", { name: "Leave", role: "button" })).isError).toBe(true);

  expect(reached).toEqual([]);
});

test("a socket opens to the app and to nothing else, and a peer connection sends nothing", async () => {
  await use("open", { path: "/socket" });
  expect(await readUntil("open")).toContain("error");
  await use("open", { path: "/peer" });
  await readUntil("complete");

  expect(reached).toEqual([]);
});

test("a member who only looks can open and measure, and its evidence comes from the server", async () => {
  const found: Array<Evidence> = [];
  const looking = await open((evidence) => found.push(evidence));
  try {
    const names = looking.tools.map((tool) => tool.name);
    expect(names).toEqual(["open", "read", "screenshot", "audit", "measure"]);
    function run(name: string, input: Record<string, unknown> = {}) {
      const tool = looking.tools.find((item) => item.name === name);
      if (!tool) throw new Error(name);
      return tool.run(input);
    }
    await run("open", { path: "/unlabelled" });
    const audited = await run("audit");
    expect(audited.text).toContain("[evidence: app:image-alt]");
    expect(found.map(({ id }) => id)).toEqual(expect.arrayContaining(["app:image-alt", "app:label"]));
    expect(found[0]).toMatchObject({ level: 1, source: "app", text: expect.stringContaining("/unlabelled") });
    const measured = await run("measure", { path: "/" });
    expect(measured.text).toMatch(/LCP \d+ ms: \/\nCLS/);
    expect(await run("measure", { path: "http://127.0.0.1:1/" })).toMatchObject({ isError: true });
  } finally {
    await looking.close();
  }
}, 60_000);
