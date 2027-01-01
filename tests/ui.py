#!/usr/bin/env python3
"""Preizkus vseh oken v pravem brskalniku: cela lekcija od prvega do zadnjega koraka, vse vaje, pregled partije, gumb nazaj, postavitev, naključno klikanje.
Zagon: python3 tests/ui.py [krogi=10] [prvi krog=1]     Potrebuje: pip install playwright, Google Chrome (CHROME=/pot/do/chroma)."""
import asyncio, http.server, json, os, random, re, sys, threading, time
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parent.parent; GAMES = json.loads((ROOT / 'tests/games.json').read_text())['games']; CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=str(ROOT), **k)
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); BASE = f'http://127.0.0.1:{srv.server_port}/'
# krog: širina, višina, dotik, videz, minut na dan, zamik lekcije, igralne nastavitve
ROUNDS = [(412, 915, 1, 'dark', 45, 0), (360, 740, 1, 'light', 30, 1), (384, 854, 1, 'dark', 90, 2), (820, 1180, 1, 'light', 60, 3), (1180, 820, 1, 'dark', 20, 4), (1366, 768, 0, 'light', 45, 5), (1920, 1080, 0, 'dark', 60, 6), (740, 360, 1, 'dark', 10, 7), (360, 640, 1, 'dark', 45, 8), (430, 932, 1, 'light', 90, 9)]
JS = """window.sahTest={};window.__cls=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput&&e.value>.03&&(e.sources||[]).some(s=>s.node?.closest?.('.page')))window.__cls.push(e.value.toFixed(3)+' '+(e.sources||[]).map(s=>s.node&&(s.node.className||s.node.nodeName)).slice(0,3).join(','))}).observe({type:'layout-shift',buffered:true})}catch(e){}
window.__xy=q=>{const h=document.querySelector('.page:last-child .cgb .cgh');if(!h)return[2,2];const b=h.getBoundingClientRect(),w=h.classList.contains('orientation-white'),f=q.charCodeAt(0)-97,r=+q[1]-1,s=b.width/8;return w?[b.left+(f+.5)*s,b.top+(7-r+.5)*s]:[b.left+(7-f+.5)*s,b.top+(r+.5)*s]};
window.__st=()=>{const p=[...document.querySelectorAll('.page:not(.leaving)')].pop(),t=window.sahTest,s=t.solver;return {id:p?p.dataset.id:'',end:!!p?.querySelector('.endw'),sheet:!!document.querySelector('.sheet'),btn:p?[...p.querySelectorAll('[data-a]:not(:disabled)')].map(b=>b.dataset.a):[],live:!!t.board?.live,fen:t.board?.fen||'',o:t.board?.orient||'w',i:s?s.s.index:0,over:s?s.s.over:true,sol:s?s.o.sol:[],sf:s?s.s.fen:'',say:p?.querySelector('.bub')?.innerText||''}};"""
LAYOUT = """(()=>{const o=[],vw=innerWidth,vh=innerHeight,pg=[...document.querySelectorAll('.page:not(.leaving)')].pop()||document.querySelector('#tabs section:not([hidden])');if(document.documentElement.scrollWidth>vw)o.push('vodoravni drsnik');for(const e of pg.querySelectorAll('button,a,input,h1,h2,.cgb,.say,.graph,.pls,.sts>div')){const r=e.getBoundingClientRect();if(!r.width||e.closest('.mvs,.seg'))continue;if(r.right>vw+1||r.left<-1)o.push((e.className||e.tagName)+' čez rob')}const b=pg.querySelector('.cgb'),f=pg.querySelector('.pf'),s=pg.querySelector('.say');if(b){const R=b.getBoundingClientRect();if(R.bottom>vh+1)o.push('šahovnica pod robom');if(Math.abs(R.width-R.height)>1.5)o.push('ni kvadrat');if(R.width<220)o.push('majhna šahovnica '+R.width);if(s){const S=s.getBoundingClientRect(),F=f.getBoundingClientRect();if(S.height<64)o.push('nizek oblaček '+Math.round(S.height));if(S.bottom>F.top+1.5&&S.right>F.left&&S.left<F.right&&!f.hidden)o.push('oblaček čez gumbe');if(S.top<R.bottom-1&&S.left<R.right-1)o.push('oblaček čez šahovnico')}}return [...new Set(o)]})()"""
class T:
    def __init__(t, pg, name): t.pg = pg; t.name = name; t.n = 0; t.bad = []; t.errs = []
    def ok(t, what, c, info=''): t.n += 1; (None if c else t.bad.append(f'{what} {info}'))
    async def st(t): return await t.pg.evaluate('__st()')
    async def go(t, k, o=None): await t.pg.evaluate("async([k,o])=>{const F=await import('./js/play/flow.js');await F.go(k,o)}", [k, o or {}]); await t.pg.wait_for_timeout(450)
    async def tap(t, a): await t.pg.evaluate("a=>{const p=[...document.querySelectorAll('.page:not(.leaving)')].pop();p?.querySelector(`[data-a=\"${a}\"]:not(:disabled)`)?.click()}", a)
    async def close(t): await t.pg.evaluate("[...document.querySelectorAll('.page:not(.leaving)')].pop()?.querySelector('[data-close]')?.click()"); await t.pg.wait_for_timeout(430)
    async def move(t, u):
        for q in (u[:2], u[2:4]): x = await t.pg.evaluate('q=>__xy(q)', q); await t.pg.mouse.click(*x); await t.pg.wait_for_timeout(25)
        if len(u) > 4:
            try: await t.pg.wait_for_selector('.promo', timeout=900); await t.pg.click(f'.promo [data-p={u[4]}]')
            except Exception: pass
    async def layout(t, where): r = await t.pg.evaluate(LAYOUT); t.ok('postavitev: ' + where, not r, r)
    async def best(t, fen, d=12): return await t.pg.evaluate("([f,d])=>import('./js/core/engine.js').then(E=>E.evaluate(f,{depth:d,ms:500})).then(r=>r.best)", [fen, d])
    async def drive(t, limit=170, miss=0.12, rnd=random):
        """Reši, kar je na strani, dokler se ne pokaže zaključek."""
        t0 = time.time(); last = None; since = t0; tries = 0; moves = 0; k = 0; seen = set()
        while time.time() - t0 < limit:
            s = await t.st(); key = (s['id'], s['fen'], s['i'], s['over'], tuple(s['btn']), s['say'][:40]);
            if s['end'] or not s['id']: return s['end']
            if s['id'] not in seen: seen.add(s['id']); await t.pg.wait_for_timeout(260); await t.layout('vaja ' + s['id']); continue
            if key != last: last = key; since = time.time(); tries = 0
            idle = time.time() - since; B = s['btn']; act = tries == 0 or idle > 1.5 * tries
            if s['id'] in ('tac', 'mist', 'quiz', 'jur') or (s['id'] == 'line' and 'watch' not in B and 'guide' not in B) or (s['id'] == 'les' and s['sf'] and not s['over'] and 'show' in B and s['live']):
                if s['id'] == 'jur' and 'start' in B: await t.tap('start')
                elif not s['over'] and s['live'] and act and s['i'] < len(s['sol']) and s['sol'][s['i']]:
                    tries += 1; wrong = s['id'] == 'jur' and moves > 6 or rnd.random() < miss and s['id'] != 'line'
                    if wrong and tries == 1: L = await t.pg.evaluate("([f,x])=>import('./js/core/chessx.js').then(C=>C.legal(f).filter(m=>m.uci!==x&&!m.promotion&&!C.play(f,m.uci)?.mate).map(m=>m.uci))", [s['fen'], s['sol'][s['i']]]); await t.move(rnd.choice(L) if L else s['sol'][s['i']])
                    else: await t.move(s['sol'][s['i']])
                    moves += 1
                elif s['over'] and 'next' in B and idle > 2.4: await t.tap('next'); since = time.time()
                elif s['id'] == 'les' and s['live'] and act: tries += 1; await t.tap('show')
            elif s['id'] == 'line':
                if 'watch' in B: await t.tap('watch'); await t.pg.wait_for_timeout(1700); await t.tap('fwd'); await t.pg.wait_for_timeout(300)
                else: await t.tap('guide')
            elif s['id'] == 'les':
                if 'next' in B: await t.tap('next')
                elif act: tries += 1; q = await t.pg.query_selector_all('.page:last-child [data-o]:not(:disabled)'); await (q[0].click() if q else t.tap('show'))
            elif s['id'] == 'rep':
                if s['live'] and act: tries += 1; u = await t.pg.evaluate("([c,f])=>import('./js/core/repertoire.js').then(R=>R.repAt(c,f)?.m)", [s['o'], s['fen']]); await (t.move(u) if u else asyncio.sleep(0))
            elif s['id'] == 'safe':
                if 'yes' in B: await t.tap(rnd.choice(['yes', 'no']))
                elif 'next' in B and idle > 1.6: await t.tap('next')
            elif s['id'] in ('end', 'ten', 'play'):
                if 'start' in B or 'go' in B: await t.tap('start' if 'start' in B else 'go')
                elif 'wgo' in B: await t.tap('wgo')
                elif s['id'] == 'end' and 'redo' in B and 'hint' not in B: await t.tap('redo')
                elif s['live'] and act: tries += 1; k += 1; await t.move(await t.best(s['fen'], 16 if s['id'] == 'end' else 10))
            elif s['id'] == 'coord':
                if 'go' in B: await t.tap('go')
                else: q = await t.pg.evaluate("document.querySelector('.page:last-child .huge')?.textContent||''"); re.fullmatch('[a-h][1-8]', q) and await t.pg.mouse.click(*await t.pg.evaluate('q=>__xy(q)', q))
            elif s['id'] == 'review':
                if 'fix' in B or 'ok' in B:
                    if 'ok' in B: await t.tap('ok')
                    else: await t.tap('fix'); await t.pg.wait_for_timeout(700); await t.drive(limit, miss, rnd); return True
            await t.pg.wait_for_timeout(95)
        t.ok('vaja se konča', False, str(await t.st())[:300]); return False
async def one(p, r, no):
    w, h, touch, look, mins, k = r; rnd = random.Random(1000 + no); b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']); c = await b.new_context(viewport={'width': w, 'height': h}, has_touch=False, service_workers='block', locale='sl-SI', timezone_id='Europe/Ljubljana'); iso = time.strftime('%Y-%m-%d')
    async def api(x):
        u = x.request.url; H = {'access-control-allow-origin': '*', 'content-type': 'application/json'}; j = {}
        if '/stats' in u: j = {'chess_rapid': {'last': {'rating': 791, 'date': GAMES[-1]['end_time']}, 'best': {'rating': 824}, 'record': {'win': 7, 'loss': 2, 'draw': 1}}}
        elif 'archives' in u: j = {'archives': ['https://api.chess.com/pub/player/igralec1/games/2026/12']}
        elif '/games/' in u: j = {'games': GAMES}
        else: j = []
        await x.fulfill(status=200, headers=H, body=json.dumps(j))
    await c.route(re.compile(r'https://'), api); state = {'v': 3, 'user': 'igralec1', 'platform': 'chesscom', 'autoMs': 500, 'minutes': mins, 'look': look, 'cur': {'iso': iso, 'k': k}, 'board': rnd.choice(['green', 'brown', 'blue', 'gray', 'night']), 'pieces': rnd.choice(['celtic', 'cburnett', 'merida', 'papercut', 'rhosgfx']), 'help': rnd.choice([0, 1, 2]), 'ol': {'fried': {'clean': 1, 'n': 1, 'seen': 1}, 'scholar': {'clean': 1, 'n': 1, 'seen': 1}, 'italian': {'seen': 1}}, 'bot': {'level': 400, 'color': 'w', 'clock': ''}}
    await c.add_init_script(JS + "if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('sah3',%s)}" % json.dumps(json.dumps(state))); pg = await c.new_page(); t = T(pg, f'krog {no}'); t0 = time.time()
    pg.on('pageerror', lambda e: t.errs.append('PAGEERROR ' + str(e)[:300])); pg.on('console', lambda m: t.errs.append(m.text[:200]) if m.type == 'error' else None); pg.on('response', lambda x: t.errs.append(f'{x.status} {x.url}') if x.status >= 400 else None)
    await pg.goto(BASE); await pg.wait_for_function("window.sah&&document.querySelector('.stp')"); await pg.wait_for_function('sah.G.allGames().length===3', timeout=15000)
    # partije analizirane, da so tudi »moje napake« v lekciji
    await pg.evaluate("(async()=>{for(const g of sah.G.allGames())await sah.G.analyze(g,1);sah.S.lesson=null;sah.show('danes')})()"); await pg.wait_for_timeout(300); await t.layout('danes'); kinds = await pg.evaluate("[...document.querySelectorAll('.stp')].map(x=>x.dataset.k)")
    # 1. cela lekcija z gumbom Naprej
    await pg.click('[data-do=next]'); await pg.wait_for_timeout(600)
    for q in range(len(kinds) + 3):
        s = await t.st()
        if s['sheet']: await pg.click('.sheet [data-g]'); await pg.wait_for_timeout(700)
        if not await t.drive(rnd=rnd): break
        await pg.wait_for_timeout(350); await t.layout('zaključek'); B = (await t.st())['btn']
        if await pg.evaluate("import('./js/core/plan.js').then(P=>!P.nextStep())"): break
        if 'next' in B: await t.tap('next')
        else:
            while (await t.st())['id']: await t.close()
            await pg.wait_for_timeout(300); x = await pg.query_selector('[data-do=next]'); await (x.click() if x else asyncio.sleep(0))
        await pg.wait_for_timeout(650)
    left = await pg.evaluate("import('./js/core/plan.js').then(P=>P.steps().filter(x=>!x.done).map(x=>x.s.key))"); t.ok('lekcija končana', not left, left)
    for _ in range(4):
        if (await t.st())['id']: await t.close()
    t.ok('domači zaslon pokaže konec', 'Končano za danes' in await pg.evaluate("document.querySelector('#t-danes').innerText"))
    # 2. vse ostale vaje
    for kd, o in [('mist', {'kind2': 'new', 'goal': 3}), ('trick', {'line': rnd.choice(['fried', 'scholar', 'qgd', 'london'])}), ('rep', {'goal': 6}), ('quiz', {'goal': 3}), ('end', {'end': rnd.choice(['ladder', 'kq', 'square', 'oppdraw', 'lucena'])}), ('les', {'les': rnd.choice(['visi', 'vilice', 'pat', 'racunaj', 'zapis'])}), ('safe', {'goal': 4}), ('ten', {}), ('jur', {'mode': '3'}), ('coord', {}), ('tac', {'theme': rnd.choice(['pin', 'mateIn3', 'veryLong', 'opening']), 'goal': 3})]:
        await t.go(kd, o); t.ok('vaja ' + kd, await t.drive(rnd=rnd)); await t.close()
    # 3. seznami in zavihki
    for kd in ('mist', 'trick', 'end', 'les'): await t.go(kd, {'list': 1}); await t.layout('seznam ' + kd); await t.close()
    for q in ('vadba', 'igraj', 'partije', 'jaz', 'danes'): await pg.click(f'[data-tab={q}]'); await pg.wait_for_timeout(260); await t.layout('zavihek ' + q)
    # 4. pregled: od začetka do konca, boljša poteza, kaj če, vrni, poročilo
    u = await pg.evaluate('sah.G.live.games[%d].url' % (no % 3)); await t.go('review', {'url': u}); await pg.wait_for_timeout(400); await t.layout('pregled'); await t.tap('walk'); await pg.wait_for_timeout(200)
    for q in range(60):
        B = (await t.st())['btn'];
        if 'next' not in B: break
        await t.tap('next'); await pg.wait_for_timeout(35); q % 9 == 4 and (await t.tap('why'))
    await t.tap('prev'); await pg.wait_for_timeout(200); await t.tap('line'); await pg.wait_for_timeout(900); 'exit' in (await t.st())['btn'] and await t.tap('exit'); await pg.wait_for_timeout(250)
    await pg.evaluate("document.querySelector('.page:last-child .mvs [data-i=\"8\"]').click()"); await pg.wait_for_timeout(250); f = (await t.st())['fen']; L = await pg.evaluate("f=>import('./js/core/chessx.js').then(C=>C.legal(f).filter(m=>!m.promotion).map(m=>m.uci))", f); await t.move(rnd.choice(L)); await pg.wait_for_timeout(1500); B = (await t.st())['btn']; t.ok('kaj če', 'playon' in B or 'prev' in B, B); 'exit' in B and await t.tap('exit'); await pg.wait_for_timeout(250)
    # moje napake: gumb Napaka jih pokaže po vrsti in vedno sem na potezi jaz, ne nasprotnik
    me = await pg.evaluate('u=>sah.G.byUrl(u).color', u); nb = await pg.evaluate("u=>{const a=sah.G.analysis(u),g=sah.G.byUrl(u);return a.moves.filter(m=>m.c===g.color&&['mistake','miss','blunder'].includes(m.cls)).length}", u); await pg.evaluate("document.querySelector('.page:last-child .mvs [data-i=\"1\"]').click()"); await pg.wait_for_timeout(200); nb and await t.tap('key')
    for q in range(min(3, nb)):
        await pg.wait_for_timeout(1900); s = await t.st(); side = await pg.evaluate("document.querySelector('.page:last-child .cgh').classList.contains('orientation-white')?'w':'b'"); t.ok('pri svoji napaki sem na potezi jaz', s['live'] and s['fen'].split(' ')[1] == me == side and 'sol' in s['btn'], (s['fen'], me, side, s['btn'])); q == 0 and await t.layout('popravi napako')
        await t.tap('sol'); await pg.wait_for_timeout(300)
        for _ in range(60):
            if (await t.st())['over']: break
            await pg.wait_for_timeout(120)
        B = (await t.st())['btn']; t.ok('po rešitvi gumb naprej', 'key' in B or 'okfix' in B, B); 'key' in B and await t.tap('key')
    if nb: await pg.wait_for_timeout(1900); await t.tap('prev'); await pg.wait_for_timeout(250)
    await t.tap('more'); await pg.wait_for_timeout(300); await pg.click('.sheet [data-m=rep]'); await pg.wait_for_timeout(350); t.ok('poročilo', 'Natančnost' in await pg.evaluate("document.querySelector('.sheet').innerText")); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300); await t.close()
    # 4b. slikaj pozicijo: posnetek zaslona šahovnice → prebrano → načrt → figura → poteza → odgovor → nazaj; »Še igram« samo shrani
    while (await t.st())['id']: await t.close()
    f = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R'; o = rnd.choice('wb'); await t.go('plan', {'fen': f + ' b KQkq - 3 3', 'me': o}); await pg.wait_for_timeout(900); shot = await pg.screenshot(); await t.close(); await t.go('photo', {}); await pg.wait_for_timeout(400); await t.layout('slikaj')
    async with pg.expect_file_chooser() as fc: await t.tap('gal')
    await (await fc.value).set_files([{'name': 'a.png', 'mimeType': 'image/png', 'buffer': shot}]); await pg.wait_for_selector('.page:last-child .edb, .page:last-child .warn', timeout=60000); await pg.wait_for_timeout(500); await t.layout('prebrana slika')
    got = await pg.evaluate("""()=>{const g={};for(const b of document.querySelectorAll('.page:last-child .edb [data-q]')){const i=b.querySelector('i');if(i){const c=i.className.match(/pc (w|b)(.)/);g[b.dataset.q]=c[1]==='w'?c[2].toUpperCase():c[2]}}return [8,7,6,5,4,3,2,1].map(r=>[...'abcdefgh'].map(c=>g[c+r]||'.').join('').replace(/\\.+/g,m=>m.length)).join('/')}"""); t.ok('slika prebrana prav', got == f, got)
    await pg.click('.page:last-child [data-seg=turn][data-v=b]'); await pg.click('.page:last-child [data-seg=me][data-v=b]'); await t.tap('live'); await pg.wait_for_timeout(400); t.ok('še igram samo shrani', (await pg.evaluate('sah.S.shots.length')) == 1 and (await t.st())['id'] == 'photo'); await pg.click('.page:last-child [data-s]'); await pg.wait_for_timeout(300); await t.tap('plan')
    try:
        await pg.wait_for_selector('.page:last-child [data-a=fig]', timeout=30000); await pg.wait_for_timeout(300); await t.layout('načrt'); await t.tap('fig'); await pg.wait_for_timeout(200); await t.tap('mv'); await pg.wait_for_timeout(200); await t.tap('do'); await pg.wait_for_timeout(300); await t.tap('rep'); await pg.wait_for_selector('.page:last-child [data-a=fig]', timeout=30000); n1 = (await t.st())['fen'].split(' ')[1]; t.ok('po odgovoru sem na potezi jaz', n1 == 'b'); await t.tap('undo'); await pg.wait_for_selector('.page:last-child [data-a=fig]', timeout=30000); t.ok('nazaj vrne začetek', (await t.st())['fen'].split(' ')[0] == f)
    except Exception as e: t.ok('načrt deluje', False, str(e)[:200])
    while (await t.st())['id']: await t.close()
    # 5. gumb nazaj zapre najprej list, potem stran, potem zavihek
    await pg.click('[data-tab=vadba]'); await pg.wait_for_timeout(250); await pg.click('[data-do=lines]'); await pg.wait_for_timeout(450); await pg.evaluate('history.back()'); await pg.wait_for_timeout(450); s = await t.st(); t.ok('nazaj zapre stran', s['id'] == '', s['id']); await pg.click('[data-do=path]'); await pg.wait_for_timeout(350); await pg.evaluate('history.back()'); await pg.wait_for_timeout(400); t.ok('nazaj zapre list', not (await t.st())['sheet']); await pg.evaluate('history.back()'); await pg.wait_for_timeout(400); t.ok('nazaj na Danes', await pg.evaluate("document.querySelector('nav [aria-current=page]').dataset.tab") == 'danes'); t.ok('zaslon ni zaklenjen', not await pg.evaluate("document.querySelector('#app').inert"))
    # 6. naključno klikanje
    for i in range(110):
        L = await pg.evaluate("""(()=>{const R=[...document.querySelectorAll('.sheet .shc')].pop()||[...document.querySelectorAll('.page:not(.leaving)')].pop()||document.querySelector('#app'),o=[];for(const e of R.querySelectorAll('button,summary')){const r=e.getBoundingClientRect();if(!r.width||e.disabled||e.matches('[data-b=wipe],[data-b=push],[data-b=file],[data-b=code],[data-b=share],[data-do=csv],[data-m=share],[data-m=fen],[data-m=pgn],[data-c]'))continue;const x=r.left+r.width/2,y=r.top+r.height/2,t=document.elementFromPoint(x,y);if(t&&(e===t||e.contains(t)))o.push([x,y])}return o})()"""); s = await t.st()
        if s['live'] and rnd.random() < .2: M = await pg.evaluate("f=>import('./js/core/chessx.js').then(C=>C.legal(f).map(m=>m.uci))", s['fen']); await (t.move(rnd.choice(M)) if M else asyncio.sleep(0))
        elif L: await pg.mouse.click(*rnd.choice(L))
        else: await t.close()
        await pg.wait_for_timeout(rnd.choice([30, 90, 260]))
    await pg.wait_for_timeout(500); z = await pg.evaluate("({i:document.querySelector('#app').inert,p:document.querySelectorAll('.page:not(.leaving)').length,s:document.querySelectorAll('.sheet').length})"); t.ok('po naključnem klikanju je stanje pravilno', not (z['i'] and not z['p'] and not z['s']), z)
    cls = await pg.evaluate('window.__cls'); t.ok('zaslon se ne premika', not cls, cls[:3]); t.ok('brez napak v konzoli', not t.errs, t.errs[:3])
    # 7. po ponovnem zagonu je napredek shranjen
    n = await pg.evaluate('[Object.keys(sah.S.les).length,sah.S.tr.n,sah.S.mistakes.length]'); await pg.wait_for_timeout(350); await pg.reload(); await pg.wait_for_function('window.sah'); await pg.wait_for_timeout(300); t.ok('napredek ostane', n == await pg.evaluate('[Object.keys(sah.S.les).length,sah.S.tr.n,sah.S.mistakes.length]'), n); await b.close()
    print(f"krog {no:2d}  {w}x{h} {look:5s} {mins:2d} min  koraki {','.join(kinds):44s} {t.n:3d} preverjanj, {len(t.bad)} neuspešnih, {time.time() - t0:.0f} s", flush=True)
    for x in t.bad: print('      ✗', x, flush=True)
    return t.n, len(t.bad)
async def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 10; a = int(sys.argv[2]) if len(sys.argv) > 2 else 1; N = F = 0
    async with async_playwright() as p:
        for i in range(a, a + n):
            try: x, y = await one(p, ROUNDS[(i - 1) % len(ROUNDS)], i)
            except Exception as e: print(f'krog {i}: PREKINJEN {str(e)[:400]}', flush=True); x, y = 1, 1
            N += x; F += y
    print(f'SKUPAJ {n} krogov: {N} preverjanj, {F} neuspešnih'); sys.exit(1 if F else 0)
asyncio.run(main())
