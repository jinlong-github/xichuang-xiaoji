// Only the Sites Worker adapter uses these platform-injected identity headers.
// Other deployment targets must continue to supply their own session resolver.
export function resolveSitesIdentity(request) {
  const id = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  if (!id || !email || id.length > 200 || email.length > 320) return null;
  return { id, email: email.toLowerCase() };
}
