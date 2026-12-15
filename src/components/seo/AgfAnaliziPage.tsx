import { getSeoPageByPath } from "../../lib/seo/pages";
import { ADS_HEADLINES } from "../../lib/seo/headlines";
import { SeoPageLayout, SeoSection, SeoFaqBlock } from "./SeoPageLayout";

const meta = getSeoPageByPath("/agf-analizi")!;

/** Hub: AGF analizi */
export function AgfAnaliziPage() {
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
      <p className="text-xl font-bold text-indigo-300 mb-2">{ADS_HEADLINES.revolution}</p>
      <p className="text-lg text-slate-300 leading-relaxed mb-2">
        <strong className="text-white">AGF analizi</strong>, at yarışında kamuoyu / piyasa
        ağırlığını yansıtan AGF göstergesini form, pist ve risk verisiyle birlikte okuma
        yöntemidir. <strong className="text-white">{ADS_HEADLINES.brandShort}</strong> bunu
        eğitim çerçevesinde anlatır; gerçek bahis veya kumar sunmaz.
      </p>
      <p className="text-slate-400 text-sm">
        Birincil anahtar kelime: <strong className="text-blue-300">AGF analizi</strong>
      </p>

      <SeoSection title="AGF nedir?">
        <p>
          AGF, kısaca alan içindeki ilgi dağılımını sayısal olarak özetleyen bir göstergedir.
          Yüksek AGF çoğu zaman “çok konuşulan / ağır basan” tarafı işaret eder; düşük AGF ise
          daha az ilgi gören isimleri. Bu tek başına “kazanır” demek değildir — yalnızca bir
          sinyaldir.
        </p>
        <p>
          {ADS_HEADLINES.drown} Ham AGF satırını ezberlemek yerine {ADS_HEADLINES.ai} katmanı ile
          form, mesafe ve zeminle çaprazlayın.
        </p>
      </SeoSection>

      <SeoSection title="AGF tablosu nasıl okunur?">
        <ol className="list-decimal pl-5 space-y-3">
          <li>
            <strong className="text-white">Sıralamayı kaydedin:</strong> En yüksek AGF’li atlar
            ile geri kalanları ayırın.
          </li>
          <li>
            <strong className="text-white">Form ile karşılaştırın:</strong> Yüksek AGF + zayıf
            son koşular çelişki üretebilir; düşük AGF + yükselen form “ihmal” senaryosu açabilir.
          </li>
          <li>
            <strong className="text-white">Pist ve mesafe:</strong> Aynı AGF, farklı zeminde farklı
            anlamlıdır. Paneldeki hava/pist katmanını birlikte kullanın.
          </li>
          <li>
            <strong className="text-white">Olasılık dili:</strong> “Kesin” yerine aralık düşünün.
            {ADS_HEADLINES.couponSim} içinde AGF’yi senaryo girdisi gibi kullanabilirsiniz.
          </li>
        </ol>
      </SeoSection>

      <SeoSection title={ADS_HEADLINES.advantages}>
        <p>
          TJK AGF kaynak bir göstergedir. GallopX Intelligence bu göstergeyi risk modeli ve{" "}
          <a href="/sanal-kupon" className="text-blue-400 hover:underline">
            sanal kupon olasılık
          </a>{" "}
          araçlarıyla birleştirerek eğitim amaçlı bir üst katman sunar. Amaç AGF’yi ezberletmek
          değil; nasıl sorgulanacağını öğretmektir.
        </p>
        <p>
          Daha geniş çerçeve için{" "}
          <a href="/analiz" className="text-blue-400 hover:underline">
            at yarışı analiz
          </a>{" "}
          pillar sayfasına bakın. {ADS_HEADLINES.cta}
        </p>
      </SeoSection>

      <SeoSection title="AGF analizinde kaçının">
        <ul className="list-disc pl-5 space-y-2">
          <li>“Garantili” veya “banko” dili — AGF bunu asla kanıtlamaz.</li>
          <li>Tek göstergeye kilitlenmek — veri setini daraltır.</li>
          <li>Gerçek bahis / iddaa vaadi — GallopX konumlandırmasına aykırıdır.</li>
        </ul>
        <p>
          Doğru çerçeve: analiz, olasılık, simülasyon ve veri. {ADS_HEADLINES.brandFull}
        </p>
      </SeoSection>

      <SeoFaqBlock faqs={meta.faqs} />
    </SeoPageLayout>
  );
}
