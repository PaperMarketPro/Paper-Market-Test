import { app } from "../server";

export default function handler(req: any, res: any) {
  req.isVercelApi = true;
  if (req.url?.includes("/api/ws")) {
    return res.status(200).json({
      status: "ok",
      mode: "serverless_polling",
      message: "WebSockets require a persistent container (e.g. Cloud Run). Real-time adaptive polling active.",
      pollingUrl: "/api/integrations/upstox/ltp"
    });
  }
  return app(req, res);
}
