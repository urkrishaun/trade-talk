const $ = id => document.getElementById(id);
const { SUPABASE_URL: URL_, SUPABASE_KEY: KEY } = window.CONFIG;
const db = URL_ && KEY ? supabase.createClient(URL_, KEY) : null;
let user = db ? null : { id: "me", name: "You" };
let posts = [], view = "home";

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
  }
  render();
}
async function run(query) {
  const { error } = await query;
  if (error) $("notice").textContent = error.message;
  await load();
  return !error;
}
const needUser = () => { if (user) return false; $("auth").showModal(); return true; };

// textContent only, so user text can never run as code.
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter(Boolean));
  return node;
}
const avatar = name => el("span", { className: "avatar", textContent: (name || "?")[0].toUpperCase() });
const find = text => { $("search").value = text; view = "home"; render(); };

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
  const action = (text, onclick, on) => el("button", { textContent: text, onclick, className: on ? "on" : "" });
  return el("article", {},
    el("div", { className: "row" }, avatar(p.author),
      el("div", {}, el("div", { className: "who", textContent: p.author }),
        el("time", { textContent: new Date(p.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) })),
      p.ticker && el("span", { textContent: "$" + p.ticker }),
      p.mood && el("span", { className: p.mood, textContent: p.mood === "bull" ? "Bullish" : "Bearish" })),
    el("p", { textContent: p.body }),
    /^(https:|data:image\/)/.test(p.image || "") && el("img", { src: p.image, alt: "Photo shared by " + p.author, loading: "lazy" }),
    el("div", { className: "row actions" },
      action("👍 Like " + p.likes.length, () => like(p), p.likes.some(l => l.user_id === user?.id)),
      action("💬 Comment " + p.comments.length, () => input.focus()),
      action("↗ Share", () => share(p)),
      action(saved.includes(p.id) ? "🔖 Saved" : "🔖 Save", () => bookmark(p), saved.includes(p.id)),
      user?.id === (p.user_id || "me") && action("🗑 Delete", () => remove(p))),
    ...[...p.comments].sort((a, b) => (a.id || 0) - (b.id || 0)).map(c =>
      el("div", { className: "comment" }, el("b", { textContent: c.author + " " }), c.body)),
    el("div", { className: "row reply" }, input, el("button", { textContent: "Send", onclick: () => comment(p, input) })));
}

// Returns [value, count] pairs, most frequent first.
const top = key => Object.entries(posts.reduce((all, p) => (p[key] && (all[p[key]] = (all[p[key]] || 0) + 1), all), {}))
  .sort((a, b) => b[1] - a[1]).slice(0, 5);

function render() {
  const q = $("search").value.trim().toLowerCase().replace("$", "");
  const shown = posts.filter(p => `${p.body} ${p.ticker} ${p.author}`.toLowerCase().includes(q)
    && (view !== "saved" || saved.includes(p.id))
    && (view !== "mine" || (user && (p.user_id || "me") === user.id)));
  $("feed").replaceChildren(...shown.map(card));
  if (!shown.length) $("feed").textContent = q || view !== "home" ? "Nothing here yet." : "No posts yet. Share the first idea.";
  $("trending").replaceChildren(...top("ticker").map(([t, n]) =>
    el("button", { onclick: () => find(t) }, el("b", { textContent: "$" + t }), el("small", { textContent: n + " posts" }))));
  $("people").replaceChildren(...top("author").map(([name, n]) =>
    el("button", { onclick: () => find(name) }, avatar(name), el("b", { textContent: name }), el("small", { textContent: n + " posts" }))));
  $("account").replaceChildren(user ? avatar(user.name) : el("button", { textContent: "Join", className: "primary", onclick: needUser }));
  $("joinNow").parentElement.hidden = !!user;
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === view));
}

[["📊", "Market", "market"], ["💡", "Tips", "tip"], ["🥇", "Gold", "gold"], ["₿", "Crypto", "btc"], ["🤖", "AI", "ai "], ["🧘", "Mindset", "patience"]]
  .forEach(([icon, label, word]) => $("topics").append(el("button", { onclick: () => find(word) }, el("i", { textContent: icon }), label)));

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

async function join() {
  const name = $("name").value.trim();
  if (!name) return $("authMsg").textContent = "Enter a display name.";
  $("join").disabled = true;
  const { error } = await db.auth.signInAnonymously({ options: { data: { name } } });
  $("join").disabled = false;
  if (error) return $("authMsg").textContent = error.message;
  $("auth").close();
}
$("join").onclick = join;
$("name").onkeydown = e => { if (e.key === "Enter") join(); };
$("close").onclick = () => $("auth").close();
$("joinNow").onclick = needUser;
$("search").oninput = render;
$("create").onclick = () => { $("body").scrollIntoView({ block: "center" }); $("body").focus(); };
document.querySelectorAll("[data-view]").forEach(b => b.onclick = () => {
  view = b.dataset.view; $("search").value = ""; render();
  if (view === "explore") $("search").focus();
});
const setTheme = t => document.documentElement.dataset.theme = t;
setTheme(read("tt-theme", "light"));
$("theme").onclick = () => { const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; setTheme(t); write("tt-theme", t); };

if (db) db.auth.onAuthStateChange((_, s) => { user = s ? { id: s.user.id, name: s.user.user_metadata.name } : null; render(); });
load();
