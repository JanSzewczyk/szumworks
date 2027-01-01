import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { getLogger } from "@logtape/logtape";
import { eq } from "drizzle-orm";
import type { AppDatabase } from "#db/client";
import { processGroups } from "#db/schema";

const run = promisify(execFile);

const log = getLogger(["app", "processes"]);

/** `ps` prints whole seconds, and a row is written just after the process has started. */
const START_TOLERANCE_MS = 3000;

type ProcessInfo = { pid: number; group: number; startedAt: number };

export type ProcessRegistry = ReturnType<typeof createProcessRegistry>;

async function listProcesses(): Promise<Array<ProcessInfo>> {
  const { stdout } = await run("ps", ["-axo", "pid=,pgid=,lstart="], { env: { ...process.env, LC_ALL: "C" } });
  return stdout.split("\n").flatMap((line) => {
    const match = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(line);
    return match ? [{ group: Number(match[2]), pid: Number(match[1]), startedAt: Date.parse(match[3] ?? "") }] : [];
  });
}

async function workingFolders(pids: Array<number>): Promise<Array<string>> {
  try {
    const { stdout } = await run("lsof", ["-a", "-d", "cwd", "-p", pids.join(","), "-Fn"]);
    return stdout
      .split("\n")
      .filter((line) => line.startsWith("n"))
      .map((line) => line.slice(1));
  } catch {
    return [];
  }
}

export function killGroup(pid: number): void {
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    /** The group has already ended. */
  }
}

/**
 * Remembers the process groups the server starts. They are detached, so a server that is killed leaves them
 * running; the next start stops them before anything else touches their folders.
 */
export function createProcessRegistry({ orm }: AppDatabase, { dataDir }: { dataDir: string }) {
  /** A pid is used again after a while, so the number alone never justifies a kill. */
  async function isOurs(row: typeof processGroups.$inferSelect, members: Array<ProcessInfo>): Promise<boolean> {
    const leader = members.find((member) => member.pid === row.pid);
    if (leader) return Math.abs(leader.startedAt - row.startedAt.getTime()) <= START_TOLERANCE_MS;
    /** Only children are left: they have to work in the app's own folder. */
    const folders = await workingFolders(members.map((member) => member.pid));
    return folders.length > 0 && folders.every((folder) => !path.relative(dataDir, folder).startsWith(".."));
  }

  return {
    /** Stops what a killed server left behind. Call before resuming work and before starting anything. */
    async reap(): Promise<number> {
      const rows = orm.select().from(processGroups).all();
      if (rows.length === 0) return 0;
      const processes = await listProcesses();
      let stopped = 0;
      for (const row of rows) {
        const members = processes.filter((item) => item.group === row.pid);
        if (members.length > 0 && (await isOurs(row, members))) {
          killGroup(row.pid);
          stopped += 1;
          log.warn("Stopped a leftover process group", { label: row.label, pid: row.pid });
        }
        orm.delete(processGroups).where(eq(processGroups.id, row.id)).run();
      }
      return stopped;
    },

    /** Returns what to call once the group has ended. */
    track(pid: number, label: string): () => void {
      const { lastInsertRowid } = orm.insert(processGroups).values({ label, pid, startedAt: new Date() }).run();
      return () => {
        orm
          .delete(processGroups)
          .where(eq(processGroups.id, Number(lastInsertRowid)))
          .run();
      };
    }
  };
}
