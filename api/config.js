// Serverless function to provide Stripe Publishable Key and optional Meta Pixel ID
// Reads strictly from environment variables (never hardcoded).
export default function handler(req, res) {
  const publishableKey = (
    process.env.STRIPE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
    ""
  ).trim();

  const metaPixelId = (process.env.NEXT_PUBLIC_META_PIXEL_ID || "").trim();

  res.status(200).json({
    publishableKey,
    hasSecretKey: Boolean((process.env.STRIPE_SECRET_KEY || "").trim()),
    hasPriceId: Boolean((process.env.STRIPE_PRICE_ID || "").trim()),
    metaPixelId,
  });
}
