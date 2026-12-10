export const nav = () => `<nav aria-label="Main">
<a href="/" class="title-link">Chris Jarling</a>
</nav>`;

export const head = (title: string) => `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="/style.css">`;

export const layout = (title: string, body: string) => `<!doctype html>
<html lang="en">
<head>
${head(`${title} — Chris Jarling`)}
</head>
<body>
${nav()}
<main>
${body}
</main>
</body>
</html>
`;
