if (!window.currentUserId) window.currentUserId = null;
if (!window.userRole) window.userRole = 'guest';
let currentRequestId = null;
function hasRole(role) {
    const roles = Array.isArray(window.userRoles) ? window.userRoles : [window.userRole];
    return roles.includes(role) || roles.includes('admin');
}
async function fetchRequests() {
    const container = document.getElementById('requests-container');
    if (!container) return;
    container.innerHTML = '<p class="empty-state">LOADING REQUESTS...</p>';
    const { data: requests, error } = await _supabase.from('requests').select('*, profiles(username)').order('created_at', { ascending: false });
    if (error) { console.error('Could not load requests:', error); container.innerHTML = '<p class="empty-state">Could not load requests.</p>'; return; }
    if (!requests?.length) { container.innerHTML = '<p class="empty-state">ПОКА НЕТ АКТИВНЫХ РЕФОВ.</p>'; return; }
    const esc = window.escapeHtml;
    container.innerHTML = requests.map(req => {
        const isMyRef = req.user_id === window.currentUserId;
        const showListenBtn = hasRole('admin') || isMyRef;
        const showDropBtn = (hasRole('admin') || hasRole('beatmaker')) && !isMyRef;
        return `<article class="track-card request-card"><div class="request-meta"><small>REQ BY: ${esc(req.profiles?.username || 'ANON')}</small><small>${esc(req.bpm || '?')} BPM | ${esc(req.style || 'ANY')}</small></div><h3>${esc(req.title || 'UNTITLED')}</h3><p>${esc(req.description || '')}</p><div class="track-actions">${showListenBtn ? `<button class="btn btn-outline" onclick="openRequestDetails('${esc(req.id)}')">СЛУШАТЬ ОТКЛИКИ</button>` : ''}${showDropBtn ? `<button class="btn btn-fill" onclick="prepareUpload('${esc(req.id)}')">DROP BEAT</button>` : ''}</div></article>`;
    }).join('');
}
async function createRequest() {
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) return alert('Войди в аккаунт!');
    if (!hasRole('artist')) return alert('Создавать рефы могут только артисты и администраторы.');
    const title = document.getElementById('req-title')?.value?.trim();
    const bpmValue = document.getElementById('req-bpm')?.value;
    const style = document.getElementById('req-style')?.value?.trim();
    const desc = document.getElementById('req-desc')?.value?.trim();
    const bpm = bpmValue ? Number.parseInt(bpmValue, 10) : null;
    if (!title) return alert('Введите название рефа!');
    if (bpmValue && (!Number.isInteger(bpm) || bpm < 1 || bpm > 400)) return alert('Проверь BPM.');
    try {
        const { error } = await _supabase.from('requests').insert([{ user_id: user.id, title, bpm, style: style || null, description: desc || null }]);
        if (error) throw error;
        ['req-title','req-bpm','req-style','req-desc'].forEach(id => { const field = document.getElementById(id); if (field) field.value = ''; });
        alert('Реф успешно создан!'); await fetchRequests();
    } catch (err) { console.error(err); alert('Ошибка: ' + err.message); }
}
async function openRequestDetails(reqId) {
    currentRequestId = reqId; showPage('request-detail');
    const container = document.getElementById('submissions-list');
    if (!container) return;
    container.innerHTML = '<p>LOADING BEATS...</p>';
    const { data: subs, error } = await _supabase.from('request_submissions').select('*, profiles(username)').eq('request_id', reqId);
    if (error) { console.error(error); container.textContent = 'Не удалось загрузить отклики.'; return; }
    const esc = window.escapeHtml;
    container.innerHTML = (subs || []).map(sub => {
        const audioUrl = window.safeMediaUrl(sub.track_url);
        return `<article class="track-card"><small>BEAT BY: ${esc(sub.profiles?.username || 'ANON')}</small>${audioUrl ? `<audio src="${esc(audioUrl)}" controls preload="none"></audio>` : '<p>Audio unavailable.</p>'}</article>`;
    }).join('') || '<p>Пока никто не откликнулся. Будь первым!</p>';
}
async function submitBeat() {
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) return alert('Войди в аккаунт!');
    if (!hasRole('beatmaker')) return alert('Отправлять биты могут только битмейкеры и администраторы.');
    const fileInput = document.getElementById('sub-file');
    const file = fileInput?.files?.[0];
    if (!file || !currentRequestId) return alert('Выбери аудиофайл!');
    if (!file.type.startsWith('audio/')) return alert('Можно загружать только аудиофайлы.');
    if (file.size > 25 * 1024 * 1024) return alert('Максимальный размер файла — 25 MB.');
    const btn = document.getElementById('sub-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'UPLOADING...'; }
    const fileName = `${user.id}/response_${Date.now()}_${window.safeFileName(file.name)}`;
    try {
        const { error: uploadError } = await _supabase.storage.from('tracks').upload(fileName, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;
        const { data: urlData } = _supabase.storage.from('tracks').getPublicUrl(fileName);
        const { error: submissionError } = await _supabase.from('request_submissions').insert([{ request_id: currentRequestId, user_id: user.id, track_url: urlData.publicUrl }]);
        if (submissionError) { await _supabase.storage.from('tracks').remove([fileName]); throw submissionError; }
        const { error: postError } = await _supabase.from('posts').insert([{ user_id: user.id, title: 'Response to Ref #' + String(currentRequestId).slice(0,5), track_url: urlData.publicUrl, genre: 'REF_RESPONSE' }]);
        if (postError) console.warn('Submission saved, but feed post failed:', postError);
        if (fileInput) fileInput.value = '';
        closeModal('upload-sub');
        alert(postError ? 'Отклик отправлен. Не удалось добавить его в общую ленту.' : 'Бит успешно отправлен!');
        await openRequestDetails(currentRequestId);
    } catch (err) { console.error(err); alert(err.message || 'Не удалось отправить бит.'); }
    finally { if (btn) { btn.disabled = false; btn.textContent = 'ОТПРАВИТЬ'; } }
}
window.createRequest = createRequest;
window.fetchRequests = fetchRequests;
window.openRequestDetails = openRequestDetails;
window.submitBeat = submitBeat;
window.prepareUpload = id => { currentRequestId = id; openModal('upload-sub'); };
