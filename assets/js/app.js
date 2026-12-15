/**
 * Step Into The Kingdom — Website & Embedded Stripe Checkout Logic
 * Heaven Sent Products, LLC
 *
 * - Giant 4 ft × 6 ft floor game mat ($160 each, quantity 1–5)
 * - Env-driven Stripe Publishable Key & optional Meta Pixel (NEXT_PUBLIC_META_PIXEL_ID)
 */

const CONFIG = {
  basePrice: 160.00,
  minQty: 1,
  maxQty: 5,
};

let activeEmbeddedCheckout = null;
let refreshModalRatesFn = null;
let runtimeConfigPromise = null;
let metaPixelLoaded = false;

document.addEventListener('DOMContentLoaded', () => {
  initMetaPixelFromConfig();
  initOrderPromptModal();
  initCheckoutPage();
});

// Load public runtime config (/config) from Vercel API or local server.py
function fetchRuntimeConfig() {
  if (!runtimeConfigPromise) {
    runtimeConfigPromise = fetch('/config')
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({}));
  }
  return runtimeConfigPromise;
}

// Dynamically initialize Meta Pixel ONLY if NEXT_PUBLIC_META_PIXEL_ID is set
async function initMetaPixelFromConfig() {
  const cfg = await fetchRuntimeConfig();
  const pixelId = String(cfg?.metaPixelId || '').trim();
  if (!pixelId || metaPixelLoaded) return;

  metaPixelLoaded = true;
  (function (f, b, e, v, n, t, s) {
    if (f.fbq) return;
    n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    t = b.createElement(e);
    t.async = true;
    t.src = v;
    s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');

  window.fbq('init', pixelId);
  window.fbq('track', 'PageView');
}

function clampQty(value) {
  const parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed)) return CONFIG.minQty;
  return Math.max(CONFIG.minQty, Math.min(CONFIG.maxQty, parsed));
}

// Order Prompt Modal (Quantity 1–5, Address & Referral)
function initOrderPromptModal() {
  const modal = document.getElementById('order-prompt-modal');
  const closeBtn = document.getElementById('close-order-modal-btn');
  const openButtons = document.querySelectorAll('.open-checkout-trigger');
  const form = document.getElementById('order-prompt-form');

  const stateSelect = document.getElementById('cust-state');
  const zipInput = document.getElementById('cust-zip');
  const submitBtn = document.getElementById('btn-proceed-to-checkout');

  const qtyInput = document.getElementById('cust-qty');
  const qtyMinusBtn = document.getElementById('qty-minus-btn');
  const qtyPlusBtn = document.getElementById('qty-plus-btn');
  const gameBoxLabel = document.getElementById('modal-game-box-label');
  const boxPriceText = document.getElementById('modal-box-price-text');

  if (qtyMinusBtn && qtyInput) {
    qtyMinusBtn.addEventListener('click', () => {
      const current = clampQty(qtyInput.value);
      if (current > CONFIG.minQty) {
        qtyInput.value = String(current - 1);
        updateLiveRate();
      }
    });
  }

  if (qtyPlusBtn && qtyInput) {
    qtyPlusBtn.addEventListener('click', () => {
      const current = clampQty(qtyInput.value);
      if (current < CONFIG.maxQty) {
        qtyInput.value = String(current + 1);
        updateLiveRate();
      }
    });
  }

  openButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openOrderModal();
    });
  });

  function updateLiveRate() {
    const qty = clampQty(qtyInput?.value);
    if (qtyInput) qtyInput.value = String(qty);

    if (qtyMinusBtn) {
      qtyMinusBtn.disabled = qty <= CONFIG.minQty;
      qtyMinusBtn.classList.toggle('opacity-40', qty <= CONFIG.minQty);
      qtyMinusBtn.classList.toggle('cursor-not-allowed', qty <= CONFIG.minQty);
    }
    if (qtyPlusBtn) {
      qtyPlusBtn.disabled = qty >= CONFIG.maxQty;
      qtyPlusBtn.classList.toggle('opacity-40', qty >= CONFIG.maxQty);
      qtyPlusBtn.classList.toggle('cursor-not-allowed', qty >= CONFIG.maxQty);
    }

    const subtotal = qty * CONFIG.basePrice;

    if (gameBoxLabel) {
      gameBoxLabel.textContent = qty === 1 ? 'Game Mat ($160 each)' : 'Game Mats ($160 each)';
    }
    if (boxPriceText) {
      boxPriceText.textContent = `${qty} × $${CONFIG.basePrice.toFixed(2)} = $${subtotal.toFixed(2)}`;
    }

    const isOnCheckoutPage = window.location.pathname.endsWith('checkout.html');
    const actionVerb = isOnCheckoutPage ? 'Apply Changes' : 'Continue to Checkout';

    if (submitBtn) {
      submitBtn.innerHTML = `<span>${actionVerb} ($${subtotal.toFixed(2)})</span> <i data-lucide="arrow-right" class="w-4 h-4"></i>`;
      if (window.lucide) window.lucide.createIcons();
    }
  }

  refreshModalRatesFn = updateLiveRate;

  if (stateSelect) stateSelect.addEventListener('change', updateLiveRate);
  if (zipInput) {
    zipInput.addEventListener('input', updateLiveRate);
    zipInput.addEventListener('change', updateLiveRate);
  }

  // Referral Radio Pill Buttons
  const referralOptions = document.querySelectorAll('.referral-option');
  referralOptions.forEach((opt) => {
    opt.addEventListener('click', () => {
      referralOptions.forEach((o) => {
        o.classList.remove('border-sky-500', 'bg-sky-50', 'text-sky-900', 'ring-2', 'ring-sky-400');
        o.classList.add('bg-slate-50', 'text-slate-700');
      });
      opt.classList.remove('bg-slate-50', 'text-slate-700');
      opt.classList.add('border-sky-500', 'bg-sky-50', 'text-sky-900', 'ring-2', 'ring-sky-400');
    });
  });

  // Handle Form Submit
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();

      const quantity = clampQty(document.getElementById('cust-qty')?.value);
      const name = document.getElementById('cust-name')?.value.trim();
      const address = document.getElementById('cust-address')?.value.trim();
      const city = document.getElementById('cust-city')?.value.trim();
      const state = stateSelect?.value.trim();
      const zip = zipInput?.value.trim();

      const selectedRadio = document.querySelector('input[name="referral-source"]:checked');
      const referralSource = selectedRadio ? selectedRadio.value : '';
      const referralDetails = document.getElementById('referral-details-input')?.value.trim() || '';

      if (!name || !address || !city || !state || !zip) {
        showToast('Please complete all required address fields.', 'error');
        return;
      }

      const orderInfo = {
        name,
        address,
        city,
        state,
        zip,
        quantity,
        referral_source: referralSource,
        referral_details: referralDetails,
      };
      sessionStorage.setItem('sitk_order_info', JSON.stringify(orderInfo));

      if (window.location.pathname.endsWith('checkout.html')) {
        closeOrderModal();
        updateCheckoutWithAddress(orderInfo);
      } else {
        const orderSubtotal = Number((quantity * CONFIG.basePrice).toFixed(2));
        if (metaPixelLoaded && typeof window.fbq === 'function') {
          window.fbq('track', 'InitiateCheckout');
          window.fbq('track', 'AddToCart', { value: orderSubtotal, currency: 'USD' });
        }

        const query = new URLSearchParams({
          state,
          zip,
          qty: String(quantity),
        });
        const checkoutUrl = `checkout.html?${query.toString()}`;
        if (metaPixelLoaded && typeof window.fbq === 'function') {
          setTimeout(() => {
            window.location.href = checkoutUrl;
          }, 150);
        } else {
          window.location.href = checkoutUrl;
        }
      }
    });
  }

  if (closeBtn) closeBtn.addEventListener('click', closeOrderModal);

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeOrderModal();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeOrderModal();
  });
}

function openOrderModal() {
  const modal = document.getElementById('order-prompt-modal');
  if (!modal) return;

  modal.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  if (window.lucide) window.lucide.createIcons();

  const qtyEl = document.getElementById('cust-qty');
  let savedInfo = null;
  try {
    const saved = sessionStorage.getItem('sitk_order_info');
    if (saved) savedInfo = JSON.parse(saved);
  } catch (e) {}

  if (savedInfo) {
    if (savedInfo.name && document.getElementById('cust-name')) document.getElementById('cust-name').value = savedInfo.name;
    if (savedInfo.address && document.getElementById('cust-address')) document.getElementById('cust-address').value = savedInfo.address;
    if (savedInfo.city && document.getElementById('cust-city')) document.getElementById('cust-city').value = savedInfo.city;
    if (savedInfo.state && document.getElementById('cust-state')) document.getElementById('cust-state').value = savedInfo.state;
    if (savedInfo.zip && document.getElementById('cust-zip')) document.getElementById('cust-zip').value = savedInfo.zip;
    if (savedInfo.referral_details && document.getElementById('referral-details-input')) {
      document.getElementById('referral-details-input').value = savedInfo.referral_details;
    }
    if (savedInfo.referral_source) {
      const radio = document.querySelector(`input[name="referral-source"][value="${savedInfo.referral_source}"]`);
      if (radio) {
        radio.checked = true;
        radio.closest('.referral-option')?.classList.add('border-sky-500', 'bg-sky-50', 'text-sky-900', 'ring-2', 'ring-sky-400');
      }
    }
    if (qtyEl) qtyEl.value = String(clampQty(savedInfo.quantity));
  } else if (qtyEl) {
    qtyEl.value = String(CONFIG.minQty);
  }

  if (typeof refreshModalRatesFn === 'function') {
    refreshModalRatesFn();
  }

  const zipInput = document.getElementById('cust-zip');
  if (zipInput) zipInput.focus();
}

function closeOrderModal() {
  const modal = document.getElementById('order-prompt-modal');
  if (modal) {
    modal.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
  }
}

// Dedicated Checkout Page Handler (checkout.html)
async function initCheckoutPage() {
  const checkoutContainer = document.getElementById('stripe-embedded-checkout');
  if (!checkoutContainer) return;

  const changeAddressBtn = document.getElementById('btn-change-address');
  if (changeAddressBtn) {
    changeAddressBtn.addEventListener('click', openOrderModal);
  }

  const urlParams = new URLSearchParams(window.location.search);
  const sessionId = urlParams.get('session_id');
  const success = urlParams.get('success');

  if (sessionId || success === 'true') {
    handleCheckoutSuccess(sessionId);
    return;
  }

  let orderInfo = null;
  try {
    const saved = sessionStorage.getItem('sitk_order_info');
    if (saved) orderInfo = JSON.parse(saved);
  } catch (e) {}

  if (!orderInfo) {
    const state = urlParams.get('state');
    const zip = urlParams.get('zip');
    const qtyParam = clampQty(urlParams.get('qty') || '1');

    if (state || zip) {
      orderInfo = {
        name: 'Customer',
        address: '',
        city: '',
        state: state || 'TX',
        zip: zip || '',
        quantity: qtyParam,
        referral_source: 'Online',
        referral_details: '',
      };
    }
  }

  if (!orderInfo || !orderInfo.state) {
    openOrderModal();
    return;
  }

  orderInfo.quantity = clampQty(orderInfo.quantity);
  updateCheckoutWithAddress(orderInfo);
}

// Mount/Re-mount Stripe Embedded Checkout
async function updateCheckoutWithAddress(orderInfo) {
  const summaryState = document.getElementById('summary-destination-state');
  const summaryAddress = document.getElementById('summary-address-line');
  const summaryReferralTag = document.getElementById('summary-referral-tag');
  const summaryReferralSource = document.getElementById('summary-referral-source');
  const summaryQuantityBadge = document.getElementById('summary-quantity-badge');
  const summaryTotalRate = document.getElementById('summary-total-rate');

  const loadingEl = document.getElementById('stripe-loading');
  const container = document.getElementById('stripe-embedded-checkout');

  const qty = clampQty(orderInfo.quantity);
  const subtotal = qty * CONFIG.basePrice;

  if (summaryState) {
    summaryState.textContent = `${orderInfo.city ? orderInfo.city + ', ' : ''}${orderInfo.state} ${orderInfo.zip}`.trim();
  }
  if (summaryQuantityBadge) {
    summaryQuantityBadge.textContent = `${qty} Mat${qty > 1 ? 's' : ''} ($${subtotal.toFixed(2)})`;
  }
  if (summaryTotalRate) {
    summaryTotalRate.textContent = `Total: $${subtotal.toFixed(2)}`;
  }
  if (summaryAddress) {
    const addrPrefix = orderInfo.address ? `Shipping to: ${orderInfo.address}. ` : '';
    summaryAddress.textContent = `${addrPrefix}${qty} × Step Into The Kingdom 4 ft × 6 ft Game Mat.`;
  }
  if (summaryReferralTag && summaryReferralSource) {
    if (orderInfo.referral_source) {
      summaryReferralSource.textContent = orderInfo.referral_source;
      summaryReferralTag.classList.remove('hidden');
    } else {
      summaryReferralTag.classList.add('hidden');
    }
  }

  if (loadingEl) loadingEl.classList.remove('hidden');
  if (container) container.innerHTML = '';

  if (activeEmbeddedCheckout && typeof activeEmbeddedCheckout.destroy === 'function') {
    try {
      activeEmbeddedCheckout.destroy();
    } catch (e) {
      console.warn('Error destroying prior checkout:', e);
    }
    activeEmbeddedCheckout = null;
  }

  try {
    const configData = await fetchRuntimeConfig();
    const pubKey = String(configData?.publishableKey || '').trim();

    const res = await fetch('/create-checkout-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quantity: qty,
        state: orderInfo.state,
        zip: orderInfo.zip,
        address: orderInfo.address,
        city: orderInfo.city,
        name: orderInfo.name,
        referral_source: orderInfo.referral_source,
        referral_details: orderInfo.referral_details,
      }),
    });

    const data = await res.json();
    if (loadingEl) loadingEl.classList.add('hidden');

    if (data.clientSecret && pubKey && window.Stripe) {
      const stripe = window.Stripe(pubKey);
      const checkout = await stripe.initEmbeddedCheckout({
        clientSecret: data.clientSecret,
      });
      checkout.mount('#stripe-embedded-checkout');
      activeEmbeddedCheckout = checkout;
    } else {
      container.innerHTML = `
        <div class="p-6 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-center space-y-2">
          <p class="font-bold text-sm">Stripe Checkout Ready for Environment Keys</p>
          <p class="text-xs text-amber-800">${data.message || data.error || 'Set STRIPE_PUBLISHABLE_KEY, STRIPE_SECRET_KEY, and optionally STRIPE_PRICE_ID in your environment variables to load live Stripe Embedded Checkout.'}</p>
        </div>
      `;
    }
  } catch (err) {
    if (loadingEl) loadingEl.classList.add('hidden');
    console.error('Checkout mount error:', err);
    if (container) {
      container.innerHTML = `
        <div class="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-rose-900 text-center space-y-3">
          <p class="font-bold">Unable to load checkout</p>
          <p class="text-xs text-rose-700">${err.message || 'Server connection error'}</p>
          <button onclick="updateCheckoutWithAddress(JSON.parse(sessionStorage.getItem('sitk_order_info')))" class="px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700">
            Retry
          </button>
        </div>
      `;
    }
  }
}

// Handle Order Confirmation / Receipt View
async function handleCheckoutSuccess(sessionId) {
  const checkoutView = document.getElementById('checkout-view');
  const receiptView = document.getElementById('receipt-view');

  if (checkoutView) checkoutView.classList.add('hidden');
  if (receiptView) receiptView.classList.remove('hidden');

  const orderId = 'SITK-' + Math.floor(100000 + Math.random() * 900000);

  let customerName = 'Valued Customer';
  let customerEmail = 'customer@example.com';
  let orderTotal = 160.00;
  let totalAmount = '$160.00';
  let deliveryAddress = 'USA Delivery';
  let itemsText = '1 × Step Into The Kingdom (4 ft × 6 ft Floor Game Mat)';

  try {
    const saved = sessionStorage.getItem('sitk_order_info');
    if (saved) {
      const info = JSON.parse(saved);
      if (info.name) customerName = info.name;
      if (info.address) deliveryAddress = `${info.address}, ${info.city}, ${info.state} ${info.zip}`;

      const qty = clampQty(info.quantity);
      itemsText = `${qty} × Step Into The Kingdom (4 ft × 6 ft Floor Game Mat)`;

      orderTotal = Number((qty * CONFIG.basePrice).toFixed(2));
      totalAmount = `$${orderTotal.toFixed(2)}`;

      if (info.referral_source) {
        const refRow = document.getElementById('receipt-referral-row');
        const refText = document.getElementById('receipt-referral');
        if (refRow && refText) {
          refText.textContent = `${info.referral_source}${info.referral_details ? ' (' + info.referral_details + ')' : ''}`;
          refRow.classList.remove('hidden');
        }
      }
    }
  } catch (e) {}

  const urlParams = new URLSearchParams(window.location.search);
  let paymentConfirmed = !sessionId && urlParams.get('success') === 'true';

  if (sessionId) {
    try {
      const res = await fetch(`/session-status?session_id=${encodeURIComponent(sessionId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.customer_name) customerName = data.customer_name;
        if (data.customer_email) customerEmail = data.customer_email;
        if (typeof data.amount_total === 'number') {
          orderTotal = Number((data.amount_total / 100).toFixed(2));
          totalAmount = `$${orderTotal.toFixed(2)}`;
        }
        if (data.payment_status === 'paid' || data.status === 'complete') {
          paymentConfirmed = true;
        }
      }
    } catch (e) {
      console.warn('Could not verify session status:', e);
    }
  }

  // Ensure config check has finished before checking Meta Pixel
  await initMetaPixelFromConfig();

  if (paymentConfirmed && metaPixelLoaded && typeof window.fbq === 'function') {
    const purchaseKey = sessionId ? `sitk_pixel_purchase_${sessionId}` : 'sitk_pixel_purchase_success';
    let alreadyTracked = false;
    try {
      alreadyTracked = sessionId
        ? localStorage.getItem(purchaseKey) === '1' || sessionStorage.getItem(purchaseKey) === '1'
        : sessionStorage.getItem(purchaseKey) === '1';
    } catch (e) {}

    if (!alreadyTracked) {
      window.fbq('track', 'Purchase', { value: orderTotal, currency: 'USD' });
      try {
        sessionStorage.setItem(purchaseKey, '1');
        if (sessionId) localStorage.setItem(purchaseKey, '1');
      } catch (e) {}
    }
  }

  const elOrderId = document.getElementById('receipt-order-id');
  const elName = document.getElementById('receipt-customer-name');
  const elEmail = document.getElementById('receipt-customer-email');
  const elTotal = document.getElementById('receipt-total');
  const elAddress = document.getElementById('receipt-address');
  const elItemsRow = document.getElementById('receipt-items-row');
  const elItems = document.getElementById('receipt-items');

  if (elOrderId) elOrderId.textContent = orderId;
  if (elName) elName.textContent = customerName;
  if (elEmail) elEmail.textContent = customerEmail;
  if (elTotal) elTotal.textContent = totalAmount;
  if (elAddress) elAddress.textContent = deliveryAddress;
  if (elItemsRow && elItems && itemsText) {
    elItems.textContent = itemsText;
    elItemsRow.classList.remove('hidden');
  }

  showToast('Order confirmed! Thank you for ordering Step Into The Kingdom.', 'success');

  if (window.lucide) window.lucide.createIcons();
}

// Toast Notification Helper
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `fixed bottom-5 right-5 z-50 px-5 py-3 rounded-xl shadow-2xl text-sm font-semibold transition-all transform duration-300 ${
    type === 'error' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
  }`;
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}
