import { app } from "../server";

function normalizeVercelApiRequest(req: any) {
  req.isVercelApi = true;

  if (typeof req.url !== "string" || req.url.length === 0) {
    req.url = "/api";
    return;
  }

  // Ensure Vercel catch-all internal query param (?...path= or ?path=) doesn't obscure clean path,
  // while preserving all real application query parameters (e.g. symbol, timeframe, code, state).
  try {
    const parsed = new URL(req.url, "http://localhost");
    parsed.searchParams.delete("...path");
    if (!parsed.pathname.startsWith("/api")) {
      const pathParam = parsed.searchParams.get("path");
      if (pathParam) {
        parsed.pathname = `/api/${pathParam.replace(/^\/+/, "")}`;
        parsed.searchParams.delete("path");
      } else {
        parsed.pathname = parsed.pathname === "/" ? "/api" : `/api${parsed.pathname}`;
      }
    }
    const qs = parsed.searchParams.toString();
    req.url = parsed.pathname + (qs ? `?${qs}` : "");
  } catch {
    // Keep original req.url if URL parsing fails
  }
}

export default function handler(req: any, res: any) {
  normalizeVercelApiRequest(req);

  if (req.url?.includes("/api/ws")) {
    return res.status(200).json({
      status: "ok",
      mode: "serverless_polling",
      message: "WebSockets require a persistent Node server. Real-time Upstox REST quotes polling is active.",
      pollingUrl: "/api/integrations/upstox/ltp"
    });
  }

  try {
    return app(req, res);
  } catch (err: any) {
    console.error("[VERCEL API HANDLER ERROR]", err);
    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        code: "SERVER_ERROR",
        error: err?.message || "Internal server error."
      });
    }
  }
}
