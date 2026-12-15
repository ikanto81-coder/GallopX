import { getSeoPageByPath } from "../../lib/seo/pages";
import { ADS_HEADLINES } from "../../lib/seo/headlines";
import { SeoPageLayout, SeoSection, SeoFaqBlock } from "./SeoPageLayout";

const meta = getSeoPageByPath("/sanal-kupon")!;

/** Product framing: sanal kupon olasılık / simulation */
export function SanalKuponPage() {
  return (
    <SeoPageLayout
      title={meta.title}
      description={meta.description}
      canonicalPath={meta.path}
      faqs={meta.faqs}
    >
      <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight mb-4">
        {meta.h1}
      </h1>
      <p className="text-xl font-bold text-indigo-300 mb-2">{ADS_HEADLINES.couponSim}</p>
      <p className="text-base text-amber-200/90 font-semibold mb-4">{ADS_HEADLINES.cta}</p>
      <p className="text-lg text-slate-300 leading-relaxed mb-2">
        <strong className="text-white">Sanal kupon olasılık</strong>, gerçek para yatırmadan
        kombinasyon senaryolarını kurup model çıktılarıyla tartışma egzersizidir.{" "}
        <strong className="text-white">{ADS_HEADLINES.brandFull}</strong> bunu laboratuvar gibi
        sunar: eğitim, analiz, sanal simülasyon — gerçek bahis değildir.
      </p>
      <p className="text-slate-400 text-sm">
        Birincil anahtar kelime:{" "}
        <strong className="text-blue-300">sanal kupon olasılık</strong>
      </p>

      <SeoSection title="Sanal kupon nedir (ve ne değildir)?">
        <p>
          Sanal kupon = seçtiğiniz at / kombinasyon listesinin <em>simülasyon</em> ortamında
          tutulmasıdır. Para yatırılmaz; TJK veya bahis sitelerine kupon iletilmez. Bu ayrım
          GallopX ürün sözleşmesinin merkezindedir.
        </p>
        <p>
          {ADS_HEADLINES.tired} Gerçek kupon veya iddaa vaadi arayan içeriklerle karıştırmayın.
          Burada amaç olasılık okuryazarlığı ve senaryo disiplinidir.
        </p>
      </SeoSection>

      <SeoSection title={ADS_HEADLINES.ai}>
        <ol className="list-decimal pl-5 space-y-3">
          <li>
            <strong className="text-white">Alan seçimi:</strong> Panelden koşu ve adayları
            belirleyin; gerekirse{" "}
            <a href="/agf-analizi" className="text-blue-400 hover:underline">
              AGF analizi
            </a>{" "}
            ile ağırlıkları not edin.
          </li>
          <li>
            <strong className="text-white">Senaryo kurun:</strong> Tekil veya çoklu kombinasyonları
            sanal kupona ekleyin.
          </li>
          <li>
            <strong className="text-white">Dağılımı okuyun:</strong> Model, göreli olasılık veya
            çoklu deneme ile aralık üretebilir. Tek satır “kesin sonuç” değildir.
          </li>
          <li>
            <strong className="text-white">{ADS_HEADLINES.liveClash}:</strong> Simülasyonu
            çalıştırarak senaryoyu canlandırmalı izleyin — eğitim amaçlıdır.
          </li>
        </ol>
      </SeoSection>

      <SeoSection title={ADS_HEADLINES.formula}>
        <p>
          Simülasyon, “tek doğru kupon” mitini kırar. At yarışı doğası gereği gürültülüdür; iyi
          pratik, birden fazla makul yolu yan yana koymaktır. {ADS_HEADLINES.revolution} tam olarak
          bu çerçeveyi taşır: veri → analiz → sanal olasılık.
        </p>
        <p>
          Genel yöntem için{" "}
          <a href="/analiz" className="text-blue-400 hover:underline">
            at yarışı analiz
          </a>{" "}
          rehberine dönün. {ADS_HEADLINES.drown}
        </p>
      </SeoSection>

      <SeoSection title={ADS_HEADLINES.advantages}>
        <ul className="list-disc pl-5 space-y-2">
          <li>Her senaryoya “neden” notu ekleyin (form, mesafe, AGF çelişkisi…).</li>
          <li>Sonuçları eğitim günlüğü gibi saklayın; “kazanç tablosu” gibi değil.</li>
          <li>Garanti dili kullanmayın; olasılık ve aralık kullanın.</li>
          <li>Gerçek bahis / kumar kanallarına köprü kurmayın — GallopX bunu yapmaz.</li>
        </ul>
        <p className="font-bold text-white mt-4">{ADS_HEADLINES.cta}</p>
      </SeoSection>

      <SeoFaqBlock faqs={meta.faqs} />
    </SeoPageLayout>
  );
}
