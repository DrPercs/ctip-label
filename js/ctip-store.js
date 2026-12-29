const CTIP_PUBLIC_API = 'https://ctip-bot.onrender.com/api/ctip';
const CTIP_STORE_API = 'https://ctip-bot.onrender.com/api/ctip/store';

function storeEscape(value) {
    return window.escapeHtml(String(value == null ? '' : value));
}

async function storeApi(path = '', options = {}) {
    const headers = { ...(options.headers || {}) };
    const { data: { session } } = await _supabase.auth.getSession();
    if (session?.access_token) headers.Authorization = 'Bearer ' + session.access_token;
    if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const response = await fetch(CTIP_STORE_API + path, {
        ...options, headers, cache: 'no-store', credentials: 'omit'
    });
    const raw = await response.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch (_) {}
    if (!response.ok) {
        throw new Error(data?.message || data?.error || raw || 'CTIP Store is temporarily unavailable.');
    }
    return data;
}

function storePrice(value) {
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function storeOrderCard(order) {
    const status = storeEscape((order.status || 'pending').replaceAll('_', ' ').toUpperCase());
    return '<article class="track-card request-card">' +
        '<div class="request-meta"><span>' + storeEscape((order.license_type || 'lease').toUpperCase()) +
        '</span><span>' + status + '</span></div>' +
        '<h3>' + storeEscape(order.title || 'CTIP Beat') + '</h3>' +
        '<p class="form-hint">$' + storeEscape(Number(order.amount || 0).toFixed(2)) + ' ' + storeEscape(order.currency || 'USD') + '</p>' +
        (order.status === 'pending'
            ? '<button class="btn btn-fill" type="button" data-store-pay="' + storeEscape(order.id) + '">' + ctipText('PAY FROM CTIP BALANCE') + '</button>'
            : '') +
        '</article>';
}

async function loadStoreAccount() {
    const balance = document.getElementById('ctip-store-balance');
    const orders = document.getElementById('ctip-store-orders');
    if (!balance || !orders) return;
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) {
        balance.textContent = ctipText('Sign in and link your CTIP account to view your balance.');
        orders.innerHTML = '<p class="empty-state">' + ctipText('Sign in to view your orders.') + '</p>';
        return;
    }
    try {
        const account = await storeApi('/account');
        balance.textContent = '$' + Number(account.balance || 0).toFixed(2) + ' USD';
        await mountMarket(orders, 'library', q => storeApi('/library?' + q), storeOrderCard, (card, order) => {
            if (order.status !== 'completed') return;
            const button = document.createElement('button');
            button.className = 'market-action'; button.textContent = ctipText('Download purchase');
            button.onclick = async () => {
                const {data:{session}} = await _supabase.auth.getSession();
                if (session) await getPurchase(button, order, CTIP_STORE_API, {Authorization:'Bearer ' + session.access_token});
                else alert(ctipText('Sign in to download your purchase.'));
            };
            card.appendChild(button);
        });
    } catch (error) {
        balance.textContent = error.message || ctipText('Could not load CTIP balance.');
        orders.textContent = 'Could not load your Store orders: ' + (error.message || 'Unknown error');
    }
}

async function buyCtipBeat(beatId, licenseType, amount, button) {
    if (!window.currentUser) {
        alert('Sign in to your Website account first.');
        return;
    }
    if (!confirm('Create a ' + licenseType.toUpperCase() + ' order for $' + amount.toFixed(2) + ' USD and pay from your CTIP balance?')) return;
    if (button) { button.disabled = true; button.textContent = ctipText('PROCESSING…'); }
    try {
        const order = await storeApi('/orders', {
            method: 'POST',
            body: JSON.stringify({ beat_id: beatId, license_type: licenseType })
        });
        if (order.status !== 'pending' || order.license_type !== licenseType || Number(order.amount) !== Number(amount)) {
            alert('Order details changed. Review your order before paying.');
            return;
        }
        await storeApi('/orders/' + encodeURIComponent(order.order_id) + '/pay', { method: 'POST' });
        alert('Payment successful. Your funds are held until delivery.');
    } catch (error) {
        alert(error.message || 'Could not complete the purchase.');
    } finally {
        await loadStoreAccount();
        if (button) { button.disabled = false; button.textContent = licenseType === 'lease' ? 'BUY LEASE' : 'BUY EXCLUSIVE'; }
    }
}

async function payCtipStoreOrder(orderId, button) {
    if (button) { button.disabled = true; button.textContent = ctipText('PAYING…'); }
    try {
        await storeApi('/orders/' + encodeURIComponent(orderId) + '/pay', { method: 'POST' });
        alert('Payment successful. Your funds are held until delivery.');
        await loadStoreAccount();
    } catch (error) {
        alert(error.message || 'Could not complete payment.');
        await loadStoreAccount();
    } finally {
        if (button) { button.disabled = false; button.textContent = ctipText('PAY FROM CTIP BALANCE'); }
    }
}

async function fetchCtipStore() {
    const container = document.getElementById('ctip-store-container');
    const status = document.getElementById('ctip-store-status');
    if (!container) return;
    if (status) status.textContent = ctipText('Beats · Lease and Exclusive licenses');
 mountCategories(document.getElementById('legacy-product'),'product');
    void loadStoreAccount();
    const esc = storeEscape;
    await mountMarket(container, 'beats', async query => {
        const res = await fetch(CTIP_PUBLIC_API + '/store?' + query, {cache:'no-store'});
        if (!res.ok) throw Error(await res.text());
        return res.json();
    }, beat => {
            const id = encodeURIComponent(String(beat.id || ''));
            const title = esc(beat.title || 'Untitled');
            const artist = esc(beat.artist || 'CTIP Beatmaker');
            const genre = esc(beat.genre || 'Unspecified');
            const bpm = beat.bpm ? esc(beat.bpm) + ' BPM' : 'BPM —';
            const lease = storePrice(beat.lease);
            const exclusive = storePrice(beat.exclusive);
            const cover = beat.has_cover
                ? '<img class="ctip-store-cover" src="' + CTIP_PUBLIC_API + '/cover/' + id + '" alt="Cover for ' + title + '" loading="lazy">'
                : '<div class="ctip-store-cover ctip-store-cover-empty">CTIP</div>';
            const preview = !beat.has_preview ? '' : '<audio controls preload="none" src="' + CTIP_PUBLIC_API + '/preview/' + id + '"></audio>';
            const actions = '<div class="ctip-store-buy-actions">' +
                (lease ? '<button class="btn btn-outline" type="button" data-store-buy="' + id + '" data-store-license="lease" data-store-price="' + lease + '">BUY LEASE · $' + lease.toFixed(2) + '</button>' : '<span class="form-hint">' + ctipText('LEASE UNAVAILABLE') + '</span>') +
                (exclusive ? '<button class="btn btn-fill" type="button" data-store-buy="' + id + '" data-store-license="exclusive" data-store-price="' + exclusive + '">BUY EXCLUSIVE · $' + exclusive.toFixed(2) + '</button>' : '<span class="form-hint">' + ctipText('EXCLUSIVE UNAVAILABLE') + '</span>') +
                '</div>';
            return '<article class="track-card ctip-store-card">' +
                '<div class="ctip-store-art">' + cover + '</div>' +
                '<div class="track-author">' + artist + '</div>' +
                '<h3 class="track-title">' + title + '</h3>' +
                '<div class="request-meta"><span>' + genre + '</span><span>' + bpm + '</span></div>' +
                '<p class="form-hint">' + esc([beat.key,...(beat.tags || [])].filter(Boolean).join(' · ')) + '</p>' + preview +
                '<div class="ctip-store-prices"><span>LEASE · $' + (lease ? lease.toFixed(2) : '—') + '</span><span>EXCLUSIVE · $' + (exclusive ? exclusive.toFixed(2) : '—') + '</span></div>' +
                actions +
                '</article>';
    });
}

document.addEventListener('click', event => {
    const buy = event.target.closest('[data-store-buy]');
    if (buy) {
        void buyCtipBeat(
            decodeURIComponent(buy.dataset.storeBuy),
            buy.dataset.storeLicense,
            Number(buy.dataset.storePrice),
            buy
        );
        return;
    }
    const pay = event.target.closest('[data-store-pay]');
    if (pay) void payCtipStoreOrder(pay.dataset.storePay, pay);
});

window.fetchCtipStore = fetchCtipStore;
