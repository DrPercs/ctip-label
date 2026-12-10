// Shared output-safety helpers for all user-controlled content.
window.escapeHtml = function (value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
};

window.safeMediaUrl = function (value) {
    try {
        const url = new URL(String(value || ''), window.location.origin);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
        return '';
    }
};

window.safeFileName = function (value) {
    return String(value || 'audio').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'audio';
};
