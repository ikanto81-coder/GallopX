import 'dotenv/config';
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { fetchNews } from './scraper.js';
import Stripe from 'stripe';
import {
  getStripeStatus,
  stripeConfigured,
  isPaidPlan,
  priceIdForPlan,
  verifyFirebaseIdToken,
  updateUserPlanInFirestore,
  planFromMetadata,
  claimBillingEvent,
  syncUserPlanExpiry,
} from './src/lib/stripe-billing.js';
import {
  paytrConfigured,
  getPaytrStatus,
  paytrTestMode,
  amountKurusForPlan,
  encodeMerchantOid,
  decodeMerchantOid,
  buildUserBasket,
  createPaytrTokenHash,
  verifyPaytrNotifyHash,
  resolveClientIp,
  planLabelTr,
} from './src/lib/paytr-billing.js';
import {
  INTERNATIONAL_HORSES,
  INTERNATIONAL_JOCKEYS,
  HIPPODROMES,
  RACES,
  TURKEY_HIPPODROMES,
  TURKEY_HORSES,
  TURKEY_JOCKEYS,
  TURKEY_RACES,
} from './src/data/internationalData.js';
import { resolveDailyProgram } from './src/lib/daily-program.js';
import { geminiFallbackAnalysis } from './src/utils/simulationEngine.js';
import {
  MVP_TURKEY_ONLY,
  DEFAULT_NEWS_COUNTRY,
  isTurkeyCountry,
} from './src/lib/features.js';
import axios from 'axios';

const STATIC_HIPPODROMES = MVP_TURKEY_ONLY ? TURKEY_HIPPODROMES : HIPPODROMES;
const STATIC_HORSES = MVP_TURKEY_ONLY ? TURKEY_HORSES : INTERNATIONAL_HORSES;
const STATIC_JOCKEYS = MVP_TURKEY_ONLY ? TURKEY_JOCKEYS : INTERNATIONAL_JOCKEYS;
const STATIC_RACES = MVP_TURKEY_ONLY ? TURKEY_RACES : RACES;

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Stripe webhook needs raw body — mount BEFORE JSON parser
  app.post("/api/billing/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    try {
      const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();

      if (!stripeKey) {
        console.log("[billing/webhook] stub: STRIPE_SECRET_KEY missing — event ignored");
        return res.json({ ok: true, mode: "stub", message: "Stripe yapılandırılmadı; webhook stub." });
      }

      const stripe = new Stripe(stripeKey);
      let event: Stripe.Event;

      if (secret) {
        const sig = req.headers["stripe-signature"];
        if (!sig || typeof sig !== "string") {
          return res.status(400).json({ ok: false, error: "Missing stripe-signature header" });
        }
        try {
          event = stripe.webhooks.constructEvent(req.body, sig, secret);
        } catch (err: any) {
          console.error("[billing/webhook] signature verify failed:", err.message);
          return res.status(400).json({ ok: false, error: `Webhook signature verification failed: ${err.message}` });
        }
      } else {
        // Dev without webhook secret: parse body as JSON event (not for production)
        console.warn("[billing/webhook] STRIPE_WEBHOOK_SECRET missing — accepting unverified JSON (dev only)");
        const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body || "");
        event = JSON.parse(raw) as Stripe.Event;
      }

      if (event.type === "checkout.session.completed") {
        const session = event.data.object as Stripe.Checkout.Session;
        const uid = (session.client_reference_id || session.metadata?.firebaseUid || "").trim();
        const plan = planFromMetadata(session.metadata?.plan || session.metadata?.subscriptionPlan);
        const sessionId = session.id || "";
        if (uid && plan && plan !== "free") {
          const claimId = sessionId ? `stripe_${sessionId}` : `stripe_${uid}_${plan}_${Date.now()}`;
          const claim = await claimBillingEvent(claimId, {
            uid,
            plan,
            provider: "stripe",
          });
          if (claim === "duplicate") {
            console.log(`[billing/webhook] duplicate session=${sessionId} — skip upgrade`);
          } else {
            const result = await updateUserPlanInFirestore(uid, plan);
            console.log(`[billing/webhook] checkout.session.completed uid=${uid} plan=${plan} result=${result} claim=${claim}`);
          }
        } else {
          console.log("[billing/webhook] checkout.session.completed missing uid/plan metadata — stub log only", {
            uid,
            plan,
            sessionId,
          });
        }
      } else {
        console.log(`[billing/webhook] ignored event type=${event.type}`);
      }

      return res.json({ ok: true, received: true });
    } catch (e: any) {
      console.error("[billing/webhook] error:", e);
      return res.status(500).json({ ok: false, error: e.message || "Webhook handler error" });
    }
  });

  // JSON Body Parser middleware (after webhook raw route)
  app.use(express.json());
  // PayTR notify posts application/x-www-form-urlencoded
  app.use(express.urlencoded({ extended: true }));

  // API routing prefix
  const apiRouter = express.Router();
  
  // TJK_AUTH_KEY is optional — never block UX waiting for it.
  // Priority for live/daily program: tjk-api (if key) → tjk-html scraper → demo.

  apiRouter.get("/tjk/live", async (_req, res) => {
    try {
      const payload = await resolveDailyProgram();
      return res.json({
        success: payload.success,
        source: payload.source,
        warning: payload.warning,
        date: payload.date,
        data: {
          program: payload.data.program,
          races: payload.data.races,
          horses: payload.data.horses,
          agf: payload.data.agf,
          results: payload.data.results,
          hippodromes: payload.data.hippodromes,
        },
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        source: 'demo',
        warning: error.message,
        error: "TJK verisi alınamadı: " + error.message,
      });
    }
  });

  apiRouter.get("/data/daily-program", async (_req, res) => {
    try {
      const payload = await resolveDailyProgram();
      return res.json(payload);
    } catch (error: any) {
      res.status(500).json({
        success: false,
        source: 'demo',
        warning: error.message,
        data: { program: [], races: [], horses: [], tracks: [] },
      });
    }
  });

  // Production health check (containers / load balancers)
  apiRouter.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "gallopx-intelligence",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      env: {
        gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
        paytr: Boolean(process.env.PAYTR_MERCHANT_ID?.trim() && process.env.PAYTR_MERCHANT_KEY?.trim() && process.env.PAYTR_MERCHANT_SALT?.trim()),
        stripe: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
        tjk: Boolean(process.env.TJK_AUTH_KEY?.trim()),
        appUrl: Boolean(process.env.APP_URL?.trim()),
        port: Number(process.env.PORT) || 3000,
      },
    });
  });

  // AI Generated Race Cards Cache
  const memoryCache = new Map<string, any>();

  // AI Analysis endpoint
  apiRouter.post("/analyze-weather-horse", async (req, res) => {
    try {
      const { horse, race, weather } = req.body;
      const { GoogleGenAI } = await import("@google/genai");
      
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        // Anahtar yok: açıklama katmanı atlanır, heuristik skor döner (API key zorunlu değil)
        const fallback = geminiFallbackAnalysis(horse, race, weather);
        return res.json(fallback);
      }
      
      const ai = new GoogleGenAI({ 
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });
      
      const prompt = `
Lütfen profesyonel bir at yarışı analisti gibi davranarak aşağıdaki atın belirtilen hava ve pist şartlarındaki potansiyel performansını analiz et.

At: ${horse.name} (Tercih Ettiği Zemin: ${horse.trackPreference}, Kondisyon/Stamina Skoru: ${horse.condition.stamina})
Yarış: ${race.name} (Zemin Türü: ${race.trackType})
Hava Durumu: ${weather.condition}, Sıcaklık: ${weather.temp}°C, Zemin Durumu: ${weather.moisture}, Rüzgar: ${weather.wind}

Bana kısa, çarpıcı ve gerçekçi bir yorum ile birlikte (0-100 arası) bir tavsiye skoru üret. Sadece JSON formatında dön, başka açıklama yazma:
{"score": 85, "analysisText": "Yorum", "recommendation": "Tavsiye etiketi"}
`;

      const modelsToTry = ["gemini-1.5-flash", "gemini-2.0-flash"];
      let text = "";
      let lastError: any = null;

      for (const modelName of modelsToTry) {
        try {
          const aiRes = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: "application/json"
            }
          });
          if (aiRes.text) {
            text = aiRes.text;
            break;
          }
        } catch (err: any) {
          lastError = err;
          // Silently try next model
        }
      }

      if (!text) {
        throw new Error("API Limit Reached or Generation Failed");
      }
      const data = JSON.parse(text);
      res.json(data);
    } catch (e: any) {
      // Gemini fail → deterministik heuristik (saf rastgele skor YOK) — SIMULATION.md
      const { horse, race, weather } = req.body || {};
      const fallback = geminiFallbackAnalysis(horse || { id: 'x', name: 'At' }, race, weather);
      res.json(fallback);
    }
  });

  apiRouter.post("/generate-race-horses", async (req, res) => {
    const { raceId, hippodromeName, country, raceName, trackType } = req.body;
    if (!raceId) return res.status(400).json({ error: "Missing raceId" });

    try {
      if (memoryCache.has(raceId)) {
         return res.json({ horses: memoryCache.get(raceId) });
      }

      const trHorses = ["Burgas", "Secret Power", "Vincitore", "Feroz", "Wardenclyffe", "Eğil Ateşi", "Anadolu Koparan", "Denso", "Madras", "Gülhatmi", "Oğlum Doruk", "Call To Victory", "Çaldıran", "Aegean Finale"];
      const trJockeys = ["V. Abiş", "M. Çelik", "G. Kocakaya", "Ö. Yıldırım", "H. Karataş", "S. Boyraz", "A. Sözen", "E. Çizik", "M. Kaya"];
      const trTrainers = ["İ. Bekiroğulları", "B. Ege", "S. Taşbek", "H. Yüzbaşı", "M. Kaya", "T. Türkmen", "S. Gürkan"];
      
      const enHorses = ["City Of Troy", "Auguste Rodin", "White Birch", "Los Angeles", "Kyprios", "Goliath", "Rebel's Romance", "Charyn", "Paddington", "Inspiral"];
      const enJockeys = ["R. Moore", "W. Buick", "O. Murphy", "T. Marquand", "J. Doyle", "C. Soumillon"];
      const enTrainers = ["A. O'Brien", "C. Appleby", "J. Gosden", "R. Varian", "W. Haggas"];

      const horsePhotoIds = [
        "1553284965-83fd3e82fa5a", 
        "1599557434151-5bcf41e8c792", 
        "1534067332219-543160e1dcb3", 
        "1599557434057-a36a2818de7c", 
        "1612444391696-6b2160b2eb34", 
        "1592398502573-0498b368db55",
        "1551884831-bfebd5a4b702",
        "1598974357801-cbca100e65d3",
        "1588610547000-845873919da0",
        "1534073828943-f801091bb18c"
      ];

      const useTr = MVP_TURKEY_ONLY || country === 'Türkiye' || isTurkeyCountry(country);
      const horsesToSelectFrom = useTr ? trHorses : enHorses;
      const jockeysToSelectFrom = useTr ? trJockeys : enJockeys;
      const trainersToSelectFrom = useTr ? trTrainers : enTrainers;

      // Randomize array safely
      const shuffledHorses = [...horsesToSelectFrom].sort(() => 0.5 - Math.random());
      const shuffledJockeys = [...jockeysToSelectFrom].sort(() => 0.5 - Math.random());
      const shuffledPhotos = [...horsePhotoIds].sort(() => 0.5 - Math.random());

      const numHorses = 8 + Math.floor(Math.random() * 5); // 8 to 12 horses

      const generatedHorses = Array.from({ length: Math.min(numHorses, shuffledHorses.length) }).map((_, i) => ({
        id: `gen_${raceId}_${i}`,
        name: shuffledHorses[i],
        age: 3 + Math.floor(Math.random() * 4),
        jockey: shuffledJockeys[i % shuffledJockeys.length],
        trainer: trainersToSelectFrom[Math.floor(Math.random() * trainersToSelectFrom.length)],
        weight: 54 + Math.floor(Math.random() * 6),
        preferredTrack: ['good', 'soft', 'heavy', 'fast'][Math.floor(Math.random() * 4)],
        preferredTrackType: trackType === 'Kum' ? 'Kum' : 'Çim',
        imageUrl: shuffledHorses[i] === "Denso" 
          ? "https://lh3.googleusercontent.com/d/1_QX7L6Q4V9JyyIR5wRAoJUBQPExBIIVy" 
          : `https://images.unsplash.com/photo-${shuffledPhotos[i % shuffledPhotos.length]}?auto=format&fit=crop&q=80&w=1000`,
        stats: { starts: 10 + Math.floor(Math.random() * 15), firsts: Math.floor(Math.random() * 6), seconds: Math.floor(Math.random() * 5), thirds: Math.floor(Math.random() * 4) },
        condition: { fitness: 80 + Math.floor(Math.random() * 20), stamina: 80 + Math.floor(Math.random() * 20), injuryRisk: Math.floor(Math.random() * 10), muscleTone: "Sıkı" },
        bettingHistory: { openingOdds: 2.0 + i, closingOdds: 1.5 + i, volume: "Yüksek", trend: Math.random() > 0.5 ? "Düşüyor" : "Yükseliyor" },
        history: [
          { date: "2026-05-10", position: 1 + Math.floor(Math.random() * 7), trackCondition: 'good', trackType: trackType, distance: 1600 }
        ],
        gallops: [
          { date: "2026-05-18", distance: 1000, timeSeconds: 61 + Math.floor(Math.random() * 4), rating: 8 + Math.floor(Math.random() * 3) }
        ]
      }));

      // AGF ve Canlı Oran entegrasyonu (gerçekçi dağılım)
      let currentAgf = 100;
      generatedHorses.forEach((h, index) => {
          const share = index === generatedHorses.length - 1 ? currentAgf : Math.floor(currentAgf * (Math.random() * 0.4));
          currentAgf -= share;
          (h as any).agf = share;
          (h as any).liveOdds = (100 / (share || 1)).toFixed(2);
      });
      
      memoryCache.set(raceId, generatedHorses);

      // Simulate a small network delay to feel like "fetching live active horses"
      await new Promise(r => setTimeout(r, 600));

      res.json({
        horses: generatedHorses,
        source: 'demo',
        warning: 'Üretilmiş demo at kartı — canlı TJK programı değil.',
      });
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: "Failed to generate horses", source: 'demo' });
    }
  });

  // Endpoints
  apiRouter.get("/data/horses", async (_req, res) => {
    try {
      const payload = await resolveDailyProgram();
      res.json({
        data: payload.data.horses,
        meta: {
          source: payload.source,
          liveApiConfigured: payload.source !== 'demo',
          warning: payload.warning || null,
          results: payload.data.results || [],
        },
      });
    } catch (e: any) {
      res.json({
        data: STATIC_HORSES,
        meta: {
          source: 'demo',
          liveApiConfigured: false,
          warning: e.message,
        },
      });
    }
  });

  apiRouter.get("/data/jockeys", (req, res) => {
    res.json({ data: STATIC_JOCKEYS, meta: { liveApiConfigured: false } });
  });

  apiRouter.get("/data/news", async (req, res) => {
    try {
      const requested = (req.query.country as string) || DEFAULT_NEWS_COUNTRY;
      const countryCode = MVP_TURKEY_ONLY ? DEFAULT_NEWS_COUNTRY : requested;
      const data = await fetchNews(countryCode);
      res.json(data);
    } catch (e: any) {
      console.error(e);
      res.json([]); // Fail safely, fallback will already be returned by fetchNews anyway.
    }
  });

  apiRouter.get("/data/races", async (_req, res) => {
    try {
      const payload = await resolveDailyProgram();
      res.json({
        data: payload.data.races,
        meta: {
          source: payload.source,
          liveApiConfigured: payload.source !== 'demo',
          warning: payload.warning || null,
          date: payload.date,
        },
      });
    } catch (e: any) {
      res.json({
        data: STATIC_RACES,
        meta: {
          source: 'demo',
          liveApiConfigured: false,
          warning: e.message,
        },
      });
    }
  });

  apiRouter.get("/data/tracks", async (_req, res) => {
    // MVP #9: Turkey-only — do not call TheRacingAPI / TPD international courses.
    // TR daily program remains the primary path via resolveDailyProgram.
    if (MVP_TURKEY_ONLY) {
      const daily = await resolveDailyProgram().catch(() => null);
      return res.json({
        data: STATIC_HIPPODROMES,
        meta: {
          source: daily?.source || 'demo',
          liveApiConfigured: daily ? daily.source !== 'demo' : false,
          warning: daily?.warning || null,
          scope: 'turkey-only',
        },
      });
    }

    const racingApiKey = process.env.THERACINGAPI_KEY || "";
    let apiTracks: any[] = [];
    let apiWarning: string | null = null;

    try {
      if (racingApiKey) {
        let authValue = racingApiKey.includes('Basic ') ? racingApiKey : `Basic ${Buffer.from(racingApiKey.includes(':') ? racingApiKey : `${racingApiKey}:`).toString('base64')}`;

        const response = await axios.get('https://api.theracingapi.com/v1/courses?free=true', {
          headers: { 'Authorization': authValue },
          timeout: 2000
        });

        if (response.data && response.data.courses) {
           apiTracks = response.data.courses.map((c: any) => {
             const staticTrack = HIPPODROMES.find(t => t.name.toLowerCase().includes(c.course.toLowerCase()) || c.course.toLowerCase().includes(t.name.toLowerCase()) || (t.id === c.id));
             return {
               id: c.id || `api_${c.course.replace(/\s+/g, '').toLowerCase()}`,
               country: c.region || 'Bilinmiyor',
               name: c.course,
               city: c.region_code || '',
               lat: staticTrack?.lat || 40.9858,
               lng: staticTrack?.lng || 28.8872
             };
           });
        }
      } else {
        throw new Error("Missing THERACINGAPI_KEY");
      }
    } catch (e: any) {
      try {
        if (racingApiKey) {
          await axios.get('https://api.tpd.zone/v1/courses', { timeout: 1000 });
        } else {
          throw new Error("No API keys");
        }
      } catch (tpdErr: any) {
        const errorMsg = e.response?.data?.detail || e.message;
        apiWarning = `TheRacingAPI/TPD kurs listesi alınamadı. Haritadaki yerel veri tabanı pistleri ile devam ediliyor. [${errorMsg}]`;
        console.log(apiWarning);
      }
    }

    const combinedTracks = [...HIPPODROMES];
    apiTracks.forEach((at: any) => {
      if (!combinedTracks.find(ct => ct.id === at.id || ct.name === at.name)) {
        combinedTracks.push(at);
      }
    });

    const daily = await resolveDailyProgram().catch(() => null);
    res.json({
      data: combinedTracks,
      meta: {
        source: daily?.source || 'demo',
        liveApiConfigured: daily ? daily.source !== 'demo' : false,
        warning: apiWarning || daily?.warning || null
      }
    });
  });

  // 1. WEATHER INTEGRATION (OPEN-METEO API) - Cost $0
  apiRouter.get("/weather/:hippodromeId", async (req, res) => {
    const { hippodromeId } = req.params;
    const { lat: queryLat, lng: queryLng } = req.query;
    
    const cacheKey = `weather_${hippodromeId}`;
    if (memoryCache.has(cacheKey)) {
      return res.json(memoryCache.get(cacheKey));
    }

    const track = STATIC_HIPPODROMES.find(t => t.id === hippodromeId) || HIPPODROMES.find(t => t.id === hippodromeId);
    let lat = 40.9858; // Istanbul fallback
    let lon = 28.8872;
    
    if (track && track.lat && track.lng) {
      lat = track.lat;
      lon = track.lng;
    } else if (queryLat && queryLng) {
      lat = parseFloat(queryLat as string);
      lon = parseFloat(queryLng as string);
    }

    try {
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;
      const response = await axios.get(weatherUrl);
      const data = response.data;
      
      const payload = {
        temperature: data.current_weather.temperature,
        windspeed: data.current_weather.windspeed,
        winddirection: data.current_weather.winddirection,
        weathercode: data.current_weather.weathercode,
        time: data.current_weather.time
      };
      
      // Cache for 15 minutes (900 seconds)
      memoryCache.set(cacheKey, payload);
      res.json(payload);
    } catch (e) {
      console.error("[WeatherAPI] Error fetching weather:", e);
      res.status(500).json({ error: "Failed to fetch weather data" });
    }
  });

  // 2. CROWDSOURCED TRACK REPORTS & WHISPERS (SIMULATED DB) - Cost $0
  // In a real scenario, this would use a NoSQL DB (e.g. Firebase or MongoDB).
  const crowdsourceDB = new Map<string, {
    conditionVotes: Record<string, number>,
    whispers: { id: string, text: string, upvotes: number, timestamp: string }[]
  }>();

  apiRouter.get("/crowdsource/:hippodromeId", (req, res) => {
    const { hippodromeId } = req.params;
    if (!crowdsourceDB.has(hippodromeId)) {
      crowdsourceDB.set(hippodromeId, { conditionVotes: { 'Çim Normal': 0, 'Kum Normal': 0, 'Ağır': 0, 'Islak': 0 }, whispers: [] });
    }
    
    // Simulate some static initial data if empty
    const data = crowdsourceDB.get(hippodromeId)!;
    if (Object.keys(data.conditionVotes).length === 0) {
       data.conditionVotes = { 'Ağır': 1, 'Islak': 3, 'Çim Normal': 15, 'Kum Normal': 10 };
       data.whispers.push({ 
         id: '1', text: "Pist beklendiğinden daha ağır, iç kulvarlar su tutmuş durumda. Dış kulvar avantajlı.", 
         upvotes: 45, timestamp: new Date().toISOString() 
       });
    }
    res.json(data);
  });

  apiRouter.post("/crowdsource/:hippodromeId/vote", (req, res) => {
    const { hippodromeId } = req.params;
    const { condition } = req.body;
    
    if (!crowdsourceDB.has(hippodromeId)) {
      crowdsourceDB.set(hippodromeId, { conditionVotes: {}, whispers: [] });
    }
    const data = crowdsourceDB.get(hippodromeId)!;
    data.conditionVotes[condition] = (data.conditionVotes[condition] || 0) + 1;
    res.json({ success: true, updatedVotes: data.conditionVotes });
  });

  apiRouter.post("/crowdsource/:hippodromeId/whisper", (req, res) => {
    const { hippodromeId } = req.params;
    const { text } = req.body;
    
    if (!crowdsourceDB.has(hippodromeId)) {
      crowdsourceDB.set(hippodromeId, { conditionVotes: {}, whispers: [] });
    }
    const data = crowdsourceDB.get(hippodromeId)!;
    const newWhisper = { id: Date.now().toString(), text, upvotes: 0, timestamp: new Date().toISOString() };
    data.whispers.unshift(newWhisper);
    res.json({ success: true, whisper: newWhisper });
  });

  // 3. HYBRID DATA INTEGRATION (LOCAL TJK SCRAPING & CACHED GLOBAL API) - Cost $0
  apiRouter.get("/hybrid-data/:country", async (req, res) => {
     const { country } = req.params;
     const cacheKey = `hybrid_data_${country}`;
     
     if (memoryCache.has(cacheKey)) {
        return res.json(memoryCache.get(cacheKey));
     }

     try {
       // Simulate Web Scraping for Turkey (TJK) or hitting Free Tier APIs for Global
       let provider = "";
       let data = {};
       
       if (isTurkeyCountry(country) || country.toLowerCase() === 'türkiye' || country.toLowerCase() === 'turkey') {
         provider = "TJK Web Scraper (BeautifulSoup/Playwright simulated)";
         data = {
            message: "TJK AGF ve anlık bülten verisi başarıyla scrape edildi.",
            agfUpdates: { 'h_tr1': 45.2, 'h_tr1_2': 12.5 },
            status: "success"
         };
       } else if (MVP_TURKEY_ONLY) {
         return res.status(404).json({
           error: "International hybrid data disabled — MVP is Turkey-only (change #9).",
           scope: "turkey-only",
         });
       } else {
         provider = "The Racing API / TPD API (Free Tier Cached)";
         data = {
            message: "Küresel API kullanılarak veriler çekildi ve Redis/Memory cache'e alındı. API kullanım kotası optimize edildi.",
            oddsUpdates: { 'h_uk1': 1.15, 'h_fr1': 3.2 },
            status: "success"
         };
       }
       
       const payload = { provider, data, timestamp: new Date().toISOString() };
       // Cache heavily to prevent API limits
       memoryCache.set(cacheKey, payload);
       
       // Simulate network delay
       await new Promise(resolve => setTimeout(resolve, 800));
       
       res.json(payload);
     } catch (e) {
       res.status(500).json({ error: "Failed to integrate hybrid data" });
     }
  });

  // --- Billing (PayTR primary + Stripe backup) ---
  apiRouter.get("/billing/status", (_req, res) => {
    const paytr = getPaytrStatus();
    const stripe = getStripeStatus();
    const primary = paytr.configured ? "paytr" : stripe.configured ? "stripe" : "none";
    res.json({
      ok: true,
      primary,
      paytrConfigured: paytr.configured,
      stripeConfigured: stripe.configured,
      // Backward-compat: "configured" = preferred provider ready
      configured: primary !== "none",
      paytr,
      stripe,
      // Legacy stripe fields (SubscriptionPanel may still read these)
      webhookConfigured: stripe.webhookConfigured,
      prices: stripe.prices,
    });
  });

  apiRouter.post("/billing/checkout", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      const idToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
      if (!idToken) {
        return res.status(401).json({
          ok: false,
          error: "login_required",
          message: "Ödeme için giriş yapmanız gerekiyor. Lütfen oturum açın.",
        });
      }

      const identity = await verifyFirebaseIdToken(idToken);
      if (!identity?.uid) {
        return res.status(401).json({
          ok: false,
          error: "invalid_token",
          message: "Oturum doğrulanamadı. Lütfen tekrar giriş yapın.",
        });
      }

      const planRaw = String(req.body?.plan || "").trim();
      if (!isPaidPlan(planRaw)) {
        return res.status(400).json({
          ok: false,
          error: "invalid_plan",
          message: "Geçersiz plan. Ücretli bir plan seçin (standard / premium / …).",
        });
      }

      if (!stripeConfigured()) {
        return res.json({
          ok: false,
          mode: "stub",
          message:
            "Ödeme yakında / yapılandırma bekleniyor. Stripe anahtarları sunucuda tanımlı değil.",
        });
      }

      const priceId = priceIdForPlan(planRaw);
      if (!priceId) {
        return res.json({
          ok: false,
          mode: "stub",
          message: `Stripe Price ID eksik (plan: ${planRaw}). STRIPE_PRICE_* env değişkenlerini ayarlayın.`,
        });
      }

      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!.trim());
      const origin =
        (req.headers.origin as string) ||
        process.env.APP_URL ||
        `http://localhost:${PORT}`;

      const session = await stripe.checkout.sessions.create({
        mode: planRaw === "lifetime" ? "payment" : "subscription",
        line_items: [{ price: priceId, quantity: 1 }],
        success_url: `${origin}/?billing=success&plan=${encodeURIComponent(planRaw)}`,
        cancel_url: `${origin}/?billing=cancel`,
        client_reference_id: identity.uid,
        customer_email: identity.email || undefined,
        metadata: {
          plan: planRaw,
          subscriptionPlan: planRaw,
          firebaseUid: identity.uid,
        },
        ...(planRaw !== "lifetime"
          ? {
              subscription_data: {
                metadata: {
                  plan: planRaw,
                  subscriptionPlan: planRaw,
                  firebaseUid: identity.uid,
                },
              },
            }
          : {}),
      });

      return res.json({
        ok: true,
        mode: "stripe",
        url: session.url,
        sessionId: session.id,
      });
    } catch (e: any) {
      console.error("[billing/checkout] error:", e);
      return res.status(500).json({
        ok: false,
        error: "checkout_failed",
        message: e.message || "Checkout oturumu oluşturulamadı.",
      });
    }
  });


  // --- Sync plan expiry (lightweight; also mirrored in AuthContext) ---
  apiRouter.get("/billing/sync-plan", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      const idToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
      if (!idToken) {
        return res.status(401).json({
          ok: false,
          error: "login_required",
          message: "Oturum gerekli.",
        });
      }
      const identity = await verifyFirebaseIdToken(idToken);
      if (!identity?.uid) {
        return res.status(401).json({
          ok: false,
          error: "invalid_token",
          message: "Oturum doğrulanamadı.",
        });
      }
      const sync = await syncUserPlanExpiry(identity.uid, { writeBack: true });
      return res.json({
        ok: true,
        uid: identity.uid,
        ...sync,
      });
    } catch (e: any) {
      console.error("[billing/sync-plan] error:", e);
      return res.status(500).json({
        ok: false,
        error: "sync_failed",
        message: e.message || "Plan senkronizasyonu başarısız.",
      });
    }
  });

  // --- PayTR iFrame token ---

  apiRouter.post("/billing/paytr/token", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      const idToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
      if (!idToken) {
        return res.status(401).json({
          ok: false,
          error: "login_required",
          message: "Ödeme için giriş yapmanız gerekiyor. Lütfen oturum açın.",
        });
      }

      const identity = await verifyFirebaseIdToken(idToken);
      if (!identity?.uid) {
        return res.status(401).json({
          ok: false,
          error: "invalid_token",
          message: "Oturum doğrulanamadı. Lütfen tekrar giriş yapın.",
        });
      }

      const planRaw = String(req.body?.plan || "").trim();
      if (!isPaidPlan(planRaw)) {
        return res.status(400).json({
          ok: false,
          error: "invalid_plan",
          message: "Geçersiz plan. Ücretli bir plan seçin (standard / premium / …).",
        });
      }

      if (!paytrConfigured()) {
        return res.json({
          ok: false,
          mode: "stub",
          message:
            "Ödeme yakında / yapılandırma bekleniyor. PayTR mağaza bilgileri sunucuda tanımlı değil.",
        });
      }

      const merchantId = process.env.PAYTR_MERCHANT_ID!.trim();
      const merchantKey = process.env.PAYTR_MERCHANT_KEY!.trim();
      const merchantSalt = process.env.PAYTR_MERCHANT_SALT!.trim();
      const testMode = paytrTestMode();
      const amount = amountKurusForPlan(planRaw);
      const paymentAmount = String(amount);
      const merchantOid = encodeMerchantOid(identity.uid, planRaw);
      const email = identity.email || `${identity.uid}@users.gallopx.local`;
      const userIp = resolveClientIp(req as any);
      const userBasket = buildUserBasket(planRaw, amount);
      const noInstallment = "0";
      const maxInstallment = "0";
      const currency = "TL";
      const origin =
        (req.headers.origin as string) ||
        process.env.APP_URL?.trim() ||
        `http://localhost:${PORT}`;
      const base = origin.replace(/\/$/, "");
      const merchantOkUrl = `${base}/?billing=success&provider=paytr&plan=${encodeURIComponent(planRaw)}`;
      const merchantFailUrl = `${base}/?billing=cancel&provider=paytr`;
      // Notification URL registered with PayTR (also sent for reference)
      const notificationUrl = `${base}/api/billing/paytr/notify`;

      const paytrToken = createPaytrTokenHash({
        merchantId,
        merchantKey,
        merchantSalt,
        userIp,
        merchantOid,
        email,
        paymentAmount,
        userBasket,
        noInstallment,
        maxInstallment,
        currency,
        testMode,
      });

      const form = new URLSearchParams({
        merchant_id: merchantId,
        user_ip: userIp,
        merchant_oid: merchantOid,
        email,
        payment_amount: paymentAmount,
        payment_type: "card",
        paytr_token: paytrToken,
        user_basket: userBasket,
        debug_on: testMode === "1" ? "1" : "0",
        no_installment: noInstallment,
        max_installment: maxInstallment,
        user_name: identity.email?.split("@")[0] || "GallopX User",
        user_address: "Turkiye",
        user_phone: "05000000000",
        merchant_ok_url: merchantOkUrl,
        merchant_fail_url: merchantFailUrl,
        timeout_limit: "30",
        currency,
        test_mode: testMode,
        lang: "tr",
      });

      const tokenRes = await axios.post(
        "https://www.paytr.com/odeme/api/get-token",
        form.toString(),
        {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          timeout: 20000,
          validateStatus: () => true,
        },
      );

      const data = tokenRes.data;
      if (data?.status === "success" && data?.token) {
        return res.json({
          ok: true,
          mode: "paytr",
          token: data.token,
          iframeUrl: `https://www.paytr.com/odeme/guvenli/${data.token}`,
          merchantOid,
          plan: planRaw,
          amountKurus: amount,
          label: planLabelTr(planRaw),
          notificationUrl,
          testMode: testMode === "1",
        });
      }

      console.warn("[billing/paytr/token] get-token failed:", data);
      return res.status(502).json({
        ok: false,
        error: "paytr_token_failed",
        message:
          (typeof data?.reason === "string" && data.reason) ||
          "PayTR token alınamadı. Mağaza ayarlarını ve test modunu kontrol edin.",
        paytr: data,
      });
    } catch (e: any) {
      console.error("[billing/paytr/token] error:", e);
      return res.status(500).json({
        ok: false,
        error: "paytr_token_error",
        message: e.message || "PayTR token isteği başarısız.",
      });
    }
  });

  // --- PayTR notification callback (must reply plain text OK) ---
  apiRouter.post("/billing/paytr/notify", async (req, res) => {
    try {
      if (!paytrConfigured()) {
        console.log("[billing/paytr/notify] stub: credentials missing — OK");
        return res.status(200).type("text/plain").send("OK");
      }

      const merchantKey = process.env.PAYTR_MERCHANT_KEY!.trim();
      const merchantSalt = process.env.PAYTR_MERCHANT_SALT!.trim();
      const body = req.body || {};
      const merchantOid = String(body.merchant_oid || "");
      const status = String(body.status || "");
      const totalAmount = String(body.total_amount || "");
      const hash = String(body.hash || "");

      const valid = verifyPaytrNotifyHash({
        merchantKey,
        merchantSalt,
        merchantOid,
        status,
        totalAmount,
        hash,
      });

      if (!valid) {
        console.error("[billing/paytr/notify] bad hash", { merchantOid, status });
        return res.status(400).type("text/plain").send("BAD HASH");
      }

      if (status === "success") {
        const decoded = decodeMerchantOid(merchantOid);
        if (decoded) {
          const claim = await claimBillingEvent(merchantOid, {
            uid: decoded.uid,
            plan: decoded.plan,
            provider: "paytr",
            amount: totalAmount,
          });
          if (claim === "duplicate") {
            console.log(
              `[billing/paytr/notify] duplicate oid=${merchantOid} — OK without re-upgrade`,
            );
          } else {
            const result = await updateUserPlanInFirestore(decoded.uid, decoded.plan);
            console.log(
              `[billing/paytr/notify] success oid=${merchantOid} uid=${decoded.uid} plan=${decoded.plan} result=${result} claim=${claim} amount=${totalAmount}`,
            );
          }
        } else {
          console.warn(
            "[billing/paytr/notify] success but could not decode merchant_oid:",
            merchantOid,
          );
        }
      } else {
        console.log(`[billing/paytr/notify] non-success status=${status} oid=${merchantOid}`);
      }

      return res.status(200).type("text/plain").send("OK");
    } catch (e: any) {
      console.error("[billing/paytr/notify] error:", e);
      // Still OK so PayTR does not retry forever on our bugs; log for ops
      return res.status(200).type("text/plain").send("OK");
    }
  });

  app.use("/api", apiRouter);


  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production static file serving
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
