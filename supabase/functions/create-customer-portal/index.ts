import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = [
"https://foodiefind-web.pages.dev",
"http://localhost:5173",
];

function getCorsHeaders(origin: string | null) {
const allowedOrigin =
origin && allowedOrigins.includes(origin)
? origin
: allowedOrigins[0];

return {
"Access-Control-Allow-Origin": allowedOrigin,
"Access-Control-Allow-Headers":
"authorization, x-client-info, apikey, content-type",
"Access-Control-Allow-Methods": "POST, OPTIONS",
"Vary": "Origin",
};
}

function jsonResponse(
body: Record<string, unknown>,
status: number,
corsHeaders: Record<string, string>
) {
return new Response(JSON.stringify(body), {
status,
headers: {
...corsHeaders,
"Content-Type": "application/json",
},
});
}

Deno.serve(async (req) => {
const corsHeaders = getCorsHeaders(req.headers.get("origin"));

// Handle browser preflight request.
if (req.method === "OPTIONS") {
return new Response("ok", {
status: 200,
headers: corsHeaders,
});
}

if (req.method !== "POST") {
return jsonResponse({ error: "Method not allowed" }, 405, corsHeaders);
}

try {
const authHeader = req.headers.get("Authorization");

if (!authHeader) {
return jsonResponse({ error: "Unauthorized" }, 401, corsHeaders);
}

const supabase = createClient(
Deno.env.get("SUPABASE_URL")!,
Deno.env.get("SUPABASE_ANON_KEY")!,
{
global: {
headers: { Authorization: authHeader },
},
}
);

const {
data: { user },
error: authError,
} = await supabase.auth.getUser();

if (authError || !user) {
return jsonResponse({ error: "Invalid session" }, 401, corsHeaders);
}

const admin = createClient(
Deno.env.get("SUPABASE_URL")!,
Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const { data: subscription, error: subscriptionError } = await admin
.from("stripe_subscriptions")
.select("stripe_customer_id")
.eq("user_id", user.id)
.in("status", ["active", "trialing"])
.not("stripe_customer_id", "is", null)
.order("updated_at", { ascending: false })
.limit(1)
.maybeSingle();

if (subscriptionError) {
throw subscriptionError;
}

if (!subscription?.stripe_customer_id) {
return jsonResponse(
{ error: "No active subscription found" },
404,
corsHeaders
);
}

const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");

if (!stripeSecret) {
throw new Error("Stripe secret key is not configured");
}

const stripeResponse = await fetch(
"https://api.stripe.com/v1/billing_portal/sessions",
{
method: "POST",
headers: {
Authorization: `Bearer ${stripeSecret}`,
"Content-Type": "application/x-www-form-urlencoded",
},
body: new URLSearchParams({
customer: subscription.stripe_customer_id,
return_url: "https://foodiefind-web.pages.dev",
}),
}
);

const portal = await stripeResponse.json();

if (!stripeResponse.ok) {
throw new Error(
portal.error?.message || "Unable to create Stripe customer portal"
);
}

return jsonResponse({ url: portal.url }, 200, corsHeaders);
} catch (error) {
console.error("Customer portal error:", error);

return jsonResponse(
{
error:
error instanceof Error
? error.message
: "An unexpected error occurred",
},
500,
corsHeaders
);
}
});