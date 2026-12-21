const $ = id => document.getElementById(id);
const { SUPABASE_URL: URL_, SUPABASE_KEY: KEY } = window.CONFIG;
const db = URL_ && KEY ? supabase.createClient(URL_, KEY) : null;
let user = db ? null : { id: "me", name: "You" };
let posts = [];

function readDemo() {
  try { return JSON.parse(localStorage.getItem("tradetalk")) || []; } catch { return []; }
}
function saveDemo() {
  try { localStorage.setItem("tradetalk", JSON.stringify(posts)); }
  catch { $("notice").textContent = "Your browser blocked saving."; }
}

async function load() {
  if (!db) posts = readDemo();
  else {
    const { data, error } = await db.from("posts")
      .select("*, likes(user_id), comments(*)")
      .order("created_at", { ascending: false }).limit(100);
    if (error) return $("notice").textContent = "Could not load posts: " + error.message;
    posts = data;
  }
  render();
}

// Runs a database write and reports any error.
async function run(query) {
  const { error } = await query;
  if (error) $("notice").textContent = error.message;
  await load();
  return !error;
}
function needUser() {
  if (user) return false;
  $("auth").showModal();
  return true;
}

// Builds elements with textContent, so user text can never run as code.
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter(Boolean));
  return node;
}

async function like(p) {
  if (needUser()) return;
  const mine = p.likes.some(l => l.user_id === user.id);
  if (db) return run(mine
    ? db.from("likes").delete().match({ post_id: p.id, user_id: user.id })
    : db.from("likes").insert({ post_id: p.id }));
  p.likes = mine ? [] : [{ user_id: user.id }];
  saveDemo(); render();
}
async function comment(p, input) {
  const body = input.value.trim();
  if (!body || needUser()) return;
  if (db) return run(db.from("comments").insert({ post_id: p.id, body }));
  p.comments.push({ author: user.name, body });
  saveDemo(); render();
}
async function remove(p) {
  if (!confirm("Delete this post?")) return;
  if (db) return run(db.from("posts").delete().eq("id", p.id));
  posts = posts.filter(x => x !== p);
  saveDemo(); render();
}

function card(p) {
  const input = el("input", { placeholder: "Write a reply", maxLength: 500 });
  input.onkeydown = e => { if (e.key === "Enter") comment(p, input); };
  const liked = user && p.likes.some(l => l.user_id === user.id);
  const mood = { bull: "Bullish", bear: "Bearish" }[p.mood];
  return el("article", { className: p.mood || "" },
    el("div", { className: "row" },
      el("span", { className: "who", textContent: p.author }),
      el("time", { textContent: new Date(p.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) }),
      el("span", { className: "tag", textContent: [p.ticker && "$" + p.ticker, mood].filter(Boolean).join(" ") })),
    el("p", { textContent: p.body }),
    p.image?.startsWith("https://") && el("img", { src: p.image, alt: "Chart shared by " + p.author, loading: "lazy" }),
    el("div", { className: "row" },
      el("button", { textContent: "Like " + p.likes.length, className: liked ? "liked" : "", onclick: () => like(p) }),
      el("span", { className: "soft", textContent: p.comments.length + " replies" }),
      user?.id === (p.user_id || "me") && el("button", { textContent: "Delete", onclick: () => remove(p) })),
    ...[...p.comments].sort((a, b) => (a.id || 0) - (b.id || 0)).map(c =>
      el("div", { className: "comment" }, el("span", { className: "who", textContent: c.author + " " }), c.body)),
    el("div", { className: "row reply" }, input, el("button", { textContent: "Reply", onclick: () => comment(p, input) })));
}

function render() {
  const q = $("search").value.trim().toLowerCase().replace("$", "");
  const shown = posts.filter(p => `${p.body} ${p.ticker} ${p.author}`.toLowerCase().includes(q));
  $("feed").replaceChildren(...shown.map(card));
  if (!shown.length) $("feed").textContent = q ? "No posts match your search." : "No posts yet. Share the first idea.";

  const count = {};
  posts.forEach(p => p.ticker && (count[p.ticker] = (count[p.ticker] || 0) + 1));
  $("trending").replaceChildren(...Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([t, n]) => el("button", { textContent: `$${t} ${n}`, onclick: () => { $("search").value = t; render(); } })));

  $("account").replaceChildren(!db ? el("span", { className: "soft", textContent: "Demo mode" })
    : el("button", { textContent: user ? "Sign out" : "Sign in", onclick: () => user ? db.auth.signOut() : $("auth").showModal() }));
}

$("post").onclick = async () => {
  const body = $("body").value.trim();
  if (!body || needUser()) return;
  const post = {
    body,
    ticker: $("ticker").value.toUpperCase().replace(/[^A-Z0-9./]/g, ""),
    mood: $("mood").value,
    image: $("image").value.trim()
  };
  $("post").disabled = true;
  let ok = true;
  if (db) ok = await run(db.from("posts").insert(post));
  else {
    posts.unshift({ ...post, id: Date.now(), author: user.name, created_at: new Date().toISOString(), likes: [], comments: [] });
    saveDemo(); render();
  }
  $("post").disabled = false;
  if (ok) ["body", "ticker", "mood", "image"].forEach(id => $(id).value = "");
};

async function authenticate(isNew) {
  const email = $("email").value.trim(), password = $("password").value, name = $("name").value.trim();
  if (!db) return;
  if (isNew && !name) return $("authMsg").textContent = "Enter a display name.";
  const { data, error } = isNew
    ? await db.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin } })
    : await db.auth.signInWithPassword({ email, password });
  if (error) return $("authMsg").textContent = error.message;
  if (!data.session) return $("authMsg").textContent = "Check your email to confirm your account.";
  $("auth").close();
}
$("signin").onclick = () => authenticate(false);
$("signup").onclick = () => authenticate(true);
$("close").onclick = () => $("auth").close();
$("search").oninput = render;

if (db) db.auth.onAuthStateChange((_, session) => {
  user = session ? { id: session.user.id, name: session.user.user_metadata.name } : null;
  render();
});
load();
