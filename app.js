(() => {
  "use strict";
  const cfg = window.APP_CONFIG || {};
  const configured = cfg.SUPABASE_URL && !/YOUR-PROJECT/.test(cfg.SUPABASE_URL) && cfg.SUPABASE_ANON_KEY && !/YOUR_SUPABASE/.test(cfg.SUPABASE_ANON_KEY);
  const sb = configured && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  const whyOff = () => !configured ? "config.js still has the placeholder values. Paste your Supabase URL and anon key there." : !window.supabase ? "The Supabase library (vendor/supabase.js) did not load. Open the site from its Netlify link, not a preview window." : "";
  const $ = id => document.getElementById(id);
  const LABEL = { message: "Message", livestream: "Live stream", social: "Social link", media: "Picture", recap: "Recap" };
  const FILTERS = [["all", "All"], ["message", "Messages"], ["livestream", "Live"], ["social", "Social"], ["media", "Pictures"], ["recap", "Recaps"]];
  const CACHE_KEY = "cc-last-feed";
  let posts = [], links = [], filter = "all", query = "", user = null, isAdmin = false, busy = false, pendingBlob = null, existingMedia = null, adminError = "";

  const demo = [
    { id: "d1", type: "message", title: "Welcome to our community app", body: "This is demo content. Connect Supabase in config.js to publish real messages, pictures, live streams and recaps.", status: "published", created_at: new Date().toISOString() },
    { id: "d2", type: "recap", title: "How this app works", body: "Admins publish messages, live stream links, pictures, social links and recaps. Members open the app and see everything in one place.", status: "published", created_at: new Date(Date.now() - 86400000).toISOString() }
  ];

  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const safe = u => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : null; } catch { return null; } };
  const fdate = v => new Date(v).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const ftime = v => new Date(v).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  function toast(m) { const t = $("toast"); t.textContent = m; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2800); }
  function say(id, m, ok) { const e = $(id); e.textContent = m; e.classList.toggle("ok", !!ok); }
  function ext(a, text, cls) { const l = h("a", cls, text); l.href = a; l.target = "_blank"; l.rel = "noopener noreferrer"; return l; }

  /* ---------- data ---------- */
  async function load() {
    if (!configured) { posts = demo; links = []; $("status").textContent = "Demo mode: connect Supabase in config.js"; return render(); }
    if (!sb) { loadCached("Offline: showing your last saved updates"); return; }
    const [p, l] = await Promise.all([
      sb.from("posts").select("*").order("created_at", { ascending: false }).limit(150),
      sb.from("social_links").select("*").order("sort", { ascending: true })
    ]);
    if (p.error) { console.warn("Posts load failed:", p.error.message); loadCached("Could not reach the server: showing your last saved updates"); return; }
    posts = p.data || []; links = l.data || [];
    $("status").textContent = "";
    if (!isAdmin) { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ posts, links })); } catch {} }
    render(); if (isAdmin) renderAdmin();
  }
  function loadCached(msg) {
    try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); if (c) { posts = c.posts || []; links = c.links || []; } } catch {}
    $("status").textContent = msg; render();
  }

  /* ---------- public view ---------- */
  function buildChips() {
    const box = $("chips"); box.textContent = "";
    FILTERS.forEach(([k, label]) => {
      const b = h("button", "chip", label); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(filter === k));
      b.onclick = () => { filter = k; buildChips(); render(); }; box.append(b);
    });
  }
  function liveBanner() {
    const box = $("liveBox"); box.textContent = "";
    const lives = posts.filter(p => p.type === "livestream" && p.status === "published" && safe(p.url));
    const live = lives.find(p => p.stream_status === "live");
    const soon = lives.filter(p => p.stream_status === "scheduled").sort((a, b) => new Date(a.starts_at || a.created_at) - new Date(b.starts_at || b.created_at))[0];
    const p = live || soon; if (!p) return;
    const wrap = h("div", "live-banner" + (live ? "" : " soon")), t = h("div", "t"), b = h("b");
    if (live) b.append(h("span", "dot"));
    b.append(document.createTextNode((live ? "Live now: " : "Coming up: ") + p.title));
    t.append(b, h("small", "", live ? (p.body || "Tap to join the live stream") : (p.starts_at ? ftime(p.starts_at) : "Stream link ready")));
    wrap.append(t, ext(safe(p.url), live ? "Join live stream ↗" : "Open stream link ↗", "btn " + (live ? "live" : "solid")));
    box.append(wrap);
  }
  function cta(p) {
    const u = safe(p.url); if (!u) return null;
    if (p.type === "livestream") return ext(u, p.stream_status === "ended" ? "Watch replay ↗" : p.stream_status === "live" ? "Join live stream ↗" : "Open stream link ↗", "btn " + (p.stream_status === "live" ? "live" : "solid"));
    return ext(u, p.type === "social" ? "Open link ↗" : "Read more ↗", "btn solid");
  }
  function card(p) {
    const c = h("article", "post");
    if (p.media_url && safe(p.media_url)) { const i = h("img", "pic"); i.src = p.media_url; i.alt = p.title; i.loading = "lazy"; c.append(i); }
    const b = h("div", "pb"), m = h("div", "meta"), left = h("span");
    left.append(h("span", "tag t-" + p.type, LABEL[p.type] || "Update"));
    if (p.status === "draft") left.append(h("span", "tag draft", "Draft"));
    const when = p.type === "recap" && p.event_date ? fdate(p.event_date) : fdate(p.created_at);
    m.append(left, h("span", "", when)); b.append(m, h("h3", "", p.title));
    if (p.body) b.append(h("p", "", p.body));
    const a = cta(p); if (a) b.append(a);
    c.append(b); return c;
  }
  function render() {
    liveBanner();
    const q = query.toLowerCase();
    const list = posts.filter(p => (p.status === "published" || isAdmin) && (filter === "all" || p.type === filter) && ((p.title + " " + (p.body || "")).toLowerCase().includes(q)));
    const feed = $("feed"); feed.textContent = "";
    if (!list.length) feed.append(h("div", "empty", posts.length ? "No matching updates." : "Nothing here yet. Please check back soon."));
    list.forEach(p => feed.append(card(p)));
    const box = $("links"); box.textContent = "";
    links.forEach(l => { const u = safe(l.url); if (u) box.append(ext(u, l.label)); });
    $("linksBox").hidden = !box.childNodes.length;
  }

  /* ---------- admin ---------- */
  async function checkSession() {
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    user = data.session?.user || null; isAdmin = false; adminError = "";
    if (user) {
      // maybeSingle() returns null (not an error) when no row is visible
      const r = await sb.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (r.error) adminError = "Profile check failed: " + r.error.message;
      else if (!r.data) adminError = "No profile row found for this user, or RLS is hiding it.";
      else if (r.data.role !== "admin") adminError = "Role is '" + r.data.role + "', not 'admin'.";
      isAdmin = r.data?.role === "admin";
      if (!isAdmin) { console.warn("Admin check failed:", adminError); await sb.auth.signOut(); user = null; }
    }
    showAdminState();
  }
  function showAdminState() {
    $("loginView").hidden = isAdmin; $("panelView").hidden = !isAdmin;
    $("who").textContent = isAdmin && user ? "Signed in as " + user.email : "";
  }
  function renderAdmin() {
    const box = $("adminPosts"); box.textContent = "";
    posts.forEach(p => {
      const r = h("div", "arow"), t = h("div", "tx");
      t.append(h("b", "", p.title), h("small", "", (LABEL[p.type] || p.type) + " · " + (p.status === "draft" ? "Draft" : "Published") + " · " + fdate(p.created_at)));
      const e = h("button", "btn line small", "Edit"); e.onclick = () => editPost(p);
      const d = h("button", "btn line small", "Delete"); d.onclick = () => confirmDelete(d, p);
      r.append(t, e, d); box.append(r);
    });
    if (!posts.length) box.append(h("p", "muted", "No posts yet."));
    const lb = $("adminLinks"); lb.textContent = "";
    links.forEach(l => {
      const r = h("div", "arow"), t = h("div", "tx"); t.append(h("b", "", l.label), h("small", "", l.url));
      const d = h("button", "btn line small", "Remove");
      d.onclick = async () => { const x = await sb.from("social_links").delete().eq("id", l.id); if (x.error) return toast(x.error.message); toast("Link removed"); load(); };
      r.append(t, d); lb.append(r);
    });
  }
  function confirmDelete(btn, p) {
    btn.textContent = "Tap to confirm";
    btn.onclick = async () => {
      const x = await sb.from("posts").delete().eq("id", p.id);
      if (x.error) return toast(x.error.message);
      toast("Post deleted"); load();
    };
  }
  function typeFields() {
    const t = $("type").value;
    $("liveFields").hidden = t !== "livestream"; $("recapField").hidden = t !== "recap";
    $("urlLabel").firstChild.textContent = t === "livestream" ? "Live stream link " : t === "social" ? "Social link " : "Link (optional) ";
  }
  function resetForm() {
    $("postForm").reset(); $("postId").value = ""; existingMedia = null; pendingBlob = null; $("preview").hidden = true;
    $("formTitle").textContent = "New post"; $("saveBtn").textContent = "Publish"; $("cancelEdit").hidden = true; typeFields();
  }
  function editPost(p) {
    $("postId").value = p.id; $("type").value = p.type; $("title").value = p.title; $("body").value = p.body || ""; $("url").value = p.url || "";
    $("streamStatus").value = p.stream_status || "scheduled"; $("startsAt").value = p.starts_at ? new Date(new Date(p.starts_at) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
    $("eventDate").value = p.event_date || ""; $("published").checked = p.status === "published";
    existingMedia = p.media_url || null; if (existingMedia) { $("preview").src = existingMedia; $("preview").hidden = false; }
    $("formTitle").textContent = "Edit post"; $("saveBtn").textContent = "Save changes"; $("cancelEdit").hidden = false; typeFields();
    $("postForm").scrollIntoView({ behavior: "smooth" });
  }
  function resizeImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const s = Math.min(1, 1400 / Math.max(im.width, im.height)), cv = document.createElement("canvas");
        cv.width = Math.round(im.width * s); cv.height = Math.round(im.height * s);
        cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        cv.toBlob(b => b ? res(b) : rej(new Error("Could not process picture")), "image/jpeg", .82);
      };
      im.onerror = () => rej(new Error("That file is not a readable picture")); im.src = url;
    });
  }
  async function savePost(e) {
    e.preventDefault(); if (busy || !isAdmin) return;
    const u = $("url").value.trim();
    if (u && !safe(u)) return say("postMsg", "The link must start with http:// or https://");
    if ($("type").value === "livestream" && !u) return say("postMsg", "Add the live stream link.");
    busy = true; $("saveBtn").disabled = true; say("postMsg", "Saving…");
    try {
      let media = existingMedia;
      if (pendingBlob) {
        const path = user.id + "/" + crypto.randomUUID() + ".jpg";
        const up = await sb.storage.from("community-media").upload(path, pendingBlob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        media = sb.storage.from("community-media").getPublicUrl(path).data.publicUrl;
      }
      const type = $("type").value;
      const row = {
        type, title: $("title").value.trim(), body: $("body").value.trim(), url: u || null, media_url: media,
        status: $("published").checked ? "published" : "draft",
        stream_status: type === "livestream" ? $("streamStatus").value : null,
        starts_at: type === "livestream" && $("startsAt").value ? new Date($("startsAt").value).toISOString() : null,
        event_date: type === "recap" && $("eventDate").value ? $("eventDate").value : null
      };
      const id = $("postId").value;
      const r = id ? await sb.from("posts").update(row).eq("id", id) : await sb.from("posts").insert({ ...row, author_id: user.id });
      if (r.error) throw r.error;
      say("postMsg", "Saved.", true); resetForm(); await load();
    } catch (err) { say("postMsg", "Could not save: " + (err.message || err)); }
    busy = false; $("saveBtn").disabled = false;
  }

  /* ---------- wiring ---------- */
  $("search").addEventListener("input", e => { query = e.target.value.trim(); render(); });
  $("type").addEventListener("change", typeFields);
  $("cancelEdit").onclick = resetForm;
  $("postForm").addEventListener("submit", savePost);
  $("file").addEventListener("change", async e => {
    pendingBlob = null; const f = e.target.files[0]; if (!f) return;
    try { pendingBlob = await resizeImage(f); $("preview").src = URL.createObjectURL(pendingBlob); $("preview").hidden = false; say("postMsg", ""); }
    catch (err) { say("postMsg", err.message); }
  });
  $("linkForm").addEventListener("submit", async e => {
    e.preventDefault(); if (!sb || !isAdmin) return say("linkMsg", "Please sign in as an administrator.");
    const label = $("linkLabel").value.trim(), u = safe($("linkUrl").value.trim());
    if (!label || !u) return say("linkMsg", "Add a label and a valid http(s) link.");
    const r = await sb.from("social_links").insert({ label, url: u, sort: links.length });
    if (r.error) return say("linkMsg", r.error.message);
    $("linkForm").reset(); say("linkMsg", "Link added.", true); load();
  });
  $("adminBtn").onclick = () => { $("adminSheet").hidden = false; if (!sb) { $("loginMsg").textContent = whyOff(); } };
  $("closeAdmin").onclick = () => { $("adminSheet").hidden = true; };
  $("loginForm").addEventListener("submit", async e => {
    e.preventDefault(); if (!sb) return say("loginMsg", whyOff());
    say("loginMsg", "Signing in…");
    const r = await sb.auth.signInWithPassword({ email: $("email").value.trim(), password: $("password").value });
    if (r.error) return say("loginMsg", r.error.message);
    await checkSession();
    if (!isAdmin) return say("loginMsg", "This account is not an administrator." + (adminError ? " (" + adminError + ")" : ""));
    say("loginMsg", ""); $("password").value = ""; await load();
  });
  $("logoutBtn").onclick = async () => {
    if (sb) await sb.auth.signOut();
    user = null; isAdmin = false; showAdminState(); $("adminSheet").hidden = true; resetForm(); load(); toast("Signed out");
  };
  $("shareBtn").onclick = async () => {
    const d = { title: cfg.APP_NAME || "Community Connect", url: location.href.split("#")[0] };
    try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(d.url); toast("Link copied"); } } catch {}
  };

  // Install (Android/Chrome) and iPhone hint
  let deferred = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; $("installBtn").hidden = false; });
  $("installBtn").onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("installBtn").hidden = true; };
  window.addEventListener("appinstalled", () => { $("installBtn").hidden = true; });
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone) $("iosHint").hidden = false;

  // Live updates: members see new posts without refreshing.
  // Stops retrying after 3 failures so the console is not flooded.
  function subscribe() {
    if (!sb) return;
    let fails = 0, timer = null;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(load, 400); };
    const ch = sb.channel("cc-posts")
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, refresh)
      .subscribe(status => {
        if (status === "SUBSCRIBED") fails = 0;
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          if (++fails >= 3) { console.warn("Realtime unavailable, giving up:", status); sb.removeChannel(ch); }
        }
      });
  }

  $("appName").textContent = cfg.APP_NAME || "Community Connect";
  $("appTag").textContent = cfg.APP_TAGLINE || "";
  document.title = cfg.APP_NAME || "Community Connect";
  // Official logo: if you add icons/logo.png it replaces the cross in the header automatically
  const lg = new Image(); lg.onload = () => { const mk = document.querySelector(".mark"); mk.textContent = ""; mk.style.background = "transparent"; lg.alt = ""; lg.style.cssText = "width:100%;height:100%;object-fit:contain"; mk.append(lg); }; lg.src = "icons/logo.png";
  buildChips(); typeFields();
  load().then(checkSession).then(() => { if (isAdmin) load(); });
  subscribe();
  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
})();