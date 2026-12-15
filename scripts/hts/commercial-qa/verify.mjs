// No listener, DNS, owner account or credentials. Serve the completed files to
// a clean Chromium context only, behind a mock same-origin CSP.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const dir = join(tmpdir(), 'hts-cpu-14-2', 'qa-catalog-site')
const origin = 'https://hts-qa.invalid'
const base = origin + '/es/catalogo'
const files = new Map()
for (const path of readdirSync(dir, {recursive:true})) {
  const route = '/' + path.replaceAll('\\', '/').replace(/\.html$/, '')
  if (path.endsWith('.html') || route.startsWith('/_hts-qa/')) files.set(route,join(dir,path))
}
files.set('/',files.get('/index'))
assert.equal(files.size,665)
let links = 0
for (const [path, file] of files) {
  if (!file.endsWith('.html') || path === '/') continue
  const body = readFileSync(file,'utf8')
  for (const match of body.matchAll(/(?:href|src|action)="([^"]+)"/g)) {
    const target = new URL(match[1],origin)
    assert(target.origin === origin && files.has(target.pathname), path + ' → ' + match[1])
    links++
  }
  if (/\/HT-\d{3}$/.test(path)) {
    const number = path.slice(-3)
    assert(body.includes('SIM-QA-' + number) && body.includes('src="/_hts-qa/sim-' + number + '.webp"'))
  }
}
const report = { scope: 'Chromium local con archivos estáticos de QA. Sin servidor ni integración académica.', links, runs:[] }
const browser = await chromium.launch()
try {
  // Before hydration the GET form must already navigate to a valid URL.
  const plain = await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}})
  const early = await plain.newPage()
  await early.route('**/*', route=>{
    const u=new URL(route.request().url())
    return u.origin===origin&&u.pathname==='/es/catalogo'
      ? route.fulfill({path:files.get(u.pathname),contentType:'text/html; charset=utf-8'}) : route.abort()
  })
  await early.goto(base)
  await early.getByRole('button',{name:'Siguiente →'}).click({timeout:5000})
  await early.waitForURL(base+'?page=2',{timeout:5000})
  report.earlyNavigation=true
  await plain.close()
  for (const width of [1366,390]) {
    const mobile = width < 700
    const ctx = await browser.newContext({ viewport:{width, height:844}, isMobile:mobile, hasTouch:mobile, serviceWorkers:'block' })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',msg=>{ if (msg.type()==='error') errors.push(msg.text()) })
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin!==origin || route.request().method()!=='GET' || !files.has(url.pathname)) {
        errors.push(url.pathname)
        return route.abort()
      }
      return route.fulfill({path:files.get(url.pathname), headers:{
        'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; connect-src 'none'",
        'Cache-Control':'private, no-store',
        'X-Content-Type-Options':'nosniff',
      }})
    })
    page.setDefaultTimeout(5500)
    const btn = name => page.getByRole('button',{name, exact:true})
    const link = name => page.getByRole('link',{name, exact:true})
    const search = page.getByRole('searchbox')
    const cards = page.locator('article')
    const status = page.locator('#resultados [role=status]')
    async function stable() {
      await page.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Desborde en ' + page.url())
      assert.deepEqual(errors,[])
    }
    try {
      await page.goto(base)
      await stable()
      assert.equal(await search.count(),0)
      assert.equal(await cards.count(),24)
      assert.match(await status.textContent(),/^327 equipos/)
      await cards.first().locator('img').evaluate(img=>img.decode())
      if(process.env.HTS_RESULTS)await page.screenshot({path:join(process.env.HTS_RESULTS,'registros','catalogo-'+width+'.png')})
      const ids = new Set()
      do {
        const entries = await cards.evaluateAll(items => items.map(item => ({
          code:item.id, links:[...item.querySelectorAll('a')].map(a=>a.href), img:item.querySelector('img').src,
        })))
        const suffix = ids.size ? '?page=' + (1 + ids.size/24) : ''
        for (const item of entries) {
          const href = base + '/' + item.code + suffix
          assert.deepEqual(item.links,[href,href+'#cotizar'])
          assert.equal(item.img,origin+'/_hts-qa/sim-'+item.code.slice(-3)+'.webp')
          ids.add(item.code)
        }
        if (!await btn('Siguiente →').count()) break
        await btn('Siguiente →').click()
        await page.waitForURL(url => url.searchParams.get('page')===String(1 + ids.size/24))
      } while (ids.size < 327)
      assert.equal(ids.size,327)
      await btn('← Anterior').click()
      await link('Catálogo').first().click()
      await page.getByText('Página 1 de 14',{exact:true}).waitFor()
      await btn('Cámaras').click()
      await page.getByLabel('Subcategoría').selectOption({index:1})
      await link('Abrir buscador').click()
      await search.fill('cámara con audio')
      const suggestion = page.getByRole('search').getByRole('button').nth(2)
      await suggestion.waitFor()
      await search.press('Enter')
      await page.getByRole('button',{name:/^Filtros/}).click()
      await page.locator('#filtros').getByLabel('Marca').selectOption({index:1})
      await page.locator('#filtros').getByLabel('Orden').selectOption('asc')
      await btn('Hogar').click()
      await stable()
      const filtered = new URL(page.url())
      for (const key of ['category','type','brand','need','q','order']) assert(filtered.searchParams.get(key))
      const codes = await cards.evaluateAll(els=>els.slice(0,4).map(el=>el.id))
      assert.equal(codes.length,4)
      await cards.first().getByRole('button').click()
      await cards.nth(1).getByText('Ver producto').click()
      await link('Ver selección (1)').waitFor()
      await page.locator('main img').first().evaluate(img=>img.decode())
      await btn('Ver enlace privado').click()
      assert.equal(await page.locator('.qa-link').innerText(),'/es/catalogo/'+codes[1])
      await page.locator('.qa-preview summary').click()
      assert((await page.locator('.qa-preview p').innerText()).includes(codes[1]))
      await stable()
      await btn('Añadir al comparador').click()
      await link('Ver selección (2)').click()
      await page.locator('table thead a').nth(1).waitFor()
      const units = page.locator('.hts-quote input').first()
      await units.fill('0')
      await page.getByText('Indica una cantidad de 1 a 999.').waitFor()
      await units.fill('3')
      await page.locator('.qa-preview summary').click()
      const draft = await page.locator('.qa-preview p').innerText()
      assert(draft.includes('3 ×') && draft.includes(codes[0]) && draft.includes(codes[1]))
      await stable()
      await page.getByText('Comparar por código').click()
      await page.getByLabel('Código del equipo 3').fill(codes[2])
      await btn('Comparar').click()
      await page.locator('table thead a').nth(2).waitFor()
      assert((await page.locator('.qa-preview p').textContent()).includes(codes[2]))
      await link('← Volver al catálogo').click()
      await page.locator('#'+codes[1]).waitFor()
      await link('Comparar equipos (2)').waitFor()
      await stable()
      assert.equal(new URL(page.url()).search,filtered.search)
      assert.equal(await search.inputValue(),'cámara con audio')
      assert(await cards.nth(1).evaluate(el=>el.getBoundingClientRect().top<innerHeight && el.getBoundingClientRect().bottom>0))
      await cards.nth(2).getByRole('button').click()
      await cards.nth(3).getByText('Cotizar',{exact:true}).click()
      await link('Ver selección (3)').waitFor()
      assert(await btn('Añadir al comparador').isDisabled())
      await link('← Volver al catálogo').click()
      await link('Comparar equipos (3)').waitFor()
      await btn('Limpiar todo').click()
      await search.fill(codes[0])
      await suggestion.click()
      assert.equal(await cards.first().getAttribute('id'),codes[0])
      await search.fill('SIM-QA-'+codes[0].slice(-3))
      assert(await page.locator('#'+codes[0]).count())
      await search.fill('qa-sin-coincidencias')
      await btn('Ver todos los equipos').click()
      await btn('Cerrar buscador').click()
      await link('Servicios').click()
      await link('Ver equipos').waitFor()
      await stable()
      await page.locator('main').getByRole('link',{name:'Solicitar cotización'}).click()
      await page.getByText('Contacto y cotizaciones').waitFor()
      await stable()
      await page.locator('footer').getByRole('link',{name:'Catálogo'}).click()
      await link('Contacto').click()
      await link('Abrir buscador').click()
      await search.waitFor()
      await search.press('Escape')
      await search.waitFor({state:'hidden'})
      await link('Acceso al aula ↗').click()
      await page.getByRole('heading',{name:'El aula aún no está conectada'}).waitFor()
      assert.equal(await page.locator('input').count(),0)
      await stable()
      await link('Volver al catálogo').click()
      await page.reload()
      await link('Comparar equipos (3)').waitFor()
      await stable()
      report.runs.push({width, cards:ids.size, filters:6, quote:3, academy:'sin conexión', errors})
    } catch (e) {
      console.error(width, page.url(), errors)
      throw e
    } finally {
      await ctx.close()
    }
  }
} finally { await browser.close() }
console.log(JSON.stringify(report))
