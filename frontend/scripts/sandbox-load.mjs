// Exercise only the local front end. No live service requests.
const url = "http://127.0.0.1:3121/sandbox";
const first = await (await fetch(url)).text();
const scripts = [
  ...new Set(
    Array.from(
      first.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g),
      (match) => new URL(match[1], url).href,
    ),
  ),
];
const t = performance.now();
let count = 0,
  bytes = 0;
async function get(path) {
  const res = await fetch(path);
  if (!res.ok) throw Error(String(res.status));
  const body = await res.arrayBuffer();
  bytes += body.byteLength;
  count++;
}
const results = await Promise.all(
  Array.from({ length: 100 }, async () => {
    await get(url);
    for (const path of scripts) await get(path);
    return Math.round(performance.now() - t);
  }),
);
results.sort((a, b) => a - b);
console.log({ count, bytes, median: results[49], p95: results[94], max: results[99] });
