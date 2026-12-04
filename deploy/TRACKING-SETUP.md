# Imperia Sensa Park – dataLayer, GTM / GA4 và nội dung riêng từng domain

Cập nhật 04/12/2026. Theo mẫu Palm River (`palm-river-mkt/deploy/TRACKING-SETUP.md`). Áp dụng cho 3 domain build từ cùng mã nguồn:

| Domain | Vai trò | GTM (site.env `VITE_GTM_ID`) | GA4 |
| --- | --- | --- | --- |
| sensaparkmik.vn | Chính (nội dung gốc) | GTM-N94VL3QS | chưa có, cần tạo |
| canhoimperiasensa.vn | Vệ tinh: căn hộ an cư cho gia đình | GTM-PT6KKGF6 | chưa có, cần tạo |
| sensapark-residences.vn | Vệ tinh: đầu tư, kết nối khu Đông, dòng tiền | GTM-WW96NG95 | chưa có, cần tạo |

Ba mã GTM lấy từ HTML đang chạy trên từng domain (04/12/2026). Trong repo không có mã nào; mã được chèn lúc build từ CMS "Thẻ head & tracking" (`head.sites[domain].gtmId`) hoặc từ biến môi trường Vercel. Nay đã đưa vào `sites/<domain>/site.env` làm giá trị dự phòng. Thứ tự ưu tiên khi build (`scripts/cms-head.mjs`): CMS riêng domain → CMS chung → `site.env`. Nếu CMS có `head.gtmId` chung thì mã đó đè `site.env` của **mọi** domain, nên để trống ô chung.

Snippet GTM vẫn là snippet chuẩn chèn cuối `<head>` (plugin `cmsHeadPlugin`, không đổi cách tải). Prerender tự gỡ thẻ `gtm.js` khỏi HTML tĩnh, trình duyệt chèn lại khi chạy.

File import: `deploy/gtm-sensa-park-import.json` (16 tag, 12 trigger, 20 biến), sinh từ container Palm River. Một file dùng được cho cả 3 container.

## Việc còn lại (người có quyền GTM / GA4 / Ads / GSC)

1. **GA4**: tạo property "Imperia Sensa Park" (hoặc mỗi domain 1 stream). Điền Measurement ID vào biến `CONST - GA4 ID` (bảng tra theo Page Hostname, đang để `G-XXXXXXXXXX`).
2. **GTM**: import `gtm-sensa-park-import.json` vào từng container GTM-N94VL3QS, GTM-PT6KKGF6, GTM-WW96NG95 (Admin → Import Container → Merge → Rename conflicting). Trước khi import, xem container đang có tag gì (có thể đang dùng sự kiện cũ, xem mục "Đổi so với bản cũ"). Kiểm tra bằng Preview rồi mới Publish.
3. **Google Ads**: chưa có tài khoản / label của dự án trong repo. Điền `CONST - Google Ads ID`, conversionId và label cho tag "Google Ads - Lead form" rồi bỏ Pause. Hai tag Click gọi, Click Zalo (Secondary) cũng đang Pause. Code cũ ở `src/components/ui/Thankyou.jsx` từng gọi `gtag('event','conversion', { send_to: 'AW-18110702521/-Ew3CIv2suYcELnH7btD' })`, nay đã gỡ. Component này không có route nào dùng nên thực tế chưa từng bắn. Nếu AW-18110702521 đúng là tài khoản của dự án thì dùng lại ID và label đó trong tag Lead form.
4. GA4 → Data streams → Enhanced measurement: TẮT "Page changes based on browser history events" và TẮT "Scrolls".
5. GA4 → Events: khi đã có dữ liệu, đánh dấu Key event cho `generate_lead`, `click_call`, `click_zalo`.
6. GA4 → Data filters → Internal traffic: `traffic_type = internal` (mở site với `?no_track=1`), kiểm tra rồi chuyển Active.
7. **Search Console**: mỗi domain là 1 property. Thẻ `google-site-verification` nay đọc từ `VITE_GSC_VERIFICATION` trong `site.env` (cơ chế có sẵn của `cms-head.mjs`; trước đây gắn cứng trong `index.html` cho cả 3 domain). Cả 3 đang dùng chung mã cũ `X-aD_oBwf5…`. Domain nào xác minh bằng mã khác thì thay giá trị. CMS `head.googleVerification` (chung hoặc riêng domain) cũng dùng được và được ưu tiên hơn.
8. Gửi sitemap riêng: `https://<domain>/sitemap.xml` (mỗi bản build tự sinh sitemap, robots, canonical theo domain).
9. Build trên Vercel (`npm run build`, không có `site.env`) sẽ không có GTM / thẻ xác minh nếu CMS và biến môi trường Vercel đều trống. Bản VPS (`npm run build:release`) đọc `site.env` nên không bị ảnh hưởng.

## Sự kiện (code chỉ `window.dataLayer.push`, file `src/lib/gtm.js`)

| Sự kiện | Khi nào | Tham số | CMS (`cmsTrack`) |
| --- | --- | --- | --- |
| `virtual_page_view` | Lần đầu vào trang + mỗi lần đổi route (`useRouteTracking` trong `App.jsx`) | page_location, page_path, page_title, content_group | `pageview` (`cmsPageView`) |
| `section_view` | Section hiện ≥ 40% (hoặc ≥ 40% chiều cao màn hình) trong ≥ 1 giây, 1 lần / section / trang | section_id: hero, tong-quan, vi-tri, tien-ich, tong-hop-tien-ich, hinhanh, mat-bang, chinh-sach-ban-hang, faq, tin-tuc, lien-he, loai-can-ho, can-ho-chi-tiet, tinh-tra-gop, dang-ky-bang-gia, cau-hoi-thuong-gap | `section_view` (label = section_id) |
| `click_call` | Bấm `a[href^="tel:"]` | cta_location | `cta_click` `click_call:<vị trí>` |
| `click_zalo` | Bấm link zalo.me / zalo.vn | cta_location | `cta_click` `click_zalo:<vị trí>` |
| `click_cta` | Bấm nút / link khác (trừ nút submit form) | cta_location, cta_text (≤ 100 ký tự), link_url (bỏ query), outbound yes/no | `cta_click` `click_cta:<vị trí>:<chữ>` |
| `popup_open` | Mở popup đăng ký | form_type: popup (khách bấm) / popup_auto (tự mở khi cuộn qua Tổng quan), cta_location (popup_auto → `auto`) | `cta_click` `popup_open:<vị trí>` |
| `form_start` | Lần đầu focus vào ô của 1 form | form_type: popup, popup_auto, register (form Liên hệ), quote (form Bảng giá) | `form_start` |
| `generate_lead` | **Chỉ khi** Worker lead trả `success` | form_type, apartment_type, lead_source (utm_source, không có thì kênh), transaction_id (id Worker trả, không có thì UUID), user_data.phone_number (+84…). Ngay sau đó push `{ user_data: undefined }` | `lead` (label = form_type) |
| `web_vitals` | LCP / INP / CLS người dùng thật (`web-vitals`, import động) | metric_name, metric_value (CLS × 1000, làm tròn), metric_rating, metric_id | – |
| `loan_calculator_use` | Đổi ô trong công cụ tính khoản vay (giữ từ bản cũ) | field | – |

- `cta_location`: `[data-cta-location]` gần nhất → `form` → `header` → `footer` → id section → `other`. Thanh liên hệ đáy (điện thoại), cột lối tắt, cụm nút nổi và nút lên đầu trang có `data-cta-location="floating"`.
- `content_group`: Trang chủ (/, /lien-he, /chinh-sach-ban-hang) · Trang chủ đề (/tong-quan, /faq, /vi-tri, /tien-ich, /mat-bang, /bang-gia) · Tin tức - danh sách · Tin tức - bài viết · Cảm ơn (/cam-on) · Khác. Biến GTM `RT - content_group` dùng cùng bảng.
- `?no_track=1` → localStorage `no_track=1` → push `{ traffic_type: 'internal' }` trước mọi sự kiện; tracker CMS bỏ qua hoàn toàn. `?no_track=0` gỡ.
- Không đẩy tên, email, SĐT thô vào dataLayer. SĐT chỉ có dạng E.164 trong `user_data` để GTM hash cho Enhanced Conversions, rồi xoá ngay.
- Trang `/cam-on` không bắn conversion. Conversion Google Ads bắn trong GTM theo `generate_lead`, có `orderId = transaction_id` để loại trùng.
- Worker lead (`be/sensa-park`) nếu trả JSON có `id` / `lead_id` thì id đó thành `transaction_id`.

### Đổi so với bản cũ (`src/lib/analytics.js` đã xoá)

| Cũ | Mới |
| --- | --- |
| `gtag('event', …)` khi có gtag, ngược lại dataLayer | Chỉ dataLayer |
| `click_call`, `click_zalo` không tham số | Thêm `cta_location` |
| `click_cta` chỉ cho `.btn-base`, tham số `cta_name` | Mọi nút / link (trừ submit), tham số `cta_text`, `link_url`, `outbound` |
| `scroll_depth { percent_scrolled }` | Bỏ; dùng trigger Scroll Depth 25/50/75/90 trong GTM (sự kiện GA4 `scroll`) |
| `generate_lead { form_location }` | `generate_lead { form_type, apartment_type, lead_source, transaction_id, user_data }` |
| CMS: tracker tự bắt click (`call`, `zalo`, `outbound:<host>`, chữ nút) và section (≥ 40%, không chờ) | Mọi `cmsTrack` gom về `gtm.js`: label mới `click_call:<vị trí>`, `click_zalo:<vị trí>`, `click_cta:<vị trí>:<chữ>`, `popup_open:<vị trí>`; `section_view` theo cùng điều kiện ≥ 1 giây; thêm `form_start` |

Nếu container GTM hiện tại có trigger theo `scroll_depth`, `cta_name` hoặc `form_location`, cần đổi theo bảng trên (file import đã dùng tên mới).

## Container GTM (`gtm-sensa-park-import.json`)

- Mọi trigger có điều kiện `Page Hostname` khớp `^(www\.)?(sensaparkmik\.vn|canhoimperiasensa\.vn|sensapark-residences\.vn)$`, nên localhost hay domain khác không gửi dữ liệu.
- **Google tag - GA4**: `send_page_view = false` (page_view do tag riêng gửi theo `virtual_page_view`), `traffic_type` từ dataLayer.
- GA4 event tags: page_view, generate_lead, click_call, click_zalo, click_cta, section_view, popup_open, form_start, web_vitals, scroll. Mọi tag kèm `content_group`.
- Google Ads (Google tag, Lead form, Click gọi, Click Zalo): ID / label là placeholder, đang **Pause**. Conversion Linker bật.
- Đã bỏ Microsoft Clarity và mọi ID của Palm River.

## GA4 – cấu hình trong Admin

Custom dimension (scope Event, trừ dòng cuối):

| Tên hiển thị | Event parameter / User property |
| --- | --- |
| Form type | `form_type` |
| CTA location | `cta_location` |
| CTA text | `cta_text` |
| Link URL | `link_url` |
| Outbound | `outbound` |
| Section ID | `section_id` |
| Apartment type | `apartment_type` |
| Lead source | `lead_source` |
| Percent scrolled | `percent_scrolled` |
| Web vital name | `metric_name` |
| Web vital rating | `metric_rating` |
| Has lead (scope User) | `has_lead` |

Custom metric: `metric_value` (Event, Standard). Key events: `generate_lead`, `click_call`, `click_zalo`. Data retention 14 tháng. Nếu dùng 1 property cho cả 3 domain, so sánh domain bằng chiều *Hostname*.

## Nội dung riêng domain vệ tinh (Phần 2)

- `sites/<domain>/content.json` (`{ texts, seo }`, cùng dạng lớp CMS `sites[host]`) được nạp lúc build qua plugin `sensa-site-content` trong `vite.config.js` (module `virtual:site-content`). Mỗi bundle chỉ chứa file của domain đó. Domain chính không có file nên nội dung giữ nguyên.
- Thứ tự gộp (`src/cms/content.js`): CMS `sites[domain]` > `content.json` > CMS chung > mặc định trong code. `src/cms/site-content.js` không đổi.
- Các tiêu đề trước đây gắn cứng trong JSX đã chuyển sang khoá chữ, mặc định là chuỗi cũ: `location.label`, `concept.*`, `gallery.*`, `residences.*`, `salesPolicy.*`, `faq.label|lead|q1..q5`, `amenities.eyebrow`, `apartments.*`, `survey.*`, `newsPage.*`, `footer.*`, `topic.toc`, `topic.faqTitle`, `topic.<path>.<id>` (tiêu đề mục bài chủ đề), `page.<path>.h1|intro` (H1 và đoạn dẫn trang chủ đề). SEO từng trang lấy từ `seo[path]` (RouteSeo đã đọc cho `/tin-tuc` và tên WebPage trong JSON-LD).
- Canonical, sitemap, robots tự trỏ về chính domain. Vệ tinh không canonical về domain chính và không noindex.
- Kiểm tra: `node scripts/content-diff.mjs [--compare <bản build cũ>]` in bảng title/H1, báo trùng giữa các domain và độ dài so với domain chính. `node scripts/audit-domains.mjs` kiểm tra UI (375 / 1440 px) và dataLayer; request lead bị chặn, không gửi lead thật.
