// Same marketplace controls in CTIP Website and Telegram Mini App.
function mountMarket(root, kind, get, render, activate) {
    const service = kind === 'services', library = kind === 'library';
    const key = 'ctip.saved.' + kind;
    let saved = new Set();
    try { saved = new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch (_) {}
    const css = '<style>.market-tools{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));align-items:end;gap:10px;padding:16px;margin:14px 0;background:#131315;border:1px solid #323236;border-radius:14px}.market-tools label{display:grid;gap:6px;color:#cdccd2;font-size:12px}.market-tools :is(input,select,button),.market-action{font:inherit;font-size:13px;border:1px solid #46464d;background:#202024;color:white;padding:11px 12px;border-radius:8px;width:100%;min-width:0;margin:0;box-sizing:border-box}.market-tools button,.market-action{cursor:pointer}.market-tools button[type=submit],.market-action[aria-pressed=true]{background:#be2432;border-color:#be2432}.market-action{margin:7px 0}.market-action:hover,.market-tools button:hover{border-color:#ff606c}.market-state{font-size:13px;line-height:1.5;color:#bbb;margin:12px 0}.market-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.market-actions>*{flex:1 1 auto}.market-grid article{min-width:0;overflow-wrap:anywhere}.market-grid audio{width:100%}.market-tools :focus-visible,.market-action:focus-visible{outline:2px solid white}</style>';
    const modes = service ?
        '<label>Service<select name="type"><option value="">All audio</option><option value="mixing">Mixing</option><option value="mastering">Mastering</option><option value="mixing_mastering">Mixing + Mastering</option></select></label><label>Pricing<select name="mode"><option value="">All rates</option><option value="fixed">Fixed price</option><option value="quote">Custom quote</option></select></label>' :
        '<label>Genre<input name="genre" placeholder="Trap, ambient…" maxlength="60"></label><label>Min BPM<input type="number" min="1" max="999" name="min_bpm"></label><label>Max BPM<input type="number" min="1" max="999" name="max_bpm"></label><label>License<select name="mode"><option value="">Any license</option><option value="lease">Lease</option><option value="exclusive">Exclusive</option></select></label>';
    const filters = library ? '<label>My library<select name="completed"><option value="0">All orders</option><option value="1">Ready to download</option></select></label>' :
        '<label>Search<input name="q" maxlength="120" type="search" placeholder="' + (service ? 'Name or service' : 'Title, creator, key, tag') + '"></label>' + modes +
        '<label><span data-price-label>Max price · USD</span><input name="max_price" type="number" step="0.01" min="0.01"></label><label>Sort<select name="sort"><option value="">Newest</option><option value="low">Price ↑</option><option value="high">Price ↓</option></select></label><label>Collection<select name="saved"><option value="">All</option><option value="1">Saved on device</option></select></label>';
    root.classList.remove('grid');
    root.innerHTML = css + '<form class="market-tools">' + filters + '<button type="submit">Apply</button><button type="reset">Reset</button></form><div class="market-state" role="status"></div><div class="grid market-grid"></div><button type="button" class="market-action" hidden>Load more</button>';
    const form = root.querySelector('form'), state = root.querySelector('[role=status]'), grid = root.querySelector('.market-grid'), more = root.lastElementChild;
    let offset = 0, version = 0, params;
    function label() {
        if (!library) form.querySelector('[data-price-label]').textContent = service ? 'Max fixed · USD' : (form.elements.mode.value === 'exclusive' ? 'Max exclusive · USD' : 'Max lease · USD');
    }
    async function load(fresh) {
        const token = ++version;
        if (fresh) {
            label();
            params = new URLSearchParams(new FormData(form));
            offset = 0;
            grid.replaceChildren();
        }
        more.disabled = true;
        state.textContent = 'Loading…';
        try {
            const query = new URLSearchParams(params);
            if (query.get('saved')) query.set('ids', Array.from(saved).join(','));
            query.set('offset', String(offset));
            const page = await get(query.toString());
            if (version !== token || !grid.isConnected) return;
            if (!Array.isArray(page.items)) throw Error('Catalog is updating. Try again shortly.');
            const cards = page.items.map(item => {
                const id = String(item.id);
                const star = library ? '' : '<button class="market-action" type="button" data-save-item aria-pressed="' + saved.has(id) + '">' + (saved.has(id) ? '★ Saved' : '☆ Save') + '</button>';
                return render(item).replace(/<\/article>$/, star + '</article>');
            });
            const start = grid.children.length;
            grid.insertAdjacentHTML('beforeend', cards.join(''));
            page.items.forEach((item, i) => {
                const card = grid.children[start+i];
                const star = card.querySelector('[data-save-item]');
                if (star) star.onclick = () => {
                    const id = String(item.id), next = new Set(saved);
                    if (next.has(id)) next.delete(id); else next.add(id);
                    if (next.size > 100) { state.textContent = 'Remove a favorite first (100 saved on this device).'; return; }
                    try { localStorage.setItem(key, JSON.stringify([...next])); }
                    catch (_) { state.textContent = 'Device storage unavailable.'; return; }
                    saved = next;
                    star.setAttribute('aria-pressed', String(saved.has(id)));
                    star.textContent = saved.has(id) ? '★ Saved' : '☆ Save';
                    if (params.get('saved')) load(true);
                };
                const owner = service ? item.engineer?.ctip_id : item.creator;
                if (owner && /^CTIP-[A-Z0-9]{6,20}$/.test(owner)) {
                    const actions = document.createElement('div');
                    actions.className = 'market-actions';
                    const link = document.createElement('a');
                    link.href = 'https://ctip-bot.onrender.com/id/' + encodeURIComponent(owner);
                    link.target = '_blank'; link.rel = 'noopener noreferrer';
                    link.textContent = 'Passport ↗'; link.className = 'market-action';
                    const button = document.createElement('button');
                    button.type = 'button'; button.className = 'market-action';
                    button.textContent = 'More by creator';
                    button.onclick = () => { form.elements.q.value = owner; load(true); root.scrollIntoView(); };
                    actions.append(link,button); card.appendChild(actions);
                }
                if (activate) activate(card, item);
            });
            offset = page.next_offset;
            more.hidden = !page.has_more;
            more.textContent = 'Load more';
            state.textContent = offset ? offset + ' ' + (library ? 'orders' : service ? 'services' : 'beats') + ' loaded' : 'No matches. Try resetting the filters.';
        } catch (error) {
            if (version !== token) return;
            state.textContent = error.message;
            more.hidden = false; more.textContent = 'Retry';
        } finally { if (version === token) more.disabled = false; }
    }
    more.onclick = () => load(false);
    form.onsubmit = e => { e.preventDefault(); load(true); };
    form.onreset = () => queueMicrotask(() => load(true));
    form.onchange = () => { label(); if (library) load(true); };
    return load(true);
}

async function serviceManager(form, api) {
    const fields = form.elements;
    const select = fields.service_type;
    const ticket = form.dataset.marketLoad = String(Number(form.dataset.marketLoad || 0) + 1);
    let dirty = false;
    form.addEventListener('input', () => { dirty = true; }, {once:true});
    let rows;
    try { rows = await api('/services?mine=1'); } catch (_) { return; }
    if (!form.isConnected || ticket !== form.dataset.marketLoad || !Array.isArray(rows)) return;
    let active = fields.is_active;
    if (!active) {
        form.querySelector('[type=submit]').insertAdjacentHTML('beforebegin','<label>Availability<select name="is_active"><option value="true">Published</option><option value="false">Paused</option></select></label>');
        active = fields.is_active;
    }
    const pricing = () => {
        fields.fixed_price.disabled = fields.pricing_mode.value === 'quote';
        fields.fixed_price.required = !fields.fixed_price.disabled;
    };
    select.onchange = () => {
        const row = rows.find(x => x.service_type === select.value);
        fields.pricing_mode.value = row?.pricing_mode || 'fixed';
        fields.fixed_price.value = row?.fixed_price ?? '';
        fields.description.value = row?.description || '';
        active.value = String(row?.is_active !== false);
        pricing();
    };
    fields.pricing_mode.onchange = pricing;
    if (!dirty) select.onchange();
}

async function getPurchase(button, order, url, headers) {
    button.disabled = true;
    try {
        const r = await fetch(url + '/library/' + encodeURIComponent(order.id) + '/file', {headers,cache:'no-store',credentials:'same-origin'});
        if (!r.ok) throw Error('Could not download your purchase. Check the order or contact support.');
        const blob = await r.blob(), a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (r.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'CTIP-' + order.id + '.bin';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) { alert(e.message); } finally { button.disabled = false; }
}
