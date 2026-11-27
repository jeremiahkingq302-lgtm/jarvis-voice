// Lets voice Jarvis change the command center when Rayan asks.
// Registers ElevenLabs "client tools" on the talk widget; each one writes to Rayan's own
// Supabase rows (same "items" table the dashboard uses), logs it in the feed, and refreshes.
// Money rule: ledger entries Jarvis adds are always UNVERIFIED. Only Rayan's Verify click counts them.
(function () {
  var KEY = "aiempire.supabase";
  var client = null;
  var TASK_STATUS = ["current", "upcoming", "paused", "done"];
  var AREAS = ["research", "product", "marketing", "ceo", "ops"];
  var V_KINDS = ["idea", "business", "product", "campaign"];
  var STAGES = ["researching", "building", "live", "paused", "dropped"];
  var P_KINDS = ["decision", "action", "spending", "publishing"];
  var L_TYPES = ["revenue", "expense", "reinvest"];

  function now() { return new Date().toISOString(); }
  function low(s) { return String(s == null ? "" : s).trim().toLowerCase(); }
  function pick(v, list, dflt) { v = low(v); if (v === "completed" || v === "complete") v = "done"; if (v === "reinvestment") v = "reinvest"; return list.indexOf(v) >= 0 ? v : dflt; }
  function money(n) { return "$" + (Number(n) || 0).toFixed(2); }

  async function db() {
    if (!client) {
      if (!window.supabase) throw new Error("not ready");
      var cfg = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!cfg) throw new Error("not connected");
      client = window.supabase.createClient(cfg.url, cfg.key);
    }
    var s = await client.auth.getSession();
    if (!s.data || !s.data.session) throw new Error("Rayan is not logged in to the command center");
    return client;
  }
  async function rows(kind) {
    var c = await db();
    var r = await c.from("items").select("id, data, created_at").eq("kind", kind).order("created_at", { ascending: true }).limit(2000);
    if (r.error) throw r.error;
    return r.data || [];
  }
  // Find one row whose name/title matches what Rayan said. Returns {row} or {msg}.
  async function find(kind, field, query, filter) {
    var q = low(query);
    if (!q) return { msg: "Say which one (I need a name)." };
    var all = (await rows(kind)).filter(function (r) { return !filter || filter(r.data || {}); });
    var exact = all.filter(function (r) { return low((r.data || {})[field]) === q; });
    var hits = exact.length ? exact : all.filter(function (r) { return low((r.data || {})[field]).indexOf(q) >= 0; });
    if (!hits.length) {
      var words = q.split(/\s+/).filter(function (w) { return w.length > 2; });
      hits = all.filter(function (r) { var t = low((r.data || {})[field]); return words.length && words.every(function (w) { return t.indexOf(w) >= 0; }); });
    }
    if (!hits.length) return { msg: "No match for \"" + query + "\". Existing: " + (all.map(function (r) { return r.data[field]; }).join("; ") || "none") + "." };
    if (hits.length > 1) return { msg: "Several match \"" + query + "\": " + hits.map(function (r) { return r.data[field]; }).join("; ") + ". Ask Rayan which one." };
    return { row: hits[0] };
  }
  async function log(text, kind) {
    var c = await db();
    await c.from("items").insert({ kind: "feed", data: { text: "Jarvis (voice): " + text, kind: kind || "info", at: now() } });
  }
  async function insert(kind, data, logText, logKind) {
    var c = await db();
    var r = await c.from("items").insert({ kind: kind, data: data });
    if (r.error) throw r.error;
    await log(logText, logKind);
    done();
  }
  async function patch(row, changes, logText, logKind) {
    var c = await db();
    var data = Object.assign({}, row.data || {}, changes);
    var r = await c.from("items").update({ data: data }).eq("id", row.id);
    if (r.error) throw r.error;
    await log(logText, logKind);
    done();
  }
  async function remove(row, logText) {
    var c = await db();
    var r = await c.from("items").delete().eq("id", row.id);
    if (r.error) throw r.error;
    await log(logText, "info");
    done();
  }
  // Make the dashboard (and Jarvis's own view of it) refresh right away.
  function done() {
    setTimeout(function () {
      try { document.dispatchEvent(new Event("visibilitychange")); } catch (e) {}
    }, 300);
  }
  function wrap(fn) {
    return async function (p) {
      try { return await fn(p || {}); }
      catch (e) { console.error("actions.js", e); return "Failed: " + (e && e.message ? e.message : "could not save") + ". Nothing was changed."; }
    };
  }

  var tools = {
    add_task: wrap(async function (p) {
      var title = String(p.title || "").trim(); if (!title) return "Need a task title.";
      var status = pick(p.status, TASK_STATUS, "current"), area = pick(p.role, AREAS, "ceo");
      await insert("tasks", { title: title, area: area, status: status, createdAt: now(), updatedAt: now() }, "Task added: " + title, "task");
      return "Added task \"" + title + "\" as " + status + ".";
    }),
    update_task: wrap(async function (p) {
      var f = await find("tasks", "title", p.task); if (!f.row) return f.msg;
      var ch = { updatedAt: now() }, said = [];
      if (p.status) { ch.status = pick(p.status, TASK_STATUS, f.row.data.status); said.push("status " + ch.status); }
      if (p.new_title) { ch.title = String(p.new_title).trim(); said.push("renamed to \"" + ch.title + "\""); }
      if (p.role) { ch.area = pick(p.role, AREAS, f.row.data.area); said.push("role " + ch.area); }
      if (!said.length) return "Nothing to change. Give a status, new title or role.";
      var verb = ch.status === "done" ? "Completed" : ch.status === "current" ? "Started" : "Updated";
      await patch(f.row, ch, verb + ": " + f.row.data.title + (said.length ? " (" + said.join(", ") + ")" : ""), "task");
      return "Task \"" + f.row.data.title + "\" updated: " + said.join(", ") + ".";
    }),
    add_proposal: wrap(async function (p) {
      var title = String(p.title || "").trim(); if (!title) return "Need a proposal title.";
      var cost = Math.max(0, Number(p.cost) || 0);
      await insert("proposals", { title: title, kind: pick(p.kind, P_KINDS, cost > 0 ? "spending" : "decision"), cost: cost, detail: String(p.detail || "").trim(), status: "pending", createdAt: now(), decidedAt: null, by: "Jarvis" }, "Proposal raised: " + title, "decision");
      return "Proposal \"" + title + "\" is now waiting for CEO approval.";
    }),
    decide_proposal: wrap(async function (p) {
      var d = low(p.decision);
      var status = d.indexOf("approv") === 0 ? "approved" : d.indexOf("reject") === 0 ? "rejected" : (d === "pending" || d.indexOf("reopen") === 0) ? "pending" : null;
      if (!status) return "Decision must be approve, reject or reopen.";
      var f = await find("proposals", "title", p.proposal); if (!f.row) return f.msg;
      var label = status === "pending" ? "Reopened proposal" : status === "approved" ? "CEO approved" : "CEO rejected";
      await patch(f.row, { status: status, decidedAt: status === "pending" ? null : now() }, label + ": " + f.row.data.title + " (by voice)", "decision");
      return "Proposal \"" + f.row.data.title + "\" is now " + status + ".";
    }),
    add_ledger_entry: wrap(async function (p) {
      var type = pick(p.type, L_TYPES, null); if (!type) return "Type must be revenue, expense or reinvest.";
      var amount = Math.round((Number(p.amount) || 0) * 100) / 100; if (!(amount > 0)) return "Amount must be above zero.";
      var note = String(p.note || "").trim() || type;
      await insert("ledger", { type: type, amount: amount, note: note, area: pick(p.role, ["research", "product", "marketing"], null), date: now().slice(0, 10), verified: false, createdAt: now(), by: "Jarvis" },
        "Logged (unverified) " + (type === "reinvest" ? "reinvestment" : type) + " " + money(amount) + ": " + note, "money");
      return "Logged " + type + " " + money(amount) + " as UNVERIFIED. It doesn't count toward profit until Rayan presses Verify on the dashboard.";
    }),
    add_venture: wrap(async function (p) {
      var name = String(p.name || "").trim(); if (!name) return "Need a name.";
      var kind = pick(p.kind, V_KINDS, "idea"), stage = pick(p.stage, STAGES, "researching");
      await insert("ventures", { name: name, kind: kind, stage: stage, note: String(p.note || "").trim(), createdAt: now() }, "New " + kind + " tracked: " + name, "task");
      return "Added " + kind + " \"" + name + "\" (" + stage + ").";
    }),
    update_venture: wrap(async function (p) {
      var f = await find("ventures", "name", p.venture); if (!f.row) return f.msg;
      var ch = {}, said = [];
      if (p.stage) { ch.stage = pick(p.stage, STAGES, f.row.data.stage); said.push("stage " + ch.stage); }
      if (p.kind) { ch.kind = pick(p.kind, V_KINDS, f.row.data.kind); said.push("kind " + ch.kind); }
      if (p.note) { ch.note = String(p.note).trim(); said.push("note updated"); }
      if (p.new_name) { ch.name = String(p.new_name).trim(); said.push("renamed to \"" + ch.name + "\""); }
      if (!said.length) return "Nothing to change.";
      await patch(f.row, ch, "Updated " + f.row.data.name + ": " + said.join(", "), "task");
      return "\"" + f.row.data.name + "\" updated: " + said.join(", ") + ".";
    }),
    set_jarvis_status: wrap(async function (p) {
      var cur = (await rows("master")).pop();
      var base = cur ? cur.data : {};
      var ch = { updatedAt: now() }, said = [];
      ["role", "activity", "status", "objective"].forEach(function (k) { if (p[k]) { ch[k] = String(p[k]).trim(); said.push(k + " \"" + ch[k] + "\""); } });
      if (!said.length) return "Nothing to change.";
      if (cur) await patch(cur, ch, "Jarvis panel: " + said.join(", "), "info");
      else await insert("master", Object.assign({}, base, ch), "Jarvis panel: " + said.join(", "), "info");
      return "Jarvis panel updated: " + said.join(", ") + ".";
    }),
    delete_item: wrap(async function (p) {
      var map = { task: ["tasks", "title"], proposal: ["proposals", "title"], venture: ["ventures", "name"], business: ["ventures", "name"], idea: ["ventures", "name"], product: ["ventures", "name"], campaign: ["ventures", "name"] };
      var m = map[low(p.type)];
      if (!m) return "Type must be task, proposal or venture. Ledger entries can only be deleted on the dashboard.";
      var f = await find(m[0], m[1], p.name); if (!f.row) return f.msg;
      await remove(f.row, "Deleted " + low(p.type) + ": " + f.row.data[m[1]]);
      return "Deleted \"" + f.row.data[m[1]] + "\".";
    }),
    add_note_to_feed: wrap(async function (p) {
      var t = String(p.text || "").trim(); if (!t) return "Need the note text.";
      await log(t, "info"); done();
      return "Added to the activity feed.";
    })
  };

  window.__jarvisTools = tools; // for testing in the console
  function attach(el) {
    if (!el || el.__jarvisTools) return;
    el.__jarvisTools = true;
    el.addEventListener("elevenlabs-convai:call", function (ev) {
      ev.detail.config.clientTools = Object.assign({}, ev.detail.config.clientTools || {}, tools);
    });
  }
  function scan() { attach(document.querySelector("elevenlabs-convai")); }
  document.addEventListener("DOMContentLoaded", scan);
  scan();
  setTimeout(scan, 1500);
})();
