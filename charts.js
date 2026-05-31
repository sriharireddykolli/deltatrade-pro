// TradingView Lightweight Charts Module
const ChartModule = {
    chart: null,
    candlestickSeries: null,
    volumeSeries: null,
    smaSeries: {}, // Store SMA lines (20, 50, 200)
    currentSymbol: 'RELIANCE',
    currentInterval: '1d',
    activeIndicators: {
        sma20: false,
        sma50: false,
        sma200: false
    },

    // Initialize the Chart
    initChart(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;

        // Clear existing content inside container
        container.innerHTML = '';

        // Create Chart
        this.chart = LightweightCharts.createChart(container, {
            width: container.clientWidth,
            height: container.clientHeight,
            layout: {
                background: { type: 'solid', color: 'transparent' },
                textColor: '#9ca3af',
                fontSize: 11,
                fontFamily: 'Inter, sans-serif'
            },
            grid: {
                vertLines: { color: 'rgba(255, 255, 255, 0.04)' },
                horzLines: { color: 'rgba(255, 255, 255, 0.04)' }
            },
            crosshair: {
                mode: LightweightCharts.CrosshairMode.Normal,
                vertLine: {
                    color: '#3b82f6',
                    width: 1,
                    style: 2, // Dashed
                    labelBackgroundColor: '#1e293b'
                },
                horzLine: {
                    color: '#3b82f6',
                    width: 1,
                    style: 2,
                    labelBackgroundColor: '#1e293b'
                }
            },
            rightPriceScale: {
                borderColor: 'rgba(255, 255, 255, 0.08)',
                autoScale: true
            },
            timeScale: {
                borderColor: 'rgba(255, 255, 255, 0.08)',
                timeVisible: true,
                secondsVisible: false
            }
        });

        // Add Candlestick Series
        this.candlestickSeries = this.chart.addCandlestickSeries({
            upColor: '#10b981',
            downColor: '#ef4444',
            borderVisible: false,
            wickUpColor: '#10b981',
            wickDownColor: '#ef4444'
        });

        // Add Volume Histogram Series on separate pane overlay (bottom 25%)
        this.volumeSeries = this.chart.addHistogramSeries({
            color: '#26a69a',
            priceFormat: {
                type: 'volume'
            },
            priceScaleId: '', // Overlay pane
        });

        // Adjust volume pane size and positioning
        this.volumeSeries.priceScale().applyOptions({
            scaleMargins: {
                top: 0.8, // volume bars occupy the bottom 20% of chart height
                bottom: 0,
            },
        });

        // Handle Resize Event
        window.addEventListener('resize', () => {
            if (this.chart && container) {
                this.chart.resize(container.clientWidth, container.clientHeight);
            }
        });

        // Initial render
        this.loadSymbolData(this.currentSymbol, this.currentInterval);
    },

    // Load and render data for a symbol
    loadSymbolData(symbol, interval = '1d') {
        if (!this.chart) return;
        
        this.currentSymbol = symbol;
        this.currentInterval = interval;

        // Fetch OHLCV candles
        const candles = DhanService.getHistoricalData(symbol, interval);

        // Format and set main price candle series
        this.candlestickSeries.setData(candles.map(c => ({
            time: c.time,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close
        })));

        // Format and set volume series (color coded green/red by candle close)
        this.volumeSeries.setData(candles.map((c, idx) => {
            const prevClose = idx > 0 ? candles[idx - 1].close : c.open;
            const color = c.close >= prevClose ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)';
            return {
                time: c.time,
                value: c.volume,
                color: color
            };
        }));

        // Reset and recalculate technical indicator overlays
        this.updateIndicators(candles);
        this.chart.timeScale().fitContent();
    },

    // Technical indicator (SMA) line calculation and updates
    updateIndicators(candles) {
        // Clear all indicator lines from chart
        Object.keys(this.smaSeries).forEach(key => {
            this.chart.removeSeries(this.smaSeries[key]);
            delete this.smaSeries[key];
        });

        // Compute and draw SMA if toggled active in control panel
        const indicators = [
            { id: 'sma20', count: 20, color: '#06b6d4' }, // Cyan
            { id: 'sma50', count: 50, color: '#f59e0b' }, // Gold/Orange
            { id: 'sma200', count: 200, color: '#a855f7' } // Purple
        ];

        indicators.forEach(ind => {
            if (this.activeIndicators[ind.id] && candles.length >= ind.count) {
                const smaData = this.calculateSMA(candles, ind.count);
                
                // Add new Line Series to chart
                const lineSeries = this.chart.addLineSeries({
                    color: ind.color,
                    lineWidth: 1.5,
                    priceLineVisible: false
                });
                
                lineSeries.setData(smaData);
                this.smaSeries[ind.id] = lineSeries;
            }
        });
    },

    // Helper: Compute SMA values array
    calculateSMA(data, period) {
        const result = [];
        for (let i = 0; i < data.length; i++) {
            if (i < period - 1) continue; // Not enough data points to compute
            
            let sum = 0;
            for (let j = 0; j < period; j++) {
                sum += data[i - j].close;
            }
            
            result.push({
                time: data[i].time,
                value: parseFloat((sum / period).toFixed(2))
            });
        }
        return result;
    },

    // Toggle indicator state
    toggleIndicator(indicatorId) {
        if (this.activeIndicators.hasOwnProperty(indicatorId)) {
            this.activeIndicators[indicatorId] = !this.activeIndicators[indicatorId];
            
            // Reload indicator overlays with active candles
            const candles = DhanService.getHistoricalData(this.currentSymbol, this.currentInterval);
            this.updateIndicators(candles);
            return this.activeIndicators[indicatorId];
        }
        return false;
    },

    // Add a live tick price point to chart
    updateLiveTick(symbol, ltp, volume) {
        if (symbol !== this.currentSymbol || !this.candlestickSeries) return;

        const candles = DhanService.getHistoricalData(symbol, this.currentInterval);
        if (candles.length === 0) return;

        const lastCandle = candles[candles.length - 1];
        
        // Update candlestick series with current closing price
        this.candlestickSeries.update({
            time: lastCandle.time,
            open: lastCandle.open,
            high: Math.max(lastCandle.high, ltp),
            low: Math.min(lastCandle.low, ltp),
            close: ltp
        });

        // Update volume histograms
        this.volumeSeries.update({
            time: lastCandle.time,
            value: lastCandle.volume + 100 // Simulate visual volume progression
        });
    }
};

// Export to window
window.ChartModule = ChartModule;
