import { AnalizPage } from "./AnalizPage";
import { AgfAnaliziPage } from "./AgfAnaliziPage";
import { SanalKuponPage } from "./SanalKuponPage";
import { getSeoPageByPath } from "../../lib/seo/pages";

export { AnalizPage, AgfAnaliziPage, SanalKuponPage };

/** Pathname-based SEO route (no react-router). Returns page element or null. */
export function renderSeoRoute(pathname: string) {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  switch (normalized) {
    case "/analiz":
      return <AnalizPage />;
    case "/agf-analizi":
      return <AgfAnaliziPage />;
    case "/sanal-kupon":
      return <SanalKuponPage />;
    default:
      return null;
  }
}

export function isSeoPath(pathname: string): boolean {
  return Boolean(getSeoPageByPath(pathname));
}
