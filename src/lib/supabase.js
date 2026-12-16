import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseKey)

export async function findNearbyRestaurants(latitude, longitude, radius = 15000) {
const { data, error } = await supabase.functions.invoke(
'nearby-restaurants-osm',
{
body: {
latitude,
longitude,
radius,
},
}
)

if (error) {
throw new Error(error.message || 'Unable to find nearby restaurants.')
}

if (data?.error) {
throw new Error(data.error)
}

return data?.restaurants ?? []
}