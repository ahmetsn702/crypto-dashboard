// ===== CONFIG =====
const COINGECKO_BASE = 'https://api.coingecko.com/api/v3';
const EXCHANGE_RATE_BASE = 'https://open.er-api.com/v6/latest';

const CRYPTO_IDS = [
    'bitcoin', 'ethereum', 'binancecoin', 'solana',
    'ripple', 'cardano', 'dogecoin', 'avalanche-2'
];

const CRYPTO_SYMBOLS = {
    bitcoin: { symbol: 'BTC', color: '#f7931a' },
    ethereum: { symbol: 'ETH', color: '#627eea' },
    binancecoin: { symbol: 'BNB', color: '#f3ba2f' },
    solana: { symbol: 'SOL', color: '#9945ff' },
    ripple: { symbol: 'XRP', color: '#00aae4' },
    cardano: { symbol: 'ADA', color: '#0033ad' },
    dogecoin: { symbol: 'DOGE', color: '#c2a633' },
    'avalanche-2': { symbol: 'AVAX', color: '#e84142' }
};

const FOREX_PAIRS = [
    { from: 'USD', to: 'TRY', flag: '🇺🇸', label: 'USD / TRY' },
    { from: 'EUR', to: 'TRY', flag: '🇪🇺', label: 'EUR / TRY' },
    { from: 'GBP', to: 'TRY', flag: '🇬🇧', label: 'GBP / TRY' },
    { from: 'USD', to: 'EUR', flag: '🇺🇸', label: 'USD / EUR' },
    { from: 'CHF', to: 'TRY', flag: '🇨🇭', label: 'CHF / TRY' },
    { from: 'JPY', to: 'TRY', flag: '🇯🇵', label: '100 JPY / TRY' }
];

// ===== STATE =====
let cryptoData = [];
let forexRates = {};
let priceChart = null;
let selectedCoin = 'bitcoin';
let previousPrices = {};
let displayCurrency = 'usd'; // 'usd' or 'try'
let tryRate = 1;
let favorites = JSON.parse(localStorage.getItem('cryptoFavorites') || '[]');
let priceAlerts = JSON.parse(localStorage.getItem('priceAlerts') || '[]');

// ===== HELPER FUNCTIONS =====
function formatCurrency(value, decimals = 2) {
    const symbol = displayCurrency === 'try' ? '₺' : '$';
    const displayValue = displayCurrency === 'try' ? value * tryRate : value;

    if (displayValue >= 1e12) return symbol + (displayValue / 1e12).toFixed(2) + 'T';
    if (displayValue >= 1e9) return symbol + (displayValue / 1e9).toFixed(2) + 'B';
    if (displayValue >= 1e6) return symbol + (displayValue / 1e6).toFixed(2) + 'M';
    if (displayValue >= 1) return symbol + displayValue.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return symbol + displayValue.toFixed(6);
}

function formatUSD(value, decimals = 2) {
    if (value >= 1e12) return '$' + (value / 1e12).toFixed(2) + 'T';
    if (value >= 1e9) return '$' + (value / 1e9).toFixed(2) + 'B';
    if (value >= 1e6) return '$' + (value / 1e6).toFixed(2) + 'M';
    if (value >= 1) return '$' + value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return '$' + value.toFixed(6);
}

function formatNumber(value) {
    return value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

function getTimeString() {
    const now = new Date();
    return now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// ===== FAVORITES =====
function toggleFavorite(coinId) {
    const idx = favorites.indexOf(coinId);
    if (idx > -1) {
        favorites.splice(idx, 1);
    } else {
        favorites.push(coinId);
    }
    localStorage.setItem('cryptoFavorites', JSON.stringify(favorites));
    renderCryptoCards(cryptoData);
    renderFavorites();
}

function renderFavorites() {
    const section = document.getElementById('favoritesSection');
    const grid = document.getElementById('favoritesGrid');

    if (favorites.length === 0) {
        section.style.display = 'none';
        return;
    }

    section.style.display = 'block';
    const favCoins = cryptoData.filter(c => favorites.includes(c.id));

    grid.innerHTML = favCoins.map(coin => createCoinCard(coin, true)).join('');
}

// ===== PRICE ALERTS =====
function addAlert() {
    const coin = document.getElementById('alertCoin').value;
    const direction = document.getElementById('alertDirection').value;
    const price = parseFloat(document.getElementById('alertPrice').value);

    if (!price || price <= 0) return;

    const coinName = coin.charAt(0).toUpperCase() + coin.slice(1);
    const alert = { id: Date.now(), coin, direction, price, coinName };
    priceAlerts.push(alert);
    localStorage.setItem('priceAlerts', JSON.stringify(priceAlerts));

    document.getElementById('alertPrice').value = '';
    renderAlerts();
}

function removeAlert(id) {
    priceAlerts = priceAlerts.filter(a => a.id !== id);
    localStorage.setItem('priceAlerts', JSON.stringify(priceAlerts));
    renderAlerts();
}

function renderAlerts() {
    const list = document.getElementById('alertList');
    if (priceAlerts.length === 0) {
        list.innerHTML = '<p style="color: var(--text-secondary); font-size: 13px; padding: 8px 0;">Aktif alarm yok.</p>';
        return;
    }

    list.innerHTML = priceAlerts.map(a => `
        <div class="alert-item">
            <span>${a.coinName} ${a.direction === 'above' ? '▲ üzerine çıkarsa' : '▼ altına düşerse'}: $${a.price.toLocaleString()}</span>
            <button class="alert-remove" onclick="removeAlert(${a.id})">✕</button>
        </div>
    `).join('');
}

function checkAlerts() {
    priceAlerts.forEach(alert => {
        const coin = cryptoData.find(c => c.id === alert.coin);
        if (!coin) return;

        const triggered = (alert.direction === 'above' && coin.current_price >= alert.price) ||
            (alert.direction === 'below' && coin.current_price <= alert.price);

        if (triggered) {
            showAlertNotification(`${alert.coinName}: $${coin.current_price.toLocaleString()} (Hedef: $${alert.price.toLocaleString()})`);
            removeAlert(alert.id);
        }
    });
}

function showAlertNotification(text) {
    const el = document.getElementById('alertNotification');
    document.getElementById('alertNotificationText').textContent = text;
    el.style.display = 'flex';

    // Auto dismiss after 10s
    setTimeout(() => { el.style.display = 'none'; }, 10000);
}

function dismissAlert() {
    document.getElementById('alertNotification').style.display = 'none';
}

// ===== THEME =====
function setupTheme() {
    const saved = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    updateThemeIcon(saved);

    document.getElementById('themeToggle').addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('theme', next);
        updateThemeIcon(next);
    });
}

function updateThemeIcon(theme) {
    document.querySelector('.theme-icon').textContent = theme === 'dark' ? '🌙' : '☀️';
}

// ===== CURRENCY TOGGLE =====
function setupCurrencyToggle() {
    document.querySelectorAll('.toggle-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            displayCurrency = btn.dataset.currency;
            document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderCryptoCards(cryptoData);
            renderFavorites();
        });
    });
}

// ===== API CALLS =====
async function fetchCryptoData() {
    try {
        const url = `${COINGECKO_BASE}/coins/markets?vs_currency=usd&ids=${CRYPTO_IDS.join(',')}&order=market_cap_desc&sparkline=false&price_change_percentage=24h`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('CoinGecko API error');
        return await response.json();
    } catch (error) {
        console.error('Kripto veri hatasi:', error);
        return null;
    }
}

async function fetchGlobalData() {
    try {
        const response = await fetch(`${COINGECKO_BASE}/global`);
        if (!response.ok) throw new Error('Global data error');
        const data = await response.json();
        return data.data;
    } catch (error) {
        console.error('Global veri hatasi:', error);
        return null;
    }
}

async function fetchForexRates() {
    try {
        const response = await fetch(`${EXCHANGE_RATE_BASE}/USD`);
        if (!response.ok) throw new Error('Forex API error');
        const data = await response.json();
        return data.rates;
    } catch (error) {
        console.error('Doviz kuru hatasi:', error);
        return null;
    }
}

async function fetchChartData(coinId, days = 7) {
    try {
        const url = `${COINGECKO_BASE}/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Chart data error');
        const data = await response.json();
        return data.prices;
    } catch (error) {
        console.error('Grafik veri hatasi:', error);
        return null;
    }
}

// ===== RENDER FUNCTIONS =====
function createCoinCard(coin, isFav = false) {
    const change = coin.price_change_percentage_24h || 0;
    const isPositive = change >= 0;
    const changeClass = isPositive ? 'positive' : 'negative';
    const arrow = isPositive ? '▲' : '▼';
    const meta = CRYPTO_SYMBOLS[coin.id] || { symbol: coin.symbol.toUpperCase(), color: '#6366f1' };
    const isFavorited = favorites.includes(coin.id);

    let flashClass = '';
    if (previousPrices[coin.id] !== undefined) {
        if (coin.current_price > previousPrices[coin.id]) flashClass = 'flash-green';
        else if (coin.current_price < previousPrices[coin.id]) flashClass = 'flash-red';
    }
    previousPrices[coin.id] = coin.current_price;

    const mainPrice = formatCurrency(coin.current_price);
    const secondaryPrice = displayCurrency === 'try'
        ? formatUSD(coin.current_price)
        : '₺' + (coin.current_price * tryRate).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    return `
        <div class="crypto-card ${flashClass}" onclick="selectCoin('${coin.id}')">
            <div class="crypto-header">
                <div class="crypto-info">
                    <img class="crypto-icon" src="${coin.image}" alt="${coin.name}" onerror="this.style.display='none'">
                    <div>
                        <div class="crypto-name">${coin.name}</div>
                        <div class="crypto-symbol">${meta.symbol}</div>
                    </div>
                </div>
                <div class="crypto-meta">
                    <span class="crypto-rank">#${coin.market_cap_rank}</span>
                    <button class="fav-btn ${isFavorited ? 'active' : ''}" onclick="event.stopPropagation(); toggleFavorite('${coin.id}')" title="Favorilere ekle">
                        ${isFavorited ? '⭐' : '☆'}
                    </button>
                </div>
            </div>
            <div class="crypto-price">${mainPrice}</div>
            <div class="crypto-price-secondary">${secondaryPrice}</div>
            <span class="crypto-change ${changeClass}">
                ${arrow} ${Math.abs(change).toFixed(2)}%
            </span>
            <div class="crypto-volume">Hacim: ${formatCurrency(coin.total_volume, 0)}</div>
        </div>
    `;
}

function renderCryptoCards(data) {
    const grid = document.getElementById('cryptoGrid');
    if (!data || data.length === 0) {
        grid.innerHTML = '<p style="color: var(--text-secondary); grid-column: 1/-1; text-align: center; padding: 40px;">Veriler yukleniyor... <span class="loading"></span></p>';
        return;
    }
    grid.innerHTML = data.map(coin => createCoinCard(coin)).join('');
}

function renderForexCards(rates) {
    const grid = document.getElementById('forexGrid');
    if (!rates) {
        grid.innerHTML = '<p style="color: var(--text-secondary); grid-column: 1/-1; text-align: center; padding: 40px;">Doviz verileri yukleniyor...</p>';
        return;
    }

    grid.innerHTML = FOREX_PAIRS.map(pair => {
        let rate;
        if (pair.from === 'USD') {
            rate = rates[pair.to];
        } else if (pair.to === 'TRY' && pair.from === 'JPY') {
            rate = (rates['TRY'] / rates['JPY']) * 100;
        } else {
            rate = rates[pair.to] / rates[pair.from];
        }

        return `
            <div class="forex-card">
                <div class="forex-flag">${pair.flag}</div>
                <div class="forex-pair">${pair.label}</div>
                <div class="forex-rate">${formatNumber(rate)}</div>
            </div>
        `;
    }).join('');
}

function renderStatsBar(globalData, rates) {
    if (globalData) {
        document.getElementById('totalMarketCap').textContent = formatCurrency(globalData.total_market_cap.usd, 0);
        document.getElementById('totalVolume').textContent = formatCurrency(globalData.total_volume.usd, 0);
        document.getElementById('btcDominance').textContent = globalData.market_cap_percentage.btc.toFixed(1) + '%';
    }
    if (rates) {
        document.getElementById('usdTry').textContent = formatNumber(rates['TRY']);
    }
}

// ===== CHART =====
async function renderChart(coinId) {
    const chartData = await fetchChartData(coinId);
    if (!chartData) return;

    const ctx = document.getElementById('priceChart').getContext('2d');
    const labels = chartData.map(p => {
        const date = new Date(p[0]);
        return date.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }) + ' ' +
            date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    });

    const multiplier = displayCurrency === 'try' ? tryRate : 1;
    const currencySymbol = displayCurrency === 'try' ? '₺' : '$';
    const prices = chartData.map(p => p[1] * multiplier);

    const isUp = prices[prices.length - 1] >= prices[0];
    const lineColor = isUp ? '#22c55e' : '#ef4444';
    const bgColor = isUp ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)';

    if (priceChart) priceChart.destroy();

    priceChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: coinId.charAt(0).toUpperCase() + coinId.slice(1) + ` (${currencySymbol})`,
                data: prices,
                borderColor: lineColor,
                backgroundColor: bgColor,
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 0,
                pointHoverRadius: 5,
                pointHoverBackgroundColor: lineColor
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { intersect: false, mode: 'index' },
            plugins: {
                legend: {
                    labels: { color: '#8b8fad', font: { family: 'Inter', size: 12 } }
                },
                tooltip: {
                    backgroundColor: 'rgba(17, 22, 56, 0.95)',
                    titleColor: '#e8eaff',
                    bodyColor: '#e8eaff',
                    borderColor: 'rgba(99, 115, 255, 0.3)',
                    borderWidth: 1,
                    padding: 12,
                    callbacks: {
                        label: (ctx) => ` ${currencySymbol}${ctx.parsed.y.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#8b8fad', font: { family: 'Inter', size: 10 }, maxTicksLimit: 8, maxRotation: 0 },
                    grid: { color: 'rgba(99, 115, 255, 0.06)' }
                },
                y: {
                    ticks: {
                        color: '#8b8fad',
                        font: { family: 'Inter', size: 11 },
                        callback: (val) => currencySymbol + val.toLocaleString()
                    },
                    grid: { color: 'rgba(99, 115, 255, 0.06)' }
                }
            }
        }
    });
}

function selectCoin(coinId) {
    selectedCoin = coinId;
    document.querySelectorAll('.chart-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.coin === coinId);
    });
    renderChart(coinId);
}

// ===== CONVERTER =====
function setupConverter() {
    const amount = document.getElementById('convertAmount');
    const from = document.getElementById('convertFrom');
    const to = document.getElementById('convertTo');

    function doConvert() {
        const val = parseFloat(amount.value) || 0;
        const fromCur = from.value;
        const toCur = to.value;
        let result = 0;

        if (fromCur === 'BTC' || fromCur === 'ETH') {
            const coin = cryptoData.find(c =>
                (fromCur === 'BTC' && c.id === 'bitcoin') ||
                (fromCur === 'ETH' && c.id === 'ethereum')
            );
            if (coin && forexRates) {
                const usdValue = val * coin.current_price;
                if (toCur === 'USD') result = usdValue;
                else if (toCur === 'TRY') result = usdValue * (forexRates['TRY'] || 1);
                else if (toCur === 'EUR') result = usdValue * (forexRates['EUR'] || 1);
            }
        } else if (forexRates) {
            const fromRate = forexRates[fromCur] || 1;
            const toRate = forexRates[toCur] || 1;
            result = val * (toRate / fromRate);
        }

        document.getElementById('convertResult').textContent = formatNumber(result);
    }

    amount.addEventListener('input', doConvert);
    from.addEventListener('change', doConvert);
    to.addEventListener('change', doConvert);
    setTimeout(doConvert, 2000);
}

// ===== MAIN UPDATE =====
async function updateAll() {
    document.getElementById('lastUpdate').textContent = 'Guncelleniyor...';

    const [crypto, global, rates] = await Promise.all([
        fetchCryptoData(),
        fetchGlobalData(),
        fetchForexRates()
    ]);

    if (rates) {
        forexRates = rates;
        tryRate = rates['TRY'] || 1;
        renderForexCards(rates);
    }

    if (crypto) {
        cryptoData = crypto;
        renderCryptoCards(crypto);
        renderFavorites();
        checkAlerts();
    }

    renderStatsBar(global, rates);
    await renderChart(selectedCoin);

    document.getElementById('lastUpdate').textContent = `Son guncelleme: ${getTimeString()}`;
}

// ===== INIT =====
async function init() {
    setupTheme();
    setupCurrencyToggle();
    setupConverter();
    renderAlerts();

    document.querySelectorAll('.chart-btn').forEach(btn => {
        btn.addEventListener('click', () => selectCoin(btn.dataset.coin));
    });

    await updateAll();
    setInterval(updateAll, 30000);
}

document.addEventListener('DOMContentLoaded', init);
