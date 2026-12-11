# Community Connect (PWA)

One installable app for your church community: messages, live stream links, pictures, social links and recaps.

**Stack:** plain HTML + CSS + JavaScript (no build step; the Supabase library is included in `vendor/`, no CDN needed) · Supabase (database, login, picture storage, live updates) · Netlify (hosting) · GitHub (code).
Render is not needed for this version. Everything runs without your own server.

## 1. Supabase (10 minutes, free plan is enough to start)
1. Create a project at supabase.com.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, click **Run**. This creates the tables, security rules and the picture bucket.
3. Open **Project Settings > API**. Copy the **Project URL** and the **anon / publishable key**.
4. Put them in `config.js`. Never use the service_role (secret) key anywhere in this project.
5. Open **Authentication > Users > Add user**. Create your own email and a strong password.
6. Back in SQL Editor run (use your email):
   `update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOU@EXAMPLE.COM');`
7. In **Authentication > Providers > Email**, turn OFF "Allow new users to sign up" so strangers cannot create accounts.

## 2. GitHub
Create a repository, upload everything in this folder (keep `index.html` at the top level), commit.

## 3. Netlify
1. Add new site > Import from Git > pick the repository.
2. Build command: leave empty. Publish directory: `.`
3. Deploy. Your permanent link is `https://your-site.netlify.app` (you can rename it or add your own domain).
Every time you push a change to GitHub, Netlify updates the site.

*Render alternative:* New > Static Site, same repo, publish directory `.`.

## 4. Installing as an app
- **Android (Chrome):** open the link, tap "Install app" at the top (or menu > Install app).
- **iPhone (Safari):** tap Share > Add to Home Screen.
Share the link on WhatsApp. People can use it in the browser or install it.

## 5. Daily use
Tap **Admin**, sign in, then:
- **Normal message:** choose "Normal message", paste text, Publish.
- **Live stream:** choose "Live stream link", paste your YouTube/Facebook live link, set status to "Live now". A red "Join live stream" banner appears at the top for everyone. Later set it to "Ended" and keep the link as a replay.
- **Picture:** attach a picture (it is resized automatically).
- **Recap:** choose "Recap", set the event date, write the summary.
- **Social links:** add them in the "Social & useful links" box.
- Untick "Publish now" to save a draft that only you can see.

## What it is not (yet)
- It does not broadcast video; it sends people to YouTube, Facebook or another stream link.
- Members cannot post or comment. Only admins publish. Say so if you want that added.
- No push notifications yet (possible next step).
- Deleting a post leaves its picture file in storage (small, can be cleaned in Supabase > Storage).
- Not yet tested against a live Supabase project, so do the setup steps above and try one post of each type.

## Files
`index.html`, `styles.css`, `app.js`, `config.js` (your keys), `manifest.webmanifest` and `sw.js` (PWA), `icons/`, `netlify.toml` (security headers), `supabase/schema.sql`.
