
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
"Access-Control-Allow-Origin": "*",
"Access-Control-Allow-Headers":
"authorization, x-client-info, apikey, content-type",
"Access-Control-Allow-Methods": "POST, OPTIONS",
"Vary": "Origin",
};

const OVERPASS_URL =
"https://ovp.dresel.systems/api-as/interpreter";

const CACHE_TTL_SECONDS = 6 * 60 * 60;
const MAX_RADIUS = 15000;
const CACHE_BUFFER_METERS = 150;
const MAX_REQUEST_BODY_BYTES = 4096;
const DUPLICATE_DISTANCE_METERS = 15;

const supabaseUrl = Deno.env.get("SUPABASE_URL");

const anonKey =
Deno.env.get("SUPABASE_ANON_KEY") ||
Deno.env.get("SUPABASE_PUBLISHABLE_KEY");

const secretKeysRaw = Deno.env.get("SUPABASE_SECRET_KEYS");

let secretKey: string | undefined;

try {
if (secretKeysRaw) {
const secretKeys = JSON.parse(secretKeysRaw);
secretKey = secretKeys["default"];
}
} catch (error) {
console.error("Could not read Supabase secret keys:", error);
}

const supabase =
supabaseUrl && secretKey
? createClient(supabaseUrl, secretKey)
: null;

const pendingRequests = new Map<string, Promise<any>>();

class RateLimitError extends Error {
retryAfter: number;

constructor(message: string, retryAfter: number) {
super(message);
this.name = "RateLimitError";
this.retryAfter = retryAfter;
}
}

async function checkRateLimit(
bucket: string,
maxRequests: number,
windowSeconds: number,
clientKey: string,
) {
if (!supabase) {
throw new Error("Rate limiter database is unavailable.");
}

const { data, error } = await supabase.rpc(
"check_api_rate_limit",
{
p_bucket_key: `${bucket}:${clientKey}`,
p_max_requests: maxRequests,
p_window_seconds: windowSeconds,
},
);

if (error) {
console.error("Rate limiter failed:", error);
throw new Error("Search protection is temporarily unavailable.");
}

return data?.[0];
}

async function getClientKey(req: Request) {
const forwarded = req.headers.get("x-forwarded-for");
const realIp = req.headers.get("x-real-ip");

const ip =
forwarded?.split(",")[0].trim() ||
realIp ||
"unknown";

const hash = await crypto.subtle.digest(
"SHA-256",
new TextEncoder().encode(ip),
);

return Array.from(new Uint8Array(hash))
.map(byte => byte.toString(16).padStart(2, "0"))
.join("");
}

function jsonResponse(data: unknown, status = 200) {
return new Response(JSON.stringify(data), {
status,
headers: {
...corsHeaders,
"Content-Type": "application/json",
"Cache-Control": "no-store",
},
});
}

function distanceInMeters(
lat1: number,
lon1: number,
lat2: number,
lon2: number,
) {
const earthRadius = 6371000;

const toRadians = (degrees: number) =>
degrees * Math.PI / 180;

const dLat = toRadians(lat2 - lat1);
const dLon = toRadians(lon2 - lon1);

const a =
Math.sin(dLat / 2) ** 2 +
Math.cos(toRadians(lat1)) *
Math.cos(toRadians(lat2)) *
Math.sin(dLon / 2) ** 2;

return earthRadius * 2 *
Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeName(name: string) {
return name
.toLowerCase()
.normalize("NFC")
.replace(/[^\p{L}\p{N}]/gu, "");
}

function buildRestaurants(
elements: any[],
latitude: number,
longitude: number,
searchRadius: number,
) {
const uniquePlaces = new Map();

for (const place of elements || []) {
const tags = place.tags || {};
const lat = place.lat ?? place.center?.lat;
const lon = place.lon ?? place.center?.lon;

if (
typeof lat !== "number" ||
typeof lon !== "number" ||
!Number.isFinite(lat) ||
!Number.isFinite(lon)
) {
continue;
}

const id = `osm-${place.type}-${place.id}`;

uniquePlaces.set(id, {
place,
tags,
lat,
lon,
});
}

const sortedRestaurants = Array.from(
uniquePlaces.entries(),
)
.map(([id, item]: [string, any]) => {
const { place, tags, lat, lon } = item;

const distance = distanceInMeters(
latitude,
longitude,
lat,
lon,
);

const name = (
tags.name ||
tags["name:en"] ||
tags.brand ||
tags.official_name ||
tags.alt_name ||
""
).trim();

return {
id,
name,
address: [
tags["addr:housenumber"],
tags["addr:street"],
tags["addr:suburb"],
tags["addr:city"],
].filter(Boolean).join(", "),
lat,
lon,
rating: 0,
reviewCount: 0,
priceLevel: null,
cuisine: tags.cuisine || tags.amenity || "Restaurant",
category: tags.amenity || "restaurant",
brand: tags.brand || null,
openingHoursText: tags.opening_hours || null,
takeaway: tags.takeaway || null,
mapsUrl:
`https://www.openstreetmap.org/${place.type}/${place.id}`,
regularOpeningHours: null,
currentOpeningHours: null,
distance,
};
})
.filter((restaurant: any) =>
restaurant.name.length > 0 &&
restaurant.distance <= searchRadius
)
.sort((a: any, b: any) =>
a.distance - b.distance
);

const restaurants: any[] = [];
const buckets = new Map<string, any[]>();

const latitudeCellSize =
DUPLICATE_DISTANCE_METERS / 111320;

const longitudeCellSize =
DUPLICATE_DISTANCE_METERS /
(111320 * Math.max(
Math.abs(Math.cos(latitude * Math.PI / 180)),
0.01,
));

for (const restaurant of sortedRestaurants) {
const normalizedName = normalizeName(restaurant.name);
const category = restaurant.category;

const latCell = Math.floor(
restaurant.lat / latitudeCellSize,
);

const lonCell = Math.floor(
restaurant.lon / longitudeCellSize,
);

const identity = `${normalizedName}|${category}`;

let isDuplicate = false;

for (let y = -1; y <= 1 && !isDuplicate; y++) {
for (let x = -1; x <= 1 && !isDuplicate; x++) {
const bucketKey =
`${identity}|${latCell + y}|${lonCell + x}`;

const candidates = buckets.get(bucketKey) || [];

for (const existing of candidates) {
const distanceBetween = distanceInMeters(
restaurant.lat,
restaurant.lon,
existing.lat,
existing.lon,
);

if (
distanceBetween <= DUPLICATE_DISTANCE_METERS
) {
isDuplicate = true;
break;
}
}
}
}

if (!isDuplicate) {
restaurants.push(restaurant);

const bucketKey =
`${identity}|${latCell}|${lonCell}`;

if (!buckets.has(bucketKey)) {
buckets.set(bucketKey, []);
}

buckets.get(bucketKey)!.push(restaurant);
}
}

return restaurants;
}

async function fetchOverpass(
latitude: number,
longitude: number,
radius: number,
) {
const query = `
[out:json][timeout:60];
(
nwr["amenity"~"^(restaurant|fast_food|cafe|food_court|ice_cream)$"]
(around:${radius},${latitude},${longitude});
);
out center tags;
`;

const response = await fetch(OVERPASS_URL, {
method: "POST",
headers: {
"Content-Type": "text/plain",
"Accept": "application/json",
"User-Agent":
"FoodieFind/1.0 (contact: trainingnoo@gmail.com)",
},
body: query,
signal: AbortSignal.timeout(70000),
});

if (!response.ok) {
const status = response.status;

if (status === 429 || status === 504) {
throw new Error(
status === 429
? "The restaurant service is busy. Please wait and try again."
: "The restaurant service is temporarily overloaded. Please try again.",
);
}

throw new Error(
`Restaurant search failed (${status}). Please try again later.`,
);
}

return await response.json();
}

Deno.serve(async (req) => {
if (req.method === "OPTIONS") {
return new Response("ok", {
headers: corsHeaders,
});
}

if (req.method !== "POST") {
return jsonResponse({
error: "Method not allowed.",
}, 405);
}

try {
const contentType =
req.headers.get("content-type") || "";

if (!contentType.toLowerCase().includes("application/json")) {
return jsonResponse({
error: "Content-Type must be application/json.",
}, 415);
}

const contentLength = Number(
req.headers.get("content-length") || 0,
);

if (contentLength > MAX_REQUEST_BODY_BYTES) {
return jsonResponse({
error: "Request body is too large.",
}, 413);
}

const rawBody = await req.text();

if (
new TextEncoder().encode(rawBody).length >
MAX_REQUEST_BODY_BYTES
) {
return jsonResponse({
error: "Request body is too large.",
}, 413);
}

let body: any;

try {
body = JSON.parse(rawBody);
} catch {
return jsonResponse({
error: "Invalid JSON request.",
}, 400);
}

const {
latitude,
longitude,
} = body || {};

const radius =
body?.radius === undefined ? 15000 : body.radius;

if (
typeof latitude !== "number" ||
typeof longitude !== "number" ||
!Number.isFinite(latitude) ||
!Number.isFinite(longitude) ||
latitude < -90 ||
latitude > 90 ||
longitude < -180 ||
longitude > 180
) {
return jsonResponse({
error: "Valid latitude and longitude are required.",
}, 400);
}

if (
typeof radius !== "number" ||
!Number.isFinite(radius)
) {
return jsonResponse({
error: "Radius must be a valid number.",
}, 400);
}

const searchRadius = Math.min(
Math.max(radius, 1000),
MAX_RADIUS,
);

// AUTHENTICATION
// Require a valid Supabase user session.

const authorization =
req.headers.get("Authorization");

if (
!authorization ||
!authorization.startsWith("Bearer ")
) {
return jsonResponse({
error: "Please log in to search for nearby restaurants.",
}, 401);
}

if (!supabaseUrl || !anonKey) {
console.error(
"Supabase authentication configuration is missing.",
);

return jsonResponse({
error: "Authentication service is temporarily unavailable.",
}, 503);
}

const userClient = createClient(
supabaseUrl,
anonKey,
{
global: {
headers: {
Authorization: authorization,
},
},
auth: {
autoRefreshToken: false,
persistSession: false,
},
},
);

const {
data: authData,
error: authError,
} = await userClient.auth.getUser();

if (authError || !authData?.user) {
return jsonResponse({
error: "Your session is invalid. Please log in again.",
}, 401);
}

// DAILY FREE SEARCH LIMIT
// The database function increments usage atomically.

const {
data: usageData,
error: usageError,
} = await userClient.rpc(
"consume_daily_usage",
{
p_action: "nearby_search",
},
);

if (usageError) {
console.error(
"Daily usage check failed:",
usageError,
);

return jsonResponse({
error: "Unable to verify your daily search allowance. Please try again.",
}, 503);
}

const usage = Array.isArray(usageData)
? usageData[0]
: usageData;

if (!usage?.allowed) {
return jsonResponse({
error:
"You've reached your 5 daily Find Nearby searches. Upgrade to FoodieFind+ for unlimited searches.",
used: usage?.used ?? 5,
limit: usage?.daily_limit ?? 5,
remaining: 0,
}, 429);
}

// EXISTING IP RATE LIMITING

const clientKey = await getClientKey(req);

const searchLimit = await checkRateLimit(
"search",
30,
60,
clientKey,
);

if (!searchLimit?.allowed) {
return jsonResponse({
error:
"Too many searches. Please wait before trying again.",
retryAfter:
searchLimit?.retry_after_seconds ?? 60,
}, 429);
}

// CACHE KEY

const cacheLat = Number(latitude.toFixed(3));
const cacheLon = Number(longitude.toFixed(3));

const cacheKey = [
"osm-v1",
cacheLat.toFixed(3),
cacheLon.toFixed(3),
searchRadius,
].join(":");

let elements: any[] | null = null;
let cacheHit = false;

// READ CACHE

if (supabase) {
const { data, error } = await supabase
.from("restaurant_cache")
.select("payload")
.eq("cache_key", cacheKey)
.gt("expires_at", new Date().toISOString())
.maybeSingle();

if (error) {
console.error("Cache read failed:", error);
}

if (Array.isArray(data?.payload?.elements)) {
elements = data.payload.elements;
cacheHit = true;
}
}

// FETCH FROM OPENSTREETMAP WHEN CACHE IS EMPTY

if (!elements) {
let request = pendingRequests.get(cacheKey);

if (!request) {
request = (async () => {
const overpassLimit = await checkRateLimit(
"overpass",
5,
60,
clientKey,
);

if (!overpassLimit?.allowed) {
throw new RateLimitError(
"Restaurant search limit reached. Please wait before trying again.",
overpassLimit?.retry_after_seconds ?? 60,
);
}

return await fetchOverpass(
cacheLat,
cacheLon,
searchRadius + CACHE_BUFFER_METERS,
);
})();

pendingRequests.set(cacheKey, request);
}

try {
const result = await request;

elements = Array.isArray(result?.elements)
? result.elements
: [];

if (supabase) {
const expiresAt = new Date(
Date.now() + CACHE_TTL_SECONDS * 1000,
).toISOString();

const { error } = await supabase
.from("restaurant_cache")
.upsert({
cache_key: cacheKey,
payload: { elements },
expires_at: expiresAt,
});

if (error) {
console.error("Cache write failed:", error);
}
}
} finally {
if (pendingRequests.get(cacheKey) === request) {
pendingRequests.delete(cacheKey);
}
}
}

// BUILD RESTAURANT RESULTS

const restaurants = buildRestaurants(
elements || [],
latitude,
longitude,
searchRadius,
);

return jsonResponse({
restaurants,
searchStats: {
provider: "OpenStreetMap",
results: restaurants.length,
radiusMeters: searchRadius,
cacheHit,
dailySearchesUsed: usage?.used ?? null,
dailySearchLimit: usage?.daily_limit ?? null,
isPlus: usage?.is_plus ?? false,
},
attribution: "© OpenStreetMap contributors",
licence: "ODbL",
attributionUrl:
"https://www.openstreetmap.org/copyright",
});

} catch (error) {
if (error instanceof RateLimitError) {
return jsonResponse({
error: error.message,
retryAfter: error.retryAfter,
}, 429);
}

const message = error instanceof Error
? error.message
: "An unexpected error occurred.";

console.error("Restaurant function error:", error);

const status =
message.includes("overloaded") ||
message.includes("busy") ||
message.includes("Search protection") ||
message.includes("Rate limiter database")
? 503
: 500;

return jsonResponse({
error: message,
}, status);
}
});