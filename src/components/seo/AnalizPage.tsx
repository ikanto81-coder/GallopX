import { getSeoPageByPath } from "../../lib/seo/pages";
import { ADS_HEADLINES } from "../../lib/seo/headlines";
import { SeoPageLayout, SeoSection, SeoFaqBlock } from "./SeoPageLayout";

const meta = getSeoPageByPath("/analiz")!;

/** Pillar hub: at yarışı analiz */
export function AnalizPage() {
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
      <p className="text-base text-amber-200/90 font-semibold mb-4">{ADS_HEADLINES.formula}</p>
      <p className="text-lg text-slate-300 leading-relaxed mb-2">
        <strong className="text-white">{ADS_HEADLINES.brandShort}</strong>{" "}
        platformunda at yarışı analiz; form, jokey-antrenör istatistikleri, pist-hava koşulları ve
        AGF gibi göstergeleri birlikte okumaktır. Amaç, karmaşık bültenleri sadeleştirip{" "}
        <em>eğitim</em>, <em>analiz</em> ve <em>sanal olasılık simülasyonu</em> ile düşünmektir.
      </p>
      <p className="text-slate-400 text-sm">
        Birincil anahtar kelime: <strong className="text-blue-300">at yarışı analiz</strong>
      </p>

      <SeoSection title={ADS_HEADLINES.tired}>
        <p className="text-indigo-200 font-semibold">{ADS_HEADLINES.drown}</p>
        <p>
          Günlük programda onlarca koşu, onlarca at ve onlarca sayısal alan bulunur. Ham listeyi
          ezberlemek yerine yapılandırılmış bir okuma — hangi atın mesafeye uyduğu, formun nasıl
          trend ettiği, jokey değişiminin ne anlama gelebileceği — karar kalitesini yükseltir.
          GallopX bu okumayı panel içinde risk skorları ve sanal senaryolarla destekler.
        </p>
        <p>
          İyi bir analiz süreci üç katmanda ilerler: (1) veri toplama ve doğrulama, (2) göreli
          karşılaştırma (alan içi sıralama), (3) belirsizliği kabul eden olasılık dili. “Kesin
          kazanan” iddiası analiz değildir; eğitim açısından zararlıdır.
        </p>
      </SeoSection>

      <SeoSection title={ADS_HEADLINES.ai}>
        <ol className="list-decimal pl-5 space-y-3">
          <li>
            <strong className="text-white">Programı açın:</strong> TJK kaynaklı günlük koşuları
            panelde görün; hipodrom, mesafe ve zemin bilgisini not edin.
          </li>
          <li>
            <strong className="text-white">Form ve risk katmanını okuyun:</strong> Model skorları
            tek başına karar değildir; çelişkili sinyalleri birlikte değerlendirin.
          </li>
          <li>
            <strong className="text-white">AGF ile çapraz kontrol:</strong>{" "}
            <a href="/agf-analizi" className="text-blue-400 hover:underline">
              AGF analizi
            </a>{" "}
            rehberinde anlatıldığı gibi kamuoyu ağırlığını formla karşılaştırın.
          </li>
          <li>
            <strong className="text-white">{ADS_HEADLINES.couponSim}:</strong>{" "}
            <a href="/sanal-kupon" className="text-blue-400 hover:underline">
              Sanal kupon olasılık
            </a>{" "}
            ile kombinasyonları eğitim amaçlı simüle edin — gerçek para yoktur.
          </li>
        </ol>
      </SeoSection>

      <SeoSection title={ADS_HEADLINES.advantages}>
        <p>
          GallopX Intelligence metinlerinde bilerek <strong>analiz</strong>,{" "}
          <strong>olasılık</strong>, <strong>simülasyon</strong> ve <strong>veri</strong> kelimeleri
          öne çıkar. “Garantili”, “banko” veya gerçek bahis vaadi kullanılmaz. Bu hem ürün
          konumlandırması hem de güvenilir içerik politikasıdır.
        </p>
        <p>
          {ADS_HEADLINES.liveClash} ve sanal senaryolar, tek bir sonuca saplanmadan aralık
          düşünmeyi öğretir: aynı koşuda birden fazla makul senaryo olabilir. Model çıktısı geçmiş
          örüntüleri yansıtır; geleceği “kilitlenmiş” saymaz.
        </p>
        <p className="font-bold text-white">{ADS_HEADLINES.cta}</p>
      </SeoSection>

      <SeoSection title="TJK analiz ile ilişki">
        <p>
          TJK programı ve resmi alan bilgisi, çok ülkeli at yarışı analizinin omurgalarından biridir.{" "}
          {ADS_HEADLINES.brandFull} bu omurgaya AI destekli risk ve sanal simülasyon katmanı ekler.
          Kaynak göstergeyi kopyalayıp “ipucu sitesi” gibi sunmak yerine, okuryazarlık ve şeffaf
          model dili hedeflenir.
        </p>
      </SeoSection>

      <SeoFaqBlock faqs={meta.faqs} />
    </SeoPageLayout>
  );
}
