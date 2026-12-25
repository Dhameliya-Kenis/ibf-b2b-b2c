import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/server/auth";
import { getCachedStoreConfig } from "@/lib/server/catalog-cache";
import {
  getInMemoryStoreConfigVersion,
  subscribeStoreConfigUpdates,
} from "@/lib/server/store-events";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getAuthContext(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const config = await getCachedStoreConfig();
  const currentVersion =
    getInMemoryStoreConfigVersion() ??
    new Date(config.updatedAt).toISOString();

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const sendEvent = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          closed = true;
          cleanup?.();
        }
      };

      sendEvent("init", { version: currentVersion });

      const unsubscribe = subscribeStoreConfigUpdates((nextVersion) => {
        sendEvent("updated", { version: nextVersion });
      });

      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closed = true;
          cleanup?.();
        }
      }, 20_000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      req.signal.addEventListener("abort", () => {
        cleanup?.();
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
