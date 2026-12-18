// Vercel serverless function (2026-12-17). The hidden Agency ROI Calculator page calls this when it is opened, and this
// function (not the visitor's browser) tells the aSuggestion app, which emails the team once per visitor per day.
// Vercel already works out the visitor's city and state for every request and passes them in headers, so no outside
// lookup service ever sees a visitor's address. Nothing is stored here. The shared secret (ROI_VIEW_SECRET) is a Vercel
// project setting, never in this repository. Always answers an empty 204: the page must never notice a problem.
const ALLOWED_ORIGINS = ["https://asuggestion.com", "https://www.asuggestion.com"];
const APP_URL = process.env.ROI_VIEW_APP_URL || "https://app.asuggestion.com/roi_views";

function header(req, name) {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value || "";
}

// Vercel sends the city URL-encoded ("San%20Jos%C3%A9").
function decoded(value) {
  try { return decodeURIComponent(value); } catch (_) { return value; }
}

module.exports = async function handler(req, res) {
  try {
    const secret = process.env.ROI_VIEW_SECRET;
    if (req.method === "POST" && secret && ALLOWED_ORIGINS.includes(header(req, "origin"))) {
      const body = typeof req.body === "object" && req.body ? req.body : {};
      // asuggestion.com sits behind Cloudflare, so Vercel's own address and place headers describe the Cloudflare server,
      // not the visitor. Cloudflare passes the real address (cf-connecting-ip) and its own place guess (cf-ip*).
      const viaCloudflare = Boolean(header(req, "cf-connecting-ip"));
      const ip = (header(req, "cf-connecting-ip") || header(req, "x-forwarded-for").split(",")[0] ||
                  header(req, "x-real-ip")).trim();
      const place = viaCloudflare
        ? { city: decoded(header(req, "cf-ipcity")), region: header(req, "cf-region-code") || header(req, "cf-region"),
            country: header(req, "cf-ipcountry") }
        : { city: decoded(header(req, "x-vercel-ip-city")), region: header(req, "x-vercel-ip-country-region"),
            country: header(req, "x-vercel-ip-country") };
      await fetch(APP_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Roi-View-Secret": secret },
        body: JSON.stringify({
          ip,
          city: place.city,
          region: place.region,
          country: place.country,
          user_agent: header(req, "user-agent"),
          referrer: String(body.referrer || "").slice(0, 200)
        }),
        signal: AbortSignal.timeout(4000)
      });
    }
  } catch (_) { /* never let a failed alert show up on the page */ }
  res.statusCode = 204;
  res.end();
};
