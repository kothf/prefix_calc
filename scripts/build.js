// Builds two outputs from web/app.src.html + src/si.js + src/tools.js + src/natural.js + src/units.js + src/games.js + src/codes.js + src/prog.js + src/complex.js + src/mathx.js + src/symbolic.js:
//   dist/app.html  – page fragment (no <html>/<head>), used for the claude.ai artifact preview
//   dist/pwa/      – standalone installable PWA (index.html + manifest + service worker + icon), works offline
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'web/app.src.html'), 'utf8');
const core = fs.readFileSync(path.join(root, 'src/si.js'), 'utf8');
const tools = fs.readFileSync(path.join(root, 'src/tools.js'), 'utf8');
const nat = fs.readFileSync(path.join(root, 'src/natural.js'), 'utf8');
const units = fs.readFileSync(path.join(root, 'src/units.js'), 'utf8');
const games = fs.readFileSync(path.join(root, 'src/games.js'), 'utf8');
const codes = fs.readFileSync(path.join(root, 'src/codes.js'), 'utf8');
const prog = fs.readFileSync(path.join(root, 'src/prog.js'), 'utf8');
const cplx = fs.readFileSync(path.join(root, 'src/complex.js'), 'utf8');
const mathx = fs.readFileSync(path.join(root, 'src/mathx.js'), 'utf8');
const sym = fs.readFileSync(path.join(root, 'src/symbolic.js'), 'utf8');
const fragment = src.replace('/*__SI_JS__*/', () => core).replace('/*__TOOLS_JS__*/', () => tools).replace('/*__NAT_JS__*/', () => nat).replace('/*__UNITS_JS__*/', () => units).replace('/*__GAMES_JS__*/', () => games).replace('/*__CODES_JS__*/', () => codes).replace('/*__PROG_JS__*/', () => prog).replace('/*__CPLX_JS__*/', () => cplx).replace('/*__MATHX_JS__*/', () => mathx).replace('/*__SYM_JS__*/', () => sym);
const dist = path.join(root, 'dist');
const pwa = path.join(dist, 'pwa');
fs.mkdirSync(pwa, { recursive: true });
fs.writeFileSync(path.join(dist, 'app.html'), fragment);

fs.copyFileSync(path.join(root, 'web/haptics-test.html'), path.join(pwa, 'haptics-test.html'));
for (const f of ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png']) fs.copyFileSync(path.join(root, 'web/icons', f), path.join(pwa, f));
fs.writeFileSync(path.join(pwa, 'manifest.webmanifest'), JSON.stringify({
  name: 'PrefixCalc', short_name: 'PrefixCalc', start_url: './', scope: './', display: 'standalone',
  background_color: '#000000', theme_color: '#000000',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }
  ]
}, null, 2));
const version = require('crypto').createHash('sha1')
  .update(fragment + ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'].map(f => fs.readFileSync(path.join(root, 'web/icons', f), 'base64')).join('')).digest('hex').slice(0, 10);
fs.writeFileSync(path.join(pwa, 'sw.js'), `const C='prefixcalc-${version}';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-180.png','./icon-192.png','./icon-512.png'])));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener('fetch',e=>{
  if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put('./index.html',c));return r;}).catch(()=>caches.match('./index.html')));return;}
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));});
`);
const head = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-title" content="PrefixCalc">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<style>html,body{height:100%;margin:0;overflow:hidden}body{position:fixed;top:0;left:0;right:0;height:var(--app-h,100%);font-size:14px}.shell{box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}html.standalone .shell{padding-top:max(6px,env(safe-area-inset-top,0px))}html{background:#eef0f2}@media (prefers-color-scheme:dark){html{background:#000}}[hidden]{display:none!important}</style>
<script>
// Home-screen app: the status bar is opaque ("black"), so iOS gives the page the whole area under it.
// (With "black-translucent" iOS 26 drew the page under the status bar, blurred that strip, and cut
// the page off one status-bar height above the bottom of the screen.)
(function () {
  var standalone = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (standalone) document.documentElement.classList.add('standalone');
  function fit() { document.documentElement.style.setProperty('--app-h', window.innerHeight + 'px'); }
  fit();
  addEventListener('resize', fit);
  addEventListener('orientationchange', function () { setTimeout(fit, 300); });
})();
</script>
</head>
<body>
`;
const tail = `
<script>if ('serviceWorker' in navigator && !window.__TAURI_INTERNALS__) navigator.serviceWorker.register('sw.js').catch(function () {});</script>
</body>
</html>
`;
fs.writeFileSync(path.join(pwa, 'index.html'), head + fragment + tail);
console.log('Built dist/app.html and dist/pwa/ (cache ' + version + ')');
