const AUTHORITY_ID = "haven-time-authority";
const RESPONSE_SCHEMA = "kepler-haven-time-authority/1";

function headers() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Accept",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "Content-Type": "application/json; charset=utf-8"
  };
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: headers() });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: headers() });
    }

    if (url.pathname !== "/time") {
      return json({ schema: RESPONSE_SCHEMA, error: "NOT_FOUND" }, 404);
    }

    if (request.method !== "GET") {
      return json({ schema: RESPONSE_SCHEMA, error: "METHOD_NOT_ALLOWED" }, 405);
    }

    // This is server-side UTC time, not a player's device clock.
    // Unix milliseconds also serve as the monotonically increasing sample sequence.
    const unixTimeMs = Date.now();
    return json({
      schema: RESPONSE_SCHEMA,
      authorityId: AUTHORITY_ID,
      sequence: unixTimeMs,
      unixTimeMs
    });
  }
};
