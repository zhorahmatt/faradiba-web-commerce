/** Sends an operational alert to the log and, if configured, to a chat webhook. */
import { getEnv } from "@/env";

export async function sendAlert(text: string): Promise<void> {
  console.error(`[alert] ${text}`);
  const url = getEnv().ALERT_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Slack reads `text`, Discord reads `content`.
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.error(`[alert] webhook gagal: ${String(err)}`);
  }
}
