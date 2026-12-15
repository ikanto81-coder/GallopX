import { useState, useMemo, useEffect, useRef, useLayoutEffect } from "react";
import axios from "axios";
import { calculateRisk } from "./utils/riskCalculator";
import { clearScrollHolds } from "./lib/pin-scroll";
import { adminSignInEntry } from "./lib/admin-entry";
import { HorseList } from "./components/HorseList";
import { HorseProfileView } from "./components/HorseProfileView";
import { Sidebar } from "./components/Sidebar";
import { DashboardStats } from "./components/DashboardStats";
import { JockeyProfiles } from "./components/JockeyProfiles";
import { ApprenticeProfiles } from "./components/ApprenticeProfiles";
import { LiveRaceSimulation } from "./components/LiveRaceSimulation";
import { SystemAnalysis } from "./components/SystemAnalysis";
import { SettingsPanel } from "./components/SettingsPanel";
import { SubscriptionPanel } from "./components/SubscriptionPanel";
import { BettingTicketSimulation } from "./components/BettingTicket";
import { WelcomeScreen } from "./components/WelcomeScreen";
import { PremiumInsights } from "./components/PremiumInsights";
import { LandingPage } from "./components/LandingPage";
import { RaceBulletin } from "./components/RaceBulletin";
import { TrackAndWeatherLive } from "./components/TrackAndWeatherLive";
import { MyTickets } from "./components/MyTickets";
import { AdminDashboard } from "./components/AdminDashboard";
import {
  Loader2,
  Menu,
  Bell,
  MapPin,
  RadioTower,
  Trophy,
  Activity,
  ExternalLink,
  Layers,
  AlertTriangle,
  X,
  LogIn,
  LogOut,
} from "lucide-react";
import { AnimatePresence } from "motion/react";
import { Horse, Jockey, Race } from "./types";
import { useLanguage } from "./context/LanguageContext";
import { upperL } from "./lib/locale-case";
import { raceLabelL, conditionL, hippodromeL } from "./i18n/values";
import { useAuth } from "./context/AuthContext";
import { AuthModal } from "./components/AuthModal";
import { PremiumUpsellBanner } from "./components/PremiumUpsellBanner";
import { SimulationLegalNotice } from "./components/SimulationLegalNotice";
import { AdSlot } from "./components/AdSlot";
import { MVP_TURKEY_ONLY, DEFAULT_NEWS_COUNTRY } from "./lib/features";
import { SiteDisclaimer } from "./components/SiteDisclaimer";
import { tracksForCountry, FOREIGN_NOTE_TR, isForeignRace } from "./lib/track-list";

/** Retry transient gateway errors (502/503/504) and network failures with backoff. */
async function getWithRetry(url: string, attempts = 3) {
  let last: any;
  for (let i = 0; i < attempts; i++) {
    try {
      return await axios.get(url, { timeout: 30000 });
    } catch (e: any) {
      last = e;
      const st = e?.response?.status;
      if (st && ![502, 503, 504, 429].includes(st)) throw e;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 700 * 2 ** i));
    }
  }
  throw last;
}

export default function App() {
  const { t, language, L, tv } = useLanguage();
  const [showLandingPage, setShowLandingPage] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [activeTab, setActiveTab] = useState("dashboard");
  /** Scroll container of the tab content (desktop) — a newly opened tab always starts at the top. */
  const tabScrollRef = useRef<HTMLDivElement | null>(null);
  const firstTabRender = useRef(true);
  useLayoutEffect(() => {
    if (firstTabRender.current) { firstTabRender.current = false; return; }
    try { clearScrollHolds(); if (tabScrollRef.current) tabScrollRef.current.scrollTop = 0; window.scrollTo({ top: 0, left: 0 }); } catch { /* */ }
  }, [activeTab]);
  const [selectedHorseId, setSelectedHorseId] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const {
    user,
    isAdmin,
    isAuthenticated,
    displayEmail,
    loading: authLoading,
    authError,
    clearAuthError,
    subscriptionPlan,
    setSubscriptionPlan,
    logout,
  } = useAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  // After Google redirect failure, surface authError in AuthModal
  useEffect(() => {
    if (authError) setShowAuthModal(true);
  }, [authError]);
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [showPremiumUpsell, setShowPremiumUpsell] = useState(false);
  const pendingEnterAfterAuth = useRef(false);
  const wasAuthenticated = useRef(false);
  // Admin auto-enter: once per admin session (successful admin login or existing admin session on reload)
  const adminAutoEntered = useRef(false);

  const PREMIUM_UPSELL_KEY = "gx_premium_upsell_dismissed";

  const dismissPremiumUpsell = () => {
    setShowPremiumUpsell(false);
    try {
      sessionStorage.setItem(PREMIUM_UPSELL_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  const maybeShowPremiumUpsell = () => {
    try {
      if (sessionStorage.getItem(PREMIUM_UPSELL_KEY) === "1") return;
    } catch {
      /* ignore */
    }
    setShowPremiumUpsell(true);
  };

  const enterApp = (opts?: { welcome?: boolean; upsell?: boolean }) => {
    setShowAuthModal(false);
    setShowLandingPage(false);
    if (opts?.welcome !== false) setShowWelcome(true);
    if (opts?.upsell) maybeShowPremiumUpsell();
  };

  const handleEnterApp = () => {
    if (isAuthenticated) {
      enterApp({ welcome: true, upsell: subscriptionPlan === "free" && !isAdmin });
      return;
    }
    pendingEnterAfterAuth.current = true;
    setShowAuthModal(true);
  };

  const enterQueryHandled = useRef(false);
  useEffect(() => {
    if (enterQueryHandled.current || authLoading) return;
    try {
      if (!new URLSearchParams(window.location.search).has("enter")) return;
    } catch {
      return;
    }
    enterQueryHandled.current = true;
    handleEnterApp();
  }, [authLoading, isAuthenticated]);

  // API Data States
  const [apiHorses, setApiHorses] = useState<Horse[]>([]);
  const [recentResults, setRecentResults] = useState<unknown>([]);
  const [apiJockeys, setApiJockeys] = useState<Jockey[]>([]);
  const [apiTracks, setApiTracks] = useState<any[]>([]);
  const [apiNews, setApiNews] = useState<any[]>([]);
  const [newsLoaded, setNewsLoaded] = useState(false);
  const [newsCountry, setNewsCountry] = useState<string>("tr");
  const [apiRaces, setApiRaces] = useState<Race[]>([]);
  const [selectedRaceId, setSelectedRaceId] = useState<string | null>(null);
  const [isLoadingApi, setIsLoadingApi] = useState(true);
  const [isGeneratingHorses, setIsGeneratingHorses] = useState(false);
  const [liveApiConfigured, setLiveApiConfigured] = useState<boolean>(false);
  const [dataSource, setDataSource] = useState<'tjk-api' | 'tjk-html' | 'demo' | string>('demo');
  const [apiNewsError, setApiNewsError] = useState<string | null>(null);
  const [apiMetaWarning, setApiMetaWarning] = useState<string | null>(null);
  const [liveWeather, setLiveWeather] = useState<any>(null);
  const [systemErrors, setSystemErrors] = useState<any[]>([]);

  // Track location based on race selection (MVP #9: news always TR)
  useEffect(() => {
    setNewsCountry(DEFAULT_NEWS_COUNTRY);
    if (selectedRaceId) {
      const selectedRace = apiRaces.find((r) => r.id === selectedRaceId);
      if (selectedRace) {
        const track = apiTracks.find((t) => t.id === selectedRace.hippodromeId);
        if (track) {
          axios
            .get(`/api/weather/${track.id}`)
            .then((res) => {
              setLiveWeather(res.data);
            })
            .catch((err) => console.error("Weather load fail:", err));
        }
      }
    }
  }, [selectedRaceId, apiRaces, apiTracks]);

  // No AdSense/AdMob: every AdSlot renders an affiliate (product/service) link — see components/AdSlot.tsx.

  // Fetch contextual news
  useEffect(() => {
    async function loadNews() {
      setApiNewsError(null);
      setNewsLoaded(false);
      try {
        const newsRes = await axios.get(
          `/api/data/news?country=${newsCountry}`,
        );
        setApiNews(Array.isArray(newsRes.data) ? newsRes.data : []);
        setNewsLoaded(true);
      } catch (e: any) {
        console.error("Failed to load news", e);
        setApiNewsError(
          e.response?.data?.error ||
            "Gerçek haber servisi (RSS/API) engellendi veya 503 hatası.",
        );
        setApiNews([]);
        setNewsLoaded(true);
        setSystemErrors((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            time: new Date().toLocaleTimeString(),
            source: "News API",
            message:
              e.response?.data?.error ||
              "Gerçek haber servisi (RSS/API) engellendi veya 503 hatası.",
            status: e.response?.status || "Error",
          },
        ]);
      }
    }
    loadNews();
  }, [newsCountry]);

  const [notifications, setNotifications] = useState([
    {
      id: 1,
      title: "Veri Kaynağı",
      message:
        "Sistem başlatıldı. Yarış verisi TJK API, TJK site veya Demo kaynağından yüklenir.",
      time: "Just now",
      type: "analysis",
      read: false,
    },
  ]);

  // Premium AGF-drop alerts → in-app notification center (server decides eligibility).
  useEffect(() => {
    if (!user?.uid) return;
    let off = false;
    const load = async () => {
      try {
        const tok = await user.getIdToken();
        const r = await fetch("/api/alerts", { headers: { Authorization: `Bearer ${tok}` } });
        if (!r.ok || off) return;
        const j = await r.json();
        setNotifications((prev: any[]) => {
          const ids = new Set(prev.map((n) => n.id));
          const fresh = (j.alerts || []).filter((a: any) => !ids.has(a.id)).map((a: any) => ({
            id: a.id, title: a.kind === "scratched" ? `${a.horseName}: koşmaz` : t("alerts.title"), message: a.message,
            time: new Date(a.at).toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" }),
            type: "race", read: !!a.read,
          }));
          return fresh.length ? [...fresh, ...prev] : prev;
        });
      } catch { /* ignore */ }
    };
    load();
    const iv = setInterval(load, 3 * 60_000);
    return () => { off = true; clearInterval(iv); };
  }, [user?.uid, subscriptionPlan]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllAsRead = () => {
    setNotifications(notifications.map((n) => ({ ...n, read: true })));
  };

  const [targetDistance, setTargetDistance] = useState<number | "all">("all");
  const [targetTrackType, setTargetTrackType] = useState<
    "all" | "Çim" | "Kum" | "Sentetik"
  >("all");

  useEffect(() => {
    async function loadData() {
      try {
        const [horsesRes, jockeysRes, tracksRes, racesRes] = await Promise.all([
          getWithRetry("/api/data/horses"),
          getWithRetry("/api/data/jockeys"),
          getWithRetry("/api/data/tracks"),
          getWithRetry("/api/data/races"),
        ]);

        const hData = horsesRes.data.data;
        const hMeta = horsesRes.data.meta;

        setApiHorses(hData || []);
        setRecentResults((hMeta && hMeta.results) || []);
        setApiJockeys(jockeysRes.data.data || []);
        setApiTracks(tracksRes.data.data || []);
        const rData = racesRes.data.data || [];
        setApiRaces(rData);

        const rMeta = racesRes.data.meta;
        const source =
          (rMeta && rMeta.source) ||
          (hMeta && hMeta.source) ||
          'demo';
        setDataSource(source);
        setLiveApiConfigured(source !== 'demo');
        const warn = (rMeta && rMeta.warning) || (hMeta && hMeta.warning) || null;
        if (warn) {
          setApiMetaWarning(warn);
          setSystemErrors((prev) => [
            ...prev,
            {
              id: Date.now(),
              time: new Date().toLocaleTimeString(),
              source: source === 'tjk-html' ? 'TJK HTML' : source === 'tjk-api' ? 'TJK API' : 'Demo',
              message: warn,
              status: source === 'demo' ? 'Demo Fallback' : 'Info',
            },
          ]);
        }

        if (rData.length > 0) {
          const firstOpen = rData.find((r: any) => !r.locked) || rData[0];
          setSelectedRaceId(firstOpen.id);
        }
      } catch (e) {
        console.error("Error loading data", e);
      } finally {
        setIsLoadingApi(false);
      }
    }
    loadData();
    // Re-fetch when identity/plan changes: the server returns tier-limited data.
  }, [user?.uid, subscriptionPlan, isAdmin]);

  // MVP #9: bounce disabled international tabs
  useEffect(() => {
    if (
      MVP_TURKEY_ONLY &&
      (activeTab === "yearly-bulletin" || activeTab === "world-map")
    ) {
      setActiveTab("dashboard");
    }
  }, [activeTab]);

  const [currentHorses, setCurrentHorses] = useState<Horse[]>([]);
  const [statFilterModal, setStatFilterModal] = useState<
    "all" | "highRisk" | "trusted" | "surprise" | null
  >(null);
  const [countryFlow, setCountryFlow] = useState<{
    country: string;
    step: "hippodromes" | "races" | "horses";
    selectedHippodromeId?: string;
    selectedRaceFlowId?: string;
  } | null>(null);

  const filteredModalHorses = useMemo(() => {
    if (!statFilterModal || statFilterModal === "all") return currentHorses;
    return currentHorses.filter((horse) => {
      const riskAnalysis = calculateRisk(horse, "all", "all", t);
      if (riskAnalysis.noData) return false;
      if (statFilterModal === "highRisk") return riskAnalysis.riskScore > 75;
      if (statFilterModal === "trusted") return riskAnalysis.riskScore < 35;
      if (statFilterModal === "surprise")
        return riskAnalysis.rewardPotential > 75;
      return true;
    });
  }, [currentHorses, statFilterModal, t]);

  useEffect(() => {
    const f = (e: Event) => { const tab = (e as CustomEvent).detail; if (typeof tab === 'string') { setActiveTab(tab); try { window.scrollTo({ top: 0 }); } catch { /* */ } } };
    window.addEventListener('gx-nav', f); return () => window.removeEventListener('gx-nav', f);
  }, []);
  useEffect(() => {
    const f = (e: Event) => { const id = (e as CustomEvent).detail; if (typeof id === 'string' && id) setSelectedRaceId(id); };
    window.addEventListener('gx-select-race', f); return () => window.removeEventListener('gx-select-race', f);
  }, []);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDarkMode]);

  // Logged-out users must stay on landing (refresh / logout must not skip into app)
  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setShowLandingPage(true);
      setShowWelcome(false);
      setShowPremiumUpsell(false);
      wasAuthenticated.current = false;
      adminAutoEntered.current = false;
      return;
    }
    if (isAdmin && !adminAutoEntered.current) {
      adminAutoEntered.current = true;
      pendingEnterAfterAuth.current = false;
      wasAuthenticated.current = true;
      const entry = adminSignInEntry();
      enterApp({ welcome: entry.welcome, upsell: entry.upsell });
      // Admin lands in the app; the admin panel (a blocking modal) opens only from the sidebar button.
      setShowAuthModal(false);
      return;
    }
    // Auth completed while the auth modal was open (e.g. opened from landing
    // without ?enter=1): onSuccess sets the ref only after this effect ran,
    // so also treat an open modal as intent to enter the app.
    if (pendingEnterAfterAuth.current || showAuthModal) {
      pendingEnterAfterAuth.current = false;
      wasAuthenticated.current = true;
      enterApp({
        welcome: true,
        upsell: !isAdmin, // banner self-hides if plan is not free
      });
      return;
    }
    if (!wasAuthenticated.current) {
      wasAuthenticated.current = true;
    }
  }, [isAuthenticated, isAdmin, authLoading]);

  // Handle race horses: prefer daily-program horses; demo generator only as labeled fallback
  useEffect(() => {
    async function loadRaceHorses() {
      if (!selectedRaceId || apiRaces.length === 0) return;
      const race = apiRaces.find((r) => r.id === selectedRaceId);
      if (!race) return;
      if ((race as any).locked) {
        // Tier-locked on the server: no horse data, never generate demo horses.
        setCurrentHorses([]);
        return;
      }

      const programHorses = (race.horseIds || [])
        .map((id) => apiHorses.find((h) => h.id === id))
        .filter(Boolean) as Horse[];

      if (programHorses.length > 0) {
        setCurrentHorses(programHorses);
        return;
      }

      // No program horses for this race — only then use demo generator (labeled)
      const hippodrome = apiTracks.find((t) => t.id === race.hippodromeId);
      if (!hippodrome) {
        setCurrentHorses(apiHorses);
        return;
      }

      setIsGeneratingHorses(true);
      try {
        const response = await axios.post("/api/generate-race-horses", {
          raceId: race.id,
          hippodromeName: hippodrome.name,
          country: hippodrome.country,
          raceName: race.name,
          trackType: race.trackType,
        });
        if (response.data && response.data.horses) {
          setCurrentHorses(response.data.horses);
          if (response.data.source === 'demo' && dataSource !== 'demo') {
            // Keep primary bulletin source, but race card is demo-filled
            setApiMetaWarning(
              response.data.warning ||
                'Seçili koşu için program atı yok; demo kart gösteriliyor.',
            );
          }
        }
      } catch (err) {
        console.log(`[Info] Using static horses due to fetch error.`);
        setCurrentHorses(apiHorses);
      } finally {
        setIsGeneratingHorses(false);
      }
    }
    loadRaceHorses();
  }, [selectedRaceId, apiRaces, apiTracks, apiHorses, dataSource]);

  const currentJockeys = useMemo(() => {
    if (!currentHorses || currentHorses.length === 0) return apiJockeys;

    // Assign 1 to 3 apprentices based on the number of horses (apprentice news variation)
    const apprenticeCount = Math.max(
      1,
      Math.min(3, Math.floor(currentHorses.length / 3)),
    );

    return currentHorses
      .map((horse, index) => {
        const isApprentice = index >= currentHorses.length - apprenticeCount;
        const existingJockey = apiJockeys.find(
          (j) =>
            j.name === horse.jockey ||
            j.name.includes(horse.jockey.split(" ").pop() || ""),
        );

        let jockeyObj: Jockey;
        if (existingJockey) {
          jockeyObj = { ...existingJockey };
        } else {
          jockeyObj = {
            id: `j_mock_${horse.id}`,
            name: horse.jockey,
            experienceYears: 5 + (index % 10),
            totalRaces: 500 + index * 100,
            winRate: 10 + (index % 15),
            avatarUrl:
              index % 2 === 0
                ? "https://images.unsplash.com/photo-1544723795-3cj3a4f6cfc7?auto=format&fit=crop&q=80&w=150"
                : "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=150",
            recentHorses: [horse.name],
            trophies: [],
          } as Jockey;
        }

        // Unique jockeys
        return { ...jockeyObj, isApprentice };
      })
      .filter(
        (jockey, index, self) =>
          index ===
          self.findIndex((j) => j.name === jockey.name || j.id === jockey.id),
      );
  }, [currentHorses, apiJockeys]);

  const selectedRace = apiRaces.find((r) => r.id === selectedRaceId);
  const selectedHorse =
    currentHorses.find((h) => h.id === selectedHorseId) || null;

  const riskAnalysis = useMemo(() => {
    if (!selectedHorse) return null;
    return calculateRisk(selectedHorse, targetDistance, targetTrackType, t);
  }, [selectedHorse, targetDistance, targetTrackType, t]);

  const handleSelectHorse = (id: string) => {
    if (id === selectedHorseId) return;
    setIsAnalyzing(true);
    setSelectedHorseId(id);

    // Güven hissini artırmak ve "derin analiz yapılıyor" algısı yaratmak için sahte yükleme
    setTimeout(() => setIsAnalyzing(false), 800);
  };

  const handleSelectHorseByName = (name: string) => {
    const horse = apiHorses.find((h) => h.name === name);
    if (horse) {
      handleSelectHorse(horse.id);
    }
  };

  const authModal = (
    <AuthModal
      open={showAuthModal}
      onClose={() => {
        setShowAuthModal(false);
        clearAuthError();
        // Cancelling auth while logged out keeps them on landing
        if (!isAuthenticated) pendingEnterAfterAuth.current = false;
      }}
      onSuccess={() => {
        // onAuthStateChanged / admin login effect also handles enter; mark intent
        pendingEnterAfterAuth.current = true;
      }}
      initialMode="register"
    />
  );

  // Hard gate: no sidebar app without auth; landing is the public front door
  if ((!user && !isAdmin) || showLandingPage) {
    return (
      <>
        {authModal}
        <LandingPage onEnterApp={handleEnterApp} />
      </>
    );
  }

  return (
    <>
      {authModal}
      {showAdminDashboard && (
        <AdminDashboard
          onClose={() => setShowAdminDashboard(false)}
          onLogout={async () => {
            setShowAdminDashboard(false);
            await logout();
            setShowLandingPage(true);
            setShowWelcome(false);
            setShowPremiumUpsell(false);
            setShowAuthModal(true);
          }}
          systemErrors={systemErrors}
          onClearErrors={() => setSystemErrors([])}
        />
      )}
      <AnimatePresence mode="wait">
        {showWelcome && (
          <WelcomeScreen
            key="welcome"
            onComplete={() => setShowWelcome(false)}
          />
        )}
      </AnimatePresence>
      <div className="flex bg-[#F8FAFC] text-gray-900 font-sans selection:bg-indigo-100 selection:text-indigo-900 h-screen w-full overflow-hidden">
        <Sidebar
          isOpen={sidebarOpen}
          setIsOpen={setSidebarOpen}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          subscriptionPlan={subscriptionPlan}
          onBackToLanding={() => setShowLandingPage(true)}
          onOpenAdmin={() => setShowAdminDashboard(true)}
          isAdmin={isAdmin}
        />

        <div className="flex flex-col flex-1 min-w-0 h-full w-full relative">
          <header className="h-24 shrink-0 bg-white border-b border-gray-200 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-4 lg:px-8 z-20">
            <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
              <button
                onClick={() => setSidebarOpen(true)}
                aria-label={L("Menüyü aç", "Open menu")}
                data-testid="menu-open"
                className="p-2 -ml-2 shrink-0 rounded-lg text-gray-500 hover:bg-gray-100 lg:hidden"
              >
                <Menu size={20} />
              </button>
              <img src="/brand/gallopx-mark.svg" alt="GallopX" data-testid="header-logo" className="block h-7 w-[42px] min-w-[42px] sm:h-12 sm:w-auto sm:min-w-0 object-contain shrink-0" />
              <h1 className="hidden sm:flex shrink-0 flex-col leading-none">
                <span className="text-xl font-black tracking-tight text-gray-900">
                  Gallop<span className="text-blue-500">X</span>
                </span>
                <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest mt-0.5">
                  Intelligence
                </span>
              </h1>
              <div className="flex items-center gap-1 sm:gap-3 min-w-0 flex-1 max-w-xl bg-[#1E293B] border-2 border-slate-600 px-1.5 sm:px-4 py-2 sm:py-2.5 rounded-xl ml-0 sm:ml-4 text-white shadow-lg shadow-indigo-500/20">
                <Trophy size={20} className="hidden sm:block text-amber-400 shrink-0" />
                <select
                  value={selectedRaceId || ""}
                  onChange={(e) => {
                    setSelectedRaceId(e.target.value);
                    setSelectedHorseId(null);
                  }}
                  className="bg-transparent border-none text-xs sm:text-lg font-bold sm:font-black text-white focus:ring-0 cursor-pointer outline-none w-full min-w-0 truncate tracking-wide"
                >
                  {apiRaces.map((race) => (
                    <option key={race.id} value={race.id} className="bg-[#1E293B] text-white font-bold py-2 text-base">
                      {new Date(race.datetime).toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", 
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      - {raceLabelL(race.name, language)} (
                      {hippodromeL(apiTracks.find((t) => t.id === race.hippodromeId)?.name || "", language)})
                      {(race as any).locked ? " 🔒" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-4 relative shrink-0">
              <button
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full hover:bg-gray-50 dark:hover:bg-gray-800 transition relative"
                onClick={() => setShowNotifications(!showNotifications)}
              >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border border-white"></span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute top-full mt-2 right-0 w-80 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-gray-900 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-800 z-50 overflow-hidden transform origin-top-right transition-all">
                  <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                    <h3 className="font-bold text-gray-900 dark:text-white">
                      {t("app.notifications")}
                    </h3>
                    {unreadCount > 0 && (
                      <span className="text-xs font-medium text-indigo-600 bg-indigo-50 dark:bg-indigo-900 dark:text-indigo-400 px-2 py-1 rounded-md">
                        {unreadCount} {t("app.new")}
                      </span>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length > 0 ? (
                      notifications.map((notification) => (
                        <div
                          key={notification.id}
                          className={`p-4 border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition cursor-pointer ${!notification.read ? "bg-indigo-50/30 dark:bg-indigo-900/10" : ""}`}
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${notification.type === "race" ? "bg-amber-100 text-amber-600" : "bg-emerald-100 text-emerald-600"}`}
                            >
                              {notification.type === "race" ? (
                                <Trophy size={14} />
                              ) : (
                                <Activity size={14} />
                              )}
                            </div>
                            <div>
                              <p
                                className={`text-sm font-medium ${!notification.read ? "text-indigo-900 dark:text-indigo-100" : "text-gray-900 dark:text-gray-100"}`}
                              >
                                {notification.title}
                              </p>
                              <p className="text-xs text-gray-500 mt-1">
                                {notification.message}
                              </p>
                              <span className="text-xs text-gray-400 mt-2 block">
                                {notification.time}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-8 text-center text-gray-500 text-sm">
                        {t("app.noNotifications")}
                      </div>
                    )}
                  </div>
                  {notifications.length > 0 && (
                    <div className="p-3 text-center border-t border-gray-100 dark:border-gray-800">
                      <button
                        onClick={markAllAsRead}
                        disabled={unreadCount === 0}
                        className={`text-xs font-bold ${unreadCount > 0 ? "text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 cursor-pointer" : "text-gray-400 cursor-not-allowed"}`}
                      >
                        {t("app.markAllRead")}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="relative flex items-center gap-2">
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={async () => {
                      setShowUserMenu(false);
                      setShowAdminDashboard(false);
                      await logout();
                      setShowLandingPage(true);
                      setShowWelcome(false);
                      setShowPremiumUpsell(false);
                      // Land on public door so Google/Firebase login is available
                      setShowAuthModal(true);
                    }}
                    data-testid="header-logout"
                    className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-black transition-all shadow-sm whitespace-nowrap shrink-0"
                    aria-label={t("app.logout")}
                    title={t("app.logout")}
                  >
                    <LogOut size={14} className="sm:hidden" aria-hidden="true" />
                    <span className="hidden sm:inline">{t("app.logout")}</span>
                  </button>
                )}
                {isAuthenticated ? (
                  <button
                    onClick={() => setShowUserMenu(!showUserMenu)}
                    className="w-8 h-8 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 flex items-center justify-center text-white font-bold text-xs ring-2 ring-transparent focus:ring-indigo-300 transition-all"
                    title={displayEmail || undefined}
                  >
                    {upperL((displayEmail || (isAdmin ? "A" : "U")).slice(0, 2), language)}
                  </button>
                ) : (
                  <button
                    onClick={() => setShowAuthModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all"
                  >
                    <LogIn size={14} />
                    {t("auth.login")}
                  </button>
                )}

                {showUserMenu && isAuthenticated && (
                  <div className="absolute top-full mt-2 right-0 w-64 bg-white dark:bg-gray-900 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-800 z-50 overflow-hidden transform origin-top-right transition-all">
                    <div className="p-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/50">
                      <p className="font-bold text-gray-900 dark:text-white">
                        {isAdmin ? "Admin" : t("app.analystDemo")}
                      </p>
                      <p className="text-xs text-gray-500 font-medium truncate">
                        {displayEmail}
                      </p>
                      <div className="mt-3 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                          {subscriptionPlan === "premium"
                            ? t("app.premiumPlan")
                            : subscriptionPlan === "standard"
                              ? t("app.standardPlan")
                              : t("app.freePlan")}
                        </span>
                      </div>
                    </div>
                    <div className="p-2">
                      <button
                        onClick={() => {
                          setActiveTab("dashboard");
                          setShowUserMenu(false);
                        }}
                        className="w-full text-left px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg transition-colors"
                      >
                        {t("app.dashboard")}
                      </button>
                      <button
                        onClick={() => {
                          setActiveTab("settings");
                          setShowUserMenu(false);
                        }}
                        className="w-full text-left px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg transition-colors"
                      >
                        {t("app.settings")}
                      </button>
                      <button
                        onClick={() => {
                          setActiveTab("subscription");
                          setShowUserMenu(false);
                        }}
                        className="w-full text-left px-3 py-2 text-sm font-medium text-amber-600 dark:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition-colors flex items-center justify-between"
                      >
                        {t("app.subscription")}
                        {subscriptionPlan !== "premium" && (
                          <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded">
                            {t("app.upgrade")}
                          </span>
                        )}
                      </button>
                    </div>
                    <div className="p-2 border-t border-gray-100 dark:border-gray-800">
                      <button
                        onClick={async () => {
                          setShowUserMenu(false);
                          setShowAdminDashboard(false);
                          await logout();
                          setShowLandingPage(true);
                          setShowWelcome(false);
                          setShowPremiumUpsell(false);
                          setShowAuthModal(true);
                        }}
                        className="w-full text-left px-3 py-2.5 text-sm font-black text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors border border-red-200 dark:border-red-800"
                      >
                        {t("app.logout")}
                        {isAdmin ? " · Google ile devam" : ""}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Thin legal separator — app shell (not on landing) */}
          <SimulationLegalNotice variant="banner" />

          <PremiumUpsellBanner
            subscriptionPlan={subscriptionPlan}
            visible={showPremiumUpsell}
            onDismiss={dismissPremiumUpsell}
            onOpenSubscription={() => {
              dismissPremiumUpsell();
              setActiveTab("subscription");
            }}
          />

          <main className="flex-1 overflow-hidden relative">
            <div ref={tabScrollRef} data-testid="tab-scroll" className="h-full overflow-y-auto p-4 lg:p-8" style={{ overflowAnchor: 'none' }}>
              <div className="max-w-7xl mx-auto w-full">
                <AdSlot
                  subscriptionPlan={subscriptionPlan}
                  isAdmin={isAdmin}
                  variant="top"
                  className="mb-6"
                />
                {activeTab === "dashboard" && (
                  <>
                    {/* MVP #9: country switcher removed — Türkiye hipodrom seçici */}
                    <div className="mb-6 flex flex-wrap items-center gap-2 pb-2">
                      <button
                        onClick={() =>
                          setCountryFlow({ country: "Türkiye", step: "hippodromes" })
                        }
                        className="px-5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 shadow-sm text-sm font-bold text-indigo-700 hover:bg-indigo-100 transition-all shrink-0 flex items-center gap-2"
                      >
                        <MapPin size={16} />
                        {L("Türkiye Hipodromları", "Turkish Racecourses")}
                      </button>
                      {([["GB", "🇬🇧 Birleşik Krallık (YD)"], ["US", "🇺🇸 ABD (YD)"]] as const).map(([cc, lbl]) =>
                        tracksForCountry(apiTracks, cc).length > 0 ? (
                          <button key={cc} data-testid={`country-${cc}`} onClick={() => setCountryFlow({ country: cc, step: "hippodromes" })}
                            className="px-5 py-2.5 rounded-xl border border-sky-200 bg-sky-50 shadow-sm text-sm font-bold text-sky-700 hover:bg-sky-100 transition-all">
                            {lbl} <span className="ml-1 text-[10px] font-semibold text-sky-600">{FOREIGN_NOTE_TR}</span>
                          </button>
                        ) : null,
                      )}
                    </div>

                    <div className="mb-6 lg:mb-8">
                      <h2 className="text-2xl font-black text-gray-900 mb-1 tracking-tight">
                        {t("main.overview")}
                      </h2>
                      <p className="text-sm font-medium text-gray-500">
                        {t("main.overview.desc")}
                      </p>
                    </div>
                    <DashboardStats
                      horses={currentHorses}
                      onStatClick={setStatFilterModal}
                    />

                    <div className="mt-6 space-y-3">
                      <AdSlot
                        subscriptionPlan={subscriptionPlan}
                        isAdmin={isAdmin}
                        variant="inline"
                        onUpgrade={() => setActiveTab("subscription")}
                      />
                      {subscriptionPlan === "free" && !isAdmin && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("subscription")}
                          className="w-full text-left px-4 py-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 hover:bg-indigo-50 transition flex items-center justify-between gap-3"
                        >
                          <span className="text-sm font-bold text-indigo-800">
                            {t("premium.upsell.inline")}
                          </span>
                          <span className="text-xs font-black uppercase tracking-wider text-indigo-600 bg-white px-2.5 py-1 rounded-lg border border-indigo-100">
                            {t("app.upgrade")}
                          </span>
                        </button>
                      )}
                    </div>

                    {selectedRace && (
                      <div className="mt-8 mb-6 p-5 bg-gradient-to-r from-indigo-50 to-white border border-indigo-100 rounded-3xl flex flex-col md:flex-row gap-4 justify-between md:items-center shadow-sm">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="bg-indigo-600 text-white text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md">
                              {L("Seçili Koşu", "Selected Race")}
                            </span>
                            <h3 className="text-xl font-black text-indigo-900">
                              {raceLabelL(selectedRace.name, language)}
                            </h3>
                          </div>
                          <p className="text-sm text-indigo-700 font-medium flex items-center gap-2">
                            <span>
                              {new Date(
                                selectedRace.datetime,
                              ).toLocaleDateString(language === "tr" ? "tr-TR" : "en-GB", { timeZone: "Europe/Istanbul" })}{" "}
                              {new Date(
                                selectedRace.datetime,
                              ).toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", 
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                            <span className="w-1 h-1 rounded-full bg-indigo-300" />
                            <span>
                              {selectedRace.distance}m {tv(selectedRace.trackType)}
                            </span>
                            <span className="w-1 h-1 rounded-full bg-indigo-300" />
                            <span>
                              {L("İkramiye", "Prize")}: {selectedRace.prize.toLocaleString()} ₺
                            </span>
                          </p>
                        </div>
                        <div className="text-indigo-700 bg-white border border-indigo-100 px-4 py-2 rounded-xl text-sm font-bold shadow-sm self-start md:self-auto">
                          {L("Şart", "Conditions")}: {conditionL(selectedRace.condition, language)}
                        </div>
                      </div>
                    )}
                    {selectedRace && (
                      <PremiumInsights
                        raceId={selectedRace.id}
                        hippodromeId={selectedRace.hippodromeId}
                        country={(selectedRace as any).country || "TR"}
                        onOpenSubscription={() => setActiveTab("subscription")}
                      />
                    )}
                  </>
                )}

                {(activeTab === "profiles" || activeTab === "dashboard") && (
                  <div className="mt-8">
                    {activeTab === "profiles" && selectedHorseId ? (
                      <div
                        className="mb-8 relative border border-gray-200 rounded-3xl overflow-hidden shadow-sm bg-white"
                        style={{ height: "800px" }}
                      >
                        {isAnalyzing ? (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white z-10">
                            <Loader2 className="w-12 h-12 text-indigo-500 animate-spin mb-6" />
                            <p className="font-black text-gray-800 text-2xl tracking-tight">
                              {t("analysis.analyzing")}
                            </p>
                            <p className="text-[15px] font-medium text-gray-500 mt-2 max-w-sm text-center">
                              {t("analysis.analyzing.desc")}
                            </p>
                          </div>
                        ) : riskAnalysis && selectedHorse ? (
                          <div className="h-full w-full">
                            {(() => {
                              const currentIndex = currentHorses.findIndex(
                                (h) => h.id === selectedHorseId,
                              );
                              const nextHorseId =
                                currentIndex !== -1 &&
                                currentIndex < currentHorses.length - 1
                                  ? currentHorses[currentIndex + 1].id
                                  : null;
                              const prevHorseId =
                                currentIndex > 0
                                  ? currentHorses[currentIndex - 1].id
                                  : null;

                              return (
                                <HorseProfileView
                                  horse={selectedHorse}
                                  analysis={riskAnalysis}
                                  onBack={() => setSelectedHorseId(null)}
                                  onNext={
                                    nextHorseId
                                      ? () => handleSelectHorse(nextHorseId)
                                      : undefined
                                  }
                                  onPrev={
                                    prevHorseId
                                      ? () => handleSelectHorse(prevHorseId)
                                      : undefined
                                  }
                                />
                              );
                            })()}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                          <div>
                            <h3 className="text-xl font-bold text-gray-800">
                              {activeTab === "profiles"
                                ? t("main.profiles.title")
                                : t("main.dashboard.title")}
                            </h3>
                            <p className="text-xs text-gray-500 font-medium mt-1">
                              {t("main.sort.desc")}
                            </p>
                          </div>
                          <div className="grid grid-cols-2 w-full sm:w-auto sm:flex items-center bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                            <select
                              value={targetTrackType}
                              onChange={(e) =>
                                setTargetTrackType(e.target.value as any)
                              }
                              className="min-w-0 w-full truncate bg-transparent border-0 text-sm font-bold text-indigo-700 py-2.5 pl-3 sm:pl-4 pr-7 sm:pr-8 focus:ring-0 cursor-pointer border-r border-gray-100 outline-none hover:bg-gray-50 transition-colors"
                            >
                              <option value="all">{t("main.track.all")}</option>
                              <option value="Çim">
                                {t("main.track.turf")}
                              </option>
                              <option value="Kum">
                                {t("main.track.dirt")}
                              </option>
                              <option value="Sentetik">
                                {t("main.track.synthetic")}
                              </option>
                            </select>
                            <select
                              value={targetDistance}
                              onChange={(e) =>
                                setTargetDistance(
                                  e.target.value === "all"
                                    ? "all"
                                    : Number(e.target.value),
                                )
                              }
                              className="min-w-0 w-full truncate bg-transparent border-0 text-sm font-bold text-indigo-700 py-2.5 pl-3 sm:pl-4 pr-7 sm:pr-8 focus:ring-0 cursor-pointer outline-none hover:bg-gray-50 transition-colors"
                            >
                              <option value="all">
                                {t("main.distance.all")}
                              </option>
                              <option value={1000}>1000m</option>
                              <option value={1200}>1200m</option>
                              <option value={1300}>1300m</option>
                              <option value={1400}>1400m</option>
                              <option value={1500}>1500m</option>
                              <option value={1600}>1600m</option>
                              <option value={1900}>1900m</option>
                              <option value={2000}>2000m</option>
                              <option value={2100}>2100m</option>
                              <option value={2200}>2200m</option>
                              <option value={2400}>2400m</option>
                            </select>
                          </div>
                        </div>
                        {isGeneratingHorses ? (
                          <div className="flex flex-col items-center justify-center p-20 text-center bg-white rounded-3xl border border-gray-200">
                            <Activity className="w-12 h-12 text-indigo-500 mb-4 animate-bounce" />
                            <h3 className="text-xl font-black text-gray-900 mb-2">
                              {L("Yarış verisi yükleniyor...", "Loading race data...")}
                            </h3>
                            <p className="text-gray-500 max-w-md">
                              {L("Aktif koşu için safkan profilleri, jokey değişiklikleri ve geçmiş koşu verileri sunucudan alınıyor. Lütfen bekleyin.", "Thoroughbred profiles, jockey changes and past race data for the active race are being fetched from the server. Please wait.")}
                            </p>
                          </div>
                        ) : (
                          <HorseList
                            horses={currentHorses}
                            targetDistance={targetDistance}
                            targetTrackType={targetTrackType}
                            selectedId={selectedHorseId}
                            onSelect={handleSelectHorse}
                            limit={activeTab === "dashboard" ? 2 : undefined}
                          />
                        )}
                      </>
                    )}

                    {(activeTab === "dashboard" || activeTab === "profiles") &&
                      !selectedHorseId && (
                        <div className="mt-12 flex flex-col gap-8 mb-12">
                          <JockeyProfiles
                            jockeys={currentJockeys}
                            onNavigateToHorseName={handleSelectHorseByName}
                            limit={activeTab === "dashboard" ? 3 : undefined}
                            dataSource={dataSource}
                          />
                          <ApprenticeProfiles
                            jockeys={currentJockeys}
                            horses={currentHorses}
                            onNavigateToHorse={handleSelectHorse}
                            limit={activeTab === "dashboard" ? 1 : undefined}
                            dataSource={dataSource}
                          />
                          {activeTab === "dashboard" && (
                            <div className="flex flex-col sm:flex-row justify-center gap-4 mt-6 flex-wrap">
                              <button
                                onClick={() => setActiveTab("program")}
                                className="bg-emerald-600 text-white hover:bg-emerald-700 px-8 py-4 rounded-2xl font-black text-lg transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 group w-full sm:w-auto"
                              >
                                <Layers size={20} />
                                {L("Yarış Bülteni (Program)", "Race Bulletin (Program)")}
                              </button>
                              <button
                                onClick={() => setActiveTab("profiles")}
                                className="bg-white text-indigo-700 border-2 border-indigo-200 hover:border-indigo-400 hover:bg-indigo-50 px-8 py-4 rounded-2xl font-black text-lg transition-all shadow-sm hover:shadow flex items-center justify-center gap-2 group w-full sm:w-auto"
                              >
                                {L("At, Jokey ve Apranti Profilleri", "Horse, Jockey and Apprentice Profiles")}
                                <ExternalLink
                                  size={20}
                                  className="group-hover:translate-x-1 transition-transform"
                                />
                              </button>
                              <button
                                onClick={() => setActiveTab("analysis")}
                                className="bg-indigo-600 text-white hover:bg-indigo-700 px-8 py-4 rounded-2xl font-black text-lg transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 group w-full sm:w-auto"
                              >
                                {L("Sistem Analizine Git", "Go to System Analysis")}
                                <ExternalLink
                                  size={20}
                                  className="group-hover:translate-x-1 transition-transform"
                                />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                  </div>
                )}

                {activeTab === "live" && (
                  <div className="flex flex-col gap-8 h-full">
                    <div>
                      <h2 className="text-2xl font-black text-gray-900 mb-1 tracking-tight">
                        {t("live.title")}
                      </h2>
                      <p className="text-sm font-medium text-gray-500">
                        {t("live.desc")}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
                      <div className="xl:col-span-2">
                        <div className="flex flex-col gap-8">
                          <LiveRaceSimulation
                            recentResults={recentResults}
                            horses={currentHorses}
                            jockeys={currentJockeys}
                            onNavigateToHorse={handleSelectHorse}
                            selectedRace={selectedRace}
                            liveWeather={liveWeather}
                          />
                        </div>
                      </div>
                      <div className="xl:col-span-1 flex flex-col gap-4">
                        <div className="bg-white rounded-3xl border border-gray-200 p-6 shadow-sm flex flex-col h-full max-h-[800px]">
                          <h3 className="font-black text-gray-900 mb-2 flex items-center gap-2">
                            <RadioTower
                              size={18}
                              className="text-rose-500 animate-pulse"
                            />
                            {t("live.news")}
                          </h3>
                          <p className="text-sm text-gray-500 mb-4 font-medium">
                            {t("live.news.desc")}
                          </p>

                          <div className="flex flex-col gap-3 overflow-y-auto pr-2">
                            {apiNews.length > 0 ? (
                              apiNews.map((newsItem, idx) => (
                                <div
                                  key={newsItem.id}
                                  className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex gap-3"
                                >
                                  <span
                                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${idx === 0 ? "bg-emerald-500 animate-pulse" : "bg-gray-400 opacity-70"}`}
                                  ></span>
                                  <div>
                                    <p className="text-sm font-bold text-gray-800 line-clamp-2">
                                      {newsItem.title}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                                      {newsItem.content}
                                    </p>
                                    {newsItem.link && (
                                      <a
                                        href={newsItem.link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[10px] items-center flex gap-1 font-bold text-emerald-600 hover:text-emerald-700 mt-2"
                                      >
                                        Habere Git <ExternalLink size={10} />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 text-center">
                                <p className="text-xs text-gray-400">
                                  {newsLoaded
                                    ? L("Şu anda gösterilecek güncel haber yok.", "There is no current news to show right now.")
                                    : L("Haberler yükleniyor...", "Loading news...")}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* MVP #9: YearlyBulletin + HippodromeMap (world) hidden — ENABLE_INTERNATIONAL to restore */}

                {activeTab === "program" && (
                  <div className="flex flex-col gap-6 h-full">
                    {selectedRace && (
                      <TrackAndWeatherLive
                        hippodromeId={selectedRace.hippodromeId}
                        hippodromeName={
                          apiTracks.find(
                            (t) => t.id === selectedRace.hippodromeId,
                          )?.name || "Hipodrom"
                        }
                        country={
                          MVP_TURKEY_ONLY
                            ? "Türkiye"
                            : apiTracks.find(
                                (t) => t.id === selectedRace.hippodromeId,
                              )?.country || "Türkiye"
                        }
                        lat={
                          apiTracks.find(
                            (t) => t.id === selectedRace.hippodromeId,
                          )?.lat
                        }
                        lng={
                          apiTracks.find(
                            (t) => t.id === selectedRace.hippodromeId,
                          )?.lng
                        }
                      />
                    )}

                    <div className="empty:hidden mb-6">
                      <AdSlot
                        subscriptionPlan={subscriptionPlan}
                        isAdmin={isAdmin}
                        variant="inline"
                        onUpgrade={() => setActiveTab("subscription")}
                      />
                    </div>

                    {selectedRace && (selectedRace as any).country && (selectedRace as any).country !== "TR" && (
                      <div data-testid="foreign-race-note" className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sky-900 text-sm">
                        {t("premium.foreign.note")}
                      </div>
                    )}
                    {(selectedRace as any)?.locked && (
                      <div data-testid="race-locked" className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-900">
                        <h3 className="font-black text-lg">🔒 {L("Bu koşunun detayları kilitli", "The details of this race are locked")}</h3>
                        <p className="text-sm mt-1">
                          {raceLabelL(selectedRace?.name || "", language)} · {selectedRace?.distance}m {tv(selectedRace?.trackType)} ·{" "}
                          {(selectedRace as any).horseCount ?? 0} {L("at", "horses")}
                        </p>
                        <p className="text-sm mt-2">
                          {L("Ücretsiz planda her hipodromun günün ilk koşusu tam detaylıdır. Diğer koşuların at listesi, AGF, jokey/kilo ve analizleri Standart veya Premium üyelikte açılır.", "On the free plan the first race of the day at each racecourse is fully detailed. The horse list, AGF, jockey/weight and analyses of the other races open with a Standard or Premium membership.")}
                        </p>
                        <button
                          onClick={() => setActiveTab("subscription")}
                          className="mt-3 px-4 py-2 rounded-xl bg-amber-600 text-white font-bold text-sm"
                        >
                          {L("Paketleri gör", "See plans")}
                        </button>
                      </div>
                    )}

                    <RaceBulletin
                      horses={currentHorses}
                      jockeys={currentJockeys}
                      selectedRace={selectedRace || null}
                      dataSource={dataSource}
                      sourceWarning={apiMetaWarning}
                      onNavigateToHorse={(id) => {
                        setSelectedHorseId(id);
                        setActiveTab("profiles");
                      }}
                    />
                  </div>
                )}

                {activeTab === "analysis" && (
                  <div className="flex flex-col gap-6 h-full">
                    <div>
                      <h2 className="text-2xl font-black text-gray-900 mb-1 tracking-tight">
                        {t("analysis.title")}
                      </h2>
                      <p className="text-sm font-medium text-gray-500">
                        {t("analysis.desc")}
                      </p>
                    </div>
                    <SystemAnalysis
                      horses={currentHorses}
                      jockeys={currentJockeys}
                      selectedRace={selectedRace || null}
                      onNavigateToHorse={handleSelectHorse}
                    />
                  </div>
                )}

                {activeTab === "settings" && (
                  <SettingsPanel
                    isDarkMode={isDarkMode}
                    onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
                    subscriptionPlan={subscriptionPlan}
                    isAdmin={isAdmin}
                  />
                )}

                {activeTab === "subscription" && (
                  <SubscriptionPanel
                    currentPlan={subscriptionPlan}
                    onSelectPlan={setSubscriptionPlan}
                    onNeedLogin={() => setShowAuthModal(true)}
                  />
                )}

                {activeTab === "tickets" && (
                  <div className="flex flex-col gap-8">
                    <BettingTicketSimulation
                      recentResults={recentResults}
                      jockeys={currentJockeys}
                      selectedRace={apiRaces.find((r) => r.id === selectedRaceId) || null}
                      horses={currentHorses}
                      races={apiRaces}
                      allHorses={apiHorses}
                      liveWeather={liveWeather}
                    />
                    <MyTickets races={apiRaces} horses={apiHorses} />
                  </div>
                )}


                {activeTab !== "dashboard" &&
                  activeTab !== "profiles" &&
                  activeTab !== "live" &&
                  activeTab !== "analysis" &&
                  activeTab !== "settings" &&
                  activeTab !== "subscription" &&
                  activeTab !== "tickets" &&
                  activeTab !== "program" && (
                    <div className="flex items-center justify-center h-64 bg-white rounded-2xl border border-gray-200 mt-6 shadow-sm">
                      <div className="text-center">
                        <h3 className="text-lg font-bold text-gray-800 mb-1">
                          {t("comingSoon.title")}
                        </h3>
                        <p className="text-sm text-gray-500 font-medium">
                          {t("comingSoon.desc")}
                        </p>
                      </div>
                    </div>
                  )}

                {statFilterModal && (
                  <div className="fixed inset-0 z-[100] bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-4xl bg-white dark:bg-gray-900 rounded-[32px] overflow-hidden shadow-2xl relative max-h-[90vh] flex flex-col">
                      <div className="p-6 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/50">
                        <div>
                          <h3 className="text-xl font-black text-gray-900 dark:text-white">
                            {statFilterModal === "all"
                              ? t("stats.totalHorses")
                              : statFilterModal === "highRisk"
                                ? t("stats.highRisk")
                                : statFilterModal === "trusted"
                                  ? t("stats.trusted")
                                  : t("stats.surprise")}{" "}
                            {L("Profilleri", "Profiles")}
                          </h3>
                          <p className="text-sm font-medium text-gray-500 mt-1">
                            {L("Bu kritere uyan atlar listeleniyor.", "Horses matching this criterion are listed.")}
                          </p>
                        </div>
                        <button
                          onClick={() => setStatFilterModal(null)}
                          className="w-10 h-10 rounded-full flex items-center justify-center bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-red-500 hover:border-red-200 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                        >
                          <X size={20} />
                        </button>
                      </div>
                      <div className="p-6 overflow-y-auto">
                        <HorseList
                          horses={filteredModalHorses}
                          targetDistance="all"
                          targetTrackType="all"
                          onSelect={(id) => {
                            setSelectedHorseId(id);
                            setStatFilterModal(null);
                            setActiveTab("profiles");
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {countryFlow && (
                  <div className="fixed inset-0 z-[100] bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-4xl bg-white dark:bg-gray-900 rounded-[32px] overflow-hidden shadow-2xl relative max-h-[90vh] flex flex-col">
                      <div className="p-6 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/50">
                        <div>
                          <h3 className="text-xl font-black text-gray-900 dark:text-white">
                            {countryFlow.country} -{" "}
                            {countryFlow.step === "hippodromes"
                              ? L("Hipodromlar", "Racecourses")
                              : countryFlow.step === "races"
                                ? L("Yarış Takvimi", "Race Calendar")
                                : L("Koşan Atlar", "Runners")}
                          </h3>
                          <p className="text-sm font-medium text-gray-500 mt-1">
                            {countryFlow.step === "hippodromes"
                              ? L("Lütfen yarışların listesini görmek için bir hipodrom seçin.", "Please choose a racecourse to see its races.")
                              : countryFlow.step === "races"
                                ? L("Atları, koşanları ve istatistikleri görmek için bir yarış seçin.", "Choose a race to see the horses, runners and statistics.")
                                : L("Yarşı simüle etmek veya tekli at analizini görmek için seçim yapın.", "Choose to simulate the race or see a single-horse analysis.")}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          {countryFlow.step !== "hippodromes" && (
                            <button
                              onClick={() =>
                                setCountryFlow({
                                  ...countryFlow,
                                  step:
                                    countryFlow.step === "races"
                                      ? "hippodromes"
                                      : "races",
                                })
                              }
                              className="px-4 py-2 rounded-xl flex items-center justify-center bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 hover:bg-gray-50 transition-colors text-sm font-bold"
                            >
                              Geri
                            </button>
                          )}
                          <button
                            onClick={() => setCountryFlow(null)}
                            className="w-10 h-10 rounded-full flex items-center justify-center bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition-colors"
                          >
                            <X size={20} />
                          </button>
                        </div>
                      </div>

                      <div className="p-6 overflow-y-auto">
                        {countryFlow.step === "hippodromes" && (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {tracksForCountry(apiTracks, countryFlow.country)
                              .map((track) => (
                                <button
                                  key={track.id}
                                  onClick={() =>
                                    setCountryFlow({
                                      ...countryFlow,
                                      step: "races",
                                      selectedHippodromeId: track.id,
                                    })
                                  }
                                  className="p-5 sm:p-6 rounded-2xl border-2 border-gray-200 bg-white hover:border-indigo-400 hover:shadow-xl hover:-translate-y-1 transition-all text-left group"
                                >
                                  <h4 className="text-xl sm:text-2xl font-black text-gray-900 group-hover:text-indigo-600 transition-colors tracking-tight">
                                    {track.name}
                                  </h4>
                                  <p className="text-base font-bold text-gray-500 mt-2 uppercase tracking-widest">
                                    {track.city}
                                  </p>
                                  {track.foreign && (
                                    <p data-testid="track-foreign" className="mt-2 text-xs font-bold text-sky-700">
                                      {track.countryCode === "GB" ? "🇬🇧 GB" : track.countryCode === "US" ? "🇺🇸 US" : track.countryCode} · {FOREIGN_NOTE_TR}
                                    </p>
                                  )}
                                </button>
                              ))}
                            {tracksForCountry(apiTracks, countryFlow.country).length === 0 && (
                              <div className="col-span-full py-12 text-center text-gray-500">
                                {L("Bu ülkede şu an sisteme kayıtlı aktif hipodrom bulunamadı.", "No active racecourse is registered for this country right now.")}
                              </div>
                            )}
                          </div>
                        )}

                        {countryFlow.step === "races" && (
                          <div className="flex flex-col gap-3">
                            {apiRaces
                              .filter(
                                (r) =>
                                  r.hippodromeId ===
                                  countryFlow.selectedHippodromeId,
                              )
                              .map((race) => (
                                <button
                                  key={race.id}
                                  onClick={() => {
                                    // Update global race selection immediately
                                    setSelectedRaceId(race.id);
                                    // Move flow to horses view
                                    setCountryFlow({
                                      ...countryFlow,
                                      step: "horses",
                                      selectedRaceFlowId: race.id,
                                    });
                                  }}
                                  className="w-full text-left p-4 rounded-2xl border border-gray-200 bg-white hover:border-indigo-300 hover:shadow-md transition-all flex justify-between items-center"
                                >
                                  <div>
                                    <h4 className="font-bold text-lg text-gray-900">
                                      {raceLabelL(race.name, language)}
                                    </h4>
                                    <div className="flex items-center gap-3 text-sm text-gray-500 mt-1">
                                      <span>
                                        {new Date(
                                          race.datetime,
                                        ).toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", 
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })}
                                      </span>
                                      <span className="w-1 h-1 rounded-full bg-gray-300"></span>
                                      <span>
                                        {race.distance}m {tv(race.trackType)}
                                      </span>
                                      <span className="w-1 h-1 rounded-full bg-gray-300"></span>
                                      <span>{conditionL(race.condition, language)}</span>
                                      {isForeignRace(race as any) && (<><span className="w-1 h-1 rounded-full bg-gray-300"></span><span data-testid="race-foreign" className="text-sky-700 font-bold">{(race as any).country} · {FOREIGN_NOTE_TR}</span></>)}
                                    </div>
                                  </div>
                                  <div className="bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg text-sm font-bold">
                                    {L("Atları Gör", "See horses")}
                                  </div>
                                </button>
                              ))}
                            {apiRaces.filter(
                              (r) =>
                                r.hippodromeId ===
                                countryFlow.selectedHippodromeId,
                            ).length === 0 && (
                              <div className="text-center py-12 text-gray-500">
                                {L("Bu hipodromda bugün yarış bulunmuyor.", "There are no races at this racecourse today.")}
                              </div>
                            )}
                          </div>
                        )}

                        {countryFlow.step === "horses" && (
                          <div className="flex flex-col gap-6">
                            <div className="bg-indigo-50 rounded-2xl p-4 border border-indigo-100 flex flex-col md:flex-row justify-between items-center gap-4">
                              <div>
                                <h4 className="font-bold text-indigo-900">
                                  {L("Yarış Seçildi", "Race selected")}
                                </h4>
                                <p className="text-sm text-indigo-700">
                                  {L("Seçtiğiniz yarış global olarak aktif. İsterseniz bu yarış için otomatik simülasyon başlatabilirsiniz.", "The race you chose is now active everywhere. You can start an automatic simulation for this race.")}
                                </p>
                              </div>
                              <div className="flex gap-2 w-full md:w-auto">
                                <button
                                  onClick={() => {
                                    setCountryFlow(null);
                                    setActiveTab("live");
                                  }}
                                  className="flex-1 md:flex-none whitespace-nowrap bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold shadow-sm hover:bg-indigo-700 transition"
                                >
                                  {L("Kuponu Simüle Et", "Simulate Coupon")}
                                </button>
                                <button
                                  onClick={() => {
                                    setCountryFlow(null);
                                    setActiveTab("analysis");
                                  }}
                                  className="flex-1 md:flex-none whitespace-nowrap bg-white text-indigo-600 border border-indigo-200 px-4 py-2 rounded-xl font-bold shadow-sm hover:bg-indigo-50 transition"
                                >
                                  {L("Geniş Analiz", "Full Analysis")}
                                </button>
                              </div>
                            </div>

                            <div>
                              <h4 className="font-black text-gray-900 mb-4 px-1">
                                {L("Koşacak Atlar", "Runners")}
                              </h4>
                              {isGeneratingHorses ? (
                                <div className="py-20 flex flex-col items-center justify-center text-center">
                                  <Activity className="w-12 h-12 text-indigo-500 mb-4 animate-bounce" />
                                  <p className="font-bold text-gray-700">
                                    {L("At listesi oluşturuluyor...", "Building the horse list...")}
                                  </p>
                                </div>
                              ) : (
                                <HorseList
                                  horses={currentHorses}
                                  targetDistance="all"
                                  targetTrackType="all"
                                  onSelect={(id) => {
                                    setSelectedHorseId(id);
                                    setCountryFlow(null);
                                    setActiveTab("profiles");
                                  }}
                                />
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
                <AdSlot
                  subscriptionPlan={subscriptionPlan}
                  isAdmin={isAdmin}
                  variant="bottom"
                  className="mt-8"
                />
                <SiteDisclaimer className="mt-8 pb-4" dark={false} />
              </div>
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
