import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cmsHeadPlugin, hostOf, readCms } from './scripts/cms-head.mjs'
import { HOME_SEO } from './src/lib/seo.js'

/* Nội dung CMS (scripts/fetch-cms.mjs ghi trước khi build): thẻ head, endpoint lead.
   Giá trị trong CMS được ưu tiên hơn biến môi trường Vercel. */
const cms = readCms(fileURLToPath(new URL('./src/generated/cms-content.json', import.meta.url)))
if (/^https:\/\/\S+$/.test(cms.lead?.endpoint || '')) process.env.VITE_LEAD_ENDPOINT = cms.lead.endpoint
/* tracker analytics → Edge Function collect của Supabase CMS */
const cmsUrl = (process.env.CMS_SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
if (cmsUrl && !process.env.VITE_CMS_COLLECT_URL) process.env.VITE_CMS_COLLECT_URL = `${cmsUrl}/functions/v1/collect`
process.env.VITE_CMS_PROJECT = 'sensa-park'

const siteUrl = new URL(process.env.VITE_SITE_URL || loadEnv('production', process.cwd(), 'VITE_').VITE_SITE_URL || 'https://sensaparkmik.vn').origin;

/* Nội dung riêng của domain đang build: sites/<domain>/content.json ({ texts, seo, lists }), versioned trong git.
   src/cms/content.js import 'virtual:site-content' → chỉ file của domain này vào bundle (domain khác không lộ trong JS).
   Thứ tự gộp (content.js): CMS sites[domain] > content.json > CMS chung > mặc định trong code. */
const siteHostName = hostOf(siteUrl).replace(/^www\./, '')
const siteContentFile = fileURLToPath(new URL(`./sites/${siteHostName}/content.json`, import.meta.url))
/* ngôn ngữ giao diện của domain (sites/<domain>/site.env: VITE_SITE_LANG=en); mặc định tiếng Việt */
const siteLang = (process.env.VITE_SITE_LANG || loadEnv('production', process.cwd(), 'VITE_').VITE_SITE_LANG || 'vi').trim()
const readSiteContent = () => (existsSync(siteContentFile) ? JSON.parse(readFileSync(siteContentFile, 'utf8')) : {})
const SITE_CONTENT_ID = 'virtual:site-content'
function siteContentPlugin() {
  return {
    name: 'sensa-site-content',
    resolveId: (id) => (id === SITE_CONTENT_ID ? `\0${SITE_CONTENT_ID}` : null),
    load(id) {
      if (id !== `\0${SITE_CONTENT_ID}`) return null
      if (existsSync(siteContentFile)) this.addWatchFile(siteContentFile)
      return `export default ${JSON.stringify(readSiteContent())}`
    },
    /* <title>, description, og/twitter, tên WebPage trong JSON-LD tĩnh của index.html theo SEO trang chủ của domain
       (RouteSeo cũng đặt lại lúc chạy; thay ở đây để HTML gốc + JSON-LD khớp ngay từ đầu) */
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const home = readSiteContent().seo?.['/']
        const v = home?.vi && typeof home.vi === 'object' ? home.vi : home || {}
        let out = html
        if (v.title) out = out.replaceAll(HOME_SEO.title, v.title)
        if (v.description) out = out.replaceAll(HOME_SEO.description, v.description)
        /* domain tiếng Anh (VITE_SITE_LANG=en trong site.env): <html lang>, og:locale, hreflang, inLanguage của JSON-LD
           và các chuỗi tiếng Việt còn lại trong index.html (geo.placename, JSON-LD…) theo nhóm "translations" của content.json.
           Domain tiếng Việt: không đổi gì. */
        if (siteLang === 'en') {
          out = out.replace(/<html lang="vi">/, '<html lang="en">').replaceAll('vi_VN', 'en_US').replaceAll('"vi-VN"', '"en"')
          const dict = readSiteContent().translations || {}
          for (const vi of Object.keys(dict).sort((a, b) => b.length - a.length)) {
            /* chỉ thay nguyên cả giá trị trong dấu nháy (content="…", "name": "…") — tránh khoá ngắn như "tr" ăn vào "true" */
            const en = dict[vi]
            if (typeof en === 'string' && !en.includes('"') && out.includes(`"${vi}"`)) out = out.replaceAll(`"${vi}"`, `"${en}"`)
          }
        }
        return out
      },
    },
  }
}
export default defineConfig({
  // USERNAME có thể được kế thừa từ tài khoản mở sandbox. whoami đọc tài khoản thực chạy Vite.
  cacheDir: process.platform === 'win32'
    ? 'node_modules/.vite-cache/' + execFileSync(join(process.env.SystemRoot, 'System32', 'whoami.exe'), {
        encoding: 'utf8', windowsHide: true,
      }).trim().replace(/[^\w.-]/g, '_')
    : 'node_modules/.vite',
  /* site không có trình tải GTM riêng → chèn snippet GTM chuẩn vào <head>.
     Thẻ theo domain đang build: CMS "Thẻ head & tracking" (riêng domain → tất cả domain → site.env). */
  plugins: [react(), siteContentPlugin(), cmsHeadPlugin(cms, { gtm: true, host: hostOf(siteUrl) }), {
    name: 'sensa-site-origin',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('https://sensaparkmik.vn', siteUrl) },
  }],
})
