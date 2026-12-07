import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { sendResponse } from "../tencent/http-response.js";

async function listen(t, handler) {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });
  return "http://127.0.0.1:" + server.address().port;
}

test("HTTP streams deliver the first chunk before the body completes",
  { timeout: 3000 }, async t => {
    let stream;
    const url = await listen(t, (request, output) => {
      const body = new ReadableStream({ start(controller) { stream = controller; } });
      stream.enqueue(new TextEncoder().encode("first"));
      sendResponse(output, new Response(body, { headers: {
        "Content-Type": "text/plain", "Cache-Control": "private, no-store"
      } }), request.method).catch(() => output.destroy());
    });
    const response = await fetch(url);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    const reader = response.body.getReader();
    const first = await reader.read();
    assert.equal(new TextDecoder().decode(first.value), "first");
    stream.enqueue(new TextEncoder().encode("second"));
    stream.close();
    const second = await reader.read();
    assert.equal(new TextDecoder().decode(second.value), "second");
    assert.equal((await reader.read()).done, true);
  });

test("HEAD, conditional responses and separate cookies retain HTTP semantics", async t => {
  const url = await listen(t, (request, output) => {
    const headers = new Headers({ ETag: '"asset"', "Content-Length": "5" });
    headers.append("Set-Cookie", "a=1; Path=/");
    headers.append("Set-Cookie", "b=2; Path=/");
    const match = request.headers["if-none-match"] === '"asset"';
    const response = new Response(match ? null : "hello", {
      status: match ? 304 : 200, headers
    });
    sendResponse(output, response, request.method).catch(() => output.destroy());
  });
  const head = await fetch(url, { method: "HEAD" });
  assert.equal(head.headers.get("Content-Length"), "5");
  assert.equal(await head.text(), "");
  assert.deepEqual(head.headers.getSetCookie(), ["a=1; Path=/", "b=2; Path=/"]);
  const match = await fetch(url, { headers: { "If-None-Match": '"asset"' } });
  assert.equal(match.status, 304);
  assert.equal(await match.text(), "");
});
