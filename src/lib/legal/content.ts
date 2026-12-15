/**
 * GallopX legal pages (TR + EN). Seller data below is provided by the seller (İsmail Kanto).
 * Shared by React pages (src/components/legal) and server-side meta injection (server.ts).
 *
 * SUPPORT E-MAIL: set SUPPORT_EMAIL (single constant) when the support address exists;
 * every page (seller blocks, KVKK application, cancellation/refund/complaint channels) picks it up.
 */

export type LegalLang = 'tr' | 'en';

export type LegalSection = {
  h: string;
  p?: string[];
  ul?: string[];
};

export type LegalPage = {
  path: string;
  /** Short label for footer links. */
  label: Record<LegalLang, string>;
  title: Record<LegalLang, string>;
  description: Record<LegalLang, string>;
  h1: Record<LegalLang, string>;
  sections: Record<LegalLang, LegalSection[]>;
};

export const LEGAL_LAST_UPDATED = '2026-09-30';

export const LEGAL_NOTICE: Record<LegalLang, string> = {
  tr: 'GallopX gerçek bahis/kumar sunmaz; yalnızca analiz ve sanal simülasyon sunar. Para yatırılmaz, kupon oynatılmaz, TJK veya herhangi bir bahis sitesine kupon iletilmez.',
  en: 'GallopX does not offer real betting or gambling; it provides analysis and virtual simulation only. No money is wagered, no bets are placed, and no coupons are sent to TJK or any betting site.',
};

/** Support e-mail — leave '' until the address exists; pages then fall back to phone + contact page. */
export const SUPPORT_EMAIL = 'destek@gallopxapp.com';
/** General enquiries (non-support). */
export const INFO_EMAIL = 'info@gallopxapp.com';

export const SELLER = {
  nameTr: 'İsmail Kanto (gerçek kişi / şahıs)',
  nameEn: 'İsmail Kanto (individual, sole proprietor)',
  address: 'Fatih Mahallesi Cebir Sokak No:18A, Binkılıç, Çatalca, İstanbul, Türkiye',
  phone: '+90 532 747 63 88',
} as const;

/** Where users can reach us (used inside sentences: "... üzerinden" / "via ..."). */
const CONTACT_TR = SUPPORT_EMAIL
  ? `${SUPPORT_EMAIL} e-posta adresi veya ${SELLER.phone} numaralı telefon`
  : `${SELLER.phone} numaralı telefon ve İletişim sayfası`;
const CONTACT_EN = SUPPORT_EMAIL
  ? `the e-mail address ${SUPPORT_EMAIL} or phone ${SELLER.phone}`
  : `phone ${SELLER.phone} and the Contact page`;

const SELLER_BLOCK_TR = [
  `Satıcı / Veri Sorumlusu: ${SELLER.nameTr}`,
  `Adres: ${SELLER.address}`,
  `Telefon: ${SELLER.phone}`,
  ...(SUPPORT_EMAIL ? [`E-posta: ${SUPPORT_EMAIL}`] : []),
  'Vergi numarası fatura üzerinde belirtilir.',
];
const SELLER_BLOCK_EN = [
  `Seller / Data Controller: ${SELLER.nameEn}`,
  `Address: ${SELLER.address}`,
  `Phone: ${SELLER.phone}`,
  ...(SUPPORT_EMAIL ? [`E-mail: ${SUPPORT_EMAIL}`] : []),
  'Tax number is stated on the invoice.',
];

const PROCESSORS_TR = [
  'Google / Firebase (Google LLC ve bağlı şirketleri): Google ile giriş (Firebase Authentication) ve hesap/uygulama verilerinin saklanması (Cloud Firestore). Firestore verileri Avrupa\'daki (eur3, çok bölgeli) Google veri merkezlerinde, kimlik doğrulama Google\'ın yurt dışındaki altyapısında işlenir.',
  'Hostinger: Uygulama sunucusu ve barındırma (VPS). Sunucu yurt dışında, Hostinger\'ın ABD\'deki veri merkezinde bulunmaktadır.',
  'Polar (Polar Software, Inc.): Polar ile yapılan ödemelerde satıcı kaydı (merchant of record) olarak ödeme, fatura ve ilgili vergi işlemleri.',
  'iyzico ve PayTR: Lisanslı ödeme kuruluşları olarak kart ile ödeme işlemleri (kullanıldığında).',
];
const PROCESSORS_EN = [
  'Google / Firebase (Google LLC and affiliates): Google sign-in (Firebase Authentication) and storage of account/app data (Cloud Firestore). Firestore data is stored in Google data centres in Europe (eur3, multi-region); authentication runs on Google infrastructure outside Türkiye.',
  'Hostinger: application server and hosting (VPS). The server is located outside Türkiye, in a Hostinger data centre in the USA.',
  'Polar (Polar Software, Inc.): for payments made via Polar, acts as merchant of record handling payment, invoicing and related taxes.',
  'iyzico and PayTR: licensed payment institutions processing card payments (when used).',
];

export const LEGAL_PAGES: LegalPage[] = [
  // ---------------------------------------------------------------- KVKK
  {
    path: '/kvkk',
    label: { tr: 'KVKK Aydınlatma', en: 'KVKK Notice' },
    title: {
      tr: 'KVKK Aydınlatma Metni ve Açık Rıza | GallopX',
      en: 'KVKK Privacy Notice & Explicit Consent | GallopX',
    },
    description: {
      tr: 'GallopX 6698 sayılı KVKK kapsamında aydınlatma metni, açık rıza metni ve çerez bilgilendirmesi. GallopX gerçek bahis/kumar sunmaz.',
      en: 'GallopX information notice under Turkish Personal Data Protection Law No. 6698 (KVKK), explicit consent text and cookie information.',
    },
    h1: {
      tr: 'KVKK Aydınlatma Metni, Açık Rıza ve Çerez Bilgisi',
      en: 'KVKK Information Notice, Explicit Consent and Cookie Information',
    },
    sections: {
      tr: [
        {
          h: '1. Veri sorumlusu',
          p: [
            '6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") uyarınca kişisel verileriniz, veri sorumlusu sıfatıyla aşağıda bilgileri yer alan GallopX işleteni tarafından işlenmektedir.',
          ],
          ul: [...SELLER_BLOCK_TR, 'VERBİS: kayıt yükümlülüğü bulunmamaktadır.'],
        },
        {
          h: '2. İşlenen kişisel veriler',
          ul: [
            'Kimlik ve iletişim: ad-soyad (Google hesabınızda paylaşılan), e-posta adresi, profil fotoğrafı bağlantısı.',
            'Hesap verileri: kullanıcı kimliği (UID), abonelik planı, plan bitiş tarihi, ödeme sağlayıcısı referansları (ör. abonelik/sipariş numarası).',
            'Kullanım verileri: kaydettiğiniz sanal kuponlar/senaryolar, uygulama ayarları ve tercihleri.',
            'İşlem güvenliği: IP adresi, tarayıcı/cihaz bilgisi, tarih-saat ve sunucu kayıtları (log).',
            'Ödeme: Kart bilgileriniz GallopX tarafından görülmez ve saklanmaz; doğrudan ödeme kuruluşu tarafından işlenir. GallopX yalnızca ödemenin sonucunu ve referans numaralarını alır.',
          ],
        },
        {
          h: '3. İşleme amaçları',
          ul: [
            'Üyelik oluşturma, oturum açma ve hesabın yönetimi.',
            'Analiz ve sanal simülasyon hizmetinin sunulması, kayıtlı senaryoların saklanması.',
            'Standart abonelik satışı, ödemenin doğrulanması, erişimin tanımlanması ve iptal/iade süreçleri.',
            'Bilgi güvenliği, kötüye kullanımın önlenmesi, hata ayıklama.',
            'Mevzuattan doğan yükümlülüklerin (ör. 6563 ve 6502 sayılı kanunlar, vergi mevzuatı) yerine getirilmesi ve yetkili kurum taleplerine yanıt verilmesi.',
            'Talep ve şikâyetlerinizin yanıtlanması.',
          ],
        },
        {
          h: '4. Hukuki sebepler ve toplama yöntemi',
          p: [
            'Verileriniz; web sitesi ve uygulama üzerinden, Google ile giriş sırasında ve ödeme kuruluşlarından gelen bildirimler aracılığıyla elektronik ortamda toplanır.',
            'Hukuki sebepler (KVKK md. 5/2): (c) sözleşmenin kurulması veya ifası, (ç) hukuki yükümlülüğün yerine getirilmesi, (e) bir hakkın tesisi, kullanılması veya korunması, (f) temel hak ve özgürlüklerinize zarar vermemek kaydıyla meşru menfaat. Zorunlu olmayan işlemler (ör. reklam/analitik çerezleri) ve gerektiğinde yurt dışına aktarım için açık rızanıza (md. 5/1, md. 9) başvurulur.',
          ],
        },
        {
          h: '5. Aktarım (yurt içi / yurt dışı)',
          p: [
            'Kişisel verileriniz, yukarıdaki amaçlarla sınırlı olarak aşağıdaki hizmet sağlayıcılara (veri işleyen) aktarılabilir. Bu sağlayıcıların bir kısmının sunucuları yurt dışındadır; aktarım KVKK md. 9 kapsamındaki güvencelere (standart sözleşme vb.) ve bunların bulunmadığı hallerde açık rızanıza dayanır. Ayrıca yasal zorunluluk halinde yetkili kamu kurumlarıyla paylaşılabilir.',
          ],
          ul: PROCESSORS_TR,
        },
        {
          h: '6. Saklama süresi',
          p: [
            'Hesap verileri hesabınız açık olduğu sürece; ödeme ve fatura kayıtları ilgili mevzuatta öngörülen süre boyunca (ör. vergi mevzuatı kapsamında 10 yıla kadar); sunucu kayıtları güvenlik amacıyla makul süre saklanır. Süre sonunda veriler silinir, yok edilir veya anonim hale getirilir.',
          ],
        },
        {
          h: '7. KVKK md. 11 kapsamındaki haklarınız',
          ul: [
            'Kişisel verilerinizin işlenip işlenmediğini öğrenme ve işlenmişse bilgi talep etme,',
            'İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,',
            'Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,',
            'Eksik veya yanlış işlenmişse düzeltilmesini, KVKK md. 7 şartları çerçevesinde silinmesini/yok edilmesini isteme ve bu işlemlerin aktarılan kişilere bildirilmesini talep etme,',
            'Münhasıran otomatik sistemlerle analiz sonucu aleyhinize bir sonuç çıkmasına itiraz etme,',
            'Kanuna aykırı işleme nedeniyle zarara uğramanız halinde zararın giderilmesini talep etme.',
          ],
          p: [
            `Başvurularınızı ${SELLER.address} adresine yazılı olarak${SUPPORT_EMAIL ? ` veya sistemimizde kayıtlı e-posta adresinizden ${SUPPORT_EMAIL} adresine` : ''} iletebilirsiniz. Sorularınız için ${SELLER.phone} numaralı telefondan da bize ulaşabilirsiniz. Başvurular en geç 30 gün içinde ücretsiz sonuçlandırılır (işlemin ayrıca maliyet gerektirmesi halinde Kurul tarifesi uygulanabilir).`,
          ],
        },
        {
          h: '8. Açık rıza metni',
          p: [
            'Aşağıdaki işlemler yalnızca açık rızanız varsa yapılır; rıza vermemeniz temel hizmeti kullanmanızı engellemez ve rızanızı dilediğiniz zaman geri alabilirsiniz:',
          ],
          ul: [
            'Yurt dışına aktarım için KVKK md. 9 kapsamında başka bir aktarım aracının bulunmadığı hallerde kişisel verilerimin yukarıda sayılan hizmet sağlayıcılara (Google/Firebase, Polar vb.) aktarılmasına,',
            'Reklam (ör. Google AdSense) veya analitik amaçlı zorunlu olmayan çerezlerin ve benzeri teknolojilerin kullanılmasına (bu özellikler etkinleştirilirse çerez bildirimi üzerinden ayrıca sorulur).',
          ],
        },
        {
          h: '9. Çerez bilgisi',
          p: [
            'GallopX şu anda yalnızca hizmetin çalışması için zorunlu olan çerez ve tarayıcı depolama alanlarını kullanır (oturum ve güvenlik). Reklam veya analitik çerezi, ancak ilgili özellik etkinleştirilir ve siz onay verirseniz kullanılır. Ayrıntılar için Çerez Politikası sayfasına bakınız.',
          ],
        },
      ],
      en: [
        {
          h: '1. Data controller',
          p: [
            'Under Turkish Personal Data Protection Law No. 6698 ("KVKK"), your personal data is processed by the operator of GallopX as data controller, whose details are below.',
          ],
          ul: [...SELLER_BLOCK_EN, 'VERBIS (Data Controllers Registry): not subject to the registration obligation.'],
        },
        {
          h: '2. Personal data processed',
          ul: [
            'Identity and contact: name (as shared by your Google account), e-mail address, profile photo link.',
            'Account data: user ID (UID), subscription plan, plan expiry date, payment provider references (e.g. subscription/order ID).',
            'Usage data: saved virtual coupons/scenarios, app settings and preferences.',
            'Transaction security: IP address, browser/device information, timestamps and server logs.',
            'Payment: GallopX never sees or stores your card details; they are processed directly by the payment provider. GallopX only receives the payment result and reference numbers.',
          ],
        },
        {
          h: '3. Purposes',
          ul: [
            'Creating your account, signing in and managing the account.',
            'Providing the analysis and virtual simulation service and storing saved scenarios.',
            'Selling the Standard subscription, verifying payment, granting access and handling cancellation/refunds.',
            'Information security, abuse prevention and debugging.',
            'Complying with legal obligations (e.g. e-commerce, consumer protection and tax laws) and responding to authorities.',
            'Answering your requests and complaints.',
          ],
        },
        {
          h: '4. Legal grounds and collection method',
          p: [
            'Data is collected electronically through the website/app, during Google sign-in and via notifications from payment providers.',
            'Legal grounds (KVKK Art. 5/2): (c) formation or performance of a contract, (ç) compliance with a legal obligation, (e) establishing, exercising or protecting a right, (f) legitimate interest without harming your fundamental rights. Non-essential processing (e.g. advertising/analytics cookies) and, where needed, cross-border transfers rely on your explicit consent (Art. 5/1, Art. 9).',
          ],
        },
        {
          h: '5. Transfers (domestic / abroad)',
          p: [
            'Your data may be transferred, limited to the purposes above, to the following service providers (processors). Some of them operate servers outside Türkiye; transfers rely on the safeguards under KVKK Art. 9 (e.g. standard contracts) and, where these are unavailable, on your explicit consent. Data may also be shared with authorities where legally required.',
          ],
          ul: PROCESSORS_EN,
        },
        {
          h: '6. Retention',
          p: [
            'Account data is kept while your account is active; payment and invoice records for the period required by law (e.g. up to 10 years under tax law); server logs for a reasonable period for security. Afterwards data is deleted, destroyed or anonymised.',
          ],
        },
        {
          h: '7. Your rights (KVKK Art. 11)',
          ul: [
            'Learn whether your data is processed and request information,',
            'Learn the purpose of processing and whether data is used accordingly,',
            'Know the third parties to whom data is transferred in Türkiye or abroad,',
            'Request correction of incomplete/incorrect data and deletion/destruction under KVKK Art. 7, and notification of these to recipients,',
            'Object to an adverse outcome resulting solely from automated analysis,',
            'Claim compensation for damage caused by unlawful processing.',
          ],
          p: [
            `Send requests in writing to ${SELLER.address}${SUPPORT_EMAIL ? `, or from the e-mail address registered with us to ${SUPPORT_EMAIL}` : ''}. For questions you can also call ${SELLER.phone}. Requests are answered free of charge within 30 days at the latest (the Board tariff may apply if the action involves additional cost).`,
          ],
        },
        {
          h: '8. Explicit consent',
          p: [
            'The following take place only with your explicit consent; refusing does not prevent you from using the core service and you may withdraw consent at any time:',
          ],
          ul: [
            'Transfer of my personal data abroad to the service providers listed above (Google/Firebase, Polar, etc.) where no other transfer mechanism under KVKK Art. 9 is available,',
            'Use of non-essential advertising (e.g. Google AdSense) or analytics cookies and similar technologies (asked separately via a cookie notice if these features are enabled).',
          ],
        },
        {
          h: '9. Cookie information',
          p: [
            'GallopX currently uses only cookies and browser storage strictly necessary for the service (session and security). Advertising or analytics cookies are used only if such a feature is enabled and you consent. See the Cookie Policy for details.',
          ],
        },
      ],
    },
  },
  // ---------------------------------------------------------------- Privacy
  {
    path: '/gizlilik',
    label: { tr: 'Gizlilik Politikası', en: 'Privacy Policy' },
    title: { tr: 'Gizlilik Politikası | GallopX', en: 'Privacy Policy | GallopX' },
    description: {
      tr: 'GallopX gizlilik politikası: hangi verileri neden topluyoruz, kimlerle paylaşıyoruz ve haklarınız.',
      en: 'GallopX privacy policy: what data we collect and why, who we share it with, and your rights.',
    },
    h1: { tr: 'Gizlilik Politikası', en: 'Privacy Policy' },
    sections: {
      tr: [
        {
          h: 'Özet',
          p: [
            'GallopX, at yarışı verileri üzerinde analiz ve sanal simülasyon sunan bir yazılım hizmetidir. Hizmeti sunmak için gereken asgari veriyi işleriz; verilerinizi satmayız. Ayrıntılı yasal bilgilendirme KVKK Aydınlatma Metni sayfasındadır.',
          ],
        },
        {
          h: 'Topladığımız veriler',
          ul: [
            'Google ile giriş yaptığınızda: ad, e-posta, profil fotoğrafı bağlantısı ve kullanıcı kimliği.',
            'Uygulama içinde oluşturduğunuz sanal kuponlar/senaryolar ve ayarlar.',
            'Abonelik durumu (plan, bitiş tarihi, ödeme sağlayıcısı referansı). Kart bilgileri bize ulaşmaz.',
            'Güvenlik ve işletim için sunucu kayıtları (IP, tarayıcı bilgisi, zaman).',
          ],
        },
        {
          h: 'Hizmet sağlayıcılar',
          ul: PROCESSORS_TR,
        },
        {
          h: 'Güvenlik',
          p: [
            'Bağlantılar HTTPS ile şifrelenir; erişim yetkilendirme kurallarıyla sınırlandırılır. Hiçbir sistem %100 güvenli değildir; bir ihlal fark edilirse mevzuata uygun şekilde bildirim yapılır.',
          ],
        },
        {
          h: 'Çocuklar',
          p: ['Hizmet 18 yaşından küçüklere yönelik değildir.'],
        },
        {
          h: 'Haklarınız ve iletişim',
          p: [
            `Verilerinize erişme, düzeltme, silme ve itiraz haklarınızı ${CONTACT_TR} üzerinden veya KVKK Aydınlatma Metni\'nde belirtilen yöntemlerle kullanabilirsiniz. Hesabınızın silinmesini talep ettiğinizde, yasal saklama yükümlülüğü olan kayıtlar dışındaki veriler silinir.`,
          ],
        },
        {
          h: 'Hesap ve veri silme',
          p: [
            'Hesabınızın ve ilişkili verilerinizin (Google giriş bilgileri, sanal kuponlar/senaryolar, ayarlar, ön kayıt) silinmesini, giriş yaptığınız Google hesabının e-posta adresinden info@gallopxapp.com adresine "GallopX hesap silme talebi" konulu e-posta göndererek isteyebilirsiniz. Talep en geç 30 gün içinde yerine getirilir. Ayrıntılar: https://gallopxapp.com/hesap-silme',
          ],
        },
      ],
      en: [
        {
          h: 'Summary',
          p: [
            'GallopX is a software service providing analysis and virtual simulation on horse racing data. We process the minimum data needed to run the service and we do not sell your data. The full legal notice is on the KVKK Notice page.',
          ],
        },
        {
          h: 'Data we collect',
          ul: [
            'When you sign in with Google: name, e-mail, profile photo link and user ID.',
            'Virtual coupons/scenarios and settings you create in the app.',
            'Subscription status (plan, expiry, payment provider reference). Card details never reach us.',
            'Server logs for security and operations (IP, browser info, time).',
          ],
        },
        { h: 'Service providers', ul: PROCESSORS_EN },
        {
          h: 'Security',
          p: [
            'Connections are encrypted with HTTPS and access is restricted by authorisation rules. No system is 100% secure; if a breach is detected, notifications are made as required by law.',
          ],
        },
        { h: 'Children', p: ['The service is not intended for anyone under 18.'] },
        {
          h: 'Your rights and contact',
          p: [
            `You can exercise your rights of access, correction, deletion and objection via ${CONTACT_EN} or by the methods described in the KVKK Privacy Notice. If you request account deletion, data is deleted except records we must keep by law.`,
          ],
        },
        {
          h: 'Account and data deletion',
          p: [
            'You can request deletion of your account and related data (Google sign-in details, virtual coupons/scenarios, settings, pre-registration) by emailing info@gallopxapp.com from the email address of the Google account you signed in with, subject "GallopX account deletion request". Requests are completed within 30 days at the latest. Details: https://gallopxapp.com/hesap-silme',
          ],
        },
      ],
    },
  },
  // ---------------------------------------------------------------- Cookies
  {
    path: '/cerez-politikasi',
    label: { tr: 'Çerez Politikası', en: 'Cookie Policy' },
    title: { tr: 'Çerez Politikası | GallopX', en: 'Cookie Policy | GallopX' },
    description: {
      tr: 'GallopX çerez politikası: kullanılan zorunlu çerezler ve tarayıcı depolama alanları, reklam/analitik çerezleri ve tercihleriniz.',
      en: 'GallopX cookie policy: strictly necessary cookies and browser storage used, advertising/analytics cookies and your choices.',
    },
    h1: { tr: 'Çerez Politikası', en: 'Cookie Policy' },
    sections: {
      tr: [
        {
          h: 'Çerez nedir?',
          p: [
            'Çerezler ve benzeri teknolojiler (localStorage, sessionStorage, IndexedDB), bir web sitesini ziyaret ettiğinizde tarayıcınızda saklanan küçük veri parçalarıdır.',
          ],
        },
        {
          h: 'Kullandığımız zorunlu çerez ve depolama alanları',
          ul: [
            'Firebase Authentication oturum verisi (tarayıcı depolaması / IndexedDB): Google ile giriş yaptığınızda oturumunuzu açık tutar.',
            'gallopx_admin (çerez, yalnızca yönetici girişi): yönetici oturumunun güvenliği için; HttpOnly.',
            'Oturum içi arayüz tercihleri (sessionStorage): ör. bir bilgilendirme kutusunun o oturumda tekrar gösterilmemesi.',
            'gallopx_cookie_consent (localStorage): çerez tercihinizi hatırlamak için (yalnızca bildirim gösterildiyse).',
          ],
          p: [
            'Bu alanlar hizmetin çalışması için zorunludur ve KVKK md. 5/2 kapsamında sözleşmenin ifası ve meşru menfaat hukuki sebeplerine dayanır; onay gerektirmez.',
          ],
        },
        {
          h: 'Reklam ve analitik',
          p: [
            'GallopX şu anda analitik veya reklam çerezi kullanmamaktadır. Ücretsiz plan için ileride Google AdSense etkinleştirilirse, reklam komut dosyası ancak çerez bildiriminde "Kabul et" seçmenizden sonra yüklenir. "Yalnızca zorunlu" seçerseniz reklam çerezi kullanılmaz.',
          ],
        },
        {
          h: 'Tercihlerinizi yönetme',
          p: [
            'Tarayıcı ayarlarınızdan çerezleri ve site verilerini silebilir veya engelleyebilirsiniz. Zorunlu depolamayı engellemeniz halinde oturum açma çalışmayabilir. Verdiğiniz onayı, tarayıcınızdaki site verilerini silerek geri alabilirsiniz; bildirim yeniden gösterilir.',
          ],
        },
      ],
      en: [
        {
          h: 'What are cookies?',
          p: [
            'Cookies and similar technologies (localStorage, sessionStorage, IndexedDB) are small pieces of data stored in your browser when you visit a website.',
          ],
        },
        {
          h: 'Strictly necessary cookies and storage we use',
          ul: [
            'Firebase Authentication session data (browser storage / IndexedDB): keeps you signed in after Google sign-in.',
            'gallopx_admin (cookie, admin sign-in only): secures the admin session; HttpOnly.',
            'Per-session UI preferences (sessionStorage): e.g. not showing an info box again during that session.',
            'gallopx_cookie_consent (localStorage): remembers your cookie choice (only if the notice was shown).',
          ],
          p: [
            'These are strictly necessary for the service and rely on contract performance and legitimate interest (KVKK Art. 5/2); no consent is required.',
          ],
        },
        {
          h: 'Advertising and analytics',
          p: [
            'GallopX currently uses no analytics or advertising cookies. If Google AdSense is enabled for the free plan in the future, the ad script loads only after you choose "Accept" in the cookie notice. If you choose "Necessary only", no advertising cookies are used.',
          ],
        },
        {
          h: 'Managing your choices',
          p: [
            'You can delete or block cookies and site data in your browser settings. Blocking necessary storage may break sign-in. You can withdraw consent by clearing site data in your browser; the notice will be shown again.',
          ],
        },
      ],
    },
  },
  // ---------------------------------------------------------------- Terms
  {
    path: '/kullanim-kosullari',
    label: { tr: 'Kullanım Koşulları', en: 'Terms of Use' },
    title: { tr: 'Kullanım Koşulları | GallopX', en: 'Terms of Use | GallopX' },
    description: {
      tr: 'GallopX kullanım koşulları: hizmetin kapsamı, abonelik, kullanıcı yükümlülükleri ve sorumluluk sınırları. Gerçek bahis/kumar değildir.',
      en: 'GallopX terms of use: scope of service, subscription, user obligations and limitation of liability. Not real betting or gambling.',
    },
    h1: { tr: 'Kullanım Koşulları', en: 'Terms of Use' },
    sections: {
      tr: [
        {
          h: '1. Taraflar ve kabul',
          p: [
            'Bu koşullar, GallopX web sitesi ve uygulamasını ("Hizmet") kullanan kişi ("Kullanıcı") ile Hizmet\'i sunan İsmail Kanto ("GallopX") arasındadır. Hizmet\'i kullanarak bu koşulları kabul etmiş olursunuz.',
          ],
        },
        {
          h: '2. Hizmetin niteliği',
          p: [
            'GallopX; at yarışı programı ve ilgili kamuya açık veriler üzerinde istatistiksel analiz, eğitim içeriği ve sanal olasılık simülasyonu sunan bir yazılım hizmetidir. GallopX bir bahis, şans oyunu veya kumar hizmeti değildir; para yatırma, bahis alma, kupon oynatma veya kazanç ödeme işlemi yapmaz ve TJK ya da herhangi bir bahis sitesiyle bağlantılı değildir.',
            'Analiz ve simülasyon çıktıları bilgi ve eğitim amaçlıdır; hiçbir sonuç garanti edilmez ve yatırım, bahis veya finansal tavsiye niteliği taşımaz.',
          ],
        },
        {
          h: '3. Hesap',
          ul: [
            'Hizmet\'i kullanmak için 18 yaşını doldurmuş olmanız gerekir.',
            'Hesabınıza Google ile giriş yaparsınız; hesabınızın güvenliğinden siz sorumlusunuz.',
            'Hesabınızı dilediğiniz zaman kapatma talebinde bulunabilirsiniz.',
          ],
        },
        {
          h: '4. Ücretli abonelik',
          ul: [
            'Şu anda yalnızca Standart paket (aylık veya yıllık) satışa açıktır. Diğer paketler satışta değildir.',
            'Güncel fiyat, vergiler, dönem ve yenileme koşulu ödeme adımında gösterilir. Paket, ödeme sağlayıcısına göre dönem sonunda otomatik yenilenebilir veya tek dönemlik olabilir; hangisinin geçerli olduğu ödeme sayfasında belirtilir.',
            'Ödemeler Polar (satıcı kaydı / merchant of record olarak), iyzico veya PayTR gibi ödeme kuruluşları aracılığıyla alınır. Polar ile yapılan ödemelerde Polar\'ın satış ve ödeme koşulları da uygulanır.',
            'Otomatik yenilenen aboneliği dilediğiniz zaman iptal edebilirsiniz; iptal, mevcut dönemin sonunda geçerli olur ve dönem sonuna kadar erişiminiz devam eder.',
            'İade ve cayma hakkına ilişkin koşullar İade, İptal ve Cayma sayfasındadır.',
          ],
        },
        {
          h: '5. Kullanıcı yükümlülükleri',
          ul: [
            'Hizmet\'i hukuka aykırı amaçlarla, gerçek bahis/kumar faaliyetine aracılık etmek için veya üçüncü kişilerin haklarını ihlal edecek şekilde kullanmamak.',
            'Hizmet\'i otomatik araçlarla toplu veri çekmek (scraping), tersine mühendislik yapmak, güvenliğini aşmaya çalışmak veya aşırı yük bindirmek için kullanmamak.',
            'Hesabını ve ücretli erişimini üçüncü kişilere devretmemek, satmamak veya paylaşmamak.',
          ],
        },
        {
          h: '6. Fikri mülkiyet',
          p: [
            'Yazılım, tasarım, modeller ve içerikler GallopX\'e veya lisans verenlerine aittir. Kullanıcıya yalnızca kişisel ve ticari olmayan kullanım için sınırlı, devredilemez bir kullanım hakkı tanınır. Üçüncü taraf verilerinin hakları ilgili sahiplerine aittir.',
          ],
        },
        {
          h: '7. Sorumluluğun sınırlandırılması',
          p: [
            'Hizmet "olduğu gibi" sunulur. Veri kaynaklarındaki gecikme veya hatalar, kesintiler ve simülasyon sonuçlarına dayanarak alınan kararlar nedeniyle doğabilecek zararlardan, kanunen sınırlandırılamayan haller (kast, ağır kusur, tüketici mevzuatından doğan haklar) saklı kalmak kaydıyla GallopX sorumlu değildir.',
          ],
        },
        {
          h: '8. Değişiklikler ve fesih',
          p: [
            'GallopX bu koşulları güncelleyebilir; önemli değişiklikler sitede duyurulur. Koşulların ağır ihlali halinde hesap askıya alınabilir veya kapatılabilir.',
          ],
        },
        {
          h: '9. Uygulanacak hukuk ve uyuşmazlıklar',
          p: [
            'Bu koşullara Türkiye Cumhuriyeti hukuku uygulanır. Tüketici uyuşmazlıklarında, Ticaret Bakanlığınca ilan edilen parasal sınırlar dahilinde yerleşim yerinizdeki veya işlemin yapıldığı yerdeki Tüketici Hakem Heyetleri ile Tüketici Mahkemeleri yetkilidir. Yetkili mahkeme ve icra daireleri İstanbul mahkemeleri ve icra daireleridir; tüketiciler bakımından 6502 sayılı Tüketicinin Korunması Hakkında Kanun kapsamındaki kanuni yetki kuralları saklıdır.',
          ],
        },
      ],
      en: [
        {
          h: '1. Parties and acceptance',
          p: [
            'These terms are between the person using the GallopX website and app (the "Service") ("User") and İsmail Kanto ("GallopX"), who provides the Service. By using the Service you accept these terms.',
          ],
        },
        {
          h: '2. Nature of the service',
          p: [
            'GallopX is a software service offering statistical analysis, educational content and virtual probability simulation on horse racing programmes and related public data. GallopX is not a betting, game-of-chance or gambling service; it does not accept deposits or wagers, place bets or pay winnings, and it is not affiliated with TJK or any betting site.',
            'Analysis and simulation outputs are for information and education only; no outcome is guaranteed and nothing constitutes investment, betting or financial advice.',
          ],
        },
        {
          h: '3. Account',
          ul: [
            'You must be at least 18 years old to use the Service.',
            'You sign in with Google and are responsible for the security of your account.',
            'You may request closure of your account at any time.',
          ],
        },
        {
          h: '4. Paid subscription',
          ul: [
            'Only the Standard plan (monthly or annual) is currently on sale. Other plans are not offered.',
            'The current price, taxes, billing period and renewal terms are shown at checkout. Depending on the payment provider, the plan may renew automatically at the end of each period or be a single period; checkout states which applies.',
            'Payments are collected via payment providers such as Polar (as merchant of record), iyzico or PayTR. For payments via Polar, Polar\'s terms of sale and payment also apply.',
            'You can cancel an auto-renewing subscription at any time; cancellation takes effect at the end of the current period and access continues until then.',
            'Refund and right-of-withdrawal terms are on the Refunds, Cancellation & Withdrawal page.',
          ],
        },
        {
          h: '5. User obligations',
          ul: [
            'Do not use the Service unlawfully, to facilitate real betting/gambling, or in ways that infringe third-party rights.',
            'Do not scrape, reverse-engineer, attempt to bypass security of, or overload the Service.',
            'Do not transfer, sell or share your account or paid access.',
          ],
        },
        {
          h: '6. Intellectual property',
          p: [
            'Software, design, models and content belong to GallopX or its licensors. Users receive a limited, non-transferable right for personal, non-commercial use. Rights in third-party data belong to their owners.',
          ],
        },
        {
          h: '7. Limitation of liability',
          p: [
            'The Service is provided "as is". Except where liability cannot be limited by law (intent, gross negligence, consumer rights), GallopX is not liable for damages arising from delays or errors in data sources, outages, or decisions based on simulation results.',
          ],
        },
        {
          h: '8. Changes and termination',
          p: [
            'GallopX may update these terms; material changes are announced on the site. Accounts may be suspended or closed for serious breaches.',
          ],
        },
        {
          h: '9. Governing law and disputes',
          p: [
            'These terms are governed by the laws of the Republic of Türkiye. For consumer disputes, the Consumer Arbitration Committees (within the monetary limits announced by the Ministry of Trade) and Consumer Courts at your place of residence or where the transaction took place have jurisdiction. The courts and enforcement offices of İstanbul have jurisdiction; for consumers, the statutory jurisdiction rules under Consumer Protection Law No. 6502 remain reserved.',
          ],
        },
      ],
    },
  },
  // ---------------------------------------------------------------- Refund / withdrawal
  {
    path: '/iade-iptal',
    label: { tr: 'İade, İptal ve Cayma', en: 'Refunds & Cancellation' },
    title: {
      tr: 'İade, İptal ve Cayma Hakkı | GallopX',
      en: 'Refunds, Cancellation & Right of Withdrawal | GallopX',
    },
    description: {
      tr: 'GallopX abonelik iptali, iade koşulları ve dijital hizmetlerde cayma hakkı istisnası (Mesafeli Sözleşmeler Yönetmeliği md. 15).',
      en: 'GallopX subscription cancellation, refund conditions and the right-of-withdrawal exception for digital services (Distance Contracts Regulation Art. 15).',
    },
    h1: { tr: 'İade, İptal ve Cayma Hakkı', en: 'Refunds, Cancellation & Right of Withdrawal' },
    sections: {
      tr: [
        {
          h: '1. Abonelik iptali',
          p: [
            'Aylık ve yıllık abonelikler, siz iptal edene kadar her dönem sonunda otomatik olarak yenilenir ve her yenilemede dönem ücreti aynı ödeme aracından tahsil edilir. Aboneliğinizi dilediğiniz zaman iptal edebilirsiniz: iptal bir sonraki yenilemeyi durdurur, içinde bulunulan dönemin sonuna kadar erişiminiz devam eder ve sonraki dönem için ücret alınmaz.',
            `İptal için ödeme onayı e-postasındaki müşteri portalı bağlantısını (Polar ile ödemelerde) kullanabilir veya ${CONTACT_TR} üzerinden bize ulaşabilirsiniz.`,
          ],
        },
        {
          h: '2. Cayma hakkı ve istisnası',
          p: [
            'Mesafeli sözleşmelerde tüketici kural olarak 14 gün içinde cayma hakkına sahiptir. Ancak Mesafeli Sözleşmeler Yönetmeliği md. 15/1-(ğ) uyarınca "elektronik ortamda anında ifa edilen hizmetler veya tüketiciye anında teslim edilen gayrimaddi mallara ilişkin sözleşmeler"de cayma hakkı kullanılamaz.',
            'GallopX Standart paketi, ödemenin onaylanmasıyla birlikte elektronik ortamda anında erişime açılan dijital bir hizmettir. Bu nedenle ödeme adımında, hizmetin derhal ifasına başlanmasını onayladığınızı ve bu durumda cayma hakkınızı kaybedeceğinizi kabul ettiğinizi belirten açık onayınız alınır. Bu onay verilmeden ödeme başlatılmaz.',
          ],
        },
        {
          h: '3. İade yapılan haller',
          ul: [
            'Aynı dönem için mükerrer (çift) tahsilat yapılması,',
            'Teknik bir hata nedeniyle ödeme alındığı halde erişimin tanımlanamaması ve sorunun makul sürede giderilememesi,',
            'Hizmetin GallopX kaynaklı nedenlerle uzun süre hiç kullanılamaması,',
            'Mevzuatın veya ödeme sağlayıcısının (ör. Polar iade politikası) iade öngördüğü diğer haller.',
          ],
          p: [
            `İade talebinizi ödeme tarihi, kullandığınız e-posta ve varsa sipariş numarasıyla birlikte ${CONTACT_TR} üzerinden iletebilirsiniz. Onaylanan iadeler, ödemenin yapıldığı ödeme kuruluşu üzerinden aynı ödeme aracına yapılır; bankanıza yansıma süresi kuruluşa göre değişebilir.`,
          ],
        },
        {
          h: '4. Şikâyet ve başvuru yolları',
          p: [
            `Şikâyetlerinizi öncelikle ${CONTACT_TR} üzerinden veya ${SELLER.address} adresine yazılı olarak iletebilirsiniz. Tüketici olarak, parasal sınırlar dahilinde Tüketici Hakem Heyetleri\'ne veya Tüketici Mahkemeleri\'ne başvurma hakkınız saklıdır.`,
          ],
        },
      ],
      en: [
        {
          h: '1. Cancelling a subscription',
          p: [
            'Monthly and annual subscriptions renew automatically at the end of each period until you cancel, and the period fee is charged to the same payment method at each renewal. You can cancel at any time: cancellation stops the next renewal, your access continues until the end of the current period and you are not charged for the next period.',
            `To cancel, use the customer portal link in your payment confirmation e-mail (for payments via Polar) or contact us via ${CONTACT_EN}.`,
          ],
        },
        {
          h: '2. Right of withdrawal and its exception',
          p: [
            'In distance contracts consumers generally have a 14-day right of withdrawal. However, under Art. 15/1-(ğ) of the Turkish Distance Contracts Regulation, the right of withdrawal does not apply to "services performed instantly in electronic form or intangible goods delivered instantly to the consumer".',
            'The GallopX Standard plan is a digital service made available electronically immediately upon payment confirmation. Therefore, at checkout you are asked to give explicit consent that performance starts immediately and that you acknowledge losing the right of withdrawal as a result. Checkout does not start without this consent.',
          ],
        },
        {
          h: '3. When refunds are given',
          ul: [
            'Duplicate charges for the same period,',
            'Payment taken but access not granted due to a technical error that cannot be fixed within a reasonable time,',
            'The Service being entirely unavailable for an extended period for reasons attributable to GallopX,',
            'Other cases where the law or the payment provider (e.g. Polar refund policy) provides for a refund.',
          ],
          p: [
            `Send refund requests via ${CONTACT_EN} with the payment date, the e-mail used and the order number if available. Approved refunds are made via the payment provider to the original payment method; the time for it to appear depends on the provider/bank.`,
          ],
        },
        {
          h: '4. Complaints',
          p: [
            `Please send complaints first via ${CONTACT_EN} or in writing to ${SELLER.address}. As a consumer you retain the right to apply to Consumer Arbitration Committees or Consumer Courts within the applicable monetary limits.`,
          ],
        },
      ],
    },
  },
  // ---------------------------------------------------------------- Distance sales contract
  {
    path: '/mesafeli-satis',
    label: { tr: 'Mesafeli Satış Sözleşmesi', en: 'Distance Sales Contract' },
    title: {
      tr: 'Mesafeli Satış Sözleşmesi ve Ön Bilgilendirme Formu | GallopX',
      en: 'Distance Sales Contract & Pre-Contract Information | GallopX',
    },
    description: {
      tr: 'GallopX Standart abonelik için ön bilgilendirme formu ve mesafeli satış sözleşmesi (6502 sayılı Kanun ve Mesafeli Sözleşmeler Yönetmeliği).',
      en: 'Pre-contract information form and distance sales contract for the GallopX Standard subscription (Turkish Law No. 6502 and Distance Contracts Regulation).',
    },
    h1: {
      tr: 'Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi',
      en: 'Pre-Contract Information Form and Distance Sales Contract',
    },
    sections: {
      tr: [
        {
          h: 'A. Ön bilgilendirme formu',
          p: [
            '6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca, sözleşme kurulmadan önce aşağıdaki bilgiler tüketiciye sunulur.',
          ],
        },
        { h: 'A.1 Satıcı bilgileri', ul: SELLER_BLOCK_TR },
        {
          h: 'A.2 Hizmetin temel nitelikleri',
          p: [
            'GallopX Standart paket: at yarışı verileri üzerinde analiz, eğitim içeriği ve sanal olasılık simülasyonu araçlarına aylık veya yıllık erişim sağlayan dijital hizmet. Gerçek bahis/kumar, para yatırma veya kupon oynatma içermez.',
          ],
        },
        {
          h: 'A.3 Fiyat ve ödeme',
          ul: [
            'Toplam fiyat (vergiler dahil) ve para birimi (TL) ödeme adımında sipariş onayından önce gösterilir.',
            'Ödeme, kredi/banka kartı ile Polar (satıcı kaydı / merchant of record), iyzico veya PayTR aracılığıyla alınır. Polar ile yapılan ödemelerde fatura Polar tarafından düzenlenir.',
            'Abonelikler (aylık/yıllık) ALICI iptal edene kadar her dönem sonunda otomatik olarak yenilenir; her yeni dönemin başında dönem ücreti aynı ödeme aracından tahsil edilir. İptal bir sonraki yenilemeyi durdurur, erişim içinde bulunulan dönemin sonuna kadar devam eder.',
          ],
        },
        {
          h: 'A.4 İfa',
          p: [
            'Hizmet, ödemenin onaylanmasıyla birlikte elektronik ortamda derhal kullanıcının hesabına tanımlanır. Teslimat veya kargo yoktur.',
          ],
        },
        {
          h: 'A.5 Cayma hakkı',
          p: [
            'Mesafeli Sözleşmeler Yönetmeliği md. 15/1-(ğ) uyarınca elektronik ortamda anında ifa edilen hizmetlerde cayma hakkı bulunmamaktadır. Tüketici, ödeme adımında hizmetin derhal ifasına onay verdiğini ve cayma hakkını kaybedeceğini kabul eder. İptal ve iade koşulları İade, İptal ve Cayma sayfasındadır.',
          ],
        },
        {
          h: 'A.6 Şikâyet ve itiraz',
          p: [
            `Şikâyetler ${CONTACT_TR} üzerinden veya ${SELLER.address} adresine yazılı olarak iletilebilir. Tüketici, parasal sınırlar dahilinde Tüketici Hakem Heyetleri\'ne ve Tüketici Mahkemeleri\'ne başvurabilir.`,
          ],
        },
        {
          h: 'B. Mesafeli satış sözleşmesi — Madde 1: Taraflar',
          ul: [
            ...SELLER_BLOCK_TR.map((s) => s.replace('Satıcı / Veri Sorumlusu', 'SATICI')),
            'ALICI: GallopX hesabı üzerinden sipariş veren kişi; ad-soyad ve e-posta bilgisi hesap/ödeme kayıtlarındaki bilgilerdir.',
          ],
        },
        {
          h: 'Madde 2: Konu',
          p: [
            'İşbu sözleşmenin konusu, ALICI\'nın SATICI\'ya ait web sitesi/uygulama üzerinden elektronik ortamda satın aldığı GallopX Standart dijital hizmet aboneliğinin satışı ve ifasına ilişkin tarafların hak ve yükümlülükleridir.',
          ],
        },
        {
          h: 'Madde 3: Hizmet, bedel ve ödeme',
          p: [
            'Hizmetin türü (Standart aylık/yıllık), bedeli, vergileri ve yenileme koşulu sipariş onay ekranında ve ALICI\'ya gönderilen ödeme onayında yer alır. Bedel, seçilen ödeme kuruluşu aracılığıyla tahsil edilir.',
          ],
        },
        {
          h: 'Madde 4: İfa ve süre',
          p: [
            'SATICI, ödemenin onaylanmasıyla hizmeti derhal ALICI\'nın hesabına tanımlar. Abonelik seçilen dönem (aylık/yıllık) boyunca geçerlidir ve ALICI iptal edene kadar her dönem sonunda otomatik olarak yenilenir. İptal bir sonraki yenilemeyi durdurur; erişim içinde bulunulan dönemin sonuna kadar devam eder ve sonrasında sona erer.',
          ],
        },
        {
          h: 'Madde 5: Cayma hakkı',
          p: [
            'Hizmet elektronik ortamda anında ifa edildiğinden, Mesafeli Sözleşmeler Yönetmeliği md. 15/1-(ğ) uyarınca ALICI\'nın cayma hakkı bulunmamaktadır. ALICI, sipariş sırasında bu hususa açıkça onay vermiştir.',
          ],
        },
        {
          h: 'Madde 6: Tarafların yükümlülükleri',
          p: [
            'ALICI, hizmeti Kullanım Koşulları\'na uygun kullanmayı kabul eder. SATICI, hizmeti tanımlanan nitelikte sunmakla yükümlüdür. Hizmet gerçek bahis/kumar içermez; çıktılar eğitim, analiz ve sanal simülasyon amaçlıdır.',
          ],
        },
        {
          h: 'Madde 7: Uyuşmazlıklar ve yürürlük',
          p: [
            'Uyuşmazlıklarda Türkiye Cumhuriyeti hukuku uygulanır; Ticaret Bakanlığınca ilan edilen parasal sınırlar dahilinde Tüketici Hakem Heyetleri, aşan hallerde Tüketici Mahkemeleri yetkilidir. Bunun dışındaki uyuşmazlıklarda İstanbul mahkemeleri ve icra daireleri yetkilidir; tüketiciler bakımından 6502 sayılı Kanun kapsamındaki kanuni yetki saklıdır. ALICI, siparişi onayladığında ön bilgilendirme formunu ve işbu sözleşmeyi okuduğunu ve kabul ettiğini beyan eder; sözleşme bu anda elektronik ortamda kurulur.',
          ],
        },
      ],
      en: [
        {
          h: 'A. Pre-contract information form',
          p: [
            'Under Turkish Consumer Protection Law No. 6502 and the Distance Contracts Regulation, the following information is provided to the consumer before the contract is concluded.',
          ],
        },
        { h: 'A.1 Seller information', ul: SELLER_BLOCK_EN },
        {
          h: 'A.2 Main characteristics of the service',
          p: [
            'GallopX Standard plan: a digital service giving monthly or annual access to analysis, educational content and virtual probability simulation tools on horse racing data. It involves no real betting/gambling, deposits or placing of bets.',
          ],
        },
        {
          h: 'A.3 Price and payment',
          ul: [
            'The total price (including taxes) and currency (TRY) are shown at checkout before you confirm the order.',
            'Payment is taken by credit/debit card via Polar (merchant of record), iyzico or PayTR. For payments via Polar, the invoice is issued by Polar.',
            'Subscriptions (monthly/annual) renew automatically at the end of each period until the BUYER cancels; the period fee is charged to the same payment method at the start of each new period. Cancellation stops the next renewal and access continues until the end of the current period.',
          ],
        },
        {
          h: 'A.4 Performance',
          p: [
            'The service is activated on the user\'s account electronically immediately after payment confirmation. There is no physical delivery.',
          ],
        },
        {
          h: 'A.5 Right of withdrawal',
          p: [
            'Under Art. 15/1-(ğ) of the Distance Contracts Regulation there is no right of withdrawal for services performed instantly in electronic form. At checkout the consumer consents to immediate performance and acknowledges losing the right of withdrawal. Cancellation and refund terms are on the Refunds, Cancellation & Withdrawal page.',
          ],
        },
        {
          h: 'A.6 Complaints',
          p: [
            `Complaints can be sent via ${CONTACT_EN} or in writing to ${SELLER.address}. Consumers may apply to Consumer Arbitration Committees and Consumer Courts within the applicable monetary limits.`,
          ],
        },
        {
          h: 'B. Distance sales contract — Article 1: Parties',
          ul: [
            ...SELLER_BLOCK_EN.map((s) => s.replace('Seller / Data Controller', 'SELLER')),
            'BUYER: the person placing the order through a GallopX account; name and e-mail are as recorded in the account/payment records.',
          ],
        },
        {
          h: 'Article 2: Subject',
          p: [
            'This contract governs the rights and obligations of the parties regarding the sale and performance of the GallopX Standard digital service subscription purchased electronically by the BUYER through the SELLER\'s website/app.',
          ],
        },
        {
          h: 'Article 3: Service, price and payment',
          p: [
            'The service type (Standard monthly/annual), price, taxes and renewal terms are stated on the order confirmation screen and in the payment confirmation sent to the BUYER. The price is collected via the selected payment provider.',
          ],
        },
        {
          h: 'Article 4: Performance and term',
          p: [
            'The SELLER activates the service on the BUYER\'s account immediately upon payment confirmation. The subscription is valid for the selected period (monthly/annual) and renews automatically at the end of each period until cancelled by the BUYER. Cancellation stops the next renewal; access continues until the end of the current period and then ends.',
          ],
        },
        {
          h: 'Article 5: Right of withdrawal',
          p: [
            'As the service is performed instantly in electronic form, the BUYER has no right of withdrawal under Art. 15/1-(ğ) of the Distance Contracts Regulation. The BUYER explicitly consented to this at the time of order.',
          ],
        },
        {
          h: 'Article 6: Obligations',
          p: [
            'The BUYER agrees to use the service in line with the Terms of Use. The SELLER undertakes to provide the service as described. The service involves no real betting/gambling; outputs are for education, analysis and virtual simulation.',
          ],
        },
        {
          h: 'Article 7: Disputes and entry into force',
          p: [
            'Turkish law applies. Consumer Arbitration Committees have jurisdiction within the monetary limits announced by the Ministry of Trade, and Consumer Courts above those limits. Otherwise the courts and enforcement offices of İstanbul have jurisdiction; for consumers, the statutory jurisdiction under Law No. 6502 remains reserved. By confirming the order the BUYER declares having read and accepted the pre-contract information form and this contract; the contract is concluded electronically at that moment.',
          ],
        },
      ],
    },
  },
  // ---------------------------------------------------------------- About
  {
    path: '/hakkimizda',
    label: { tr: 'Hakkımızda', en: 'About' },
    title: { tr: 'Hakkımızda | GallopX', en: 'About | GallopX' },
    description: {
      tr: 'GallopX nedir? At yarışı verileri için analiz, eğitim ve sanal simülasyon platformu. Gerçek bahis/kumar sunmaz.',
      en: 'What is GallopX? An analysis, education and virtual simulation platform for horse racing data. No real betting or gambling.',
    },
    h1: { tr: 'Hakkımızda', en: 'About GallopX' },
    sections: {
      tr: [
        {
          h: 'GallopX nedir?',
          p: [
            'GallopX Intelligence, çok ülkeli at yarışı programları ve ilgili kamuya açık veriler üzerinde istatistiksel analiz, risk göstergeleri ve sanal olasılık simülasyonu sunan bir yazılım platformudur. Amacımız veriye dayalı okuma ve olasılık okuryazarlığını kolaylaştırmaktır.',
          ],
        },
        {
          h: 'Ne yapmıyoruz?',
          ul: [
            'Gerçek bahis, şans oyunu veya kumar hizmeti sunmuyoruz.',
            'Para yatırma, kupon oynatma veya kazanç ödeme işlemi yapmıyoruz.',
            'TJK veya herhangi bir bahis şirketiyle bağlantımız ya da ortaklığımız yoktur.',
            'Garantili sonuç vaat etmiyoruz.',
          ],
        },
        {
          h: 'Paketler',
          p: [
            'Temel özellikler ücretsizdir. Şu anda ücretli olarak yalnızca Standart paket (aylık/yıllık) sunulmaktadır.',
          ],
        },
        {
          h: 'İşleten',
          ul: SELLER_BLOCK_TR.map((s) => s.replace('Satıcı / Veri Sorumlusu', 'İşleten')),
        },
      ],
      en: [
        {
          h: 'What is GallopX?',
          p: [
            'GallopX Intelligence is a software platform providing statistical analysis, risk indicators and virtual probability simulation on multi-country horse racing programmes and related public data. Our goal is to make data-driven reading and probability literacy easier.',
          ],
        },
        {
          h: 'What we do not do',
          ul: [
            'We do not offer real betting, games of chance or gambling.',
            'We do not take deposits, place bets or pay winnings.',
            'We are not affiliated or partnered with TJK or any betting company.',
            'We do not promise guaranteed results.',
          ],
        },
        {
          h: 'Plans',
          p: ['Core features are free. Currently only the Standard plan (monthly/annual) is offered as a paid plan.'],
        },
        {
          h: 'Operator',
          ul: SELLER_BLOCK_EN.map((s) => s.replace('Seller / Data Controller', 'Operator')),
        },
      ],
    },
  },
  // ---------------------------------------------------------------- Contact
  {
    path: '/iletisim',
    label: { tr: 'İletişim', en: 'Contact' },
    title: { tr: 'İletişim | GallopX', en: 'Contact | GallopX' },
    description: {
      tr: 'GallopX iletişim bilgileri: destek, abonelik, iade ve KVKK başvuruları.',
      en: 'GallopX contact details: support, subscription, refunds and data protection requests.',
    },
    h1: { tr: 'İletişim', en: 'Contact' },
    sections: {
      tr: [
        { h: 'İletişim bilgileri', ul: [...SELLER_BLOCK_TR.map((s) => s.replace('Satıcı / Veri Sorumlusu', 'Ad Soyad')), `Genel sorular: ${INFO_EMAIL}`] },
        {
          h: 'Hangi konularda yazabilirsiniz?',
          ul: [
            'Hesap ve teknik destek,',
            'Abonelik, iptal ve iade talepleri (ödeme tarihi ve e-postanızı ekleyin),',
            SUPPORT_EMAIL ? 'KVKK kapsamındaki başvurular (adresimize yazılı olarak veya kayıtlı e-postanızdan),' : 'KVKK kapsamındaki başvurular (adresimize yazılı olarak),',
            'Hata bildirimi ve öneriler.',
          ],
          p: ['Taleplere genellikle birkaç iş günü içinde yanıt verilir; KVKK başvuruları en geç 30 gün içinde sonuçlandırılır.'],
        },
      ],
      en: [
        { h: 'Contact details', ul: [...SELLER_BLOCK_EN.map((s) => s.replace('Seller / Data Controller', 'Name')), `General enquiries: ${INFO_EMAIL}`] },
        {
          h: 'What can you contact us about?',
          ul: [
            'Account and technical support,',
            'Subscription, cancellation and refund requests (include payment date and e-mail),',
            SUPPORT_EMAIL ? 'Data protection (KVKK) requests (in writing to our address or from your registered e-mail),' : 'Data protection (KVKK) requests (in writing to our address),',
            'Bug reports and suggestions.',
          ],
          p: ['We usually reply within a few business days; KVKK requests are answered within 30 days at the latest.'],
        },
      ],
    },
  },
];

export function getLegalPageByPath(pathname: string): LegalPage | undefined {
  const normalized = (pathname || '/').replace(/\/+$/, '') || '/';
  return LEGAL_PAGES.find((p) => p.path === normalized);
}
