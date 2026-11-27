// Phone setup: lets a browser that is already connected hand its database connection
// to another device through a QR code, so the phone only asks for email + password.
(function () {
  var KEY = "aiempire.supabase";
  var DEFAULT_URL = "https://pezrkritsnrakjdijkfw.supabase.co";

  // 1. Import a connection passed in the link (#setup=...), then remove it from the address bar.
  try {
    var m = location.hash.match(/^#setup=([A-Za-z0-9_\-]+)/);
    if (m) {
      var json = atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
      var cfg = JSON.parse(json);
      if (cfg && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.url) && cfg.key) {
        localStorage.setItem(KEY, JSON.stringify({ url: cfg.url, key: cfg.key }));
      }
      history.replaceState(null, "", location.pathname + location.search);
    }
  } catch (e) {}

  function setupLink() {
    var cfg = null;
    try { cfg = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
    if (!cfg) return null;
    var b64 = btoa(JSON.stringify({ url: cfg.url, key: cfg.key })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return location.origin + location.pathname + "#setup=" + b64;
  }

  function showPhoneCard() {
    var link = setupLink();
    if (!link) return;
    var wrap = document.createElement("div");
    wrap.className = "gate";
    wrap.innerHTML =
      '<div class="gate-card" style="text-align:center">' +
      '<div class="brand-name">SET UP YOUR PHONE</div>' +
      '<p class="gate-note" style="margin:10px 0 14px">Point your phone camera at this code and open the link. Your phone then only asks for your email and password.</p>' +
      '<div id="qr-box" style="background:#fff;padding:12px;border-radius:10px;display:inline-block"></div>' +
      '<div style="display:flex;gap:8px;justify-content:center;margin-top:14px;flex-wrap:wrap">' +
      '<button class="btn" type="button" id="qr-copy">Copy link</button>' +
      '<button class="btn" type="button" id="qr-close" style="background:transparent">Close</button></div></div>';
    document.body.appendChild(wrap);
    var box = wrap.querySelector("#qr-box");
    if (window.QRCode) { new window.QRCode(box, { text: link, width: 220, height: 220 }); }
    else { box.textContent = "QR code didn't load. Use Copy link and open it on your phone."; box.style.color = "#000"; }
    wrap.querySelector("#qr-copy").onclick = function () {
      navigator.clipboard && navigator.clipboard.writeText(link);
      this.textContent = "Copied";
    };
    wrap.querySelector("#qr-close").onclick = function () { wrap.remove(); };
  }

  document.addEventListener("DOMContentLoaded", function () {
    // 2. Pre-fill the project URL so a new browser only needs the key.
    var u = document.getElementById("cfg-url");
    if (u && !u.value) u.value = DEFAULT_URL;
    // 3. "Set up my phone" button under the signed-in card.
    var out = document.getElementById("logout-btn");
    if (out) {
      var b = document.createElement("button");
      b.className = "ghost-btn"; b.type = "button"; b.textContent = "Set up my phone";
      b.onclick = showPhoneCard;
      out.parentNode.insertBefore(b, out);
    }
  });
})();
