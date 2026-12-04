/**
 * Bảng tiêu đề theo domain + kiểm tra trùng nội dung giữa các domain (Phần 2 — nội dung riêng domain vệ tinh).
 *
 *   node scripts/content-diff.mjs                      → đọc dist-sites/<domain>/ của mọi domain trong sites/
 *   node scripts/content-diff.mjs --dir <thư mục>      → thư mục chứa <domain>/ (vd. bản build cũ để so sánh)
 *   node scripts/content-diff.mjs --json out.json      → ghi bảng ra file JSON
 *   node scripts/content-diff.mjs --compare <dir>      → so sánh domain chính với bản build trong <dir> (phải giống hệt)
 *
 * Mỗi trang: <title>, meta description, H1, mọi H2, mọi H3, và dòng eyebrow / tiêu đề phụ / câu dẫn ngay quanh tiêu đề.
 * Chuỗi được phép trùng (tên riêng): tiêu đề bài tin tức, tên tháp, tên phương thức thanh toán của chủ đầu tư.
 * Đọc HTML tĩnh (prerender) bằng Chrome với JavaScript TẮT → đúng nội dung Google nhận được trong HTML.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import puppeteer from 'puppeteer'
import { listSites } from './sites.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined }
const dir = resolve(root, arg('--dir') || 'dist-sites')
const compareDir = arg('--compare') && resolve(root, arg('--compare'))
const MAIN = 'sensaparkmik.vn'
export const ROUTES = ['/', '/tong-quan', '/faq', '/vi-tri', '/tien-ich', '/mat-bang', '/bang-gia', '/tin-tuc']

const fileOf = (base, route) => join(base, route === '/' ? 'index.html' : `${route.slice(1)}/index.html`)

async function extract(page, file) {
  /* nạp HTML tĩnh, chặn mọi tài nguyên (ảnh, css, js) — chỉ cần cây DOM */
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' })
  return page.evaluate(() => {
    const clean = (s) => String(s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim()
    /* tên riêng / mục dữ liệu được phép trùng: bài tin tức, phương thức thanh toán của CĐT, tên tháp, tên loại căn đang chọn */
    const allowed = (el) => Boolean(el.closest('a[href*="/tin-tuc/"], #csbh-panel, .park-residence-title, .apt-info') || el.querySelector?.('a[href*="/tin-tuc/"]'))
    const out = { title: clean(document.title), description: clean(document.querySelector('meta[name="description"]')?.content), h1: [], h2: [], h3: [], sub: [], keep: [] }
    for (const el of document.querySelectorAll('body h1, body h2, body h3')) {
      const text = clean(el.textContent).replace(/[+−]$/, '').trim()
      if (!text) continue
      if (allowed(el)) { out.keep.push(text); continue }
      out[el.tagName.toLowerCase()].push(text)
    }
    /* eyebrow / tiêu đề phụ / câu dẫn ngay quanh tiêu đề section */
    const SUB = '.park-eyebrow:not(nav), .eyebrow, .q-title, .q-lead, .section-subtitle, .amx-eyebrow, .amx-lead, .park-page-copy > p, .park-hero-copy-inner > p'
    for (const el of document.querySelectorAll(SUB)) {
      if (allowed(el)) continue
      const text = clean(el.textContent)
      if (text) out.sub.push(text)
    }
    return out
  })
}

export async function collect(base, sites) {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.setJavaScriptEnabled(false)
  await page.setRequestInterception(true)
  page.on('request', (r) => (r.isNavigationRequest() ? r.continue() : r.abort()))
  const table = {}
  for (const site of sites) {
    table[site] = {}
    for (const route of ROUTES) {
      const file = fileOf(join(base, site), route)
      if (existsSync(file)) table[site][route] = await extract(page, file)
    }
  }
  await browser.close()
  return table
}

const FIELDS = ['title', 'description', 'h1', 'h2', 'h3', 'sub']
const list = (v) => (Array.isArray(v) ? v : v ? [v] : [])

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sites = listSites(root).filter((s) => existsSync(join(dir, s)))
  const table = await collect(dir, sites)
  if (arg('--json')) writeFileSync(resolve(root, arg('--json')), JSON.stringify(table, null, 2))

  /* 1. bảng H1 / title */
  for (const site of sites) {
    console.log(`\n### ${site}`)
    for (const [route, p] of Object.entries(table[site])) console.log(`${route.padEnd(11)} title: ${p.title}\n${''.padEnd(11)} h1:    ${p.h1.join(' | ')}`)
  }

  /* 2. trùng giữa các domain: chuỗi giống nhau (không phân biệt hoa thường) xuất hiện ở ≥ 2 domain */
  const seen = new Map()
  for (const site of sites) for (const [route, p] of Object.entries(table[site])) for (const f of FIELDS) for (const s of list(p[f])) {
    const k = s.toLowerCase()
    if (!seen.has(k)) seen.set(k, new Map())
    if (!seen.get(k).has(site)) seen.get(k).set(site, `${route} ${f}`)
  }
  const dups = [...seen.entries()].filter(([, m]) => m.size > 1)
  let total = 0
  for (const site of sites) for (const p of Object.values(table[site])) for (const f of FIELDS) total += list(p[f]).length
  console.log(`\nTrùng giữa các domain: ${dups.length} chuỗi / ${total} chuỗi đã kiểm tra (${sites.length} domain × ${ROUTES.length} trang)`)
  for (const [s, m] of dups.slice(0, 80)) console.log(`  DUP "${s.slice(0, 90)}" → ${[...m.entries()].map(([d, w]) => `${d} (${w})`).join(', ')}`)

  /* 2b. giữ UI: độ dài chuỗi vệ tinh so với chuỗi cùng vị trí ở domain chính (±15%; H1/H2/H3 ngắn ≤ 40 ký tự: ±20%) */
  let lenBad = 0, lenChecked = 0
  for (const site of sites.filter((s) => s !== MAIN && table[MAIN])) {
    for (const [route, p] of Object.entries(table[site])) for (const f of FIELDS) {
      const a = list(table[MAIN][route]?.[f]), b = list(p[f])
      if (a.length !== b.length) { lenBad += 1; console.log(`  SỐ LƯỢNG ${site}${route} ${f}: ${b.length} (chính: ${a.length})`); continue }
      a.forEach((m, i) => {
        lenChecked += 1
        const tol = /^h[1-3]$/.test(f) && m.length <= 40 ? 0.2 : 0.15
        const r = b[i].length / m.length - 1
        if (Math.abs(r) > tol) { lenBad += 1; console.log(`  ĐỘ DÀI ${site}${route} ${f}[${i}] ${b[i].length}/${m.length} (${(r * 100).toFixed(0)}%): ${b[i].slice(0, 70)}`) }
      })
    }
  }
  if (lenChecked) console.log(`Độ dài so với domain chính: ${lenChecked - lenBad}/${lenChecked} chuỗi trong giới hạn`)

  /* 3. domain chính trước–sau phải giống hệt */
  let changed = 0
  if (compareDir) {
    const before = await collect(compareDir, [MAIN])
    for (const route of ROUTES) for (const f of FIELDS) {
      const a = JSON.stringify(list(before[MAIN][route]?.[f])), b = JSON.stringify(list(table[MAIN]?.[route]?.[f]))
      if (a !== b) { changed += 1; console.log(`  KHÁC ${MAIN}${route} ${f}\n    trước: ${a.slice(0, 300)}\n    sau:   ${b.slice(0, 300)}`) }
    }
    console.log(`Domain chính ${MAIN} so với ${compareDir}: ${changed ? `${changed} trường KHÁC` : 'giống hệt (title, description, H1, H2, H3, eyebrow/câu dẫn)'}`)
  }
  if (dups.length || changed || lenBad) process.exitCode = 1
}
