import { chatGPTSignInPath } from "../chatgpt-auth";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const destination = new URL(chatGPTSignInPath("/#account"), request.url);
  return Response.redirect(destination, 302);
}
