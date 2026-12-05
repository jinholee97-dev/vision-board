const fs = require('fs'), path = require('path');
const dir = __dirname, out = path.join(dir, '..', 'docs'), rd = f => fs.readFileSync(path.join(dir, f), 'utf8');
const HEAD = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vision Board</title>
<meta name="theme-color" content="#0b0908">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="Vision Board">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400..800;1,6..96,400..800&family=Caveat:wght@500;600&family=Hanken+Grotesk:wght@400;500;600;700&display=swap">
`;
const css = rd('app.css'), js = rd('app.js');
const seed = JSON.stringify(JSON.parse(rd('state.json'))).replace(/</g, '\\u003c');
const shim = rd('shim.js').replace('__SEED__', () => seed);
for (const s of [js, shim]) if (/<\/script|<!--/i.test(s)) throw new Error('unsafe sequence');
new Function(shim);
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), '<!DOCTYPE html>\n<html lang="en">\n<head>\n' + HEAD + '<style>' + css + '</style>\n</head>\n<body>\n<div id="app"></div>\n<script>' + shim + '</script>\n<script>' + js + '</script>\n</body>\n</html>\n');
fs.writeFileSync(path.join(out, 'sw.js'), rd('sw.js'));
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({
  name: 'Vision Board', short_name: 'Vision Board', description: 'A personal vision board with pages, categories, goals and photos.',
  start_url: './', scope: './', display: 'standalone', background_color: '#0b0908', theme_color: '#0b0908',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }]
}, null, 1));
console.log('standalone built');
