// Unified CTIP Requests client. All records live in ctip_beat_requests.
const CTIP_REQUESTS_API = 'https://ctip-bot.onrender.com/api/requests';
const CTIP_REQUESTS_ORIGIN = 'https://ctip-bot.onrender.com';
let activeRequestId = null;
let myRequestIds = new Set();

function requestEscape(value) {
    return window.escapeHtml(String(value == null ? '' : value));
}

async function requestsApi(path = '', options = {}) {
    const headers = { ...(options.headers || {}) };
    const { data: { session } } = await _supabase.auth.getSession();
    if (session?.access_token) headers.Authorization = 'Bearer ' + session.access_token;
    if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const response = await fetch(CTIP_REQUESTS_API + path, {
        ...options, headers, cache: 'no-store', credentials: 'omit'
    });
    const raw = await response.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch (_) {}
    if (!response.ok) {
        const message = data?.message || data?.error || raw || ctipText('CTIP Requests is temporarily unavailable.');
        throw new Error(message);
    }
    return data;
}

function requestAuthorLabel(request) {
    const author = request.author || {};
    return (author.name || ctipText('CTIP Member')) + (author.ctip_id ? ' · ' + author.ctip_id : '');
}

function requestCard(request, owner = false) {
    const id = requestEscape(request.id);
    const status = requestEscape((request.status || 'open').toUpperCase());
    const reference = request.reference_url
        ? '<a class="request-reference" href="' + requestEscape(request.reference_url) + '" target="_blank" rel="noopener noreferrer">OPEN REFERENCE ↗</a>'
        : '';
    return '<article class="track-card request-card">' +
        '<div class="request-meta"><small>BY: ' + requestEscape(requestAuthorLabel(request)) +
        '</small><small>' + status + '</small></div>' +
        '<h3>' + requestEscape(request.title) + '</h3>' +
        '<p>' + requestEscape(request.description) + '</p>' +
        '<div class="request-meta"><span>' + requestEscape(request.genre || ctipText('Any genre')) +
        '</span><span>' + requestEscape(request.bpm_range || ctipText('Any BPM')) + '</span></div>' +
        (request.mood ? '<p class="form-hint">' + ctipText('MOOD: ') + requestEscape(request.mood) + '</p>' : '') +
        (request.budget_note ? '<p class="form-hint">' + ctipText('BUDGET: ') + requestEscape(request.budget_note) + '</p>' : '') +
        reference +
        '<div class="track-actions"><button class="btn btn-outline" type="button" data-request-open="' + id + '">' + ctipText('OPEN REQUEST') + '</button>' +
        (owner && request.status === 'open'
            ? '<button class="btn btn-outline" type="button" data-request-close="' + id + '">' + ctipText('CLOSE') + '</button>' : '') +
        '</div></article>';
}

async function fetchRequests() {
    const container = document.getElementById('requests-container');
    const mineContainer = document.getElementById('my-requests-container');
    if (!container) return;
    container.innerHTML = '<p class="empty-state">' + ctipText('LOADING CTIP REQUESTS…') + '</p>';
    if (mineContainer) mineContainer.innerHTML = '<p class="empty-state">' + ctipText('LOADING YOUR REQUESTS…') + '</p>';
    const status = document.getElementById('requests-status-filter')?.value || 'open';
    try {
        const [requests, mineResult] = await Promise.all([
            requestsApi('?status=' + encodeURIComponent(status)),
            _supabase.auth.getSession().then(({ data: { session } }) =>
                session
                    ? requestsApi('/mine').then(data => ({ data: data || [], error: null }))
                        .catch(error => ({ data: [], error }))
                    : ({ data: [], error: null, guest: true }))
        ]);
        const mine = mineResult.data;
        myRequestIds = new Set((mine || []).map(item => item.id));
        const esc = requestEscape;
        container.innerHTML = requests?.length
            ? requests.map(item => requestCard(item, myRequestIds.has(item.id))).join('')
            : '<p class="empty-state">' + (ctipRu ? 'Заявок пока нет.' : 'No requests yet.') + '</p>';
        if (mineContainer) {
            mineContainer.innerHTML = mineResult.guest ? '<p class="empty-state">' + ctipText('Sign in to manage your requests.') + '</p>' : mineResult.error
                ? '<p class="empty-state">' + (ctipRu ? 'Не удалось загрузить ваши заявки: ' : 'Could not load your requests: ') + requestEscape(mineResult.error.message) + '</p>'
                : mine?.length
                    ? mine.map(item => requestCard(item, true)).join('')
                    : '<p class="empty-state">' + ctipText('YOU HAVEN’T CREATED ANY REQUESTS YET.') + '</p>';
        }
        bindRequestCards(container);
        if (mineContainer) bindRequestCards(mineContainer);
    } catch (error) {
        console.error('CTIP Requests load failed:', error);
        container.innerHTML = '<p class="empty-state">' + requestEscape(error.message) + '</p>';
        if (mineContainer) mineContainer.innerHTML = '<p class="empty-state">Sign in and link your CTIP account to manage requests.</p>';
    }
}

function bindRequestCards(container) {
    container.querySelectorAll('[data-request-open]').forEach(button =>
        button.addEventListener('click', () => openRequestDetails(button.dataset.requestOpen)));
    container.querySelectorAll('[data-request-close]').forEach(button =>
        button.addEventListener('click', () => closeCtipRequest(button.dataset.requestClose)));
}

async function createRequest() {
    const form = document.getElementById('create-request-form');
    if (!form || !form.reportValidity()) return;
    const button = form.querySelector('button[type="submit"]');
    const payload = Object.fromEntries(new FormData(form).entries());
    if (button) { button.disabled = true; button.textContent = ctipText('PUBLISHING…'); }
    try {
        await requestsApi('', { method: 'POST', body: JSON.stringify(payload) });
        form.reset();
        alert(ctipText('Your CTIP Request is now live.'));
        await fetchRequests();
    } catch (error) {
        alert(error.message);
    } finally {
        if (button) { button.disabled = false; button.textContent = ctipText('PUBLISH REQUEST'); }
    }
}

async function openRequestDetails(requestId) {
    activeRequestId = requestId;
    const page = document.getElementById('request-detail');
    const title = document.getElementById('request-title-detail');
    const info = document.getElementById('request-detail-info');
    const submissions = document.getElementById('submissions-list');
    const actions = document.getElementById('request-detail-actions');
    if (!page || !title || !submissions) return;
    showPage('request-detail');
    title.textContent = ctipText('LOADING REQUEST…');
    info.textContent = '';
    actions.innerHTML = '';
    submissions.innerHTML = '<p class="empty-state">' + ctipText('LOADING…') + '</p>';
    try {
        const request = await requestsApi('/' + encodeURIComponent(requestId));
        title.textContent = request.title;
        info.innerHTML = '<p>' + requestEscape(request.description) + '</p>' +
            '<div class="request-meta"><span>BY ' + requestEscape(requestAuthorLabel(request)) +
            '</span><span>' + requestEscape(request.genre || ctipText('Any genre')) +
            ' · ' + requestEscape(request.bpm_range || ctipText('Any BPM')) + '</span></div>' +
            (request.mood ? '<p>' + ctipText('MOOD: ') + requestEscape(request.mood) + '</p>' : '') +
            (request.budget_note ? '<p>' + ctipText('BUDGET: ') + requestEscape(request.budget_note) + '</p>' : '') +
            (request.reference_url ? '<a class="request-reference" href="' + requestEscape(request.reference_url) +
            '" target="_blank" rel="noopener noreferrer">OPEN REFERENCE ↗</a>' : '');
        if (myRequestIds.has(request.id)) {
            actions.innerHTML = request.status === 'open'
                ? '<button class="btn btn-outline" id="request-detail-close" type="button">' + ctipText('CLOSE REQUEST') + '</button>' : '';
            document.getElementById('request-detail-close')?.addEventListener('click', () => closeCtipRequest(request.id));
            const rows = await requestsApi('/' + encodeURIComponent(request.id) + '/submissions');
            submissions.innerHTML = rows.length ? rows.map(row => {
                const preview = row.beat?.preview_path
                    ? '<audio controls preload="none" src="' + requestEscape(CTIP_REQUESTS_ORIGIN + row.beat.preview_path) + '"></audio>'
                    : '';
                return '<article class="track-card"><small>BEAT BY: ' + requestEscape(row.beatmaker?.name || ctipText('CTIP Beatmaker')) +
                    '</small><h3>' + requestEscape(row.beat?.title || ctipText('Untitled')) + '</h3>' +
                    '<p class="form-hint">' + requestEscape(row.beat?.genre || '') +
                    (row.beat?.bpm ? ' · ' + requestEscape(row.beat.bpm) + ' BPM' : '') + '</p>' +
                    (row.message ? '<p>' + requestEscape(row.message) + '</p>' : '') + preview + '</article>';
            }).join('') : '<p class="empty-state">' + ctipText('NO BEATS SUBMITTED YET.') + '</p>';
        } else if (request.status === 'open') {
            actions.innerHTML = '<button class="btn btn-fill" id="request-submit-open" type="button">' + ctipText('SUBMIT A CTIP STORE BEAT') + '</button>';
            document.getElementById('request-submit-open')?.addEventListener('click', () => openRequestSubmit(request.id));
            submissions.innerHTML = '<p class="empty-state">Submissions are visible only to the request owner.</p>';
        } else {
            submissions.innerHTML = '<p class="empty-state">' + ctipText('THIS REQUEST IS CLOSED.') + '</p>';
        }
    } catch (error) {
        title.textContent = ctipText('REQUEST UNAVAILABLE');
        submissions.innerHTML = '<p class="empty-state">' + requestEscape(error.message) + '</p>';
    }
}

async function openRequestSubmit(requestId) {
    const modal = document.getElementById('request-submit-modal');
    const select = document.getElementById('request-beat-select');
    const message = document.getElementById('request-submit-message');
    const status = document.getElementById('request-submit-status');
    if (!modal || !select) return;
    status.textContent = ctipText('Loading your available CTIP Store beats…');
    select.innerHTML = '';
    message.value = '';
    modal.style.display = 'flex';
    try {
        const beats = await requestsApi('/my-beats');
        select.innerHTML = beats.map(beat =>
            '<option value="' + requestEscape(beat.id) + '">' +
            requestEscape(beat.title) + ' · ' + requestEscape(beat.genre || ctipText('Various')) +
            (beat.bpm ? ' · ' + requestEscape(beat.bpm) + ' BPM' : '') + '</option>'
        ).join('');
        status.textContent = beats.length
            ? ctipText('Choose one of your published, available beats.')
            : ctipText('No available beats. Publish a beat in CTIP Store first.');
        select.disabled = !beats.length;
        document.getElementById('request-submit-confirm').disabled = !beats.length;
        document.getElementById('request-submit-confirm').onclick = () => submitRequestBeat(requestId);
    } catch (error) {
        status.textContent = error.message;
        select.disabled = true;
        document.getElementById('request-submit-confirm').disabled = true;
    }
}

async function submitRequestBeat(requestId) {
    const button = document.getElementById('request-submit-confirm');
    const beatId = document.getElementById('request-beat-select')?.value;
    const message = document.getElementById('request-submit-message')?.value?.trim() || '';
    if (!beatId) return;
    button.disabled = true;
    button.textContent = ctipText('SUBMITTING…');
    try {
        await requestsApi('/' + encodeURIComponent(requestId) + '/submissions', {
            method: 'POST', body: JSON.stringify({ beat_id: beatId, message })
        });
        closeRequestSubmit();
        alert(ctipText('Beat submitted successfully.'));
        await openRequestDetails(requestId);
    } catch (error) {
        alert(error.message);
    } finally {
        button.disabled = false;
        button.textContent = ctipText('SUBMIT BEAT');
    }
}

function closeRequestSubmit() {
    const modal = document.getElementById('request-submit-modal');
    if (modal) modal.style.display = 'none';
}

async function closeCtipRequest(requestId) {
    if (!confirm(ctipText('Close this request? New submissions will no longer be accepted.'))) return;
    try {
        await requestsApi('/' + encodeURIComponent(requestId) + '/close', { method: 'POST' });
        await fetchRequests();
        if (document.getElementById('request-detail')?.classList.contains('active')) {
            await openRequestDetails(requestId);
        }
    } catch (error) {
        alert(error.message);
    }
}

window.fetchRequests = fetchRequests;
window.createRequest = createRequest;
window.openRequestDetails = openRequestDetails;
window.closeRequestSubmit = closeRequestSubmit;

document.getElementById('create-request-form')?.addEventListener('submit', event => {
    event.preventDefault();
    createRequest();
});
document.getElementById('requests-status-filter')?.addEventListener('change', fetchRequests);
