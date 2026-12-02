/* ============================================================
   NỘI DUNG TỪ CMS (bản đã đăng) — đè lên nội dung mặc định trong code.
   src/generated/cms-content.json do scripts/fetch-cms.mjs tải từ Supabase lúc build (không có file → dùng mặc định).
   Quy ước khoá (khớp src/cms/schema.js và sensa-park-cms):
   - texts["lead.title"]              → chữ giao diện (mặc định ở src/cms/ui.js) — đọc bằng t()
   - texts["site.hero.description"]   → dữ liệu src/data/project.js theo đường dẫn — đọc qua `site`
   - images["hero.background"]        → { src } ảnh (đã tải về public/assets/cms/) — đọc bằng img()
   - settings["site.contact.hotline"] → thông tin chung
   ============================================================ */
import { project } from '../data/project';
import galleryData from '../data/gallery.json';
import { FILTERS, GALLERY_ITEMS } from '../data/dataAmenities';
import UI from './ui';
import { applyList, inLists } from './lists-core';
import { CMS_LISTS } from './lists';
import { resolveSiteContent, siteHost } from './site-content';

const files = import.meta.glob('../generated/cms-content.json', { eager: true, import: 'default' });
/* nội dung chung + lớp riêng của domain đang build (VITE_SITE_URL trong sites/<domain>/site.env) */
export const cms = resolveSiteContent(Object.values(files)[0] || {}, siteHost(import.meta.env?.VITE_SITE_URL));

/* site chỉ có tiếng Việt: giá trị là chuỗi (hoặc { vi }) */
const pick = (v) => (v == null ? undefined : typeof v === 'string' ? v : v.vi || undefined);

/** Chữ giao diện: CMS → mặc định (ui.js). t('loan.title') hoặc t('floor.subtitle', { n: 20 }) */
export function t(key, vars) {
  let s = pick(cms.texts?.[key]) ?? UI[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}

/** Danh sách nhiều dòng (mỗi dòng một mục) */
export const tList = (key) => t(key).split('\n').map((x) => x.trim()).filter(Boolean);

/** Ảnh: CMS → mặc định */
export const img = (key, fallback) => cms.images?.[key]?.src || fallback;

/* gán giá trị theo đường dẫn "a.0.b", sao chép nông từng tầng để không sửa dữ liệu gốc */
function setPath(root, path, value) {
  const keys = path.split('.');
  const out = Array.isArray(root) ? [...root] : { ...root };
  let cur = out;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const next = cur[keys[i]];
    if (next == null || typeof next !== 'object') return out; // đường dẫn không tồn tại → bỏ qua
    cur[keys[i]] = Array.isArray(next) ? [...next] : { ...next };
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = value;
  return out;
}

const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const specOf = (key) => CMS_LISTS.find((l) => l.key === key);
const lists = cms.lists || {};
/** Danh sách sau khi áp CMS (không có trong CMS → mặc định) */
const listOf = (key, defaults) => (Array.isArray(lists[key]) && specOf(key) ? applyList(defaults, lists[key], specOf(key), pick) : defaults);

function applySiteOverrides(data) {
  let s = data;
  /* danh sách thêm/bớt được: thay cả mảng; khoá phẳng cũ cùng tiền tố bị bỏ qua */
  for (const spec of CMS_LISTS.filter((l) => l.key.startsWith('site.'))) {
    const path = spec.key.slice(5);
    const defaults = getPath(s, path);
    if (Array.isArray(lists[spec.key]) && Array.isArray(defaults)) s = setPath(s, path, listOf(spec.key, defaults));
  }
  for (const [key, v] of Object.entries(cms.texts || {})) {
    if (key.startsWith('site.') && pick(v) !== undefined && !inLists(key, lists)) s = setPath(s, key.slice(5), pick(v));
  }
  for (const [key, v] of Object.entries(cms.settings || {})) {
    if (key.startsWith('site.') && v) s = setPath(s, key.slice(5), v);
  }
  return s;
}

/** Dữ liệu dự án (project.js) đã áp CMS — dùng thay cho `project` trong component */
export const site = applySiteOverrides(project);

/** Gallery 3 nhóm (gallery.json) đã áp CMS — dùng thay cho import gallery.json trong component */
export const cmsGallery = Object.fromEntries(Object.entries(galleryData).map(([k, g]) => [k, { ...g, items: listOf(`gallery.${k}.items`, g.items) }]));

/** Carousel tiện ích nổi bật (dataAmenities.js) đã áp CMS — giữ thứ tự nhóm theo FILTERS */
export const cmsAmenityItems = FILTERS.flatMap((f) => listOf(`amenities.${f.key}`, GALLERY_ITEMS.filter((i) => i.category === f.key))
  .map((i) => ({ ...i, category: f.key })));

/** Bố cục trang chủ: thứ tự, section ẩn, biến thể */
export const cmsLayout = {
  order: cms.layout?.order || [],
  hidden: new Set(cms.layout?.hidden || []),
  variants: cms.layout?.variants || {},
};

/** SEO 1 trang: { title, description, ogImage } — mọi trường đều tuỳ chọn */
export function cmsSeo(path) {
  const p = cms.seo?.[path];
  if (!p) return {};
  const v = p.vi && typeof p.vi === 'object' ? p.vi : p;
  return { title: v.title, description: v.description, ogImage: p.ogImage?.src };
}
