import PageMasthead from "../components/ui/PageMasthead";
import { ParkOverview, ParkGallery } from "../components/sections/ParkTemplate";
// src/pages/SubPage.jsx
// Trang con theo nhóm từ khóa ngách (/vi-tri, /tien-ich, /mat-bang, /bang-gia).
// Mỗi trang có 1 thẻ <h1> riêng + đoạn giới thiệu riêng, tái sử dụng section
// của trang chủ. Title/description/canonical lấy từ SUBPAGES (src/lib/seo.js).

import { Link } from "react-router-dom";
import TopicContent from "../components/sections/TopicContent";
import Overview from "../components/sections/Overview";
import Header from "../components/layout/Header";
import Footer from "../components/layout/Footer";
import Location from "../components/sections/Location";
import Amenities from "../components/sections/Amenities";
import FeaturedAmenities from "../components/sections/FeaturedAmenities";
import FloorPlan from "../components/sections/FloorPlan";
import ApartmentTypes from "../components/sections/ApartmentTypes";
import LoanCalculator from "../components/sections/LoanCalculator";
import LeadSection from "../components/sections/LeadSection";
import Button from "../components/ui/Button";

import { SUBPAGES } from "../lib/seo";
import { clearPhoneError } from "../lib/lead";
import FormExtras from "../components/ui/FormExtras";
import { L, site, t, tx, txList } from "../cms/content";

// tên file viết thường: Vercel (Linux) phân biệt hoa/thường, "sensa-A..." 404 dù macOS (dev) không báo lỗi
const FLOOR_PLAN_IMAGES = {
  A: "/assets/layout/sensa-a.optimized.webp",
  B: "/assets/layout/sensaB.optimized.webp",
};

const inputClass =
  "min-h-12 rounded-xl border border-imperia-primary/15 bg-imperia-cream px-4 py-3 text-sm outline-none focus:border-imperia-primary";

/* ---------- Form khảo sát chi tiết: chỉ đặt ở trang Bảng giá ---------- */
function PriceSurveyForm({ onSubmit }) {
  return (
    <section id="dang-ky-bang-gia" className="section-y bg-imperia-cream">
      <div className="container-page grid gap-10 lg:grid-cols-2">
        <div>
          <h2 className="section-title">{tx("survey.title", "Nhận bảng tính giá theo nhu cầu")}</h2>
          <p className="section-subtitle">
            {tx("survey.subtitle", "Chọn loại căn và ngân sách dự kiến, chuyên viên sẽ gửi bảng giá, phương án thanh toán và dòng tiền phù hợp nhất cho bạn.")}
          </p>
        </div>
        <form
          onSubmit={onSubmit}
          data-form-type="quote"
          className="relative grid gap-3 rounded-[24px] bg-white p-6 shadow-soft md:p-8"
        >
          <label htmlFor="survey-name" className="sr-only">
            {L("Họ và tên")}
          </label>
          <input
            id="survey-name"
            name="name"
            required
            autoComplete="name"
            placeholder={L("Họ và tên *")}
            className={inputClass}
          />
          <label htmlFor="survey-phone" className="sr-only">
            {L("Số điện thoại")}
          </label>
          <input
            id="survey-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            required
            autoComplete="tel"
            onInput={clearPhoneError}
            placeholder={L("Số điện thoại *")}
            className={inputClass}
          />
          <label htmlFor="survey-type" className="sr-only">
            {L("Loại căn quan tâm")}
          </label>
          <select id="survey-type" name="apartmentType" className={inputClass}>
            <option value="">{L("Loại căn quan tâm")}</option>
            <option>Studio</option>
            <option>1PN+</option>
            <option>2PN</option>
            <option>3PN</option>
            <option>Duplex</option>
          </select>
          <label htmlFor="survey-budget" className="sr-only">
            {L("Ngân sách dự kiến")}
          </label>
          <select id="survey-budget" name="budget" className={inputClass}>
            <option value="">{L("Ngân sách dự kiến")}</option>
            <option>{L("Dưới 3 tỷ")}</option>
            <option>{L("3 – 5 tỷ")}</option>
            <option>{L("5 – 8 tỷ")}</option>
            <option>{L("Trên 8 tỷ")}</option>
          </select>
          <FormExtras />
          <Button type="submit">{t("lead.submit")}</Button>
        </form>
      </div>
    </section>
  );
}

/* ---------- Nội dung riêng từng trang ---------- */
const CONTENT = {
  "/tong-quan": { intro: ["Tổng hợp thông tin giới thiệu Imperia Sensa Park tại phường Phước Long, TP.HCM. Khám phá vị trí, tiện ích và mặt bằng để lựa chọn nội dung phù hợp với nhu cầu của bạn."], render: () => <ParkOverview data={site.overview} /> },
  "/faq": { intro: ["Các câu trả lời dưới đây giúp bạn tra cứu thông tin dự án và sử dụng bản đồ, mặt bằng, công cụ tính trả góp trên website."], render: () => null },
  "/vi-tri": {
    intro: [
      L("Imperia Sensa Park nằm {a}, kết nối trực tiếp đường Liên Phường.", { a: `${site.contact.address.charAt(0).toLowerCase()}${site.contact.address.slice(1)}` }),
      "Từ dự án, cư dân di chuyển nhanh đến Khu Công nghệ cao TP.HCM, Khu liên hợp Thể dục Thể thao Quốc gia Rạch Chiếc, Trung tâm Hành chính Thủ Thiêm và hai sân bay quốc tế Tân Sơn Nhất, Long Thành.",
    ],
    render: () => <Location data={site.location} />,
  },
  "/tien-ich": {
    intro: [
      "Imperia Sensa Park sở hữu hơn 40 tiện ích nội khu trải trên quy mô khoảng 5 ha: hồ bơi Aura Flow, hồ bơi trẻ em, bể sục Jacuzzi, phòng gym, Himalaya Salt Room, Creative Studio, Business Lounge, Wonder Club và đường dạo ven hồ.",
      "Hệ tiện ích được thiết kế cho nhịp sống cân bằng giữa nghỉ dưỡng, vận động, làm việc và kết nối cộng đồng ngay trong khuôn viên dự án.",
    ],
    render: () => (
      <>
        <Amenities items={site.amenities} />
        <ParkGallery />
      </>
    ),
  },
  "/mat-bang": {
    intro: [
      "Mặt bằng tầng điển hình hai tháp Sensa A và Sensa B của Imperia Sensa Park gồm 5 loại hình: Studio, 1PN+, 2PN, 3PN và Duplex.",
      "Chọn từng căn trên mặt bằng để xem loại hình, số phòng ngủ, diện tích tim tường (GFA), diện tích thông thủy (NFA) và layout chi tiết.",
    ],
    render: ({ onLead }) => (
      <>
        <FloorPlan images={FLOOR_PLAN_IMAGES} onLead={onLead} />
        <section id="loai-can-ho" className="section-y bg-white" aria-labelledby="loai-can-ho-title">
          <div className="container-page">
            <h2 id="loai-can-ho-title" className="q-label">{tx("apartments.label", "Các loại căn hộ Imperia Sensa Park")}</h2>
            <p className="q-lead">{tx("apartments.lead", "Năm dòng căn Studio, 1PN+, 2PN, 3PN và Duplex — xem layout, diện tích, công năng và ảnh căn hộ mẫu của từng loại, rồi tra cứu chi tiết 40 mã căn tầng điển hình.")}</p>
            <ApartmentTypes onLead={onLead} />
          </div>
        </section>
      </>
    ),
  },
  "/bang-gia": {
    intro: [
      "Giá tham khảo đợt mở bán Imperia Sensa Park từ khoảng 3,4 tỷ (Studio) đến khoảng 13 tỷ (Duplex), cùng 4 phương thức thanh toán với chiết khấu đến 14% và gói vay hỗ trợ lãi suất 24 tháng. Bảng giá chính thức theo từng mã căn có ngày hiệu lực riêng.",
      "Dùng công cụ bên dưới để ước tính khoản vay và số tiền trả góp hàng tháng, sau đó để lại thông tin để nhận bảng giá chính thức theo loại căn bạn quan tâm.",
    ],
    render: ({ onLead, onSubmit }) => (
      <>
        <LoanCalculator onLead={onLead} />
        <PriceSurveyForm onSubmit={onSubmit} />
      </>
    ),
    hideLead: true,
  },
};

export default function SubPage({ path, onLead, onSubmit }) {
  const page = SUBPAGES.find((p) => p.path === path);
  const content = CONTENT[path];
  /* H1 + đoạn dẫn ghi đè được theo domain: texts["page./vi-tri.h1"], texts["page./vi-tri.intro"] (mỗi dòng một đoạn) */
  const h1 = tx(`page.${path}.h1`, page.h1);
  const intro = txList(`page.${path}.intro`, content.intro);

  return (
    <>
      <Header onLead={onLead} />
      <main id="main-content" tabIndex={-1} className="park-detail">
        <PageMasthead title={h1} label={tx(`page.${path}.name`, page.name)} intro={intro} onLead={onLead}
          image={path==='/tien-ich'?'/assets/amenities/canhquan/1.optimized.webp':path==='/mat-bang'?'/assets/layout/sensa-a.optimized.webp':'/assets/overview.webp'}
          action={{href:'#noi-dung-chi-tiet',label:path==='/faq'?L('Xem câu trả lời'):L('Khám phá chi tiết')}} />
        <div id="noi-dung-chi-tiet" className="park-topic-body">
        {content.render({ onLead, onSubmit })}
        <TopicContent path={path} />

        </div>
        {!content.hideLead && <LeadSection onSubmit={onSubmit} />}

        {/* Liên kết nội bộ sang các trang con khác */}
        <nav
          aria-label={L("Thông tin dự án khác")}
          className="container-page flex flex-wrap gap-3 py-10"
        >
          {SUBPAGES.filter((p) => p.path !== path).map((p) => (
            <Link key={p.path} to={p.path} className="btn-base btn-outline">
              {L("{x} Imperia Sensa Park", { x: tx(`page.${p.path}.name`, p.name) })}
            </Link>
          ))}
          <Link to="/tin-tuc" className="btn-base btn-outline">
            {L("Tin tức dự án")}
          </Link>
        </nav>
      </main>
      <Footer />
    </>
  );
}
