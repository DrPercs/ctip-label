window.currentMode = 'login';
function showPage(pageId,option) {
    document.querySelectorAll('.page').forEach(page => page.classList.remove('active'));
    const page = document.getElementById(pageId);
    if (!page) { console.warn('Unknown page:', pageId); return; }
    page.classList.add('active');
    window.hubPage?.(pageId,option);
    if(pageId==='seller'){
        document.getElementById('engineering-orders-container')?.replaceChildren();
        mountSellerStudio(page,false,option);
    }else document.getElementById('seller')?.replaceChildren();
    if (pageId === 'feed' && window.fetchPosts) fetchPosts();
    if (pageId === 'network' && window.loadCtipNetwork) loadCtipNetwork().then(()=>{
        if(option==='notifications'&&page.classList.contains('active'))page.querySelector('[data-social-tab="notifications"]')?.click();
    });
    if (pageId === 'ctip-store' && window.fetchCtipStore) fetchCtipStore();
    if (pageId === 'profile' && window.fetchMyPosts) fetchMyPosts();
    if (pageId === 'requests' && window.fetchRequests) fetchRequests();
    if (pageId === 'engineering' && window.loadEngineering) loadEngineering();
    if (pageId === 'event') fetchContestSafe();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function fetchContestSafe() {
    const podiumContainer = document.getElementById('podium-container');
    const grid = document.getElementById('contest-grid');
    if (!podiumContainer || !grid) return;
    podiumContainer.innerHTML = '<p class="empty-state">SYNCING AUDIO...</p>';
    try {
        const { data: entries, error } = await _supabase.from('contest_entries').select('*').order('votes_count', { ascending: false });
        if (error) throw error;
        if (!entries?.length) { podiumContainer.innerHTML = '<p class="empty-state">NO DATA</p>'; grid.innerHTML = ''; return; }
        const esc = window.escapeHtml;
        const media = window.safeMediaUrl;
        const top3 = entries.slice(0, 3);
        const others = entries.slice(3);
        const podiumOrder = [top3[1], top3[0], top3[2]].filter(Boolean);
        podiumContainer.innerHTML = podiumOrder.map(entry => {
            const rank = top3.indexOf(entry) + 1;
            const height = rank === 1 ? '260px' : rank === 2 ? '200px' : '160px';
            const color = rank === 1 ? 'var(--accent)' : '#444';
            const audioUrl = media(entry.track_url);
            return `<article class="podium-item" style="height:${height};width:130px;background:var(--card);border:1px solid ${color};"><div class="podium-entry"><strong>${esc(entry.author_name || 'ANON').toUpperCase()}</strong><small>${esc(entry.track_title || 'COMPETITOR')}</small>${audioUrl ? `<audio src="${esc(audioUrl)}" controls preload="none"></audio>` : ''}</div><b style="color:${color}">${rank}${rank === 1 ? 'ST' : rank === 2 ? 'ND' : 'RD'}</b><small>${Number(entry.votes_count) || 0} VOTES</small></article>`;
        }).join('');
        grid.innerHTML = others.map(entry => {
            const audioUrl = media(entry.track_url);
            return `<article class="track-card"><div class="track-author">${esc(entry.author_name || 'PARTICIPANT').toUpperCase()}</div><div class="track-title">${esc(entry.track_title || 'UNTITLED')}</div>${audioUrl ? `<audio src="${esc(audioUrl)}" controls preload="none"></audio>` : ''}<small>VOTES: ${Number(entry.votes_count) || 0}</small></article>`;
        }).join('');
    } catch (err) {
        console.error('Contest archive error:', err);
        podiumContainer.textContent = ctipText('Could not load archive.');
    }
}

function openModal(mode) {
    if (mode === 'reg') {
        alert(ctipText('CTIP is currently in closed beta. New accounts are invite-only. Existing members can sign in.'));
        return;
    }
    if (mode === 'create-ref') {
        showPage('requests');
        const form = document.getElementById('create-ref-form');
        if (form) { form.hidden = false; form.style.display = 'block'; form.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        return;
    }
    if (mode === 'upload-sub') {
        const subModal = document.getElementById('upload-sub');
        if (subModal) { subModal.style.display = 'flex'; return; }
        return alert(ctipText('Upload is temporarily unavailable.'));
    }
    const modal = document.getElementById('authModal');
    if (!modal) return;
    window.currentMode = mode;
    const username = document.getElementById('auth-username');
    const title = document.getElementById('modalTitle');
    if (username) username.hidden = mode !== 'reg';
    if (title) title.textContent = mode === 'reg' ? ctipText('Registration') : ctipText('SIGN IN');
    modal.style.display = 'flex';
}
function closeModal(id = 'authModal') {
    const element = document.getElementById(id);
    if (element) element.style.display = 'none';
}
window.showPage = showPage;
window.fetchContestSafe = fetchContestSafe;
window.openModal = openModal;
window.closeModal = closeModal;
