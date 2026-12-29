// Securely link an existing Supabase-authenticated Website account to a Telegram CTIP identity.
const CTIP_ACCOUNT_API = 'https://ctip-bot.onrender.com/api/account';
const CTIP_TAXONOMY_API = 'https://ctip-bot.onrender.com/api/ctip/taxonomy';

function setAccountLinkMessage(message) {
    const status = document.getElementById('ctip-link-status');
    if (status) status.textContent = message;
}

async function accountLinkRequest(path, method = 'GET', body = null) {
    const { data: { session }, error } = await _supabase.auth.getSession();
    if (error) throw error;
    if (!session?.access_token) throw new Error(ctipText('Sign in to your CTIP website account first.'));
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

async function renderCtipRoleEditor(status) {
    const panel = document.getElementById('ctip-role-edit-panel');
    const options = document.getElementById('ctip-role-options');
    if (!panel || !options) return;
    const saveButton = document.getElementById('ctip-roles-save');
    if (saveButton) saveButton.disabled = false;
    panel.hidden = !status.ctip_id;
    if (!status.ctip_id) return;
    try {
        const response = await fetch(CTIP_TAXONOMY_API, { cache: 'no-store' });
        if (!response.ok) throw new Error('Role catalogue is unavailable.');
        const taxonomy = await response.json();
        const selected = new Set(status.ctip_role_keys || []);
        options.replaceChildren();
        (taxonomy.roles || []).forEach(role => {
            if (!role || typeof role.key !== 'string' || typeof role.label !== 'string') return;
            const label = document.createElement('label');
            label.style.cssText = 'display:flex;align-items:center;gap:9px';
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.value = role.key;
            input.checked = selected.has(role.key);
            input.disabled = role.key === 'beatmaker';
            label.append(input, document.createTextNode(role.key === 'beatmaker' ? role.label + ' — application only' : role.label));
            options.appendChild(label);
        });
    } catch (error) {
        options.textContent = error.message || 'Could not load available roles.';
        if (saveButton) saveButton.disabled = true;
    }
}

async function saveCtipRoles() {
    const button = document.getElementById('ctip-roles-save');
    const status = document.getElementById('ctip-roles-save-status');
    const options = document.getElementById('ctip-role-options');
    if (!button || !options) return;
    const roles = [...options.querySelectorAll('input[type="checkbox"]:checked')].map(input => input.value);
    button.disabled = true;
    button.textContent = ctipText('SAVING…');
    try {
        await accountLinkRequest('/roles', 'POST', { roles });
        if (status) status.textContent = 'Professional roles updated.';
        await loadCtipLinkStatus();
    } catch (error) {
        if (status) status.textContent = error.message || 'Could not update professional roles.';
    } finally {
        button.disabled = false;
        button.textContent = ctipText('SAVE ROLES');
    }
}


async function renderCtipSpecializationEditor(status) {
    const panel = document.getElementById('ctip-specialization-panel');
    const specs = document.getElementById('ctip-specialization-options');
    const genres = document.getElementById('ctip-genre-options');
    const note = document.getElementById('ctip-specializations-status');
    const editor = document.getElementById('ctip-specialization-editor');
    const editButton = document.getElementById('ctip-specializations-edit');
    if (!panel || !specs || !genres) return;
    if (editor) editor.hidden = false;
    if (editButton) { editButton.hidden = true; editButton.onclick = () => { if (editor) editor.hidden = false; editButton.hidden = true; }; }
    panel.hidden = !status.ctip_id;
    if (!status.ctip_id) return;
    try {
        const data = await accountLinkRequest('/specializations');
        const names = {artist:ctipText('Artist'),beatmaker:ctipText('Beatmaker'),engineer:ctipText('Engineer'),producer:ctipText('Producer'),
            songwriter_composer:ctipText('Songwriter / Composer'),visual_creator:ctipText('Visual Creator'),
            music_industry_professional:ctipText('Music Industry Professional')};
        const groups = {};
        (data.specializations || []).forEach(x => (groups[x.role_key] ||= []).push(x));
        specs.innerHTML = (status.ctip_role_keys || []).map(role => {
            const rows = groups[role] || [];
            return '<section style="margin:18px 0"><h4>' + escapePortfolioHtml(names[role] || role) +
                '</h4><div style="display:grid;gap:8px">' + rows.map(x =>
                '<label style="display:flex;align-items:center;gap:9px"><input type="checkbox" data-spec-key="' +
                escapePortfolioHtml(x.key) + '" ' + (x.selected ? 'checked' : '') + '>' +
                escapePortfolioHtml(x.label) + ' · ' + escapePortfolioHtml((x.status || 'unverified').toUpperCase()) +
                (x.rejection_reason ? ' — ' + escapePortfolioHtml(x.rejection_reason) : '') + '</label>'
            ).join('') + '</div><button class="btn btn-outline" type="button" data-add-spec="' + role +
                '">+ ADD SPECIALIZATION</button><form data-suggestion="' + role +
                '" hidden style="display:grid;gap:8px;margin-top:8px"><input name="label" minlength="2" maxlength="80" required placeholder="Specialization name">' +
                '<textarea name="description" maxlength="300" rows="2" placeholder="Description (optional)"></textarea>' +
                '<button class="btn btn-fill" type="submit">SUBMIT FOR REVIEW</button></form></section>';
        }).join('') || '<p class="form-hint">Select a professional role first to unlock its specializations.</p>';
        const selected = new Set(data.selected_genre_ids || []);
        const genreGroups = {};
        (data.genres || []).forEach(x => (genreGroups[x.group_name] ||= []).push(x));
        genres.innerHTML = Object.entries(genreGroups).map(([group, rows]) =>
            '<section style="margin:16px 0"><h4>' + escapePortfolioHtml(group) +
            '</h4><div style="display:grid;gap:8px">' + rows.map(x =>
                '<label style="display:flex;align-items:center;gap:9px"><input type="checkbox" data-genre-key="' +
                escapePortfolioHtml(x.key) + '" ' + (selected.has(x.id) ? 'checked' : '') + '>' +
                escapePortfolioHtml(x.label) + '</label>'
            ).join('') + '</div></section>'
        ).join('');
        specs.querySelectorAll('[data-add-spec]').forEach(button => button.onclick = () => {
            const form = specs.querySelector('[data-suggestion="' + button.dataset.addSpec + '"]');
            if (form) form.hidden = !form.hidden;
        });
        specs.querySelectorAll('[data-suggestion]').forEach(form => form.onsubmit = async event => {
            event.preventDefault();
            const button = form.querySelector('button');
            button.disabled = true;
            try {
                await accountLinkRequest('/specialization-suggestions', 'POST', {
                    role_key: form.dataset.suggestion,
                    label: form.elements.label.value.trim(),
                    description: form.elements.description.value.trim()
                });
                form.reset(); form.hidden = true;
                if (note) note.textContent = 'Suggestion submitted for Admin review.';
            } catch (error) { if (note) note.textContent = error.message; }
            finally { button.disabled = false; }
        });
        const save = document.getElementById('ctip-specializations-save');
        if (save) save.onclick = async () => {
            save.disabled = true;
            try {
                await accountLinkRequest('/specializations', 'POST', {
                    specialization_keys: [...specs.querySelectorAll('[data-spec-key]:checked')].map(x => x.dataset.specKey),
                    genre_keys: [...genres.querySelectorAll('[data-genre-key]:checked')].map(x => x.dataset.genreKey)
                });
                if (note) note.textContent = 'Specializations and genres saved.';
                if (editor) editor.hidden = true;
                if (editButton) editButton.hidden = false;
            } catch (error) { if (note) note.textContent = error.message; }
            finally { save.disabled = false; }
        };
        const admin = document.getElementById('ctip-specialization-admin');
        if (admin) {
            admin.hidden = status.is_admin !== true;
            if (status.is_admin) await renderCtipSpecializationAdmin();
        }
    } catch (error) { specs.textContent = error.message || 'Could not load specializations.'; }
}

async function renderCtipSpecializationAdmin() {
    const root = document.getElementById('ctip-specialization-review-list');
    const note = document.getElementById('ctip-specializations-status');
    if (!root) return;
    try {
        const queue = await accountLinkRequest('/admin/specializations');
        const cards = (queue.specializations || []).map(x =>
            '<article style="border:1px solid #333;padding:12px;margin:10px 0"><strong>' +
            escapePortfolioHtml(x.member?.public_name || x.member?.public_id || 'Member') +
            '</strong><p>' + escapePortfolioHtml(x.specialization?.label || '') + ' · ' +
            escapePortfolioHtml(x.status) + '</p><button class="btn btn-fill" data-spec-review="' + x.id +
            '" data-action="verify">VERIFY</button> <button class="btn btn-outline" data-spec-review="' + x.id +
            '" data-action="reject">REJECT</button></article>'
        ).join('');
        const suggestions = (queue.suggestions || []).map(x =>
            '<article style="border:1px solid #333;padding:12px;margin:10px 0"><strong>' +
            escapePortfolioHtml(x.label) + '</strong><p>' + escapePortfolioHtml(x.role_key) + ' · ' +
            escapePortfolioHtml(x.member?.public_name || x.member?.public_id || 'Member') + '</p>' +
            '<p>' + escapePortfolioHtml(x.description || '') + '</p><button class="btn btn-fill" data-suggestion-review="' +
            x.id + '" data-action="approve_suggestion">APPROVE</button> <button class="btn btn-outline" data-suggestion-review="' +
            x.id + '" data-action="reject_suggestion">REJECT</button></article>'
        ).join('');
        root.innerHTML = '<h4>Member selections</h4>' + (cards || '<p class="form-hint">No pending specialization reviews.</p>') +
            '<h4>New suggestions</h4>' + (suggestions || '<p class="form-hint">No new suggestions.</p>');
        root.querySelectorAll('[data-spec-review]').forEach(button => button.onclick = async () => {
            button.disabled = true;
            try {
                await accountLinkRequest('/admin/specializations', 'POST', {
                    action: button.dataset.action, selection_id: button.dataset.specReview
                });
                await renderCtipSpecializationAdmin();
            } catch (error) { if (note) note.textContent = error.message; button.disabled = false; }
        });
        root.querySelectorAll('[data-suggestion-review]').forEach(button => button.onclick = async () => {
            button.disabled = true;
            try {
                await accountLinkRequest('/admin/specializations', 'POST', {
                    action: button.dataset.action, suggestion_id: button.dataset.suggestionReview
                });
                await renderCtipSpecializationAdmin();
            } catch (error) { if (note) note.textContent = error.message; button.disabled = false; }
        });
    } catch (error) { root.textContent = error.message || 'Could not load Admin review queue.'; }
}


async function loadCtipLinkStatus() {
    const button = document.getElementById('ctip-link-generate');
    const codeArea = document.getElementById('ctip-link-code-area');
    const profileArea = document.getElementById('ctip-link-profile');
    const refreshButton = document.getElementById('ctip-link-refresh');
    const passportPanel = document.getElementById('ctip-passport-edit-panel');
    const rolePanel = document.getElementById('ctip-role-edit-panel');
    const specializationPanel = document.getElementById('ctip-specialization-panel');
    const portfolioPanel = document.getElementById('ctip-portfolio-panel');
    const collaborationsPanel = document.getElementById('ctip-collaborations-panel');
    const messagesPanel = document.getElementById('ctip-messages-panel');
    if (!window.currentUser) {
        setAccountLinkMessage(ctipText('Sign in to connect your existing Telegram CTIP account.'));
        if (button) { button.hidden = false; button.disabled = true; }
        if (codeArea) codeArea.hidden = true;
        if (profileArea) profileArea.hidden = true;
        if (refreshButton) refreshButton.hidden = true;
        if (passportPanel) passportPanel.hidden = true;
        if (rolePanel) rolePanel.hidden = true;
        if (specializationPanel) specializationPanel.hidden = true;
        if (portfolioPanel) portfolioPanel.hidden = true;
        if (collaborationsPanel) collaborationsPanel.hidden = true;
        if (messagesPanel) messagesPanel.hidden = true;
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
            if (rolePanel) rolePanel.hidden = !status.ctip_id;
            if (specializationPanel) specializationPanel.hidden = !status.ctip_id;
            if (portfolioPanel) portfolioPanel.hidden = !status.ctip_id;
            if (collaborationsPanel) collaborationsPanel.hidden = !status.ctip_id;
            if (messagesPanel) messagesPanel.hidden = !status.ctip_id;
            if (status.ctip_id) {
                await renderCtipRoleEditor(status);
                await renderCtipSpecializationEditor(status);
                if (window.loadCtipMessages) await window.loadCtipMessages();
                const name = document.getElementById('ctip-passport-name');
                const bio = document.getElementById('ctip-passport-bio');
                const show = document.getElementById('ctip-passport-show-telegram');
                const allowMessages = document.getElementById('ctip-passport-allow-messages');
                if (name) name.value = status.ctip_name || '';
                if (bio) bio.value = status.ctip_bio || '';
                if (show) show.checked = status.show_telegram !== false;
                if (allowMessages) allowMessages.checked = status.allow_message_requests === true;
                await loadCtipPortfolio();
                await loadCtipCollaborations();
            }
        } else {
            setAccountLinkMessage(ctipText('Your Website account is not connected to Telegram yet. Generate a one-time code to link them.'));
            if (profileArea) profileArea.hidden = true;
            if (passportPanel) passportPanel.hidden = true;
            if (rolePanel) rolePanel.hidden = true;
            if (specializationPanel) specializationPanel.hidden = true;
            if (portfolioPanel) portfolioPanel.hidden = true;
            if (collaborationsPanel) collaborationsPanel.hidden = true;
            if (messagesPanel) messagesPanel.hidden = true;
            if (button) { button.hidden = false; button.disabled = false; }
            if (refreshButton) refreshButton.hidden = false;
        }
    } catch (error) {
        setAccountLinkMessage(error.message || ctipText('Could not check the CTIP account connection.'));
        if (profileArea) profileArea.hidden = true;
        if (passportPanel) passportPanel.hidden = true;
        if (rolePanel) rolePanel.hidden = true;
        if (portfolioPanel) portfolioPanel.hidden = true;
        if (collaborationsPanel) collaborationsPanel.hidden = true;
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
        setAccountLinkMessage(ctipText('One-time code generated. It expires in 10 minutes.'));
    } catch (error) {
        setAccountLinkMessage(error.message || ctipText('Could not generate a link code.'));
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

async function loadCtipCollaborations() {
    const panel = document.getElementById('ctip-collaborations-panel');
    const list = document.getElementById('ctip-collaboration-list');
    const status = document.getElementById('ctip-collaboration-status');
    if (!panel || !list) return;
    panel.hidden = false;
    list.textContent = 'Loading collaborations…';
    try {
        const rows = await accountLinkRequest('/collaborations');
        list.innerHTML = rows.length ? rows.map(item => {
            let actionButtons = '';
            if (item.can_respond) {
                actionButtons = '<button class="btn btn-fill" type="button" data-collab-action="' + escapePortfolioHtml(item.id) + '" data-action="confirm">CONFIRM</button>' +
                    '<button class="btn btn-outline" type="button" data-collab-action="' + escapePortfolioHtml(item.id) + '" data-action="decline">DECLINE</button>';
            } else if (item.can_cancel) {
                actionButtons = '<button class="btn btn-outline" type="button" data-collab-action="' + escapePortfolioHtml(item.id) + '" data-action="cancel">CANCEL INVITATION</button>';
            }
            return '<article class="portfolio-item" style="border:1px solid #333;padding:14px;margin:12px 0">' +
                '<strong>' + escapePortfolioHtml(item.title) + '</strong>' +
                '<p class="form-hint">' + escapePortfolioHtml(item.status.toUpperCase()) + ' · ' +
                (item.is_creator ? 'WITH ' : 'FROM ') + escapePortfolioHtml(item.other_member?.name || 'CTIP Member') +
                (item.other_member?.public_id ? ' · ' + escapePortfolioHtml(item.other_member.public_id) : '') + '</p>' +
                (item.description ? '<p>' + escapePortfolioHtml(item.description) + '</p>' : '') +
                (item.project_url ? '<a href="' + escapePortfolioHtml(item.project_url) + '" target="_blank" rel="noopener noreferrer">OPEN PROJECT ↗</a>' : '') +
                '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' + actionButtons + '</div></article>';
        }).join('') : '<p class="form-hint">No collaboration invitations or projects yet.</p>';
        list.querySelectorAll('[data-collab-action]').forEach(button => {
            button.addEventListener('click', async () => {
                const action = button.dataset.action;
                if (action === 'cancel' && !confirm('Cancel this collaboration invitation?')) return;
                button.disabled = true;
                try {
                    await accountLinkRequest('/collaborations/' + encodeURIComponent(button.dataset.collabAction) + '/' + action, 'POST');
                    await loadCtipCollaborations();
                } catch (error) {
                    button.disabled = false;
                    if (status) status.textContent = error.message || 'Could not update collaboration.';
                }
            });
        });
    } catch (error) {
        list.textContent = error.message || 'Could not load collaborations.';
    }
}

async function addCtipCollaboration(event) {
    event.preventDefault();
    const button = document.getElementById('ctip-collaboration-send');
    const status = document.getElementById('ctip-collaboration-status');
    const payload = {
        partner_ctip_id: document.getElementById('ctip-collaboration-partner')?.value?.trim() || '',
        title: document.getElementById('ctip-collaboration-title')?.value?.trim() || '',
        description: document.getElementById('ctip-collaboration-description')?.value || '',
        project_url: document.getElementById('ctip-collaboration-url')?.value?.trim() || ''
    };
    if (button) { button.disabled = true; button.textContent = 'SENDING…'; }
    if (status) status.textContent = '';
    try {
        await accountLinkRequest('/collaborations', 'POST', payload);
        document.getElementById('ctip-collaboration-form')?.reset();
        if (status) status.textContent = 'Collaboration invitation sent.';
        await loadCtipCollaborations();
    } catch (error) {
        if (status) status.textContent = error.message || 'Could not send invitation.';
    } finally {
        if (button) { button.disabled = false; button.textContent = ctipText('SEND INVITATION'); }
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
        if (button) { button.disabled = false; button.textContent = ctipText('ADD PORTFOLIO ITEM'); }
    }
}

async function saveCtipPassport() {
    const button = document.getElementById('ctip-passport-save');
    const status = document.getElementById('ctip-passport-save-status');
    const public_name = document.getElementById('ctip-passport-name')?.value?.trim() || '';
    const bio = document.getElementById('ctip-passport-bio')?.value || '';
    const show_telegram = !!document.getElementById('ctip-passport-show-telegram')?.checked;
    const allow_message_requests = !!document.getElementById('ctip-passport-allow-messages')?.checked;
    if (public_name.length < 2 || public_name.length > 40) {
        if (status) status.textContent = 'Public name must be 2–40 characters.';
        return;
    }
    if (bio.length > 500) {
        if (status) status.textContent = 'Bio must be 500 characters or fewer.';
        return;
    }
    if (button) { button.disabled = true; button.textContent = ctipText('SAVING…'); }
    if (status) status.textContent = '';
    try {
        await accountLinkRequest('/passport', 'POST', { public_name, bio, show_telegram, allow_message_requests });
        if (status) status.textContent = 'CTIP Passport updated successfully.';
        await loadCtipLinkStatus();
    } catch (error) {
        if (status) status.textContent = error.message || 'Could not update CTIP Passport.';
    } finally {
        if (button) { button.disabled = false; button.textContent = ctipText('SAVE PASSPORT'); }
    }
}

document.getElementById('ctip-portfolio-form')?.addEventListener('submit', addCtipPortfolioItem);
document.getElementById('ctip-collaboration-form')?.addEventListener('submit', addCtipCollaboration);

document.getElementById('ctip-roles-save')?.addEventListener('click', saveCtipRoles);
window.loadCtipLinkStatus = loadCtipLinkStatus;
window.generateCtipLinkCode = generateCtipLinkCode;
