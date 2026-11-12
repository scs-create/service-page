// Weekly backup (v2.1, improvement I14): each Sunday the daily job copies the submissions table to the private R2
// bucket as backups/submissions-YYYY-MM-DD.json and removes the copy from four weeks earlier, so at most four copies
// exist and none outlives the six-month retention by more than a month. Only counts are logged.
import type { Env } from "./types";

const day = (d: Date) => d.toISOString().slice(0, 10);
export const backupKey = (d: Date) => `backups/submissions-${day(d)}.json`;

export async function weeklyBackup(env: Env, now = new Date()): Promise<{ rows: number } | null> {
  if (!env.DB || !env.UPLOADS || now.getUTCDay() !== 0) return null;
  const { results } = await env.DB.prepare("SELECT * FROM submissions ORDER BY created_at").bind().all<Record<string, unknown>>();
  await env.UPLOADS.put(backupKey(now), new TextEncoder().encode(JSON.stringify(results)), { httpMetadata: { contentType: "application/json" } });
  await env.UPLOADS.delete(backupKey(new Date(now.getTime() - 28 * 86400000)));
  console.log(JSON.stringify({ event: "backup", rows: results.length }));
  return { rows: results.length };
}
