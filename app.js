const $ = id => document.getElementById(id);
const { SUPABASE_URL: URL_, SUPABASE_KEY: KEY } = window.CONFIG;
const db = URL_ && KEY ? supabase.createClient(URL_, KEY) : null;
let user = db ? null : { id: "me", name: "You" };
let posts = [], view = "home", messages = [], peer = null, group = "", query = "", openId = null, profiles = {}, follows = [], who = null, tab = "Posts", online = new Set(), announce = () => {};
const ICONS = {
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4z",
  views: "M5 20V11M12 20V4M19 20v-6",
  settings: "M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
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
let saved = read("tt-saved", []), hasSaves = false;
const saveDemo = () => { if (!db) write("tradetalk", posts); render(); };

async function load() {
  if (!db) { posts = read("tradetalk", []); profiles = read("tt-profiles", {}); follows = read("tt-follows", []); }
  else {
    const { data, error } = await db.from("posts").select("*, likes(user_id), comments(*)")
      .order("created_at", { ascending: false }).limit(100);
    if (error) return $("notice").textContent = "Could not load posts: " + error.message;
    posts = data;
    const mine = user ? await db.from("saves").select("post_id") : { error: true };
    if (!mine.error) { saved = mine.data.map(x => x.post_id); hasSaves = true; }
    const cl = await db.from("comment_likes").select("*"), byComment = {};
    (cl.data || []).forEach(x => (byComment[x.comment_id] = byComment[x.comment_id] || []).push(x.user_id));
    posts.forEach(p => p.comments.forEach(c => c.likes = byComment[c.id] || []));
    follows = (await db.from("follows").select("*")).data || [];
    const people = await db.from("profiles").select("*");
    profiles = Object.fromEntries((people.data || []).map(x => [x.id, x]));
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
const nameOf = (id, fallback) => profiles[id]?.username ? "@" + profiles[id].username : fallback;
const face = (id, name) => profiles[id]?.avatar ? el("img", { className: "avatar", src: profiles[id].avatar, alt: "" }) : avatar(name);
const isVideo = url => /^data:video\/|\.(mp4|webm|quicktime)$/.test(url);
const hasMedia = p => /^(https:|data:(image|video)\/)/.test(p.image || "");
const media = p => !hasMedia(p) ? null : isVideo(p.image)
  ? el("video", { src: p.image, controls: true, playsInline: true, preload: "metadata" })
  : el("img", { src: p.image, alt: "Photo by " + p.author, loading: "lazy" });
function tile(p) {
  const video = isVideo(p.image);
  return el("button", { className: "tile", ariaLabel: "Open post by " + p.author, onclick: () => { openId = p.id; view = "post"; render(); scrollTo(0, 0); } },
    video ? el("video", { src: p.image + (p.image.startsWith("https") ? "#t=0.1" : ""), muted: true, playsInline: true, preload: "metadata" }) : el("img", { src: p.image, alt: "", loading: "lazy" }),
    video && el("b", { textContent: "▶" }));
}
const button = (name, text, onclick, className = "") => el("button", { onclick, className }, icon(name), el("span", { textContent: text }));
const find = text => { query = text; view = "home"; render(); scrollTo(0, 0); };

function like(p) {
  if (needUser()) return;
  const mine = p.likes.some(l => l.user_id === user.id);
  p.likes = mine ? p.likes.filter(l => l.user_id !== user.id) : [...p.likes, { user_id: user.id }];
  render();
  if (!db) return write("tradetalk", posts);
  const query = mine ? db.from("likes").delete().match({ post_id: p.id, user_id: user.id }) : db.from("likes").insert({ post_id: p.id });
  query.then(({ error }) => { if (error) { $("notice").textContent = error.message; load(); } });
}
function comment(p, input) {
  const body = input.value.trim();
  if (!body || needUser()) return;
  const parent = replyTo && replyTo.pid === p.id && body.startsWith("@") ? replyTo.cid : null;
  replyTo = null; input.value = ""; input.style.height = "";
  if (parent) threads.add(parent);
  const mine = { id: Date.now(), post_id: p.id, user_id: user.id, author: user.name, body, parent_id: parent, likes: [], created_at: new Date().toISOString() };
  p.comments.push(mine);
  refresh(p);
  $("sheetBody").scrollTop = $("sheetBody").scrollHeight;
  if (!db) return write("tradetalk", posts);
  db.from("comments").insert({ post_id: p.id, body, ...(parent ? { parent_id: parent } : {}) }).select().single().then(({ data, error }) => {
    if (error) { $("notice").textContent = error.message; p.comments = p.comments.filter(x => x !== mine); return refresh(p); }
    Object.assign(mine, { id: data.id, created_at: data.created_at });
  });
}
async function remove(p) {
  if (!await ask("Delete this post? This can't be undone.", "Delete")) return;
  if (db) return run(db.from("posts").delete().eq("id", p.id));
  posts = posts.filter(x => x !== p);
  saveDemo();
}
function bookmark(p) {
  if (db && needUser()) return;
  const on = saved.includes(p.id);
  saved = on ? saved.filter(id => id !== p.id) : [...saved, p.id];
  p.saves = Math.max(0, (p.saves || 0) + (on ? -1 : 1));
  if (!db || !hasSaves) { write("tt-saved", saved); if (!db) write("tradetalk", posts); }
  render();
  if (!db || !hasSaves) return;
  const query = on ? db.from("saves").delete().match({ post_id: p.id, user_id: user.id }) : db.from("saves").insert({ post_id: p.id });
  query.then(({ error }) => { if (error) { $("notice").textContent = error.message; load(); } });
}
async function share(p) {
  const text = `${p.author} on Trade Talk: ${p.body}`;
  try {
    if (navigator.share) await navigator.share({ text, url: location.href });
    else { await navigator.clipboard.writeText(text + " " + location.href); $("notice").textContent = "Copied to clipboard."; }
    return true;
  } catch { /* share cancelled */ }
}

let sheetId = null;
let replyTo = null, justOpened = null;
const threads = new Set(), EMOJI = ["❤️", "🙌", "🔥", "👏", "😢", "😍", "😮", "😂"];
function likeComment(p, c) {
  if (needUser()) return;
  c.likes = c.likes || [];
  const mine = c.likes.includes(user.id);
  c.likes = mine ? c.likes.filter(x => x !== user.id) : [...c.likes, user.id];
  refresh(p);
  if (!db) return write("tradetalk", posts);
  const query = mine ? db.from("comment_likes").delete().match({ comment_id: c.id, user_id: user.id }) : db.from("comment_likes").insert({ comment_id: c.id });
  query.then(({ error }) => { if (error) { $("notice").textContent = error.message; load(); } });
}
function startReply(p, c) {
  const top = c.parent_id ? p.comments.find(x => x.id === c.parent_id) || c : c;
  replyTo = { pid: p.id, cid: top.id };
  const field = $("sheet").open ? $("sheetInput") : document.querySelector(`article[data-id="${p.id}"] textarea`);
  if (!field) return;
  field.value = "@" + (profiles[c.user_id]?.username || c.author) + " "; field.focus();
}
function commentRow(p, c, isReply) {
  const own = !!user && (db ? c.user_id === user.id : c.author === user.name), likes = c.likes || [];
  return el("div", { className: "cm" + (isReply ? " sub" : "") }, face(c.user_id, c.author),
    el("div", { className: "cmbody" },
      el("div", { className: "cmtop" }, el("b", { textContent: uname(c.user_id, c.author) }), el("small", { textContent: c.created_at ? ago(c.created_at) : "now" })),
      el("div", { textContent: c.body }),
      el("div", { className: "cmact" }, el("button", { className: "plain", textContent: "Reply", onclick: () => startReply(p, c) }),
        own && el("button", { className: "plain dots", ariaLabel: "Comment options", onclick: () => commentMenu(p, c) }, icon("dots")))),
    el("button", { className: "plain heart" + (user && likes.includes(user.id) ? " on" : ""), ariaLabel: "Like comment", onclick: () => likeComment(p, c) },
      icon("like"), el("small", { textContent: likes.length || "" })));
}
const commentList = p => [...p.comments].filter(c => !c.parent_id).sort((a, b) => (a.id || 0) - (b.id || 0)).flatMap(c => {
  const replies = p.comments.filter(r => r.parent_id === c.id).sort((a, b) => (a.id || 0) - (b.id || 0)), open = threads.has(c.id);
  return [commentRow(p, c, false), replies.length && el("button", { className: "plain more", textContent: open ? "Hide replies" : `View ${replies.length} more ${replies.length === 1 ? "reply" : "replies"}`,
      onclick: () => { open ? threads.delete(c.id) : threads.add(c.id); refresh(p); } }),
    ...(open ? replies.map(r => commentRow(p, r, true)) : [])].filter(Boolean);
});
const emojiRow = input => el("div", { className: "emojis" }, ...EMOJI.map(e => el("button", { className: "plain", textContent: e, ariaLabel: "Add " + e,
  onclick: () => { input.value += e; input.focus(); } })));
const commentBar = (p, input) => el("div", { className: "cbar" }, user ? face(user.id, user.name) : icon("user"), input,
  el("button", { className: "plain post", textContent: "Post", onclick: () => { animate(p.id + "discuss"); comment(p, input); } }));
function box(id, placeholder, max, submit) {
  const t = el("textarea", { placeholder, maxLength: max, rows: 1, autocomplete: "off", spellcheck: true });
  if (id) t.id = id;
  t.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(t); } };
  t.oninput = () => { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 120) + "px"; };
  return t;
}
function drawSheet() {
  const p = posts.find(x => x.id === sheetId);
  if (!p) return $("sheet").close();
  const old = $("sheetInput"), keep = old?.value || "", focused = !!old && document.activeElement === old;
  const input = box("sheetInput", "What do you think of this?", 500, t => { animate(p.id + "discuss"); comment(p, t); });
  input.value = keep;
  $("sheetBody").replaceChildren(...(p.comments.length ? commentList(p) : [el("p", { className: "soft", textContent: "No comments yet. Start the conversation." })]));
  $("sheetEmoji").replaceChildren(...emojiRow(input).children);
  $("sheetBar").replaceChildren(user ? face(user.id, user.name) : icon("user"), input, el("button", { className: "plain post", textContent: "Post", onclick: () => { animate(p.id + "discuss"); comment(p, input); } }));
  $("sheetBody").scrollTop = $("sheetBody").scrollHeight;
  if (focused) input.focus();
}
const opened = new Set(), counted = new Set();
let pop = { key: "", at: 0 }, shared = read("tt-shared", []), cropped = {};
const animate = key => { pop = { key, at: Date.now() }; };
const watcher = new IntersectionObserver(entries => entries.forEach(e => {
  const p = posts.find(x => String(x.id) === e.target.dataset.id);
  if (!e.isIntersecting || !user || !p || counted.has(p.id)) return;
  counted.add(p.id);
  if (db) return db.rpc("add_view", { p: p.id }).then(() => {});
  const viewed = read("tt-viewed", []);
  if (!viewed.includes(p.id)) { p.views = (p.views || 0) + 1; write("tradetalk", posts); write("tt-viewed", [...viewed, p.id]); }
}), { threshold: 0.5 });
function xtime(date) {
  const m = Math.round((Date.now() - new Date(date)) / 60000);
  return m < 1 ? "now" : m < 10080 ? ago(date) : new Date(date).toLocaleDateString([], { month: "short", day: "numeric" });
}
function card(p) {
  const input = box("", "What do you think of this?", 500, t => { animate(p.id + "discuss"); comment(p, t); });
  const act = (kind, name, text, label, on, onclick) => {
    const b = button(name, text, onclick, `act ${kind}${on ? " on" : ""}`);
    b.ariaLabel = b.title = label;
    const age = Date.now() - pop.at;
    if (pop.key === p.id + kind && age < 2000) { b.classList.add("anim"); b.style.setProperty("--d", -age + "ms"); }
    return b;
  };
  const commented = !!user && p.comments.some(c => db ? c.user_id === user.id : c.author === user.name);
  const open = opened.has(p.id), id = p.user_id || "me", info = profiles[id] || {};
  const article = el("article", { className: "xpost" },
    el("button", { className: "plain pic", ariaLabel: "Open profile", onclick: () => openProfile(id, p.author) }, face(id, p.author)),
    el("div", { className: "xmain" },
      el("div", { className: "xhead" },
        el("button", { className: "plain nm", onclick: () => openProfile(id, p.author) }, el("b", { textContent: info.name || p.author })),
        el("span", { className: "soft", textContent: [info.username && "@" + info.username, xtime(p.created_at)].filter(Boolean).join(" · ") }),
        p.ticker && el("span", { className: "tick", textContent: "$" + p.ticker }),
        p.mood && el("span", { className: p.mood, textContent: p.mood === "bull" ? "Bullish" : "Bearish" }),
        user?.id === id && el("button", { className: "plain trash dots", ariaLabel: "Post options", onclick: () => postMenu(p) }, icon("dots"))),
      el("p", { textContent: p.body }),
      media(p),
      el("div", { className: "actions" },
        act("like", "like", shown(p, "hide_likes", p.likes.length), "Like", p.likes.some(l => l.user_id === user?.id), () => { animate(p.id + "like"); like(p); }),
        act("discuss", "chat", shown(p, "hide_comments", p.comments.length), "Comments", commented, () => {
          animate(p.id + "discuss");
          if (matchMedia("(max-width:700px)").matches) { sheetId = p.id; drawSheet(); if (!$("sheet").open) $("sheet").showModal(); }
          else open ? opened.delete(p.id) : (opened.add(p.id), justOpened = p.id);
          render(); justOpened = null;
        }),
        act("views", "views", shown(p, "hide_views", p.views || 0), "Views", false, () => { animate(p.id + "views"); render(); }),
        act("save", "saved", p.saves || 0, "Save", saved.includes(p.id), () => { animate(p.id + "save"); bookmark(p); }),
        act("share", "share", "", "Share", shared.includes(p.id), () => {
          animate(p.id + "share"); render();
          share(p).then(ok => { if (ok && !shared.includes(p.id)) { shared.push(p.id); write("tt-shared", shared); render(); } });
        })),
      ...(open ? [el("div", { className: "dropdown" + (justOpened === p.id ? " fresh" : "") }, el("div", { className: "cmlist" }, ...commentList(p)), emojiRow(input), commentBar(p, input))] : [])));
  article.dataset.id = p.id;
  watcher.observe(article);
  return article;
}

// Returns [value, count] pairs, most frequent first.
const ranked = key => Object.entries(posts.reduce((all, p) => (p[key] && (all[p[key]] = (all[p[key]] || 0) + 1), all), {}))
  .sort((a, b) => b[1] - a[1]).slice(0, 5);

const empty = text => el("div", { className: "box soft", textContent: text });
function go(next) { view = next; group = ""; query = ""; render(); scrollTo(0, 0); }
async function send(input) {
  const body = input.value.trim();
  if (body) { input.value = ""; if (input.style) input.style.height = ""; await run(db.from("messages").insert({ recipient: peer.id, recipient_name: peer.name, body })); scrollTo(0, document.body.scrollHeight); }
}
const ago = date => { const m = Math.max(1, Math.round((Date.now() - new Date(date)) / 60000)); return m < 60 ? m + "m" : m < 1440 ? Math.round(m / 60) + "h" : m < 10080 ? Math.round(m / 1440) + "d" : Math.round(m / 10080) + "w"; };
const dotted = (id, name) => el("span", { className: "dotted" + (online.has(id) ? " live" : "") }, face(id, name));
const chatWith = (id, name) => { peer = { id, name }; render(); scrollTo(0, document.body.scrollHeight); };
const statusLine = id => { const line = el("small", { textContent: statusOf(id) }); line.dataset.status = id; return line; };
const statusOf = id => online.has(id) ? "Active now" : profiles[id]?.last_seen ? "Last seen " + ago(profiles[id].last_seen) + " ago" : "Offline";
function setNote() {
  if (!profiles[user.id]) return editProfile();
  $("noteText").value = profiles[user.id].note || "";
  $("noteDialog").showModal();
}
function inbox() {
  if (!db || !user) return [empty(db ? "Sign in to send messages." : "Messages need Supabase connected.")];
  const other = m => m.sender === user.id ? { id: m.recipient, name: m.recipient_name } : { id: m.sender, name: m.sender_name };
  const seen = read("tt-seen", {});
  if (peer) {
    const thread = messages.filter(m => other(m).id === peer.id);
    if (thread.length) write("tt-seen", { ...seen, [peer.id]: thread.at(-1).id });
    const input = box("draft", "Message...", 1000, send);
    const file = el("input", { type: "file", accept: "image/*,video/mp4,video/webm", hidden: true });
    file.onchange = async () => {
      try { if (file.files[0]) await send({ value: await upload(file.files[0]) }); }
      catch (e) { $("notice").textContent = e.message; }
    };
    let day = "";
    const lines = thread.flatMap(m => {
      const mine = m.sender === user.id, when = m.created_at ? new Date(m.created_at) : null;
      const stamp = when && when.toDateString() !== day ? el("time", { textContent: when.toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) }) : null;
      if (when) day = when.toDateString();
      const shared = m.body.startsWith(URL_ + "/storage/v1/object/public/photos/");
      const bubble = !shared ? el("p", { textContent: m.body }) : isVideo(m.body) ? el("video", { src: m.body, controls: true, playsInline: true }) : el("img", { src: m.body, alt: "Shared photo" });
      return [stamp, el("div", { className: "msg" + (mine ? " mine" : "") }, mine ? null : face(peer.id, peer.name), bubble)].filter(Boolean);
    });
    return [el("div", { className: "chathead row" }, el("button", { className: "plain", textContent: "←", ariaLabel: "Back", onclick: () => { peer = null; render(); } }),
      dotted(peer.id, peer.name), el("span", {}, el("b", { textContent: displayName(peer.id, peer.name) }), statusLine(peer.id))),
      el("div", { className: "chat" }, ...lines),
      el("div", { className: "composebar" }, el("button", { className: "primary round", ariaLabel: "Send a photo or video", onclick: () => file.click() }, icon("image")), file, input,
        el("button", { className: "primary round", ariaLabel: "Send message", onclick: () => send(input) }, icon("send")))];
  }
  const chats = new Map(messages.map(m => [other(m).id, { ...other(m), last: m }]));
  const people = Object.values(profiles).filter(x => x.id !== user.id);
  const bubble = (id, name, label, onclick) => el("button", { className: "note", onclick },
    el("small", { textContent: profiles[id]?.note || (id === user.id ? "Add note" : "") }), dotted(id, name), el("span", { textContent: label }));
  const rows = [...chats.values()].sort((a, b) => b.last.id - a.last.id).map(c => {
    const unread = messages.filter(m => m.sender === c.id && m.id > (seen[c.id] || 0)).length;
    const status = unread ? (unread > 4 ? "4+" : unread) + " new" : c.last.sender === user.id ? "Sent" : c.last.body.slice(0, 30);
    return el("button", { className: "chatrow" + (unread ? " unread" : ""), onclick: () => chatWith(c.id, c.name) }, dotted(c.id, c.name),
      el("span", {}, el("b", { textContent: displayName(c.id, c.name) }), el("small", { textContent: status + (c.last.created_at ? ", " + ago(c.last.created_at) : "") })));
  });
  return [
    el("div", { className: "notes" }, bubble(user.id, user.name, "Your note", setNote), ...people.map(x => bubble(x.id, x.username, x.name || x.username, () => chatWith(x.id, x.name || x.username)))),
    ...(rows.length ? rows : [empty("No chats yet. Tap New message to start one.")])];
}
function requests() {
  return follows.filter(f => user && f.following === user.id && f.accepted === false).map(f => {
    const match = { follower: f.follower, following: user.id };
    return el("div", { className: "box row" }, face(f.follower, "?"), el("b", { textContent: nameOf(f.follower, "A trader") + " wants to follow you" }),
      el("button", { className: "primary", textContent: "Accept", onclick: () => run(db.from("follows").update({ accepted: true }).match(match)) }),
      el("button", { textContent: "Decline", onclick: () => run(db.from("follows").delete().match(match)) }));
  });
}
async function setPrivate(value) {
  if (!profiles[user.id]) return editProfile();
  if (!db) { profiles[user.id].private = value; write("tt-profiles", profiles); return render(); }
  await run(db.from("profiles").update({ private: value }).eq("id", user.id));
}
function settingsPage() {
  const section = (title, ...kids) => el("div", { className: "box" }, el("h2", { textContent: title }), ...kids);
  const choice = (name, text, on, pick) => el("button", { className: "choice" + (on ? " on" : ""), onclick: pick },
    el("span", {}, el("b", { textContent: name }), el("small", { textContent: text })), el("i", { textContent: on ? "●" : "○" }));
  const theme = document.documentElement.dataset.theme, hidden = !!(user && profiles[user.id]?.private);
  return [
    section("Account", el("p", { className: "soft", textContent: user?.email || (user ? "Guest account" : "Not signed in") }),
      user && db ? button("share", "Sign out", signOut) : button("user", "Sign in", openAccount, "primary"),
      db && user && !user.email && button("user", "Add email", openAccount)),
    section("Theme", choice("Light", "Bright background", theme === "light", () => pickTheme("light")),
      choice("Dark", "Easier on the eyes at night", theme === "dark", () => pickTheme("dark")),
      choice("Trading background", "Animated charts behind the app", animOn, () => { animOn = !animOn; write("tt-anim", animOn); render(); })),
    user && section("Privacy", choice("Public account", "Anyone can see your posts", !hidden, () => setPrivate(false)),
      choice("Private account", "Only followers you approve see your posts", hidden, () => setPrivate(true)))
  ].filter(Boolean);
}
function alerts() {
  const list = posts.filter(p => user && (p.user_id || "me") === user.id).flatMap(p => {
    const others = p.likes.filter(l => l.user_id !== user.id).length;
    return [others && `${others} liked your post: ${p.body.slice(0, 40)}`,
      ...p.comments.filter(c => db ? c.user_id !== user.id : false).map(c => `${c.author} replied: ${c.body.slice(0, 60)}`)].filter(Boolean);
  });
  return list.length ? list.map(empty) : [empty("No notifications yet. Likes and replies on your posts appear here.")];
}
function badge() {
  const seen = read("tt-seen", {});
  const count = user ? messages.filter(m => m.recipient === user.id && m.id > (seen[m.sender] || 0)).length : 0;
  document.querySelectorAll("[data-view=messages]").forEach(b => {
    if (count) b.dataset.badge = count > 9 ? "9+" : count;
    else delete b.dataset.badge;
  });
  document.title = (count ? `(${count > 9 ? "9+" : count}) ` : "") + "Trade Talk";
}
function render() {
  const q = query.toLowerCase().replace("$", "");
  const shown = posts.filter(p => {
    const text = `${p.body} ${p.ticker} ${p.author}`.toLowerCase();
    return text.includes(q) && (!group || new RegExp(group).test(text))
      && (view !== "saved" || saved.includes(p.id)) && (view !== "mine" || (user && (p.user_id || "me") === user.id));
  });
  let items = shown.length ? shown.map(card) : [empty(view === "home" && !q && !group ? "No posts yet. Share the first idea." : "Nothing here yet.")];
  if (view === "explore") { const found = posts.filter(hasMedia); items = found.length ? [el("div", { className: "grid" }, ...found.map(tile))] : [empty("No photos or videos yet.")]; }
  if (view === "post") items = [el("button", { textContent: "Back to Explore", onclick: () => go("explore") }), ...posts.filter(p => p.id === openId).map(card)];
  if (view === "home" && (q || group)) items.unshift(el("button", { textContent: "Show all posts", onclick: () => go("home") }));
  if (view === "messages") items = inbox();
  if (view === "alerts") items = [...requests(), ...alerts()];
  if (view === "settings") items = settingsPage();
  if (view === "groups") items = TOPICS.map(([i, label, words]) => button(i, label + " community", () => { view = "home"; group = words; render(); }, "box item"));
  if (view === "markets") items = [];
  document.body.dataset.view = view;
  setTimeout(watchlist);
  $("composer").hidden = $("topics").hidden = view !== "home";
  if (view === "mine") items = user ? profilePage(user.id, user.name) : [button("user", "Sign in to see your profile", openAccount, "primary")];
  if (view === "user") items = [el("button", { textContent: "Back", onclick: () => go("home") }), ...profilePage(who.id, who.name)];
  $("feed").replaceChildren(...items);
  document.body.classList.toggle("chatting", view === "messages" && !!peer);
  document.querySelector("nav [data-view=mine] > :first-child:not(span:last-child)")?.replaceWith(user ? face(user.id, user.name) : icon("user"));
  badge();
  if ($("sheet").open) drawSheet();
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === view));
}

TOPICS.forEach(([i, label, words]) => $("topics").append(button(i, label, () => { group = group === words ? "" : words; render(); })));
document.querySelectorAll("[data-icon]").forEach(e => e.prepend(icon(e.dataset.icon)));

async function upload(file) {
  const video = file.type.startsWith("video/");
  if (file.size > (video ? 50 : 5) * 1024 * 1024) throw new Error(video ? "Choose a video under 50 MB." : "Choose a photo under 5 MB.");
  if (!db) return new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(file); });
  const path = `${user.id}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
  const { error } = await db.storage.from("photos").upload(path, file);
  if (error) throw error;
  return db.storage.from("photos").getPublicUrl(path).data.publicUrl;
}
$("photo").onchange = () => $("fileName").textContent = $("photo").files[0]?.name.slice(0, 16) || "Photo / video";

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
    if (ok) { ["body", "ticker", "mood", "photo"].forEach(id => $(id).value = ""); $("photo").onchange(); $("count").textContent = "0 / 1000"; $("compose").close(); }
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
  if (user.email && !await ask("Sign out of Trade Talk?", "Sign out")) return;
  if (!user.email && !await ask("Guest accounts can't be recovered after signing out.", "Sign out")) return;
  const { error } = await db.auth.signOut();
  if (error) return say(error.message);
  $("auth").close();
}
$("signin").onclick = () => authenticate(false);
$("signup").onclick = () => authenticate(true);
$("signout").onclick = signOut;
$("password").onkeydown = e => { if (e.key === "Enter") authenticate(false); };
$("close").onclick = () => $("auth").close();
function openProfile(id, name) { who = { id, name }; tab = "Posts"; view = "user"; render(); scrollTo(0, 0); }
function follow(id) {
  if (needUser()) return;
  const mine = follows.some(f => f.follower === user.id && f.following === id);
  if (db) return run(mine ? db.from("follows").delete().match({ follower: user.id, following: id }) : db.from("follows").insert({ following: id }));
  follows = mine ? follows.filter(f => f.following !== id) : [...follows, { follower: user.id, following: id }];
  write("tt-follows", follows); render();
}
function profilePage(id, fallback) {
  const info = profiles[id] || {}, own = user?.id === id;
  const theirs = posts.filter(p => (p.user_id || "me") === id);
  const name = info.name || (own ? user.name : fallback);
  const cover = el("div", { className: "cover" }, info.cover && el("img", { src: info.cover, alt: "" }));
  const stat = (number, label) => el("button", { className: "plain stat2", onclick: () => locked || showPeople(id, label) }, el("b", { textContent: number }), " " + label);
  const link = follows.find(f => f.follower === user?.id && f.following === id), followed = !!link;
  const accepted = follows.filter(f => f.accepted !== false), locked = info.private && !own && !(link && link.accepted !== false);
  const shareProfile = () => share({ author: name, body: "profile " + location.origin + location.pathname + "#u=" + id });
  const lists = { Posts: theirs, Replies: posts.filter(p => p.comments.some(c => db ? c.user_id === id : c.author === user?.name)),
    Media: theirs.filter(hasMedia), Likes: posts.filter(p => p.likes.some(l => l.user_id === id)) };
  const list = lists[tab];
  return [el("div", { className: "box profile" }, cover, face(id, name),
    el("h2", { textContent: name }),
    el("div", { className: "soft", textContent: info.username ? "@" + info.username : "" }),
    el("p", { textContent: info.bio || "" }),
    el("div", { className: "row soft" },
      info.job && el("span", { textContent: info.job }),
      info.location && el("span", { textContent: info.location }),
      info.birthday && el("span", { textContent: "Born " + new Date(info.birthday + "T00:00").toLocaleDateString([], { dateStyle: "long" }) }),
      info.link?.startsWith("https://") && el("a", { href: info.link, textContent: info.link.slice(8), target: "_blank", rel: "noopener noreferrer" }),
      info.joined && el("span", { textContent: "Joined " + new Date(info.joined).toLocaleDateString([], { month: "long", year: "numeric" }) })),
    el("div", { className: "row" }, stat(accepted.filter(f => f.follower === id).length, "Following"), stat(accepted.filter(f => f.following === id).length, "Followers")),
    el("div", { className: "row pair" }, ...(own
      ? [button("share", "Share", shareProfile), button("user", "Edit profile", editProfile)]
      : [button("chat", "Message", () => { if (needUser()) return; if (!db) { $("notice").textContent = "Messages need Supabase connected."; return; } peer = { id, name }; go("messages"); }),
         button(followed ? "user" : "plus", link?.accepted === false ? "Requested" : followed ? "Following" : "Follow", () => follow(id), followed ? "" : "primary")]))),
    el("div", { className: "tabs" }, ...Object.keys(lists).map(t => el("button", { textContent: t, className: t === tab ? "on" : "", onclick: () => { tab = t; render(); } }))),
    ...(locked ? [empty("This account is private. Follow to see their posts.")] : list.length ? list.map(card) : [empty("Nothing here yet.")])];
}
function editProfile() {
  const mine = profiles[user.id] || {};
  ["name", "job", "link", "location", "birthday"].forEach(k => $("p-" + k).value = mine[k] || ""); $("cover").value = "";
  $("username").value = mine.username || ""; $("bio").value = mine.bio || "";
  $("pic").value = ""; cropped = {}; $("coverView").src = mine.cover || ""; $("picView").src = mine.avatar || ""; $("editMsg").textContent = "";
  $("edit").showModal();
}
$("cancel").onclick = () => $("edit").close();
$("save").onclick = async () => {
  const username = $("username").value.trim().toLowerCase(), file = cropped.pic;
  const fail = text => { $("editMsg").textContent = text; $("save").disabled = false; };
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return fail("Username: 3 to 20 letters, numbers or _");
  if (file && !file.type.startsWith("image/")) return fail("Choose an image.");
  $("save").disabled = true;
  try {
    const banner = cropped.cover, typed = $("p-link").value.trim(), link = typed && "https://" + typed.replace(/^https?:\/\//, "");
    const profile = { ...profiles[user.id], id: user.id, username, name: $("p-name").value.trim(), job: $("p-job").value.trim(), link, location: $("p-location").value.trim(), birthday: $("p-birthday").value || null,
      cover: banner ? await upload(banner) : profiles[user.id]?.cover || "", bio: $("bio").value.trim(), avatar: file ? await upload(file) : profiles[user.id]?.avatar || "" };
    if (db) {
      const { error } = await db.from("profiles").upsert(profile);
      if (error) return fail(error.code === "23505" ? "That username is taken." : error.message);
    }
    profiles[user.id] = profile;
    if (!db) write("tt-profiles", profiles);
    else await load();
    $("edit").close(); $("save").disabled = false; render();
  } catch (e) { fail(e.message); }
};
document.querySelectorAll(".new").forEach(b => b.onclick = () => { $("drawer").close(); openCompose(); });
document.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { $("drawer").close(); peer = null; go(b.dataset.view); });
$("menu").onclick = () => $("drawer").showModal();
$("drawer").onclick = e => { if (e.target === $("drawer")) $("drawer").close(); };
const setTheme = t => document.documentElement.dataset.theme = t;
setTheme(read("tt-theme", "light"));
const pickTheme = t => { setTheme(t); write("tt-theme", t); shownMini = ""; render(); };
if (db) db.auth.onAuthStateChange((_, s) => {
  user = s ? { id: s.user.id, name: s.user.user_metadata.name, email: s.user.email } : null;
  peer = null; messages = []; announce();
  render(); setTimeout(load);
});
if (location.hash.startsWith("#u=")) { who = { id: location.hash.slice(3), name: "Trader" }; view = "user"; }
load();

// Live count of devices that have the app open and visible.
if (db) {
  let device = read("tt-device", null);
  if (!device) write("tt-device", device = crypto.randomUUID());
  const room = db.channel("online", { config: { presence: { key: device } } });
  let joined = false;
  announce = () => { if (joined && !document.hidden) room.track({ uid: user?.id }); };
  room.on("presence", { event: "sync" }, () => {
    const state = room.presenceState();
    online = new Set(Object.values(state).flat().map(x => x.uid));
    document.querySelectorAll("[data-status]").forEach(e => e.textContent = statusOf(e.dataset.status));
    document.querySelectorAll(".online").forEach(e => e.textContent = Object.keys(state).length + " online");
  }).subscribe(status => { if (status === "SUBSCRIBED") { joined = true; announce(); } });
  document.addEventListener("visibilitychange", () => document.hidden ? room.untrack() : announce());
  // Check for new messages, keeping anything half typed.
  setInterval(async () => {
    if (!user) return;
    if (view === "messages") {
      const { data: seen } = await db.from("profiles").select("id,last_seen");
      (seen || []).forEach(x => { if (profiles[x.id]) profiles[x.id].last_seen = x.last_seen; });
      document.querySelectorAll("[data-status]").forEach(e => e.textContent = statusOf(e.dataset.status));
    }
    const { data } = await db.from("messages").select("*").order("id");
    if (!data || data.length === messages.length) return;
    const draft = $("draft"), text = draft?.value, typing = draft && document.activeElement === draft;
    messages = data;
    if (view !== "messages") return badge();
    render();
    if (draft && $("draft")) { $("draft").value = text; if (typing) $("draft").focus(); scrollTo(0, document.body.scrollHeight); }
  }, 4000);
}

// Reload when a new version has been deployed and the person returns to the app.
const version = () => Promise.all(["index.html", "app.js", "style.css", "config.js"].map(file =>
  fetch(file, { method: "HEAD", cache: "no-store" }).then(r => r.headers.get("etag")))).then(String);
const started = version().catch(() => null);
document.addEventListener("visibilitychange", async () => {
  const typing = $("body").value || $("draft")?.value || document.querySelector("dialog[open]:modal");
  if (document.hidden || typing) return;
  try { const first = await started; if (first && first !== await version()) location.reload(); } catch { /* offline */ }
});

// Watchlist. Crypto: Binance (live). Forex: Frankfurter (daily). Others: TradingView widget in Details.
const PAIRS = {};
const add = (symbol, data) => PAIRS[symbol] = data;
"BTC:Bitcoin ETH:Ethereum SOL:Solana BNB:BNB XRP:XRP ADA:Cardano DOGE:Dogecoin TRX:Tron AVAX:Avalanche LINK:Chainlink DOT:Polkadot LTC:Litecoin BCH:Bitcoin-Cash SHIB:Shiba-Inu UNI:Uniswap ATOM:Cosmos XLM:Stellar NEAR:Near APT:Aptos SUI:Sui ARB:Arbitrum OP:Optimism PEPE:Pepe TON:Toncoin ETC:Ethereum-Classic FIL:Filecoin ICP:Internet-Computer INJ:Injective AAVE:Aave HBAR:Hedera ALGO:Algorand SEI:Sei"
  .split(" ").forEach(x => { const [c, n] = x.split(":"); add(c + "USDT", { type: "Crypto", name: n.replaceAll("-", " ") + " / USDT", coin: c.toLowerCase() }); });
"EURUSD GBPUSD USDJPY AUDUSD USDCAD USDCHF NZDUSD EURGBP EURJPY GBPJPY EURAUD EURCHF EURCAD EURNZD GBPAUD GBPCAD GBPCHF GBPNZD AUDJPY AUDCAD AUDCHF AUDNZD CADJPY CADCHF CHFJPY NZDJPY NZDCAD NZDCHF"
  .split(" ").forEach(x => add(x, { type: "Forex", name: x.slice(0, 3) + " / " + x.slice(3), tv: "FX:" + x, yf: x + "=X" }));
[["XAUUSD", "Gold", "OANDA:XAUUSD", "GC=F"], ["XAGUSD", "Silver", "OANDA:XAGUSD", "SI=F"], ["XPTUSD", "Platinum", "OANDA:XPTUSD", "PL=F"], ["XCUUSD", "Copper", "OANDA:XCUUSD", "HG=F"], ["USOIL", "WTI crude oil", "OANDA:WTICOUSD", "CL=F"], ["UKOIL", "Brent crude oil", "OANDA:BCOUSD", "BZ=F"], ["NATGAS", "Natural gas", "OANDA:NATGASUSD", "NG=F"]]
  .forEach(([x, name, tv, yf]) => add(x, { type: "Commodity", name, tv, yf }));
[["SPX500", "S&P 500", "FOREXCOM:SPXUSD", "^GSPC"], ["NAS100", "Nasdaq 100", "FOREXCOM:NSXUSD", "^NDX"], ["US30", "Dow Jones", "FOREXCOM:DJI", "^DJI"], ["GER40", "DAX 40", "INDEX:DEU40", "^GDAXI"], ["UK100", "FTSE 100", "FOREXCOM:UKXGBP", "^FTSE"], ["JPN225", "Nikkei 225", "INDEX:NKY", "^N225"], ["DXY", "US Dollar Index", "TVC:DXY", "DX-Y.NYB"]]
  .forEach(([x, name, tv, yf]) => add(x, { type: "Index", name, tv, yf }));

let list = read("tt-watch", ["BTCUSDT", "ETHUSDT", "SOLUSDT", "EURUSD", "USDJPY", "XAUUSD", "USOIL", "SPX500"]).filter(x => PAIRS[x]);
let picked = list[0] || "BTCUSDT", editing = false, quotes = {}, shownMini = "", started2 = false;
const digits = n => n.toLocaleString("en-US", { minimumFractionDigits: n < 10 ? 4 : 2, maximumFractionDigits: n < 0.01 ? 8 : n < 10 ? 5 : 2 });
const percent = q => q ? (q.change >= 0 ? "+" : "") + q.change.toFixed(2) + "%" : "—";
const tone = q => !q ? "flat" : q.change >= 0 ? "bull" : "bear";
function logo(symbol) {
  const pair = PAIRS[symbol], img = src => el("img", { src, alt: "", onerror: e => e.target.remove() });
  const flag = code => img(`https://flagcdn.com/w40/${{ EUR: "eu", GBP: "gb", USD: "us", JPY: "jp", AUD: "au", CAD: "ca", CHF: "ch", NZD: "nz" }[code]}.png`);
  return el("span", { className: "logo2 " + pair.type }, el("em", { textContent: symbol[0] }),
    ...(pair.coin ? [img(`https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/svg/color/${pair.coin}.svg`)]
      : pair.type === "Forex" ? [flag(symbol.slice(0, 3)), flag(symbol.slice(3))] : []));
}
const json = async url => { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); };
async function prices() {
  const crypto_ = [...new Set([...list, picked])].filter(x => PAIRS[x].coin);
  try {
    if (crypto_.length) (await json("https://data-api.binance.vision/api/v3/ticker/24hr?symbols=" + encodeURIComponent(JSON.stringify(crypto_))))
      .forEach(t => quotes[t.symbol] = { last: +t.lastPrice, change: +t.priceChangePercent, diff: +t.priceChange, high: +t.highPrice, low: +t.lowPrice, vol: +t.quoteVolume });
  } catch { /* keep the last prices */ }
  const others = [...new Set([...list, picked])].filter(x => PAIRS[x].yf);
  if (others.length) try {
    const data = await json("/api/quotes?s=" + encodeURIComponent(others.map(x => PAIRS[x].yf).join(",")));
    others.forEach(x => { if (data[PAIRS[x].yf]) quotes[x] = data[PAIRS[x].yf]; });
  } catch { /* price service unavailable */ }
  if ([...list, picked].some(x => PAIRS[x].type === "Forex" && !quotes[x])) try {
    const from = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const { rates } = await json(`https://api.frankfurter.dev/v1/${from}..?base=USD&symbols=EUR,GBP,JPY,AUD,CAD,CHF,NZD`);
    const days = Object.keys(rates).sort().map(d => ({ USD: 1, ...rates[d] }));
    for (const x in PAIRS) if (PAIRS[x].type === "Forex" && !quotes[x]) {
      const points = days.map(r => r[x.slice(3)] / r[x.slice(0, 3)]), last = points.at(-1), before = points.at(-2);
      quotes[x] = { last, diff: last - before, change: (last / before - 1) * 100, points };
    }
  } catch { /* forex rates unavailable */ }
  drawList(); drawDetail();
}
function drawList() {
  $("wrows").replaceChildren(...list.map(x => {
    const q = quotes[x];
    return el("button", { className: "wrow" + (x === picked ? " on" : ""), onclick: () => {
        if (editing) { list = list.filter(y => y !== x); write("tt-watch", list); return drawList(); }
        picked = x; drawList(); drawDetail(); prices();
      } }, logo(x), el("b", { textContent: x }), el("span", { textContent: q ? digits(q.last) : "—" }),
      el("span", { className: editing ? "bear" : tone(q), textContent: editing ? "Remove" : percent(q) }),
      ...[q?.high && digits(q.high), q?.low && digits(q.low), q?.vol && compact(q.vol)].map(v => el("span", { className: "x", textContent: v || "—" })));
  }));
}
function spark(points, up) {
  const low = Math.min(...points), span = Math.max(...points) - low || 1;
  const line = points.map((p, i) => `${(i / (points.length - 1) * 300).toFixed(1)},${(65 - (p - low) / span * 60).toFixed(1)}`).join(" ");
  const color = up ? "#12b886" : "#f0506e";
  return el("div", { className: "spark", innerHTML: `<svg viewBox="0 0 300 70" preserveAspectRatio="none"><polygon points="0,70 ${line} 300,70" fill="${color}22"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>` });
}
async function drawDetail() {
  const symbol = picked, pair = PAIRS[symbol], q = quotes[symbol], box = $("wdetail");
  const head = el("div", { className: "row" }, logo(symbol), el("span", {}, el("b", { textContent: symbol }), el("small", { textContent: pair.name + " · " + pair.type })));
  if ((pair.type === "Commodity" || pair.type === "Index") && !q) {
    if (shownMini === symbol) return;
    shownMini = symbol;
    const widget = el("div", { className: "tradingview-widget-container" }, el("div", { className: "tradingview-widget-container__widget" }),
      el("script", { src: "https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js", async: true,
        textContent: JSON.stringify({ symbol: pair.tv, width: "100%", height: 200, colorTheme: document.documentElement.dataset.theme, isTransparent: true, dateRange: "1D", locale: "en" }) }));
    return box.replaceChildren(head, widget);
  }
  shownMini = "";
  let points = q?.points;
  if (pair.coin) try { points = (await json(`https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=30m&limit=48`)).map(k => +k[4]); } catch { /* no chart */ }
  if (symbol !== picked) return;
  const stat = (label, value) => el("div", { className: "stat" }, el("span", { textContent: label }), el("b", { textContent: value }));
  box.replaceChildren(head, ...(q ? [el("div", { className: "price", textContent: digits(q.last) }),
    el("div", { className: tone(q), textContent: `${q.diff >= 0 ? "+" : ""}${digits(q.diff)}  ${percent(q)}` }),
    points && spark(points, q.change >= 0),
    stat("Open", digits(q.last - q.diff)),
    q.high ? stat("High", digits(q.high)) : stat("Source", "Reference rate"),
    q.low ? stat("Low", digits(q.low)) : null,
    q.vol ? stat("Volume (USDT)", compact(q.vol)) : null].filter(Boolean) : [el("p", { className: "soft", textContent: "Price unavailable right now." })]));
}
function watchlist() {
  if (started2 || !$("wrows").closest("aside").offsetParent) return;
  started2 = true;
  drawList(); drawDetail(); prices();
  setInterval(() => { if (!document.hidden) prices(); }, 15000);
}
$("wedit").onclick = () => { editing = !editing; drawList(); };
$("wadd").onclick = () => { $("find").value = ""; drawPicker(); $("pairs").showModal(); };
function drawPicker() {
  const q = $("find").value.toLowerCase();
  $("pairlist").replaceChildren(...Object.keys(PAIRS).filter(x => (x + PAIRS[x].name + PAIRS[x].type).toLowerCase().includes(q)).map(x =>
    el("button", { className: "wrow pick", onclick: () => {
        list = list.includes(x) ? list.filter(y => y !== x) : [...list, x]; write("tt-watch", list); drawPicker(); drawList(); prices();
      } }, logo(x), el("b", { textContent: x }), el("span", { textContent: PAIRS[x].type }), el("span", { textContent: list.includes(x) ? "✓" : "+" }))));
}
$("find").oninput = drawPicker;
$("done").onclick = () => $("pairs").close();
addEventListener("resize", watchlist);

function showPeople(id, label) {
  const following = label === "Following";
  const ids = follows.filter(f => f.accepted !== false && (following ? f.follower : f.following) === id).map(f => following ? f.following : f.follower);
  const known = x => profiles[x]?.name || (user?.id === x && user.name) || posts.find(p => p.user_id === x)?.author || "Trader";
  $("ptitle").textContent = label;
  $("plist").replaceChildren(...(ids.length ? ids.map(x => el("button", { className: "chatrow", onclick: () => { $("people").close(); openProfile(x, known(x)); } },
    face(x, known(x)), el("span", {}, el("b", { textContent: known(x) }), el("small", { textContent: profiles[x]?.username ? "@" + profiles[x].username : "" }))))
    : [el("p", { className: "soft", textContent: following ? "Not following anyone yet." : "No followers yet." })]));
  $("people").showModal();
}
$("pclose").onclick = () => $("people").close();
// Drag and zoom to fit a profile photo or banner.
function crop(id, file) {
  const image = new Image(), canvas = $("canvas"), pen = canvas.getContext("2d");
  canvas.width = id === "pic" ? 400 : 1200; canvas.height = 400;
  canvas.className = id;
  let x = 0, y = 0, last = null;
  const draw = () => {
    const scale = Math.max(canvas.width / image.width, canvas.height / image.height) * $("zoom").value;
    const w = image.width * scale, h = image.height * scale;
    x = Math.min(0, Math.max(canvas.width - w, x)); y = Math.min(0, Math.max(canvas.height - h, y));
    pen.fillStyle = "#fff"; pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, x, y, w, h);
  };
  const size = () => Math.max(canvas.width / image.width, canvas.height / image.height);
  image.onload = () => {
    $("zoom").value = 1;
    x = (canvas.width - image.width * size()) / 2; y = (canvas.height - image.height * size()) / 2;
    draw(); $("crop").showModal();
  };
  let zoom = 1;
  $("zoom").oninput = () => {
    const next = +$("zoom").value, ratio = next / zoom;
    x = canvas.width / 2 - (canvas.width / 2 - x) * ratio; y = canvas.height / 2 - (canvas.height / 2 - y) * ratio;
    zoom = next; draw();
  };
  canvas.onpointerdown = e => { last = e; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointerup = canvas.onpointercancel = () => last = null;
  canvas.onpointermove = e => {
    if (!last) return;
    const unit = canvas.width / canvas.clientWidth;
    x += (e.clientX - last.clientX) * unit; y += (e.clientY - last.clientY) * unit;
    last = e; draw();
  };
  $("apply").onclick = () => canvas.toBlob(blob => {
    cropped[id] = new File([blob], id + ".jpeg", { type: "image/jpeg" });
    $(id + "View").src = URL.createObjectURL(blob);
    $("crop").close();
  }, "image/jpeg", 0.9);
  image.onerror = () => $("editMsg").textContent = "That image couldn't be opened.";
  image.src = URL.createObjectURL(file);
}
$("uncrop").onclick = () => $("crop").close();
for (const id of ["cover", "pic"]) $(id).onchange = () => { const f = $(id).files[0]; if (f) crop(id, f); $(id).value = ""; };

$("sheetClose").onclick = () => $("sheet").close();
$("sheet").onclick = e => { if (e.target === $("sheet")) $("sheet").close(); };
$("sheet").onclose = () => sheetId = null;

const saveNote = async text => { await run(db.from("profiles").update({ note: text.slice(0, 60) }).eq("id", user.id)); $("noteDialog").close(); };
$("noteSave").onclick = () => saveNote($("noteText").value.trim());
$("noteDelete").onclick = () => saveNote("");
$("noteCancel").onclick = () => $("noteDialog").close();
if (db) {
  const touch = () => { if (user && profiles[user.id]) db.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", user.id).then(() => {}); };
  setInterval(() => { if (!document.hidden) touch(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) touch(); });
}

// One full-screen animated scene: drifting aurora, a flowing market curve with a glowing fill, and floating sparks.
let animOn = read("tt-anim", true);
(function background() {
  const canvas = $("bg"), pen = canvas.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SPACING = 44;
  let W = 0, H = 0, last = 0, busy = 0, layers = [], sparks = [];
  for (const type of ["scroll", "touchmove", "wheel"]) addEventListener(type, () => busy = performance.now() + 250, { passive: true });
  const nudge = (layer, y) => y + (Math.random() - 0.5) * H * layer.wild + (layer.base * H - y) * 0.07;
  function build() {
    const ratio = innerWidth < 700 ? 0.5 : 0.75;
    W = innerWidth; H = innerHeight;
    canvas.width = W * ratio; canvas.height = H * ratio; pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    layers = [{ base: 0.78, wild: 0.07, speed: 0.18, alpha: 0.45 }, { base: 0.66, wild: 0.08, speed: 0.28, alpha: 0.7 }, { base: 0.52, wild: 0.09, speed: 0.4, alpha: 1 }]
      .map(layer => { const points = []; let y = layer.base * H; for (let i = 0; i < W / SPACING + 4; i++) points.push(y = nudge(layer, y)); return { ...layer, points, shift: 0 }; });
    sparks = Array.from({ length: Math.round(W * H / (W < 700 ? 30000 : 16000)) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 1.6, v: 0.1 + Math.random() * 0.3, t: Math.random() * 6 }));
  }
  function curve(points, shift) {
    pen.beginPath(); pen.moveTo(-shift, points[0]);
    for (let i = 1; i < points.length; i++) {
      const x = (i - 1) * SPACING - shift, mx = x + SPACING / 2, my = (points[i - 1] + points[i]) / 2;
      pen.quadraticCurveTo(x, points[i - 1], mx, my);
    }
  }
  function frame(time) {
    requestAnimationFrame(frame);
    if (document.hidden || time < busy || time - last < (W < 700 ? 42 : 33)) return;
    last = time;
    pen.clearRect(0, 0, W, H);
    if (!animOn) return;
    const dark = document.documentElement.dataset.theme === "dark";
    const c = dark ? { sky: ["#050914", "#0b1433"], blobs: ["#3b6bff", "#19e3a3", "#8a5cff"], glow: 0.3, line: ["#58b8ff", "#19e3a3"], fill: "60,140,255", fillAlpha: 0.26, spark: "#bcd2ff" }
      : { sky: ["#f4f8ff", "#e1ebff"], blobs: ["#9db9ff", "#bfe0ff", "#dcc8ff"], glow: 0.3, line: ["#0b5cff", "#0aa377"], fill: "11,92,255", fillAlpha: 0.14, spark: "#5b7fe0" };
    const sky = pen.createLinearGradient(0, 0, W * 0.4, H); sky.addColorStop(0, c.sky[0]); sky.addColorStop(1, c.sky[1]);
    pen.fillStyle = sky; pen.fillRect(0, 0, W, H);
    c.blobs.forEach((color, i) => {
      const x = W * (0.2 + i * 0.3 + 0.14 * Math.sin(time / (6000 + i * 1700) + i)), y = H * (0.3 + 0.2 * Math.cos(time / (7000 + i * 1300) + i * 2));
      const g = pen.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * 0.55);
      pen.globalAlpha = c.glow; g.addColorStop(0, color); g.addColorStop(1, "transparent"); pen.fillStyle = g; pen.fillRect(0, 0, W, H);
    });
    layers.forEach((layer, index) => {
      if (!still) { layer.shift += layer.speed; if (layer.shift >= SPACING) { layer.shift -= SPACING; layer.points.shift(); layer.points.push(nudge(layer, layer.points.at(-1))); } }
      curve(layer.points, layer.shift);
      const stroke = pen.createLinearGradient(0, 0, W, 0); stroke.addColorStop(0, c.line[0]); stroke.addColorStop(1, c.line[1]);
      pen.globalAlpha = layer.alpha; pen.lineWidth = 1.5 + index; pen.strokeStyle = stroke;
      pen.shadowColor = dark ? c.line[0] : "transparent"; pen.shadowBlur = dark && W >= 700 ? 14 : 0; pen.stroke(); pen.shadowBlur = 0;
      pen.lineTo(W + SPACING, H); pen.lineTo(-layer.shift, H); pen.closePath();
      const fill = pen.createLinearGradient(0, H * (layer.base - 0.15), 0, H);
      fill.addColorStop(0, `rgba(${c.fill},${c.fillAlpha * layer.alpha})`); fill.addColorStop(1, `rgba(${c.fill},0)`);
      pen.globalAlpha = 1; pen.fillStyle = fill; pen.fill();
    });
    pen.fillStyle = c.spark;
    for (const p of sparks) {
      if (!still) { p.y -= p.v; p.t += 0.03; if (p.y < -4) { p.y = H + 4; p.x = Math.random() * W; } }
      pen.globalAlpha = (0.25 + 0.25 * Math.sin(p.t)) * (dark ? 1 : 0.7);
      pen.beginPath(); pen.arc(p.x, p.y, p.r, 0, 6.283); pen.fill();
    }
    pen.globalAlpha = 1;
  }
  addEventListener("resize", build);
  build(); requestAnimationFrame(frame);
})();

function openCompose() {
  if (needUser()) return;
  $("compose").showModal();
  $("body").focus();
}
$("composer").onclick = openCompose;
$("composeClose").onclick = () => $("compose").close();
$("body").oninput = () => $("count").textContent = $("body").value.length + " / 1000";
$("compose").onclick = e => { if (e.target === $("compose")) $("compose").close(); };

const compact = n => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 }).format(n);
function displayName(id, fallback) { return profiles[id]?.name || profiles[id]?.username || fallback; }
function shown(p, flag, count) { return p[flag] && (p.user_id || "me") !== user?.id ? "" : count; }
// Small menus, like Instagram's.
function openActions(items) {
  $("actionList").replaceChildren(...items.map(item => el("button", { className: item.danger ? "danger2" : "", textContent: item.label,
    onclick: () => { $("actions").close(); item.fn(); } })));
  $("actions").showModal();
}
$("actionClose").onclick = () => $("actions").close();
$("actions").onclick = e => { if (e.target === $("actions")) $("actions").close(); };
function editText(title, value, max, save) {
  $("teTitle").textContent = title; $("teBox").value = value; $("teBox").maxLength = max;
  $("teSave").onclick = () => { const text = $("teBox").value.trim(); if (text) { save(text); $("textEdit").close(); } };
  $("textEdit").showModal();
}
$("teCancel").onclick = () => $("textEdit").close();
function savePost(p, fields) {
  Object.assign(p, fields); render();
  if (!db) return write("tradetalk", posts);
  db.from("posts").update(fields).eq("id", p.id).then(({ error }) => { if (error) { $("notice").textContent = error.message; load(); } });
}
function postMenu(p) {
  const toggle = (flag, label) => ({ label: (p[flag] ? "Show " : "Hide ") + label + " count", fn: () => savePost(p, { [flag]: !p[flag] }) });
  openActions([{ label: "Edit post", fn: () => editText("Edit post", p.body, 1000, body => savePost(p, { body })) },
    toggle("hide_likes", "like"), toggle("hide_comments", "comment"), toggle("hide_views", "view"),
    { label: "Delete post", danger: true, fn: () => remove(p) }]);
}
function commentMenu(p, c) {
  const sync = query => query.then(({ error }) => { if (error) { $("notice").textContent = error.message; load(); } });
  openActions([{ label: "Edit comment", fn: () => editText("Edit comment", c.body, 500, body => { c.body = body; refresh(p); if (db) sync(db.from("comments").update({ body }).eq("id", c.id)); else write("tradetalk", posts); }) },
    { label: "Delete comment", danger: true, fn: () => { p.comments = p.comments.filter(x => x !== c); refresh(p); if (db) sync(db.from("comments").delete().eq("id", c.id)); else write("tradetalk", posts); } }]);
}

// Update only the comments of one post, so the rest of the page doesn't redraw.
function uname(id, fallback) { return profiles[id]?.username || fallback; }
function refresh(p) {
  if ($("sheet").open && sheetId === p.id)
    $("sheetBody").replaceChildren(...(p.comments.length ? commentList(p) : [el("p", { className: "soft", textContent: "No comments yet. Start the conversation." })]));
  const article = document.querySelector(`article[data-id="${p.id}"]`);
  if (!article) return;
  article.querySelector(".cmlist")?.replaceChildren(...commentList(p));
  const button = article.querySelector(".act.discuss");
  if (button) {
    button.querySelector("span").textContent = shown(p, "hide_comments", p.comments.length);
    button.classList.toggle("on", !!user && p.comments.some(c => db ? c.user_id === user.id : c.author === user.name));
  }
}
