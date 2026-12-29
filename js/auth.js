// Website authentication remains based on Supabase Auth.
// Existing Website accounts can be linked to Telegram CTIP identities with a one-time code.
window.userRole = 'guest';
window.userRoles = ['guest'];
window.currentUser = null;
window.currentUserId = null;

async function checkUser() {
    const authContainer = document.getElementById('auth-buttons');
    if (!authContainer) return;
    try {
        const { data: { session }, error: sessionError } = await _supabase.auth.getSession();
        if (sessionError) throw sessionError;
        const user = session?.user || null;
        window.currentUser = user;

        if (!user) {
            window.userRole = 'guest';
            window.userRoles = ['guest'];
            window.currentUserId = null;
            authContainer.innerHTML = '<button class="btn btn-outline" onclick="openModal(\'login\')">Sign in</button><button class="btn btn-fill" onclick="openModal(\'reg\')">Invite only</button>';
            ctipLocalize(authContainer);
            updateRoleUI();
            if (window.loadCtipLinkStatus) void window.loadCtipLinkStatus();
            const myPosts = document.getElementById('my-posts-container');
            if (myPosts) myPosts.textContent = ctipText('Sign in to see your releases.');
            return;
        }

        const { data: profile, error: profileError } = await _supabase.from('profiles').select('id, username, role, avatar_url').eq('id', user.id).maybeSingle();
        if (profileError) throw profileError;
        window.currentUserId = user.id;
        window.userRole = profile?.role || 'guest';
        window.userRoles = [window.userRole];
        const esc = window.escapeHtml;
        const fallback = 'https://i.imgur.com/6VBx3io.png';
        const avatarUrl = window.safeMediaUrl(profile?.avatar_url) || fallback;
        const username = esc(profile?.username || user.email?.split('@')[0] || 'USER');
        const role = esc(window.userRole.toUpperCase());

        authContainer.innerHTML = `
            <button class="profile-header" type="button" onclick="showPage('profile')" aria-label="${ctipText('Open profile')}">
                <span class="profile-header-text"><strong>${username.toUpperCase()}</strong><small>${role} &gt;</small></span>
                <img src="${esc(avatarUrl)}" alt="" class="header-avatar" onerror="this.src='${fallback}'">
            </button>`;
        const preview = document.getElementById('profile-preview-img');
        if (preview) preview.src = avatarUrl;
        const nameInput = document.getElementById('new-username');
        if (nameInput && profile?.username) nameInput.value = profile.username;
        updateRoleUI();
        if (window.loadCtipLinkStatus) void window.loadCtipLinkStatus();
        if (window.fetchMyPosts) await window.fetchMyPosts();
    } catch (err) {
        console.error('Auth bootstrap failed:', err);
        authContainer.textContent = ctipText('Authentication unavailable');
    }
}

function updateRoleUI() {
    const canCreateRef = window.userRole === 'artist' || window.userRole === 'admin';
    const form = document.getElementById('create-ref-form');
    const button = document.getElementById('create-ref-btn');
    if (form) { form.hidden = !canCreateRef; form.style.display = canCreateRef ? 'block' : 'none'; }
    if (button) { button.hidden = !canCreateRef; button.style.display = canCreateRef ? 'inline-block' : 'none'; }
}

async function handleAuth(mode) {
    if (mode === 'reg') {
        alert(ctipText('New accounts require a CTIP beta invitation.'));
        return;
    }
    const email = document.getElementById('auth-email')?.value?.trim();
    const password = document.getElementById('auth-password')?.value;
    if (!email || !password) return alert(ctipText('Enter your email and password.'));
    try {
        if (mode === 'login') {
            const { error } = await _supabase.auth.signInWithPassword({ email, password });
            if (error) throw error;
        } else {
            return;
        }
        closeModal();
        await checkUser();
    } catch (err) {
        console.error('Auth error:', err);
        alert(err.message || ctipText('Sign-in failed.'));
    }
}

async function updateProfile() {
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) return alert(ctipText('Please sign in.'));
    const username = document.getElementById('new-username')?.value?.trim();
    const newPassword = document.getElementById('new-password')?.value;
    const avatarFile = document.getElementById('new-avatar')?.files?.[0];
    if (!username) return alert(ctipText('Enter a username.'));
    if (username.length > 32) return alert(ctipText('Use at most 32 characters for your username.'));

    const btn = document.querySelector('#profile-edit-ui .btn');
    if (btn) { btn.disabled = true; btn.textContent = ctipText('SAVING…'); }
    try {
        if (newPassword) {
            if (newPassword.length < 8) throw new Error(ctipText('Use at least 8 characters for your password.'));
            const { error } = await _supabase.auth.updateUser({ password: newPassword });
            if (error) throw error;
        }
        let avatarUrl;
        if (avatarFile) {
            if (!avatarFile.type.startsWith('image/')) throw new Error(ctipText('Choose an image file.'));
            if (avatarFile.size > 5 * 1024 * 1024) throw new Error(ctipText('Choose an avatar up to 5 MB.'));
            const extension = (avatarFile.name.split('.').pop() || 'img').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
            const fileName = `${user.id}/avatar_${Date.now()}.${extension}`;
            const { error: uploadError } = await _supabase.storage.from('avatars').upload(fileName, avatarFile, { contentType: avatarFile.type, upsert: false });
            if (uploadError) throw uploadError;
            avatarUrl = _supabase.storage.from('avatars').getPublicUrl(fileName).data.publicUrl;
        }
        const updates = { username };
        if (avatarUrl) updates.avatar_url = avatarUrl;
        const { data: updatedProfile, error: profileError } = await _supabase
            .from('profiles')
            .update(updates)
            .eq('id', user.id)
            .select('id')
            .maybeSingle();
        if (profileError) throw profileError;
        if (!updatedProfile) {
            throw new Error('Your CTIP profile could not be found. Please contact CTIP support.');
        }
        document.getElementById('new-password').value = '';
        alert(ctipText('Profile updated.'));
        await checkUser();
    } catch (err) {
        console.error('Profile update failed:', err);
        alert(err.message || ctipText('Could not update profile.'));
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = ctipText('SAVE CHANGES'); }
    }
}

async function logout() {
    const { error } = await _supabase.auth.signOut();
    if (error) { console.error(error); return alert(ctipText('Could not sign out.')); }
    window.currentUser = null;
    await checkUser();
}
function goToProfile() { showPage('profile'); }
function goToAdmin() { showPage('admin'); }
window.checkUser = checkUser;
window.handleAuth = handleAuth;
window.updateProfile = updateProfile;
window.logout = logout;
window.goToProfile = goToProfile;
window.goToAdmin = goToAdmin;
