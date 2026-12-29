
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const PRICE_IDS = {
monthly: "price_1Up6KvCFJX4P43ogsGEnb7sI",
yearly: "price_1Up6KvCFJX4P43ogXo8FkPL5",
};

const allowedOrigins = [
"http://localhost:5173",
"https://foodiefind-web.pages.dev",
];

Deno.serve(async (req) => {
const origin = req.headers.get("origin") ?? "";
const corsHeaders = {
"Access-Control-Allow-Origin": origin,
"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
"Access-Control-Allow-Methods": "POST, OPTIONS",
"Vary": "Origin",
};

const json = (data: unknown, status = 200) =>
new Response(JSON.stringify(data), {
status,
headers: { ...corsHeaders, "Content-Type": "application/json" },
});

if (req.method === "OPTIONS") {
return new Response("ok", { headers: corsHeaders });
}

if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
if (!allowedOrigins.includes(origin)) return json({ error: "Origin not allowed" }, 403);

try {
const authHeader = req.headers.get("Authorization");
if (!authHeader?.startsWith("Bearer ")) {
return json({ error: "Please log in first." }, 401);
}

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");

if (!supabaseUrl || !anonKey || !serviceKey || !stripeSecret) {
return json({ error: "Server configuration is incomplete." }, 500);
}

const token = authHeader.slice(7);
const authClient = createClient(supabaseUrl, anonKey);
const { data, error } = await authClient.auth.getUser(token);

if (error || !data.user) {
return json({ error: "Invalid session. Please log in again." }, 401);
}

const body = await req.json();
if (body.plan !== "monthly" && body.plan !== "yearly") {
return json({ error: "Invalid subscription plan." }, 400);
}

const userId = data.user.id;
const admin = createClient(supabaseUrl, serviceKey);

// Block users who already have an active or trialing subscription.
const { data: existing, error: lookupError } = await admin
.from("stripe_subscriptions")
.select("stripe_subscription_id")
.eq("user_id", userId)
.in("status", ["active", "trialing"])
.limit(1);

if (lookupError) {
console.error("Subscription lookup failed:", lookupError);
return json({ error: "Unable to verify your subscription." }, 500);
}

if (existing && existing.length > 0) {
return json({ error: "You already have an active subscription. Manage it from your account." }, 409);
}

const priceId = PRICE_IDS[body.plan as keyof typeof PRICE_IDS];

const form = new URLSearchParams({
mode: "subscription",
"line_items[0][price]": priceId,
"line_items[0][quantity]": "1",
client_reference_id: userId,
"metadata[user_id]": userId,
"subscription_data[trial_period_days]": "7",
"subscription_data[metadata][user_id]": userId,
success_url: `${origin}/?subscription=success`,
cancel_url: `${origin}/?subscription=cancelled`,
});

// Repeated requests in the same 5-minute window reuse the same Stripe session.
const timeWindow = Math.floor(Date.now() / 300000);
const idempotencyKey = `checkout-${userId}-${body.plan}-${timeWindow}`;

const stripeResponse = await fetch(
"https://api.stripe.com/v1/checkout/sessions",
{
method: "POST",
headers: {
Authorization: `Bearer ${stripeSecret}`,
"Content-Type": "application/x-www-form-urlencoded",
"Idempotency-Key": idempotencyKey,
},
body: form,
},
);

const session = await stripeResponse.json();

if (!stripeResponse.ok) {
console.error("Stripe error:", session);
return json({ error: "Unable to create checkout session." }, 400);
}

return json({ url: session.url });
} catch (error) {
console.error("Checkout error:", error);
return json({ error: "An unexpected error occurred." }, 500);
}
});