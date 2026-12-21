const $ = id => document.getElementById(id);
const { SUPABASE_URL: URL_, SUPABASE_KEY: KEY } = window.CONFIG;
const db = URL_ && KEY ? supabase.createClient(URL_, KEY) : null;
let user = db ? null : { id: "me", name: "You" };
let posts = [], view = "home", messages = [], peer = null, group = "";
const ICONS = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10", explore: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4",
  bell: "M6 9a6 6 0 0112 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4", chat: "M4 4h16v12H9l-5 4z",
  saved: "M6 3h12v18l-6-4-6 4z", group: "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 010 7M19 15c2 1 3 3 3 6",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6", plus: "M12 5v14M5 12h14",
  moon: "M20 14A8 8 0 1110 4a7 7 0 0010 10z", image: "M4 4h16v16H4zM4 17l5-5 4 4 3-3 4 4M15 8h.01",
  like: "M12 20S3 14 3 8a4.5 4.5 0 019-1 4.500 4.500 0 019 1c0 6-9 12-9 12z", share: "M4 12v8h16v-8M12 15V3M7 8l5-5 5 5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14", chart: "M4 19l6-7 4 4 6-9M15 7h5v5",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 00-3 11v1h6v-1a6 6 0 00-3-11", coin: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v10M9 9h5M9 15h5"
};
const icon = name => Object.assign(document.createElement("i"), { className: "icon",
  innerHTML: `<svg viewBox="0 0 24 24"><path d="${ICONS[name]}"/></svg>` });
const TOPICS = [["chart", "Market", "market"], ["bulb", "Tips", "tip"], ["coin", "Gold", "gold|xau"], ["coin", "Crypto", "btc|crypto|bitcoin"], ["chart", "Forex", "usd|eur|forex"], ["user", "Mindset", "patience|mindset|discipline"]];

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { $("notice").textContent = "Your browser blocked saving."; } };
let saved = read("tt-saved", []);
const saveDemo = () => { if (!db) write("tradetalk", posts); render(); };

async function load() {
  if (!db) posts = read("tradetalk", []);
  else {
    const { data, error } = await db.from("posts").select("*, likes(user_id), comments(*)")
      .order("created_at", { ascending: false }).limit(100);
    if (error) return $("notice").textContent = "Could not load posts: " + error.message;
    posts = data;
    messages = user ? (await db.from("messages").select("*").order("id")).data || [] : [];
  }
  render();
}
async function run(query) {
  const { error } = await query;
  if (error) $("notice").textContent = error.message;
  await load();
  return !error;
}
const needUser = () => { if (user) return false; openAccount(); return true; };

// textContent only, so user text can never run as code.
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter(Boolean));
  return node;
}
const avatar = name => el("span", { className: "avatar c" + ((name || "?").charCodeAt(0) % 4), textContent: (name || "?")[0].toUpperCase() });
const button = (name, text, onclick, className = "") => el("button", { onclick, className }, icon(name), el("span", { textContent: text }));
const find = text => { $("search").value = text; view = "home"; render(); scrollTo(0, 0); };

function like(p) {
  if (needUser()) return;
  const mine = p.likes.some(l => l.user_id === user.id);
  if (db) return run(mine ? db.from("likes").delete().match({ post_id: p.id, user_id: user.id })
    : db.from("likes").insert({ post_id: p.id }));
  p.likes = mine ? [] : [{ user_id: user.id }];
  saveDemo();
}
function comment(p, input) {
  const body = input.value.trim();
  if (!body || needUser()) return;
  if (db) return run(db.from("comments").insert({ post_id: p.id, body }));
  p.comments.push({ author: user.name, body });
  saveDemo();
}
function remove(p) {
  if (!confirm("Delete this post?")) return;
  if (db) return run(db.from("posts").delete().eq("id", p.id));
  posts = posts.filter(x => x !== p);
  saveDemo();
}
function bookmark(p) {
  saved = saved.includes(p.id) ? saved.filter(id => id !== p.id) : [...saved, p.id];
  write("tt-saved", saved);
  render();
}
async function share(p) {
  const text = `${p.author} on Trade Talk: ${p.body}`;
  try {
    if (navigator.share) await navigator.share({ text, url: location.href });
    else { await navigator.clipboard.writeText(text + " " + location.href); $("notice").textContent = "Copied to clipboard."; }
  } catch { /* share cancelled */ }
}

function card(p) {
  const input = el("input", { placeholder: "Write a comment", maxLength: 500 });
  input.onkeydown = e => { if (e.key === "Enter") comment(p, input); };
  const action = (name, text, onclick, on) => button(name, text, onclick, on ? "on" : "");
  return el("article", {},
    el("div", { className: "row" }, avatar(p.author),
      el("div", {}, el("div", { className: "who", textContent: p.author }),
        el("time", { textContent: new Date(p.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) })),
      p.ticker && el("span", { textContent: "$" + p.ticker }),
      p.mood && el("span", { className: p.mood, textContent: p.mood === "bull" ? "Bullish" : "Bearish" })),
    el("p", { textContent: p.body }),
    /^(https:|data:image\/)/.test(p.image || "") && el("img", { src: p.image, alt: "Photo shared by " + p.author, loading: "lazy" }),
    el("div", { className: "row actions" },
      action("like", p.likes.length, () => like(p), p.likes.some(l => l.user_id === user?.id)),
      action("chat", p.comments.length, () => input.focus()),
      action("share", "Share", () => share(p)),
      action("saved", saved.includes(p.id) ? "Saved" : "Save", () => bookmark(p), saved.includes(p.id)),
      db && p.user_id !== user?.id && action("user", "Message", () => { if (needUser()) return; peer = { id: p.user_id, name: p.author }; go("messages"); }),
      user?.id === (p.user_id || "me") && action("trash", "Delete", () => remove(p))),
    ...[...p.comments].sort((a, b) => (a.id || 0) - (b.id || 0)).map(c =>
      el("div", { className: "comment" }, el("b", { textContent: c.author + " " }), c.body)),
    el("div", { className: "row reply" }, input, el("button", { textContent: "Send", onclick: () => comment(p, input) })));
}

// Returns [value, count] pairs, most frequent first.
const ranked = key => Object.entries(posts.reduce((all, p) => (p[key] && (all[p[key]] = (all[p[key]] || 0) + 1), all), {}))
  .sort((a, b) => b[1] - a[1]).slice(0, 5);

const empty = text => el("div", { className: "box soft", textContent: text });
function go(next) { view = next; group = ""; $("search").value = ""; render(); scrollTo(0, 0); if (next === "explore") $("search").focus(); }
async function send(input) {
  const body = input.value.trim();
  if (body) await run(db.from("messages").insert({ recipient: peer.id, recipient_name: peer.name, body }));
}
function inbox() {
  if (!db || !user) return [empty(db ? "Join to send messages." : "Messages need Supabase connected.")];
  const other = m => m.sender === user.id ? { id: m.recipient, name: m.recipient_name } : { id: m.sender, name: m.sender_name };
  if (!peer) {
    const chats = new Map(messages.map(m => [other(m).id, { ...other(m), last: m.body }]));
    return chats.size ? [...chats.values()].map(c => el("button", { className: "box item", onclick: () => { peer = c; render(); } },
      avatar(c.name), el("b", { textContent: c.name }), el("small", { textContent: c.last })))
      : [empty("No chats yet. Tap Message on someone's post to start one.")];
  }
  const input = el("input", { placeholder: "Message " + peer.name, maxLength: 1000 });
  input.onkeydown = e => { if (e.key === "Enter") send(input); };
  return [el("button", { textContent: "Back to chats", onclick: () => { peer = null; render(); } }),
    el("div", { className: "box chat" }, el("h2", { textContent: peer.name }),
      ...messages.filter(m => other(m).id === peer.id).map(m => el("p", { textContent: m.body, className: m.sender === user.id ? "mine" : "" })),
      el("div", { className: "row reply" }, input, el("button", { className: "primary", textContent: "Send", onclick: () => send(input) })))];
}
function alerts() {
  const list = posts.filter(p => user && (p.user_id || "me") === user.id).flatMap(p => {
    const others = p.likes.filter(l => l.user_id !== user.id).length;
    return [others && `${others} liked your post: ${p.body.slice(0, 40)}`,
      ...p.comments.filter(c => db ? c.user_id !== user.id : false).map(c => `${c.author} replied: ${c.body.slice(0, 60)}`)].filter(Boolean);
  });
  return list.length ? list.map(empty) : [empty("No notifications yet. Likes and replies on your posts appear here.")];
}
function render() {
  const q = $("search").value.trim().toLowerCase().replace("$", "");
  const shown = posts.filter(p => {
    const text = `${p.body} ${p.ticker} ${p.author}`.toLowerCase();
    return text.includes(q) && (!group || new RegExp(group).test(text))
      && (view !== "saved" || saved.includes(p.id)) && (view !== "mine" || (user && (p.user_id || "me") === user.id));
  });
  let items = shown.length ? shown.map(card) : [empty(view === "home" && !q && !group ? "No posts yet. Share the first idea." : "Nothing here yet.")];
  if (view === "messages") items = inbox();
  if (view === "alerts") items = alerts();
  if (view === "groups") items = TOPICS.map(([i, label, words]) => button(i, label + " community", () => { view = "home"; group = words; render(); }, "box item"));
  $("title").textContent = { home: "Home", explore: "Explore", saved: "Bookmarks", mine: user?.name || "Profile", alerts: "Notifications", messages: "Messages", groups: "Communities" }[view];
  $("composer").hidden = $("topics").hidden = view !== "home";
  if (view === "mine") items = [profileBox(), ...items];
  $("feed").replaceChildren(...items);
  $("trending").replaceChildren(...ranked("ticker").map(([t, n]) =>
    el("button", { onclick: () => find(t) }, el("b", { textContent: "$" + t }), el("small", { textContent: n + " posts" }))));
  $("people").replaceChildren(...ranked("author").map(([name, n]) =>
    el("button", { onclick: () => find(name) }, avatar(name), el("b", { textContent: name }), el("small", { textContent: n + " posts" }))));
  const me = el("button", { className: "me", onclick: openAccount, ariaLabel: "Account" }, user && db ? avatar(user.name) : icon("user"));
  $("account").replaceChildren(me);
  $("joinNow").parentElement.hidden = !!user;
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === view));
}

TOPICS.forEach(([i, label, words]) => $("topics").append(button(i, label, () => { group = group === words ? "" : words; render(); })));
document.querySelectorAll("[data-icon]").forEach(e => e.prepend(icon(e.dataset.icon)));

async function upload(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error("Choose a photo under 5 MB.");
  if (!db) return new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(file); });
  const path = `${user.id}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
  const { error } = await db.storage.from("photos").upload(path, file);
  if (error) throw error;
  return db.storage.from("photos").getPublicUrl(path).data.publicUrl;
}
$("photo").onchange = () => $("fileName").textContent = $("photo").files[0]?.name.slice(0, 16) || "Photo";

$("post").onclick = async () => {
  const body = $("body").value.trim();
  if (!body) return $("body").focus();
  if (needUser()) return;
  $("post").disabled = true;
  try {
    const file = $("photo").files[0];
    const post = { body, mood: $("mood").value, image: file ? await upload(file) : "",
      ticker: $("ticker").value.toUpperCase().replace(/[^A-Z0-9./]/g, "") };
    let ok = true;
    if (db) ok = await run(db.from("posts").insert(post));
    else { posts.unshift({ ...post, id: Date.now(), author: user.name, created_at: new Date().toISOString(), likes: [], comments: [] }); saveDemo(); }
    if (ok) { ["body", "ticker", "mood", "photo"].forEach(id => $(id).value = ""); $("photo").onchange(); }
  } catch (e) { $("notice").textContent = e.message; }
  $("post").disabled = false;
};

const say = text => $("authMsg").textContent = text;
function openAccount() {
  const member = user && user.email;
  $("authTitle").textContent = member ? "Your account" : "Sign in to Trade Talk";
  say(!db ? "Sign-in is off: config.js has no Supabase URL and key yet." : member ? "Signed in as " + user.email
    : user ? "You are a guest. Create an account to keep your posts." : "");
  $("fields").hidden = !db || !!member;
  $("signout").hidden = !db || !user;
  $("auth").showModal();
}
async function authenticate(isNew) {
  const name = $("name").value.trim() || user?.name, email = $("email").value.trim(), password = $("password").value;
  if (!email || password.length < 6) return say("Enter your email and a password of 6+ characters.");
  if (isNew && !name) return say("Enter a display name.");
  const details = { email, password };
  const { data, error } = !isNew ? await db.auth.signInWithPassword(details)
    : user ? await db.auth.updateUser({ ...details, data: { name } })
    : await db.auth.signUp({ ...details, options: { data: { name } } });
  if (error) return say(error.message);
  if (isNew && !(data.session || data.user?.email)) return say("Check your email to confirm your account.");
  $("password").value = "";
  $("auth").close();
}
async function signOut() {
  if (!user.email && !confirm("Guest accounts can't be recovered after signing out. Continue?")) return;
  const { error } = await db.auth.signOut();
  if (error) return say(error.message);
  $("auth").close();
}
$("signin").onclick = () => authenticate(false);
$("signup").onclick = () => authenticate(true);
$("signout").onclick = signOut;
$("password").onkeydown = e => { if (e.key === "Enter") authenticate(false); };
$("close").onclick = () => $("auth").close();
function profileBox() {
  return el("div", { className: "box" },
    el("h2", { textContent: user?.name || "Not signed in" }),
    el("p", { className: "soft", textContent: user?.email || (user && db ? "Guest account" : "") }),
    el("div", { className: "row" },
      button("user", user?.email ? "Account" : "Sign in with email", openAccount, "primary"),
      db && user && button("share", "Sign out", signOut)));
}
$("joinNow").onclick = openAccount;
$("search").oninput = render;
$("create").onclick = () => { $("body").scrollIntoView({ block: "center" }); $("body").focus(); };
document.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { peer = null; go(b.dataset.view); });
const setTheme = t => document.documentElement.dataset.theme = t;
setTheme(read("tt-theme", "light"));
$("theme").onclick = () => { const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; setTheme(t); write("tt-theme", t); };

if (db) db.auth.onAuthStateChange((_, s) => {
  user = s ? { id: s.user.id, name: s.user.user_metadata.name, email: s.user.email } : null;
  peer = null; messages = [];
  render(); setTimeout(load);
});
load();
