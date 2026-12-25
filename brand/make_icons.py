"""Draw the Pencil J app icons from SVG with Playwright, then save PNGs. Run: python3 brand/make_icons.py"""
import os, subprocess, json
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
MARK = '''<g transform="translate(50 50) scale({s}) translate(-41 -47.5)">
<rect x="50" y="10" width="16" height="11" rx="4" fill="{fg}"/><rect x="50" y="24" width="16" height="6" fill="{fg}"/>
<path d="M58 32 V60 a17 17 0 0 1 -34 0 V57" stroke="{fg}" stroke-width="16" fill="none"/>
<path d="M16 55 L24 38 L32 55 Z" fill="{fg}"/><path d="M19.5 45 H28.5" stroke="{cut}" stroke-width="2.4"/></g>'''
def svg(bg, fg, cut, s=0.8, rx=0):
    tile = f'<rect width="100" height="100" rx="{rx}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">{tile}{MARK.format(s=s, fg=fg, cut=cut)}</svg>'
jobs = {
  'brand/jotted-icon.svg': (svg('#FFFFFF', '#0E0E0E', '#FFFFFF'), 1024),
  'brand/jotted-logo.svg': (svg('#FFFFFF', '#0E0E0E', '#FFFFFF', rx=23), 1024),
  'brand/jotted-mark-black.svg': (svg(None, '#0E0E0E', '#FFFFFF', s=1), 1024),
  'assets/images/icon.png': (svg('#FFFFFF', '#0E0E0E', '#FFFFFF'), 1024),
  'brand/jotted-icon-1024.png': (svg('#FFFFFF', '#0E0E0E', '#FFFFFF'), 1024),
  'brand/jotted-logo-1024.png': (svg('#FFFFFF', '#0E0E0E', '#FFFFFF', rx=23), 1024),
  'assets/images/splash-icon.png': (svg('#FFFFFF', '#0E0E0E', '#FFFFFF', rx=23), 512),
  'assets/images/favicon.png': (svg('#FFFFFF', '#0E0E0E', '#FFFFFF', rx=23), 96),
  'assets/images/android-icon-foreground.png': (svg(None, '#0E0E0E', '#FFFFFF', s=0.55), 512),
  'assets/images/android-icon-monochrome.png': (svg(None, '#FFFFFF', '#000000', s=0.55), 512),
}
js = "const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage();const J=" + json.dumps({k:[v[0],v[1]] for k,v in jobs.items()}) + ";for(const [out,[s,px]] of Object.entries(J)){const f=" + json.dumps(ROOT) + "+'/'+out;if(out.endsWith('.svg')){require('fs').writeFileSync(f,s);continue;}await p.setViewportSize({width:px,height:px});await p.setContent(`<html><body style='margin:0;background:transparent'>${s.replace('<svg ','<svg width=\"'+px+'\" height=\"'+px+'\" ')}</body></html>`);await p.screenshot({path:f,omitBackground:true,clip:{x:0,y:0,width:px,height:px}});}await b.close();})();"
subprocess.run(['node', '-e', js], check=True)
print('icons done')
