/* AvitPrint enhancements. Shared by the home page and every product page.
   Loaded with defer, after the page scripts, so it can wrap them safely.
   It adds no payment and no online account. Checkout stays an order request. */
(function () {
  "use strict";
  var CART_KEY = "avitprint.cart.v1";
  var RECENT_KEY = "avitprint.recent.v1";
  var WISH_KEY = "avitprint.wishlist.v1";
  var NOTES_KEY = "avitprint.designNotes.v1";
  var WA_NUMBER = "2348138370852";

  function storeGet(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function storeSet(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  function hasShop() {
    return typeof PRODUCTS !== "undefined" && typeof productById === "function";
  }

  /* ---------- Accessibility basics that need the DOM ---------- */
  function accessibilityBasics() {
    if (!document.querySelector(".skip-link")) {
      var main = document.querySelector("main");
      if (main) {
        if (!main.id) main.id = "main";
        var skip = document.createElement("a");
        skip.className = "skip-link";
        skip.href = "#" + main.id;
        skip.textContent = "Skip to content";
        document.body.insertBefore(skip, document.body.firstChild);
      }
    }
    var labels = {
      sortSel: "Sort products", priceFilter: "Maximum price",
      daysFilter: "Ready within", priceRange: "Maximum price range",
      qProduct: "Quote product", qQtyNum: "Quote quantity",
      qState: "Delivery state", qTurn: "Turnaround",
      coName: "Your name", coPhone: "Your phone number",
      coEmail: "Your email address", coState: "Delivery state",
      coAddress: "Delivery address"
    };
    Object.keys(labels).forEach(function (id) {
      var el = document.getElementById(id);
      if (el && !el.getAttribute("aria-label")) el.setAttribute("aria-label", labels[id]);
    });
    var showing = document.getElementById("showingText");
    if (showing) showing.setAttribute("aria-live", "polite");
    var toastEl = document.getElementById("toast");
    if (toastEl) { toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite"); }
    /* Honest account wording. The account is saved on this device only. */
    var authHead = document.querySelector("#authSheet .big-head p");
    if (authHead) authHead.textContent = "Saved on this device only. It is not an online account yet.";
    /* Contact and About links in the footer, next to the other company links. */
    var cols = document.querySelectorAll("footer .cols > div");
    if (cols.length >= 3 && !document.querySelector('footer a[href="contact.html"]')) {
      var contact = document.createElement("a");
      contact.href = "contact.html";
      contact.textContent = "Contact us";
      cols[2].appendChild(contact);
      var about = document.createElement("a");
      about.href = "about.html";
      about.textContent = "About AvitPrint";
      cols[2].appendChild(about);
    }
  }

  /* ---------- Lazy images and missing alt text ---------- */
  function polishImages(root) {
    var imgs = (root || document).querySelectorAll ? (root || document).querySelectorAll("img") : [];
    imgs.forEach(function (img) {
      if (!img.getAttribute("alt")) {
        var card = img.closest ? img.closest("article, .rcard, .rel-card, .recent-chip") : null;
        var name = card ? (card.querySelector("h3, .rname, span") || {}).textContent : "";
        img.setAttribute("alt", name ? name.trim() + " printing in Lagos, Nigeria, by AvitPrint" : "AvitPrint product photo");
      }
      var inHeader = img.closest && img.closest("header, .hero");
      var inModal = img.closest && img.closest("#modalVisual, #lightbox");
      if (!inHeader && !inModal && !img.getAttribute("loading")) {
        img.setAttribute("loading", "lazy");
        img.setAttribute("decoding", "async");
        img.setAttribute("fetchpriority", "low");
      }
    });
  }
  function watchImages() {
    polishImages(document);
    if (!window.MutationObserver) return;
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(function () { pending = false; polishImages(document); });
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (!hasShop()) { accessibilityBasics(); watchImages(); return; }

  /* ---------- Price alignment ----------
     The shop grid shows From basePriceFor(p). The quote dropdown used
     p.price, so three products disagreed with the grid:
     Corporate Button-down Shirt, Luxury Gift Boxes and Photo Book.
     Use the same base price everywhere. No new price is invented. */
  var originalUnitPrice = window.unitPrice;
  window.unitPrice = function (p) {
    if (!p || !p.minQty) return originalUnitPrice ? originalUnitPrice(p) : 0;
    return basePriceFor(p) / p.minQty;
  };
  window.fromText = function (p) {
    return p.quote ? "Price on quote" : (p.perOrder ? "From " + fmt2(p.price) + " per order" : "From " + fmt2(basePriceFor(p)));
  };
  window.priceText = function (p) {
    return p.quote ? "Price on quote" : (p.perOrder ? fmt2(p.price) + " per order" : fmt2(basePriceFor(p)));
  };
  function refreshQuoteDropdown() {
    var sel = document.getElementById("qProduct");
    if (!sel) return;
    var current = sel.value;
    sel.innerHTML = PRODUCTS.filter(function (p) { return !p.quote && !p.perOrder; }).map(function (p) {
      return '<option value="' + p.id + '">' + p.name + " · From " + fmt2(basePriceFor(p)) + "</option>";
    }).join("");
    if (current) sel.value = current;
    if (typeof updateQuoteLab === "function" && sel.value) updateQuoteLab();
  }

  /* ---------- Search with common misspellings ---------- */
  var TYPO = {
    bussiness: "business", busines: "business", bizness: "business",
    flyer: "flyers", fliers: "flyers", flier: "flyers",
    tshirt: "t-shirts", tshrit: "t-shirts", tshirts: "t-shirts", tee: "t-shirts",
    baner: "banner", banners: "banner", rollup: "roll-up",
    calender: "calendar", calendars: "calendar",
    muggs: "mugs", stiker: "stickers", stickerss: "stickers",
    broshure: "brochures", brochure: "brochures",
    invitiation: "invitations", invitation: "invitations",
    notebook: "jotters", notebooks: "jotters", jotter: "jotters",
    cap: "caps", hat: "caps", bagg: "bags", tote: "bags",
    card: "cards", poster: "posters", sticker: "stickers",
    label: "labels", box: "boxes", shirt: "shirts",
    hoodie: "hoodies", polo: "polo", apron: "apron",
    letterhead: "letterheads", envelope: "envelopes",
    calendar: "calendar", diary: "notepads", pen: "pens",
    flask: "water bottle", bottle: "water bottle",
    wedding: "wedding", funeral: "funeral", burial: "burial"
  };
  function normWord(w) {
    w = w.toLowerCase().replace(/[^a-z0-9-]/g, "");
    return TYPO[w] || w;
  }
  function editDistance(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 99;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i];
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }
  function productWords(p) {
    var cats = (p.cats || []).map(function (c) { return CATNAME[c] || c; }).join(" ");
    return (p.name + " " + p.desc + " " + cats + " " + p.id.replace(/-/g, " "))
      .toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean);
  }
  function matchesQuery(p, query) {
    var tokens = query.toLowerCase().split(/\s+/).filter(Boolean).map(normWord);
    var words = productWords(p);
    var hay = words.join(" ");
    return tokens.every(function (token) {
      var parts = token.split("-").filter(Boolean);
      return parts.every(function (part) {
        if (hay.indexOf(part) !== -1) return true;
        if (part.length < 5) return false;
        var limit = part.length >= 8 ? 2 : 1;
        return words.some(function (w) { return editDistance(part, w) <= limit; });
      });
    });
  }
  window.filtered = function () {
    var list = PRODUCTS.filter(function (p) {
      if (state.cat !== "all" && p.cats.indexOf(state.cat) === -1) return false;
      if (!p.quote && basePriceFor(p) > state.maxPrice) return false;
      if (state.rushOnly && !p.rush) return false;
      if (state.maxDays && p.days > state.maxDays) return false;
      if (state.wishOnly && !wishlist[p.id]) return false;
      if (state.q && !matchesQuery(p, state.q)) return false;
      return true;
    });
    function byName(a, b) { return a.name.localeCompare(b.name); }
    if (state.sort === "low") list.sort(function (a, b) {
      if (!!a.quote !== !!b.quote) return a.quote ? 1 : -1;
      return (basePriceFor(a) - basePriceFor(b)) || byName(a, b);
    });
    if (state.sort === "high") list.sort(function (a, b) {
      if (!!a.quote !== !!b.quote) return a.quote ? 1 : -1;
      return (basePriceFor(b) - basePriceFor(a)) || byName(a, b);
    });
    if (state.sort === "name") list.sort(byName);
    if (state.sort === "fast") list.sort(function (a, b) {
      return (a.days - b.days) || (basePriceFor(a) - basePriceFor(b)) || byName(a, b);
    });
    return list;
  };

  /* ---------- Cart, wishlist and recently viewed survive reload ---------- */
  function cleanCartItem(it) {
    if (!it || !productById(it.pid)) return null;
    var qty = parseInt(it.qty, 10);
    if (!qty || qty < 1) return null;
    var item = {
      pid: it.pid, name: String(it.name || productById(it.pid).name),
      glyph: it.glyph || "", color: it.color || "", qty: qty,
      unit: String(it.unit || ""), unitPrice: Number(it.unitPrice) || 0,
      unitBase: Number(it.unitBase) || undefined,
      opts: String(it.opts || ""), delivery: String(it.delivery || ""),
      total: Number(it.total) || 0, fileName: String(it.fileName || ""),
      note: String(it.note || ""), design: null
    };
    if (it.design && it.design.summary) {
      item.design = { summary: String(it.design.summary) };
      if (it.design.preview && String(it.design.preview).length < 200000) {
        item.design.preview = String(it.design.preview);
      }
    }
    return item;
  }
  function saveCart() {
    var items = cart.map(cleanCartItem).filter(Boolean);
    if (!storeSet(CART_KEY, items)) {
      items.forEach(function (it) { if (it.design) delete it.design.preview; });
      storeSet(CART_KEY, items);
    }
  }
  function saveWish() { storeSet(WISH_KEY, wishlist); }
  function saveRecent() { storeSet(RECENT_KEY, recentIds.slice(0, 6)); }

  var originalUpdateCounts = window.updateCounts;
  window.updateCounts = function () {
    if (originalUpdateCounts) originalUpdateCounts();
    saveCart(); saveWish();
  };
  var originalRenderCart = window.renderCart;
  window.renderCart = function () {
    if (originalRenderCart) originalRenderCart();
    saveCart();
    honestCheckout();
    accessibilityBasics();
    polishImages(document);
  };
  var originalPushRecent = window.pushRecent;
  window.pushRecent = function (id) {
    if (originalPushRecent) originalPushRecent(id);
    saveRecent();
    polishImages(document);
  };
  var originalRenderGrid = window.renderGrid;
  window.renderGrid = function () {
    if (originalRenderGrid) originalRenderGrid();
    polishImages(document);
  };

  function restoreSaved() {
    var savedCart = storeGet(CART_KEY, []);
    if (Array.isArray(savedCart) && savedCart.length && !cart.length) {
      cart = savedCart.map(cleanCartItem).filter(Boolean).slice(0, 50);
    }
    var savedWish = storeGet(WISH_KEY, {});
    if (savedWish && typeof savedWish === "object") {
      Object.keys(savedWish).forEach(function (id) { if (productById(id)) wishlist[id] = true; });
    }
    var savedRecent = storeGet(RECENT_KEY, []);
    if (Array.isArray(savedRecent)) {
      var merged = recentIds.slice();
      savedRecent.forEach(function (id) {
        if (productById(id) && merged.indexOf(id) === -1) merged.push(id);
      });
      recentIds = merged.slice(0, 6);
      if (recentIds.length && originalPushRecent) {
        var first = recentIds[0];
        recentIds = recentIds.slice(1);
        originalPushRecent(first);
        saveRecent();
      }
    }
    if (originalUpdateCounts) originalUpdateCounts();
    if (originalRenderGrid) originalRenderGrid();
  }

  /* ---------- Saved design notes, per product, on this device ---------- */
  function notes() { return storeGet(NOTES_KEY, {}); }
  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "orderNote" && typeof activeProduct !== "undefined" && activeProduct) {
      var all = notes();
      if (e.target.value.trim()) all[activeProduct.id] = e.target.value;
      else delete all[activeProduct.id];
      storeSet(NOTES_KEY, all);
    }
  });
  var originalRenderModalForm = window.renderModalForm;
  if (originalRenderModalForm) {
    window.renderModalForm = function () {
      originalRenderModalForm();
      var noteEl = document.getElementById("orderNote");
      if (noteEl && typeof activeProduct !== "undefined" && activeProduct) {
        var saved = notes()[activeProduct.id];
        if (saved && !noteEl.value) {
          noteEl.value = saved;
          if (typeof activeNote !== "undefined") activeNote = saved;
        }
        if (!noteEl.parentNode.querySelector(".saved-note-hint")) {
          var hint = document.createElement("div");
          hint.className = "saved-note-hint";
          hint.textContent = "Your note is saved on this device for next time.";
          noteEl.parentNode.appendChild(hint);
        }
      }
      polishImages(document);
    };
  }

  /* ---------- Honest checkout wording ---------- */
  function honestCheckout() {
    var wa = document.getElementById("waCheckout");
    if (wa) wa.textContent = "Send order request on WhatsApp";
    var em = document.getElementById("emailCheckout");
    if (em) em.textContent = "Send order request by email";
    var payBtn = document.getElementById("paystackPay");
    if (payBtn && payBtn.textContent.indexOf("Send order request") === -1) {
      payBtn.textContent = "Send order request";
    }
  }

  /* ---------- Full WhatsApp order message ---------- */
  function itemLines(it, index) {
    var lines = [(index + 1) + ". " + it.name];
    lines.push("Quantity: " + Number(it.qty).toLocaleString() + " " + it.unit);
    if (it.opts) lines.push("Options: " + it.opts);
    if (it.delivery) lines.push("Delivery: " + it.delivery);
    if (isQuoteId(it.pid)) lines.push("Price: on quote, confirmed with my free proof");
    else {
      lines.push("Price each, estimation: " + fmt2(it.unitPrice));
      lines.push("Line total, estimation: " + fmt(it.total));
    }
    if (it.fileName) lines.push("Design file: " + it.fileName + ". I will send the file here.");
    if (it.design && it.design.summary) lines.push("Saved design: " + it.design.summary);
    if (it.note) lines.push("Note: " + it.note);
    return lines;
  }
  window.orderText = function (tot) {
    var lines = ["Hello AvitPrint, I would like to send an order request.", ""];
    if (checkoutInfo.name) lines.push("Name: " + checkoutInfo.name);
    if (checkoutInfo.phone) lines.push("Phone: " + checkoutInfo.phone);
    if (checkoutInfo.email) lines.push("Email: " + checkoutInfo.email);
    if (checkoutInfo.state) lines.push("Delivery state: " + checkoutInfo.state);
    if (checkoutInfo.address) lines.push("Delivery address: " + checkoutInfo.address);
    if (lines.length > 2) lines.push("");
    cart.forEach(function (it, i) { lines = lines.concat(itemLines(it, i)); lines.push(""); });
    lines.push("Subtotal, estimation: " + fmt(cartSubtotal()));
    lines.push("Delivery, estimation: " + fmt(cartDelivery()));
    lines.push("Total estimation: " + fmt(tot));
    lines.push("");
    lines.push("This is an order request. No payment yet.");
    lines.push("Please send my free digital proof and confirm the final price. Thank you.");
    return lines.join("\n");
  };
  /* Product page WhatsApp button and quote WhatsApp button build their own
     short message. Replace both with the full configuration. */
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("#barWa, #qWhats") : null;
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    var txt;
    if (t.id === "barWa" && typeof activeProduct !== "undefined" && activeProduct) {
      var tt = modalTotals();
      var item = {
        pid: activeProduct.id, name: activeProduct.name, qty: tt.qty,
        unit: activeProduct.unit, opts: optionsSummary(), delivery: tt.d.label,
        unitPrice: tt.up, total: tt.sub,
        fileName: typeof activeFileName !== "undefined" ? activeFileName : "",
        note: typeof activeNote !== "undefined" ? activeNote : "",
        design: typeof activeSavedDesign !== "undefined" ? activeSavedDesign : null
      };
      var lines = ["Hello AvitPrint, I would like to send an order request.", ""]
        .concat(itemLines(item, 0));
      lines.push("");
      if (!activeProduct.quote) {
        lines.push("Delivery fee, estimation: " + (tt.fee ? fmt(tt.fee) : "Free"));
        lines.push("Total estimation: " + fmt(tt.total));
        lines.push("");
      }
      lines.push("This is an order request. No payment yet.");
      lines.push("Please send my free digital proof and confirm the final price. Thank you.");
      txt = lines.join("\n");
    } else if (t.id === "qWhats" && typeof quoteLabData === "function") {
      var d = quoteLabData();
      txt = [
        "Hello AvitPrint, I used your instant quote and I would like to send an order request.",
        "",
        "Product: " + d.p.name,
        "Quantity: " + d.qty.toLocaleString() + " " + d.p.unit,
        "Turnaround: " + (document.getElementById("qTurn").value === "rush" ? "Express rush" : "Standard"),
        "Price each, estimation: " + fmt2(d.up),
        "Subtotal, estimation: " + fmt(d.sub),
        "Delivery to " + document.getElementById("qState").value + ", estimation: " + (d.fee ? fmt(d.fee) : "Free"),
        "Total estimation: " + fmt(d.total),
        "Ready date, estimation: " + d.date,
        "",
        "This is an order request. No payment yet.",
        "Please send my free digital proof and confirm the final price. Thank you."
      ].join("\n");
    }
    if (txt) window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(txt), "_blank");
  }, true);

  accessibilityBasics();
  refreshQuoteDropdown();
  restoreSaved();
  watchImages();
})();
