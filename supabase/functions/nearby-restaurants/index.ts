const corsHeaders = {
"Access-Control-Allow-Origin": "*",
"Access-Control-Allow-Headers":
"authorization, x-client-info, apikey, content-type",
"Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SEARCH_QUERIES = [
"restaurants",
"fast food restaurants",
"KFC",
"McDonald's",
"Burger King",
"Pizza Hut",
"Subway",
"Thai restaurants",
"Japanese restaurants",
"Korean restaurants",
"Chinese restaurants",
"Italian restaurants",
];

const MAX_PAGES_PER_QUERY = 3;
const PAGE_SIZE = 20;

const FIELD_MASK = [
"places.id",
"places.displayName",
"places.formattedAddress",
"places.location",
"places.rating",
"places.userRatingCount",
"places.priceLevel",
"places.primaryTypeDisplayName",
"places.googleMapsUri",
"places.regularOpeningHours",
"places.currentOpeningHours",
"nextPageToken",
].join(",");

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

return earthRadius *
2 *
Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function searchGoogle(
apiKey: string,
query: string,
latitude: number,
longitude: number,
radius: number,
) {
const places: any[] = [];
let pageToken: string | undefined;

for (let page = 0; page < MAX_PAGES_PER_QUERY; page++) {
const requestBody: Record<string, unknown> = {
textQuery: query,
pageSize: PAGE_SIZE,
languageCode: "en",
regionCode: "TH",
rankPreference: "DISTANCE",
locationBias: {
circle: {
center: {
latitude,
longitude,
},
radius,
},
},
};

if (pageToken) {
requestBody.pageToken = pageToken;
}

const response = await fetch(
"https://places.googleapis.com/v1/places:searchText",
{
method: "POST",
headers: {
"Content-Type": "application/json",
"X-Goog-Api-Key": apiKey,
"X-Goog-FieldMask": FIELD_MASK,
},
body: JSON.stringify(requestBody),
},
);

const result = await response.json();

if (!response.ok) {
throw new Error(
`${query}: ${result.error?.message || "Google search failed."}`,
);
}

places.push(...(result.places || []));

pageToken = result.nextPageToken;

if (!pageToken) break;
}

return places;
}

Deno.serve(async (req) => {
if (req.method === "OPTIONS") {
return new Response("ok", {
headers: corsHeaders,
});
}

if (req.method !== "POST") {
return new Response(
JSON.stringify({ error: "Method not allowed." }),
{
status: 405,
headers: {
...corsHeaders,
"Content-Type": "application/json",
},
},
);
}

try {
const apiKey = Deno.env.get("GOOGLE_PLACES_API_KEY");

if (!apiKey) {
throw new Error(
"Google Places API key is not configured.",
);
}

const { latitude, longitude, radius = 5000 } =
await req.json();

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
throw new Error(
"Valid latitude and longitude are required.",
);
}

const searchRadius = Math.min(
Math.max(Number(radius) || 5000, 1000),
50000,
);

const uniquePlaces = new Map<string, any>();
const failedQueries: string[] = [];

let successfulQueries = 0;
let totalResults = 0;

// Search each category and restaurant chain.
for (const query of SEARCH_QUERIES) {
try {
const results = await searchGoogle(
apiKey,
query,
latitude,
longitude,
searchRadius,
);

successfulQueries++;
totalResults += results.length;

// Deduplicate by Google's unique Place ID.
for (const place of results) {
if (place.id) {
uniquePlaces.set(place.id, place);
}
}
} catch (error) {
console.error(
`Search failed for "${query}":`,
error,
);

failedQueries.push(query);
}
}

if (successfulQueries === 0) {
throw new Error(
"All Google Places searches failed. Check your API key, billing and API settings.",
);
}

// Apply an exact distance filter after Google search.
const restaurants = Array.from(uniquePlaces.values())
.filter((place: any) => {
if (
typeof place.location?.latitude !== "number" ||
typeof place.location?.longitude !== "number"
) {
return false;
}

const distance = distanceInMeters(
latitude,
longitude,
place.location.latitude,
place.location.longitude,
);

return distance <= searchRadius;
})
.map((place: any) => ({
id: place.id,
name: place.displayName?.text ||
"Unnamed restaurant",
address: place.formattedAddress || "",
lat: place.location.latitude,
lon: place.location.longitude,
rating: place.rating || 0,
reviewCount: place.userRatingCount || 0,
priceLevel: place.priceLevel || null,
cuisine:
place.primaryTypeDisplayName?.text ||
"Restaurant",
mapsUrl: place.googleMapsUri || "",
regularOpeningHours:
place.regularOpeningHours || null,
currentOpeningHours:
place.currentOpeningHours || null,
distance: distanceInMeters(
latitude,
longitude,
place.location.latitude,
place.location.longitude,
),
}))
.sort((a: any, b: any) =>
a.distance - b.distance
);

return new Response(
JSON.stringify({
restaurants,
searchStats: {
queriesAttempted: SEARCH_QUERIES.length,
queriesSuccessful: successfulQueries,
queriesFailed: failedQueries,
rawResults: totalResults,
uniqueResults: uniquePlaces.size,
resultsWithinRadius: restaurants.length,
radiusMeters: searchRadius,
},
}),
{
headers: {
...corsHeaders,
"Content-Type": "application/json",
},
},
);
} catch (error) {
return new Response(
JSON.stringify({
error: error instanceof Error
? error.message
: "An unexpected error occurred.",
}),
{
status: 500,
headers: {
...corsHeaders,
"Content-Type": "application/json",
},
},
);
}
});
