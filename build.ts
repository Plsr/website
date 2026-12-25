// Tiny SSG: content/**/*.md → dist/, pages/**/*.html → dist/ (nav/footer markers), static/ → dist/.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import hljs from "highlight.js";
import { Marked } from "marked";
import { markedHighlight } from "marked-highlight";
import markedFootnote from "marked-footnote";
import { layout, nav } from "./templates.ts";

export const OUT = "dist";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const write = (path: string, html: string) => {
  mkdirSync(dirname(join(OUT, path)), { recursive: true });
  writeFileSync(join(OUT, path), html);
};

// The page title is the h1, so body headings start at h2.
const md = new Marked({
  renderer: {
    heading({ tokens, depth }) {
      const level = Math.min(depth + 1, 6);
      return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
    },
  },
});
md.use(markedFootnote());
md.use(
  markedHighlight({
    emptyLangClass: "hljs",
    langPrefix: "hljs language-",
    highlight: (code, lang) =>
      hljs.getLanguage(lang)
        ? hljs.highlight(code, { language: lang }).value
        : esc(code),
  }),
);

type Entry = {
  hidden: boolean;
  slug: string;
  title: string;
  date: Date;
  url: string;
  source?: string;
  author?: string;
  reading: boolean;
  html: string;
};

function load(dir: string): Entry[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f): Entry => {
      const { data, content } = matter(readFileSync(join(dir, f), "utf8"));
      const slug = f.slice(0, -3);
      return {
        hidden: Boolean(data.hidden),
        slug,
        title: data.title ?? slug,
        date: new Date(data.date ?? 0),
        url: data.url,
        source: data.source,
        author: data.author,
        reading: Boolean(data.reading),
        html: md.parse(content) as string,
      };
    })
    .sort((a, b) => +b.date - +a.date);
}

// `hidden` entries are left out of the index. Their pages still build (direct links work),
// except for bookmarks, where hidden also means no page, as on the old site.
// ponytail: three hardcoded collections, make this a config list if more appear.
const collections = [
  {
    dir: "content/posts",
    base: "/p",
    index: "/posts",
    heading: "Posts",
    hiddenPage: true,
  },
  {
    dir: "content/bookmarks",
    base: "/bookmarks",
    index: "/bookmarks",
    heading: "Bookmarks",
    hiddenPage: false,
  },
  {
    dir: "content/notes",
    base: "/notes",
    index: "/notes",
    heading: "Notes",
    hiddenPage: true,
    feed: true,
  },
];

const FEED_PAGE_SIZE = 10;
const feedDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

// Blog-style index: full entries, newest first. Page 1 is `index`, the rest `index`/page/<n>.
function feed(index: string, base: string, heading: string, entries: Entry[]) {
  const pageCount = Math.max(1, Math.ceil(entries.length / FEED_PAGE_SIZE));
  const pageUrl = (n: number) => (n === 1 ? index : `${index}/page/${n}`);
  for (let n = 1; n <= pageCount; n++) {
    const items = entries
      .slice((n - 1) * FEED_PAGE_SIZE, n * FEED_PAGE_SIZE)
      .map((e) => {
        const url = `${base}/${e.slug}`;
        // Footnote ids repeat across entries, so make them unique per entry.
        const html = e.html.replace(
          /((?:id|href|aria-describedby)="#?)(footnote-)/g,
          `$1${e.slug}-$2`,
        );
        return `<article>
<h2><a href="${url}">${esc(e.title)}</a></h2>
<a class="date" href="${url}"><time datetime="${e.date.toISOString().slice(0, 10)}">${feedDate.format(e.date)}</time></a>
${html}</article>`;
      })
      .join("\n");
    const newer =
      n > 1 ? `<a rel="prev" href="${pageUrl(n - 1)}">← Newer</a>` : "";
    const older =
      n < pageCount
        ? `<a rel="next" href="${pageUrl(n + 1)}">Older →</a>`
        : "";
    const pagination =
      pageCount > 1
        ? `<nav class="pagination" aria-label="Pagination">${newer}<span>Page ${n} of ${pageCount}</span>${older}</nav>`
        : "";
    write(
      `${pageUrl(n)}/index.html`,
      layout(
        n === 1 ? heading : `${heading}, page ${n}`,
        `<h1>${heading}</h1><div class="feed">${items}</div>${pagination}`,
      ),
    );
  }
}

// Books: content/books/<slug>.md, `date` = date read. Index groups by year read; only books
// with a body get a detail page (and a link), the rest are plain text.
function books() {
  const byYear = new Map<number | string, string[]>();
  for (const e of load("content/books")) {
    const hasPage = e.html.trim() !== "";
    if (hasPage) {
      const by = e.author ? `<p>by ${esc(e.author)}</p>` : "";
      write(
        `/books/${e.slug}/index.html`,
        layout(
          esc(e.title),
          `<article><h1>${esc(e.title)}</h1>${by}${e.html}</article>`,
        ),
      );
    }
    const year = e.reading ? "Currently reading" : e.date.getUTCFullYear();
    const label = hasPage
      ? `<a href="/books/${e.slug}">${esc(e.title)}</a>`
      : esc(e.title);
    const author = e.author
      ? ` <span class="author">${esc(e.author)}</span>`
      : "";
    byYear.set(year, [
      ...(byYear.get(year) ?? []),
      `<li>${label}${author}</li>`,
    ]);
  }
  const body = [...byYear]
    // "Currently reading" first, then years newest first.
    .sort((a, b) =>
      typeof a[0] === "string"
        ? -1
        : typeof b[0] === "string"
          ? 1
          : +b[0] - +a[0],
    )
    .map(([y, items]) => `<h2>${y}</h2><ul>${items.join("\n")}</ul>`)
    .join("\n");
  write("/books/index.html", layout("Books", `<h1>Books</h1>${body}`));
}

// Standalone Markdown pages: content/pages/<slug>.md → /<slug>
function standalone() {
  for (const e of load("content/pages")) {
    write(
      `/${e.slug}/index.html`,
      layout(
        esc(e.title),
        `<article><h1>${esc(e.title)}</h1>${e.html}</article>`,
      ),
    );
  }
}

// One-off pages: copied as-is, with <!-- nav --> / <!-- footer --> swapped for the shared parts.
function pages(dir: string, rel = "") {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const path = join(rel, f.name);
    if (f.isDirectory()) pages(join(dir, f.name), path);
    else if (f.name.endsWith(".html")) {
      const name = path.slice(0, -5);
      const url = name === "index" ? "/" : `/${name.replace(/\/index$/, "")}`;
      const html = readFileSync(join(dir, f.name), "utf8").replace(
        "<!-- nav -->",
        nav(),
      );
      write(
        name === "index" || name.endsWith("/index")
          ? `${name}.html`
          : `${name}/index.html`,
        html,
      );
    }
  }
}
export function build() {
  rmSync(OUT, { recursive: true, force: true });
  if (existsSync("static")) cpSync("static", OUT, { recursive: true });

  for (const c of collections) {
    const entries = load(c.dir);
    for (const e of entries) {
      if (e.hidden && !c.hiddenPage) continue;
      const link = e.url
        ? `<p><a href="${e.url}">${esc(e.source ?? e.url)}</a></p>`
        : "";
      write(
        `${c.base}/${e.slug}/index.html`,
        layout(
          esc(e.title),
          `<article><h1>${esc(e.title)}</h1>${link}${e.html}</article>`,
        ),
      );
    }
    const listed = entries.filter((e) => !e.hidden);
    if (c.feed) {
      feed(c.index, c.base, c.heading, listed);
      continue;
    }
    const items = listed
      .map((e) => `<li><a href="${c.base}/${e.slug}">${esc(e.title)}</a></li>`)
      .join("\n");
    write(
      `${c.index}/index.html`,
      layout(c.heading, `<h1>${c.heading}</h1><ul>${items}</ul>`),
    );
  }

  books();
  standalone();
  pages("pages");
  console.log(`built → ${OUT}/`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
