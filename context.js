// Lets voice Jarvis see the command center: reads the signed-in CEO's data from Supabase
// and hands a short summary to the ElevenLabs widget as the {{dashboard}} variable.
(function () {
  var KEY = "aiempire.supabase";
  var client = null;

  function money(n) { return "$" + (Number(n) || 0).toFixed(2); }

  function summarize(rows) {
    var by = { tasks: [], proposals: [], ledger: [], ventures: [], feed: [], master: [] };
    rows.forEach(function (r) { if (by[r.kind]) by[r.kind].push(r.data || {}); });
    var rev = 0, exp = 0, reinv = 0, unver = 0;
    by.ledger.forEach(function (e) {
      if (!e.verified) { unver++; return; }
      if (e.type === "revenue") rev += Number(e.amount) || 0;
      else if (e.type === "expense") exp += Number(e.amount) || 0;
      else if (e.type === "reinvest") reinv += Number(e.amount) || 0;
    });
    var net = rev - exp - reinv;
    var m = by.master[by.master.length - 1] || {};
    var list = function (arr, f) { return arr.length ? arr.map(f).join("; ") : "none"; };
    var tasks = function (s) { return by.tasks.filter(function (t) { return t.status === s; }); };
    var feed = by.feed.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }).slice(0, 6);
    return [
      "Jarvis panel: role " + (m.role || "-") + ", activity " + (m.activity || "-") + ", status " + (m.status || "-") + ".",
      "Finances (verified only): revenue " + money(rev) + ", expenses " + money(exp) + ", reinvested " + money(reinv) + ", net profit " + money(net) + ", progress " + Math.max(0, Math.min(100, net / 10)).toFixed(1) + "% of $1,000." + (unver ? " " + unver + " unverified entries not counted." : ""),
      "Businesses/ideas/products/campaigns: " + list(by.ventures, function (v) { return v.name + " (" + v.kind + ", " + v.stage + ")"; }) + ".",
      "Current tasks: " + list(tasks("current"), function (t) { return t.title; }) + ".",
      "Upcoming tasks: " + list(tasks("upcoming"), function (t) { return t.title; }) + ".",
      "Paused tasks: " + list(tasks("paused"), function (t) { return t.title; }) + ".",
      "Completed tasks: " + list(tasks("done"), function (t) { return t.title; }) + ".",
      "Proposals waiting for CEO approval: " + list(by.proposals.filter(function (p) { return p.status === "pending"; }), function (p) { return p.title + (Number(p.cost) ? " (cost " + money(p.cost) + ")" : ""); }) + ".",
      "Recently decided: " + list(by.proposals.filter(function (p) { return p.status !== "pending"; }).slice(-4), function (p) { return p.title + " - " + p.status; }) + ".",
      "Latest activity feed: " + list(feed, function (e) { return e.text; }) + "."
    ].join("\n");
  }

  async function update() {
    try {
      if (!client) {
        if (!window.supabase) return;
        var cfg = JSON.parse(localStorage.getItem(KEY) || "null");
        if (!cfg) return;
        client = window.supabase.createClient(cfg.url, cfg.key);
      }
      var s = await client.auth.getSession();
      if (!s.data || !s.data.session) return;
      var res = await client.from("items").select("kind, data, created_at").order("created_at", { ascending: true }).limit(2000);
      if (res.error) return;
      var text = summarize(res.data || []);
      var el = document.querySelector("elevenlabs-convai");
      if (el) el.setAttribute("dynamic-variables", JSON.stringify({ dashboard: text }));
      window.__jarvisDashboard = text;
    } catch (e) { console.error("context.js", e); }
  }

  setTimeout(update, 2500);
  setInterval(update, 20000);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") update(); });
})();
