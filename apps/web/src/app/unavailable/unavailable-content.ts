export const UNAVAILABLE_TITLE = 'Watch is temporarily unavailable';
export const UNAVAILABLE_DESCRIPTION = 'Refresh the page to try again.';

export const UNAVAILABLE_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${UNAVAILABLE_TITLE} · Watch</title>
<style>
@font-face{font-family:"Instrument Sans";font-style:normal;font-weight:400 700;font-display:swap;src:url("/fonts/instrument-sans.woff2") format("woff2")}
:root{color-scheme:dark;--text-secondary:#A3A3A3;--text-muted:#737373;--font:"Instrument Sans",system-ui,sans-serif}
*{box-sizing:border-box}
html,body{min-height:100%;margin:0}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100svh;padding:clamp(24px,5vh,64px) max(20px,env(safe-area-inset-right)) env(safe-area-inset-bottom) max(20px,env(safe-area-inset-left));background:#000;color:#fff;font-family:var(--font);font-size:14px;-webkit-font-smoothing:antialiased;font-synthesis:none}
main{width:min(100%,400px)}
.brand{display:flex;align-items:center;width:fit-content;min-height:44px;margin-inline:auto;gap:8px;color:inherit;font-size:24px;font-weight:700;letter-spacing:-.05em;text-decoration:none}
h1{margin:24px 0 28px;text-align:center;font-size:clamp(28px,4vw,32px);font-weight:600;letter-spacing:-.035em;line-height:1.15;text-wrap:balance;overflow-wrap:anywhere}
p{margin:0;color:var(--text-secondary);text-align:center;text-wrap:pretty;overflow-wrap:anywhere}
footer{display:flex;align-items:center;gap:24px;padding:16px 0 8px;color:var(--text-muted);font-size:13px}
footer a{display:inline-flex;align-items:center;min-height:44px;color:inherit;text-decoration:none}
:focus-visible{outline:2px solid #fff;outline-offset:3px}
@media (hover:hover){footer a:hover{color:#fff;text-decoration:underline;text-underline-offset:3px}}
@media (max-height:840px){body{padding-block-start:20px}h1{margin:12px 0 20px}}
</style>
</head>
<body>
<main aria-labelledby="entry-title">
<a class="brand" href="/" aria-label="Watch home"><img src="/mark.svg" width="32" height="32" alt="">watch</a>
<h1 id="entry-title">${UNAVAILABLE_TITLE}</h1>
<p>${UNAVAILABLE_DESCRIPTION}</p>
</main>
<footer><a href="/terms">Terms</a><a href="/privacy">Privacy</a></footer>
</body>
</html>`;
