const express = require("express");
const crypto = require("crypto");
const https = require("https");

const app = express();
app.use(express.json());

// CORS — permet à ton interface de parler au serveur
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  next();
});

const API_KEY = process.env.BINANCE_API_KEY;
const API_SECRET = process.env.BINANCE_API_SECRET;
const BASE_URL = "api.binance.com";

// Signature HMAC pour Binance
function sign(query) {
  return crypto.createHmac("sha256", API_SECRET).update(query).digest("hex");
}

// Requête vers Binance
function binanceRequest(method, path, params = {}, signed = false) {
  return new Promise((resolve, reject) => {
    let query = Object.entries(params).map(([k, v]) => `${k}=${v}`).join("&");
    if (signed) {
      params.timestamp = Date.now();
      query = Object.entries(params).map(([k, v]) => `${k}=${v}`).join("&");
      query += `&signature=${sign(query)}`;
    }
    const fullPath = query ? `${path}?${query}` : path;
    const options = {
      hostname: BASE_URL,
      path: fullPath,
      method,
      headers: { "X-MBX-APIKEY": API_KEY }
    };
    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", chunk => data += chunk);
      res.on("end", () => resolve(JSON.parse(data)));
    });
    req.on("error", reject);
    req.end();
  });
}

// ── ROUTES ──────────────────────────────────────────

// Prix et bougies BTC/USDT
app.get("/api/candles", async (req, res) => {
  try {
    const data = await binanceRequest("GET", "/api/v3/klines", {
      symbol: "BTCUSDT", interval: "1m", limit: 50
    });
    const candles = data.map(c => ({
      open: parseFloat(c[1]),
      high: parseFloat(c[2]),
      low: parseFloat(c[3]),
      close: parseFloat(c[4]),
      volume: parseFloat(c[5]),
      time: c[0]
    }));
    res.json(candles);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Solde du compte
app.get("/api/balance", async (req, res) => {
  try {
    const data = await binanceRequest("GET", "/api/v3/account", {}, true);
    const btc = data.balances.find(b => b.asset === "BTC");
    const usdt = data.balances.find(b => b.asset === "USDT");
    res.json({
      btc: parseFloat(btc?.free || 0),
      usdt: parseFloat(usdt?.free || 0)
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Passer un ordre
app.post("/api/order", async (req, res) => {
  try {
    const { side, quoteOrderQty } = req.body;
    // quoteOrderQty = montant en USDT à dépenser (ex: 5.0)
    const order = await binanceRequest("POST", "/api/v3/order", {
      symbol: "BTCUSDT",
      side,           // "BUY" ou "SELL"
      type: "MARKET",
      quoteOrderQty   // Binance achète/vend pour ce montant USDT
    }, true);
    res.json(order);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Santé du serveur
app.get("/", (req, res) => res.json({ status: "Agent actif ✅" }));

app.listen(process.env.PORT || 3000, () => {
  console.log("🤖 Agent Nexus Trader démarré");
});
