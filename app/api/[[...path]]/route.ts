import { env } from "cloudflare:workers";
import { handleApi } from "../../../server/router.js";
import { resolveSitesIdentity } from "../../../sites/identity.js";

export const dynamic = "force-dynamic";

function dispatch(request: Request) {
  return handleApi(request, { ...env, resolveIdentity: resolveSitesIdentity });
}

export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;
export const OPTIONS = dispatch;
export const HEAD = dispatch;
