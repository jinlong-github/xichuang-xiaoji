import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

// Stream the Fetch response with backpressure; avoid copying its entire body into a Buffer.
export async function sendResponse(output, response, method = "GET") {
  const headers = Object.fromEntries(response.headers);
  const cookies = response.headers.getSetCookie();
  if (cookies.length) headers["set-cookie"] = cookies;
  output.writeHead(response.status, headers);
  if (method === "HEAD" || !response.body) {
    if (response.body) await response.body.cancel();
    output.end();
    return;
  }
  await pipeline(Readable.fromWeb(response.body), output);
}
