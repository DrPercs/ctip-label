// Securely link an existing Supabase-authenticated Website account to a Telegram CTIP identity.
const CTIP_ACCOUNT_API = 'https://ctip-bot.onrender.com/api/account';

function setAccountLinkMessage(message) {
    const status = document.getElementById('ctip-link-status');
    if (status) status.textContent = message;
}

async function accountLinkRequest(path, method = 'GET', body = null) {
    const { data: { session }, error } = await _supabase.auth.getSession();
    if (error) throw error;
    if (!session?.access_token) throw new Error('Sign in to your CTIP website account first.');
    const response = await fetch(CTIP_ACCOUNT_API + path, {
        method,
        headers: { Authorization: 'Bearer ' + session.access_token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store'
    });
    let payload = {};
    try { payload = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(payload.message || 'Account linking is temporarily unavailable.');
    return payload;
}

async function loadCtipLinkStatus() {
    const button = document.getElementById('ctip-link-generate');
    const codeArea = document.getElementById('ctip-link-code-area');
    const profileArea = document.getElementById('ctip-link-profile');
    const refreshButton = document.getElementById('ctip-link-refresh');
    const passportPanel = document.getElementById('ctip-passport-edit-panel');
    const portfolioPanel = document.getElementById('ctip-portfolio-panel');
    if (!window.currentUser) {
        setAccountLinkMessage('Sign in to connect your existing Telegram CTIP account.');
        if (button) { button.hidden = false; button.disabled = true; }
        if (codeArea) codeArea.hidden = true;
        if (profileArea) profileArea.hidden = true;
        if (refreshButton) refreshButton.hidden = true;
        if (passportPanel) passportPanel.hidden = true;
        if (portfolioPanel) portfolioPanel.hidden = true;
        return;
    }
    if (button) button.disabled = true;
    try {
        const status = await accountLinkRequest('/link-status');
        if (status.linked) {
            setAccountLinkMessage('Connected to CTIP' + (status.ctip_id ? ' · ' + status.ctip_id : '') + '. Your existing accounts are linked.');
            if (profileArea) {
                const details = [
                    status.ctip_name || 'CTIP Member',
                    status.ctip_roles?.length ? status.ctip_roles.join(' · ') : '',
                    status.member_number ? 'Member #' + status.member_number : '',
                    status.ctip_bio || ''
                ].filter(Boolean);
                profileArea.textContent = details.join('\n');
                profileArea.hidden = false;
            }
            if (button) button.hidden = true;
            if (codeArea) codeArea.hidden = true;
            if (refreshButton) refreshButton.hidden = true;
            if (passportPanel) passportPanel.hidden = !status.ctip_id;
            if (portfolioPanel) portfolioPanel.hidden = !status.ctip_id;
            if (status.ctip_id) {
                const name = document.getElementById('ctip-passport-name');
                const bio = document.getElementById('ctip-passport-bio');
                const show = document.getElementById('ctip-passport-show-telegram');
                if (name) name.value = status.ctip_name || '';
                if (bio) bio.value = status.ctip_bio || '';
                if (show) show.checked = status.show_telegram !== false;
                await loadCtipPortfolio();
            }
        } else {
            setAccountLinkMessage('Your Website account is not connected to Telegram yet. Generate a one-time code to link them.');
            if (profileArea) profileArea.hidden = true;
            if (passportPanel) passportPanel.hidden = true;
            if (portfolioPanel) portfolioPanel.hidden = true;
            if (button) { button.hidden = false; button.disabled = false; }
            if (refreshButton) refreshButton.hidden = false;
        }
    } catch (error) {
        setAccountLinkMessage(error.message || 'Could not check the CTIP account connection.');
        if (profileArea) profileArea.hidden = true;
        if (passportPanel) passportPanel.hidden = true;
        if (portfolioPanel) portfolioPanel.hidden = true;
        if (button) { button.hidden = false; button.disabled = false; }
        if (refreshButton) refreshButton.hidden = false;
    }
}

async function generateCtipLinkCode() {
    const button = document.getElementById('ctip-link-generate');
    const command = document.getElementById('ctip-link-command');
    const codeArea = document.getElementById('ctip-link-code-area');
    if (button) { button.disabled = true; button.textContent = 'GENERATING…'; }
    if (codeArea) codeArea.hidden = true;
    try {
        const result = await accountLinkRequest('/link-code', 'POST');
        if (command) command.textContent = '/link ' + result.code;
        if (codeArea) codeArea.hidden = false;
        const refreshButton = document.getElementById('ctip-link-refresh');
        if (refreshButton) refreshButton.hidden = false;
        setAccountLinkMessage('One-time code generated. It expires in 10 minutes.');
    } catch (error) {
        setAccountLinkMessage(error.message || 'Could not generate a link code.');
    } finally {
        if (button) { button.disabled = false; button.textContent = 'GENERATE NEW CODE'; }
    }
}

function escapePortfolioHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
}

async function loadCtipPortfolio() {
    const panel = document.getElementById('ctip-portfolio-panel');
    const list = document.getElementById('ctip-portfolio-list');
    const status = document.getElementById('ctip-portfolio-status');
    if (!panel || !list) return;
    panel.hidden = false;
    list.textContent = 'Loading portfolio…';
    try {
        const items = await accountLinkRequest('/portfolio');
        list.innerHTML = items.length ? items.map(item => {
            const next = item.visibility === 'public' ? 'private' : 'public';
            return '<article class="portfolio-item" style="border:1px solid #333;padding:14px;margin:12px 0">' +
                '<strong>' + escapePortfolioHtml(item.title) + '</strong>' +
                '<p class="form-hint">' + escapePortfolioHtml(item.item_type.toUpperCase()) + ' · ' + escapePortfolioHtml(item.visibility.toUpperCase()) + '</p>' +
                (item.description ? '<p>' + escapePortfolioHtml(item.description) + '</p>' : '') +
                '<a href="' + escapePortfolioHtml(item.url) + '" target="_blank" rel="noopener noreferrer">OPEN WORK ↗</a>' +
                '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' +
                '<button class="btn btn-outline" type="button" data-portfolio-visibility="' + escapePortfolioHtml(item.id) + '" data-next="' + next + '">' +
                (next === 'private' ? 'MAKE PRIVATE' : 'MAKE PUBLIC') + '</button>' +
                '<button class="btn btn-outline" type="button" data-portfolio-delete="' + escapePortfolioHtml(item.id) + '">REMOVE</button>' +
                '</div></article>';
        }).join('') : '<p class="form-hint">Your portfolio is empty. Add your first work above.</p>';
        const addButton = document.getElementById('ctip-portfolio-add');
        if (addButton) addButton.disabled = items.length >= 50;
        list.querySelectorAll('[data-portfolio-visibility]').forEach(button => {
            button.addEventListener('click', async () => {
                button.disabled = true;
                try {
                    await accountLinkRequest('/portfolio/' + encodeURIComponent(button.dataset.portfolioVisibility), 'PATCH', { visibility: button.dataset.next });
                    await loadCtipPortfolio();
                } catch (error) {
                    button.disabled = false;
                    if (status) status.textContent = error.message || 'Could not update item visibility.';
                }
            });
        });
        list.querySelectorAll('[data-portfolio-delete]').forEach(button => {
            button.addEventListener('click', async () => {
                if (!confirm('Remove this portfolio item?')) return;
                button.disabled = true;
                try {
                    await accountLinkRequest('/portfolio/' + encodeURIComponent(button.dataset.portfolioDelete), 'DELETE');
                    await loadCtipPortfolio();
                } catch (error) {
                    button.disabled = false;
                    if (status) status.textContent = error.message || 'Could not remove portfolio item.';
                }
            });
        });
    } catch (error) {
        list.textContent = error.message || 'Could not load your portfolio.';
    }
}

async function addCtipPortfolioItem(event) {
    event.preventDefault();
    const button = document.getElementById('ctip-portfolio-add');
    const status = document.getElementById('ctip-portfolio-status');
    const payload = {
        title: document.getElementById('ctip-portfolio-title')?.value?.trim() || '',
        item_type: document.getElementById('ctip-portfolio-type')?.value || '',
        url: document.getElementById('ctip-portfolio-url')?.value?.trim() || '',
        description: document.getElementById('ctip-portfolio-description')?.value || ''
    };
    if (button) { button.disabled = true; button.textContent = 'ADDING…'; }
    if (status) status.textContent = '';
    try {
        await accountLinkRequest('/portfolio', 'POST', payload);
        document.getElementById('ctip-portfolio-form')?.reset();
        if (status) status.textContent = 'Portfolio item added.';
        await loadCtipPortfolio();
    } catch (error) {
        if (status) status.textContent = error.message || 'Could not add portfolio item.';
    } finally {
        if (button) { button.disabled = false; button.textContent = 'ADD PORTFOLIO ITEM'; }
    }
}

async function saveCtipPassport() {
    const button = document.getElementById('ctip-passport-save');
    const status = document.getElementById('ctip-passport-save-status');
    const public_name = document.getElementById('ctip-passport-name')?.value?.trim() || '';
    const bio = document.getElementById('ctip-passport-bio')?.value || '';
    const show_telegram = !!document.getElementById('ctip-passport-show-telegram')?.checked;
    if (public_name.length < 2 || public_name.length > 40) {
        if (status) status.textContent = 'Public name must be 2–40 characters.';
        return;
    }
    if (bio.length > 500) {
        if (status) status.textContent = 'Bio must be 500 characters or fewer.';
        return;
    }
    if (button) { button.disabled = true; button.textContent = 'SAVING…'; }
    if (status) status.textContent = '';
    try {
        await accountLinkRequest('/passport', 'POST', { public_name, bio, show_telegram });
        if (status) status.textContent = 'CTIP Passport updated successfully.';
        await loadCtipLinkStatus();
    } catch (error) {
        if (status) status.textContent = error.message || 'Could not update CTIP Passport.';
    } finally {
        if (button) { button.disabled = false; button.textContent = 'SAVE PASSPORT'; }
    }
}

document.getElementById('ctip-portfolio-form')?.addEventListener('submit', addCtipPortfolioItem);

window.loadCtipLinkStatus = loadCtipLinkStatus;
window.generateCtipLinkCode = generateCtipLinkCode;
