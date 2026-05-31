// Main Application Orchestrator & UI Router (v2)
document.addEventListener('DOMContentLoaded', () => {
    // ----------------------------------------------------
    // 1. STATE & STORES
    // ----------------------------------------------------
    let activeSymbol = 'RELIANCE';
    let activeInterval = '1d';
    
    // Watchlist state
    let activeWatchlistUniverse = 'my_watchlist'; // 'my_watchlist', 'nifty_50', etc.
    let customWatchlistSymbols = ['RELIANCE', 'TCS', 'INFY', 'HDFCBANK', 'TATAMOTORS'];
    
    // Screener State
    let activeScreenerRules = [
        { timeframe: '1d', fieldA: 'close', op: 'gt', fieldB: 'sma50', constantVal: '' }
    ];
    let savedCustomScans = [];

    // Paper Trading State (Virtual Capital Account)
    let paperAccount = {
        capital: 1000000.00,
        cash: 1000000.00,
        realizedPnL: 0.00,
        totalTrades: 0,
        winsCount: 0,
        lossesCount: 0,
        totalWinsVal: 0,
        totalLossesVal: 0
    };
    let paperPositions = [];
    let orderHistory = [];

    // Active Dashboard Indices Group
    let activeIndicesGroup = 'nifty-broader'; // 'nifty-broader', 'nifty-sectoral', 'global-indices'

    // Initialize stores from localStorage
    const initLocalStorageStores = () => {
        const savedCustomWL = localStorage.getItem('dt_custom_watchlist');
        if (savedCustomWL) customWatchlistSymbols = JSON.parse(savedCustomWL);

        const savedScans = localStorage.getItem('dt_saved_scans');
        if (savedScans) savedCustomScans = JSON.parse(savedScans);

        const savedAccount = localStorage.getItem('dt_paper_account');
        if (savedAccount) paperAccount = JSON.parse(savedAccount);

        const savedPositions = localStorage.getItem('dt_paper_positions');
        if (savedPositions) paperPositions = JSON.parse(savedPositions);

        const savedOrders = localStorage.getItem('dt_paper_orders');
        if (savedOrders) orderHistory = JSON.parse(savedOrders);
    };

    // Save stores helpers
    const saveCustomWatchlist = () => localStorage.setItem('dt_custom_watchlist', JSON.stringify(customWatchlistSymbols));
    const saveSavedScans = () => localStorage.setItem('dt_saved_scans', JSON.stringify(savedCustomScans));
    const savePaperAccount = () => localStorage.setItem('dt_paper_account', JSON.stringify(paperAccount));
    const savePaperPositions = () => localStorage.setItem('dt_paper_positions', JSON.stringify(paperPositions));
    const savePaperOrders = () => localStorage.setItem('dt_paper_orders', JSON.stringify(orderHistory));

    // ----------------------------------------------------
    // 2. ROOT INITIALIZATION
    // ----------------------------------------------------
    const initApp = () => {
        initLocalStorageStores();
        AuthService.initUI();
        
        if (AuthService.isAuthenticated()) {
            setupMainUI();
        }
    };

    const setupMainUI = () => {
        // Load settings from Dhan Service
        DhanService.loadSettings();
        updateGlobalModeIndicator();

        // Initialize technical TV chart
        ChartModule.initChart('tradingview-chart-container');
        updateChartHeader();

        // Render indices grids
        renderIndicesGrid();

        // Screener Query rule list rendering
        renderRuleRows();
        renderSavedScansList();

        // Watchlist render
        renderWatchlist();
        renderQuickWatchlist();

        // Render paper trading account
        renderPaperTradingPanel();

        // Run default screener check on load
        runCustomScan();
    };

    const updateGlobalModeIndicator = () => {
        const indicator = document.getElementById('global-mode-indicator');
        const textSpan = indicator.querySelector('.text');
        
        if (DhanService.config.liveMode) {
            indicator.className = 'mode-badge live-mode';
            textSpan.textContent = 'LIVE DHAN CONNECTED';
        } else {
            indicator.className = 'mode-badge demo-mode';
            textSpan.textContent = 'DEMO MODE ACTIVE';
        }
    };

    // ----------------------------------------------------
    // 3. EVENT BINDINGS - AUTH
    // ----------------------------------------------------
    const loginForm = document.getElementById('login-form');
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const user = document.getElementById('username').value.trim();
        const pass = document.getElementById('password').value;

        const authResult = AuthService.login(user, pass);
        if (authResult.success) {
            initApp();
            setupMainUI();
        } else {
            showNotification('Access Denied', authResult.error);
        }
    });

    const demoBtn = document.getElementById('open-demo-btn');
    demoBtn.addEventListener('click', (e) => {
        e.preventDefault();
        AuthService.login('Demo Trader', '1234');
        initApp();
        setupMainUI();
    });

    const logoutBtn = document.getElementById('logout-btn');
    logoutBtn.addEventListener('click', () => {
        AuthService.logout();
        initApp();
    });

    // ----------------------------------------------------
    // 4. NAVIGATION & TABS SWITCHING
    // ----------------------------------------------------
    const navItems = document.querySelectorAll('.nav-item');
    const contentPanels = document.querySelectorAll('.content-panel');

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const targetPanelId = item.getAttribute('data-target');
            
            navItems.forEach(i => i.classList.remove('active'));
            item.classList.add('active');

            contentPanels.forEach(panel => {
                if (panel.id === targetPanelId) {
                    panel.classList.remove('hidden');
                } else {
                    panel.classList.add('hidden');
                }
            });

            // Adjust chart container dimensions on dashboard load
            if (targetPanelId === 'panel-dashboard' && ChartModule.chart) {
                const chartContainer = document.getElementById('tradingview-chart-container');
                if (chartContainer) {
                    ChartModule.chart.resize(chartContainer.clientWidth, chartContainer.clientHeight);
                    ChartModule.chart.timeScale().fitContent();
                }
            }
        });
    });

    // ----------------------------------------------------
    // 5. INDICES GRID RENDERING (TABS ON DASHBOARD)
    // ----------------------------------------------------
    const indicesTabs = document.querySelectorAll('.indices-tab');
    indicesTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            indicesTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            activeIndicesGroup = tab.getAttribute('data-indices-group');
            
            // Toggle Panes
            document.querySelectorAll('.indices-tab-pane').forEach(pane => {
                if (pane.id === `pane-${activeIndicesGroup}`) {
                    pane.classList.remove('hidden');
                } else {
                    pane.classList.add('hidden');
                }
            });

            renderIndicesGrid();
        });
    });

    function renderIndicesGrid() {
        const container = document.getElementById(`grid-${activeIndicesGroup}`);
        if (!container) return;

        container.innerHTML = '';
        const allIndices = DhanService.getIndices();

        Object.keys(allIndices).forEach(symbol => {
            const idx = allIndices[symbol];
            
            // Filter categories
            if (activeIndicesGroup === 'nifty-broader' && idx.category !== 'broader') return;
            if (activeIndicesGroup === 'nifty-sectoral' && idx.category !== 'sectoral') return;
            if (activeIndicesGroup === 'global-indices' && idx.category !== 'global') return;

            const card = document.createElement('div');
            card.className = 'index-grid-card';
            
            const sign = idx.change >= 0 ? '+' : '';
            const changeClass = idx.change >= 0 ? 'positive' : 'negative';

            card.innerHTML = `
                <span class="name">${idx.name}</span>
                <span class="price">₹${idx.price.toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                <span class="change ${changeClass}">${sign}${idx.change.toFixed(2)}%</span>
            `;

            container.appendChild(card);
        });
    }

    // ----------------------------------------------------
    // 6. CHART CONTROLS & TIMEFRAMES
    // ----------------------------------------------------
    const intervalButtons = document.querySelectorAll('#chart-interval-selectors button');
    intervalButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            intervalButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            activeInterval = btn.getAttribute('data-interval');
            ChartModule.loadSymbolData(activeSymbol, activeInterval);
        });
    });

    const indicatorButtons = document.querySelectorAll('.toggle-indicator');
    indicatorButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const indicatorName = btn.getAttribute('data-indicator');
            const isActive = ChartModule.toggleIndicator(indicatorName);
            
            if (isActive) btn.classList.add('active');
            else btn.classList.remove('active');
        });
    });

    function updateChartHeader() {
        const stock = DhanService.getStocks()[activeSymbol];
        if (!stock) return;

        document.getElementById('chart-symbol').textContent = stock.symbol;
        document.getElementById('chart-company-name').textContent = stock.name;
        
        const priceTick = document.getElementById('chart-price-tick');
        const sign = stock.change >= 0 ? '+' : '';
        priceTick.textContent = `₹${stock.ltp.toFixed(2)} (${sign}${stock.change.toFixed(2)}%)`;
        priceTick.className = `price-tick ${stock.change >= 0 ? 'positive' : 'negative'}`;

        updateEstimatedMargin();
    }

    // Ticker lookup suggestions
    const searchInput = document.getElementById('ticker-search');
    const searchDropdown = document.getElementById('search-results');

    searchInput.addEventListener('input', () => {
        const query = searchInput.value;
        const matches = DhanService.searchStocks(query);

        if (matches.length === 0) {
            searchDropdown.classList.add('hidden');
            return;
        }

        searchDropdown.innerHTML = '';
        matches.slice(0, 8).forEach(stock => {
            const div = document.createElement('div');
            div.className = 'search-item';
            
            const sign = stock.change >= 0 ? '+' : '';
            const changeClass = stock.change >= 0 ? 'positive' : 'negative';

            div.innerHTML = `
                <div>
                    <span class="symbol">${stock.symbol}</span>
                    <span class="name">${stock.name}</span>
                </div>
                <div class="text-right">
                    <div class="price">₹${stock.ltp.toFixed(2)}</div>
                    <div class="change ${changeClass}">${sign}${stock.change.toFixed(2)}%</div>
                </div>
            `;

            div.addEventListener('click', () => {
                activeSymbol = stock.symbol;
                updateChartHeader();
                ChartModule.loadSymbolData(activeSymbol, activeInterval);
                searchInput.value = '';
                searchDropdown.classList.add('hidden');
            });

            searchDropdown.appendChild(div);
        });

        searchDropdown.classList.remove('hidden');
    });

    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !searchDropdown.contains(e.target)) {
            searchDropdown.classList.add('hidden');
        }
    });

    // ----------------------------------------------------
    // 7. CHARTINK-STYLE CUSTOM SCREENER
    // ----------------------------------------------------
    const rulesContainer = document.getElementById('custom-query-rules');
    
    // Add rule row click handler
    document.getElementById('add-rule-btn').addEventListener('click', () => {
        activeScreenerRules.push({ timeframe: '1d', fieldA: 'close', op: 'gt', fieldB: 'sma50', constantVal: '' });
        renderRuleRows();
    });

    // Render rule selector elements
    function renderRuleRows() {
        if (!rulesContainer) return;
        rulesContainer.innerHTML = '';

        activeScreenerRules.forEach((rule, idx) => {
            const row = document.createElement('div');
            row.className = 'query-rule-row';
            
            row.innerHTML = `
                <span class="query-text">And where [</span>
                <select class="query-select rule-timeframe" data-idx="${idx}">
                    <option value="15m" ${rule.timeframe==='15m'?'selected':''}>15m</option>
                    <option value="30m" ${rule.timeframe==='30m'?'selected':''}>30m</option>
                    <option value="1h" ${rule.timeframe==='1h'?'selected':''}>1h</option>
                    <option value="1d" ${rule.timeframe==='1d'?'selected':''}>1d</option>
                </select>
                <span class="query-text">]</span>
                
                <select class="query-select rule-field-a" data-idx="${idx}">
                    <option value="close" ${rule.fieldA==='close'?'selected':''}>Close</option>
                    <option value="open" ${rule.fieldA==='open'?'selected':''}>Open</option>
                    <option value="high" ${rule.fieldA==='high'?'selected':''}>High</option>
                    <option value="low" ${rule.fieldA==='low'?'selected':''}>Low</option>
                    <option value="volume" ${rule.fieldA==='volume'?'selected':''}>Volume</option>
                    <option value="rsi" ${rule.fieldA==='rsi'?'selected':''}>RSI (14)</option>
                    <option value="sma20" ${rule.fieldA==='sma20'?'selected':''}>SMA (20)</option>
                    <option value="sma50" ${rule.fieldA==='sma50'?'selected':''}>SMA (50)</option>
                    <option value="sma200" ${rule.fieldA==='sma200'?'selected':''}>SMA (200)</option>
                </select>

                <select class="query-select rule-op" data-idx="${idx}">
                    <option value="gt" ${rule.op==='gt'?'selected':''}>is greater than</option>
                    <option value="lt" ${rule.op==='lt'?'selected':''}>is less than</option>
                    <option value="gte" ${rule.op==='gte'?'selected':''}>is greater/equal than</option>
                    <option value="lte" ${rule.op==='lte'?'selected':''}>is less/equal than</option>
                    <option value="cross_above" ${rule.op==='cross_above'?'selected':''}>crosses above</option>
                    <option value="cross_below" ${rule.op==='cross_below'?'selected':''}>crosses below</option>
                </select>

                <select class="query-select rule-field-b" data-idx="${idx}">
                    <option value="close" ${rule.fieldB==='close'?'selected':''}>Close</option>
                    <option value="open" ${rule.fieldB==='open'?'selected':''}>Open</option>
                    <option value="high" ${rule.fieldB==='high'?'selected':''}>High</option>
                    <option value="low" ${rule.fieldB==='low'?'selected':''}>Low</option>
                    <option value="volume" ${rule.fieldB==='volume'?'selected':''}>Volume</option>
                    <option value="rsi" ${rule.fieldB==='rsi'?'selected':''}>RSI (14)</option>
                    <option value="sma20" ${rule.fieldB==='sma20'?'selected':''}>SMA (20)</option>
                    <option value="sma50" ${rule.fieldB==='sma50'?'selected':''}>SMA (50)</option>
                    <option value="sma200" ${rule.fieldB==='sma200'?'selected':''}>SMA (200)</option>
                    <option value="constant" ${rule.fieldB==='constant'?'selected':''}>Constant Value</option>
                </select>

                <input type="number" class="query-input rule-constant-val ${rule.fieldB==='constant'?'':'hidden'}" data-idx="${idx}" value="${rule.constantVal}" placeholder="50">
                
                <button class="remove-rule-btn" data-idx="${idx}" title="Remove rule"><i class="fa-regular fa-trash-can"></i></button>
            `;

            // Bind values update change triggers
            row.querySelector('.rule-timeframe').addEventListener('change', (e) => { rule.timeframe = e.target.value; });
            row.querySelector('.rule-field-a').addEventListener('change', (e) => { rule.fieldA = e.target.value; });
            row.querySelector('.rule-op').addEventListener('change', (e) => { rule.op = e.target.value; });
            
            const fieldBSelect = row.querySelector('.rule-field-b');
            const constInput = row.querySelector('.rule-constant-val');
            
            fieldBSelect.addEventListener('change', (e) => {
                rule.fieldB = e.target.value;
                if (rule.fieldB === 'constant') {
                    constInput.classList.remove('hidden');
                } else {
                    constInput.classList.add('hidden');
                }
            });

            constInput.addEventListener('input', (e) => {
                rule.constantVal = e.target.value;
            });

            row.querySelector('.remove-rule-btn').addEventListener('click', () => {
                activeScreenerRules.splice(idx, 1);
                renderRuleRows();
            });

            rulesContainer.appendChild(row);
        });
    }

    // Run Custom Scan
    const runScanBtn = document.getElementById('run-custom-scan-btn');
    if (runScanBtn) {
        runScanBtn.addEventListener('click', runCustomScan);
    }

    let lastScanResults = []; // Cache results for CSV export

    function runCustomScan() {
        const universe = document.getElementById('screener-universe-select').value;
        const results = ScreenerEngine.runCustomScan(activeScreenerRules, universe, customWatchlistSymbols);
        
        lastScanResults = results;
        populateScreenerTable(results);
    }

    function populateScreenerTable(results) {
        const tbody = document.getElementById('screener-results-body');
        const countBadge = document.getElementById('results-count');
        if (!tbody) return;

        countBadge.textContent = `${results.length} Stocks Found`;
        tbody.innerHTML = '';

        if (results.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center" style="color:var(--text-muted);">No stock meets scanner filters. Try relaxing criteria.</td></tr>`;
            return;
        }

        results.forEach(item => {
            const tr = document.createElement('tr');
            const sign = item.change >= 0 ? '+' : '';
            const changeClass = item.change >= 0 ? 'positive' : 'negative';

            tr.innerHTML = `
                <td style="font-weight:700; color:var(--primary); cursor:pointer;">${item.symbol}</td>
                <td>
                    <div style="font-weight:500;">${item.name}</div>
                    <div style="font-size:0.75rem; color:var(--text-muted);">${item.scanNotes}</div>
                </td>
                <td class="text-right font-heading">₹${item.price.toFixed(2)}</td>
                <td class="text-right ${changeClass}">${sign}${item.change.toFixed(2)}%</td>
                <td class="text-right">${item.volume.toLocaleString()} <span style="font-size:0.75rem; color:var(--accent);">(${item.volumeMult}x)</span></td>
                <td class="text-right" style="font-weight:600;">${item.rsi}</td>
                <td class="text-center">
                    <button class="btn-secondary btn-run-chart"><i class="fa-solid fa-chart-line"></i> Chart</button>
                    <button class="btn-secondary btn-run-add"><i class="fa-solid fa-plus"></i> Watchlist</button>
                </td>
            `;

            tr.querySelector('td').addEventListener('click', () => selectStockForChart(item.symbol));
            tr.querySelector('.btn-run-chart').addEventListener('click', () => selectStockForChart(item.symbol));
            
            tr.querySelector('.btn-run-add').addEventListener('click', () => {
                if (!customWatchlistSymbols.includes(item.symbol)) {
                    customWatchlistSymbols.push(item.symbol);
                    saveCustomWatchlist();
                    renderWatchlist();
                    showNotification('Watchlist Updated', `${item.symbol} added to Custom Watchlist.`);
                }
            });

            tbody.appendChild(tr);
        });
    }

    function selectStockForChart(symbol) {
        activeSymbol = symbol;
        updateChartHeader();
        ChartModule.loadSymbolData(activeSymbol, activeInterval);
        document.querySelector('.nav-item[data-target="panel-dashboard"]').click();
    }

    // CSV Download generator
    document.getElementById('export-screener-csv').addEventListener('click', () => {
        if (lastScanResults.length === 0) {
            showNotification('Export Failed', 'No scan results found to export.');
            return;
        }

        let csv = 'Symbol,Company Name,Price (INR),Daily Change (%),Volume,Volume Multiplier,RSI(14)\n';
        lastScanResults.forEach(item => {
            csv += `${item.symbol},"${item.name}",${item.price},${item.change},${item.volume},${item.volumeMult},${item.rsi}\n`;
        });

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `deltatrade_scan_results_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        showNotification('File Downloaded', 'Screener results saved to CSV successfully.');
    });

    // Save Custom Scan criteria
    document.getElementById('save-screener-btn').addEventListener('click', () => {
        const nameInput = document.getElementById('save-screener-name');
        const scanName = nameInput.value.trim();
        const universe = document.getElementById('screener-universe-select').value;

        if (!scanName) {
            showNotification('Input Required', 'Please enter a name for your custom scan.');
            return;
        }

        savedCustomScans.push({
            name: scanName,
            rules: JSON.parse(JSON.stringify(activeScreenerRules)), // Deep copy rules
            universe: universe
        });

        saveSavedScans();
        renderSavedScansList();
        nameInput.value = '';
        showNotification('Scan Saved', `"${scanName}" added to Saved Custom Scans list.`);
    });

    // Saved scans list rendering
    function renderSavedScansList() {
        const container = document.getElementById('saved-scans-list-container');
        if (!container) return;

        container.innerHTML = '';
        if (savedCustomScans.length === 0) {
            container.innerHTML = `<span class="no-scans-msg">No saved custom scans yet.</span>`;
            return;
        }

        savedCustomScans.forEach((scan, idx) => {
            const item = document.createElement('div');
            item.className = 'saved-scan-item';
            
            const universeText = scan.universe.toUpperCase().replace('_', ' ');

            item.innerHTML = `
                <div>
                    <div class="scan-name">${scan.name}</div>
                    <div class="scan-uni">${universeText}</div>
                </div>
                <button class="delete-saved-btn" data-idx="${idx}" title="Delete"><i class="fa-regular fa-trash-can"></i></button>
            `;

            // Click to load rules and run scan
            item.addEventListener('click', (e) => {
                if (e.target.closest('.delete-saved-btn')) return; // Ignore if clicking delete
                
                activeScreenerRules = JSON.parse(JSON.stringify(scan.rules));
                document.getElementById('screener-universe-select').value = scan.universe;
                
                renderRuleRows();
                runCustomScan();
            });

            // Delete Saved Scan
            item.querySelector('.delete-saved-btn').addEventListener('click', () => {
                savedCustomScans.splice(idx, 1);
                saveSavedScans();
                renderSavedScansList();
            });

            container.appendChild(item);
        });
    }

    // ----------------------------------------------------
    // 8. WATCHLIST & UNIVERSES BINDINGS
    // ----------------------------------------------------
    const universeToggle = document.getElementById('watchlist-universe-toggle');
    if (universeToggle) {
        universeToggle.addEventListener('change', () => {
            activeWatchlistUniverse = universeToggle.value;
            
            // Show/hide autocomplete insert input depending on custom vs predefined
            const addWrapper = document.getElementById('watchlist-add-wrapper');
            if (activeWatchlistUniverse === 'my_watchlist') {
                addWrapper.classList.remove('hidden');
            } else {
                addWrapper.classList.add('hidden');
            }

            renderWatchlist();
        });
    }

    function renderWatchlist() {
        const tbody = document.getElementById('watchlist-table-body');
        if (!tbody) return;

        tbody.innerHTML = '';
        let targetList = [];
        let isIndicesWL = false;

        // Fetch targeted stock sets
        if (activeWatchlistUniverse === 'my_watchlist') {
            targetList = customWatchlistSymbols.map(sym => DhanService.getStocks()[sym]).filter(Boolean);
        } else if (activeWatchlistUniverse === 'important_indices') {
            isIndicesWL = true;
            targetList = Object.values(DhanService.getIndices());
        } else if (activeWatchlistUniverse === 'sectoral_watch') {
            isIndicesWL = true;
            targetList = Object.values(DhanService.getIndices()).filter(idx => idx.category === 'sectoral');
        } else {
            // Preset stock universes
            targetList = DhanService.getStocksByUniverse(activeWatchlistUniverse);
        }

        if (targetList.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="color:var(--text-muted);">Watchlist is empty.</td></tr>`;
            return;
        }

        targetList.forEach(stock => {
            const tr = document.createElement('tr');
            const sign = stock.change >= 0 ? '+' : '';
            const changeClass = stock.change >= 0 ? 'positive' : 'negative';

            if (isIndicesWL) {
                // Formatting for index listings
                tr.innerHTML = `
                    <td style="font-weight:700; color:var(--accent);">${stock.symbol}</td>
                    <td>${stock.name}</td>
                    <td class="text-right font-accent">₹${stock.price.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td class="text-right ${changeClass}">${sign}${stock.change.toFixed(2)}%</td>
                    <td class="text-right" style="color:var(--text-muted); font-size:0.75rem;">Index Benchmark</td>
                    <td class="text-center">--</td>
                `;
            } else {
                // Formatting for standard stocks
                tr.innerHTML = `
                    <td style="font-weight:700; color:var(--primary); cursor:pointer;">${stock.symbol}</td>
                    <td>${stock.name}</td>
                    <td class="text-right font-accent" id="watch-ltp-${stock.symbol}">₹${stock.ltp.toFixed(2)}</td>
                    <td class="text-right ${changeClass}" id="watch-change-${stock.symbol}">${sign}${stock.change.toFixed(2)}%</td>
                    <td class="text-right" style="color:var(--text-muted); font-size:0.8rem;">
                        H: ₹${stock.high.toFixed(1)} / L: ₹${stock.low.toFixed(1)}
                    </td>
                    <td class="text-center">
                        <button class="btn-secondary btn-chart-select" data-symbol="${stock.symbol}" title="View Chart"><i class="fa-solid fa-chart-line"></i> Chart</button>
                        ${activeWatchlistUniverse === 'my_watchlist' ? `<button class="btn-secondary btn-remove-watchlist" data-symbol="${stock.symbol}" title="Delete"><i class="fa-regular fa-trash-can"></i></button>` : ''}
                    </td>
                `;

                tr.querySelector('td').addEventListener('click', () => selectStockForChart(stock.symbol));
                tr.querySelector('.btn-chart-select').addEventListener('click', () => selectStockForChart(stock.symbol));

                if (activeWatchlistUniverse === 'my_watchlist') {
                    tr.querySelector('.btn-remove-watchlist').addEventListener('click', () => {
                        customWatchlistSymbols = customWatchlistSymbols.filter(s => s !== stock.symbol);
                        saveCustomWatchlist();
                        renderWatchlist();
                        renderQuickWatchlist();
                    });
                }
            }

            tbody.appendChild(tr);
        });
    }

    function renderQuickWatchlist() {
        const quickContainer = document.getElementById('quick-watchlist-list');
        if (!quickContainer) return;

        quickContainer.innerHTML = '';
        // Dashboard watchlist is loaded from Custom Watchlist Symbols
        customWatchlistSymbols.forEach(symbol => {
            const stock = DhanService.getStocks()[symbol];
            if (!stock) return;

            const div = document.createElement('div');
            div.className = 'quick-item';
            const sign = stock.change >= 0 ? '+' : '';
            const changeClass = stock.change >= 0 ? 'positive' : 'negative';

            div.innerHTML = `
                <div class="quick-symbol-info">
                    <span class="quick-symbol">${stock.symbol}</span>
                    <span class="quick-name">${stock.name.split(' ')[0]}</span>
                </div>
                <div class="quick-price-info">
                    <span class="quick-price">₹${stock.ltp.toFixed(2)}</span>
                    <span class="quick-change ${changeClass}">${sign}${stock.change.toFixed(2)}%</span>
                </div>
            `;

            div.addEventListener('click', () => selectStockForChart(stock.symbol));
            quickContainer.appendChild(div);
        });
    }

    // Watchlist add stock autocompletes
    const wlInput = document.getElementById('watchlist-add-input');
    const wlDropdown = document.getElementById('watchlist-search-results');

    wlInput.addEventListener('input', () => {
        const query = wlInput.value;
        const matches = DhanService.searchStocks(query);

        if (matches.length === 0) {
            wlDropdown.classList.add('hidden');
            return;
        }

        wlDropdown.innerHTML = '';
        matches.slice(0, 6).forEach(stock => {
            const div = document.createElement('div');
            div.className = 'search-item';
            div.innerHTML = `<span class="symbol">${stock.symbol}</span> <span class="name">${stock.name}</span>`;
            
            div.addEventListener('click', () => {
                if (!customWatchlistSymbols.includes(stock.symbol)) {
                    customWatchlistSymbols.push(stock.symbol);
                    saveCustomWatchlist();
                    renderWatchlist();
                    renderQuickWatchlist();
                }
                wlInput.value = '';
                wlDropdown.classList.add('hidden');
            });
            wlDropdown.appendChild(div);
        });
        wlDropdown.classList.remove('hidden');
    });

    document.addEventListener('click', (e) => {
        if (!wlInput.contains(e.target) && !wlDropdown.contains(e.target)) {
            wlDropdown.classList.add('hidden');
        }
    });

    // ----------------------------------------------------
    // 9. PAPER TRADING SYSTEM & PERFORMANCE cockpit
    // ----------------------------------------------------
    const buyTabBtn = document.getElementById('order-buy-tab');
    const sellTabBtn = document.getElementById('order-sell-tab');
    const submitOrderBtn = document.getElementById('submit-order-btn');
    const orderQtyInput = document.getElementById('order-qty');
    const orderProductSelect = document.getElementById('order-product-type');
    const orderPriceInput = document.getElementById('order-price');
    const limitContainer = document.getElementById('limit-price-container');

    let activeOrderDirection = 'BUY';

    buyTabBtn.addEventListener('click', () => {
        buyTabBtn.classList.add('active');
        sellTabBtn.classList.remove('active');
        submitOrderBtn.className = 'btn-buy';
        submitOrderBtn.textContent = 'PLACE BUY ORDER';
        activeOrderDirection = 'BUY';
        updateEstimatedMargin();
    });

    sellTabBtn.addEventListener('click', () => {
        sellTabBtn.classList.add('active');
        buyTabBtn.classList.remove('active');
        submitOrderBtn.className = 'btn-sell';
        submitOrderBtn.textContent = 'PLACE SELL ORDER';
        activeOrderDirection = 'SELL';
        updateEstimatedMargin();
    });

    orderProductSelect.addEventListener('change', () => {
        if (orderProductSelect.value === 'LIMIT') {
            limitContainer.classList.remove('hidden');
            const stock = DhanService.getStocks()[activeSymbol];
            if (stock) orderPriceInput.value = stock.ltp.toFixed(2);
        } else {
            limitContainer.classList.add('hidden');
        }
        updateEstimatedMargin();
    });

    orderQtyInput.addEventListener('input', updateEstimatedMargin);
    orderPriceInput.addEventListener('input', updateEstimatedMargin);

    function updateEstimatedMargin() {
        const stock = DhanService.getStocks()[activeSymbol];
        if (!stock) return;

        const qty = parseInt(orderQtyInput.value) || 1;
        const price = orderProductSelect.value === 'LIMIT' ? parseFloat(orderPriceInput.value) : stock.ltp;
        const val = qty * price;
        
        let estMargin = val;
        if (orderProductSelect.value === 'INTRADAY') {
            estMargin = val / 5;
        }

        document.getElementById('order-est-margin').textContent = `₹${estMargin.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    }

    submitOrderBtn.addEventListener('click', () => {
        const stock = DhanService.getStocks()[activeSymbol];
        if (!stock) return;

        const qty = parseInt(orderQtyInput.value);
        if (!qty || qty <= 0) {
            showNotification('Order Denied', 'Please enter a valid order quantity.');
            return;
        }

        const orderType = orderProductSelect.value;
        const executionPrice = orderType === 'LIMIT' ? parseFloat(orderPriceInput.value) : stock.ltp;

        processPaperTrade(activeSymbol, activeOrderDirection, qty, executionPrice, orderType);
    });

    function processPaperTrade(symbol, direction, qty, price, product) {
        const orderVal = qty * price;
        
        // Validate capital constraint on BUY trades
        if (direction === 'BUY' && paperAccount.cash < orderVal) {
            showNotification('Insufficent Cash', `Available Cash: ₹${paperAccount.cash.toFixed(2)} is less than trade size ₹${orderVal.toFixed(2)}.`);
            return;
        }

        const timestamp = new Date().toLocaleTimeString();

        // 1. Write order log
        const orderRecord = {
            time: timestamp,
            symbol: symbol,
            type: direction,
            product: product,
            qty: qty,
            price: price,
            status: 'EXECUTED'
        };

        orderHistory.unshift(orderRecord);
        savePaperOrders();

        // 2. Process trade positioning
        const existingIdx = paperPositions.findIndex(p => p.symbol === symbol);

        if (existingIdx >= 0) {
            const pos = paperPositions[existingIdx];
            
            if (pos.direction === direction) {
                // Add to position size
                const totalCost = (pos.qty * pos.avgPrice) + (qty * price);
                pos.qty += qty;
                pos.avgPrice = parseFloat((totalCost / pos.qty).toFixed(2));
                
                // Deduct cash if buying
                if (direction === 'BUY') paperAccount.cash -= orderVal;
                else paperAccount.cash += orderVal; // Cash increases on short sells
            } else {
                // Partially closing or reversing position
                const closedQty = Math.min(pos.qty, qty);
                const closedVal = closedQty * price;
                const costBasis = closedQty * pos.avgPrice;
                
                // Calculate PnL on closed portion
                let realizedPnL = 0;
                if (pos.direction === 'BUY') {
                    realizedPnL = closedVal - costBasis; // Profit if selling higher than bought
                    paperAccount.cash += closedVal; // cash back from selling assets
                } else {
                    realizedPnL = costBasis - closedVal; // Short selling profit
                    paperAccount.cash -= closedVal; // Cash deduction on covers
                }

                // Update accounts
                paperAccount.realizedPnL += realizedPnL;
                paperAccount.totalTrades++;
                
                if (realizedPnL >= 0) {
                    paperAccount.winsCount++;
                    paperAccount.totalWinsVal += realizedPnL;
                } else {
                    paperAccount.lossesCount++;
                    paperAccount.totalLossesVal += Math.abs(realizedPnL);
                }

                if (pos.qty > qty) {
                    pos.qty -= qty;
                } else if (pos.qty === qty) {
                    paperPositions.splice(existingIdx, 1);
                } else {
                    // Reverse position direction
                    const extraQty = qty - pos.qty;
                    pos.direction = direction;
                    pos.qty = extraQty;
                    pos.avgPrice = price;
                    
                    if (direction === 'BUY') paperAccount.cash -= (extraQty * price);
                    else paperAccount.cash += (extraQty * price);
                }
            }
        } else {
            // Create fresh trade position
            paperPositions.push({
                symbol: symbol,
                direction: direction,
                qty: qty,
                avgPrice: price
            });
            
            if (direction === 'BUY') paperAccount.cash -= orderVal;
            else paperAccount.cash += orderVal;
        }

        savePaperAccount();
        savePaperPositions();
        renderPaperTradingPanel();

        showNotification('Trade Executed', `${direction} trade for ${qty} shares of ${symbol} completed.`);
    }

    function renderPaperTradingPanel() {
        const positionsBody = document.getElementById('positions-table-body');
        const ordersBody = document.getElementById('orders-table-body');

        let totalOpenAssets = 0;
        let totalUnrealizedPnL = 0;

        if (positionsBody) {
            positionsBody.innerHTML = '';
            
            if (paperPositions.length === 0) {
                positionsBody.innerHTML = `<tr><td colspan="7" class="text-center" style="color:var(--text-muted);">No open trade positions.</td></tr>`;
            } else {
                paperPositions.forEach((pos, idx) => {
                    const stock = DhanService.getStocks()[pos.symbol] || { ltp: pos.avgPrice };
                    const currentVal = pos.qty * stock.ltp;
                    const investedVal = pos.qty * pos.avgPrice;
                    
                    let pnl = pos.direction === 'BUY' ? currentVal - investedVal : investedVal - currentVal;
                    
                    totalOpenAssets += pos.direction === 'BUY' ? currentVal : 0; // Asset valuation of longs
                    totalUnrealizedPnL += pnl;

                    const pnlClass = pnl >= 0 ? 'positive' : 'negative';
                    const sign = pnl >= 0 ? '+' : '';

                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td style="font-weight:700;"><span class="badge" style="background:${pos.direction==='BUY'?'var(--success-bg)':'var(--danger-bg)'}; color:${pos.direction==='BUY'?'var(--success)':'var(--danger)'}; border-color:transparent;">${pos.direction}</span> ${pos.symbol}</td>
                        <td>${pos.qty}</td>
                        <td class="text-right">₹${pos.avgPrice.toFixed(2)}</td>
                        <td class="text-right" id="pos-ltp-${pos.symbol}">₹${stock.ltp.toFixed(2)}</td>
                        <td class="text-right">₹${currentVal.toFixed(2)}</td>
                        <td class="text-right ${pnlClass}" id="pos-pnl-${pos.symbol}">${sign}₹${pnl.toFixed(2)}</td>
                        <td class="text-center">
                            <button class="btn-secondary btn-close-position" data-idx="${idx}">Exit Position</button>
                        </td>
                    `;

                    tr.querySelector('.btn-close-position').addEventListener('click', () => {
                        const exitPrice = stock.ltp;
                        const oppositeDir = pos.direction === 'BUY' ? 'SELL' : 'BUY';
                        processPaperTrade(pos.symbol, oppositeDir, pos.qty, exitPrice, 'MARKET');
                    });

                    positionsBody.appendChild(tr);
                });
            }
        }

        // Render Order Ledger
        if (ordersBody) {
            ordersBody.innerHTML = '';
            if (orderHistory.length === 0) {
                ordersBody.innerHTML = `<tr><td colspan="7" class="text-center" style="color:var(--text-muted);">No orders in ledger.</td></tr>`;
            } else {
                orderHistory.slice(0, 15).forEach(ord => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td>${ord.time}</td>
                        <td style="font-weight:700; color:var(--primary);">${ord.symbol}</td>
                        <td><span class="badge" style="background:${ord.type==='BUY'?'var(--success-bg)':'var(--danger-bg)'}; color:${ord.type==='BUY'?'var(--success)':'var(--danger)'}; border-color:transparent;">${ord.type}</span></td>
                        <td>${ord.product}</td>
                        <td class="text-right">${ord.qty}</td>
                        <td class="text-right">₹${ord.price.toFixed(2)}</td>
                        <td><span style="color:var(--success); font-weight:600;"><i class="fa-regular fa-circle-check"></i> ${ord.status}</span></td>
                    `;
                    ordersBody.appendChild(tr);
                });
            }
        }

        // 3. Compute Net Asset Equity Valuation
        const netWorth = paperAccount.cash + totalOpenAssets + totalUnrealizedPnL;
        
        document.getElementById('paper-net-worth').textContent = `₹${netWorth.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        document.getElementById('paper-cash').textContent = `₹${paperAccount.cash.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        document.getElementById('paper-assets').textContent = `₹${totalOpenAssets.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        
        const realizedEl = document.getElementById('paper-realized');
        const sign = paperAccount.realizedPnL >= 0 ? '+' : '';
        realizedEl.textContent = `${sign}₹${paperAccount.realizedPnL.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        realizedEl.className = `value ${paperAccount.realizedPnL >= 0 ? 'positive' : 'negative'}`;

        // 4. Update Win rate cockpit metrics
        const winRate = paperAccount.totalTrades > 0 ? (paperAccount.winsCount / paperAccount.totalTrades * 100) : 0;
        const avgWin = paperAccount.winsCount > 0 ? (paperAccount.totalWinsVal / paperAccount.winsCount) : 0;
        const avgLoss = paperAccount.lossesCount > 0 ? (paperAccount.totalLossesVal / paperAccount.lossesCount) : 0;

        document.getElementById('paper-win-rate').textContent = `${winRate.toFixed(1)}%`;
        document.getElementById('paper-trade-count').textContent = paperAccount.totalTrades;
        document.getElementById('paper-avg-win').textContent = `₹${avgWin.toFixed(2)}`;
        document.getElementById('paper-avg-loss').textContent = `₹${avgLoss.toFixed(2)}`;
    }

    // Square Off All trades click action
    const squareAllBtn = document.getElementById('close-all-positions-btn');
    if (squareAllBtn) {
        squareAllBtn.addEventListener('click', () => {
            if (paperPositions.length === 0) return;
            
            // Execute closing orders for all active trades
            paperPositions.forEach(pos => {
                const stock = DhanService.getStocks()[pos.symbol] || { ltp: pos.avgPrice };
                const oppositeDir = pos.direction === 'BUY' ? 'SELL' : 'BUY';
                
                const closedVal = pos.qty * stock.ltp;
                const costBasis = pos.qty * pos.avgPrice;
                
                let realizedPnL = 0;
                if (pos.direction === 'BUY') {
                    realizedPnL = closedVal - costBasis;
                    paperAccount.cash += closedVal;
                } else {
                    realizedPnL = costBasis - closedVal;
                    paperAccount.cash -= closedVal;
                }

                paperAccount.realizedPnL += realizedPnL;
                paperAccount.totalTrades++;

                if (realizedPnL >= 0) {
                    paperAccount.winsCount++;
                    paperAccount.totalWinsVal += realizedPnL;
                } else {
                    paperAccount.lossesCount++;
                    paperAccount.totalLossesVal += Math.abs(realizedPnL);
                }

                // Add record to Order ledger
                orderHistory.unshift({
                    time: new Date().toLocaleTimeString(),
                    symbol: pos.symbol,
                    type: oppositeDir,
                    product: 'MARKET',
                    qty: pos.qty,
                    price: stock.ltp,
                    status: 'EXECUTED'
                });
            });

            paperPositions = [];
            savePaperAccount();
            savePaperPositions();
            savePaperOrders();
            renderPaperTradingPanel();
            showNotification('Positions Squared Off', 'All active simulator trade positions have been squared off at market price.');
        });
    }

    // ----------------------------------------------------
    // 10. DHAN CREDENTIALS FORM ACTIONS
    // ----------------------------------------------------
    const settingsForm = document.getElementById('dhan-settings-form');
    settingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const clientID = document.getElementById('setting-dhan-client-id').value.trim();
        const token = document.getElementById('setting-dhan-token').value.trim();
        const enableLive = document.getElementById('setting-enable-live-api').checked;

        if (enableLive && (!clientID || !token)) {
            showNotification('Validation Error', 'Client ID and Access Token are required to enable Live connection.');
            return;
        }

        DhanService.saveSettings(enableLive, clientID, token);
        updateGlobalModeIndicator();
        showNotification('Settings Saved', 'Connection settings updated. Active mode: ' + (enableLive ? 'Live API.' : 'Simulation Sandbox.'));
    });

    // ----------------------------------------------------
    // 11. LIVE TICK TICKERS BINDINGS
    // ----------------------------------------------------
    window.addEventListener('dt-quotes-updated', (e) => {
        const data = e.detail;
        const stocks = data.stocks;
        const indices = data.indices;
        const fiiDii = data.fiiDii;

        // 1. Update Top Bar index headers Nifty 50, Bank Nifty, Sensex
        updateTopbarIndexCards(indices);

        // 2. Update India VIX KPI and sentiment values on Dashboard
        if (indices['INDIA_VIX']) {
            const vix = indices['INDIA_VIX'];
            const sign = vix.change >= 0 ? '+' : '';
            const colorClass = vix.change >= 0 ? 'negative' : 'positive'; // Volatility increase is generally bearish/negative for stocks

            document.getElementById('kpi-vix').textContent = vix.price.toFixed(2);
            const trendEl = document.getElementById('kpi-vix-change');
            trendEl.innerHTML = `<i class="fa-solid fa-${vix.change>=0?'arrow-trend-up':'arrow-trend-down'}"></i> ${sign}${vix.change.toFixed(2)}% today`;
            trendEl.className = `kpi-trend ${colorClass}`;
            
            // Calc dynamic sentiment meter
            const sentimentVal = document.getElementById('kpi-sentiment');
            if (vix.price > 17) {
                sentimentVal.textContent = 'HIGH RISK / FEAR';
                sentimentVal.className = 'kpi-value negative';
            } else if (vix.price < 12) {
                sentimentVal.textContent = 'EXTREME BULLISH';
                sentimentVal.className = 'kpi-value positive';
            } else {
                sentimentVal.textContent = 'STABLE BULLISH';
                sentimentVal.className = 'kpi-value positive';
            }
        }

        // 3. Update top gainer and volume leaders cards
        updateTopPerformers(stocks);

        // 4. Update the active dashboard index tabs grids
        renderIndicesGrid();

        // 5. Update Advance/Decline indicators
        updateAdvanceDeclineBars(stocks);

        // 6. Update FII/DII Net Flow values
        updateFIIDIIFlowCard(fiiDii);

        // 7. Update active chart price tick
        if (stocks[activeSymbol]) {
            const stock = stocks[activeSymbol];
            const priceTickEl = document.getElementById('chart-price-tick');
            const sign = stock.change >= 0 ? '+' : '';
            priceTickEl.textContent = `₹${stock.ltp.toFixed(2)} (${sign}${stock.change.toFixed(2)}%)`;
            priceTickEl.className = `price-tick ${stock.change >= 0 ? 'positive' : 'negative'}`;

            ChartModule.updateLiveTick(activeSymbol, stock.ltp, stock.volume);
        }

        // 8. Update Watchlist Table live prices
        if (activeWatchlistUniverse === 'important_indices' || activeWatchlistUniverse === 'sectoral_watch') {
            renderWatchlist();
        } else {
            let targetList = [];
            if (activeWatchlistUniverse === 'my_watchlist') {
                targetList = customWatchlistSymbols;
            } else {
                targetList = DhanService.universes[activeWatchlistUniverse] || [];
            }

            targetList.forEach(symbol => {
                const stock = stocks[symbol];
                if (!stock) return;

                const ltpEl = document.getElementById(`watch-ltp-${symbol}`);
                const changeEl = document.getElementById(`watch-change-${symbol}`);
                
                if (ltpEl && changeEl) {
                    const sign = stock.change >= 0 ? '+' : '';
                    ltpEl.textContent = `₹${stock.ltp.toFixed(2)}`;
                    changeEl.textContent = `${sign}${stock.change.toFixed(2)}%`;
                    
                    ltpEl.style.transition = 'color 0.15s';
                    ltpEl.style.color = stock.change >= 0 ? '#34d399' : '#f87171';
                    setTimeout(() => { ltpEl.style.color = 'var(--text-main)'; }, 350);
                }
            });
        }

        // 9. Update Active trading positions rows
        let posUpdated = false;
        paperPositions.forEach(pos => {
            const stock = stocks[pos.symbol];
            if (!stock) return;

            const ltpEl = document.getElementById(`pos-ltp-${pos.symbol}`);
            const pnlEl = document.getElementById(`pos-pnl-${pos.symbol}`);

            if (ltpEl && pnlEl) {
                const currentVal = pos.qty * stock.ltp;
                const investedVal = pos.qty * pos.avgPrice;
                let pnl = pos.direction === 'BUY' ? currentVal - investedVal : investedVal - currentVal;
                
                const pnlClass = pnl >= 0 ? 'positive' : 'negative';
                const sign = pnl >= 0 ? '+' : '';

                ltpEl.textContent = `₹${stock.ltp.toFixed(2)}`;
                pnlEl.textContent = `${sign}₹${pnl.toFixed(2)}`;
                pnlEl.className = `text-right ${pnlClass}`;
                posUpdated = true;
            }
        });

        if (posUpdated || paperPositions.length > 0) {
            renderPaperTradingPanel();
        }

        renderQuickWatchlist();
    });

    // 12. DIAGNOSTIC API LOG LISTENER
    window.addEventListener('dt-api-log-updated', (e) => {
        const consoleLog = document.getElementById('dhan-api-console-log');
        if (!consoleLog) return;

        const logs = e.detail;
        consoleLog.innerHTML = '';

        if (logs.length === 0) {
            consoleLog.innerHTML = `<div style="color: var(--text-muted);">Awaiting connection activity...</div>`;
            return;
        }

        logs.forEach(log => {
            const row = document.createElement('div');
            let color = '#34d399'; // Success green
            if (log.type === 'error') color = '#f87171'; // Error red
            if (log.type === 'request') color = '#60a5fa'; // Request blue

            row.innerHTML = `<span style="color: var(--text-muted); font-size: 0.7rem;">[${log.time}]</span> <span style="color: ${color}; font-weight: 600;">${log.type.toUpperCase()}:</span> <span>${log.msg}</span>`;
            consoleLog.appendChild(row);
        });

        consoleLog.scrollTop = consoleLog.scrollHeight;
    });

    // Helper functions for live ticker calculations
    function updateTopbarIndexCards(indices) {
        const topIndices = [
            { id: 'index-nifty', symbol: 'NIFTY_50' },
            { id: 'index-banknifty', symbol: 'NIFTY_BANK' },
            { id: 'index-sensex', symbol: 'NIFTY_BANK' } // Mock mapping Sensex value
        ];

        topIndices.forEach(item => {
            const card = document.getElementById(item.id);
            const idxVal = indices[item.symbol];
            if (!card || !idxVal) return;

            const valEl = card.querySelector('.index-value');
            const changeEl = card.querySelector('.index-change');

            const diff = idxVal.price - idxVal.prevClose;
            const sign = diff >= 0 ? '+' : '';
            const signClass = diff >= 0 ? 'positive' : 'negative';

            valEl.textContent = idxVal.price.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2});
            changeEl.textContent = `${sign}${diff.toFixed(2)} (${sign}${idxVal.change.toFixed(2)}%)`;
            changeEl.className = `index-change ${signClass}`;
        });
    }

    function updateTopPerformers(stocks) {
        let topGainer = null;
        let topLoser = null;
        let maxVolumeStock = null;

        Object.keys(stocks).forEach(sym => {
            const stock = stocks[sym];
            
            if (!topGainer || stock.change > topGainer.change) topGainer = stock;
            if (!topLoser || stock.change < topLoser.change) topLoser = stock;
            if (!maxVolumeStock || stock.volume > maxVolumeStock.volume) maxVolumeStock = stock;
        });

        if (topGainer) {
            document.getElementById('kpi-top-gainer').textContent = topGainer.symbol;
            document.getElementById('kpi-top-gainer-pct').textContent = `+${topGainer.change.toFixed(2)}% Gain`;
        }

        if (maxVolumeStock) {
            document.getElementById('kpi-active-volume').textContent = maxVolumeStock.symbol;
            const volM = (maxVolumeStock.volume / 1000000).toFixed(2);
            document.getElementById('kpi-active-volume-val').textContent = `${volM}M Volume`;
        }
    }

    function updateAdvanceDeclineBars(stocks) {
        // Nifty 50
        const n50List = DhanService.universes.nifty_50;
        const n50AD = DhanService.calculateADRatio(n50List);
        
        document.getElementById('nifty50-ad-values').textContent = `${n50AD.advances} Adv / ${n50AD.declines} Dec`;
        const n50AdvPct = (n50AD.advances / n50AD.total) * 100;
        const n50DecPct = (n50AD.declines / n50AD.total) * 100;
        document.getElementById('nifty50-ad-adv-bar').style.width = `${n50AdvPct}%`;
        document.getElementById('nifty50-ad-dec-bar').style.width = `${n50DecPct}%`;

        // Nifty 500
        const n500List = DhanService.universes.nifty_100; // Mock Nifty 500 using all 25 stocks in Nifty 100 definition
        const n500AD = DhanService.calculateADRatio(n500List);

        document.getElementById('nifty500-ad-values').textContent = `${n500AD.advances} Adv / ${n500AD.declines} Dec`;
        const n500AdvPct = (n500AD.advances / n500AD.total) * 100;
        const n500DecPct = (n500AD.declines / n500AD.total) * 100;
        document.getElementById('nifty500-ad-adv-bar').style.width = `${n500AdvPct}%`;
        document.getElementById('nifty500-ad-dec-bar').style.width = `${n500DecPct}%`;
    }

    function updateFIIDIIFlowCard(fiiDii) {
        const cashFii = document.getElementById('fii-cash-net');
        const cashDii = document.getElementById('dii-cash-net');
        const futNet = document.getElementById('fii-fut-net');
        const optNet = document.getElementById('fii-opt-net');

        if (cashFii && cashDii && futNet && optNet) {
            const formatNet = (val) => {
                const sign = val >= 0 ? '+' : '';
                const color = val >= 0 ? 'positive' : 'negative';
                return `<span class="${color}">${sign}₹${val.toLocaleString()} Cr</span>`;
            };

            cashFii.innerHTML = formatNet(fiiDii.cash.fii.net);
            cashDii.innerHTML = formatNet(fiiDii.cash.dii.net);
            futNet.innerHTML = formatNet(fiiDii.derivatives.indexFut.net);
            optNet.innerHTML = formatNet(fiiDii.derivatives.indexOpt.net);
        }
    }

    // ----------------------------------------------------
    // 12. NOTIFICATION MODAL SYSTEM
    // ----------------------------------------------------
    const alertModal = document.getElementById('custom-alert');
    const alertTitle = document.getElementById('alert-title');
    const alertMsg = document.getElementById('alert-message');
    const alertClose = document.getElementById('alert-close-btn');

    function showNotification(title, message) {
        if (!alertModal) return;

        alertTitle.textContent = title;
        alertMsg.textContent = message;
        alertModal.classList.remove('hidden');
    }

    alertClose.addEventListener('click', () => {
        alertModal.classList.add('hidden');
    });

    initApp();
});
