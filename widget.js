// Life Dashboard widget for the free Scriptable app.
// Run it once in Scriptable to sign in, then add a Scriptable widget and pick this script.
// Your password is never saved: only a sign-in token, in the iPhone's Keychain. It only reads your data.
const URL_ = "https://fjyhtpsyozsxgzgblefu.supabase.co";
const KEY = "sb_publishable_jq6Hw4nUNxgN3hfTJrqRtw_7rzP7uvM";
const PAGE = "https://patjbl.github.io/life-dashboard/";
const K = "life-dashboard-";
const PRI = ["#7b838b", "#3ecf6e", "#ffa733", "#ff5a4d"];

const pad = n => String(n).padStart(2, "0");
const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());

function summary(S, now) {
  const today = iso(now), dow = now.getDay();
  const n = (h, d) => (((S.log || {})[d] || {})[h.id] || {}).n || 0;
  const week = h => { let c = 0; for (let i = 0; i < 7; i++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((dow + 6) % 7) + i); if (n(h, iso(d))) c++; } return c; };
  const color = h => (S.stats.find(s => s.id === h.stats[0]) || {}).color || "#338ced";
  const live = S.habits.filter(h => !h.gone);
  const daily = live.filter(h => h.type !== "week" && h.days.includes(dow));
  const weekly = live.filter(h => h.type === "week");
  const left = daily.filter(h => n(h, today) < h.times).map(h => ({ name: h.name, note: h.times > 1 ? n(h, today) + "/" + h.times : "", color: color(h) }))
    .concat(weekly.filter(h => !n(h, today) && week(h) < h.times).map(h => ({ name: h.name, note: week(h) + "/" + h.times + " this week", color: color(h) })));
  const tasks = S.tasks.filter(t => !t.done)
    .sort((a, b) => b.pri - a.pri || (a.due || "9999").localeCompare(b.due || "9999"))
    .map(t => ({ text: t.text, color: PRI[t.pri], due: !t.due ? "" : t.due < today ? "Late" : t.due === today ? "Today" : Number(t.due.slice(8)) + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(t.due.slice(5, 7)) - 1], late: !!t.due && t.due < today }));
  return { left, tasks };
}

async function call(path, method, headers, body) {
  const r = new Request(URL_ + path);
  r.method = method; r.timeoutInterval = 15;
  r.headers = Object.assign({ apikey: KEY, "Content-Type": "application/json" }, headers);
  if (body) r.body = JSON.stringify(body);
  const j = await r.loadJSON();
  return { status: r.response.statusCode, j };
}
const keep = j => Keychain.set(K + "login", JSON.stringify({ a: j.access_token, r: j.refresh_token, exp: Date.now() + (j.expires_in - 90) * 1000 }));

async function signIn(note) {
  const a = new Alert();
  a.title = "Sign in"; a.message = note || "Use your Life Dashboard login.";
  a.addTextField("Email", ""); a.addSecureTextField("Password", "");
  a.addAction("Sign in"); a.addCancelAction("Cancel");
  if (await a.presentAlert() !== 0) return false;
  const { status, j } = await call("/auth/v1/token?grant_type=password", "POST", {}, { email: a.textFieldValue(0).trim(), password: a.textFieldValue(1) });
  if (status !== 200) return signIn("That email or password is not right.");
  keep(j); return true;
}

// Returns { data, note }. With no signal it shows the last thing it saw.
async function getData() {
  if (!Keychain.contains(K + "login")) return { note: "Open Scriptable and run this script to sign in." };
  try {
    let s = JSON.parse(Keychain.get(K + "login"));
    if (s.exp <= Date.now()) {
      const { status, j } = await call("/auth/v1/token?grant_type=refresh_token", "POST", {}, { refresh_token: s.r });
      if (status === 400 || status === 401) { Keychain.remove(K + "login"); return { note: "Open Scriptable and run this script to sign in again." }; }
      if (status !== 200) throw new Error("later");
      keep(j); s = JSON.parse(Keychain.get(K + "login"));
    }
    const { status, j } = await call("/rest/v1/dash?select=state", "GET", { Authorization: "Bearer " + s.a });
    if (status !== 200) throw new Error("later");
    if (!j.length) return { note: "Open the dashboard once and sign in there first." };
    const st = j[0].state, slim = { log: {}, stats: st.stats, habits: st.habits, tasks: st.tasks.filter(t => !t.done) };
    const from = iso(new Date(Date.now() - 8 * 864e5));
    for (const d in st.log) if (d >= from) slim.log[d] = st.log[d];
    Keychain.set(K + "last", JSON.stringify(slim));
    return { data: slim };
  } catch (e) {
    return Keychain.contains(K + "last") ? { data: JSON.parse(Keychain.get(K + "last")) } : { note: "No connection yet." };
  }
}

function build(res, family) {
  const w = new ListWidget();
  w.url = PAGE; w.refreshAfterDate = new Date(Date.now() + 15 * 60000);
  const lock = String(family).startsWith("accessory");
  const text = (p, t, size, color, bold) => { const x = p.addText(t); x.font = bold ? Font.semiboldSystemFont(size) : Font.systemFont(size); if (!lock) x.textColor = new Color(color); x.lineLimit = 1; return x; };
  if (res.note) { const t = text(w, res.note, 13, "#f0f1f2"); t.lineLimit = 4; return w; }
  const { left, tasks } = summary(res.data, new Date());
  if (family === "accessoryInline") { text(w, tasks[0] ? tasks[0].text : left.length ? left.length + " habits left" : "All done", 13); return w; }
  if (family === "accessoryCircular") { w.addAccessoryWidgetBackground = true; const a = text(w, String(left.length), 20, "", true); a.centerAlignText(); const b = text(w, "habits", 9); b.centerAlignText(); return w; }
  if (lock) {
    for (const t of tasks.slice(0, left.length ? 2 : 3)) text(w, "• " + t.text, 13);
    if (left.length) text(w, left.length + (left.length === 1 ? " habit left: " : " habits left: ") + left.map(h => h.name).join(", "), 12);
    if (!tasks.length && !left.length) text(w, "All done today", 14, "", true);
    return w;
  }
  const g = new LinearGradient(); g.colors = [new Color("#16283d"), new Color("#0d0f11")]; g.locations = [0, 0.75]; w.backgroundGradient = g;
  const small = family === "small", large = family === "large", max = large ? 9 : small ? 2 : 4;
  w.setPadding(14, 15, 14, 15);
  const item = (p, color, name, note, late, round) => { const r = p.addStack(); r.centerAlignContent(); r.spacing = 7; const d = r.addStack(); d.size = new Size(9, 9); d.cornerRadius = round ? 4.5 : 3; d.backgroundColor = new Color(color); text(r, name, 13, "#f0f1f2"); r.addSpacer(); if (note && !small) text(r, note, 11, late ? "#ff8a7d" : "#a5abb2"); p.addSpacer(5); };
  const block = (p, title, list, empty, make) => { const add = x => make(p, x); text(p, title, 12, "#a5abb2", true); p.addSpacer(6); list.slice(0, max).forEach(add); if (!list.length) text(p, empty, 13, "#a5abb2"); if (list.length > max && !small) text(p, "+" + (list.length - max) + " more", 11, "#a5abb2"); };
  const row = small ? w : w.addStack(); if (!small) row.spacing = 18;
  const col = () => { if (small) return w; const c = row.addStack(); c.layoutVertically(); return c; };
  block(col(), "To do", tasks, "Nothing left", (p, t) => item(p, t.color, t.text, t.due, t.late, true));
  if (small) w.addSpacer(4);
  block(col(), left.length ? "Habits, " + left.length + " left" : "Habits", left, "All done", (p, h) => item(p, h.color, h.name, h.note, false, false));
  w.addSpacer();
  return w;
}

if (config.runsInApp && !Keychain.contains(K + "login")) await signIn();
const res = await getData();
const w = build(res, config.widgetFamily || "medium");
if (config.runsInApp) await w.presentMedium(); else Script.setWidget(w);
Script.complete();
