import asyncio, subprocess, shutil, os, time, json, sys
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SITE='/tmp/akob-site'; OUT='/tmp/akob-shots'
results=[]
def check(name, ok, info=''):
    results.append((name,bool(ok))); print(('PASS ' if ok else 'FAIL ')+name, info, flush=True)
async def ready(p): await p.wait_for_selector('html[data-ready="1"]')
async def processed(p): await p.wait_for_function("!document.getElementById('editor').hidden && document.getElementById('busy').hidden && document.querySelectorAll('#warnings li').length>0", timeout=60000)
async def pixel(p, fx, fy):
    return await p.evaluate(f"(()=>{{const c=document.getElementById('preview');return [...c.getContext('2d').getImageData((c.width-1)*{fx}|0,(c.height-1)*{fy}|0,1,1).data].slice(0,3)}})()")
def fixtures():
    import numpy as np, skimage.data
    from PIL import Image
    im=Image.fromarray(skimage.data.astronaut())
    a=np.array(im.rotate(14,resample=Image.BICUBIC,fillcolor=(60,50,40))).astype(float)*[0.55,0.5,0.38]+np.random.default_rng(1).normal(0,5,(512,512,3))
    Image.fromarray(a.clip(0,255).astype('uint8')).resize((1024,1024),Image.BICUBIC).save(f'{ROOT}/tests/bad.jpg',quality=82)
    im.save(f'{ROOT}/tests/good.jpg',quality=92)
    c=Image.new('RGB',(1500,2600),(90,110,90)); c.paste(im.resize((600,600)),(100,300)); c.save(f'{ROOT}/tests/small.jpg')

async def main():
    fixtures()
    shutil.rmtree(SITE,ignore_errors=True); shutil.copytree(f'{ROOT}/app',SITE); os.makedirs(OUT,exist_ok=True)
    srv=subprocess.Popen([sys.executable,'-m','http.server','8765','--directory',SITE],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    URL='http://localhost:8765/'
    async with async_playwright() as pw:
        b=await pw.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
        dev=dict(pw.devices['iPhone 14']); dev.pop('default_browser_type',None)
        ctx=await b.new_context(**dev, locale='ar', permissions=['camera'], bypass_csp=True)
        p=await ctx.new_page(); errors=[]
        p.on('pageerror',lambda e:errors.append(str(e))); p.on('console',lambda m: m.type=='error' and errors.append(m.text))
        await p.goto(URL); await ready(p)
        await p.evaluate("navigator.serviceWorker.ready"); await p.wait_for_function("navigator.serviceWorker.controller")
        check('RTL and Arabic default', await p.evaluate("document.documentElement.dir")=='rtl')
        await p.screenshot(path=f'{OUT}/1-home.png')
        t=time.time(); await p.set_input_files('#pick',f'{ROOT}/tests/bad.jpg'); await processed(p); dt=time.time()-t
        check('process bad photo', True, f'{dt:.1f}s')
        w=await p.inner_text('#warnings'); print('  warnings:',w.replace('\n',' | '))
        check('background white', all(v>=250 for v in await pixel(p,0.03,0.03)), str(await pixel(p,0.03,0.03)))
        roll=await p.evaluate("""async()=>{const E=await import('./js/engine.js');const c=document.getElementById('preview');const f=(await E.findFaces(c))[0];const [a,b]=f.pts;return Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI}""")
        check('head levelled (residual roll < 3 deg)', abs(roll)<3, f'{roll:.2f} deg')
        await p.screenshot(path=f'{OUT}/2-editor.png', full_page=True)
        await p.locator('#preview').screenshot(path=f'{OUT}/result-bad.png')
        before=await pixel(p,0.5,0.42)
        await p.click('[data-tab=bg]'); await p.click('[data-bg=blue]'); await p.wait_for_timeout(600)
        check('blue background', (await pixel(p,0.03,0.03))==[219,234,250])
        await p.click('[data-brush="-1"]'); await p.locator('#preview').scroll_into_view_if_needed(); box=await p.locator('#preview').bounding_box()
        await p.mouse.move(box['x']+box['width']*0.5, box['y']+box['height']*0.45); await p.mouse.down(); await p.mouse.up(); await p.wait_for_timeout(600)
        check('erase brush', (await pixel(p,0.5,0.45))==[219,234,250])
        await p.click('#brushClear'); await p.click('[data-bg=white]'); await p.wait_for_timeout(500)
        await p.click('[data-tab=size]'); await p.click('#presets button:nth-child(4)'); await p.wait_for_timeout(200); await processed(p)
        sz=await p.evaluate("[preview.width,preview.height]"); check('51x51 preset is square', sz[0]==sz[1], str(sz))
        await p.click('#presets button:nth-child(1)'); await p.wait_for_timeout(200); await processed(p)
        await p.evaluate("navigator.canShare=undefined")
        async def savedl():
            async with p.expect_download() as d:
                await p.click('#save'); await p.wait_for_selector('#viewer[open]'); await p.click('#vShare')
            path=f'{OUT}/export.jpg'; await (await d.value).save_as(path); return path
        async with p.expect_download(timeout=90000) as d:
            t=time.time(); await p.click('#save'); await p.wait_for_selector('#viewer[open]',timeout=90000); dt=time.time()-t; await p.click('#vShare')
        await (await d.value).save_as(f'{OUT}/export4k.jpg')
        from PIL import Image
        k=Image.open(f'{OUT}/export4k.jpg'); check('4K export is the default', k.size==(2987,3840), f'{k.size} dpi={k.info.get("dpi")} {dt:.1f}s {os.path.getsize(f"{OUT}/export4k.jpg")} bytes')
        check('4K background white', all(v>=250 for v in k.getpixel((40,40))))
        await p.click('#vClose'); await p.select_option('#dpi','300')
        path=await savedl()
        from PIL import Image
        im=Image.open(path); check('export 413x531 @300dpi', im.size==(413,531) and round(im.info.get('dpi',(0,0))[0])==300, f'{im.size} {im.info.get("dpi")}')
        await p.click('#vClose'); await p.click('#save'); await p.wait_for_selector('#viewer[open]'); await p.click('#vClose')
        await p.click('#sheet10'); await p.wait_for_selector('#viewer[open]'); await p.locator('#viewerImg').screenshot(path=f'{OUT}/sheet.png'); await p.click('#vClose')
        await p.click('#editor [data-back]'); await p.wait_for_selector('#grid button')
        check('no duplicate after saving twice', await p.locator('#grid button').count()==2)
        await p.reload(); await ready(p); await p.wait_for_selector('#grid button')
        check('photo persists after reload', await p.locator('#grid button').count()==2)
        # offline
        await ctx.set_offline(True); srv.terminate(); srv.wait()
        await p.reload(); await ready(p)
        await p.set_input_files('#pick',f'{ROOT}/tests/good.jpg'); await processed(p)
        check('full processing offline (server stopped)', True); check('offline banner', await p.is_visible('#offline'))
        await p.locator('#preview').screenshot(path=f'{OUT}/result-good.png')
        await p.click('#editor [data-back]'); await p.wait_for_selector('#home:not([hidden])')
        await p.set_input_files('#pick',f'{ROOT}/tests/small.jpg'); await processed(p)
        check('small face found in large photo', 'لم يُعثر' not in await p.inner_text('#warnings'))
        await p.locator('#preview').screenshot(path=f'{OUT}/result-small.png')
        await p.click('#editor [data-back]')
        Image.new('RGB',(600,800),(40,90,160)).save('/tmp/noface.jpg'); await p.set_input_files('#pick','/tmp/noface.jpg'); await processed(p)
        check('no-face warning', 'لم يُعثر' in await p.inner_text('#warnings'))
        await p.click('#editor [data-back]')
        open('/tmp/x.jpg','w').write('not an image'); await p.set_input_files('#pick','/tmp/x.jpg'); await p.wait_for_selector('#toast.error:not([hidden])'); check('corrupt file rejected', True)
        await ctx.set_offline(False)
        srv=subprocess.Popen([sys.executable,'-m','http.server','8765','--directory',SITE],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
        # settings, backup
        await p.click('[data-go=settings]'); await p.wait_for_function("document.getElementById('version').textContent")
        check('version shown', await p.inner_text('#version')=='1.1.0')
        async with p.expect_download() as d: await p.click('#exportBtn')
        await (await d.value).save_as('/tmp/backup.json')
        p.once('dialog', lambda dl: asyncio.ensure_future(dl.accept())); await p.click('#wipe'); await p.wait_for_timeout(500)
        await p.set_input_files('#importFile','/tmp/backup.json'); await p.wait_for_timeout(800)
        await p.set_input_files('#importFile','/tmp/backup.json'); await p.wait_for_timeout(800)
        await p.click('#settings [data-back]'); await p.wait_for_selector('#grid button')
        check('backup restore, no duplicates on second import', await p.locator('#grid button').count()==2)
        open('/tmp/evil.json','w').write(json.dumps({'app':'akob','format':1,'photos':[{'data':'PHNjcmlwdD4=','created':1,'preset':'35x45'}]}))
        await p.click('[data-go=settings]'); await p.set_input_files('#importFile','/tmp/evil.json'); await p.wait_for_selector('#toast.error:not([hidden])'); check('malicious backup rejected', True)
        await p.click('[data-lang=en]'); await p.click('[data-theme-set=dark]'); await p.screenshot(path=f'{OUT}/3-settings-en-dark.png')
        check('English LTR', await p.evaluate("document.documentElement.dir")=='ltr')
        await p.click('[data-lang=ar]'); await p.click('[data-theme-set=auto]')
        # update
        def release(v):
            log=json.load(open(f'{SITE}/changelog.json')); log.insert(0,{'version':v,'date':'2026-12-14','ar':['تجربة'],'en':['test']})
            json.dump(log,open(f'{SITE}/changelog.json','w'),ensure_ascii=False)
            shutil.copy(f'{ROOT}/sw.template.js','/tmp/bt/sw.template.js'); shutil.rmtree('/tmp/bt/app',ignore_errors=True); shutil.copytree(SITE,'/tmp/bt/app'); shutil.copy(f'{ROOT}/build.mjs','/tmp/bt/build.mjs')
            subprocess.run(['node','/tmp/bt/build.mjs'],check=True,stdout=subprocess.DEVNULL); shutil.copy('/tmp/bt/app/sw.js',f'{SITE}/sw.js')
        os.makedirs('/tmp/bt',exist_ok=True)
        release('1.0.1'); await p.click('#checkUpdate'); await p.wait_for_selector('#update:not([hidden])',timeout=20000)
        check('new version detected, waits for user', (await p.evaluate("fetch('changelog.json').then(r=>r.json()).then(j=>j[0].version)"))=='1.1.0')
        async with p.expect_navigation(): await p.click('#updateNow')
        await ready(p); await p.wait_for_selector('#grid button')
        v=await p.evaluate("fetch('changelog.json').then(r=>r.json()).then(j=>j[0].version)")
        check('updated to 1.0.1', v=='1.0.1', v); check('data kept after update', await p.locator('#grid button').count()==2)
        await p.click('[data-go=settings]'); await p.wait_for_selector('#rollback:not([hidden])')
        async with p.expect_navigation(): await p.click('#rollback')
        await ready(p)
        v=await p.evaluate("fetch('changelog.json').then(r=>r.json()).then(j=>j[0].version)"); check('rollback to previous', v=='1.1.0', v)
        check('data kept after rollback', await p.locator('#grid button').count()==2)
        await p.click('[data-go=settings]'); await p.wait_for_selector('#restoreLatest:not([hidden])')
        async with p.expect_navigation(): await p.click('#restoreLatest')
        await ready(p); v=await p.evaluate("fetch('changelog.json').then(r=>r.json()).then(j=>j[0].version)"); check('return to latest', v=='1.0.1', v)
        # corrupted release must not install
        release('1.0.2'); open(f'{SITE}/styles.css','a').write('/* tampered */')
        await p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update()).catch(()=>0)"); await p.wait_for_timeout(4000)
        check('corrupted release rejected', await p.evaluate("navigator.serviceWorker.getRegistration().then(r=>!r.waiting)") and (await p.evaluate("fetch('changelog.json').then(r=>r.json()).then(j=>j[0].version)"))=='1.0.1')
        # a release that crashes on boot must fall back automatically
        shutil.rmtree(SITE); shutil.copytree(f'{ROOT}/app',SITE); release('2.0.0')
        await p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); await p.wait_for_selector('#update:not([hidden])',timeout=20000)
        async with p.expect_navigation(): await p.click('#updateNow')
        await ready(p); await p.wait_for_timeout(1500)
        open(f'{SITE}/js/app.js','a').write('\n)))broken'); release('2.0.1')
        await p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); await p.wait_for_selector('#update:not([hidden])',timeout=20000)
        async with p.expect_navigation(): await p.click('#updateNow')
        await p.wait_for_timeout(1500); n=0
        while n<6 and not await p.evaluate("document.documentElement.dataset.ready||''"):
            await p.reload(); await p.wait_for_timeout(1200); n+=1
        v=await p.evaluate("fetch('changelog.json').then(r=>r.json()).then(j=>j[0].version)")
        await p.wait_for_selector('#grid button'); check('broken release auto-rolls back', v=='2.0.0', f'{v} after {n} relaunches, data kept')
        errors.clear()
        shutil.rmtree(SITE); shutil.copytree(f'{ROOT}/app',SITE)
        # camera
        sc=await b.new_context(**dev); s=await sc.new_page(); ce=[]
        s.on('console',lambda m: m.type=='error' and ce.append(m.text)); s.on('pageerror',lambda e:ce.append(str(e)))
        await s.goto(URL); await s.wait_for_selector('html[data-ready="1"]'); await s.set_input_files('#pick',f'{ROOT}/tests/good.jpg'); await s.wait_for_selector('#warnings li',timeout=60000); await s.click('#save'); await s.wait_for_selector('#viewer[open]')
        check('full flow under strict CSP, no errors', not ce, str(ce))
        c2=await b.new_context(**dev, permissions=['camera'], bypass_csp=True); q=await c2.new_page(); q.on('pageerror',lambda e:errors.append(str(e)))
        await q.goto(URL); await ready(q); await q.click('[data-go=camera]'); await q.wait_for_function("video.videoWidth>0 && hint.textContent",timeout=20000)
        check('camera opens with guidance (fake device)', True); await q.click('#shutter'); await processed(q); check('capture goes to editor', True)
        # small screen overflow
        for w in (320,390,1280):
            await q.set_viewport_size({'width':w,'height':700})
            check(f'no horizontal scroll @{w}', await q.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        cdp=await c2.new_cdp_session(q); m=await cdp.send('Page.getAppManifest'); inst=await cdp.send('Page.getInstallabilityErrors')
        check('manifest parses without errors', not m.get('errors'), str(m.get('errors'))); print('  installability:',inst)
        ignored=[e for e in errors if 'ERR_INTERNET' not in e]
        print('console errors:',errors)
        await b.close()
    srv.terminate()
    print(sum(o for _,o in results),'/',len(results))
asyncio.run(main())
