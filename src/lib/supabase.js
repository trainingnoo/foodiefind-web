import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
throw new Error('Missing Supabase environment variables. Check your .env file.');
}

export const supabase = createClient(supabaseUrl, supabaseKey);

export async function findNearbyRestaurants(latitude, longitude, radius = 15000) {
const { data, error } = await supabase.functions.invoke(
'nearby-restaurants-osm',
{
body: { latitude, longitude, radius }
}
);

if (error) {
let message = error.message || 'Unable to find nearby restaurants.';

try {
const response = error.context;

if (response && typeof response.clone === 'function') {
const body = await response.clone().json();
if (body?.error) message = body.error;
}
} catch {
// Keep the original error.
}

throw new Error(message);
}

if (data?.error) throw new Error(data.error);

return data?.restaurants ?? [];
}
