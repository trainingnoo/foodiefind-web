import Stripe from "npm:stripe@^22";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const liveStripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
const testStripeSecretKey = Deno.env.get("STRIPE_TEST_SECRET_KEY");

const liveWebhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
const testWebhookSecret = Deno.env.get("STRIPE_TEST_WEBHOOK_SECRET");

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (
!liveStripeSecretKey ||
!testStripeSecretKey ||
!liveWebhookSecret ||
!testWebhookSecret ||
!supabaseUrl ||
!serviceRoleKey
) {
throw new Error("Missing required environment variables.");
}

const liveStripe = new Stripe(liveStripeSecretKey);
const testStripe = new Stripe(testStripeSecretKey);

const cryptoProvider = Stripe.createSubtleCryptoProvider();

const supabase = createClient(supabaseUrl, serviceRoleKey);
async function sendTikTokEvent(
eventName: string,
userId: string,
eventId: string,
properties: Record<string, unknown> = {},
email?: string,
) {
const accessToken = Deno.env.get("TIKTOK_ACCESS_TOKEN");
const pixelId = Deno.env.get("TIKTOK_PIXEL_ID");

if (!accessToken || !pixelId) {
console.error("TikTok credentials are missing.");
return;
}

try {
const hash = await crypto.subtle.digest(
"SHA-256",
new TextEncoder().encode(userId),
);

const externalId = Array.from(new Uint8Array(hash))
.map((byte) => byte.toString(16).padStart(2, "0"))
.join("");

const response = await fetch(
"https://business-api.tiktok.com/open_api/v1.3/event/track/",
{
method: "POST",
headers: {
"Access-Token": accessToken,
"Content-Type": "application/json",
},
body: JSON.stringify({
event_source: "web",
event_source_id: pixelId,
data: [{
event: eventName,
event_time: Math.floor(Date.now() / 1000),
event_id: eventId,
user: {
external_id: externalId,
...(email
? {
email: Array.from(
new Uint8Array(
await crypto.subtle.digest(
"SHA-256",
new TextEncoder().encode(email.trim().toLowerCase()),
),
),
)
.map((byte) => byte.toString(16).padStart(2, "0"))
.join(""),
}
: {}),
},

properties,
page: {
url: "https://foodiefind-web.pages.dev/",
},
}],
}),
},
);

const result = await response.json();

if (!response.ok || result.code !== 0) {
console.error("TikTok API error:", result);
} else {
console.log(`TikTok ${eventName} sent:`, result);
}
} catch (error) {
console.error("TikTok event failed:", error);
}
}

Deno.serve(async (req) => {
if (req.method !== "POST") {
return new Response("Method not allowed", { status: 405 });
}

const signature = req.headers.get("stripe-signature");

if (!signature) {
return new Response("Missing Stripe signature", { status: 400 });
}

const body = await req.text();

let event: Stripe.Event;
let stripeClient: Stripe;

try {
event = await liveStripe.webhooks.constructEventAsync(
body,
signature,
liveWebhookSecret,
undefined,
cryptoProvider,
);
stripeClient = liveStripe;
} catch {
try {
event = await testStripe.webhooks.constructEventAsync(
body,
signature,
testWebhookSecret,
undefined,
cryptoProvider,
);
stripeClient = testStripe;
} catch (error) {
console.error("Webhook signature verification failed:", error);
return new Response("Invalid Stripe signature", { status: 400 });
}
}

if (event.type === "invoice.paid") {
try {
const invoice = event.data.object as Stripe.Invoice;

if (invoice.amount_paid <= 0) {
return Response.json({ received: true });
}

const invoiceData = invoice as Stripe.Invoice & {
subscription?: string | { id: string } | null;
parent?: {
subscription_details?: {
subscription?: string | { id: string } | null;
} | null;
} | null;
};

const rawSubscription =
invoiceData.parent?.subscription_details?.subscription ??
invoiceData.subscription;

const subscriptionId =
typeof rawSubscription === "string"
? rawSubscription
: rawSubscription?.id;

if (!subscriptionId) {
return Response.json({ received: true });
}

const subscription =
await stripeClient.subscriptions.retrieve(subscriptionId);
let customerEmail: string | undefined =
invoice.customer_email ?? undefined;

const customerId =
typeof subscription.customer === "string"
? subscription.customer
: subscription.customer.id;

const customer = await stripeClient.customers.retrieve(customerId);

if (!("deleted" in customer) && customer.email) {
customerEmail = customer.email;
}

let userId = subscription.metadata?.user_id;

if (!userId) {
const { data: existing } = await supabase
.from("stripe_subscriptions")
.select("user_id")
.eq("stripe_subscription_id", subscriptionId)
.maybeSingle();

userId = existing?.user_id;
}

if (!userId) {
throw new Error("Could not identify user for paid invoice.");
}

const paidInvoices: Stripe.Invoice[] = [];
let startingAfter: string | undefined;

while (true) {
const page = await stripeClient.invoices.list({
subscription: subscriptionId,
status: "paid",
limit: 100,
...(startingAfter ? { starting_after: startingAfter } : {}),
});

paidInvoices.push(...page.data);

if (!page.has_more || page.data.length === 0) break;

startingAfter = page.data[page.data.length - 1].id;
}

if (!paidInvoices.some((item) => item.id === invoice.id)) {
paidInvoices.push(invoice);
}

const firstSuccessfulPayment = paidInvoices
.filter((item) => item.amount_paid > 0)
.sort((a, b) => a.created - b.created)[0];

if (firstSuccessfulPayment?.id === invoice.id) {
await sendTikTokEvent(
"Purchase",
userId,
`purchase_${invoice.id}`,
{
value: invoice.amount_paid / 100,
currency: invoice.currency.toUpperCase(),
contents: [{
content_id: subscription.items.data[0]?.price.id ?? "foodiefind_plus",
content_type: "product",
content_name: "FoodieFind+",
}],
},
customerEmail
);
}


return Response.json({ received: true });
} catch (error) {
console.error("TikTok Purchase processing failed:", error);
return new Response("Purchase processing failed", { status: 500 });
}
}

const supportedEvents = [
"customer.subscription.created",
"customer.subscription.updated",
"customer.subscription.deleted",
];

if (!supportedEvents.includes(event.type)) {
return Response.json({ received: true });
}

try {
const eventSubscription = event.data.object as Stripe.Subscription;

// Retrieve the latest subscription state from Stripe.
const subscription = await stripeClient.subscriptions.retrieve(
eventSubscription.id,
);

// Get the user ID from subscription metadata.
let userId = subscription.metadata?.user_id;

// If metadata is missing, try the existing database record.
if (!userId) {
const { data: existing } = await supabase
.from("stripe_subscriptions")
.select("user_id")
.eq("stripe_subscription_id", subscription.id)
.maybeSingle();

userId = existing?.user_id;
}

if (!userId) {
console.error("Could not identify user for subscription:", subscription.id);
return new Response("Missing user metadata", { status: 400 });
}

const customerId =
typeof subscription.customer === "string"
? subscription.customer
: subscription.customer.id;

const priceId = subscription.items.data[0]?.price?.id ?? null;
const periodEnd = subscription.items.data[0]?.current_period_end;

const { error: saveError } = await supabase
.from("stripe_subscriptions")
.upsert({
stripe_subscription_id: subscription.id,
user_id: userId,
stripe_customer_id: customerId,
price_id: priceId,
status: subscription.status,
current_period_end: periodEnd
? new Date(periodEnd * 1000).toISOString()
: null,
updated_at: new Date().toISOString(),
});

if (saveError) throw saveError;

// Check every subscription belonging to this user.
const { data: subscriptions, error: queryError } = await supabase
.from("stripe_subscriptions")
.select("status")
.eq("user_id", userId);

if (queryError) throw queryError;

const hasActiveSubscription = (subscriptions ?? []).some(
(item) => item.status === "active" || item.status === "trialing",
);

const { error: entitlementError } = await supabase
.from("user_entitlements")
.upsert({
user_id: userId,
is_plus: hasActiveSubscription,
});

if (entitlementError) throw entitlementError;

console.log(
`FoodieFind+ updated for ${userId}: ${hasActiveSubscription ? "active" : "inactive"}`,
);

if (
event.type === "customer.subscription.created" &&
subscription.status === "trialing"
) {
await sendTikTokEvent(
"StartTrial",
userId,
`start_trial_${subscription.id}`,
{
contents: [{
content_id: priceId ?? "foodiefind_plus",
content_type: "product",
content_name: "FoodieFind+",
}],
},
);
}


return Response.json({ received: true });
} catch (error) {
console.error("Webhook processing failed:", error);
return new Response("Webhook processing failed", { status: 500 });
}
});