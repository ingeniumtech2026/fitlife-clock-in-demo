// Reverse geocoding via OpenStreetMap Nominatim. Results are cached.
// A lookup never throws and never needs to be awaited before saving a punch.

const memory = new Map();
const STORAGE_KEY = "fitlife-geocode-cache-v1";
let chain = Promise.resolve();

export function roundCoord(value) {
  return Math.round(Number(value) * 10000) / 10000;
}

export function geocodeKey(lat, lon) {
  return `${roundCoord(lat).toFixed(4)},${roundCoord(lon).toFixed(4)}`;
}

export function addressFromNominatim(json) {
  const address = json && json.address;
  if (!address) return (json && json.display_name) || "";
  const street = [address.house_number, address.road].filter(Boolean).join(" ").trim();
  const locality = address.suburb || address.neighbourhood || address.village || address.hamlet || address.town || address.city || "";
  const region = address.city && address.city !== locality
    ? address.city
    : (address.county || address.state || "");
  const parts = [street, locality, region, address.country].filter(Boolean);
  const unique = [];
  for (const part of parts) {
    if (!unique.includes(part)) unique.push(part);
  }
  return unique.join(", ") || json.display_name || "";
}

function readStored(key) {
  try {
    const raw = globalThis.localStorage && localStorage.getItem(STORAGE_KEY);
    if (!raw) return "";
    const data = JSON.parse(raw);
    return data && typeof data[key] === "string" ? data[key] : "";
  } catch {
    return "";
  }
}

function writeStored(key, address) {
  try {
    if (!globalThis.localStorage) return;
    const raw = localStorage.getItem(STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : {};
    data[key] = address;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* The punch is already saved. A cache miss is fine. */
  }
}

export function peekAddress(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "";
  const key = geocodeKey(lat, lon);
  if (memory.has(key)) return memory.get(key);
  const stored = readStored(key);
  if (stored) memory.set(key, stored);
  return stored;
}

export function rememberAddress(lat, lon, address) {
  if (!address || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
  const key = geocodeKey(lat, lon);
  memory.set(key, address);
  writeStored(key, address);
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function reverseGeocode(lat, lon, options = {}) {
  const run = chain.then(() => lookup(lat, lon, options));
  chain = run.then(() => pause(1100), () => pause(1100));
  return run;
}

async function lookup(lat, lon, options) {
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return "";
  const cached = peekAddress(Number(lat), Number(lon));
  if (cached) return cached;
  const timeoutMs = options.timeoutMs || 2500;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== "function") return "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=18`;
    const response = await Promise.race([
      fetchImpl(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
    ]);
    if (!response || !response.ok) return "";
    const json = await response.json();
    const address = addressFromNominatim(json);
    if (address) rememberAddress(Number(lat), Number(lon), address);
    return address;
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}
