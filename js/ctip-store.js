const CTIP_PUBLIC_API = 'https://ctip-bot.onrender.com/api/ctip';

async function fetchCtipStore() {
    const container = document.getElementById('ctip-store-container');
    const status = document.getElementById('ctip-store-status');
    if (!container) return;
    if (status) status.textContent = 'CONNECTING TO CTIP STORE…';
    container.textContent = 'Loading releases…';
    try {
        const response = await fetch(CTIP_PUBLIC_API + '/store', { cache: 'no-store' });
        if (!response.ok) throw new Error('CTIP Store is temporarily unavailable.');
        const beats = await response.json();
        if (!Array.isArray(beats) || !beats.length) {
            container.innerHTML = '<p class="empty-state">NO PUBLISHED RELEASES YET.</p>';
            if (status) status.textContent = 'LIVE CTIP CATALOG';
            return;
        }
        const esc = window.escapeHtml;
        container.innerHTML = beats.map(beat => {
            const id = encodeURIComponent(String(beat.id || ''));
            const title = esc(beat.title || 'Untitled');
            const artist = esc(beat.artist || 'CTIP Beatmaker');
            const genre = esc(beat.genre || 'Unspecified');
            const bpm = beat.bpm ? esc(beat.bpm) + ' BPM' : 'BPM —';
            const cover = beat.has_cover
                ? '<img class="ctip-store-cover" src="' + CTIP_PUBLIC_API + '/cover/' + id + '" alt="Cover for ' + title + '" loading="lazy">'
                : '<div class="ctip-store-cover ctip-store-cover-empty">CTIP</div>';
            const preview = '<audio controls preload="none" src="' + CTIP_PUBLIC_API + '/preview/' + id + '"></audio>';
            return '<article class="track-card ctip-store-card">' +
                '<div class="ctip-store-art">' + cover + '</div>' +
                '<div class="track-author">' + artist + '</div>' +
                '<h3 class="track-title">' + title + '</h3>' +
                '<div class="request-meta"><span>' + genre + '</span><span>' + bpm + '</span></div>' +
                preview +
                '<div class="ctip-store-prices"><span>LEASE · $' + esc(beat.lease) + '</span><span>EXCLUSIVE · $' + esc(beat.exclusive) + '</span></div>' +
                '</article>';
        }).join('');
        if (status) status.textContent = beats.length + ' PUBLIC RELEASES · LIVE FROM CTIP';
    } catch (error) {
        console.error('CTIP Store load failed:', error);
        container.textContent = error.message || 'Could not load CTIP Store.';
        if (status) status.textContent = 'CONNECTION ERROR';
    }
}

window.fetchCtipStore = fetchCtipStore;
