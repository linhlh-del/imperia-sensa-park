/**
 * Kiểm tra UI + dataLayer cho MỌI domain đã build (dist-sites/<domain>/) — Phần 1 & 2 đặc tả tracking / nội dung vệ tinh.
 *
 *   npm run build:sites && node scripts/audit-domains.mjs            → tmp/audit-domains-results.json
 *
 * UI (375px và 1440px, 8 trang mỗi domain):
 *   - không tràn ngang: scrollWidth ≤ innerWidth
 *   - tiêu đề không bị cắt: heading không tràn ngang khung của nó
 *   - số dòng mỗi heading hiển thị so với domain chính cùng vị trí: chênh ≤ 1 dòng
 *   - không lỗi console / lỗi JS
 * dataLayer (mỗi domain, 1440px): virtual_page_view, section_view, click_call, click_zalo, click_cta, popup_open, form_start,
 *   generate_lead (endpoint lead bị CHẶN và trả giả thành công — không gửi lead thật), user_data xoá sau lead, no_track.
 * Mọi request ra ngoài (GTM, Supabase, worker lead…) bị chặn / trả giả.
 */
import http from 'node:http'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer'
import { listSites } from './sites.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MAIN = 'sensaparkmik.vn'
const ROUTES = ['/', '/tong-quan', '/faq', '/vi-tri', '/tien-ich', '/mat-bang', '/bang-gia', '/tin-tuc']
const VIEWPORTS = [{ width: 375, height: 812, isMobile: true, hasTouch: true }, { width: 1440, height: 900 }]
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon' }

function serve(dir, port) {
  const server = http.createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    let rel = pathname.replace(/^\/+/, '')
    if (['/lien-he', '/chinh-sach-ban-hang'].includes(pathname)) rel = 'index.html'
    let file = path.resolve(dir, rel || 'index.html')
    let status = 200
    try { if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html'); await fs.access(file) } catch { status = 404; file = path.join(dir, '404.html') }
    res.writeHead(status, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' })
    res.end(await fs.readFile(file).catch(() => ''))
  })
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r(server)))
}

const sites = listSites(root).filter((s) => existsSync(path.join(root, 'dist-sites', s, 'index.html')))
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] })
const results = { ui: {}, dataLayer: {}, summary: {} }
const leadRequests = []

async function newPage(base, viewport, errors) {
  const page = await browser.newPage()
  await page.setViewport(viewport)
  /* popup tự mở khi cuộn (1 lần / phiên) làm số heading thay đổi theo thời điểm → tắt khi đo */
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('sensa_popup_seen', '1') } catch { /* */ } })
  await page.setRequestInterception(true)
  page.on('request', (r) => {
    const url = r.url()
    if (url.startsWith(base)) return r.continue()
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
    if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors })
    if (/workers\.dev\/lead/.test(url)) {
      leadRequests.push({ url, body: r.postData() })
      return r.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ success: true, id: 'audit-lead-1' }) })
    }
    return r.respond({ status: 204, body: '' }) // GTM, ảnh CDN, Supabase… trả rỗng
  })
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e.message).slice(0, 200)}`))
  return page
}

/* cuộn hết trang để nội dung tải sau xuất hiện, rồi đo */
async function measure(page) {
  await page.evaluate(async () => {
    const step = innerHeight * 0.8
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)) }
    scrollTo(0, 0)
    await new Promise((r) => setTimeout(r, 300))
  })
  return page.evaluate(() => {
    const clean = (s) => s.replace(/ /g, ' ').replace(/\s+/g, ' ').trim()
    const heads = [...document.querySelectorAll('h1, h2, h3')].filter((el) => {
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
      return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && !el.closest('[hidden], [aria-hidden="true"], dialog:not([open])')
    }).map((el) => {
      const cs = getComputedStyle(el)
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2
      const h = el.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      return { tag: el.tagName, text: clean(el.textContent).slice(0, 80), lines: Math.max(1, Math.round(h / lh)), clipped: el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' }
    })
    return { scrollWidth: document.documentElement.scrollWidth, innerWidth: innerWidth, heads }
  })
}

let port = 4310
const servers = {}
for (const site of sites) {
  const base = `http://127.0.0.1:${port}`
  servers[site] = { base, server: await serve(path.join(root, 'dist-sites', site), port++) }
}

/* ---------- UI ---------- */
for (const site of [MAIN, ...sites.filter((s) => s !== MAIN)]) {
  if (!servers[site] || process.env.SKIP_UI === '1') continue
  const { base } = servers[site]
  results.ui[site] = {}
  for (const vp of VIEWPORTS) {
    for (const route of ROUTES) {
      const errors = []
      const page = await newPage(base, vp, errors)
      await page.goto(base + route, { waitUntil: 'networkidle0', timeout: 60000 })
      const m = await measure(page)
      await page.close()
      results.ui[site][`${vp.width}${route}`] = { ...m, errors }
    }
  }
}
let uiChecks = 0, uiFails = 0
const uiIssues = []
for (const site of Object.keys(results.ui)) {
  for (const [key, m] of Object.entries(results.ui[site])) {
    uiChecks += 1
    const issues = []
    if (m.scrollWidth > m.innerWidth) issues.push(`tràn ngang ${m.scrollWidth}>${m.innerWidth}`)
    const clipped = m.heads.filter((h) => h.clipped)
    if (clipped.length) issues.push(`heading bị cắt: ${clipped.map((h) => h.text).join(' | ')}`)
    if (m.errors.length) issues.push(`console: ${m.errors.join(' | ')}`)
    const main = results.ui[MAIN]?.[key]
    if (site !== MAIN && main) {
      if (main.heads.length !== m.heads.length) issues.push(`số heading hiển thị ${m.heads.length} ≠ ${main.heads.length}`)
      else m.heads.forEach((h, i) => { const d = h.lines - main.heads[i].lines; if (Math.abs(d) > 1) issues.push(`${h.tag} "${h.text}" ${h.lines} dòng (chính ${main.heads[i].lines})`) })
      m.maxLineDelta = Math.max(0, ...m.heads.map((h, i) => Math.abs(h.lines - (main.heads[i]?.lines ?? h.lines))))
    }
    if (issues.length) { uiFails += 1; uiIssues.push(`${site} ${key}: ${issues.join('; ')}`) }
  }
}

/* ---------- dataLayer ---------- */
const evs = (page) => page.evaluate(() => (window.dataLayer || []).filter((e) => e && typeof e === 'object' && !Array.isArray(e) && !('0' in e)).map((e) => JSON.parse(JSON.stringify(e, (k, v) => (v === undefined ? '__undefined__' : v)))))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
for (const site of sites) {
  const { base } = servers[site]
  const errors = []
  const checks = []
  const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) })
  const page = await newPage(base, VIEWPORTS[1], errors)
  /* chặn điều hướng thật của tel: / zalo / link ngoài (sự kiện vẫn được ghi ở pha capture) */
  await page.evaluateOnNewDocument(() => {
    addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="tel:"], a[href*="zalo"], a[target="_blank"]'); if (a) e.preventDefault() })
    try { sessionStorage.setItem('sensa_popup_seen', '1') } catch { /* */ }
  })
  await page.goto(`${base}/?no_track=0&utm_source=audit`, { waitUntil: 'networkidle0' })
  let list = await evs(page)
  const vpv = list.find((e) => e.event === 'virtual_page_view')
  check('virtual_page_view trang chủ', vpv && vpv.content_group === 'Trang chủ' && vpv.page_path === '/' && vpv.page_title && vpv.page_location, vpv)
  check('không có traffic_type khi no_track=0', !list.some((e) => e.traffic_type))

  await page.evaluate(() => document.getElementById('tong-quan').scrollIntoView({ block: 'start' }))
  await sleep(2500)
  list = await evs(page)
  const sv = list.filter((e) => e.event === 'section_view').map((e) => e.section_id)
  check('section_view sau ≥1s (tong-quan)', sv.includes('tong-quan'), sv)

  await page.evaluate(() => document.querySelector('[data-cta-location="floating"] a[href^="tel:"]').click())
  await page.evaluate(() => document.querySelector('[data-cta-location="floating"].fixed a[href*="zalo"]').click())
  await page.evaluate(() => document.querySelector('#tong-quan a.btn-base').click())
  await sleep(300)
  list = await evs(page)
  const call = list.find((e) => e.event === 'click_call'), zalo = list.find((e) => e.event === 'click_zalo'), cta = list.find((e) => e.event === 'click_cta')
  check('click_call cta_location=floating', call?.cta_location === 'floating', call)
  await page.evaluate(() => document.querySelector('footer a[href^="tel:"]').click())
  const callFooter = (await evs(page)).filter((e) => e.event === 'click_call')[1]
  check('click_call cta_location=footer', callFooter?.cta_location === 'footer', callFooter)
  check('click_zalo cta_location=floating', zalo?.cta_location === 'floating', zalo)
  check('click_cta đủ tham số', cta && cta.cta_location === 'tong-quan' && cta.cta_text && cta.cta_text.length <= 100 && /^https?:\/\/[^?]+$/.test(cta.link_url) && cta.outbound === 'no', cta)

  await page.goto(`${base}/`, { waitUntil: 'networkidle0' })
  await page.evaluate(() => document.querySelector('header button.btn-base, header .btn-base').click())
  await page.waitForSelector('form[data-form-type="popup"]')
  list = await evs(page)
  const pop = list.find((e) => e.event === 'popup_open')
  check('popup_open form_type + cta_location=header', pop?.form_type === 'popup' && pop?.cta_location === 'header', pop)
  await page.focus('form[data-form-type="popup"] [name="name"]')
  await page.type('form[data-form-type="popup"] [name="name"]', 'TEST AUDIT')
  await page.type('form[data-form-type="popup"] [name="phone"]', '0901234567')
  list = await evs(page)
  const fsEv = list.filter((e) => e.event === 'form_start')
  check('form_start 1 lần, form_type=popup', fsEv.length === 1 && fsEv[0].form_type === 'popup', fsEv)
  const before = leadRequests.length
  await page.click('form[data-form-type="popup"] [type="submit"]')
  await page.waitForFunction(() => location.pathname === '/cam-on', { timeout: 15000 }).catch(() => {})
  await sleep(400)
  list = await evs(page)
  const lead = list.find((e) => e.event === 'generate_lead')
  const li = list.indexOf(lead)
  check('generate_lead sau khi endpoint (giả) trả success', lead && lead.form_type === 'popup' && lead.transaction_id === 'audit-lead-1' && lead.lead_source === 'audit' && lead.user_data?.phone_number === '+84901234567', lead)
  check('xoá user_data ngay sau generate_lead', li >= 0 && list[li + 1]?.user_data === '__undefined__' && !list[li + 1]?.event, list[li + 1])
  check('không đẩy tên / SĐT thô vào dataLayer', !JSON.stringify(list).includes('TEST AUDIT') && !JSON.stringify(list).includes('0901234567'))
  check('request lead bị chặn ở trình duyệt (không tới production)', leadRequests.length === before + 1)
  const ty = list.filter((e) => e.event === 'virtual_page_view').pop()
  check('virtual_page_view /cam-on → Cảm ơn', ty?.page_path === '/cam-on' && ty?.content_group === 'Cảm ơn', ty)
  check('không còn gtag conversion', !list.some((e) => e[0] === 'event' || e.send_to))

  await page.goto(`${base}/tin-tuc?no_track=1`, { waitUntil: 'networkidle0' })
  list = await evs(page)
  const firstEvent = list.findIndex((e) => e.event && !/^gtm\./.test(e.event))
  const internal = list.findIndex((e) => e.traffic_type === 'internal')
  check('no_track=1 → traffic_type internal trước mọi sự kiện', internal >= 0 && internal < firstEvent, { internal, firstEvent })
  check('virtual_page_view /tin-tuc → Tin tức - danh sách', list.some((e) => e.event === 'virtual_page_view' && e.content_group === 'Tin tức - danh sách'))
  await page.goto(`${base}/?no_track=0`, { waitUntil: 'networkidle0' })
  check('no_track=0 gỡ đánh dấu', !(await evs(page)).some((e) => e.traffic_type) && (await page.evaluate(() => localStorage.getItem('no_track'))) === null)
  await page.mouse.click(5, 300)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await sleep(500)
  const wv = (await evs(page)).filter((e) => e.event === 'web_vitals')
  check('web_vitals (LCP sau tương tác)', wv.some((e) => e.metric_name === 'LCP' && Number.isInteger(e.metric_value) && e.metric_rating && e.metric_id), wv.slice(0, 2))
  check('không lỗi console khi test dataLayer', errors.length === 0, errors)
  await page.close()
  results.dataLayer[site] = checks
}

await browser.close()
for (const { server } of Object.values(servers)) server.close()
const dlChecks = Object.values(results.dataLayer).flat()
results.summary = {
  ui: `${uiChecks - uiFails}/${uiChecks} trang × viewport đạt`,
  uiIssues,
  maxHeadingLineDelta: Math.max(0, ...Object.values(results.ui).flatMap((s) => Object.values(s).map((m) => m.maxLineDelta || 0))),
  dataLayer: `${dlChecks.filter((c) => c.ok).length}/${dlChecks.length} kiểm tra đạt`,
  dataLayerFails: Object.entries(results.dataLayer).flatMap(([s, cs]) => cs.filter((c) => !c.ok).map((c) => `${s}: ${c.name} → ${JSON.stringify(c.detail)?.slice(0, 300)}`)),
  leadRequestsIntercepted: leadRequests.length,
}
await fs.mkdir(path.join(root, 'tmp'), { recursive: true })
await fs.writeFile(path.join(root, 'tmp/audit-domains-results.json'), JSON.stringify(results, null, 2))
console.log(JSON.stringify(results.summary, null, 2))
if (uiFails || results.summary.dataLayerFails.length) process.exitCode = 1
