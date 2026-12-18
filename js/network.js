// Public CTIP Network — shared with the Telegram Mini App API.
const CTIP_NETWORK_ENDPOINT = 'https://ctip-bot.onrender.com/api/ctip/community';

async function loadCtipNetwork() {
    const form = document.getElementById('ctip-network-filter-form');
    const results = document.getElementById('ctip-network-results');
    const status = document.getElementById('ctip-network-status');
    if (!form || !results || !status) return;

    async function searchMembers() {
        const params = new URLSearchParams(new FormData(form));
        params.set('limit', '250');
        status.textContent = 'Searching CTIP Network…';
        results.innerHTML = '';
        try {
            const response = await fetch(CTIP_NETWORK_ENDPOINT + '?' + params.toString(), {
                method: 'GET',
                mode: 'cors',
                cache: 'no-store'
            });
            let members = [];
            try { members = await response.json(); } catch (_) {}
            if (!response.ok) throw new Error(members.message || 'Could not load CTIP Network.');
            const esc = window.escapeHtml;
            if (!Array.isArray(members)) throw new Error('Unexpected Network response.');
            results.innerHTML = members.map(member => {
                const name = esc(member.name || 'CTIP Member');
                const roles = esc((member.roles || []).join(' · ') || 'CTIP Member');
                const bio = esc(member.bio || 'Creative member of CTIP.');
                const publicId = esc(member.public_id || '');
                const passport = '/id/' + encodeURIComponent(member.public_id || '');
                return '<article class="track-card network-member-card">' +
                    '<div class="track-author">CTIP MEMBER</div>' +
                    '<h3 class="track-title">' + name + '</h3>' +
                    '<div class="member-role">' + roles + '</div>' +
                    '<p class="member-bio">' + bio + '</p>' +
                    '<div class="member-id">' + publicId + '</div>' +
                    '<a class="btn btn-outline" href="' + passport + '" target="_blank" rel="noopener noreferrer">OPEN PASSPORT ↗</a>' +
                    '</article>';
            }).join('') || '<p class="empty-state">No members match these filters.</p>';
            status.textContent = members.length + ' public members found.';
        } catch (error) {
            console.error('CTIP Network error:', error);
            status.textContent = error.message || 'CTIP Network is temporarily unavailable.';
        }
    }

    if (!form.dataset.networkBound) {
        form.addEventListener('submit', event => {
            event.preventDefault();
            searchMembers();
        });
        form.dataset.networkBound = 'true';
    }
    await searchMembers();
}

window.loadCtipNetwork = loadCtipNetwork;
