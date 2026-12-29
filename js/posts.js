// Posts feed, profile releases and audio publishing.
async function fetchPosts() {
    const container = document.getElementById('posts-container');
    if (!container) return;
    container.innerHTML = '<p class="empty-state">' + ctipText('LOADING RELEASES...') + '</p>';
    const { data: posts, error } = await _supabase.from('posts').select('*, profiles(username)').order('created_at', { ascending: false });
    if (error) { console.error('Error fetching posts:', error); container.innerHTML = '<p class="empty-state">' + ctipText('Could not load releases.') + '</p>'; return; }
    const profileIds = [...new Set((posts || []).map(post => post.user_id).filter(Boolean))];
    const passportMap = {};
    for (let index = 0; index < profileIds.length; index += 50) {
        const batch = profileIds.slice(index, index + 50);
        try {
            const response = await fetch('https://ctip-bot.onrender.com/api/ctip/passports/by-profiles?ids=' + encodeURIComponent(batch.join(',')), { cache: 'no-store' });
            if (response.ok) Object.assign(passportMap, await response.json());
        } catch (lookupError) {
            console.warn('CTIP Passport author lookup unavailable for a feed batch:', lookupError);
        }
    }
    renderPosts(posts || [], container, { passportMap });
}

async function fetchMyPosts() {
    const container = document.getElementById('my-posts-container');
    if (!container) return;
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) { container.innerHTML = '<p class="empty-state">' + ctipText('Sign in to see your releases.') + '</p>'; return; }
    container.innerHTML = '<p class="empty-state">' + ctipText('LOADING YOUR RELEASES...') + '</p>';
    const { data: posts, error } = await _supabase.from('posts').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
    if (error) { console.error('Error loading profile releases:', error); container.innerHTML = '<p class="empty-state">' + ctipText('Could not load your releases.') + '</p>'; return; }
    renderPosts(posts || [], container, { showLike: false });
}

function renderPosts(posts, container, options = {}) {
    const esc = window.escapeHtml;
    const media = window.safeMediaUrl;
    if (!posts.length) { container.innerHTML = '<p class="empty-state">' + ctipText('No releases yet.') + '</p>'; return; }
    container.innerHTML = posts.map(post => {
        const authorName = String(post.profiles?.username || 'ANON').toUpperCase();
        const passportId = options.passportMap?.[post.user_id];
        const author = passportId
            ? `<a class="ctip-feed-author-link" href="https://ctip-bot.onrender.com/id/${encodeURIComponent(passportId)}" target="_blank" rel="noopener noreferrer">${esc(authorName)}</a>`
            : esc(authorName);
        const title = esc(post.title || 'UNTITLED');
        const date = post.created_at ? esc(new Date(post.created_at).toLocaleDateString()) : '';
        const audioUrl = media(post.track_url);
        const audio = audioUrl ? `<audio src="${esc(audioUrl)}" controls preload="none" aria-label="Audio: ${title}"></audio>` : '<p class="empty-state">Audio unavailable.</p>';
        const likeButton = options.showLike === false ? '' : `<button class="btn" type="button" onclick="toggleLike('${esc(post.id)}')">🔥 <span>${Number(post.likes_count) || 0}</span></button>`;
        return `<article class="track-card"><div class="track-card-heading"><div><div class="track-author">ARTIST: ${author}</div><div class="track-title">${esc(String(post.title || 'UNTITLED').toUpperCase())}</div></div><time class="track-date">${date}</time></div>${audio}<div class="track-actions">${likeButton}</div></article>`;
    }).join('');
}

async function createPost() {
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) return alert(ctipText('Please sign in.'));
    const fileInput = document.getElementById('post-audio');
    const titleInput = document.getElementById('post-title');
    const file = fileInput?.files?.[0];
    const title = titleInput?.value?.trim();
    if (!file || !title) return alert(ctipText('Enter a title and select an audio file.'));
    if (!file.type.startsWith('audio/')) return alert(ctipText('Only audio files are supported.'));
    if (file.size > 25 * 1024 * 1024) return alert(ctipText('Maximum file size is 25 MB.'));
    const btn = document.getElementById('publish-post-btn');
    if (btn) { btn.disabled = true; btn.textContent = ctipText('UPLOADING...'); }
    const fileName = `${user.id}/${Date.now()}_${window.safeFileName(file.name)}`;
    try {
        const { error: uploadError } = await _supabase.storage.from('tracks').upload(fileName, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;
        const { data: urlData } = _supabase.storage.from('tracks').getPublicUrl(fileName);
        const { data: createdPosts, error: dbError } = await _supabase.from('posts')
            .insert([{ user_id: user.id, title, track_url: urlData.publicUrl, genre: 'TRAP' }])
            .select('id');
        if (dbError) { await _supabase.storage.from('tracks').remove([fileName]); throw dbError; }
        const postId = createdPosts?.[0]?.id;
        if (postId) {
            try {
                const { data: { session } } = await _supabase.auth.getSession();
                if (session?.access_token) {
                    const activityResponse = await fetch('https://ctip-bot.onrender.com/api/account/social/release', {
                        method: 'POST',
                        headers: {
                            Authorization: 'Bearer ' + session.access_token,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ post_id: postId }),
                        cache: 'no-store'
                    });
                    if (!activityResponse.ok) console.warn('CTIP release activity was not published:', await activityResponse.text());
                }
            } catch (activityError) {
                console.warn('CTIP release activity could not be published:', activityError);
            }
        }
        alert(ctipText('Published!'));
        titleInput.value = ''; fileInput.value = '';
        await fetchPosts(); await fetchMyPosts();
    } catch (err) { console.error('Post upload failed:', err); alert(err.message || ctipText('Could not publish track.')); }
    finally { if (btn) { btn.disabled = false; btn.textContent = ctipText('PUBLISH'); } }
}
window.fetchPosts = fetchPosts;
window.fetchMyPosts = fetchMyPosts;
window.renderPosts = renderPosts;
window.createPost = createPost;
