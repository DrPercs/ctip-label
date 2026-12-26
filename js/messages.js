// CTIP Messages — website UI.
(() => {
    const $ = id => document.getElementById(id);
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
        '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    })[c]);
    const messageHtml = value => esc(value).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
    let activeConversation = null;
    let activePeer = '';
    let view = 0;
    function workCard(body) {
        const lines = String(body || '').split('\n');
        const url = lines[lines.length - 1];
        const beat = /^https:\/\/ctip-bot\.onrender\.com\/api\/ctip\/preview\/[a-f0-9-]{36}$/i.test(url);
        const work = /^https:\/\/ctip-bot\.onrender\.com\/id\/CTIP-[A-Z0-9]{6,20}#work-[a-f0-9-]{36}$/i.test(url);
        if (!beat && !work) return messageHtml(body);
        lines.pop();
        const text = lines.length ? messageHtml(lines.join('\n')) + '<br>' : '';
        return text + (beat
            ? '<strong>CTIP Store · Beat preview</strong><audio style="display:block;width:100%;margin-top:8px" controls preload="none" src="' + esc(url) + '"></audio>'
            : '<a class="open" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Open portfolio work ↗</a>');
    }
    function bindSharing(chat, get, report) {
        const picker = chat.querySelector('[data-share-kind]');
        const choices = chat.querySelector('[data-share-items]');
        const text = chat.querySelector('textarea');
        let revision = 0;
        picker.onchange = async () => {
            const version = ++revision;
            choices.hidden = true;
            if (!picker.value) return;
            picker.disabled = true;
            try {
                const rows = await get('/shareables?kind=' + picker.value);
                if (!picker.isConnected || revision !== version) return;
                choices.replaceChildren(new Option(rows.length ? 'Select to add to draft' : 'No public items available', ''));
                for (const row of rows) choices.add(new Option(row.label, row.path));
                choices.hidden = false;
            } catch (error) { picker.value = ''; report(error.message); }
            finally { picker.disabled = false; }
        };
        choices.onchange = () => {
            if (!choices.value) return;
            const draft = [text.value.trimEnd(), 'https://ctip-bot.onrender.com' + choices.value].filter(Boolean).join('\n');
            if (draft.length > 4000) { report('Shorten your message to add a link.'); return; }
            text.value = draft;
            picker.value = '';
            choices.hidden = true;
            text.focus();
        };
        chat.querySelector('form').addEventListener('reset', () => { ++revision; choices.hidden = true; });
    }
    function preferenceButtons(row, archived) {
        const button = (action, label) => '<button type="button" class="btn btn-outline" data-pref="' + action +
            '" data-room="' + esc(row.id) + '">' + label + '</button>';
        return (archived ? button('restore', 'Restore') : button('archive', 'Archive')) +
            (row.muted ? button('unmute', 'Unmute') : button('mute', 'Mute 24h'));
    }
    function bindPreferences(list, post, reload, report) {
        list.querySelectorAll('[data-pref]').forEach(button => button.onclick = async () => {
            button.disabled = true;
            try {
                await post('/conversations/' + encodeURIComponent(button.dataset.room) + '/preferences', {action: button.dataset.pref});
                await reload();
            } catch (error) { report(error.message); }
            finally { button.disabled = false; }
        });
    }
    async function renderHistory(history, id, peerName, get, mark, report) {
        const base = '/conversations/' + encodeURIComponent(id);
        const version = String(Number(history.dataset.version || 0) + 1);
        history.dataset.version = version;
        const currentView = () => history.isConnected && history.dataset.version === version;
        async function page(cursor, button) {
            if (button) button.disabled = true;
            try {
                const query = cursor ? '?' + new URLSearchParams({before: cursor.created_at, before_id: cursor.id}) : '';
                const rows = await get(base + '/messages' + query);
                if (!currentView()) return;
                const cards = rows.map(row => '<article class="portfolio-item" style="overflow-wrap:anywhere;white-space:pre-wrap"><small>' +
                    esc(row.is_mine ? 'You' : peerName) + ' · ' + esc(new Date(row.created_at).toLocaleString()) +
                    '</small><p>' + workCard(row.body) + '</p></article>').join('');
                if (button) button.remove();
                if (!cursor) history.innerHTML = cards || '<p>No messages yet.</p>';
                else history.insertAdjacentHTML('afterbegin', cards);
                if (rows.length === 50) {
                    const older = document.createElement('button');
                    older.type = 'button';
                    older.className = 'btn btn-outline';
                    older.textContent = 'Load older messages';
                    older.onclick = () => page(rows[0], older);
                    history.prepend(older);
                }
                if (!cursor && rows.length && !document.hidden && history.getClientRects().length) {
                    await mark(base + '/read?through=' + encodeURIComponent(rows[rows.length - 1].id));
                }
            } catch (error) {
                if (button) button.disabled = false;
                if (currentView()) report(error.message || 'Could not load messages.');
            }
        }
        await page();
    }


    async function api(path, method = 'GET', body = null) {
        return accountLinkRequest('/messages' + path, method, body);
    }
    function status(message) { if ($('ctip-messages-status')) $('ctip-messages-status').textContent = message || ''; }
    function showChat(conversationId, peerName, peerId) {
        ++view;
        activeConversation = conversationId;
        activePeer = peerName;
        $('ctip-messages-list').innerHTML = '';
        $('ctip-message-search').oninput = null;
        $('ctip-message-request-form').style.display = 'none';
        status('');
        const chat = $('ctip-messages-chat');
        chat.hidden = false;
        chat.innerHTML = '<button class="btn btn-outline" type="button" id="ctip-chat-back">BACK TO INBOX</button> <button class="btn btn-outline" type="button" id="ctip-chat-refresh">REFRESH</button><h4>' + esc(peerName) + '</h4><button class="btn btn-outline" type="button" id="ctip-chat-block">BLOCK MEMBER</button> <button class="btn btn-outline" type="button" id="ctip-chat-report">REPORT</button><div id="ctip-chat-history" class="request-list">Loading…</div><form id="ctip-chat-form" style="display:grid;gap:8px;margin-top:12px"><label>Share a public link<select data-share-kind style="width:100%"><option value="">Choose a source…</option><option value="mine">My beats</option><option value="store">Store previews</option><option value="portfolio">My public portfolio</option></select></label><select hidden data-share-items style="width:100%" aria-label="Add work to draft"></select><textarea name="message" rows="3" maxlength="4000" required placeholder="Write a message…"></textarea><button class="btn btn-fill">SEND</button></form>';
        bindSharing(chat, api, status);
        $('ctip-chat-refresh').onclick = loadChat;
        $('ctip-chat-back').onclick = () => showConversations();
        $('ctip-chat-block').addEventListener('click', async () => {
            if (!confirm('Block this CTIP member? They will not be able to send messages to you.')) return;
            try { await api('/blocks/' + encodeURIComponent(peerId), 'POST', {}); status('Member blocked.'); await showBlocks(); }
            catch (error) { status(error.message || 'Could not block member.'); }
        });
        $('ctip-chat-report').addEventListener('click', async () => {
            const details = prompt('Describe the issue (10–2,000 characters). Reports are private and reviewed by CTIP admins.');
            if (!details) return;
            try { await api('/reports', 'POST', {public_id: peerId, details}); status('Report submitted to CTIP Trust & Safety.'); }
            catch (error) { status(error.message || 'Could not submit report.'); }
        });
        chat.scrollIntoView({block: 'start'});
        loadChat();
        $('ctip-chat-form').addEventListener('submit', async e => {
            e.preventDefault();
            const form = e.currentTarget, button = form.querySelector('button');
            const message = form.elements.message.value.trim();
            if (!message) return;
            button.disabled = true;
            try {
                await api('/conversations/' + encodeURIComponent(conversationId) + '/messages', 'POST', {message});
                form.reset();
                if (activeConversation === conversationId) await loadChat();
            }
            catch (error) { status(error.message || 'Could not send message.'); }
            finally { button.disabled = false; }
        });
    }
    async function loadChat() {
        if (!activeConversation) return;
        await renderHistory($('ctip-chat-history'), activeConversation, activePeer, api,
            path => api(path, 'POST', {}), status);
    }
    function resetChat() {
        activeConversation = null;
        $('ctip-messages-chat').hidden = true;
        $('ctip-messages-chat').innerHTML = '';
        $('ctip-message-request-form').style.display = 'grid';
        $('ctip-message-search').oninput = null;
        return ++view;
    }
    async function showConversations(archived = false) {
        const token = resetChat();
        const list = $('ctip-messages-list'); list.textContent = 'Loading inbox…';
        try {
            const rows = [];
            let offset = 0, more = false;
            const load = async () => {
                const page = await api('/conversations?box=' + (archived ? 'archive' : 'inbox') + '&offset=' + offset);
                rows.push(...(Array.isArray(page) ? page : page.items));
                offset = page.next_offset;
                more = page.has_more;
            };
            await load();
            if (view !== token) return;
            const search = $('ctip-message-search');
            const renderRows = () => {
                const term = (search?.value || '').trim().toLowerCase();
                const filtered = rows.filter(row => !term || (row.peer.name + ' ' + row.peer.public_id).toLowerCase().includes(term));
                list.innerHTML = '<h4>' + (archived ? 'Archive' : 'Inbox') + '</h4>' + (filtered.map(row => '<article class="portfolio-item"><strong>' + esc(row.peer.name) + '</strong><p class="form-hint">' + esc(row.peer.public_id) + '</p><p>' + messageHtml(row.last_message?.body || 'Conversation started') + '</p>' + (row.unread ? '<span class="tag">' + (row.unread_count >= 100 ? '99+' : row.unread_count || 1) + ' UNREAD</span>' : '') + '<button class="btn btn-outline" type="button" data-open-chat="' + esc(row.id) + '" data-peer-name="' + esc(row.peer.name) + '" data-peer-id="' + esc(row.peer.public_id) + '">OPEN CHAT</button>' + preferenceButtons(row, archived) + '</article>').join('') || '<p class="form-hint">No matching conversations.</p>');
                bindPreferences(list, (path, body) => api(path, 'POST', body),
                    () => token === view && showConversations(archived), status);
                if (more) {
                    const next = document.createElement('button');
                    next.className = 'btn btn-outline';
                    next.textContent = 'Load more conversations';
                    next.onclick = async () => {
                        next.disabled = true;
                        try { await load(); if (token === view) renderRows(); }
                        catch (error) { status(error.message); next.disabled = false; }
                    };
                    list.appendChild(next);
                }
                list.querySelectorAll('[data-open-chat]').forEach(button => button.addEventListener('click', () => showChat(button.dataset.openChat, button.dataset.peerName, button.dataset.peerId)));
            };
            renderRows();
            if (search) search.oninput = renderRows;
        } catch (error) { list.textContent = error.message || 'Could not load inbox.'; }
    }
    async function showRequests(box, requestId = '') {
        const token = resetChat();
        const list = $('ctip-messages-list'); list.textContent = 'Loading requests…';
        try {
            const rows = await api('/requests?box=' + box + (requestId ? '&request_id=' + encodeURIComponent(requestId) : ''));
            if (view !== token) return;
            list.innerHTML = rows.map(row => '<article class="portfolio-item"><strong>' + esc(row.peer.name) + '</strong><p class="form-hint">' + esc(row.peer.public_id) + '</p><p>' + esc(row.initial_message) + '</p>' +
                (box === 'incoming' ? '<button class="btn btn-fill" data-request-action="accept" data-id="' + esc(row.id) + '" data-peer-name="' + esc(row.peer.name) + '" data-peer-id="' + esc(row.peer.public_id) + '">ACCEPT</button> <button class="btn btn-outline" data-request-action="decline" data-id="' + esc(row.id) + '">DECLINE</button> <button class="btn btn-outline" data-safety="block" data-id="' + esc(row.peer.public_id) + '">BLOCK</button> <button class="btn btn-outline" data-safety="report" data-id="' + esc(row.peer.public_id) + '">REPORT</button>' :
                '<button class="btn btn-outline" data-request-action="cancel" data-id="' + esc(row.id) + '">CANCEL</button>') + '</article>').join('') || '<p class="form-hint">No pending requests.</p>';
            list.querySelectorAll('[data-safety]').forEach(button => button.onclick = async () => {
                button.disabled = true;
                try {
                    if (button.dataset.safety === 'block') {
                        if (!confirm('Block this member and hide their requests?')) return;
                        await api('/blocks/' + encodeURIComponent(button.dataset.id), 'POST', {});
                        await showRequests('incoming');
                        status('Member blocked.');
                    } else {
                        const details = prompt('Describe the issue for CTIP Trust & Safety (10–2,000 characters).');
                        if (!details) return;
                        await api('/reports', 'POST', {public_id:button.dataset.id, details});
                        status('Report submitted to CTIP Trust & Safety.');
                    }
                } catch (error) { status(error.message); }
                finally { button.disabled = false; }
            });
            list.querySelectorAll('[data-request-action]').forEach(button => button.addEventListener('click', async () => {
                button.disabled = true;
                try {
                    const result = await api('/requests/' + encodeURIComponent(button.dataset.id) + '/' + button.dataset.requestAction, 'POST', {});
                    if (result.conversation_id) await showChat(result.conversation_id, button.dataset.peerName || 'Conversation', button.dataset.peerId || '');
                    else await showRequests(box);
                } catch (error) { button.disabled = false; status(error.message || 'Could not update request.'); }
            }));
        } catch (error) { list.textContent = error.message || 'Could not load requests.'; }
    }
    async function showBlocks() {
        const token = resetChat();
        const list = $('ctip-messages-list'); list.textContent = 'Loading blocked members…';
        try {
            const rows = await api('/blocks');
            if (view !== token) return;
            list.innerHTML = rows.map(row => '<article class="portfolio-item"><strong>' + esc(row.name) + '</strong><p class="form-hint">' + esc(row.public_id) + '</p><button class="btn btn-outline" data-unblock="' + esc(row.public_id) + '">UNBLOCK</button></article>').join('') || '<p class="form-hint">You have not blocked anyone.</p>';
            list.querySelectorAll('[data-unblock]').forEach(button => button.addEventListener('click', async () => {
                button.disabled = true;
                try { await api('/blocks/' + encodeURIComponent(button.dataset.unblock), 'DELETE'); await showBlocks(); }
                catch (error) { button.disabled = false; status(error.message || 'Could not unblock member.'); }
            }));
        } catch (error) { list.textContent = error.message || 'Could not load blocked members.'; }
    }
    async function sendRequest(event) {
        event.preventDefault();
        const form = event.currentTarget, button = form.querySelector('button');
        button.disabled = true; status('');
        try {
            await api('/requests', 'POST', {
                public_id: $('ctip-message-target').value.trim(),
                message: $('ctip-message-first').value.trim()
            });
            form.reset(); status('Message request sent.');
            await showRequests('outgoing');
        } catch (error) { status(error.message || 'Could not send request.'); }
        finally { button.disabled = false; }
    }
    window.openCtipMessage = async function(publicId) {
        const token = ++view;
        const dest = await api('/target?public_id=' + encodeURIComponent(publicId));
        if (view !== token) return;
        if (dest.action === 'unavailable') throw Error('Messaging is unavailable for this member.');
        showPage('profile');
        await window.loadCtipMessages(dest);
    };
    window.loadCtipMessages = async function(dest) {
        const panel = $('ctip-messages-panel');
        if (!panel) return;
        panel.hidden = false;
        if (!panel.dataset.bound) {
            panel.dataset.bound = '1';
            $('ctip-message-request-form').addEventListener('submit', sendRequest);
            $('ctip-messages-inbox').addEventListener('click', () => showConversations());
            $('ctip-messages-archive').addEventListener('click', () => showConversations(true));
            $('ctip-messages-requests').addEventListener('click', () => showRequests('incoming'));
            $('ctip-messages-outgoing').addEventListener('click', () => showRequests('outgoing'));
            $('ctip-messages-blocked').addEventListener('click', showBlocks);
        }
        if (!dest) return showConversations();
        resetChat();
        status('');
        $('ctip-messages-list').innerHTML = '';
        if (dest.action === 'chat') return showChat(dest.conversation_id, dest.name, dest.public_id);
        if (dest.action === 'compose') {
            const field = $('ctip-message-target');
            if (field.value !== dest.public_id) $('ctip-message-first').value = '';
            field.value = dest.public_id;
            $('ctip-message-first').focus({preventScroll:true});
        } else {
            await showRequests(dest.action, dest.request_id);
        }
        panel.scrollIntoView({block:'start'});
    };
})();
