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
                choices.replaceChildren(new Option(rows.length ? ctipText('Select to add to draft') : ctipText('No public items available'), ''));
                for (const row of rows) choices.add(new Option(row.label, row.path));
                choices.hidden = false;
            } catch (error) { picker.value = ''; report(error.message); }
            finally { picker.disabled = false; }
        };
        choices.onchange = () => {
            if (!choices.value) return;
            const draft = [text.value.trimEnd(), 'https://ctip-bot.onrender.com' + choices.value].filter(Boolean).join('\n');
            if (draft.length > 4000) { report(ctipText('Shorten your message to add a link.')); return; }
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
        return (archived ? button('restore', ctipText('Restore')) : button('archive', ctipText('Archive'))) +
            (row.muted ? button('unmute', ctipText('Unmute')) : button('mute', ctipText('Mute 24h')));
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
    async function privateRequest(path, method = 'GET', body) {
        const headers = {};
        const { data: { session } } = await _supabase.auth.getSession();
        if (!session?.access_token) throw Error(ctipText('Sign in to CTIP first.'));
        headers.Authorization = 'Bearer ' + session.access_token;
        const response = await fetch(CTIP_ACCOUNT_API + '/messages' + path, { method, headers, body, credentials:'same-origin', cache:'no-store' });
        if (!response.ok) {
            const text = await response.text();
            throw Error(text.length < 200 && !text.startsWith('<') ? text : ctipText('Could not complete this action.'));
        }
        if (path.endsWith('/audio')) {
            const blob = await response.blob();
            if (!['audio/mpeg','audio/wav','audio/flac'].includes(blob.type)) throw Error('Audio unavailable.');
            return blob;
        }
        return response.json();
    }
    function messageActions(row) {
        const ref = esc(row.id);
        const pin = typeof row.pinned === 'boolean' ?
            '<button type="button" class="btn btn-outline" data-pin="' + ref + '" aria-pressed="' + row.pinned + '">' + (row.pinned ? ctipText('Unpin') : ctipText('Pin for me')) + '</button>' : '';
        const audio = row.audio ? '<button type="button" class="btn btn-outline" data-play-private="' + ref + '">Play audio · ' +
            (Number(row.audio.size)/1048576).toFixed(2) + ' MiB</button>' : '';
        return audio + pin;
    }
    function bindPrivate(chat, id, report) {
        const base = '/conversations/' + encodeURIComponent(id);
        const pins = chat.querySelector('[data-pins-list]');
        const toggle = chat.querySelector('[data-pins-toggle]');
        const form = chat.querySelector('form');
        const file = form.querySelector('input[type=file]');
        const remove = form.querySelector('[data-clear-audio]');
        const caption = form.querySelector('textarea');
        let revision = 0;
        function selected() {
            const item = file.files[0];
            caption.required = !item;
            remove.hidden = !item;
            file.setCustomValidity(item && (!item.size || item.size > 20971520) ? ctipText('Choose a non-empty file up to 20 MiB.') : '');
            if (item) file.reportValidity();
        }
        file.onchange = selected;
        remove.onclick = () => { file.value = ''; selected(); };
        form.addEventListener('reset', () => { caption.required = true; remove.hidden = true; file.setCustomValidity(''); });
        async function list(offset = 0) {
            const token = ++revision;
            const page = await privateRequest(base + '/pins?offset=' + offset);
            if (!pins.isConnected || revision !== token) return;
            if (!offset) pins.innerHTML = '';
            pins.querySelector('[data-pin-next]')?.remove();
            pins.insertAdjacentHTML('beforeend', page.items.map(row =>
                '<article class="portfolio-item" style="overflow-wrap:anywhere;white-space:pre-wrap"><small>' +
                (row.is_mine ? ctipText('You') : ctipText('Received')) + ' · ' + esc(new Date(row.created_at).toLocaleString()) +
                '</small><p>' + workCard(row.body) + '</p>' + messageActions(row) + '</article>').join('') ||
                (offset ? '' : '<p>' + ctipText('No personal pins in this chat.') + '</p>'));
            if (page.has_more) {
                const next = document.createElement('button');
                next.dataset.pinNext = '1';
                next.className = 'btn btn-outline';
                next.textContent = ctipText('More pins');
                next.onclick = () => list(offset + page.items.length).catch(e => report(e.message));
                pins.appendChild(next);
            }
        }
        toggle.onclick = () => {
            pins.hidden = !pins.hidden;
            toggle.setAttribute('aria-expanded', String(!pins.hidden));
            if (!pins.hidden) list().catch(e => report(e.message));
            else { ++revision; pins.innerHTML = ''; }
        };
        chat.onclick = async event => {
            const button = event.target.closest('[data-pin],[data-play-private]');
            if (!button) return;
            const msg = button.dataset.pin || button.dataset.playPrivate;
            const path = base + '/messages/' + encodeURIComponent(msg);
            button.disabled = true;
            try {
                if (button.dataset.pin) {
                    const method = button.getAttribute('aria-pressed') === 'true' ? 'DELETE' : 'POST';
                    const result = await privateRequest(path + '/pin', method);
                    if (!button.isConnected) return;
                    chat.querySelectorAll('[data-pin]').forEach(other => {
                        if (other.dataset.pin !== msg) return;
                        other.setAttribute('aria-pressed',String(result.pinned));
                        other.textContent = result.pinned ? ctipText('Unpin') : ctipText('Pin for me');
                    });
                    if (!pins.hidden) await list();
                } else {
                    const blob = await privateRequest(path + '/audio');
                    if (!button.isConnected) return;
                    const player = document.createElement('audio');
                    player.controls = true;
                    player.style.width = '100%';
                    player.src = URL.createObjectURL(blob);
                    button.replaceWith(player);
                    const observer = new MutationObserver(() => {
                        if (!player.isConnected) {
                            observer.disconnect();
                            player.pause();
                            URL.revokeObjectURL(player.src);
                            player.removeAttribute('src');
                            player.load();
                        }
                    });
                    observer.observe(document.body,{childList:true,subtree:true});
                    player.play().catch(() => {});
                }
            } catch (error) { report(error.message); }
            finally { button.disabled = false; }
        };
    }
    async function sendPrivate(form, id, sendText, report) {
        const message = form.elements.message.value.trim();
        const file = form.querySelector('input[type=file]').files[0];
        const path = '/conversations/' + encodeURIComponent(id) + '/messages';
        if (!file && !message) throw Error(ctipText('Write a message or attach audio.'));
        if (!file) return sendText(path, message);
        const data = new FormData();
        data.append('message',message);
        data.append('audio',file);
        report(ctipText('Checking and uploading audio…'));
        await privateRequest(path, 'POST', data);
        report(ctipText('Audio sent.'));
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
                    esc(row.is_mine ? ctipText('You') : peerName) + ' · ' + esc(new Date(row.created_at).toLocaleString()) +
                    '</small><p>' + workCard(row.body) + '</p>' + messageActions(row) + '</article>').join('');
                if (button) button.remove();
                if (!cursor) history.innerHTML = cards || '<p>' + ctipText('No messages yet.') + '</p>';
                else history.insertAdjacentHTML('afterbegin', cards);
                if (rows.length === 50) {
                    const older = document.createElement('button');
                    older.type = 'button';
                    older.className = 'btn btn-outline';
                    older.textContent = ctipText('Load older messages');
                    older.onclick = () => page(rows[0], older);
                    history.prepend(older);
                }
                if (!cursor && rows.length && !document.hidden && history.getClientRects().length) {
                    await mark(base + '/read?through=' + encodeURIComponent(rows[rows.length - 1].id));
                }
            } catch (error) {
                if (button) button.disabled = false;
                if (currentView()) report(error.message || ctipText('Could not load messages.'));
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
        chat.innerHTML = '<button class="btn btn-outline" type="button" id="ctip-chat-back">' + ctipText('BACK TO INBOX') + '</button> <button class="btn btn-outline" type="button" id="ctip-chat-refresh">' + ctipText('REFRESH') + '</button><h4>' + esc(peerName) + '</h4><button class="btn btn-outline" type="button" id="ctip-chat-block">' + ctipText('BLOCK MEMBER') + '</button> <button class="btn btn-outline" type="button" id="ctip-chat-report">' + ctipText('REPORT') + '</button><button type="button" class="btn btn-outline" data-pins-toggle aria-expanded="false">' + ctipText('My pins') + '</button><div data-pins-list hidden></div><div id="ctip-chat-history" class="request-list">' + ctipText('Loading…') + '</div><form id="ctip-chat-form" style="display:grid;gap:8px;margin-top:12px"><label>' + ctipText('Share a public link') + '<select data-share-kind style="width:100%"><option value="">' + ctipText('Choose a source…') + '</option><option value="mine">' + ctipText('My beats') + '</option><option value="store">' + ctipText('Store previews') + '</option><option value="portfolio">' + ctipText('My public portfolio') + '</option></select></label><select hidden data-share-items style="width:100%" aria-label="' + ctipText('Add work to draft') + '"></select><textarea name="message" rows="3" maxlength="4000" required placeholder="' + ctipText('Write a message…') + '"></textarea><label>' + ctipText('Attach audio · MP3, WAV, FLAC · 20 MiB max') + '<input type="file" name="audio" style="max-width:100%" accept=".mp3,.wav,.flac"></label><button hidden class="btn btn-outline" type="button" data-clear-audio>' + ctipText('Remove audio') + '</button><button class="btn btn-fill">' + ctipText('SEND') + '</button></form>';
        bindSharing(chat, api, status);
        bindPrivate(chat, conversationId, status);
        $('ctip-chat-refresh').onclick = loadChat;
        $('ctip-chat-back').onclick = () => showConversations();
        $('ctip-chat-block').addEventListener('click', async () => {
            if (!confirm(ctipText('Block this CTIP member? They will not be able to send messages to you.'))) return;
            try { await api('/blocks/' + encodeURIComponent(peerId), 'POST', {}); status(ctipText('Member blocked.')); await showBlocks(); }
            catch (error) { status(error.message || ctipText('Could not block member.')); }
        });
        $('ctip-chat-report').addEventListener('click', async () => {
            const details = prompt('Describe the issue (10–2,000 characters). Reports are private and reviewed by CTIP admins.');
            if (!details) return;
            try { await api('/reports', 'POST', {public_id: peerId, details}); status(ctipText('Report submitted to CTIP Trust & Safety.')); }
            catch (error) { status(error.message || ctipText('Could not submit report.')); }
        });
        chat.scrollIntoView({block: 'start'});
        loadChat();
        $('ctip-chat-form').addEventListener('submit', async e => {
            e.preventDefault();
            const form = e.currentTarget, button = form.querySelector('button:not([type=button])');
            button.disabled = true;
            try {
                await sendPrivate(form, conversationId, (path, message) => api(path, 'POST', {message}), status);
                form.reset();
                if (activeConversation === conversationId) await loadChat();
            }
            catch (error) { status(error.message || ctipText('Could not send message.')); }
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
        const list = $('ctip-messages-list'); list.textContent = ctipText('Loading inbox…');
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
                list.innerHTML = '<h4>' + (archived ? ctipText('Archive') : ctipText('Inbox')) + '</h4>' + (filtered.map(row => '<article class="portfolio-item"><strong>' + esc(row.peer.name) + '</strong><p class="form-hint">' + esc(row.peer.public_id) + '</p><p>' + messageHtml(row.last_message?.body || ctipText('Conversation started')) + '</p>' + (row.unread ? '<span class="tag">' + (row.unread_count >= 100 ? '99+' : row.unread_count || 1) + ' UNREAD</span>' : '') + '<button class="btn btn-outline" type="button" data-open-chat="' + esc(row.id) + '" data-peer-name="' + esc(row.peer.name) + '" data-peer-id="' + esc(row.peer.public_id) + '">' + ctipText('OPEN CHAT') + '</button>' + preferenceButtons(row, archived) + '</article>').join('') || '<p class="form-hint">' + ctipText('No matching conversations.') + '</p>');
                bindPreferences(list, (path, body) => api(path, 'POST', body),
                    () => token === view && showConversations(archived), status);
                if (more) {
                    const next = document.createElement('button');
                    next.className = 'btn btn-outline';
                    next.textContent = ctipText('Load more conversations');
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
        } catch (error) { list.textContent = error.message || ctipText('Could not load inbox.'); }
    }
    async function showRequests(box, requestId = '') {
        const token = resetChat();
        const list = $('ctip-messages-list'); list.textContent = ctipText('Loading requests…');
        try {
            const rows = await api('/requests?box=' + box + (requestId ? '&request_id=' + encodeURIComponent(requestId) : ''));
            if (view !== token) return;
            list.innerHTML = rows.map(row => '<article class="portfolio-item"><strong>' + esc(row.peer.name) + '</strong><p class="form-hint">' + esc(row.peer.public_id) + '</p><p>' + esc(row.initial_message) + '</p>' +
                (box === 'incoming' ? '<button class="btn btn-fill" data-request-action="accept" data-id="' + esc(row.id) + '" data-peer-name="' + esc(row.peer.name) + '" data-peer-id="' + esc(row.peer.public_id) + '">' + ctipText('ACCEPT') + '</button> <button class="btn btn-outline" data-request-action="decline" data-id="' + esc(row.id) + '">' + ctipText('DECLINE') + '</button> <button class="btn btn-outline" data-safety="block" data-id="' + esc(row.peer.public_id) + '">' + ctipText('BLOCK') + '</button> <button class="btn btn-outline" data-safety="report" data-id="' + esc(row.peer.public_id) + '">' + ctipText('REPORT') + '</button>' :
                '<button class="btn btn-outline" data-request-action="cancel" data-id="' + esc(row.id) + '">' + ctipText('CANCEL') + '</button>') + '</article>').join('') || '<p class="form-hint">' + ctipText('No pending requests.') + '</p>';
            list.querySelectorAll('[data-safety]').forEach(button => button.onclick = async () => {
                button.disabled = true;
                try {
                    if (button.dataset.safety === 'block') {
                        if (!confirm(ctipText('Block this member and hide their requests?'))) return;
                        await api('/blocks/' + encodeURIComponent(button.dataset.id), 'POST', {});
                        await showRequests('incoming');
                        status(ctipText('Member blocked.'));
                    } else {
                        const details = prompt(ctipText('Describe the issue for CTIP Trust & Safety (10–2,000 characters).'));
                        if (!details) return;
                        await api('/reports', 'POST', {public_id:button.dataset.id, details});
                        status(ctipText('Report submitted to CTIP Trust & Safety.'));
                    }
                } catch (error) { status(error.message); }
                finally { button.disabled = false; }
            });
            list.querySelectorAll('[data-request-action]').forEach(button => button.addEventListener('click', async () => {
                button.disabled = true;
                try {
                    const result = await api('/requests/' + encodeURIComponent(button.dataset.id) + '/' + button.dataset.requestAction, 'POST', {});
                    if (result.conversation_id) await showChat(result.conversation_id, button.dataset.peerName || ctipText('Conversation'), button.dataset.peerId || '');
                    else await showRequests(box);
                } catch (error) { button.disabled = false; status(error.message || ctipText('Could not update request.')); }
            }));
        } catch (error) { list.textContent = error.message || ctipText('Could not load requests.'); }
    }
    async function showBlocks() {
        const token = resetChat();
        const list = $('ctip-messages-list'); list.textContent = ctipText('Loading blocked members…');
        try {
            const rows = await api('/blocks');
            if (view !== token) return;
            list.innerHTML = rows.map(row => '<article class="portfolio-item"><strong>' + esc(row.name) + '</strong><p class="form-hint">' + esc(row.public_id) + '</p><button class="btn btn-outline" data-unblock="' + esc(row.public_id) + '">' + ctipText('UNBLOCK') + '</button></article>').join('') || '<p class="form-hint">' + ctipText('You have not blocked anyone.') + '</p>';
            list.querySelectorAll('[data-unblock]').forEach(button => button.addEventListener('click', async () => {
                button.disabled = true;
                try { await api('/blocks/' + encodeURIComponent(button.dataset.unblock), 'DELETE'); await showBlocks(); }
                catch (error) { button.disabled = false; status(error.message || ctipText('Could not unblock member.')); }
            }));
        } catch (error) { list.textContent = error.message || ctipText('Could not load blocked members.'); }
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
            form.reset(); status(ctipText('Message request sent.'));
            await showRequests('outgoing');
        } catch (error) { status(error.message || ctipText('Could not send request.')); }
        finally { button.disabled = false; }
    }
    window.openCtipMessage = async function(publicId) {
        const token = ++view;
        const dest = await api('/target?public_id=' + encodeURIComponent(publicId));
        if (view !== token) return;
        if (dest.action === 'unavailable') throw Error(ctipText('Messaging is unavailable for this member.'));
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
