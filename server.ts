import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

let kisAccessToken = "";
let kisTokenExpiry = 0;

async function getKisAccessToken() {
  const now = Date.now();
  if (kisAccessToken && now < kisTokenExpiry) {
    return kisAccessToken;
  }

  const APPKEY = (process.env.KIS_APPKEY || process.env.KIS_APP_KEY || "").trim();
  const SECRET = (process.env.KIS_SECRET || process.env.KIS_APP_SECRET || "").trim();

  if (!APPKEY || !SECRET) {
    throw new Error("KIS_APPKEY or KIS_SECRET is missing. Please configure them in the Environment Variables (Settings -> Environment Variables).");
  }

  // Use provided base URL or default to Production
  const isVirtual = process.env.KIS_VIRTUAL === "true";
  const baseUrl = (process.env.KIS_BASE_URL || 
    (isVirtual 
      ? "https://openapise.koreainvestment.com:29443" 
      : "https://openapi.koreainvestment.com:9443")).trim();

  const url = `${baseUrl}/oauth2/tokenP`;

  console.log(`[KIS] --- Auth Debug Information ---`);
  console.log(`[KIS] Target Environment: ${isVirtual ? "MOCK/VIRTUAL (모의투자)" : "PRODUCTION (실전투자)"}`);
  console.log(`[KIS] Token URL: ${url}`);
  console.log(`[KIS] AppKey: ${APPKEY.substring(0, 4)}...${APPKEY.substring(APPKEY.length - 4)} (Length: ${APPKEY.length})`);
  console.log(`[KIS] Secret: ${SECRET.substring(0, 4)}...${SECRET.substring(SECRET.length - 4)} (Length: ${SECRET.length})`);
  console.log(`[KIS] -------------------------------`);

  const response = await fetch(url, {
    method: "POST",
    headers: { 
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({
      grant_type: "client_credentials",
      appkey: APPKEY,
      appsecret: SECRET,
    }),
  });

  const data = await response.json();
  if (data.access_token) {
    console.log("[KIS] Successfully obtained access token.");
    kisAccessToken = data.access_token;
    kisTokenExpiry = now + (data.expires_in - 60) * 1000; 
    return kisAccessToken;
  } else {
    console.error("[KIS] Token Generation Failed:", data);
    const errorMsg = data.error_description || data.msg1 || 'Invalid credentials';
    const hint = isVirtual ? 
      "주의: 모의투자용 AppKey와 Secret을 입력하셨나요? 실전투자용이라면 KIS_VIRTUAL=false로 설정하세요." : 
      "주의: 실전투자용 AppKey와 Secret을 입력하셨나요? 모의투자용이라면 KIS_VIRTUAL=true로 설정하세요.";
    throw new Error(`Failed to get KIS access token: ${errorMsg} (${hint})`);
  }
}

app.use(express.json());

// API Routes
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/kis/price/:code", async (req, res) => {
  try {
    const { code } = req.params;
    const token = await getKisAccessToken();
    const APPKEY = process.env.KIS_APPKEY || process.env.KIS_APP_KEY;
    const SECRET = process.env.KIS_SECRET || process.env.KIS_APP_SECRET;

    const baseUrl = process.env.KIS_BASE_URL || 
      (process.env.KIS_VIRTUAL === "true"
        ? "https://openapise.koreainvestment.com:29443"
        : "https://openapi.koreainvestment.com:9443");

    const url = `${baseUrl}/uapi/domestic-stock/v1/quotations/inquire-price?FID_COND_MRKT_DIV_CODE=J&FID_INPUT_ISCD=${code}`;

    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "authorization": `Bearer ${token}`,
        "appkey": APPKEY!,
        "appsecret": SECRET!,
        "tr_id": "FHKST01010100", 
      },
    });

    const data = await response.json();
    if (data.rt_cd === "0") {
      res.json({
        name: data.output.hts_kor_isnm,
        price: parseInt(data.output.stck_prpr),
        change: ["1", "2"].includes(data.output.prdy_vrss_sign) ? `+${data.output.prdy_ctrt}%` : `-${data.output.prdy_ctrt}%`,
        volume: data.output.acml_vol,
        raw: data.output
      });
    } else {
      res.status(400).json({ error: data.msg1 });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/kis/ranking", async (req, res) => {
  try {
    const token = await getKisAccessToken();
    const APPKEY = (process.env.KIS_APPKEY || process.env.KIS_APP_KEY || "").trim();
    const SECRET = (process.env.KIS_SECRET || process.env.KIS_APP_SECRET || "").trim();

    const baseUrl = (process.env.KIS_BASE_URL || 
      (process.env.KIS_VIRTUAL === "true"
        ? "https://openapise.koreainvestment.com:29443"
        : "https://openapi.koreainvestment.com:9443")).trim();

    // Fetch Ranking for both KOSPI(0001) and KOSDAQ(1001)
    const fetchRanking = async (marketId: string) => {
      const url = `${baseUrl}/uapi/domestic-stock/v1/quotations/psearch-ranking?FID_COND_MRKT_DIV_CODE=J&FID_COND_SCR_DIV_CODE=20170&FID_INPUT_ISCD=${marketId}&FID_RANK_SORT_CLS_CODE=0&FID_BLNG_CLS_CODE=0&FID_PRC_CLS_CODE=0`;
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "authorization": `Bearer ${token}`,
          "appkey": APPKEY,
          "appsecret": SECRET,
          "tr_id": "FHPST01700000",
        },
      });
      return await response.json();
    };

    const kospi = await fetchRanking("0001");
    const kosdaq = await fetchRanking("1001");

    let combined: any[] = [];
    if (kospi.rt_cd === "0" && Array.isArray(kospi.output)) combined = [...combined, ...kospi.output];
    if (kosdaq.rt_cd === "0" && Array.isArray(kosdaq.output)) combined = [...combined, ...kosdaq.output];

    combined.sort((a, b) => parseFloat(b.prdy_ctrt) - parseFloat(a.prdy_ctrt));

    if (combined.length > 0) {
      res.json(combined.slice(0, 30).map((item: any) => ({
        code: item.mksc_shrn_iscd,
        name: item.hts_kor_isnm,
        price: parseInt(item.stck_prpr),
        change: `${parseFloat(item.prdy_ctrt) >= 0 ? '+' : ''}${item.prdy_ctrt}%`,
        rank: item.data_rank,
        volume: item.acml_vol,
        value: parseInt(item.acml_tr_pbmn || "0"),
        marketCap: parseInt(item.lstn_stkn || "0") * parseInt(item.stck_prpr) // Rough MC
      })));
    } else {
      res.status(400).json({ error: "랭킹 데이터 수신 실패 (KOSPI/KOSDAQ)" });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/kis/chart/:code", async (req, res) => {
  try {
    const { code } = req.params;
    const token = await getKisAccessToken();
    const APPKEY = process.env.KIS_APPKEY || process.env.KIS_APP_KEY;
    const SECRET = process.env.KIS_SECRET || process.env.KIS_APP_SECRET;
    const baseUrl = process.env.KIS_BASE_URL || (process.env.KIS_VIRTUAL === "true" ? "https://openapise.koreainvestment.com:29443" : "https://openapi.koreainvestment.com:9443");

    const url = `${baseUrl}/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice?FID_COND_MRKT_DIV_CODE=J&FID_INPUT_ISCD=${code}&FID_PERIOD_DIV_CODE=D&FID_ORG_ADJ_PRC=0`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "authorization": `Bearer ${token}`,
        "appkey": APPKEY!,
        "appsecret": SECRET!,
        "tr_id": "FHKST03010100"
      },
    });

    const data = await response.json();
    res.json(data.output2 || []);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/kis/investor/:code", async (req, res) => {
  try {
    const { code } = req.params;
    const token = await getKisAccessToken();
    const APPKEY = process.env.KIS_APPKEY || process.env.KIS_APP_KEY;
    const SECRET = process.env.KIS_SECRET || process.env.KIS_APP_SECRET;
    const baseUrl = process.env.KIS_BASE_URL || (process.env.KIS_VIRTUAL === "true" ? "https://openapise.koreainvestment.com:29443" : "https://openapi.koreainvestment.com:9443");

    const url = `${baseUrl}/uapi/domestic-stock/v1/quotations/inquire-investor?FID_COND_MRKT_DIV_CODE=J&FID_INPUT_ISCD=${code}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "authorization": `Bearer ${token}`,
        "appkey": APPKEY!,
        "appsecret": SECRET!,
        "tr_id": "FHKST01010900"
      },
    });

    const data = await response.json();
    res.json(data.output || []);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/kis/orderbook/:code", async (req, res) => {
  try {
    const { code } = req.params;
    const token = await getKisAccessToken();
    const APPKEY = (process.env.KIS_APPKEY || process.env.KIS_APP_KEY || "").trim();
    const SECRET = (process.env.KIS_SECRET || process.env.KIS_APP_SECRET || "").trim();
    const baseUrl = (process.env.KIS_BASE_URL || 
      (process.env.KIS_VIRTUAL === "true" 
        ? "https://openapise.koreainvestment.com:29443" 
        : "https://openapi.koreainvestment.com:9443")).trim();

    const url = `${baseUrl}/uapi/domestic-stock/v1/quotations/inquire-asking-price-exp-pche?FID_COND_MRKT_DIV_CODE=J&FID_INPUT_ISCD=${code}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "authorization": `Bearer ${token}`,
        "appkey": APPKEY,
        "appsecret": SECRET,
        "tr_id": "FHKST01010200",
      },
    });

    const data = await response.json();
    // TR ID FHKST01010200 uses output1 for orderbook and output2 for info
    res.json({
      hoga: data.output1 || {},
      info: data.output2 || {}
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/kis/news/:code", async (req, res) => {
  try {
    const { code } = req.params;
    const token = await getKisAccessToken();
    const APPKEY = process.env.KIS_APPKEY || process.env.KIS_APP_KEY;
    const SECRET = process.env.KIS_SECRET || process.env.KIS_APP_SECRET;

    const baseUrl = process.env.KIS_BASE_URL || 
      (process.env.KIS_VIRTUAL === "true"
        ? "https://openapise.koreainvestment.com:29443"
        : "https://openapi.koreainvestment.com:9443");

    const url = `${baseUrl}/uapi/domestic-stock/v1/quotations/inquire-news-list?FID_COND_MRKT_DIV_CODE=J&FID_INPUT_ISCD=${code}`;

    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "authorization": `Bearer ${token}`,
        "appkey": APPKEY!,
        "appsecret": SECRET!,
        "tr_id": "FHKST01010700",
      },
    });

    const data = await response.json();
    if (data.rt_cd === "0") {
      res.json(data.output.slice(0, 5).map((n: any) => ({
        title: n.hts_pbnt_titl,
        date: n.hts_pbnt_dt,
        time: n.hts_pbnt_tm
      })));
    } else {
      res.status(400).json({ error: data.msg1 });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/kis/index", async (req, res) => {
  try {
    const token = await getKisAccessToken();
    const APPKEY = process.env.KIS_APPKEY || process.env.KIS_APP_KEY;
    const SECRET = process.env.KIS_SECRET || process.env.KIS_APP_SECRET;

    const baseUrl = process.env.KIS_BASE_URL || 
      (process.env.KIS_VIRTUAL === "true"
        ? "https://openapise.koreainvestment.com:29443"
        : "https://openapi.koreainvestment.com:9443");

    // Inquire Index Price (KOSPI=0001, KOSDAQ=1001)
    const fetchIndex = async (code: string) => {
      const url = `${baseUrl}/uapi/domestic-stock/v1/quotations/inquire-index-price?FID_COND_MRKT_DIV_CODE=U&FID_INPUT_ISCD=${code}`;
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "authorization": `Bearer ${token}`,
          "appkey": APPKEY!,
          "appsecret": SECRET!,
          "tr_id": "FHPST01010000",
        },
      });
      return await response.json();
    };

    const kospi = await fetchIndex("0001");
    const kosdaq = await fetchIndex("1001");

    if (kospi.rt_cd === "0" && kosdaq.rt_cd === "0") {
      res.json({
        kospi: {
          price: kospi.output?.bstp_nmix_prpr || "0",
          change: kospi.output?.bstp_nmix_prdy_ctrt || "0"
        },
        kosdaq: {
          price: kosdaq.output?.bstp_nmix_prpr || "0",
          change: kosdaq.output?.bstp_nmix_prdy_ctrt || "0"
        }
      });
    } else {
      res.status(400).json({ error: "지수 정보 조회 실패" });
    }

  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Vite middleware for development
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
