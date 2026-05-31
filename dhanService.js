// Dhan API Integration & Advanced Stock Data Service (v2)
const DhanService = {
    // Configurations
    config: {
        liveMode: false,
        clientId: '',
        accessToken: ''
    },

    // In-memory stock records (NSE tickers)
    stocks: {},
    chartCache: {}, // Cache for historical chart data
    indices: {},    // Indices database (Global, Broader, Sectoral)
    fiiDiiData: {},  // Daily Institutional flows data
    apiLogs: [],     // Connection logs list

    // Universe mappings
    universes: {
        nifty_50: ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'ICICIBANK', 'TATAMOTORS', 'SBIN', 'ITC', 'BHARTIARTL', 'LT', 'AXISBANK', 'KOTAKBANK', 'MARUTI', 'M&M', 'SUNPHARMA'],
        nifty_100: ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'ICICIBANK', 'TATAMOTORS', 'SBIN', 'ITC', 'BHARTIARTL', 'LT', 'AXISBANK', 'KOTAKBANK', 'MARUTI', 'M&M', 'SUNPHARMA', 'WIPRO', 'HCLTECH', 'ASIANPAINT', 'ADANIENT', 'POWERGRID'],
        nifty_200: ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'ICICIBANK', 'TATAMOTORS', 'SBIN', 'ITC', 'BHARTIARTL', 'LT', 'AXISBANK', 'KOTAKBANK', 'MARUTI', 'M&M', 'SUNPHARMA', 'WIPRO', 'HCLTECH', 'ASIANPAINT', 'ADANIENT', 'POWERGRID', 'NTPC', 'COALINDIA', 'ONGC', 'TATASTEEL', 'JSWSTEEL'],
        nifty_500: ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'ICICIBANK', 'TATAMOTORS', 'SBIN', 'ITC', 'BHARTIARTL', 'LT', 'AXISBANK', 'KOTAKBANK', 'MARUTI', 'M&M', 'SUNPHARMA', 'WIPRO', 'HCLTECH', 'ASIANPAINT', 'ADANIENT', 'POWERGRID', 'NTPC', 'COALINDIA', 'ONGC', 'TATASTEEL', 'JSWSTEEL'], // Map all our 25 stocks
        nifty_fo: ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'ICICIBANK', 'TATAMOTORS', 'SBIN', 'AXISBANK', 'KOTAKBANK', 'MARUTI', 'WIPRO', 'HCLTECH', 'TATASTEEL', 'JSWSTEEL'],
        sectoral_indices: ['NIFTY_BANK', 'NIFTY_IT', 'NIFTY_AUTO', 'NIFTY_PHARMA', 'NIFTY_METAL', 'NIFTY_FMCG', 'NIFTY_REALTY', 'NIFTY_ENERGY']
    },

    // Initialize Service (load settings and generate stocks/indices)
    init() {
        this.loadSettings();
        this.generateInitialStocks();
        this.generateInitialIndices();
        this.generateFIIDII();
        this.startPriceUpdates();
    },

    // Load credentials from localStorage
    loadSettings() {
        const savedLiveMode = localStorage.getItem('dt_dhan_live') === 'true';
        const savedClientId = localStorage.getItem('dt_dhan_client_id') || '';
        const savedToken = localStorage.getItem('dt_dhan_token') || '';
        
        this.config.liveMode = savedLiveMode;
        this.config.clientId = savedClientId;
        this.config.accessToken = savedToken;
    },

    // Save credentials to localStorage
    saveSettings(liveMode, clientId, token) {
        localStorage.setItem('dt_dhan_live', liveMode ? 'true' : 'false');
        localStorage.setItem('dt_dhan_client_id', clientId);
        localStorage.setItem('dt_dhan_token', token);
        
        this.config.liveMode = liveMode;
        this.config.clientId = clientId;
        this.config.accessToken = token;
    },

    // Generate simulated stock values
    generateInitialStocks() {
        const stockDefinitions = [
            { symbol: 'RELIANCE', name: 'RELIANCE INDUSTRIES LTD.', price: 2845.50, sector: 'Energy' },
            { symbol: 'TCS', name: 'TATA CONSULTANCY SERVICES', price: 3850.25, sector: 'IT' },
            { symbol: 'INFY', name: 'INFOSYS LIMITED', price: 1445.80, sector: 'IT' },
            { symbol: 'HDFCBANK', name: 'HDFC BANK LIMITED', price: 1520.10, sector: 'Banking' },
            { symbol: 'ICICIBANK', name: 'ICICI BANK LIMITED', price: 1125.40, sector: 'Banking' },
            { symbol: 'TATAMOTORS', name: 'TATA MOTORS LIMITED', price: 935.60, sector: 'Automobile' },
            { symbol: 'SBIN', name: 'STATE BANK OF INDIA', price: 785.45, sector: 'Banking' },
            { symbol: 'ITC', name: 'ITC LIMITED', price: 432.20, sector: 'FMCG' },
            { symbol: 'BHARTIARTL', name: 'BHARTI AIRTEL LIMITED', price: 1380.00, sector: 'Telecom' },
            { symbol: 'LT', name: 'LARSEN & TOUBRO LTD.', price: 3420.00, sector: 'Infrastructure' },
            { symbol: 'AXISBANK', name: 'AXIS BANK LIMITED', price: 1150.30, sector: 'Banking' },
            { symbol: 'KOTAKBANK', name: 'KOTAK MAHINDRA BANK', price: 1675.00, sector: 'Banking' },
            { symbol: 'MARUTI', name: 'MARUTI SUZUKI INDIA LTD.', price: 12450.00, sector: 'Automobile' },
            { symbol: 'M&M', name: 'MAHINDRA & MAHINDRA', price: 2510.00, sector: 'Automobile' },
            { symbol: 'SUNPHARMA', name: 'SUN PHARMACEUTICAL IND.', price: 1480.00, sector: 'Pharma' },
            { symbol: 'WIPRO', name: 'WIPRO LIMITED', price: 445.00, sector: 'IT' },
            { symbol: 'HCLTECH', name: 'HCL TECHNOLOGIES LTD.', price: 1315.00, sector: 'IT' },
            { symbol: 'ASIANPAINT', name: 'ASIAN PAINTS LIMITED', price: 2880.00, sector: 'Consumer Goods' },
            { symbol: 'ADANIENT', name: 'ADANI ENTERPRISES LTD.', price: 3120.00, sector: 'Conglomerate' },
            { symbol: 'POWERGRID', name: 'POWER GRID CORP. INDIA', price: 310.00, sector: 'Utilities' },
            { symbol: 'NTPC', name: 'NTPC LIMITED', price: 360.00, sector: 'Utilities' },
            { symbol: 'COALINDIA', name: 'COAL INDIA LIMITED', price: 475.00, sector: 'Mining' },
            { symbol: 'ONGC', name: 'OIL & NATURAL GAS CORP', price: 270.00, sector: 'Energy' },
            { symbol: 'TATASTEEL', name: 'TATA STEEL LIMITED', price: 168.00, sector: 'Metals' },
            { symbol: 'JSWSTEEL', name: 'JSW STEEL LIMITED', price: 890.00, sector: 'Metals' }
        ];

        stockDefinitions.forEach(item => {
            const pctChange = (Math.random() * 4 - 2); // -2% to +2%
            const prevClose = item.price / (1 + pctChange / 100);
            const high = Math.max(item.price, prevClose) * (1 + Math.random() * 0.015);
            const low = Math.min(item.price, prevClose) * (1 - Math.random() * 0.015);
            const avgVol = Math.floor(500000 + Math.random() * 4500000);
            const volume = Math.floor(avgVol * (0.4 + Math.random() * 0.8));

            this.stocks[item.symbol] = {
                symbol: item.symbol,
                name: item.name,
                sector: item.sector,
                ltp: item.price,
                prevClose: prevClose,
                open: prevClose * (1 + (Math.random() * 0.4 - 0.2) / 100),
                high: high,
                low: low,
                volume: volume,
                avgVol: avgVol,
                change: pctChange
            };
        });
    },

    // Initialize Indices Database
    generateInitialIndices() {
        const indexDefs = [
            // Broader
            { symbol: 'NIFTY_50', name: 'NIFTY 50', price: 22850.40, category: 'broader' },
            { symbol: 'NIFTY_100', name: 'NIFTY 100', price: 23620.15, category: 'broader' },
            { symbol: 'NIFTY_200', name: 'NIFTY 200', price: 12480.35, category: 'broader' },
            { symbol: 'NIFTY_500', name: 'NIFTY 500', price: 20950.80, category: 'broader' },
            { symbol: 'NIFTY_MIDCAP_100', name: 'NIFTY MIDCAP 100', price: 51220.50, category: 'broader' },
            { symbol: 'NIFTY_SMALLCAP_100', name: 'NIFTY SMALLCAP 100', price: 16400.90, category: 'broader' },
            // Sectoral
            { symbol: 'NIFTY_BANK', name: 'NIFTY BANK', price: 49210.80, category: 'sectoral' },
            { symbol: 'NIFTY_IT', name: 'NIFTY IT', price: 34850.30, category: 'sectoral' },
            { symbol: 'NIFTY_AUTO', name: 'NIFTY AUTO', price: 22120.40, category: 'sectoral' },
            { symbol: 'NIFTY_PHARMA', name: 'NIFTY PHARMA', price: 19150.15, category: 'sectoral' },
            { symbol: 'NIFTY_METAL', name: 'NIFTY METAL', price: 8950.60, category: 'sectoral' },
            { symbol: 'NIFTY_FMCG', name: 'NIFTY FMCG', price: 56210.45, category: 'sectoral' },
            { symbol: 'NIFTY_REALTY', name: 'NIFTY REALTY', price: 980.25, category: 'sectoral' },
            { symbol: 'NIFTY_ENERGY', name: 'NIFTY ENERGY', price: 39540.75, category: 'sectoral' },
            // Global
            { symbol: 'SP_500', name: 'S&P 500 (USA)', price: 5277.50, category: 'global' },
            { symbol: 'NASDAQ_100', name: 'NASDAQ 100 (USA)', price: 18535.25, category: 'global' },
            { symbol: 'DOW_JONES', name: 'DOW JONES (USA)', price: 39065.10, category: 'global' },
            { symbol: 'FTSE_100', name: 'FTSE 100 (UK)', price: 8275.30, category: 'global' },
            { symbol: 'DAX_30', name: 'DAX (Germany)', price: 18495.60, category: 'global' },
            { symbol: 'CAC_40', name: 'CAC 40 (France)', price: 7990.20, category: 'global' },
            { symbol: 'NIKKEI_225', name: 'NIKKEI 225 (Japan)', price: 38500.40, category: 'global' },
            { symbol: 'HANG_SENG', name: 'HANG SENG (HK)', price: 18120.80, category: 'global' },
            { symbol: 'SHANGHAI', name: 'SHANGHAI COMP (China)', price: 3080.50, category: 'global' },
            { symbol: 'KOSPI', name: 'KOSPI (S. Korea)', price: 2635.30, category: 'global' },
            // Volatility
            { symbol: 'INDIA_VIX', name: 'INDIA VIX', price: 14.25, category: 'volatility' }
        ];

        indexDefs.forEach(idx => {
            const pctChange = (Math.random() * 2 - 1); // -1% to +1%
            const prevClose = idx.price / (1 + pctChange / 100);
            
            this.indices[idx.symbol] = {
                symbol: idx.symbol,
                name: idx.name,
                price: idx.price,
                prevClose: prevClose,
                category: idx.category,
                change: pctChange
            };
        });
    },

    // Generate FII / DII Institutional Flows Data
    generateFIIDII() {
        const cashFiiBuy = Math.floor(8000 + Math.random() * 4000);
        const cashFiiSell = Math.floor(7500 + Math.random() * 4000);
        const cashDiiBuy = Math.floor(6500 + Math.random() * 3000);
        const cashDiiSell = Math.floor(5800 + Math.random() * 3000);

        const futFiiBuy = Math.floor(12000 + Math.random() * 5000);
        const futFiiSell = Math.floor(12500 + Math.random() * 5000);
        
        const optFiiBuy = Math.floor(185000 + Math.random() * 40000);
        const optFiiSell = Math.floor(180000 + Math.random() * 40000);

        this.fiiDiiData = {
            cash: {
                fii: { buy: cashFiiBuy, sell: cashFiiSell, net: cashFiiBuy - cashFiiSell },
                dii: { buy: cashDiiBuy, sell: cashDiiSell, net: cashDiiBuy - cashDiiSell }
            },
            derivatives: {
                indexFut: { buy: futFiiBuy, sell: futFiiSell, net: futFiiBuy - futFiiSell },
                indexOpt: { buy: optFiiBuy, sell: optFiiSell, net: optFiiBuy - optFiiSell }
            }
        };
    },

    // Background timer retrieving live quotes or simulating tick updates
    startPriceUpdates() {
        // Exchange Token IDs mapping for NSE EQ Equities
        const tokenToSymbol = {
            2885: 'RELIANCE',
            11536: 'TCS',
            1594: 'INFY',
            1333: 'HDFCBANK',
            4963: 'ICICIBANK',
            3456: 'TATAMOTORS',
            3045: 'SBIN',
            1660: 'ITC',
            10604: 'BHARTIARTL',
            11483: 'LT',
            5900: 'AXISBANK',
            1922: 'KOTAKBANK',
            10999: 'MARUTI',
            2031: 'M&M',
            3351: 'SUNPHARMA',
            3787: 'WIPRO',
            7229: 'HCLTECH',
            236: 'ASIANPAINT',
            15083: 'ADANIENT',
            14977: 'POWERGRID',
            11630: 'NTPC',
            20374: 'COALINDIA',
            2475: 'ONGC',
            3496: 'TATASTEEL',
            11761: 'JSWSTEEL'
        };

        const tokensList = Object.keys(tokenToSymbol).map(Number);

        setInterval(async () => {
            let apiQuotesFetched = false;

            if (this.config.liveMode && this.config.accessToken && this.config.clientId) {
                try {
                    // Query Dhan marketfeed LTP API for our tickers
                    const payload = {
                        "NSE_EQ": tokensList
                    };
                    
                    const res = await this.callDhanAPI('/marketfeed/ltp', 'POST', payload);
                    
                    if (res && res.status === 'success' && res.data && res.data.NSE_EQ) {
                        const quotes = res.data.NSE_EQ;
                        
                        Object.keys(quotes).forEach(tokenId => {
                            const symbol = tokenToSymbol[tokenId];
                            if (symbol && this.stocks[symbol]) {
                                const qVal = quotes[tokenId];
                                const ltp = qVal.lastPrice || qVal.last_price || qVal.price;
                                
                                if (ltp) {
                                    const stock = this.stocks[symbol];
                                    stock.ltp = parseFloat(ltp.toFixed(2));
                                    if (stock.ltp > stock.high) stock.high = stock.ltp;
                                    if (stock.ltp < stock.low) stock.low = stock.ltp;
                                    stock.change = parseFloat(((stock.ltp - stock.prevClose) / stock.prevClose * 100).toFixed(2));
                                    stock.volume += Math.floor(Math.random() * 500); // Add simulated volume shift
                                }
                            }
                        });
                        apiQuotesFetched = true;
                    }
                } catch (err) {
                    console.warn('Unable to retrieve quotes from Dhan API, falling back to simulator:', err.message);
                }
            }

            // Fallback: If live Mode is off or API request fails, update tickers with simulated price changes
            if (!apiQuotesFetched) {
                Object.keys(this.stocks).forEach(symbol => {
                    const stock = this.stocks[symbol];
                    const priceMove = stock.ltp * ((Math.random() * 0.26 - 0.13) / 100);
                    stock.ltp = parseFloat((stock.ltp + priceMove).toFixed(2));
                    
                    if (stock.ltp > stock.high) stock.high = stock.ltp;
                    if (stock.ltp < stock.low) stock.low = stock.ltp;
                    stock.volume += Math.floor(Math.random() * 1200);
                    stock.change = parseFloat(((stock.ltp - stock.prevClose) / stock.prevClose * 100).toFixed(2));
                });
            }

            // Always update Indices & Volatility
            Object.keys(this.indices).forEach(symbol => {
                const idx = this.indices[symbol];
                const moveRate = symbol === 'INDIA_VIX' ? 0.025 : 0.08;
                const priceMove = idx.price * ((Math.random() * (moveRate * 2) - moveRate) / 100);
                idx.price = parseFloat((idx.price + priceMove).toFixed(2));
                idx.change = parseFloat(((idx.price - idx.prevClose) / idx.prevClose * 100).toFixed(2));
            });

            // Fluctuate FII/DII Net Flow values slightly
            this.fiiDiiData.cash.fii.net += Math.floor(Math.random() * 20 - 10);
            this.fiiDiiData.cash.dii.net += Math.floor(Math.random() * 20 - 10);

            // Dispatch global quotes-updated event to update charts and tables
            const event = new CustomEvent('dt-quotes-updated', { 
                detail: {
                    stocks: this.stocks,
                    indices: this.indices,
                    fiiDii: this.fiiDiiData
                } 
            });
            window.dispatchEvent(event);
        }, 3000);
    },

    // Get Stocks
    getStocks() {
        return this.stocks;
    },

    // Get Indices
    getIndices() {
        return this.indices;
    },

    // Dynamic Advance / Decline calculations for a list of stocks
    calculateADRatio(stockList) {
        let advances = 0;
        let declines = 0;
        let unchanged = 0;

        stockList.forEach(symbol => {
            const stock = this.stocks[symbol];
            if (stock) {
                if (stock.change > 0) advances++;
                else if (stock.change < 0) declines++;
                else unchanged++;
            }
        });

        return { advances, declines, unchanged, total: stockList.length };
    },

    // Fetch Stock list matching a specific Universe
    getStocksByUniverse(universeId) {
        if (universeId === 'nifty_500' || universeId === 'nifty_200' || universeId === 'nifty_100') {
            const list = this.universes[universeId];
            return Object.values(this.stocks).filter(s => list.includes(s.symbol));
        } else if (universeId === 'nifty_5_list' || universeId === 'nifty_50') {
            const list = this.universes.nifty_50;
            return Object.values(this.stocks).filter(s => list.includes(s.symbol));
        } else if (universeId === 'nifty_fo') {
            const list = this.universes.nifty_fo;
            return Object.values(this.stocks).filter(s => list.includes(s.symbol));
        } else if (universeId === 'sectorals') {
            // Get stocks that are in IT, Bank, Metals, Auto
            const list = this.universes.nifty_fo;
            return Object.values(this.stocks).filter(s => list.includes(s.symbol));
        }
        return Object.values(this.stocks); // Default fallback all
    },

    // Search Stock list
    searchStocks(query) {
        const q = query.toUpperCase().trim();
        if (!q) return [];
        return Object.values(this.stocks).filter(stock => 
            stock.symbol.includes(q) || stock.name.toUpperCase().includes(q)
        );
    },

    // Generate multi-timeframe historical candles for TradingView Chart
    getHistoricalData(symbol, interval = '1d') {
        const cacheKey = `${symbol}_${interval}`;
        
        if (this.chartCache[cacheKey]) {
            const candles = this.chartCache[cacheKey];
            if (candles.length > 0) {
                const lastCandle = candles[candles.length - 1];
                const currentLTP = this.stocks[symbol] ? this.stocks[symbol].ltp : 100;
                lastCandle.close = currentLTP;
                if (currentLTP > lastCandle.high) lastCandle.high = currentLTP;
                if (currentLTP < lastCandle.low) lastCandle.low = currentLTP;
            }
            return candles;
        }

        const stock = this.stocks[symbol] || { ltp: 1000, name: symbol };
        const dataCount = 150;
        const candles = [];
        
        let currentPrice = stock.ltp;
        let currentTime = new Date();
        
        for (let i = dataCount - 1; i >= 0; i--) {
            let timeValue;
            if (interval === '1d') {
                currentTime.setDate(currentTime.getDate() - 1);
                while (currentTime.getDay() === 0 || currentTime.getDay() === 6) {
                    currentTime.setDate(currentTime.getDate() - 1);
                }
                timeValue = currentTime.toISOString().split('T')[0];
            } else {
                let minutesDiff = 15;
                if (interval === '30m') minutesDiff = 30;
                if (interval === '1h') minutesDiff = 60;
                
                currentTime.setMinutes(currentTime.getMinutes() - minutesDiff);
                timeValue = Math.floor(currentTime.getTime() / 1000);
            }

            // Adjust fluctuation size depending on timeframe
            const volatility = interval === '1d' ? 1.8 : 0.4;
            const change = currentPrice * ((Math.random() * volatility - volatility/2) / 100);
            const open = currentPrice - change;
            const close = currentPrice;
            const high = Math.max(open, close) + (Math.random() * (currentPrice * 0.003));
            const low = Math.min(open, close) - (Math.random() * (currentPrice * 0.003));
            const volume = Math.floor(1000 + Math.random() * 45000);

            candles.push({
                time: timeValue,
                open: parseFloat(open.toFixed(2)),
                high: parseFloat(high.toFixed(2)),
                low: parseFloat(low.toFixed(2)),
                close: parseFloat(close.toFixed(2)),
                volume: volume
            });

            currentPrice = open;
        }

        candles.sort((a, b) => {
            if (typeof a.time === 'string') {
                return a.time.localeCompare(b.time);
            }
            return a.time - b.time;
        });

        this.chartCache[cacheKey] = candles;
        return candles;
    },

    // Diagnostic API logger helper
    logAPI(type, msg) {
        const time = new Date().toLocaleTimeString();
        const entry = { time, type, msg };
        this.apiLogs.push(entry);
        if (this.apiLogs.length > 30) this.apiLogs.shift();
        
        // Dispatch log updated event
        const logEvent = new CustomEvent('dt-api-log-updated', { detail: this.apiLogs });
        window.dispatchEvent(logEvent);
    },

    // DHAN LIVE API
    async callDhanAPI(endpoint, method = 'GET', body = null) {
        if (!this.config.accessToken) {
            const errMsg = 'Error: Access Token missing. Check your Dhan API settings.';
            this.logAPI('error', errMsg);
            throw new Error(errMsg);
        }

        const url = `https://api.dhan.co/v2${endpoint}`;
        this.logAPI('request', `${method} to ${endpoint}`);

        const headers = {
            'Content-Type': 'application/json',
            'client-id': this.config.clientId,
            'access-token': this.config.accessToken
        };

        const fetchOptions = { method, headers };
        if (body) fetchOptions.body = JSON.stringify(body);

        try {
            const response = await fetch(url, fetchOptions);
            if (!response.ok) {
                const errText = await response.text();
                const failMsg = `HTTP Error (${response.status}) on ${endpoint}: ${errText || response.statusText}`;
                this.logAPI('error', failMsg);
                throw new Error(failMsg);
            }
            const resData = await response.json();
            this.logAPI('success', `Success: 200 Response from ${endpoint}`);
            return resData;
        } catch (error) {
            const errorStr = error.toString();
            if (errorStr.includes('TypeError') || errorStr.includes('Failed to fetch')) {
                this.logAPI('error', 'CORS Network Block: Browser blocked request to api.dhan.co. Ensure "Allow CORS" Chrome extension is ON and active.');
            } else {
                this.logAPI('error', `Connection error: ${errorStr}`);
            }
            throw error;
        }
    }
};

DhanService.init();
window.DhanService = DhanService;
