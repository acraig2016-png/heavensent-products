// Serverless function for Step Into The Kingdom — Stripe Embedded Checkout
// Reads STRIPE_SECRET_KEY and optional STRIPE_PRICE_ID from environment variables.

import {
  MIN_ORDER_QTY,
  MAX_ORDER_QTY,
  UNIT_PRICE_CENTS,
} from "./shipping-rates.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const {
    quantity = 1,
    state = "",
    zip = "",
    address = "",
    city = "",
    name = "",
    referral_source = "",
    referral_details = "",
  } = req.body || {};

  const parsedQty = Number(quantity);
  if (!Number.isFinite(parsedQty) || parsedQty < MIN_ORDER_QTY || parsedQty > MAX_ORDER_QTY) {
    return res.status(400).json({
      error: `Quantity must be between ${MIN_ORDER_QTY} and ${MAX_ORDER_QTY} game mats per online order.`,
    });
  }
  const gameQty = Math.floor(parsedQty);

  const secKey = (process.env.STRIPE_SECRET_KEY || "").trim();
  const priceId = (process.env.STRIPE_PRICE_ID || "").trim();

  if (!secKey) {
    return res.status(200).json({
      demo: true,
      message:
        "Stripe Secret Key is not configured yet. Set STRIPE_SECRET_KEY (and optionally STRIPE_PRICE_ID) in your environment variables to enable live Embedded Checkout.",
      quantity: gameQty,
    });
  }

  const host = req.headers.host || "localhost:8000";
  const protocol = host.includes("localhost") || host.startsWith("127.") ? "http" : "https";
  const returnUrl = `${protocol}://${host}/checkout.html?session_id={CHECKOUT_SESSION_ID}&success=true`;

  const params = new URLSearchParams();
  params.append("ui_mode", "embedded_page");
  params.append("mode", "payment");
  params.append("return_url", returnUrl);
  params.append("shipping_address_collection[allowed_countries][0]", "US");

  if (priceId) {
    params.append("line_items[0][price]", priceId);
    params.append("line_items[0][quantity]", String(gameQty));
  } else {
    params.append("line_items[0][price_data][currency]", "usd");
    params.append("line_items[0][price_data][product_data][name]", "Step Into The Kingdom");
    params.append(
      "line_items[0][price_data][product_data][description]",
      "Giant 4 ft × 6 ft Bible Floor Game Mat & Guidebook — Heaven Sent Products, LLC"
    );
    params.append("line_items[0][price_data][unit_amount]", String(UNIT_PRICE_CENTS));
    params.append("line_items[0][quantity]", String(gameQty));
  }

  if (referral_source) params.append("metadata[referral_source]", String(referral_source).slice(0, 200));
  if (referral_details) params.append("metadata[referral_details]", String(referral_details).slice(0, 500));
  if (address || city || state || zip) {
    const fullAddr = `${address}, ${city}, ${state} ${zip}`.replace(/^,\s*|,\s*$/g, "");
    params.append("metadata[delivery_address]", fullAddr.slice(0, 500));
  }
  if (name) params.append("metadata[customer_name]", String(name).slice(0, 200));
  params.append("metadata[product]", "Step Into The Kingdom (4 ft x 6 ft Floor Game Mat)");
  params.append("metadata[game_mats]", String(gameQty));

  try {
    const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    const session = await stripeRes.json();
    if (!stripeRes.ok) {
      return res.status(stripeRes.status).json(session);
    }

    return res.status(200).json({
      clientSecret: session.client_secret,
      sessionId: session.id,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
