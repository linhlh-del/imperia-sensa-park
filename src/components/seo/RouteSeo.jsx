// src/components/seo/RouteSeo.jsx
// Cập nhật <title>, meta, canonical, Open Graph, JSON-LD theo route hiện tại.
// Không render gì ra giao diện -> KHÔNG thay đổi nội dung hiển thị của website.

import { faqsFor, CONTENT_UPDATED } from "../../data/topicContent";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import NEWS_DATA from "../../data/newsData.js";
import {
  HOME_SEO,
  LOGO_URL,
  SITE_NAME,
  SITE_URL,
  SUBPAGES,
  applySeo,
  toAbsoluteUrl,
} from "../../lib/seo";
import { cmsSeo, L, LANG } from "../../cms/content";

/* domain tiếng Anh (VITE_SITE_LANG=en): inLanguage + chữ trong JSON-LD qua L(); domain tiếng Việt giữ nguyên */
const IN_LANGUAGE = LANG === "en" ? "en" : "vi-VN";
import { sectionForPath } from "../../lib/sections";

const toIso = (date) => (date ? `${date}T08:00:00+07:00` : undefined);

function breadcrumb(items) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: toAbsoluteUrl(path),
    })),
  };
}

const publisher = {
  "@type": "Organization",
  name: SITE_NAME,
  logo: { "@type": "ImageObject", url: LOGO_URL },
};

export default function RouteSeo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

    /* title / description / ảnh chia sẻ chỉnh trong CMS (SEO từng trang) */
    const o = cmsSeo(path);
    const seoOverride = {
      ...(o.title && { title: o.title }),
      ...(o.description && { description: o.description }),
      ...(o.ogImage && { image: toAbsoluteUrl(o.ogImage) }),
    };

    /* /tong-quan, /lien-he… là trang chủ cuộn tới section → SEO + canonical của trang chủ (không trùng lặp) */
    if (path === "/" || sectionForPath(path)) {
      const home = cmsSeo("/");
      applySeo({
        ...HOME_SEO,
        ...(home.title && { title: home.title }),
        ...(home.description && { description: home.description }),
        ...(home.ogImage && { image: toAbsoluteUrl(home.ogImage) }),
        path: "/",
        isHome: true,
      });
      return;
    }

    const subpage = SUBPAGES.find((p) => p.path === path);
    if (subpage) {
      const url = toAbsoluteUrl(path);
      /* title / description: CMS hoặc sites/<domain>/content.json (seo[path]) → mặc định SUBPAGES */
      const pageTitle = seoOverride.title || subpage.title;
      const pageDescription = seoOverride.description || subpage.description;
      applySeo({
        title: subpage.title,
        description: subpage.description,
        ...seoOverride,
        path,
        jsonLd: {
          "@context": "https://schema.org",
          "@graph": [
            ...(faqsFor(path).length ? [{ "@type": "FAQPage", mainEntity: L.deep(faqsFor(path)).map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) }] : []),
            {
              "@type": "WebPage",
              dateModified: CONTENT_UPDATED,
              "@id": `${url}#page`,
              url,
              name: pageTitle,
              description: pageDescription,
              inLanguage: IN_LANGUAGE,
              isPartOf: { "@id": `${SITE_URL}/#website` },
              about: { "@id": `${SITE_URL}/#project` },
            },
            breadcrumb([
              [L("Trang chủ"), "/"],
              [L(subpage.name), path],
            ]),
          ],
        },
      });
      return;
    }

    if (path === "/tin-tuc") {
      const sorted = [...NEWS_DATA].sort(
        (a, b) => new Date(b.published_at) - new Date(a.published_at),
      );
      applySeo({
        title: L("Tin tức & sự kiện {s} | MIK Group", { s: SITE_NAME }),
        description:
          L("Theo dõi các thông báo mới nhất, tiến độ xây dựng và sự kiện nổi bật của dự án Imperia Sensa Park do MIK Group phát triển tại Khu Đông TP.HCM."),
        ...seoOverride,
        path,
        jsonLd: {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "CollectionPage",
              "@id": `${toAbsoluteUrl(path)}#page`,
              url: toAbsoluteUrl(path),
              name: seoOverride.title || L("Tin tức & sự kiện {s}", { s: SITE_NAME }),
              inLanguage: IN_LANGUAGE,
              isPartOf: {
                "@type": "WebSite",
                name: SITE_NAME,
                url: `${SITE_URL}/`,
              },
              mainEntity: {
                "@type": "ItemList",
                itemListElement: sorted.map((a, i) => ({
                  "@type": "ListItem",
                  position: i + 1,
                  url: toAbsoluteUrl(`/tin-tuc/${a.id}`),
                  name: a.title,
                })),
              },
            },
            breadcrumb([
              [L("Trang chủ"), "/"],
              [L("Tin tức"), "/tin-tuc"],
            ]),
          ],
        },
      });
      return;
    }

    if (path === "/cam-on") {
      applySeo({ title: `${L("Cảm ơn")} | ${SITE_NAME}`, description: L("Cảm ơn bạn đã gửi nhu cầu tư vấn Imperia Sensa Park."), path, noindex: true });
      return;
    }
    const match = path.match(/^\/tin-tuc\/([^/]+)$/);
    if (match) {
      const article = NEWS_DATA.find((a) => a.id === match[1]);
      if (!article) {
        applySeo({
          title: `${L("Không tìm thấy bài viết")} | ${SITE_NAME}`,
          description: L("Đường dẫn không hợp lệ hoặc bài viết đã bị gỡ."),
          path,
          noindex: true,
        });
        return;
      }
      const url = toAbsoluteUrl(path);
      const images = [
        article.banner_url || article.image_url,
        ...article.content.filter((b) => b.type === "img").map((b) => b.src),
      ].filter(Boolean);

      applySeo({
        title: `${article.title} | ${SITE_NAME}`,
        description: article.excerpt,
        path,
        image: article.image_url ? toAbsoluteUrl(article.image_url) : undefined,
        type: "article",
        publishedTime: toIso(article.published_at),
        jsonLd: {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "NewsArticle",
              "@id": `${url}#article`,
              mainEntityOfPage: { "@type": "WebPage", "@id": url },
              headline: article.title.slice(0, 110),
              description: article.excerpt,
              image: [...new Set(images)].slice(0, 5),
              datePublished: toIso(article.published_at),
              dateModified: toIso(article.published_at),
              inLanguage: IN_LANGUAGE,
              articleSection: article.tag,
              keywords: (article.tags || []).join(", "),
              author: publisher,
              publisher,
            },
            breadcrumb([
              [L("Trang chủ"), "/"],
              [L("Tin tức"), "/tin-tuc"],
              [article.title, path],
            ]),
          ],
        },
      });
      return;
    }
    applySeo({ title: `${L("Không tìm thấy trang")} | ${SITE_NAME}`, description: L("Trang bạn tìm không tồn tại. Xem thông tin Imperia Sensa Park hoặc trở về trang chủ."), path, noindex: true });
  }, [pathname]);

  return null;
}
