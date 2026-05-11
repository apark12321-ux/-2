/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  TrendingUp, 
  AlertTriangle, 
  Target, 
  RefreshCcw,
  Settings,
  ShieldAlert,
  Sparkles,
  Send,
  Loader2,
  ChevronRight,
  BrainCircuit,
  MessageSquare,
  BarChart3,
  ChevronUp,
  LayoutDashboard,
  PieChart,
  Search,
  ExternalLink,
  Zap,
  ArrowUpRight,
  ChevronLeft,
  Home,
  Layers,
  ArrowRight,
  MousePointer2,
  Lock,
  Globe,
  Mail,
  Plus,
  History,
  LogOut,
  LogIn,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Info
} from 'lucide-react';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart, 
  Area,
  LineChart,
  Line
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { calculateScore, getStrengthLabel } from './lib/scoring';
import { GoogleGenerativeAI } from "@google/generative-ai";
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut, User } from 'firebase/auth';
import { getFirestore, collection, addDoc, onSnapshot, query, where, orderBy, updateDoc, doc, setDoc, getDocFromServer, getDocs, Timestamp } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

/** Utility for Tailwind classes */
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Firebase Setup ---
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// --- Gemini Setup ---
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

// --- Types & Enums ---

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface SimulationStep {
  round: number;
  buyPrice: number;
  dropRate: number;
  buyAmount: number;
  cumAmount: number;
  quantity: number;
  cumQuantity: number;
  avgPrice: number;
  targetSellPrice: number;
  requiredBounce: number;
  isTriggered?: boolean;
}

enum BuyMethod {
  FIXED = '균등 분할',
  MARTINGALE = '배수 분할(마틴)',
}

interface Message {
  role: 'user' | 'model';
  text: string;
}

interface Stock {
  name: string;
  price: number;
  change: string;
  reason: string;
  volume: string;
  code: string;
  theme?: string;
  tip?: string;
  scoreParams?: any;
  value?: number;
  marketCap?: number;
}

// --- Constants ---

const FORMATTER = new Intl.NumberFormat('ko-KR');
const formatKrw = (val: number) => FORMATTER.format(Math.round(val)) + '원';
const formatManwon = (val: number) => FORMATTER.format(Math.round(val)) + '만원';
const formatPercent = (val: number) => val.toFixed(2) + '%';

// --- Main Component ---

export default function App() {
  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  // Navigation State
  const [activeTab, setActiveTab] = useState<'market' | 'orderbook' | 'history' | 'privacy' | 'terms' | 'about' | 'contact'>('market');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // --- SEO & Dynamic Metadata Support ---
  useEffect(() => {
    const titles: Record<string, string> = {
      home: "상한가 예측기 | AI 주식 상한가 도달 확률 분석(Predictor)",
      market: "예측 스캔 | 1-3일 내 상한가 갈 종목 발굴(Prediction Scan)",
      simulation: "매매 시뮬레이션 | 마틴게일 복구 전략 설계(Simulation)",
      history: "매매 기록 | 누적 수익률 및 통계 분석(Trade Logs)",
      ai: "AI 어드바이저 | Gemini 1.5 Pro 기반 종목 진단(AI Advisor)",
      privacy: "개인정보처리방침(Privacy Policy) | 상한가 예측기",
      terms: "이용약관 및 투자 주의사항(Terms of Service) | 상한가 예측기",
      about: "서비스 소개(About Us) | 데이터 기반의 예측 솔루션",
      contact: "고객 지원(Contact) | 상한가 예측기 공식 지원 센터"
    };

    const descriptions: Record<string, string> = {
      home: "상한가 예측기는 한국 단타 노하우와 AI 기술을 결합하여 향후 상한가 도달 가능성이 높은 종목을 미리 발굴합니다.",
      market: "거래량, 이평선 정배열, 수급 에너지를 분석하여 상한가 후보 종목을 랭킹 순으로 제공합니다.",
      simulation: "하락장에서도 흔들리지 않는 평단가 관리, 점수 기반 추천가에서 마틴게일 전략을 테스트해보세요.",
      history: "나만의 매매 기록을 체계적으로 관리하고 누적 수익 그래프를 통해 투자 원칙을 점검하세요.",
      ai: "구글 Gemini 1.5 AI가 실시간 뉴스 재료를 분석하여 해당 종목의 투자 포인트와 위험 요소를 심층 진단합니다.",
      about: "상한가 예측기는 상한가 도달 전 '세력의 흔적'을 포착하여 개인 투자자에게 데이터 기반의 기회를 제공합니다."
    };

    const pageTitle = titles[activeTab] || "리미트마스터";
    const pageDesc = descriptions[activeTab] || "AI 주식 분석 및 마틴게일 전략 시뮬레이션의 기준, 리미트마스터";
    
    document.title = pageTitle;

    // Update Meta Tags
    const updateMeta = (name: string, content: string, isProperty = false) => {
      let el = document.querySelector(isProperty ? `meta[property="${name}"]` : `meta[name="${name}"]`);
      if (!el) {
        el = document.createElement('meta');
        if (isProperty) el.setAttribute('property', name);
        else el.setAttribute('name', name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    updateMeta('description', pageDesc);
    updateMeta('og:title', pageTitle, true);
    updateMeta('og:description', pageDesc, true);
    updateMeta('og:url', `https://limitmaster.ai/${activeTab}`);
    updateMeta('og:type', 'website', true);
    updateMeta('twitter:card', 'summary_large_image');
    updateMeta('twitter:title', pageTitle);
    updateMeta('twitter:description', pageDesc);

    // Canonical URL
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', `https://limitmaster.ai/${activeTab === 'home' ? '' : activeTab}`);

    // JSON-LD Structured Data
    const structuredData = {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      "name": "LimitMaster",
      "alternateName": "리미트마스터",
      "url": "https://limitmaster.ai",
      "description": pageDesc,
      "applicationCategory": "FinanceApplication",
      "operatingSystem": "All",
      "author": {
        "@type": "Person",
        "name": "Park Joon-hyung"
      }
    };

    let script = document.getElementById('json-ld');
    if (!script) {
      script = document.createElement('script');
      script.id = 'json-ld';
      script.setAttribute('type', 'application/ld+json');
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(structuredData);
  }, [activeTab]);

  // Inputs
  const [basePrice, setBasePrice] = useState<number>(30000); 
  const [initialBuyAmount, setInitialBuyAmount] = useState<number>(100); 
  const [dropRate, setDropRate] = useState<number>(10); 
  const [targetProfit, setTargetProfit] = useState<number>(5); 
  const [maxSteps, setMaxSteps] = useState<number>(5);
  const [buyMethod, setBuyMethod] = useState<BuyMethod>(BuyMethod.FIXED);
  const [multiplier, setMultiplier] = useState<number>(1.5);
  const [accountSize, setAccountSize] = useState<number>(5000); 

  // Market State
  const [limitStocks, setLimitStocks] = useState<Stock[]>([]);
  const [marketIndex, setMarketIndex] = useState<any>(null);
  const [isMarketLoading, setIsMarketLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [searchCode, setSearchCode] = useState('');
  
  // Trade Tracking
  const [activeTrades, setActiveTrades] = useState<any[]>([]);
  const [tradeHistory, setTradeHistory] = useState<any[]>([]);

  // AI State
  const [messages, setMessages] = useState<Message[]>([
    { role: 'model', text: '프랜차이즈 매뉴얼에 기반한 상한가 눌림목 AI 상담사입니다. 매수일자, 재료, 차트 분석 등 무엇이든 물어보세요.' }
  ]);
  const [input, setInput] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [orderbook, setOrderbook] = useState<any>(null);
  const [selectedStock, setSelectedStock] = useState<Stock | null>(null);

  const fetchOrderbook = async (code: string) => {
    try {
      const res = await fetch(`/api/kis/orderbook/${code}`);
      const data = await res.json();
      setOrderbook(data);
    } catch (e) { console.error(e); }
  };
  const [isAiSearching, setIsAiSearching] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Initial Auth & Connection Check
  useEffect(() => {
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error: any) {
        if (error?.code === 'permission-denied' || error?.message?.includes('insufficient permissions')) {
          handleFirestoreError(error, OperationType.GET, 'test/connection');
        }
        console.error("Firebase connection test failed:", error);
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration or network.");
        }
      }
    };
    testConnection();

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Sync Data when Auth Ready
  useEffect(() => {
    if (!user) return;

    const qActive = query(collection(db, 'trades'), where('userId', '==', user.uid), where('status', '==', 'ACTIVE'), orderBy('createdAt', 'desc'));
    const unsubActive = onSnapshot(qActive, (snap) => {
      setActiveTrades(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, err => handleFirestoreError(err, OperationType.GET, 'trades'));

    const qHistory = query(collection(db, 'trades'), where('userId', '==', user.uid), where('status', '==', 'CLOSED'), orderBy('closedAt', 'desc'));
    const unsubHistory = onSnapshot(qHistory, (snap) => {
      setTradeHistory(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, err => handleFirestoreError(err, OperationType.GET, 'trades_history'));

    return () => { unsubActive(); unsubHistory(); };
  }, [user]);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      console.error(e);
    }
  };

  const handleLogout = () => signOut(auth);

  // Logic Sync
  const simulation = useMemo(() => {
    const steps: SimulationStep[] = [];
    let cumAmount = 0;
    let cumQty = 0;

    for (let i = 0; i < maxSteps; i++) {
      const p_drop = i === 0 ? 0 : dropRate / 100;
      const currentPrice = i === 0 
        ? basePrice 
        : (steps[i - 1]?.buyPrice || basePrice) * (1 - p_drop);
      
      let currentBuyAmount = initialBuyAmount;
      if (buyMethod === BuyMethod.MARTINGALE && i > 0) {
        currentBuyAmount = steps[i - 1].buyAmount * multiplier;
      }

      const amountInKrw = currentBuyAmount * 10000;
      const qty = amountInKrw / currentPrice;

      cumAmount += currentBuyAmount;
      cumQty += qty;

      const avgPrice = (cumAmount * 10000) / cumQty;
      const targetSellPrice = avgPrice * (1 + targetProfit / 100);
      const reqBounce = ((targetSellPrice / currentPrice) - 1) * 100;

      steps.push({
        round: i + 1,
        buyPrice: currentPrice,
        dropRate: i === 0 ? 0 : dropRate,
        buyAmount: currentBuyAmount,
        cumAmount: cumAmount,
        quantity: qty,
        cumQuantity: cumQty,
        avgPrice: avgPrice,
        targetSellPrice: targetSellPrice,
        requiredBounce: reqBounce,
      });
    }

    return steps;
  }, [basePrice, initialBuyAmount, dropRate, targetProfit, maxSteps, buyMethod, multiplier]);

  const lastStep = simulation[simulation.length - 1];
  const totalInvested = lastStep.cumAmount;
  const riskRatio = (totalInvested / accountSize) * 100;
  const worstCaseLoss = totalInvested - (lastStep.cumQuantity * lastStep.buyPrice * 0.9) / 10000;
  const accountRisk = (worstCaseLoss / accountSize) * 100;

  // Actions
  const fetchMarketIndex = async () => {
    try {
      const res = await fetch('/api/kis/index');
      const data = await res.json();
      setMarketIndex(data);
    } catch (e) { console.error("Index Fetch Error:", e); }
  };

  const fetchStockPrice = async (code: string) => {
    try {
      const res = await fetch(`/api/kis/price/${code}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      return data;
    } catch (e) {
      console.error("Fetch Price Error:", e);
      return null;
    }
  };

  const fetchStockNews = async (code: string) => {
    try {
      const res = await fetch(`/api/kis/news/${code}`);
      const data = await res.json();
      return data;
    } catch (e) { return []; }
  };

  const handleSearchCode = async () => {
    if (!searchCode.trim()) return;
    const ticker = searchCode.trim();
    setIsMarketLoading(true);
    try {
      const data = await fetchStockPrice(ticker);
      if (data) {
        // Fetch depth analysis for searching ticker
        const [news, chartData, investorData] = await Promise.all([
          fetchStockNews(ticker),
          fetch(`/api/kis/chart/${ticker}`).then(r => r.json()),
          fetch(`/api/kis/investor/${ticker}`).then(r => r.json())
        ]);

        const newsContext = Array.isArray(news) ? news.map((n: any) => n.title).join("\n") : "";
        const chartList = Array.isArray(chartData) ? chartData : [];
        const lastDays = chartList.slice(0, 60);
        const avgVol5d = chartList.slice(0, 5).reduce((acc: number, c: any) => acc + parseInt(c.acml_vol || "0"), 0) / 5;
        const ma5 = lastDays.slice(0, 5).reduce((acc: number, c: any) => acc + parseInt(c.stck_clpr || "0"), 0) / 5;
        const ma10 = lastDays.slice(0, 10).reduce((acc: number, c: any) => acc + parseInt(c.stck_clpr || "0"), 0) / 10;
        const ma20 = lastDays.slice(0, 20).reduce((acc: number, c: any) => acc + parseInt(c.stck_clpr || "0"), 0) / 20;
        const ma60 = lastDays.slice(0, 60).reduce((acc: number, c: any) => acc + parseInt(c.stck_clpr || "0"), 0) / 60;
        const high60d = lastDays.length > 0 ? Math.max(...lastDays.map((c: any) => parseInt(c.stck_hgpr || "0"))) : data.price;
        const investorList = Array.isArray(investorData) ? investorData : [];
        const foreignBuy5d = investorList.slice(0, 5).reduce((acc: number, c: any) => acc + parseInt(c.frgn_ntby_qty || "0"), 0) * data.price; 
        const instBuy5d = investorList.slice(0, 5).reduce((acc: number, c: any) => acc + parseInt(c.orgn_ntby_qty || "0"), 0) * data.price;
        const sang30d = chartList.slice(0, 30).filter((c: any) => parseFloat(c.prdy_ctrt || "0") >= 29.5).length;
        const lastSangIdx = chartList.findIndex((c: any) => parseFloat(c.prdy_ctrt || "0") >= 29.5);
        const daysSinceLastSang = lastSangIdx === -1 ? 99 : lastSangIdx;

        const prompt = `당신은 한국 주식 전문가 '박 대표'입니다. 종목 '${data.name}'에 대해 상한가 예측 관점에서 분석해주세요.\n최근 뉴스:\n${newsContext}\nJSON format: { "reason": "...", "theme": "...", "tip": "..." }`;
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
        const result = await model.generateContent(prompt);
        const aiResponse = await result.response;
        let insight: any = { reason: "사용자 검색 기반 분석 중...", theme: "N/A", tip: "수급에 주의하세요." };
        try {
          const text = aiResponse.text() || "";
          const start = text.indexOf('{');
          const end = text.lastIndexOf('}') + 1;
          if (start !== -1 && end !== 0) {
            insight = JSON.parse(text.substring(start, end));
          }
        } catch (je) {}

        const newStock: Stock = {
          code: ticker,
          name: data.name,
          price: data.price,
          change: data.change,
          reason: insight.reason,
          theme: insight.theme,
          tip: insight.tip,
          volume: data.volume,
          scoreParams: {
            avgVolume5d, ma5, ma10, ma20, ma60, high60d, foreignBuy5d, institutionBuy5d, sanghangaCount30d: sang30d, daysSinceLastSanghanga: daysSinceLastSang
          }
        };
        setBasePrice(data.price);
        setLimitStocks(prev => [newStock, ...prev.filter(s => s.name !== newStock.name)].slice(0, 10));
        setActiveTab('market');
      } else {
        alert("종목 정보를 가져오지 못했습니다. 코드를 확인해주세요.");
      }
    } catch (e) {
      console.error("Search Error:", e);
      alert("검색 중 오류가 발생했습니다.");
    } finally {
      setIsMarketLoading(false);
    }
  };

  const fetchMarketData = async () => {
    setIsMarketLoading(true);
    fetchMarketIndex();
    try {
      // 1. Fetch ranking (Daily movers)
      const res = await fetch('/api/kis/ranking');
      const rankings = await res.json();
      
      if (rankings.error) throw new Error(rankings.error);
      if (!Array.isArray(rankings)) throw new Error("데이터를 불러오지 못했습니다.");

      // Take top 10 for analysis
      const candidates = rankings.slice(0, 10);
      const results: Stock[] = [];

      for (const stock of candidates) {
        // Parallel data collection
        const [news, chartData, investorData] = await Promise.all([
          fetchStockNews(stock.code),
          fetch(`/api/kis/chart/${stock.code}`).then(r => r.json()),
          fetch(`/api/kis/investor/${stock.code}`).then(r => r.json())
        ]);

        const newsContext = Array.isArray(news) ? news.map((n: any) => n.title).join("\n") : "";

        // Calculated stats from chart data
        const chartList = Array.isArray(chartData) ? chartData : [];
        const avgVol5d = chartList.slice(0, 5).reduce((acc: number, c: any) => acc + parseInt(c.acml_vol || "0"), 0) / 5;
        const lastDays = chartList.slice(0, 60);
        const ma5 = lastDays.slice(0, 5).reduce((acc: number, c: any) => acc + parseInt(c.stck_clpr || "0"), 0) / 5;
        const ma10 = lastDays.slice(0, 10).reduce((acc: number, c: any) => acc + parseInt(c.stck_clpr || "0"), 0) / 10;
        const ma20 = lastDays.slice(0, 20).reduce((acc: number, c: any) => acc + parseInt(c.stck_clpr || "0"), 0) / 20;
        const ma60 = lastDays.slice(0, 60).reduce((acc: number, c: any) => acc + parseInt(c.stck_clpr || "0"), 0) / 60;
        const high60d = lastDays.length > 0 ? Math.max(...lastDays.map((c: any) => parseInt(c.stck_hgpr || "0"))) : stock.price;

        // Supply info
        const investorList = Array.isArray(investorData) ? investorData : [];
        const foreignBuy5d = investorList.slice(0, 5).reduce((acc: number, c: any) => acc + parseInt(c.frgn_ntby_qty || "0"), 0) * stock.price; 
        const instBuy5d = investorList.slice(0, 5).reduce((acc: number, c: any) => acc + parseInt(c.orgn_ntby_qty || "0"), 0) * stock.price;

        // Sanghanga history
        const sang30d = chartList.slice(0, 30).filter((c: any) => parseFloat(c.prdy_ctrt || "0") >= 29.5).length;
        const lastSangIdx = chartList.findIndex((c: any) => parseFloat(c.prdy_ctrt || "0") >= 29.5);
        const daysSinceLastSang = lastSangIdx === -1 ? 99 : lastSangIdx;

        // AI Thematic Insight
        const prompt = `당신은 한국 주식 현직 데이트레이더 '박 대표'입니다.
현재 종목 '${stock.name}'이(가) ${stock.change} 급등 중이며, 가격은 ${stock.price}원입니다.
최근 관련 뉴스:\n${newsContext}\n
데이터기반 상한가 도달 예측 분석 전용으로 응답해주세요.
1. 급등의 핵심 사유 (재료의 크기: 상, 중, 하)
2. 핵심 테마 분류
3. 매매 시 주의사항
JSON format: { "reason": "...", "theme": "...", "tip": "..." }`;
        
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
        const result = await model.generateContent(prompt);
        const aiResponse = await result.response;

        let insight: any = { reason: "분석 중...", theme: "N/A", tip: "수급에 주의하세요." };
        try {
          const text = aiResponse.text() || "";
          const start = text.indexOf('{');
          const end = text.lastIndexOf('}') + 1;
          if (start !== -1 && end !== 0) {
            insight = JSON.parse(text.substring(start, end));
          }
        } catch (je) {}

        results.push({
          ...stock,
          reason: insight.reason,
          theme: insight.theme,
          tip: insight.tip,
          scoreParams: {
            avgVolume5d: avgVol5d,
            ma5: ma5,
            ma10: ma10,
            ma20: ma20,
            ma60: ma60,
            high60d: high60d,
            foreignBuy5d: foreignBuy5d,
            institutionBuy5d: instBuy5d,
            sanghangaCount30d: sang30d,
            daysSinceLastSanghanga: daysSinceLastSang
          }
        });
      }

      setLimitStocks(results);
      setLastUpdated(new Date().toLocaleTimeString('ko-KR'));
    } catch (e: any) {
      console.error(e);
      alert(`시장 데이터를 가져오는 중 오류가 발생했습니다: ${e.message}`);
    } finally {
      setIsMarketLoading(false);
    }
  };

  // Auto-fetch index on tab change
  useEffect(() => {
    if (activeTab === 'market') {
      fetchMarketData();
    }
  }, [activeTab]);

  const startTrade = async () => {
    if (!user) return;
    const newTrade = {
      userId: user.uid,
      stockName: basePrice === 30000 ? "신규 종목" : (limitStocks.find(s => s.price === basePrice)?.name || "신규 종목"),
      entryBasis: basePrice,
      initialAmount: initialBuyAmount,
      multiplier: multiplier,
      dropRate: dropRate,
      targetProfit: targetProfit,
      maxSteps: maxSteps,
      buyMethod: buyMethod,
      status: 'ACTIVE',
      currentRound: 1,
      totalAmount: initialBuyAmount,
      avgPrice: basePrice,
      createdAt: Timestamp.now(),
      steps: simulation.map(s => ({ ...s, isTriggered: s.round === 1 }))
    };
    try {
      await addDoc(collection(db, 'trades'), newTrade);
      setActiveTab('simulation');
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'trades');
    }
  };

  const toggleStep = async (tradeId: string, roundIndex: number) => {
    const trade = activeTrades.find(t => t.id === tradeId);
    if (!trade) return;
    
    const newSteps = [...trade.steps];
    newSteps[roundIndex].isTriggered = !newSteps[roundIndex].isTriggered;
    
    // Recalculate totals
    let cumAmount = 0;
    let cumQty = 0;
    let maxRound = 0;
    newSteps.forEach((s, idx) => {
      if (s.isTriggered) {
        cumAmount += s.buyAmount;
        cumQty += (s.buyAmount * 10000) / s.buyPrice;
        maxRound = idx + 1;
      }
    });

    const avgPrice = (cumAmount * 10000) / cumQty;
    
    try {
      await updateDoc(doc(db, 'trades', tradeId), {
        steps: newSteps,
        totalAmount: cumAmount,
        avgPrice: avgPrice,
        currentRound: maxRound
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, 'trades');
    }
  };

  const closeTrade = async (tradeId: string, sellPrice: number) => {
    const trade = activeTrades.find(t => t.id === tradeId);
    if (!trade) return;

    const realizedPnL = (sellPrice - trade.avgPrice) * ((trade.totalAmount * 10000) / trade.avgPrice);
    
    try {
      await updateDoc(doc(db, 'trades', tradeId), {
        status: 'CLOSED',
        closedAt: Timestamp.now(),
        sellPrice: sellPrice,
        realizedPnL: realizedPnL
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, 'trades');
    }
  };

  const sendMessage = async (text: string = input) => {
    if (!text.trim() || isAiLoading) return;
    setMessages(prev => [...prev, { role: 'user', text }]);
    setInput('');
    setIsAiLoading(true);

    try {
      const prompt = `주식 상한가 전문가 '박 대표'입니다. 질문: ${text}. 상황에 맞춰 10년 트레이딩 노하우를 담아 답변해주세요.`;
      const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
      const result = await model.generateContent(prompt);
      const response = await result.response;
      setMessages(prev => [...prev, { role: 'model', text: response.text().replace(/\*\*/g, '') }]);
    } catch (e) {
      setMessages(prev => [...prev, { role: 'model', text: "네트워크 오류" }]);
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleStockClick = (stock: Stock) => {
    setSelectedStock(stock);
    setActiveTab('orderbook');
    fetchOrderbook(stock.code);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-indigo-100 overflow-x-hidden">
      {/* Desktop Persistent Nav bar */}
      <nav className="fixed top-0 left-0 right-0 z-[100] bg-white/80 backdrop-blur-xl border-b border-slate-200 lg:px-12 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-10">
          <div className="flex items-center gap-3 group cursor-pointer" onClick={() => setActiveTab('home')}>
            <div className="w-10 h-10 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-100 group-hover:scale-110 transition-transform">
              <ShieldAlert className="w-6 h-6 text-white" />
            </div>
            <div>
              <span className="block text-base font-black tracking-tighter leading-none">리미트마스터(LIMITMASTER)</span>
              <div className="flex items-center gap-1.5 mt-1">
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                <span className="text-[9px] font-black text-indigo-500 uppercase tracking-widest">마감 전 AI(Pre-Close AI)</span>
              </div>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-8">
            <NavButton active={activeTab === 'market'} onClick={() => setActiveTab('market')} label="상한가 포착(SCANNER)" title="실시간 상한가 탐지 및 종목 스캔" icon={<Search size={16} />} />
            <NavButton active={activeTab === 'history'} onClick={() => setActiveTab('history')} label="투자 기록(LOGS)" title="과거 매매 내역 및 수익률 분석" icon={<History size={16} />} />
          </div>
        </div>

        <div className="flex items-center gap-4">
           {user ? (
             <div className="flex items-center gap-4">
               <div className="hidden md:block text-right">
                 <span className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">{user.displayName}</span>
                 <span className="block text-[9px] font-bold text-emerald-500 uppercase">인증됨(Authenticated)</span>
               </div>
               <button onClick={handleLogout} className="p-3 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 rounded-2xl transition-colors">
                 <LogOut size={18} />
               </button>
             </div>
           ) : (
             <button onClick={handleLogin} className="flex px-6 py-3 bg-indigo-600 text-white rounded-2xl text-xs font-black tracking-widest hover:bg-indigo-700 shadow-xl shadow-indigo-100 transition-all uppercase items-center gap-2">
               <LogIn size={16} /> 로그인(Login)
             </button>
           )}
        </div>
      </nav>

      {/* Main Container */}
      <main className="flex-1 flex flex-col pt-24 pb-20 lg:pb-0">
        
        <AnimatePresence mode="wait">
          {activeTab === 'home' && (
            <motion.div 
              key="home"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col items-center"
            >
              {/* Hero Section */}
              <section className="w-full flex flex-col items-center justify-center py-28 md:py-48 px-6 text-center space-y-12 max-w-7xl mx-auto">
                 <motion.div 
                   initial={{ y: 20, opacity: 0 }}
                   animate={{ y: 0, opacity: 1 }}
                   className="inline-flex items-center gap-2.5 bg-indigo-50/80 px-5 py-2.5 rounded-full border border-indigo-100/50 backdrop-blur-sm"
                 >
                   <div className="w-2 h-2 bg-indigo-600 rounded-full animate-pulse shadow-[0_0_8px_rgba(79,70,229,0.5)]" />
                   <span className="text-[11px] font-extrabold text-indigo-600 uppercase tracking-widest">차세대 주식 지능(Next-Gen Intelligence)</span>
                 </motion.div>

                 <motion.h1 
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.1 }}
                    className="text-6xl md:text-9xl font-black tracking-tight text-slate-900 leading-[0.95]"
                  >
                    1-3일 내 상한가,<br />
                    <span className="text-indigo-600">미리 예측합니다</span>
                 </motion.h1>

                 <motion.p 
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.2 }}
                    className="max-w-2xl text-xl md:text-2xl font-medium text-slate-600/90 leading-relaxed tracking-tight"
                  >
                    이미 상한가 간 종목은 늦습니다. 세력의 수급 에너지와 차트 패턴을 정밀 분석하여 상한가 도달 후보 종목을 선제적으로 발굴합니다.
                 </motion.p>

                 <motion.div 
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.3 }}
                    className="flex flex-col md:flex-row gap-6 pt-8"
                  >
                   <button 
                      onClick={() => setActiveTab('market')}
                      className="px-12 py-5 bg-indigo-600 text-white rounded-[2rem] text-sm font-black tracking-[0.1em] hover:bg-slate-900 shadow-2xl shadow-indigo-200 transition-all flex items-center gap-3 group uppercase"
                    >
                     실시간 거래 시작(Start Trading Live) <ArrowRight className="w-4 h-4 group-hover:translate-x-2 transition-transform" />
                   </button>
                   <button 
                      onClick={() => setActiveTab('simulation')}
                      className="px-12 py-5 bg-white text-slate-900 border border-slate-200 rounded-[2rem] text-sm font-black tracking-[0.1em] hover:bg-slate-50 transition-all uppercase"
                    >
                     전략 테스트(Test Strategy)
                   </button>
                 </motion.div>

                 <motion.div 
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}
                    className="pt-20 grid grid-cols-2 md:grid-cols-4 gap-12 border-t border-slate-100 w-full"
                  >
                   <FeatureBox label="상한가 예측(Upper Limit Prediction)" icon={<Search />} val="강력 후보 종목 매일 추출" title="향후 1-3일 내 상한가 도달 가능성이 높은 종목을 예측합니다." />
                   <FeatureBox label="인공지능 코어(AI Logic)" icon={<BrainCircuit />} val="Gemini 1.5 연산" title="최신 인공지능이 종목의 모멘텀을 심층 분석합니다." />
                   <FeatureBox label="백테스팅 연구(Backtesting)" icon={<TrendingUp />} val="과거 적중률 기반 검증" title="과거 데이터를 바탕으로 예측 모델의 신뢰도를 검증합니다." />
                   <FeatureBox label="멀티 디바이스(Mobile Ready)" icon={< Globe />} val="PWA 환경 최적화" title="모바일과 데스크톱 어디서든 끊김 없는 운용이 가능합니다." />
                 </motion.div>
              </section>

              {/* Bento Grid Features */}
              <section className="w-full bg-slate-950 py-32 px-6">
                 <div className="max-w-7xl mx-auto space-y-20">
                    <div className="space-y-4 text-center md:text-left">
                      <h2 className="text-4xl md:text-5xl font-black text-white tracking-tight">핵심 인프라(Core Infrastructure)</h2>
                      <p className="text-slate-400 text-lg font-medium">최신 금융 공학 기법을 직관적인 인터페이스에 담았습니다.</p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                       <BentoCard title="상한가 예측 엔진(Prediction Engine)" desc="세력의 수급 에너지와 차트 패턴을 정밀 분석하여, 상한가 도달 전 최적의 진입 시점을 발굴합니다." icon={<Sparkles />} />
                       <BentoCard title="스마트 전략 오더(Strategy Logic)" desc="예측된 종목에 대해 마틴게일 기반의 정밀 베팅으로 손익비가 극대화된 매매 시나리오를 제시합니다." icon={<RefreshCcw />} />
                       <BentoCard title="리스크 가드(Risk Boundary)" desc="계좌 시드 대비 투입 비중과 최대 낙폭(MDD)을 실시간 모니터링하여 안정적인 자산 운용을 돕습니다." icon={<ShieldAlert />} />
                    </div>
                 </div>
              </section>

              {/* Footer */}
              <footer className="w-full py-20 px-6 border-t border-slate-100 bg-white">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-10">
                  <div className="flex items-center gap-3">
                    <ShieldAlert className="w-6 h-6 text-indigo-600" />
                    <span className="text-lg font-black tracking-tighter">상한가 예측기 PRO(S-PREDICTOR)</span>
                  </div>
                  <div className="flex gap-10 text-xs font-bold text-slate-400 uppercase tracking-widest">
                    <button onClick={() => setActiveTab('privacy')} className="hover:text-indigo-600 transition-colors">개인정보처리방침(Privacy)</button>
                    <button onClick={() => setActiveTab('terms')} className="hover:text-indigo-600 transition-colors">이용약관(Terms)</button>
                    <button onClick={() => setActiveTab('about')} className="hover:text-indigo-600 transition-colors">서비스 소개(About)</button>
                    <button onClick={() => setActiveTab('contact')} className="hover:text-indigo-600 transition-colors">고객 지원(Contact)</button>
                  </div>
                  <div className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em]">© 2026 QUANTUM ENGINE CORP.</div>
                </div>
              </footer>
            </motion.div>
          )}

          {activeTab !== 'home' && (
            <motion.div 
              key="app"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col lg:flex-row h-full"
            >
               {/* Fixed Settings Drawer for App Views */}
               <AnimatePresence>
                {isSettingsOpen && (
                  <>
                    <motion.div 
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      onClick={() => setIsSettingsOpen(false)}
                      className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[110] lg:hidden"
                    />
                    <motion.aside 
                      initial={{ x: -400 }} animate={{ x: 0 }} exit={{ x: -400 }}
                      className="fixed inset-y-0 left-0 w-80 bg-white z-[120] p-8 flex flex-col border-r border-slate-200 overflow-y-auto scrollbar-hide"
                    >
                      <button onClick={() => setIsSettingsOpen(false)} className="self-end p-2 bg-slate-50 rounded-full mb-8 lg:hidden">
                        <ChevronLeft />
                      </button>
                      <div className="space-y-10">
                        <DrawerSection title="운용 파라미터(Strategy Setup)" icon={<Layers size={14} />}>
                          <InputRow label="기준가" unit="원" value={basePrice} onChange={setBasePrice} step={100} desc="매매의 기준이 되는 현재가 또는 진입 목표가입니다." />
                          <InputRow label="1회 베팅액" unit="만" value={initialBuyAmount} onChange={setInitialBuyAmount} step={10} desc="첫 진입 시 투입할 원금 규모입니다." />
                        </DrawerSection>
                        <DrawerSection title="알고리즘 로직(Management Logic)" icon={<RefreshCcw size={14} />}>
                          <div className="bg-slate-100 p-1.5 rounded-2xl flex mb-6">
                            {Object.values(BuyMethod).map((m) => (
                              <button key={m} onClick={() => setBuyMethod(m)} title={m === BuyMethod.FIXED ? "매 회차 동일 금액 매수" : "이전 회차의 배수로 매수하여 평단 관리"} className={cn("flex-1 py-3 text-[10px] font-black rounded-xl transition-all uppercase", buyMethod === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-400")}>{m}</button>
                            ))}
                          </div>
                          {buyMethod === BuyMethod.MARTINGALE && <InputRow label="마틴 배수" unit="X" value={multiplier} onChange={setMultiplier} step={0.1} desc="다음 회차 매수 시 이전 회차 대비 투입 배율입니다." />}
                          <InputRow label="하락폭" unit="%" value={dropRate} onChange={setDropRate} step={1} desc="추가 매수(물타기)를 실행할 가격 하락 지점입니다." />
                        </DrawerSection>
                        <DrawerSection title="리스크 제약 조건(Portfolio Constraints)" icon={<Lock size={14} />}>
                          <InputRow label="총 가용 시드" unit="만" value={accountSize} onChange={setAccountSize} step={100} desc="해당 전략에 배정할 수 있는 최대 계좌 자산입니다." />
                          <InputRow label="목표 수익" unit="%" value={targetProfit} onChange={setTargetProfit} step={0.5} desc="전략 종료(청산)를 위한 목표 익절 수익률입니다." />
                        </DrawerSection>
                      </div>
                    </motion.aside>
                  </>
                )}
               </AnimatePresence>

               {/* View Content Area */}
               <div className="flex-1 flex flex-col overflow-hidden">
                  {/* Desktop Only Stats Bar for App Views */}
                  <div className="hidden lg:grid grid-cols-4 bg-white border-b border-slate-200 divide-x divide-slate-100 h-28">
                    <AppStat label="계좌 리스크(Portfolio MDD)" val={formatPercent(accountRisk)} sub="최대 손실 예상치" title="현재 설정된 분할 매수 시나리오에서 발생 가능한 최대 낙폭" color={accountRisk > 20 ? 'rose' : 'slate'} />
                    <AppStat label="운용 규모(Total Volume)" val={formatManwon(totalInvested)} sub="포지션 종료시 총 투입" title="마지막 회차까지 매수 시 투입되는 총 자산 규모" />
                    <AppStat label="탈출 반등치(Target Recovery)" val={formatPercent(lastStep.requiredBounce)} sub="익절 전환 포인트" title="수익으로 전환되기 위해 필요한 최소 반등 수익률" color="emerald" />
                    <AppStat label="목표 평단(Final Basis)" val={formatKrw(lastStep.avgPrice)} sub="합성 평균 단가" title="최종 분할 매수 완료 시의 예상 평균 매수 단가" color="indigo" />
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 md:p-12 scrollbar-hide space-y-12">
                     <AnimatePresence mode="wait">
                        {activeTab === 'market' && (
                          <motion.div key="market" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="space-y-10">
                             
                             {/* Market Pulse Index Widget */}
                             {marketIndex && marketIndex.kospi && marketIndex.kosdaq && (
                               <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
                                  <div className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm flex flex-col gap-2">
                                     <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">KOSPI 종합</span>
                                     <div className="flex items-baseline gap-3">
                                        <span className="text-2xl font-black text-slate-900">{parseFloat(marketIndex.kospi.price || '0').toLocaleString()}</span>
                                        <span className={`text-xs font-black ${parseFloat(marketIndex.kospi.change || '0') >= 0 ? 'text-rose-500' : 'text-indigo-500'}`}>
                                           {parseFloat(marketIndex.kospi.change || '0') >= 0 ? '▲' : '▼'} {marketIndex.kospi.change || '0'}%
                                        </span>
                                     </div>
                                  </div>
                                  <div className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm flex flex-col gap-2">
                                     <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">KOSDAQ 종합</span>
                                     <div className="flex items-baseline gap-3">
                                        <span className="text-2xl font-black text-slate-900">{parseFloat(marketIndex.kosdaq.price || '0').toLocaleString()}</span>
                                        <span className={`text-xs font-black ${parseFloat(marketIndex.kosdaq.change || '0') >= 0 ? 'text-rose-500' : 'text-indigo-500'}`}>
                                           {parseFloat(marketIndex.kosdaq.change || '0') >= 0 ? '▲' : '▼'} {marketIndex.kosdaq.change || '0'}%
                                        </span>
                                     </div>
                                  </div>
                               </div>
                             )}

                             <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 px-1">
                                <div>
                                   <h2 className="text-3xl font-black text-slate-900 tracking-tight uppercase">후보 스캐너(Predictor Scanner)</h2>
                                   <p className="text-slate-400 font-medium mt-2">한국 거래소 실시간 등락률 순위 기반 전문 테마 분석</p>
                                </div>
                                <div className="flex flex-col md:flex-row gap-4 items-center">
                                   <div className="relative group">
                                      <input 
                                         type="text" 
                                         placeholder="종목 코드 입력(e.g. 005930)" 
                                         value={searchCode}
                                         onChange={(e) => setSearchCode(e.target.value)}
                                         onKeyDown={(e) => e.key === 'Enter' && handleSearchCode()}
                                         className="pl-12 pr-6 py-4 bg-white border border-slate-200 rounded-2xl text-xs font-bold focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none w-64 transition-all"
                                      />
                                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={16} />
                                   </div>
                                   <button 
                                     onClick={fetchMarketData}
                                     disabled={isMarketLoading}
                                     className="px-8 py-4 bg-slate-900 text-white rounded-[1.5rem] font-bold text-xs flex items-center gap-2 hover:scale-105 transition-all shadow-xl shadow-slate-200"
                                   >
                                      {isMarketLoading ? <Loader2 className="animate-spin" /> : <RefreshCcw size={16} />} 스캐너 갱신(REFRESH SCANNER)
                                   </button>
                                </div>
                             </div>

                             <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
                                {limitStocks.length > 0 ? limitStocks.map((s, i) => (
                                  <StockCard key={i} stock={s} onClick={handleStockClick} />
                                )) : (
                                  <div className="col-span-full py-32 flex flex-col items-center justify-center border-4 border-dashed border-slate-200 rounded-[3rem] text-slate-300">
                                     <MousePointer2 className="w-12 h-12 mb-4" />
                                     <span className="font-black uppercase tracking-widest text-sm">스캐너 대기 중(Scanner Idle)</span>
                                     <p className="text-xs font-bold mt-2">우측 상단 버튼을 눌러 오늘 상한가 종목을 가져오세요.</p>
                                  </div>
                                )}
                             </div>
                          </motion.div>
                        )}

                        {activeTab === 'orderbook' && (
                          <motion.div key="orderbook" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="space-y-8 max-w-5xl mx-auto">
                            <div className="flex justify-between items-center bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
                              <div>
                                <h2 className="text-3xl font-black text-slate-900 tracking-tight uppercase">호가 잔량 분석(DEPTH)</h2>
                                <p className="text-slate-400 font-bold mt-1">종목: <span className="text-indigo-600 font-black">{selectedStock?.name || '분석할 종목을 선택하세요'}</span></p>
                              </div>
                              {selectedStock && (
                                <button onClick={() => fetchOrderbook(selectedStock.code)} className="p-4 bg-indigo-600 text-white rounded-2xl hover:bg-slate-900 transition-all flex items-center gap-2 group">
                                  <RefreshCcw size={18} className="group-hover:rotate-180 transition-transform duration-500" />
                                </button>
                              )}
                            </div>
                            {orderbook?.hoga ? (
                               <div className="bg-white rounded-[3rem] border border-slate-200 p-8 shadow-sm">
                                  {/* Hoga Content */}
                                  <div className="grid grid-cols-2 gap-4 h-96 overflow-y-auto">
                                     <div className="space-y-1">
                                        {[10,9,8,7,6,5,4,3,2,1].map(i => <div key={i} className="h-10 bg-blue-50 flex items-center px-4 justify-between rounded-lg"><span className="text-[10px] font-black">{formatKrw(orderbook.hoga[`askp${i}`] || 0)}</span><span className="text-[10px] text-blue-500">{(orderbook.hoga[`askp_rsqn${i}`] || 0).toLocaleString()}</span></div>)}
                                     </div>
                                     <div className="space-y-1">
                                        {[1,2,3,4,5,6,7,8,9,10].map(i => <div key={i} className="h-10 bg-rose-50 flex items-center px-4 justify-between rounded-lg"><span className="text-[10px] font-black">{formatKrw(orderbook.hoga[`bidp${i}`] || 0)}</span><span className="text-[10px] text-rose-500">{(orderbook.hoga[`bidp_rsqn${i}`] || 0).toLocaleString()}</span></div>)}
                                     </div>
                                  </div>
                               </div>
                            ) : (
                               <div className="py-20 flex flex-col items-center justify-center border-4 border-dashed border-slate-200 rounded-[3rem] text-slate-300">
                                  <BarChart3 className="w-12 h-12 mb-4" />
                                  <span>종목을 선택하고 스캔을 시작하세요</span>
                               </div>
                            )}
                          </motion.div>
                        )}

                        {activeTab === 'history' && (
                          <motion.div key="history" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="space-y-12">
                             <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                                <HistoryStat label="승률(Win Rate)" val={`${tradeHistory.length > 0 ? (tradeHistory.filter(t => t.realizedPnL > 0).length / tradeHistory.length * 100).toFixed(1) : 0}%`} icon={<Target />} />
                                <HistoryStat label="누적 수익(Accumulated PnL)" val={formatManwon(tradeHistory.reduce((acc, t) => acc + (t.realizedPnL || 0) / 10000, 0))} icon={<TrendingUp />} color="emerald" />
                                <HistoryStat label="총 트레이드(Total Trades)" val={`${tradeHistory.length}회`} icon={<History />} />
                             </div>

                             <div className="bg-white rounded-[3rem] border border-slate-200 overflow-hidden shadow-sm">
                                <div className="p-8 border-b border-slate-50 flex justify-between items-center">
                                  <h3 className="text-lg font-black uppercase tracking-tight">트레이드 기록(Trade History)</h3>
                                  <span className="text-[10px] font-bold text-slate-400">{tradeHistory.length} 트레이드 기록됨(TRADES LOGGED)</span>
                                </div>
                                <div className="overflow-x-auto">
                                   <table className="w-full text-left">
                                      <thead className="bg-slate-50/50 text-slate-400 text-[10px] font-bold uppercase tracking-widest">
                                        <tr>
                                          <th className="px-8 py-6">종목(Stock)</th>
                                          <th className="px-8 py-6">종료 일자(Exit Date)</th>
                                          <th className="px-8 py-6">최대 회차(Max Step)</th>
                                          <th className="px-8 py-6">수익(PnL)</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {tradeHistory.map((t, i) => (
                                          <tr key={i} className="hover:bg-slate-50/30 transition-colors">
                                            <td className="px-8 py-6 font-black text-slate-900">{t.stockName}</td>
                                            <td className="px-8 py-6 text-xs text-slate-400 font-medium">{t.closedAt?.toDate().toLocaleDateString()}</td>
                                            <td className="px-8 py-6 font-bold text-slate-600">{t.currentRound}</td>
                                            <td className={cn("px-8 py-6 font-black", t.realizedPnL >= 0 ? "text-rose-500" : "text-indigo-500")}>
                                              {t.realizedPnL >= 0 ? '+' : ''}{formatKrw(t.realizedPnL)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                   </table>
                                </div>
                             </div>

                             <div className="bg-white rounded-[3rem] p-10 border border-slate-200 shadow-sm h-[400px]">
                                <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-8">수익 궤적(PnL Trajectory)</h3>
                                <ResponsiveContainer width="100%" height="100%">
                                   <LineChart data={tradeHistory.slice().reverse()}>
                                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                                      <XAxis dataKey="closedAt" hide />
                                      <YAxis tick={{ fontSize: 10, fontWeight: 700 }} />
                                      <Tooltip />
                                      <Line type="monotone" dataKey="realizedPnL" stroke="#6366f1" strokeWidth={3} dot={{ r: 4, fill: '#6366f1' }} activeDot={{ r: 6 }} />
                                   </LineChart>
                                </ResponsiveContainer>
                             </div>
                          </motion.div>
                        )}

                        {activeTab === 'ai' && (
                          <motion.div key="ai" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex-1 flex flex-col max-w-5xl mx-auto h-[70vh]">
                             <h2 className="text-3xl font-black text-slate-900 tracking-tight uppercase mb-8">AI 전략 대화(Advisor Chat)</h2>
                             <div className="flex-1 bg-white rounded-[3rem] border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
                                <div className="p-8 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
                                  <div className="flex items-center gap-3"><div className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse" /><span className="text-[10px] font-black uppercase tracking-[0.2em] opacity-40">전문가 코어 온라인(Expert Core Online)</span></div>
                                  {(isAiLoading || isAiSearching) && <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />}
                                </div>
                                <div className="flex-1 overflow-y-auto p-10 space-y-10 scrollbar-hide">
                                   {messages.map((m, i) => (
                                     <div key={i} className={cn("flex flex-col", m.role === 'user' ? "items-end" : "items-start")}>
                                       <div className={cn("max-w-[75%] p-7 rounded-[2.5rem] text-base font-medium leading-relaxed shadow-lg", m.role === 'user' ? "bg-indigo-600 text-white rounded-tr-none shadow-indigo-100" : "bg-white text-slate-800 rounded-tl-none border border-slate-100 uppercase-none")}>
                                          {m.text.split('\n').map((line, idx) => (<React.Fragment key={idx}>{line}<br/></React.Fragment>))}
                                       </div>
                                       <span className="text-[9px] font-black text-slate-400 mt-3 uppercase tracking-widest px-4">{m.role === 'user' ? "트레이더(TRADER)" : "G-CORE 어드바이저(Advisor)"}</span>
                                     </div>
                                   ))}
                                   <div ref={chatEndRef} />
                                </div>
                                <div className="p-8 bg-white border-t border-slate-50">
                                   <div className="flex gap-4 p-2 bg-slate-100 rounded-[2rem] border border-slate-200">
                                      <input type="text" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()} placeholder="분석 요청 메시지를 입력하세요..." className="flex-1 bg-transparent px-6 py-4 text-sm font-medium focus:outline-none" />
                                      <button onClick={() => sendMessage()} disabled={isAiLoading || !input.trim()} className="w-14 h-14 bg-indigo-600 text-white rounded-[1.5rem] flex items-center justify-center hover:scale-105 transition-all shadow-xl shadow-indigo-100">
                                         {isAiLoading ? <Loader2 className="animate-spin" /> : <Send size={20} />}
                                      </button>
                                   </div>
                                </div>
                             </div>
                          </motion.div>
                        )}

                        {(activeTab === 'privacy' || activeTab === 'terms' || activeTab === 'about' || activeTab === 'contact') && (
                          <motion.article 
                            key="legal" 
                            initial={{ y: 20, opacity: 0 }} 
                            animate={{ y: 0, opacity: 1 }} 
                            className="max-w-4xl mx-auto bg-white rounded-[3rem] p-12 md:p-20 shadow-xl border border-slate-100 mb-20"
                          >
                            <header className="mb-12">
                              <h1 className="text-4xl font-black text-slate-900 mb-4 tracking-tight">
                                {activeTab === 'privacy' && "개인정보처리방침 (Privacy Policy)"}
                                {activeTab === 'terms' && "서비스 이용약관 (Terms of Service)"}
                                {activeTab === 'about' && "리미트마스터 서비스 소개 (About Us)"}
                                {activeTab === 'contact' && "고객 지원 및 비즈니스 문의 (Contact)"}
                              </h1>
                              <p className="text-slate-400 font-bold uppercase text-xs tracking-widest text-right">최종 업데이트: 2026.04.25</p>
                            </header>

                            <div className="prose prose-slate max-w-none text-slate-600 leading-relaxed space-y-12">
                               {activeTab === 'privacy' && (
                                 <>
                                   <section>
                                     <h2 className="text-2xl font-black text-slate-900 mb-6">1. 개인정보 처리방침의 목적</h2>
                                     <p>리미트마스터(이하 '회사')는 주식 분석 및 마틴게일 시뮬레이션 서비스(이하 '서비스')를 제공함에 있어 이용자의 개인정보 수집·이용·제공 및 보호에 관한 사항을 중요하게 인지하며, 관련 법령을 준수하고 있습니다. 본 처리방침은 이용자의 권익을 보호하고 서비스의 신뢰성을 확보하는 데 그 목적이 있습니다.</p>
                                   </section>
                                   <section>
                                     <h2 className="text-2xl font-black text-slate-900 mb-6">2. 수집하는 개인정보 항목</h2>
                                     <p>회사는 서비스의 안정적 운영과 개인별 맞춤형 분석 데이터를 제공하기 위해 최소한의 정보만을 수집합니다.</p>
                                     <div className="bg-slate-50 p-8 rounded-3xl mt-6">
                                       <ul className="list-disc pl-6 space-y-3">
                                         <li><strong>필수 연동 정보:</strong> 구글 소셜 로그인 연동 시 제공되는 이름, 이메일 주소, 프로필 이미지 정보</li>
                                         <li><strong>시스템 자동 수집:</strong> 접속 IP 주소, 쿠키(Cookie), 서비스 이용 기록, 접속 기기 종류 및 운영체제 정보</li>
                                         <li><strong>분석용 고유 데이터:</strong> 사용자가 시뮬레이션에 입력한 종목명, 매수단가, 비중 설정값 및 AI 챗봇과의 상담 내역</li>
                                       </ul>
                                     </div>
                                   </section>
                                   <section>
                                     <h2 className="text-2xl font-black text-slate-900 mb-6">3. 개인정보의 이용 및 보유 기간</h2>
                                     <p>수집된 개인정보는 사용자의 개인화된 시나리오 보존과 시장 분석 알림 서비스 제공을 위해 활용됩니다. 원칙적으로 회원 탈퇴 시 모든 데이터는 지체 없이 파기되나, 부정 이용 방지를 위한 로그 기록은 관계 법령에 의거하여 3개월간 보관됩니다.</p>
                                   </section>
                                 </>
                               )}

                               {activeTab === 'terms' && (
                                 <>
                                   <section>
                                     <h2 className="text-2xl font-black text-slate-900 mb-6">1. 서비스 이용 및 책임 한계</h2>
                                     <p>리미트마스터는 주식 시장의 데이터를 확률적으로 분석하여 투자자에게 참고용 정보를 제공하는 소프트웨어입니다. 회사는 어떠한 경우에도 증권 매매를 대행하거나 수익을 보장하지 않습니다.</p>
                                   </section>
                                   <section>
                                     <h2 className="text-2xl font-black text-slate-900 mb-6">2. 투자 위험 고지 (Risk Disclaimer)</h2>
                                     <div className="p-10 bg-indigo-50 border-l-[6px] border-indigo-600 rounded-3xl">
                                        <p className="font-extrabold text-indigo-900 text-lg leading-relaxed mb-4 uppercase tracking-tight">[경고: 원금 손실 위험 고지]</p>
                                        <p className="font-medium text-slate-700 leading-loose">모든 주식 투자와 시뮬레이션 결과는 사용자의 자산 상황과 시장의 변동성에 따라 상이할 수 있습니다. 과거의 성과 데이터가 미래의 수익을 담보하지 않으며, 투자로 인해 발생하는 모든 수익과 손실의 책임은 투자자 본인에게 귀속됩니다. 신중한 투자 결전을 권고드립니다.</p>
                                     </div>
                                   </section>
                                   <section>
                                     <h2 className="text-2xl font-black text-slate-900 mb-6">3. 알고리즘 저작권</h2>
                                     <p>박 대표의 트레이딩 노하우를 바탕으로 설계된 리미트마스터의 마틴게일 합성 단가 계산 알고리즘 및 AI 이슈 분석 로직에 대한 지적재산권은 회사에 있습니다. 사용자는 서비스를 이용함으로써 얻은 정보를 영리 목적으로 복제하거나 외부에 배포할 수 없습니다.</p>
                                   </section>
                                 </>
                               )}

                               {activeTab === 'about' && (
                                 <>
                                   <section className="space-y-8">
                                     <h2 className="text-3xl font-black text-slate-900 tracking-tight">수치가 만드는 투자 혁명, 리미트마스터</h2>
                                     <p className="text-lg text-slate-600 leading-loose">리미트마스터(LIMITMASTER)는 단순한 보조 지표를 넘어, 시장의 에너지가 폭발하는 '상한가' 종목의 눌림목 구간을 정밀하게 타격하는 퀀트 분석 시스템입니다. 우리는 개미 투자자들이 시장의 공포에 휩쓸리지 않고, 철저히 수치화된 평단가 관리 전략으로 승리할 수 있는 최적의 환경을 제공합니다.</p>
                                     
                                     <div className="grid grid-cols-1 md:grid-cols-2 gap-8 py-8">
                                        <div className="bg-slate-50 p-12 rounded-[3.5rem] border border-slate-100 hover:bg-white hover:shadow-2xl transition-all duration-500 group">
                                           <div className="w-14 h-14 bg-indigo-600 rounded-2xl flex items-center justify-center text-white mb-8 group-hover:scale-110 transition-transform"><TrendingUp size={28} /></div>
                                           <h4 className="text-2xl font-black text-slate-900 mb-4">박 대표의 10년 노하우</h4>
                                           <p className="text-base text-slate-500 leading-relaxed font-medium">수만 번의 매매 데이터를 통해 검증된 '상한가 3단계 복구 알고리즘'을 탑재했습니다. 하락장에서도 평단가를 효과적으로 관리하여 수익권 회복 지점을 과학적으로 산출합니다.</p>
                                        </div>
                                        <div className="bg-slate-50 p-12 rounded-[3.5rem] border border-slate-100 hover:bg-white hover:shadow-2xl transition-all duration-500 group">
                                           <div className="w-14 h-14 bg-emerald-600 rounded-2xl flex items-center justify-center text-white mb-8 group-hover:scale-110 transition-transform"><Sparkles size={28} /></div>
                                           <h4 className="text-2xl font-black text-slate-900 mb-4">Gemini 1.5 인사이트</h4>
                                           <p className="text-base text-slate-500 leading-relaxed font-medium">단순 차트나 호가창을 넘어 구글의 최신 AI 모델인 Gemini를 활용하여 당일 종목의 뉴스 재료와 시장 테마의 지속성을 딥러닝 기반으로 분석합니다.</p>
                                        </div>
                                     </div>
                                   </section>
                                 </>
                               )}

                               {activeTab === 'contact' && (
                                 <>
                                   <section className="space-y-12">
                                     <div className="bg-slate-900 rounded-[3.5rem] p-12 text-white flex flex-col md:flex-row items-center gap-12 overflow-hidden relative">
                                        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/20 blur-[100px] rounded-full" />
                                        <div className="relative z-10 hidden md:block">
                                           <div className="w-24 h-24 bg-white/10 rounded-[2rem] flex items-center justify-center border border-white/20 backdrop-blur-md">
                                              <Mail className="w-10 h-10 text-indigo-400" />
                                           </div>
                                        </div>
                                        <div className="relative z-10">
                                           <h3 className="text-3xl font-black mb-4 tracking-tight uppercase">LIMITMASTER Help Center</h3>
                                           <p className="text-slate-400 text-lg leading-relaxed font-medium">서비스 제휴, 상용 솔루션 연동 및 기술 지원 관련 문의는 공식 이메일을 이용해 주시기 바랍니다. 모든 문의는 비즈니스 시간 기준 24시간 이내에 답변드립니다.</p>
                                           <div className="mt-10 flex flex-wrap gap-4">
                                              <div className="px-10 py-5 bg-indigo-600 rounded-2.5xl font-black text-xl hover:bg-indigo-500 transition-all cursor-pointer">admin@limitmaster.ai</div>
                                              <div className="px-10 py-5 bg-white/5 border border-white/10 rounded-2.5xl font-black text-lg backdrop-blur-sm">SUPPORT: 09:00 - 18:00 (KST)</div>
                                           </div>
                                        </div>
                                     </div>
                                     
                                     <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                                       <div className="p-12 border border-slate-100 rounded-[3rem] bg-indigo-50/30">
                                          <h4 className="text-indigo-600 font-extrabold mb-8 uppercase text-xs tracking-[0.2em]">Biz Information</h4>
                                          <ul className="space-y-6">
                                            <li className="flex justify-between items-center border-b border-indigo-100/50 pb-4"><span className="text-slate-400 font-bold uppercase text-[10px]">Director</span> <span className="text-slate-900 font-black text-lg">박준형 (Park J. H.)</span></li>
                                            <li className="flex justify-between items-center border-b border-indigo-100/50 pb-4"><span className="text-slate-400 font-bold uppercase text-[10px]">Business Name</span> <span className="text-slate-900 font-black text-lg">QUANTUM ENGINE CORP.</span></li>
                                            <li className="flex justify-between items-center"><span className="text-slate-400 font-bold uppercase text-[10px]">HQ Location</span> <span className="text-slate-900 font-bold text-sm text-right">서울 영등포구 IFC TWO</span></li>
                                          </ul>
                                       </div>
                                       <div className="p-12 border border-slate-100 rounded-[3rem] bg-emerald-50/30">
                                          <h4 className="text-emerald-600 font-extrabold mb-8 uppercase text-xs tracking-[0.2em]">Contact & Logs</h4>
                                          <ul className="space-y-6">
                                            <li className="flex justify-between items-center border-b border-emerald-100/50 pb-4"><span className="text-slate-400 font-bold uppercase text-[10px]">Tech Support</span> <span className="text-slate-900 font-black">support@limitmaster.ai</span></li>
                                            <li className="flex justify-between items-center border-b border-emerald-100/50 pb-4"><span className="text-slate-400 font-bold uppercase text-[10px]">AI Advisor</span> <span className="text-slate-900 font-black font-mono text-sm leading-none py-1 px-2 border border-emerald-200 rounded">24/7 ACTIVE</span></li>
                                            <li className="flex justify-between items-center"><span className="text-slate-400 font-bold uppercase text-[10px]">Official Web</span> <span className="text-indigo-600 font-black">limitmaster.ai</span></li>
                                          </ul>
                                       </div>
                                     </div>
                                   </section>
                                 </>
                               )}
                            </div>
                            
                            <footer className="mt-20 pt-10 border-t border-slate-100 flex justify-between items-center">
                              <div className="flex items-center gap-5">
                                <div className="w-12 h-12 bg-slate-900 rounded-[1.25rem] flex items-center justify-center text-white text-sm font-black shadow-2xl">LM</div>
                                <div className="flex flex-col">
                                  <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest leading-tight">© 2026 QUANTUM ENGINE CORP.</span>
                                  <span className="text-[9px] font-bold text-slate-200 uppercase tracking-tighter">Powered by LIMITMASTER Engine</span>
                                </div>
                              </div>
                              <button onClick={() => setActiveTab('home')} className="px-12 py-5 bg-indigo-600 text-white rounded-3xl text-sm font-black uppercase tracking-[0.2em] hover:bg-slate-950 hover:scale-105 transition-all shadow-xl shadow-indigo-100">대시보드로 돌아가기</button>
                            </footer>
                          </motion.article>
                        )}
                     </AnimatePresence>
                  </div>
               </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Fixed Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 h-20 bg-white/90 backdrop-blur-2xl border-t border-slate-200 lg:hidden flex items-center justify-around z-[200] px-6 pb-safe">
         <MobileNav active={activeTab === 'market'} onClick={() => setActiveTab('market')} icon={<Search />} label="포착(SCAN)" title="종목 탐색" />
         <MobileNav active={activeTab === 'orderbook'} onClick={() => setActiveTab('orderbook')} icon={<BarChart3 />} label="호가(HOGA)" title="호가 분석" />
         <MobileNav active={activeTab === 'history'} onClick={() => setActiveTab('history')} icon={<History />} label="기록(LOGS)" title="수익 기록" />
      </nav>
    </div>
  );
}

// --- Helpers ---

function NavButton({ active, onClick, label, icon, title }: any) {
  return (
    <button 
      onClick={onClick} 
      title={title}
      className={cn("flex items-center gap-2.5 h-11 px-5 rounded-1.5xl transition-all text-[13px] font-bold tracking-tight", active ? "bg-indigo-50 text-indigo-700 font-extrabold" : "text-slate-500 hover:text-slate-900 hover:bg-slate-50")}
    >
       {React.cloneElement(icon, { size: 15, strokeWidth: active ? 3 : 2.5 })}
       {label}
    </button>
  );
}

function MobileNav({ active, onClick, icon, label, title }: any) {
  return (
    <button 
      onClick={onClick} 
      title={title}
      className={cn("flex flex-col items-center gap-1.5 transition-all outline-none", active ? "text-indigo-600 -translate-y-2.5 scale-110" : "text-slate-400")}
    >
       <div className={cn("w-11 h-11 rounded-2xl flex items-center justify-center transition-all", active ? "bg-indigo-600 text-white shadow-xl shadow-indigo-200" : "bg-slate-50")}>
         {React.cloneElement(icon, { size: 20, strokeWidth: active ? 3 : 2.5 })}
       </div>
       <span className={cn("text-[10px] font-extrabold uppercase tracking-widest transition-opacity duration-300", active ? "opacity-100" : "opacity-0")}>{label}</span>
    </button>
  );
}

function FeatureBox({ label, val, icon, title }: any) {
  return (
    <div className="flex flex-col items-center gap-4 py-6" title={title}>
       <div className="w-14 h-14 bg-white rounded-2.5xl flex items-center justify-center text-indigo-600 border border-slate-100 shadow-sm transition-transform hover:scale-110">{icon}</div>
       <div className="text-[11px] font-bold text-slate-500 uppercase tracking-widest leading-none">{label}</div>
       <div className="text-[15px] font-black text-slate-900 tracking-tight">{val}</div>
    </div>
  );
}

function BentoCard({ title, desc, icon }: any) {
  return (
    <div className="bg-white/5 border border-white/10 rounded-[3rem] p-10 space-y-12 hover:bg-white/[0.08] transition-all group">
       <div className="w-14 h-14 bg-indigo-500/20 text-indigo-400 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">{icon}</div>
       <div className="space-y-4">
         <h3 className="text-2xl font-bold text-white uppercase tracking-tight">{title}</h3>
         <p className="text-slate-400 font-medium leading-relaxed text-base">{desc}</p>
       </div>
    </div>
  );
}

function DrawerSection({ title, icon, children }: any) {
  return (
    <div className="space-y-6">
       <div className="flex items-center gap-2.5 text-[11px] font-extrabold text-indigo-600 uppercase tracking-widest bg-indigo-50/50 px-3 py-1.5 rounded-lg w-fit">
         {icon} <span>{title}</span>
       </div>
       <div className="space-y-6">{children}</div>
    </div>
  );
}

function InputRow({ label, value, onChange, unit, step, desc }: any) {
  return (
    <div className="space-y-2">
       <div className="flex justify-between text-[11px] font-bold text-slate-400"><span>{label}</span> <span>{unit}</span></div>
       <input type="number" value={value} onChange={e => onChange(Number(e.target.value))} step={step} className="w-full bg-slate-100 border-transparent focus:border-indigo-500 focus:bg-white border-2 rounded-2xl py-4 px-6 text-base font-black transition-all focus:outline-none" />
       {desc && <p className="text-[9px] font-bold text-slate-400 leading-tight">{desc}</p>}
    </div>
  );
}

function AppStat({ label, val, sub, color, title }: any) {
  const styles = { 
    rose: 'text-rose-600 bg-rose-50/50', 
    indigo: 'text-indigo-600 bg-indigo-50/50', 
    emerald: 'text-emerald-700 bg-emerald-50/50', 
    slate: 'text-slate-950 bg-transparent' 
  } as any;
  return (
    <div className="flex flex-col justify-center px-10 gap-1.5" title={title}>
       <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{label}</div>
       <div className={cn("text-3xl font-black tracking-tighter", styles[color] || styles.slate)}>
         <span className={cn("px-2.5 py-0.5 rounded-xl inline-block", styles[color])}>{val}</span>
       </div>
       <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-tight">{sub}</div>
    </div>
  );
}

function StockCard({ stock, onClick }: any) {
  const isLimitPrice = stock.change.includes('29.') || stock.change.includes('30.');
  const scoreData = {
    currentPrice: stock.price,
    avgVolume5d: stock.scoreParams?.avgVolume5d || stock.volume / 2,
    volume: stock.volume,
    tradingValue: stock.value * 1000000, // Stock value is Million Won in KIS rankings slice
    ma5: stock.scoreParams?.ma5 || stock.price,
    ma10: stock.scoreParams?.ma10 || stock.price,
    ma20: stock.scoreParams?.ma20 || stock.price,
    ma60: stock.scoreParams?.ma60 || stock.price,
    marketCap: stock.marketCap || (stock.price * 1000000), 
    foreignBuy5d: stock.scoreParams?.foreignBuy5d || 0,
    institutionBuy5d: stock.scoreParams?.institutionBuy5d || 0,
    high60d: stock.scoreParams?.high60d || stock.price * 1.1,
    sanghangaCount30d: stock.scoreParams?.sanghangaCount30d || 0,
    daysSinceLastSanghanga: stock.scoreParams?.daysSinceLastSanghanga || 99
  };
   const score = calculateScore(scoreData);
   const strength = getStrengthLabel(score);

   return (
     <motion.div 
       whileHover={{ scale: 1.02 }} 
       onClick={() => onClick(stock)} 
       className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm cursor-pointer group hover:border-indigo-600 hover:shadow-2xl transition-all flex flex-col h-full relative overflow-hidden"
     >
        <div className={cn(
          "absolute top-0 right-0 px-6 py-2 rounded-bl-3xl font-black text-[10px] tracking-widest text-white shadow-lg z-10", 
          score >= 80 ? 'bg-rose-600' : score >= 65 ? 'bg-orange-500' : 'bg-slate-400'
        )}>
          PROB: {strength.confidence}%
        </div>
       <div className="flex justify-between items-start mb-6">
          <div className="flex gap-2">
            <div className={`px-3 py-1 ${score >= 80 ? 'bg-rose-50 text-rose-600' : 'bg-orange-50 text-orange-600'} text-[10px] font-black rounded-lg uppercase`}>
              {strength.expectedDays}
            </div>
            {stock.theme && stock.theme !== 'N/A' && (
              <div className="px-3 py-1 bg-indigo-50 text-indigo-600 text-[10px] font-black rounded-lg uppercase">
                #{stock.theme}
              </div>
            )}
          </div>
       </div>
       <div className="flex items-center gap-3 mb-2">
          <h3 className="text-2xl font-black text-slate-900 group-hover:text-indigo-600 transition-colors">{stock.name}</h3>
          {isLimitPrice && (
            <div className="px-2 py-0.5 bg-rose-100 text-rose-700 text-[8px] font-black rounded-full uppercase tracking-tighter flex items-center gap-1">
               <Lock size={8} /> LOCKED
            </div>
          )}
       </div>
       <div className="flex items-baseline gap-2 mb-4 text-emerald-600">
          <span className="text-2xl font-black">{formatKrw(stock.price)}</span>
          <span className={`${stock.change.startsWith('+') ? 'text-rose-500' : 'text-indigo-500'} font-black text-sm`}>{stock.change}</span>
       </div>
       <div className="mb-4 flex items-center gap-2">
          <span className={cn("text-[10px] font-black uppercase tracking-widest px-2 py-1 bg-slate-50 rounded-lg border border-slate-100", strength.color)}>
            {strength.label}
          </span>
          <span className="text-xs">{ '★'.repeat(strength.stars) }{ '☆'.repeat(3 - strength.stars) }</span>
       </div>
       <div className="flex-grow">
          <p className="text-xs font-bold text-slate-500 leading-relaxed line-clamp-3 mb-4">{stock.reason}</p>
       </div>
       
       <div className="grid grid-cols-2 gap-2 mb-6">
          <div className="p-3 bg-slate-50 rounded-xl">
             <span className="block text-[8px] font-black text-slate-400 uppercase">Entry Target</span>
             <span className="text-xs font-bold text-indigo-600">{formatKrw(stock.price * 0.98)}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
             <span className="block text-[8px] font-black text-slate-400 uppercase">Target Exit</span>
             <span className="text-xs font-bold text-emerald-600">{formatKrw(stock.price * 1.3)}</span>
          </div>
       </div>

       {stock.tip && (
         <div className="mt-auto p-4 bg-slate-50 rounded-2xl border border-slate-100">
           <div className="flex items-center gap-2 mb-1">
             <div className="w-1 h-3 bg-indigo-500 rounded-full" />
             <span className="text-[9px] font-black text-slate-400 uppercase">Strategic Insight</span>
           </div>
           <p className="text-[11px] text-indigo-600 font-bold leading-tight">{stock.tip}</p>
         </div>
       )}
       <div className="mt-8 pt-8 border-t border-slate-50 flex justify-between items-center text-[10px] font-black">
          <div className="flex flex-col gap-1">
             <span className="text-slate-300 uppercase">Vol Ratio</span>
             <span className="text-slate-600">{(stock.volume / (stock.scoreParams?.avgVolume5d || 1)).toFixed(1)}x</span>
          </div>
          <div className="flex flex-col gap-1 items-end">
             <span className="text-slate-300 uppercase">Value (M)</span>
             <span className="text-slate-600">{formatManwon(stock.value * 100)}</span>
          </div>
       </div>
    </motion.div>
  );
}

function HistoryStat({ label, val, icon, color }: any) {
  const styles = { emerald: 'text-emerald-600 bg-emerald-50', rose: 'text-rose-600 bg-rose-50', slate: 'text-indigo-600 bg-indigo-50/50' } as any;
  return (
    <div className="bg-white p-8 rounded-[3rem] border border-slate-100 shadow-sm flex items-center gap-7 group hover:shadow-xl transition-all duration-500">
       <div className={cn("w-16 h-16 rounded-2.5xl flex items-center justify-center group-hover:scale-110 transition-transform", styles[color] || styles.slate)}>{icon}</div>
       <div className="space-y-1">
          <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-widest">{label}</span>
          <span className={cn("text-3xl font-black tracking-tighter block", (color === 'emerald' || val.includes('+')) ? 'text-rose-600' : 'text-slate-900')}>{val}</span>
       </div>
    </div>
  );
}

function InsightCard({ category, date, title, desc }: any) {
  return (
    <div className="flex gap-8 group cursor-pointer items-start">
       <div className="w-24 h-24 bg-slate-50 rounded-2xl flex-shrink-0 overflow-hidden relative border border-slate-100">
          <img src={`https://images.unsplash.com/photo-1611974717482-58-cda636402422?auto=format&fit=crop&q=40&w=200&t=${title}`} alt="Thumbnail" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" referrerPolicy="no-referrer" />
       </div>
       <div className="space-y-2">
          <div className="flex items-center gap-3">
             <span className="text-[9px] font-black text-indigo-600 uppercase tracking-widest">{category}</span>
             <span className="text-[9px] font-bold text-slate-300 uppercase tracking-widest">{date}</span>
          </div>
          <h4 className="text-xl font-bold text-slate-900 leading-tight group-hover:text-indigo-600 transition-colors">{title}</h4>
          <p className="text-sm text-slate-500 leading-relaxed line-clamp-2 font-medium">{desc}</p>
       </div>
    </div>
  );
}

function ProgressIndicator({ label, val, sub, danger }: any) {
  return (
    <div className="space-y-4">
       <div className="flex justify-between items-center text-[10px] font-black uppercase">
         <span className="text-slate-500">{label}</span>
         <span className={cn(danger ? 'text-rose-500' : 'text-indigo-400')}>{val.toFixed(1)}%</span>
       </div>
       <div className="h-4 bg-white/5 rounded-full overflow-hidden">
         <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(val, 100)}%` }} className={cn("h-full rounded-full", danger ? 'bg-rose-600 shadow-[0_0_20px_rgba(225,29,72,0.4)]' : 'bg-indigo-600 shadow-[0_0_20px_rgba(99,102,241,0.4)]')} />
       </div>
       <p className="text-[10px] font-bold text-slate-500 uppercase">{sub}</p>
    </div>
  );
}

function CustomTooltip({ active, payload }: any) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-900/95 backdrop-blur-xl p-6 rounded-[2rem] border border-white/10 shadow-2xl text-white font-sans min-w-[200px]">
        <div className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-4">Strategic Phase {payload[0].payload.round}</div>
        <div className="space-y-4">
          <div className="flex justify-between items-center gap-6">
            <span className="text-[11px] font-bold text-slate-400 uppercase">Avg Basis</span>
            <span className="text-sm font-black">{formatKrw(payload[0].value)}</span>
          </div>
          <div className="flex justify-between items-center gap-6">
            <span className="text-[11px] font-bold text-slate-400 uppercase">Buy Price</span>
            <span className="text-sm font-black text-slate-400">{formatKrw(payload[1].value)}</span>
          </div>
        </div>
      </div>
    );
  }
  return null;
}
