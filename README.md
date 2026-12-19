# chrisjarling.com

Plain static HTML. No build step, no framework, no classes.

- `public/` is the web root, served as-is by nginx.
- URL = folder: `public/p/<slug>/index.html` is `/p/<slug>`.
- `public/style.css` styles bare elements (`header`, `main`, `article`, `h1`, `time`, `pre`, …).

## Writing a new post

1. Copy any `public/p/<slug>/index.html` to `public/p/<new-slug>/index.html`.
2. Change `<title>`, the `<h1>`, the `<time datetime="YYYY-MM-DD">` and the body (`<p>`, `<h2>`, `<ul>`, `<blockquote>`, `<pre><code>`, `<img>`).
3. Add a line to the top of `public/posts/index.html`:
   `<li><a href="/p/<new-slug>">Title</a> <time datetime="YYYY-MM-DD">YYYY-MM-DD</time></li>`

Notes (`/notes`), bookmarks (`/bookmarks`) and books (`/books`) work the same way. An unlisted page is simply one that isn't linked from its index.

Preview locally: `python3 -m http.server -d public 3000` (or `docker compose up --build`).

## Deploy

Pushing to `main` builds the `Dockerfile` (nginx serving `public/`), pushes `ghcr.io/plsr/website:latest` and calls the Coolify webhook. Old post URLs are redirected in `nginx.conf`.
