import sys, os, re, shutil, json, hashlib
from PIL import Image
dist, out, root = sys.argv[1], sys.argv[2], sys.argv[3]
if os.path.exists(out): shutil.rmtree(out)
shutil.copytree(dist, out)
# Vercel drops any folder named node_modules, so move bundled fonts/icons and fix the references.
nm = os.path.join(out, 'assets', 'node_modules')
if os.path.isdir(nm):
    os.rename(nm, os.path.join(out, 'assets', 'nm'))
    for d, _, fs in os.walk(out):
        for f in fs:
            if f.endswith(('.js', '.html', '.css', '.json')):
                fp = os.path.join(d, f); t = open(fp, encoding='utf-8').read()
                if 'assets/node_modules' in t: open(fp, 'w', encoding='utf-8').write(t.replace('assets/node_modules', 'assets/nm'))
icon = Image.open(os.path.join(root, 'assets/images/icon.png')).convert('RGB')
for s in (180, 192, 512):
    icon.resize((s, s), Image.LANCZOS).save(os.path.join(out, f'icon-{s}.png'))
json.dump({
  "name": "Jotted", "short_name": "Jotted", "start_url": "/", "scope": "/", "display": "standalone",
  "background_color": "#FFFFFF", "theme_color": "#FFFFFF", "orientation": "portrait",
  "icons": [{"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]
}, open(os.path.join(out, 'manifest.webmanifest'), 'w'), indent=1)
files = []
for d, _, fs in os.walk(out):
    for f in fs:
        p = '/' + os.path.relpath(os.path.join(d, f), out).replace(os.sep, '/')
        if p not in ('/sw.js', '/metadata.json'): files.append(p)
ver = hashlib.md5(''.join(sorted(files)).encode()).hexdigest()[:10]
open(os.path.join(out, 'sw.js'), 'w').write(f"""const V='jotted-{ver}';const FILES={json.dumps(sorted(files))};
self.addEventListener('install',e=>{{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));}});
self.addEventListener('activate',e=>{{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));}});
self.addEventListener('fetch',e=>{{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;if(e.request.mode==='navigate'){{const net=fetch(e.request).then(r=>{{const c=r.clone();caches.open(V).then(x=>x.put('/index.html',c));return r;}});const slow=new Promise(ok=>setTimeout(ok,2500)).then(()=>caches.match('/index.html')).then(r=>r||net);e.respondWith(Promise.race([net.catch(()=>slow),slow]));return;}}e.respondWith(caches.match(e.request,{{ignoreSearch:true}}).then(r=>r||fetch(e.request).catch(()=>caches.match('/index.html'))));}});
""")
h = open(os.path.join(out, 'index.html')).read()
h = h.replace('initial-scale=1, shrink-to-fit=no', 'initial-scale=1, maximum-scale=1, viewport-fit=cover')
h = h.replace('<meta httpEquiv="X-UA-Compatible" content="IE=edge" />', '')
head = """<meta name="apple-mobile-web-app-capable" content="yes"/><meta name="mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-status-bar-style" content="default"/><meta name="apple-mobile-web-app-title" content="Jotted"/>
<meta name="theme-color" content="#FFFFFF"/><link rel="apple-touch-icon" href="/icon-180.png"/><link rel="manifest" href="/manifest.webmanifest"/>
<style>html,body{background:#FFFFFF;overscroll-behavior:none;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}input,textarea{-webkit-user-select:text;user-select:text}#root{position:relative;height:100%}</style>
<script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js'));</script>
"""
h = h.replace('</head>', head + '</head>')
# Shown until the app draws its first screen (React replaces #root's children), so opening is never a black screen.
splash = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center"><img src="/icon-192.png" width="84" height="84" style="border-radius:24px" alt=""/></div>'
assert '<div id="root"></div>' in h
h = h.replace('<div id="root"></div>', '<div id="root">' + splash + '</div>')
open(os.path.join(out, 'index.html'), 'w').write(h)
print('pwa', len(files), 'files')
