// CTIP Messages — website UI.
(() => {
    const $ = id => document.getElementById(id);
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
        '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    })[c]);
    let activeConversation = null;

    async function api(path, method = 'GET', body = null) {
        return accountLinkRequest('/messages' + path, method, body);
    }
    function status(message) { if ($('ctip-messages-status')) $('ctip-messages-status').textContent = message || ''; }
    function showChat(conversationId, peerName) {
        activeConversation = conversationId;
        const chat = $('ctip-messages-chat');
        chat.hidden = false;
        chat.innerHTML = '<h4>' + esc(peerName) + '</h4><div id="ctip-chat-history" class="request-list">Loading…</div><form id="ctip-chat-form" style="display:grid;gap:8px;margin-top:12px"><textarea name="message" rows="3" maxlength="4000" required placeholder="Write a message…"></textarea><button class="btn btn-fill">SEND</button></form>';
        loadChat();
        $('ctip-chat-form').addEventListener('submit', async e => {
            e.preventDefault();
            const form = e.currentTarget, button = form.querySelector('button');
            const message = form.elements.message.value.trim();
            if (!message) return;
            button.disabled = true;
            try { await api('/conversations/' + encodeURIComponent(conversationId) + '/messages', 'POST', {message}); form.reset(); await loadChat(); }
            catch (error) { status(error.message || 'Could not send message.'); }
            finally { button.disabled = false; }
        });
    }
    async function loadChat() {
        if (!activeConversation) return;
        try {
            const rows = await api('/conversations/' + encodeURIComponent(activeConversation) + '/messages');
            const history = $('ctip-chat-history');
            history.innerHTML = rows.map(row => '<article class="portfolio-item"><p>' + esc(row.body) + '</p><small>' + esc(new Date(row.created_at).toLocaleString()) + '</small></article>').join('') || '<p class="form-hint">No messages yet.</p>';
            await api('/conversations/' + encodeURIComponent(activeConversation) + '/read', 'POST', {});
        } catch (error) { status(error.message || 'Could not load messages.'); }
    }
    async function showConversations() {
        activeConversation = null; $('ctip-messages-chat').hidden = true;
        const list = $('ctip-messages-list'); list.textContent = 'Loading inbox…';
        try {
            const rows = await api('/conversations');
            list.innerHTML = rows.map(row => '<article class="portfolio-item"><strong>' + esc(row.peer.name) + '</strong><p class="form-hint">' + esc(row.peer.public_id) + '</p><p>' + esc(row.last_message?.body || 'Conversation started') + '</p><button class="btn btn-outline" type="button" data-open-chat="' + esc(row.id) + '" data-peer-name="' + esc(row.peer.name) + '">OPEN CHAT</button></article>').join('') || '<p class="form-hint">Your inbox is empty.</p>';
            list.querySelectorAll('[data-open-chat]').forEach(button => button.addEventListener('click', () => showChat(button.dataset.openChat, button.dataset.peerName)));
        } catch (error) { list.textContent = error.message || 'Could not load inbox.'; }
    }
    async function showRequests(box) {
        activeConversation = null; $('ctip-messages-chat').hidden = true;
        const list = $('ctip-messages-list'); list.textContent = 'Loading requests…';
        try {
            const rows = await api('/requests?box=' + box);
            list.innerHTML = rows.map(row => '<article class="portfolio-item"><strong>' + esc(row.peer.name) + '</strong><p class="form-hint">' + esc(row.peer.public_id) + '</p><p>' + esc(row.initial_message) + '</p>' +
                (box === 'incoming' ? '<button class="btn btn-fill" data-request-action="accept" data-id="' + esc(row.id) + '">ACCEPT</button> <button class="btn btn-outline" data-request-action="decline" data-id="' + esc(row.id) + '">DECLINE</button>' :
                '<button class="btn btn-outline" data-request-action="cancel" data-id="' + esc(row.id) + '">CANCEL</button>') + '</article>').join('') || '<p class="form-hint">No pending requests.</p>';
            list.querySelectorAll('[data-request-action]').forEach(button => button.addEventListener('click', async () => {
                button.disabled = true;
                try {
                    const result = await api('/requests/' + encodeURIComponent(button.dataset.id) + '/' + button.dataset.requestAction, 'POST', {});
                    if (result.conversation_id) await showChat(result.conversation_id, 'Conversation');
                    else await showRequests(box);
                } catch (error) { button.disabled = false; status(error.message || 'Could not update request.'); }
            }));
        } catch (error) { list.textContent = error.message || 'Could not load requests.'; }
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
    window.loadCtipMessages = async function() {
        const panel = $('ctip-messages-panel');
        if (!panel) return;
        panel.hidden = false;
        if (!panel.dataset.bound) {
            panel.dataset.bound = '1';
            $('ctip-message-request-form').addEventListener('submit', sendRequest);
            $('ctip-messages-inbox').addEventListener('click', showConversations);
            $('ctip-messages-requests').addEventListener('click', () => showRequests('incoming'));
            $('ctip-messages-outgoing').addEventListener('click', () => showRequests('outgoing'));
        }
        await showConversations();
    };
})();
