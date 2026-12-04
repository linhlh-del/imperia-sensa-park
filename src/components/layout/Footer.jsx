import { Link } from "react-router-dom";
import { SUBPAGES } from "../../lib/seo";
import { L, site, tx } from "../../cms/content";

export default function Footer() {
  return (
    <footer data-hide-floating className="bg-[linear-gradient(115deg,#4d5538_0%,#607049_58%,#687850_100%)] text-white">
      <div className="container-page grid gap-10 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="font-display text-xl tracking-widest">
            IMPERIA <span className="text-imperia-cream">SENSA PARK</span>
          </div>
          {/* Địa chỉ thống nhất với schema (index.html) và popup đăng ký */}
          <address className="mt-4 max-w-md text-sm not-italic leading-6 text-white/90">
            {site.contact.address}.
            <br />
            Hotline:{" "}
            <a
              href={site.contact.hotlineHref}
              className="font-bold normal-case text-imperia-cream underline-offset-4 hover:underline"
            >
              {site.contact.hotline}
            </a>
          </address>
        </div>
        <div>
          <h2 className="font-bold">{tx("footer.projectTitle", "Dự án")}</h2>
          <div className="mt-4 grid gap-1 text-sm text-white/90">
            {SUBPAGES.map((p) => (
              <Link key={p.path} to={p.path} className="inline-flex min-h-11 items-center hover:text-imperia-cream">
                {tx(`page.${p.path}.name`, p.name)}
              </Link>
            ))}
          </div>
        </div>
        <div>
          <h2 className="font-bold">{tx("footer.exploreTitle", "Khám phá")}</h2>
          <div className="mt-4 grid gap-1 text-sm text-white/90">
            {[
              ["#tong-quan", L("Tổng quan")],
              ["#tien-ich", L("Tiện ích")],
              ["#mat-bang", L("Mặt bằng")],
              ["#chinh-sach-ban-hang", L("Chính sách bán hàng")],
              ["#lien-he", L("Nhận bảng giá")],
            ].map(([href, label]) => (
              <a key={href} href={href} className="inline-flex min-h-11 items-center hover:text-imperia-cream">
                {label}
              </a>
            ))}
            <Link to="/tin-tuc" className="inline-flex min-h-11 items-center hover:text-imperia-cream">
              {L("Tin tức")}
            </Link>
          </div>
        </div>
      </div>
      <div className="container-page flex flex-col gap-2 border-t border-white/15 py-5 text-[13px] text-white/85 md:flex-row md:justify-between">
        <span>{L("© 2026 Imperia Sensa Park. Hình ảnh và thông tin mang tính minh hoạ, có thể thay đổi theo hồ sơ pháp lý.")}</span>
        <span><Link to="/chinh-sach-bao-mat" className="inline-flex min-h-11 items-center underline">{L("Thông tin bảo mật")}</Link> · <Link to="/dieu-khoan" className="inline-flex min-h-11 items-center underline">{L("Điều kiện sử dụng")}</Link></span>
      </div>
    </footer>
  );
}
