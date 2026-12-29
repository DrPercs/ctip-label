// Public CTIP Network and authenticated Social Layer.
const CTIP_NETWORK_ENDPOINT = 'https://ctip-bot.onrender.com/api/ctip/community';
const CTIP_SOCIAL_ENDPOINT = 'https://ctip-bot.onrender.com/api/account/social';
const CTIP_TAXONOMY_ENDPOINT = 'https://ctip-bot.onrender.com/api/ctip/taxonomy';

async function ctipSocialRequest(path, method = 'GET', body = null) {
    const { data: { session }, error } = await _supabase.auth.getSession();
    if (error) throw error;
    if (!session?.access_token) throw new Error('Sign in to your Website account and link your CTIP identity first.');
    const response = await fetch(CTIP_SOCIAL_ENDPOINT + path, {
        method,
        headers: {
            Authorization: 'Bearer ' + session.access_token,
            ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store'
    });
    let payload = {};
    try { payload = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(payload.message || 'CTIP Social Layer is unavailable.');
    return payload;
}

async function populateCtipRoleFilter() {
    const select = document.getElementById('ctip-network-role');
    const specializationSelect = document.getElementById('ctip-network-specialization');
    const genreSelect = document.getElementById('ctip-network-genre');
    if (!select) return;
    const selected = { role: select.value, specialization: specializationSelect?.value || '', genre: genreSelect?.value || '' };
    try {
        const response = await fetch(CTIP_TAXONOMY_ENDPOINT, { cache: 'no-store' });
        if (!response.ok) return;
        const taxonomy = await response.json();
        if (!Array.isArray(taxonomy.roles)) return;
        select.replaceChildren(new Option(ctipText('All roles'), ''));
        taxonomy.roles.forEach(role => {
            if (role && typeof role.key === 'string' && typeof role.label === 'string') select.add(new Option(ctipText(role.label), role.key));
        });
        if (specializationSelect) {
            specializationSelect.replaceChildren(new Option(ctipText('All specializations'), ''));
            Object.values(taxonomy.specializations || {}).flat().forEach(item => {
                if (item && typeof item.key === 'string' && typeof item.label === 'string') specializationSelect.add(new Option(item.label, item.key));
            });
        }
        if (genreSelect) {
            genreSelect.replaceChildren(new Option(ctipText('All genres'), ''));
            (taxonomy.genre_catalog || []).forEach(item => {
                if (item && typeof item.key === 'string' && typeof item.label === 'string') genreSelect.add(new Option(item.label, item.key));
            });
        }
        for (const [key, element] of Object.entries({ role: select, specialization: specializationSelect, genre: genreSelect })) {
            if (element && [...element.options].some(option => option.value === selected[key])) element.value = selected[key];
        }
    } catch (_) {
        // Keep the static All roles option if the taxonomy endpoint is unavailable.
    }
}

async function loadCtipNetwork() {
    const form = document.getElementById('ctip-network-filter-form');
    const results = document.getElementById('ctip-network-results');
    const status = document.getElementById('ctip-network-status');
    if (!form || !results || !status) return;
    await populateCtipRoleFilter();

    const esc = window.escapeHtml;
    let followingIds = new Set();
    let recommendations = [];
    let recommendedIds = new Set();
    let socialCounts = { followers_count: 0, following_count: 0 };
    let socialReady = false;
    let viewer = '';
    function messageButton(id) {
        if (!socialReady || !id || id === viewer) return '';
        return '<button class="btn btn-outline" type="button" data-message-to="' + esc(id) + '">' + ctipText('MESSAGE') + '</button>';
    }
    results.onclick = async event => {
        const button = event.target.closest('[data-message-to]');
        if (!button) return;
        button.disabled = true;
        try { await window.openCtipMessage(button.dataset.messageTo); }
        catch (error) { status.textContent = error.message; button.textContent = 'MESSAGING UNAVAILABLE'; }
        finally { button.disabled = false; }
    };
    async function refreshSocial() {
        try {
            const data = await ctipSocialRequest('/overview');
            followingIds = new Set((data.following_ids || []).map(id => String(id).toUpperCase()));
            socialCounts = {
                followers_count: Number(data.followers_count) || 0,
                following_count: Number(data.following_count) || 0
            };
            recommendations = data.recommendations || [];
            recommendedIds = new Set((data.recommendations || []).map(member => String(member.public_id || '').toUpperCase()));
            viewer = data.viewer_public_id;
            socialReady = true;
            status.textContent = data.followers_count + ' followers · Following ' + data.following_count + ' members.';
        } catch (error) {
            socialReady = false;
            status.textContent = error.message;
        }
    }

    async function searchMembers() {
        const filters = new URLSearchParams(new FormData(form));
        const pageSize = 25;
        let offset = 0;
        results.innerHTML = '<div class="empty-state">' + ctipText('Loading CTIP Network…') + '</div>';

        const loadNext = async () => {
            const more = results.querySelector('[data-network-more]');
            if (more) { more.disabled = true; more.textContent = ctipText('LOADING…'); }
            try {
                const params = new URLSearchParams(filters);
                params.set('limit', String(pageSize));
                params.set('offset', String(offset));
                const response = await fetch(CTIP_NETWORK_ENDPOINT + '?' + params.toString(), {
                    method: 'GET', mode: 'cors', cache: 'no-store'
                });
                let page = {};
                try { page = await response.json(); } catch (_) {}
                if (!response.ok) throw new Error(page.message || 'Could not load CTIP Network.');
                if (!Array.isArray(page.items)) throw new Error('Unexpected Network response.');
                const members = page.items;
                let stateReady = socialReady;
                if (socialReady && members.length) {
                    const publicIds = members.map(member => String(member.public_id || '').toUpperCase()).filter(Boolean);
                    if (publicIds.length) {
                        try {
                            const state = await ctipSocialRequest('/status?public_ids=' + encodeURIComponent(publicIds.join(',')));
                            const activeFollowing = new Set((state.following_ids || []).map(id => String(id).toUpperCase()));
                            members.forEach(member => {
                                const key = String(member.public_id || '').toUpperCase();
                                if (activeFollowing.has(key)) followingIds.add(key);
                                else followingIds.delete(key);
                            });
                        } catch (_) { stateReady = false; }
                    }
                }
                if (offset === 0 && !filters.get('q') && !filters.get('role') && !filters.get('specialization') && !filters.get('genre')) {
                    members.sort((a, b) => Number(recommendedIds.has(String(b.public_id || '').toUpperCase())) - Number(recommendedIds.has(String(a.public_id || '').toUpperCase())));
                }
                const esc = window.escapeHtml;
                const cards = members.map(member => {
                    const name = esc(member.name || 'CTIP Member');
                    const roles = esc((member.roles || []).join(' · ') || 'CTIP Member');
                    const bio = esc(member.bio || 'Creative member of CTIP.');
                    const specializations = (member.specializations || []).map(item => item.label + (item.status === 'verified' ? ' ✓' : '')).join(' · ');
                    const genres = (member.genres || []).map(item => item.label).join(' · ');
                    const publicId = esc(member.public_id || '');
                    const passport = 'https://ctip-bot.onrender.com/id/' + encodeURIComponent(member.public_id || '');
                    const following = followingIds.has(String(member.public_id || '').toUpperCase());
                    const follow = stateReady
                        ? '<button class="btn btn-outline" type="button" data-ctip-follow="' + publicId + '" data-following="' + following + '">'
                            + (following ? ctipText('FOLLOWING · UNFOLLOW') : ctipText('FOLLOW')) + '</button>'
                        : '';
                    const recommendation = recommendedIds.has(String(member.public_id || '').toUpperCase()) ? '<div class="track-author">' + ctipText('RECOMMENDED') + '</div>' : '';
                    return '<article class="track-card network-member-card">' + recommendation +
                        '<div class="track-author">' + ctipText('CTIP MEMBER') + '</div>' +
                        '<h3 class="track-title">' + name + '</h3>' +
                        '<div class="member-role">' + roles + '</div>' +
                        '<p class="member-bio">' + bio + '</p>' +
                        (specializations ? '<div class="member-role">SPECIALIZATIONS · ' + esc(specializations) + '</div>' : '') +
                        (genres ? '<div class="member-role">GENRES · ' + esc(genres) + '</div>' : '') +
                        '<div class="member-id">' + publicId + '</div>' +
                        '<a class="btn btn-outline" href="' + passport + '" target="_blank" rel="noopener noreferrer">OPEN PASSPORT ↗</a>' +
                        follow + messageButton(member.public_id) + '</article>';
                }).join('');

                if (offset === 0) {
                    results.innerHTML = '<div class="section-head"><h2>Members</h2><span></span></div><div id="ctip-network-member-list"></div>';
                    const list = document.getElementById('ctip-network-member-list');
                    list.innerHTML = cards || '<p class="empty-state">' + ctipText('No members match these filters.') + '</p>';
                } else if (cards) {
                    document.getElementById('ctip-network-member-list')?.insertAdjacentHTML('beforeend', cards);
                }
                offset = Number.isInteger(page.next_offset) ? page.next_offset : offset + members.length;
                more?.remove();
                const heading = results.querySelector('.section-head span');
                if (heading) heading.textContent = offset + ' public members loaded.';
                status.textContent = offset + ' public members loaded.' + (socialReady ? ' · ' + socialCounts.following_count + ' following.' : '') + (socialReady && !stateReady ? ' · Follow status unavailable' : '');

                if (page.has_more) {
                    const button = document.createElement('button');
                    button.type = 'button'; button.dataset.networkMore = 'true'; button.className = 'btn btn-outline';
                    button.textContent = 'LOAD MORE MEMBERS'; button.addEventListener('click', loadNext);
                    results.appendChild(button);
                }
                results.querySelectorAll('[data-ctip-follow]:not([data-bound])').forEach(button => {
                    button.dataset.bound = 'true';
                    button.addEventListener('click', async () => {
                        button.disabled = true;
                        const isFollowing = button.dataset.following === 'true';
                        try {
                            await ctipSocialRequest('/follow/' + encodeURIComponent(button.dataset.ctipFollow), isFollowing ? 'DELETE' : 'POST');
                            await refreshSocial();
                            await searchMembers();
                        } catch (error) {
                            status.textContent = error.message;
                            button.disabled = false;
                        }
                    });
                });
            } catch (error) {
                console.error('CTIP Network error:', error);
                status.textContent = error.message || 'CTIP Network is temporarily unavailable.';
                if (more) { more.disabled = false; more.textContent = 'RETRY LOADING'; }
                else results.innerHTML = '<p class="empty-state">' + window.escapeHtml(error.message || 'Could not load CTIP Network.') + '</p>';
            }
        };
        await loadNext();
    }

    function releaseCard(release) {
        if (!release?.url) return '';
        try {
            const url = new URL(release.url);
            if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
            const href = esc(url.href);
            if (release.audio && url.protocol === 'https:') {
                return '<audio controls preload="none" style="width:100%;margin:12px 0" aria-label="Play release" src="' + href + '"></audio>';
            }
            return '<a class="btn btn-outline" target="_blank" rel="noopener noreferrer" href="' + href + '">Open release ↗</a>';
        } catch (_) { return ''; }
    }

    async function showFollowingFeed() {
        let offset = 0;
        const pageSize = 25;
        const esc = window.escapeHtml;
        results.innerHTML = '<div class="section-head"><h2>' + ctipText('Following Feed') + '</h2><span>' + ctipText('Latest public activity') + '</span></div><div id="ctip-following-feed-list"></div>';
        const list = document.getElementById('ctip-following-feed-list');
        const loadNext = async () => {
            const button = results.querySelector('[data-feed-more]');
            if (button) { button.disabled = true; button.textContent = ctipText('LOADING…'); }
            try {
                const page = await ctipSocialRequest('/feed?limit=' + pageSize + '&offset=' + offset);
                const events = page.items || [];
                const cards = events.map(event => {
                    const actorId = String(event.actor?.public_id || '');
                    const actorName = esc(event.actor?.name || actorId || ctipText('CTIP MEMBER'));
                    const eventType = esc(String(event.event_type || 'activity').replaceAll('_', ' ').toUpperCase());
                    const passport = actorId ? '<a class="btn btn-outline" href="https://ctip-bot.onrender.com/id/' + encodeURIComponent(actorId) + '" target="_blank" rel="noopener noreferrer">OPEN PASSPORT ↗</a>' : '';
                    return '<article class="track-card"><div class="track-author">' + eventType + ' · ' + actorName + '</div>' +
                        '<h3 class="track-title">' + esc(event.title || 'CTIP update') + '</h3><p>' + esc(event.description || '') + '</p>' +
                        releaseCard(event.release) + '<time>' + esc(event.created_at || '') + '</time>' + passport + messageButton(actorId) + '</article>';
                }).join('');
                if (offset === 0) list.innerHTML = cards || '<p class="empty-state">No public updates yet. Follow CTIP members to build your feed.</p>';
                else if (cards) list.insertAdjacentHTML('beforeend', cards);
                offset = Number.isInteger(page.next_offset) ? page.next_offset : offset + events.length;
                button?.remove();
                if (page.has_more) {
                    const more = document.createElement('button');
                    more.type = 'button'; more.dataset.feedMore = 'true'; more.className = 'btn btn-outline';
                    more.textContent = 'LOAD MORE UPDATES'; more.addEventListener('click', loadNext);
                    results.appendChild(more);
                }
            } catch (error) {
                status.textContent = error.message;
                if (button) { button.disabled = false; button.textContent = 'RETRY LOADING'; }
            }
        };
        await loadNext();
    }

    async function showSocialMembers(kind) {
        form.hidden = true;
        let offset = 0;
        const pageSize = 25;
        const suggested = kind === 'recommended';
        if (suggested && !socialReady) {
            results.innerHTML = '<p class="empty-state">' + ctipText('Sign in and link your CTIP account to see recommendations.') + '</p>';
            return;
        }
        const heading = suggested ? ctipText('Recommended') : kind === 'followers' ? ctipText('Followers') : ctipText('Following');
        const totalCount = suggested ? recommendations.length : kind === 'followers' ? socialCounts.followers_count : socialCounts.following_count;
        results.innerHTML = '<div class="section-head"><h2>' + heading + '</h2><span>' + totalCount + ' active members</span></div><div id="ctip-social-members-list"></div>';
        const list = document.getElementById('ctip-social-members-list');
        const loadNext = async () => {
            const more = results.querySelector('[data-social-members-more]');
            if (more) { more.disabled = true; more.textContent = ctipText('LOADING…'); }
            try {
                const page = suggested ? { items: recommendations } : await ctipSocialRequest('/members?kind=' + kind + '&limit=' + pageSize + '&offset=' + offset);
                const members = page.items || [];
                const cards = members.map(member => {
                    const publicId = String(member.public_id || '');
                    const isFollowing = Boolean(member.is_following);
                    const follow = socialReady
                        ? '<button class="btn btn-outline" type="button" data-social-member-follow="' + esc(publicId) + '" data-following="' + isFollowing + '">' +
                            (isFollowing ? ctipText('FOLLOWING · UNFOLLOW') : suggested ? ctipText('FOLLOW') : ctipText('FOLLOW BACK')) + '</button>'
                        : '';
                    return '<article class="track-card network-member-card"><div class="track-author">' + esc((member.roles || []).join(' · ') || ctipText('CTIP MEMBER')) + '</div>' +
                        '<h3 class="track-title">' + esc(member.name || publicId) + '</h3><p class="member-bio">' + esc(member.bio || '') + '</p>' +
                        '<div class="member-id">' + esc(publicId) + '</div>' +
                        '<a class="btn btn-outline" href="https://ctip-bot.onrender.com/id/' + encodeURIComponent(publicId) + '" target="_blank" rel="noopener noreferrer">OPEN PASSPORT ↗</a>' + follow + messageButton(member.public_id) + '</article>';
                }).join('');
                if (offset === 0) list.innerHTML = cards || '<p class="empty-state">No ' + heading.toLowerCase() + ' yet.</p>';
                else if (cards) list.insertAdjacentHTML('beforeend', cards);
                offset = Number.isInteger(page.next_offset) ? page.next_offset : offset + members.length;
                more?.remove();
                if (page.has_more) {
                    const button = document.createElement('button');
                    button.type = 'button'; button.dataset.socialMembersMore = 'true'; button.className = 'btn btn-outline';
                    button.textContent = 'LOAD MORE ' + heading.toUpperCase(); button.addEventListener('click', loadNext);
                    results.appendChild(button);
                }
                results.querySelectorAll('[data-social-member-follow]').forEach(button => {
                    button.onclick = async () => {
                        button.disabled = true;
                        try {
                            const unfollow = button.dataset.following === 'true';
                            await ctipSocialRequest('/follow/' + encodeURIComponent(button.dataset.socialMemberFollow), unfollow ? 'DELETE' : 'POST');
                            await refreshSocial();
                            await showSocialMembers(kind);
                        } catch (error) { status.textContent = error.message; button.disabled = false; }
                    };
                });
            } catch (error) {
                status.textContent = error.message;
                if (more) { more.disabled = false; more.textContent = 'RETRY LOADING'; }
                else list.insertAdjacentHTML('beforeend', '<p class="empty-state">' + esc(error.message) + '</p>');
            }
        };
        await loadNext();
    }

    async function showNotifications() {
        let offset = 0;
        const pageSize = 25;
        const esc = window.escapeHtml;
        results.innerHTML = '<div class="section-head"><h2>' + ctipText('Notifications') + '</h2><span>' + ctipText('Loading…') + '</span></div><div id="ctip-notification-list"></div>';
        const list = document.getElementById('ctip-notification-list');
        const markAll = document.createElement('button');
        markAll.type = 'button'; markAll.className = 'btn btn-outline'; markAll.textContent = 'MARK ALL AS READ';
        markAll.addEventListener('click', async () => {
            markAll.disabled = true;
            try { await ctipSocialRequest('/notifications', 'POST', { action: 'mark_all_read' }); await showNotifications(); }
            catch (error) { status.textContent = error.message; markAll.disabled = false; }
        });
        results.appendChild(markAll);
        const loadNext = async () => {
            const more = results.querySelector('[data-notification-more]');
            if (more) { more.disabled = true; more.textContent = ctipText('LOADING…'); }
            try {
                const page = await ctipSocialRequest('/notifications?limit=' + pageSize + '&offset=' + offset);
                const items = page.items || [];
                const cards = items.map(item => {
                    const actorId = String(item.actor?.public_id || '');
                    const actor = actorId ? '<a class="btn btn-outline" href="https://ctip-bot.onrender.com/id/' + encodeURIComponent(actorId) + '" target="_blank" rel="noopener noreferrer">OPEN PASSPORT ↗</a>' : '';
                    return '<article class="track-card"><div class="track-author">' + esc(String(item.notification_type || 'notification').replaceAll('_', ' ').toUpperCase()) + '</div>' +
                        '<h3 class="track-title">' + esc(item.title || 'CTIP notification') + '</h3><p>' + esc(item.body || '') + '</p>' +
                        releaseCard(item.release) + '<time>' + esc(item.created_at || '') + '</time>' + actor + (['message','message_request'].includes(item.notification_type) ? messageButton(actorId) : '') +
                        (!item.read_at ? '<button class="btn btn-outline" type="button" data-notification-read="' + esc(item.id) + '">' + ctipText('MARK AS READ') + '</button>' : '') +
                        '</article>';
                }).join('');
                if (offset === 0) list.innerHTML = cards || '<p class="empty-state">' + ctipText('No notifications yet.') + '</p>';
                else if (cards) list.insertAdjacentHTML('beforeend', cards);
                offset += items.length;
                more?.remove();
                const heading = results.querySelector('.section-head span');
                if (heading) heading.textContent = (page.unread_in_page || 0) + ' unread in latest page';
                if (page.has_more) {
                    const button = document.createElement('button');
                    button.type = 'button'; button.dataset.notificationMore = 'true'; button.className = 'btn btn-outline';
                    button.textContent = 'LOAD MORE NOTIFICATIONS'; button.addEventListener('click', loadNext);
                    results.appendChild(button);
                }
                results.querySelectorAll('[data-notification-read]').forEach(button => button.onclick = async () => {
                    button.disabled = true;
                    try { await ctipSocialRequest('/notifications', 'POST', { id: button.dataset.notificationRead }); await showNotifications(); }
                    catch (error) { status.textContent = error.message; button.disabled = false; }
                });
            } catch (error) {
                status.textContent = error.message;
                if (more) { more.disabled = false; more.textContent = 'RETRY LOADING'; }
            }
        };
        await loadNext();
    }

    document.getElementById('ctip-social-tabs')?.remove();
    const tabs = document.createElement('div');
    tabs.id = 'ctip-social-tabs';
    tabs.className = 'social-tabs';
    tabs.innerHTML = '<button class="btn btn-fill" type="button" data-social-tab="discover">' + ctipText('DISCOVER') + '</button>' +
        '<button class="btn btn-outline" type="button" data-social-tab="recommended">' + ctipText('RECOMMENDED') + '</button>' +
        '<button class="btn btn-outline" type="button" data-social-tab="following">' + ctipText('FOLLOWING') + '</button>' +
        '<button class="btn btn-outline" type="button" data-social-tab="followers">' + ctipText('FOLLOWERS') + '</button>' +
        '<button class="btn btn-outline" type="button" data-social-tab="feed">' + ctipText('FOLLOWING FEED') + '</button>' +
        '<button class="btn btn-outline" type="button" data-social-tab="notifications">' + ctipText('NOTIFICATIONS') + '</button>';
    form.insertAdjacentElement('afterend', tabs);
    tabs.addEventListener('click', async event => {
        const button = event.target.closest('[data-social-tab]');
        if (!button) return;
        tabs.querySelectorAll('button').forEach(item => item.className = item === button ? 'btn btn-fill' : 'btn btn-outline');
        form.hidden = button.dataset.socialTab !== 'discover';
        if (button.dataset.socialTab === 'discover') await searchMembers();
        if (button.dataset.socialTab === 'recommended') await showSocialMembers('recommended');
        if (button.dataset.socialTab === 'following') await showSocialMembers('following');
        if (button.dataset.socialTab === 'followers') await showSocialMembers('followers');
        if (button.dataset.socialTab === 'feed') await showFollowingFeed();
        if (button.dataset.socialTab === 'notifications') await showNotifications();
    });

    form.hidden = false;
    form.onsubmit = event => { event.preventDefault(); searchMembers(); };
    await refreshSocial();
    await searchMembers();
}

window.loadCtipNetwork = loadCtipNetwork;
