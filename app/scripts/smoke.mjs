// Is the site up? No keys and no credits needed.
// usage, in app/: node scripts/smoke.mjs     (BASE_URL=http://localhost:3000 for your own copy)
const base = process.env.BASE_URL ?? "https://kardikhaya.vercel.app";
const pages = { "/": 200, "/sample": 200, "/privacy": 200, "/manifest.webmanifest": 200, "/no-such-page": 404 };

for (const [path, expected] of Object.entries(pages)) {
  const { status } = await fetch(base + path);
  if (status !== expected) throw new Error(`${path}: ${status} instead of ${expected}`);
}
console.log(`OK, ${Object.keys(pages).length} pages answer as they should`);
