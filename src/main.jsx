import { rememberAttribution } from "./lib/attribution";
import { initGtmEvents } from "./lib/gtm";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import "./styles/park-template.css";
import { initCmsTracker } from "./lib/cmsTracker";
import { initCtaFx } from "./lib/ctaFx";

/* dataLayer cho GTM (src/lib/gtm.js) — xử lý ?no_track trước mọi sự kiện.
   Tracker dashboard CMS (chỉ chạy khi build có VITE_CMS_COLLECT_URL): heartbeat / leave;
   section_view, cta_click, form_start, lead, pageview do gtm.js gọi cmsTrack (một chỗ, không trùng). */
rememberAttribution();
initGtmEvents();
initCmsTracker({ clicks: false, sections: false });
initCtaFx();
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
