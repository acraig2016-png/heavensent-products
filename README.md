# Step Into The Kingdom — Official Website

Website for **Step Into The Kingdom** (\$160), a giant **4 ft × 6 ft Bible floor game mat** by **Heaven Sent Products, LLC**, where players become the pawns and step from space to space answering Scripture questions. Inspired by Isaiah 11:6.

## Environment Variables

Configure these in Vercel Project Settings (or export them locally before running `python3 server.py`):

| Variable | Required | Description |
| --- | --- | --- |
| `STRIPE_PUBLISHABLE_KEY` | Yes (for checkout) | Stripe publishable key (`pk_live_...` or `pk_test_...`) |
| `STRIPE_SECRET_KEY` | Yes (for checkout) | Stripe secret key (`sk_live_...` or `sk_test_...`) |
| `STRIPE_PRICE_ID` | Optional | Stripe Price ID (`price_...`) for Step Into The Kingdom (\$160). If omitted, checkout falls back to inline `$160.00` `price_data`. |
| `NEXT_PUBLIC_META_PIXEL_ID` | Optional | Meta Pixel ID. If unset or empty, Meta Pixel is not loaded at all. |

## Product Image

The main product image is stored at:
```text
assets/images/step-into-the-kingdom-mat.webp
```

## Local Development

```bash
python3 server.py
```

Open [http://localhost:8000](http://localhost:8000).
