// Stock Screening Engine (Chartink & ScanX Replica Custom Scan Engine)
const ScreenerEngine = {
    // Run multi-rule custom screen queries
    // queryRules: Array of { timeframe, fieldA, op, fieldB, constantVal }
    // universeId: ID of target stock universe (nifty_50, nifty_100, nifty_fo, my_watchlist, etc.)
    // customWatchlist: List of custom symbols if universeId === 'my_watchlist'
    runCustomScan(queryRules, universeId, customWatchlist = []) {
        let targetStocks = [];
        
        // 1. Fetch correct stock universe
        if (universeId === 'my_watchlist') {
            const allStocks = DhanService.getStocks();
            targetStocks = customWatchlist.map(sym => allStocks[sym]).filter(Boolean);
        } else {
            targetStocks = DhanService.getStocksByUniverse(universeId);
        }

        const results = [];

        // 2. Scan every stock in the target list
        targetStocks.forEach(stock => {
            let allPassed = true;
            const notesList = [];

            // Skip stock if we don't have it defined
            if (!stock) return;

            // Evaluate each rule
            for (let i = 0; i < queryRules.length; i++) {
                const rule = queryRules[i];
                const evaluation = this.evaluateSingleRule(stock.symbol, rule);
                
                if (!evaluation.passed) {
                    allPassed = false;
                    break;
                }
                
                notesList.push(`[${rule.timeframe}] ${evaluation.text}`);
            }

            if (allPassed && queryRules.length > 0) {
                // Fetch daily RSI as default display index
                const dailyCandles = DhanService.getHistoricalData(stock.symbol, '1d');
                const dailyRsi = this.calculateRSI(dailyCandles);

                results.push({
                    symbol: stock.symbol,
                    name: stock.name,
                    price: stock.ltp,
                    change: stock.change,
                    volume: stock.volume,
                    volumeMult: parseFloat((stock.volume / stock.avgVol).toFixed(2)),
                    rsi: dailyRsi,
                    scanNotes: notesList.join(' AND ')
                });
            }
        });

        return results;
    },

    // Evaluate single condition on a symbol history
    evaluateSingleRule(symbol, rule) {
        const { timeframe, fieldA, op, fieldB, constantVal } = rule;
        
        // Fetch correct timeframe candles
        const candles = DhanService.getHistoricalData(symbol, timeframe);
        const lastIdx = candles.length - 1;

        if (candles.length < 20) {
            return { passed: false, text: 'Insufficient candles data' };
        }

        // Calculate values for A and B at current tick (last candle) and previous tick
        const valA = this.calculateIndicatorValue(candles, lastIdx, fieldA);
        const prevValA = this.calculateIndicatorValue(candles, lastIdx - 1, fieldA);

        let valB;
        let prevValB;

        if (fieldB === 'constant') {
            valB = parseFloat(constantVal);
            prevValB = valB;
        } else {
            valB = this.calculateIndicatorValue(candles, lastIdx, fieldB);
            prevValB = this.calculateIndicatorValue(candles, lastIdx - 1, fieldB);
        }

        if (valA === null || valB === null) {
            return { passed: false, text: 'Unable to calculate values' };
        }

        let passed = false;
        let opText = '';

        switch (op) {
            case 'gt':
                passed = valA > valB;
                opText = '>';
                break;
            case 'lt':
                passed = valA < valB;
                opText = '<';
                break;
            case 'gte':
                passed = valA >= valB;
                opText = '>=';
                break;
            case 'lte':
                passed = valA <= valB;
                opText = '<=';
                break;
            case 'cross_above':
                passed = valA > valB && prevValA <= prevValB;
                opText = 'crossed above';
                break;
            case 'cross_below':
                passed = valA < valB && prevValA >= prevValB;
                opText = 'crossed below';
                break;
            default:
                passed = false;
        }

        const nameA = this.getFieldName(fieldA);
        const nameB = fieldB === 'constant' ? constantVal : this.getFieldName(fieldB);
        
        return {
            passed: passed,
            text: `${nameA} (${valA.toFixed(1)}) ${opText} ${nameB} (${fieldB === 'constant' ? nameB : valB.toFixed(1)})`
        };
    },

    // Extract values based on metric field
    calculateIndicatorValue(candles, index, field) {
        if (index < 0 || index >= candles.length) return null;
        
        const candle = candles[index];

        switch (field) {
            case 'price': // Close price
            case 'close':
                return candle.close;
            case 'open':
                return candle.open;
            case 'high':
                return candle.high;
            case 'low':
                return candle.low;
            case 'volume':
                return candle.volume;
            case 'rsi':
                // Compute RSI on the sliced candles up to index
                return this.calculateRSI(candles.slice(0, index + 1));
            case 'sma20':
                return this.calculateSMA(candles.slice(0, index + 1), 20);
            case 'sma50':
                return this.calculateSMA(candles.slice(0, index + 1), 50);
            case 'sma200':
                return this.calculateSMA(candles.slice(0, index + 1), 200);
            default:
                return null;
        }
    },

    getFieldName(fieldCode) {
        const names = {
            close: 'Close',
            price: 'Close',
            open: 'Open',
            high: 'High',
            low: 'Low',
            volume: 'Volume',
            rsi: 'RSI(14)',
            sma20: 'SMA(20)',
            sma50: 'SMA(50)',
            sma200: 'SMA(200)'
        };
        return names[fieldCode] || fieldCode;
    },

    // Standard calculations
    calculateSMA(candles, period) {
        if (candles.length < period) return candles.length > 0 ? candles[candles.length - 1].close : 0;
        let sum = 0;
        for (let i = candles.length - period; i < candles.length; i++) {
            sum += candles[i].close;
        }
        return sum / period;
    },

    calculateRSI(candles, period = 14) {
        if (candles.length <= period) return 50;
        
        let gains = 0;
        let losses = 0;
        
        for (let i = 1; i <= period; i++) {
            const diff = candles[i].close - candles[i - 1].close;
            if (diff >= 0) gains += diff;
            else losses -= diff;
        }

        let avgGain = gains / period;
        let avgLoss = losses / period;

        for (let i = period + 1; i < candles.length; i++) {
            const diff = candles[i].close - candles[i - 1].close;
            const gain = diff >= 0 ? diff : 0;
            const loss = diff < 0 ? -diff : 0;

            avgGain = (avgGain * (period - 1) + gain) / period;
            avgLoss = (avgLoss * (period - 1) + loss) / period;
        }

        if (avgLoss === 0) return 100;
        const rs = avgGain / avgLoss;
        return parseFloat((100 - (100 / (1 + rs))).toFixed(2));
    }
};

window.ScreenerEngine = ScreenerEngine;
