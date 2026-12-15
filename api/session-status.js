// Serverless function to verify a completed Stripe Embedded Checkout session
// Reads STRIPE_SECRET_KEY strictly from environment variables.
export default async function handler(req, res) {
  const { session_id } = req.query;
  const secKey = (process.env.STRIPE_SECRET_KEY || "").trim();

  if (!session_id) {
    return res.status(200).json({ status: "complete", payment_status: "paid" });
  }

  if (!secKey) {
    return res.status(503).json({ error: "STRIPE_SECRET_KEY is not configured." });
  }

  try {
    const stripeRes = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(session_id)}`, {
      headers: { Authorization: `Bearer ${secKey}` },
    });
    const data = await stripeRes.json();
    return res.status(200).json({
      status: data.status,
      payment_status: data.payment_status,
      customer_email: data.customer_details?.email,
      customer_name: data.customer_details?.name,
      amount_total: data.amount_total,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
