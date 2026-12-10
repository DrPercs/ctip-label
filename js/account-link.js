// Securely link an existing Supabase-authenticated Website account to a Telegram CTIP identity.
const CTIP_ACCOUNT_API = 'https://ctip-bot.onrender.com/api/account';

function setAccountLinkMessage(message) {
    const status = document.getElementById('ctip-link-status');
    if (status) status.textContent = message;
}

async function accountLinkRequest(path, method = 'GET') {
    const { data: { session }, error } = await _supabase.auth.getSession();
    if (error) throw error;
    if (!session?.access_token) throw new Error('Sign in to your CTIP website account first.');
    const response = await fetch(CTIP_ACCOUNT_API + path, {
        method,
        headers: { Authorization: 'Bearer ' + session.access_token },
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
    if (!window.currentUser) {
        setAccountLinkMessage('Sign in to connect your existing Telegram CTIP account.');
        if (button) { button.hidden = false; button.disabled = true; }
        if (codeArea) codeArea.hidden = true;
        if (profileArea) profileArea.hidden = true;
        if (refreshButton) refreshButton.hidden = true;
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
        } else {
            setAccountLinkMessage('Your Website account is not connected to Telegram yet. Generate a one-time code to link them.');
            if (profileArea) profileArea.hidden = true;
            if (button) { button.hidden = false; button.disabled = false; }
            if (refreshButton) refreshButton.hidden = false;
        }
    } catch (error) {
        setAccountLinkMessage(error.message || 'Could not check the CTIP account connection.');
        if (profileArea) profileArea.hidden = true;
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

window.loadCtipLinkStatus = loadCtipLinkStatus;
window.generateCtipLinkCode = generateCtipLinkCode;
