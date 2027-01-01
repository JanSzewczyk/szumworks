import { getLogger } from "@logtape/logtape";
import type { Context, MiddlewareHandler } from "hono";

const log = getLogger(["app", "http", "guard"]);

const LOCAL_NAMES = ["127.0.0.1", "localhost"];

/** `none` is a request the user started themselves, e.g. by typing the address. */
const OWN_FETCH_SITES = ["same-origin", "none"];

function localHosts(ports: ReadonlyArray<number>): Set<string> {
  return new Set(ports.flatMap((port) => LOCAL_NAMES.map((name) => `${name}:${port}`)));
}

function reject(c: Context, reason: string) {
  log.warn("Request rejected", { reason, method: c.req.method, path: c.req.path });
  return c.json({ error: "forbidden" }, 403);
}

/** Stops DNS rebinding: a foreign domain resolved to 127.0.0.1 still sends its own Host. */
export function hostGuard(ports: ReadonlyArray<number>): MiddlewareHandler {
  const hosts = localHosts(ports);
  return async (c, next) => {
    const host = c.req.header("host")?.toLowerCase();
    if (!host || !hosts.has(host)) return reject(c, "host");
    await next();
  };
}

/**
 * Stops other pages open in the browser, including other apps on localhost, from calling the API.
 * Requests without these headers come from local programs, which have the user's access anyway.
 */
export function originGuard(ports: ReadonlyArray<number>): MiddlewareHandler {
  const origins = new Set([...localHosts(ports)].map((host) => `http://${host}`));
  return async (c, next) => {
    const origin = c.req.header("origin");
    if (origin !== undefined && !origins.has(origin.toLowerCase())) return reject(c, "origin");
    const fetchSite = c.req.header("sec-fetch-site");
    if (fetchSite !== undefined && !OWN_FETCH_SITES.includes(fetchSite)) return reject(c, "fetch-site");
    await next();
  };
}
