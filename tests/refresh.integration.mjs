import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const site=process.argv[2]||'http://127.0.0.1:8787'
const executablePath=process.env.STUDIO_CHROMIUM || undefined
const browser=await chromium.launch({executablePath,args:['--no-sandbox']})
try {
  const page=await browser.newPage({viewport:{width:320,height:780},hasTouch:true,isMobile:true,locale:'ru-RU'})
  const requests=[]
  const pageErrors=[]
  page.on('request',req=>{
    const url=new URL(req.url())
    if (url.pathname.startsWith('/api/')) requests.push(url.pathname+url.search)
  })
  page.on('pageerror',err=>pageErrors.push(err))
  const count=path=>requests.filter(value=>value===path).length
  await page.goto(site)
  await page.getByRole('heading',{name:'Твоя студия контента'}).waitFor()
  await page.getByRole('button',{name:'Обновить данные'}).waitFor()
  await page.waitForFunction(()=>![...document.querySelectorAll('button')].find(x=>x.getAttribute('aria-label')==='Обновить данные').disabled)
  const initial=count('/api/categories')
  assert.equal(initial,1)
  await page.waitForTimeout(5400)
  assert.equal(count('/api/categories'),initial,'Idle dashboard must no longer poll every five seconds')
  await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/categories'),page.getByRole('button',{name:'Обновить данные'}).click()])
  assert.equal(count('/api/categories'),2)
  await page.goto(site+'/publications')
  await page.getByRole('heading',{name:'Публикации',exact:true}).waitFor()
  await page.waitForFunction(()=>![...document.querySelectorAll('button')].find(x=>x.getAttribute('aria-label')==='Обновить данные').disabled)
  if (process.env.EXPECT_LIGHTWEIGHT_CATEGORIES==='1') {
    assert.equal(count('/api/categories?counts=0'),1)
    assert.equal(count('/api/categories'),2,'Filter options must not read publication/idea counts')
    const light=await (await page.request.get(site+'/api/categories?counts=0')).json()
    assert(light.length>0&&Array.isArray(light[0].path))
    assert.equal(Object.hasOwn(light[0],'ready_count'),false)
    const full=await (await page.request.get(site+'/api/categories')).json()
    assert.equal(typeof full[0].ready_count,'number')
    assert.deepEqual(full.map(v=>v.id),light.map(v=>v.id))
  } else {
    assert.equal(count('/api/categories?counts=0'),0,'Frontend-only build must work with existing API untouched')
    assert.equal(count('/api/categories'),3)
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320)
  assert.deepEqual(pageErrors,[])
} finally {
  await browser.close()
}
console.log('read pressure browser check passed: quiet dashboard; manual refresh; counter-free selectors; narrow mobile header.')
