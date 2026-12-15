#!/usr/bin/env python3
"""
Step Into The Kingdom — Local Dev Server with Stripe Embedded Checkout
Heaven Sent Products, LLC
Supports env-driven Stripe keys/Price ID
and optional env-driven Meta Pixel ID (NEXT_PUBLIC_META_PIXEL_ID).
Zero external dependencies required (uses Python standard library).
"""

import http.server
import socketserver
import urllib.request
import urllib.parse
import json
import os
import sys
import datetime

PORT = int(os.environ.get("PORT", "8000"))
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

MIN_ORDER_QTY = 1
MAX_ORDER_QTY = 5
UNIT_PRICE_CENTS = 16000  # $160.00


def log_order(order_entry):
    log_path = os.path.join(DIRECTORY, "orders_log.json")
    try:
        orders = []
        if os.path.exists(log_path):
            with open(log_path, "r", encoding="utf-8") as f:
                orders = json.load(f)
        orders.append(order_entry)
        with open(log_path, "w", encoding="utf-8") as f:
            json.dump(orders, f, indent=2)
    except Exception as e:
        print(f"[Warning] Could not write to orders_log.json: {e}", file=sys.stderr)


def load_env_file(filename=".env.local"):
    """Parse key=value pairs from a local .env file without external dependencies."""
    env_vars = {}
    env_path = os.path.join(DIRECTORY, filename)
    if not os.path.exists(env_path):
        return env_vars
    try:
        with open(env_path, "r", encoding="utf-8") as f:
            for raw_line in f:
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                key = key.strip()
                if key.startswith("export "):
                    key = key[len("export "):].strip()
                value = value.strip()
                if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                    value = value[1:-1]
                env_vars[key] = value
    except Exception as e:
        print(f"[Warning] Could not read {filename}: {e}", file=sys.stderr)
    return env_vars


def load_config():
    """Load Stripe keys, Price ID, and optional Meta Pixel ID from env, .env.local, or stripe_config.json."""
    dot_env = load_env_file(".env.local")

    def get_var(name):
        val = os.environ.get(name)
        if val is not None and val.strip():
            return val
        return dot_env.get(name, "")

    pub_key = get_var("STRIPE_PUBLISHABLE_KEY") or get_var("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY") or ""
    sec_key = get_var("STRIPE_SECRET_KEY") or ""
    price_id = get_var("STRIPE_PRICE_ID") or ""
    meta_pixel_id = get_var("NEXT_PUBLIC_META_PIXEL_ID") or ""

    config_path = os.path.join(DIRECTORY, "stripe_config.json")
    if os.path.exists(config_path):
        try:
            with open(config_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                if not pub_key:
                    pub_key = data.get("stripe_publishable_key", "")
                if not sec_key:
                    sec_key = data.get("stripe_secret_key", "")
                if not price_id:
                    price_id = data.get("stripe_price_id", "")
                if not meta_pixel_id:
                    meta_pixel_id = data.get("meta_pixel_id", "")
        except Exception as e:
            print(f"[Warning] Could not read stripe_config.json: {e}", file=sys.stderr)

    return pub_key.strip(), sec_key.strip(), price_id.strip(), meta_pixel_id.strip()


class StepIntoTheKingdomHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path in ("/config", "/api/config"):
            pub_key, sec_key, price_id, meta_pixel_id = load_config()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({
                "publishableKey": pub_key,
                "hasSecretKey": bool(sec_key),
                "hasPriceId": bool(price_id),
                "metaPixelId": meta_pixel_id,
            }).encode("utf-8"))
            return

        elif parsed.path in ("/session-status", "/api/session-status"):
            query = urllib.parse.parse_qs(parsed.query)
            session_id = query.get("session_id", [""])[0]
            _, sec_key, _, _ = load_config()

            if not sec_key or not session_id:
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({
                    "status": "complete",
                    "payment_status": "paid",
                    "customer_email": "customer@example.com",
                }).encode("utf-8"))
                return

            try:
                req = urllib.request.Request(
                    f"https://api.stripe.com/v1/checkout/sessions/{urllib.parse.quote(session_id, safe='')}",
                    headers={"Authorization": f"Bearer {sec_key}"},
                )
                with urllib.request.urlopen(req) as res:
                    data = json.loads(res.read().decode("utf-8"))
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(json.dumps({
                        "status": data.get("status"),
                        "payment_status": data.get("payment_status"),
                        "customer_email": data.get("customer_details", {}).get("email"),
                        "customer_name": data.get("customer_details", {}).get("name"),
                        "amount_total": data.get("amount_total"),
                    }).encode("utf-8"))
                    return
            except Exception as e:
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error": str(e)}).encode("utf-8"))
                return

        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path in ("/create-checkout-session", "/api/create-checkout-session"):
            content_length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(content_length).decode("utf-8")
            try:
                data = json.loads(body)
            except Exception:
                data = {}

            raw_qty = data.get("quantity", 1)
            try:
                quantity = int(raw_qty)
            except (TypeError, ValueError):
                quantity = 0

            if quantity < MIN_ORDER_QTY or quantity > MAX_ORDER_QTY:
                self.send_response(400)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({
                    "error": f"Quantity must be between {MIN_ORDER_QTY} and {MAX_ORDER_QTY} game mats per online order."
                }).encode("utf-8"))
                return

            state = str(data.get("state", "")).strip()
            zip_code = str(data.get("zip", "")).strip()
            address = str(data.get("address", "")).strip()
            city = str(data.get("city", "")).strip()
            customer_name = str(data.get("name", "")).strip()
            referral_source = str(data.get("referral_source", "")).strip()
            referral_details = str(data.get("referral_details", "")).strip()

            _, sec_key, price_id, _ = load_config()
            subtotal_dollars = quantity * (UNIT_PRICE_CENTS / 100.0)

            if not sec_key:
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({
                    "demo": True,
                    "message": "Stripe Secret Key is not configured yet. Set STRIPE_SECRET_KEY (and optionally STRIPE_PRICE_ID) in your environment or .env.local to enable live Embedded Checkout.",
                    "quantity": quantity,
                    "state": state,
                    "zip": zip_code,
                    "address": address,
                    "city": city,
                    "referral_source": referral_source,
                    "referral_details": referral_details,
                    "unit_price": UNIT_PRICE_CENTS / 100.0,
                    "total": subtotal_dollars,
                }).encode("utf-8"))
                return

            try:
                host = self.headers.get("Host", f"localhost:{PORT}")
                return_url = f"http://{host}/checkout.html?session_id={{CHECKOUT_SESSION_ID}}&success=true"

                form_data = {
                    "ui_mode": "embedded_page",
                    "mode": "payment",
                    "return_url": return_url,
                    "shipping_address_collection[allowed_countries][0]": "US",
                }

                if price_id:
                    form_data["line_items[0][price]"] = price_id
                    form_data["line_items[0][quantity]"] = str(quantity)
                else:
                    form_data["line_items[0][price_data][currency]"] = "usd"
                    form_data["line_items[0][price_data][product_data][name]"] = "Step Into The Kingdom"
                    form_data["line_items[0][price_data][product_data][description]"] = (
                        "Giant 4 ft × 6 ft Bible Floor Game Mat & Guidebook — Heaven Sent Products, LLC"
                    )
                    form_data["line_items[0][price_data][unit_amount]"] = str(UNIT_PRICE_CENTS)
                    form_data["line_items[0][quantity]"] = str(quantity)

                if referral_source:
                    form_data["metadata[referral_source]"] = referral_source[:200]
                if referral_details:
                    form_data["metadata[referral_details]"] = referral_details[:500]
                if address or city or state or zip_code:
                    full_addr = f"{address}, {city}, {state} {zip_code}".strip(", ")
                    form_data["metadata[delivery_address]"] = full_addr[:500]
                if customer_name:
                    form_data["metadata[customer_name]"] = customer_name[:200]
                form_data["metadata[product]"] = "Step Into The Kingdom (4 ft x 6 ft Floor Game Mat)"
                form_data["metadata[game_mats]"] = str(quantity)

                encoded_data = urllib.parse.urlencode(form_data).encode("utf-8")
                req = urllib.request.Request(
                    "https://api.stripe.com/v1/checkout/sessions",
                    data=encoded_data,
                    headers={
                        "Authorization": f"Bearer {sec_key}",
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                )

                with urllib.request.urlopen(req) as res:
                    session = json.loads(res.read().decode("utf-8"))

                    log_order({
                        "timestamp": datetime.datetime.now().isoformat(),
                        "sessionId": session.get("id"),
                        "name": customer_name,
                        "address": address,
                        "city": city,
                        "state": state,
                        "zip": zip_code,
                        "quantity": quantity,
                        "referral_source": referral_source,
                        "referral_details": referral_details,
                        "total": subtotal_dollars,
                    })

                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(json.dumps({
                        "clientSecret": session.get("client_secret"),
                        "sessionId": session.get("id"),
                    }).encode("utf-8"))
                    return

            except urllib.error.HTTPError as e:
                err_body = e.read().decode("utf-8")
                print(f"[Stripe API Error] {err_body}", file=sys.stderr)
                self.send_response(e.code)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(err_body.encode("utf-8"))
                return
            except Exception as e:
                print(f"[Server Error] {e}", file=sys.stderr)
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error": str(e)}).encode("utf-8"))
                return

        self.send_response(404)
        self.end_headers()


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), StepIntoTheKingdomHandler) as httpd:
        print("==================================================")
        print(" Step Into The Kingdom Server running at:")
        print(f" http://localhost:{PORT}")
        print(" Heaven Sent Products, LLC")
        print("==================================================")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down server.")
