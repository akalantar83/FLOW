import express from "express";
import type { NextFunction, Request as ExpressRequest, Response as ExpressResponse } from "express";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const API_PREFIX = "/make-server-a2e7e82a";
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

type HonoAppLike = {
  fetch: (req: Request) => Promise<Response> | Response;
};

async function forwardToHono(
  honoApp: HonoAppLike,
  req: ExpressRequest,
  res: ExpressResponse,
): Promise<void> {
  try {
    const protocol = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim() || "http";
    const host = req.headers.host || `localhost:${PORT}`;
    const fullUrl = `${protocol}://${host}${req.originalUrl || req.url}`;

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, String(item));
      } else {
        headers.set(k, String(v));
      }
    }

    const method = (req.method || "GET").toUpperCase();
    let body: Buffer | undefined;
    if (method !== "GET" && method !== "HEAD") {
      if (Buffer.isBuffer(req.body)) {
        body = req.body;
      } else {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        body = Buffer.concat(chunks);
      }
    }

    const webReq = new Request(fullUrl, {
      method,
      headers,
      body: body && body.length > 0 ? new Uint8Array(body) : undefined,
    });

    const webRes = await honoApp.fetch(webReq);
    res.status(webRes.status);
    webRes.headers.forEach((value, key) => {
      if (key.toLowerCase() === "transfer-encoding") return;
      res.setHeader(key, value);
    });

    const ctype = (webRes.headers.get("content-type") || "").toLowerCase();
    if (ctype.includes("text/event-stream") && webRes.body) {
      res.flushHeaders?.();
      const reader = webRes.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.length > 0) {
            res.write(Buffer.from(value));
          }
        }
      } finally {
        reader.releaseLock();
        res.end();
      }
    } else {
      const arrayBuf = await webRes.arrayBuffer();
      res.end(Buffer.from(arrayBuf));
    }
  } catch (err) {
    console.error("Server API handler error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: String((err as any)?.message || err) });
    } else {
      res.end();
    }
  }
}

async function startServer() {
  const expressApp = express();
  expressApp.set("trust proxy", true);

  const distDir = path.resolve(process.cwd(), "dist");
  const distIndex = path.join(distDir, "index.html");
  const distServerEntry = path.join(distDir, "server", "hono-app.mjs");

  const useDevVite =
    process.env.KIAN_DEV === "1" ||
    process.env.NODE_ENV === "development" ||
    !fs.existsSync(distServerEntry) ||
    !fs.existsSync(distIndex);

  let getHonoApp: () => Promise<HonoAppLike>;
  let viteServer: any = null;

  if (useDevVite) {
    const { createServer } = await import("vite");
    viteServer = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    getHonoApp = async () => {
      const mod = await viteServer.ssrLoadModule("./supabase/functions/server/index.tsx");
      return mod.app as HonoAppLike;
    };
  } else {
    const bundledMod = await import(pathToFileURL(distServerEntry).href);
    const bundledApp = (bundledMod.app || bundledMod.default) as HonoAppLike;
    getHonoApp = async () => bundledApp;
  }

  expressApp.use(API_PREFIX, async (req: ExpressRequest, res: ExpressResponse, _next: NextFunction) => {
    const honoApp = await getHonoApp();
    await forwardToHono(honoApp, req, res);
  });

  if (useDevVite && viteServer) {
    expressApp.use(viteServer.middlewares);
  } else {
    expressApp.use(
      express.static(distDir, {
        index: "index.html",
        maxAge: "1h",
      }),
    );
    expressApp.use((_req: ExpressRequest, res: ExpressResponse) => {
      res.sendFile(distIndex);
    });
  }

  expressApp.listen(PORT, HOST, () => {
    console.log(
      `Kian server listening on http://${HOST}:${PORT} (${useDevVite ? "dev" : "production"})`,
    );
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
