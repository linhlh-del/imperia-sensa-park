// src/lib/gtm.js
// Lớp dataLayer cho GTM — theo mẫu Palm River (palm-river-mkt/src/utils/gtm.js), xem deploy/TRACKING-SETUP.md.
// Code site CHỈ window.dataLayer.push; GTM chuyển tiếp sang GA4 / Google Ads. Đồng thời gửi về dashboard CMS
// qua src/lib/cmsTracker.js (một chỗ duy nhất gọi cmsTrack cho các sự kiện dưới đây).
//
// Sự kiện:
//   virtual_page_view  lần đầu vào trang + mỗi lần đổi route    { page_location, page_path, page_title, content_group }
//   section_view       section hiện ≥ 40% (hoặc ≥ 40% chiều cao màn hình) trong ≥ 1 giây, 1 lần / section / trang { section_id }
//   click_call         bấm a[href^="tel:"]                     { cta_location }
//   click_zalo         bấm link zalo.me / zalo.vn               { cta_location }
//   click_cta          bấm nút / link khác (trừ nút submit form) { cta_location, cta_text, link_url, outbound }
//   popup_open         mở popup đăng ký                         { form_type, cta_location }
//   form_start         lần đầu focus vào ô của 1 form           { form_type }
//   generate_lead      CHỈ khi endpoint lead trả thành công     { form_type, apartment_type, lead_source, transaction_id, user_data }
//   web_vitals         LCP / INP / CLS người dùng thật          { metric_name, metric_value, metric_rating, metric_id }
//   loan_calculator_use (giữ từ bản cũ) khi đổi ô trong công cụ tính khoản vay { field }
// Cuộn 25/50/75/90% do trigger Scroll Depth trong GTM (bỏ sự kiện scroll_depth cũ).
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { cmsPageView, cmsTrack } from "./cmsTracker";
import { SUBPAGES } from "./seo";
import { sectionForPath } from "./sections";

/* id section thật trong repo (trang chủ + trang chủ đề). Section con của bài viết chủ đề không tính. */
export const SECTION_IDS = [
  "hero", "tong-quan", "vi-tri", "tien-ich", "tong-hop-tien-ich", "hinhanh", "mat-bang", "chinh-sach-ban-hang",
  "faq", "tin-tuc", "lien-he", "loai-can-ho", "can-ho-chi-tiet", "tinh-tra-gop", "dang-ky-bang-gia", "cau-hoi-thuong-gap",
];
const SECTION_DWELL_MS = 1000;
const NO_TRACK_KEY = "no_track";

const off = () => typeof window === "undefined" || window.__PRERENDER__;

function dl() {
  window.dataLayer = window.dataLayer || [];
  return window.dataLayer;
}

/** Đẩy 1 sự kiện vào dataLayer. Không bao giờ ném lỗi. */
export function pushEvent(event, params = {}) {
  if (off()) return;
  try {
    dl().push({ event, ...params });
  } catch {
    /* noop */
  }
}

/* ───────────── Traffic nội bộ (?no_track=1) ───────────── */
/** true khi máy này đã đánh dấu nội bộ — tracker CMS bỏ qua hoàn toàn */
export function isNoTrack() {
  try {
    return localStorage.getItem(NO_TRACK_KEY) === "1";
  } catch {
    return false;
  }
}

function markInternalTraffic() {
  try {
    const q = new URLSearchParams(window.location.search).get(NO_TRACK_KEY);
    if (q === "1") localStorage.setItem(NO_TRACK_KEY, "1");
    if (q === "0") localStorage.removeItem(NO_TRACK_KEY);
  } catch {
    /* noop */
  }
  /* GTM đọc biến DL traffic_type, gắn vào Google tag để GA4 lọc (Data filter "Internal traffic") */
  if (isNoTrack()) dl().push({ traffic_type: "internal" });
}

/* ───────────── Vị trí CTA ───────────── */
function ctaLocationOf(el) {
  const tagged = el.closest?.("[data-cta-location]");
  if (tagged) return tagged.getAttribute("data-cta-location");
  if (el.closest?.("form")) return "form";
  if (el.closest?.("header")) return "header";
  if (el.closest?.("footer")) return "footer";
  const section = el.closest?.("section[id]");
  return section ? section.id : "other";
}

let lastCtaLocation = "other";

/** Gọi khi popup đăng ký mở. formType: "popup" (khách bấm nút) | "popup_auto" (tự mở khi cuộn) */
export function trackPopupOpen(formType = "popup") {
  const ctaLocation = formType === "popup_auto" ? "auto" : lastCtaLocation;
  pushEvent("popup_open", { form_type: formType, cta_location: ctaLocation });
  cmsTrack("cta_click", `popup_open:${ctaLocation}`);
}

const formTypeOf = (form) => form?.getAttribute("data-form-type") || "unknown";

function onClick(ev) {
  try {
    const el = ev.target?.closest?.("a, button, [role='button']");
    if (!el) return;
    lastCtaLocation = ctaLocationOf(el);
    const href = el.getAttribute("href") || "";
    if (/^tel:/i.test(href)) {
      pushEvent("click_call", { cta_location: lastCtaLocation });
      cmsTrack("cta_click", `click_call:${lastCtaLocation}`);
    } else if (/zalo\.(me|vn)/i.test(href)) {
      pushEvent("click_zalo", { cta_location: lastCtaLocation });
      cmsTrack("cta_click", `click_zalo:${lastCtaLocation}`);
    } else if (!(el.type === "submit" && el.form)) {
      // Nút / link còn lại: menu, Nhận bảng giá, Khám phá…, xem tin tức, link ngoài.
      // Nút submit form không tính (đã có form_start / generate_lead).
      const text = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("title") || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 100);
      let linkUrl = "";
      let outbound = false;
      if (href && !href.startsWith("#") && !/^javascript:/i.test(href)) {
        try {
          const url = new URL(href, window.location.href);
          linkUrl = url.href.split("?")[0];
          outbound = url.hostname !== window.location.hostname;
        } catch {
          /* noop */
        }
      }
      pushEvent("click_cta", {
        cta_location: lastCtaLocation,
        cta_text: text || "(không có chữ)",
        link_url: linkUrl,
        outbound: outbound ? "yes" : "no",
      });
      cmsTrack("cta_click", `click_cta:${lastCtaLocation}:${text.slice(0, 60)}`);
    }
  } catch {
    /* noop */
  }
}

const startedForms = new WeakSet();
function onFocusIn(ev) {
  try {
    const field = ev.target;
    if (!field?.closest || !/^(INPUT|SELECT|TEXTAREA)$/.test(field.tagName)) return;
    const form = field.closest("form");
    if (!form || startedForms.has(form)) return;
    startedForms.add(form);
    pushEvent("form_start", { form_type: formTypeOf(form) });
    cmsTrack("form_start", formTypeOf(form));
  } catch {
    /* noop */
  }
}

/* ───────────── section_view: ≥ 40% trong ≥ 1 giây ───────────── */
let io = null;
const timers = new Map();
const seen = new Set();
const observedEls = new WeakSet();

const sectionKey = (id) => `${window.location.pathname}#${id}`;

function observeSections() {
  if (!io) return;
  SECTION_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el && !observedEls.has(el)) {
      observedEls.add(el);
      io.observe(el);
    }
  });
}

function initSectionView() {
  if (!("IntersectionObserver" in window)) return;
  io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const id = entry.target.id;
        const key = sectionKey(id);
        if (seen.has(key)) return;
        // Section cao hơn màn hình không bao giờ đạt 40% diện tích → tính theo 40% chiều cao viewport.
        const visible =
          entry.isIntersecting &&
          (entry.intersectionRatio >= 0.4 || entry.intersectionRect.height >= window.innerHeight * 0.4);
        if (visible && !timers.has(key)) {
          timers.set(
            key,
            setTimeout(() => {
              timers.delete(key);
              seen.add(key);
              pushEvent("section_view", { section_id: id });
              cmsTrack("section_view", id);
            }, SECTION_DWELL_MS),
          );
        } else if (!visible && timers.has(key)) {
          clearTimeout(timers.get(key));
          timers.delete(key);
        }
      });
    },
    { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
  );
  observeSections();
  // Section render muộn (đổi route, lazy) → quét lại
  new MutationObserver(() => observeSections()).observe(document.getElementById("root") || document.body, {
    childList: true,
    subtree: true,
  });
}

/* ───────────── Web Vitals người dùng thật ───────────── */
async function initWebVitals() {
  try {
    const { onLCP, onINP, onCLS } = await import("web-vitals");
    const send = ({ name, value, rating, id }) =>
      pushEvent("web_vitals", {
        metric_name: name,
        metric_value: Math.round(name === "CLS" ? value * 1000 : value),
        metric_rating: rating,
        metric_id: id,
      });
    onLCP(send);
    onINP(send);
    onCLS(send);
  } catch {
    /* noop */
  }
}

let started = false;
/** Gọi 1 lần ở main.jsx (trước khi render) */
export function initGtmEvents() {
  if (started || off()) return;
  started = true;
  markInternalTraffic();
  document.addEventListener("click", onClick, { capture: true, passive: true });
  document.addEventListener("focusin", onFocusIn, { capture: true, passive: true });
  initSectionView();
  initWebVitals();
}

/* ───────────── virtual_page_view ───────────── */
const SUBPAGE_PATHS = new Set(SUBPAGES.map((p) => p.path));

/** Nhóm nội dung theo route thực tế của repo */
export function contentGroupOf(path) {
  if (path === "/" || sectionForPath(path)) return "Trang chủ";
  if (path === "/tin-tuc") return "Tin tức - danh sách";
  if (/^\/tin-tuc\/[^/]+$/.test(path)) return "Tin tức - bài viết";
  if (path === "/cam-on") return "Cảm ơn";
  if (SUBPAGE_PATHS.has(path)) return "Trang chủ đề";
  return "Khác";
}

let lastPushedPath = null; // StrictMode (dev) chạy effect 2 lần → bỏ bản trùng liên tiếp

/** Hook đặt ở App: effect của App chạy SAU RouteSeo (component con) → document.title đã là title mới */
export function useRouteTracking() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (off()) return;
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    if (lastPushedPath === path) return;
    lastPushedPath = path;
    pushEvent("virtual_page_view", {
      page_location: window.location.href,
      page_path: path,
      page_title: document.title,
      content_group: contentGroupOf(path),
    });
    cmsPageView(path);
  }, [pathname]);
}

/* ───────────── generate_lead ───────────── */

/** Số VN → E.164 (+84…). Trả "" nếu không hợp lệ. */
export function toE164(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("84")) d = d.slice(2);
  else if (d.startsWith("0")) d = d.slice(1);
  if (d.length < 8 || d.length > 10) return "";
  return `+84${d}`;
}

function uuid() {
  try {
    if (crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* noop */
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Nguồn lead: utm_source của phiên, không có thì kênh (tracker CMS lưu ở sessionStorage) */
function leadSource() {
  try {
    const q = new URLSearchParams(window.location.search);
    const src = JSON.parse(sessionStorage.getItem("cms_src") || "{}") || {};
    const first = JSON.parse(sessionStorage.getItem("sensa_first_touch") || "{}") || {};
    return q.get("utm_source") || src.utm_source || first.utm_source || src.channel || "(direct)";
  } catch {
    return "(direct)";
  }
}

/**
 * Gọi SAU KHI endpoint lead trả success (App.submitLead). Trang /cam-on KHÔNG bắn conversion.
 * transaction_id giúp Google Ads loại trùng. SĐT chỉ đi dạng E.164 trong user_data rồi xoá ngay.
 */
export function trackLead({ formType, apartmentType, leadId, phone }) {
  const phoneE164 = toE164(phone);
  pushEvent("generate_lead", {
    form_type: formType || "unknown",
    apartment_type: apartmentType || "",
    lead_source: leadSource(),
    transaction_id: leadId || uuid(),
    user_data: phoneE164 ? { phone_number: phoneE164 } : undefined,
  });
  // Không để SĐT nằm lại trong model dataLayer cho các tag sau
  if (!off()) {
    try {
      dl().push({ user_data: undefined });
    } catch {
      /* noop */
    }
  }
  cmsTrack("lead", formType || "unknown");
}
