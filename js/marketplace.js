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
    window.ctipLocalize?.(root);
    const form = root.querySelector('form'), state = root.querySelector('[role=status]'), grid = root.querySelector('.market-grid'), more = root.lastElementChild;
    let offset = 0, version = 0, params;
    function label() {
        if (!library) form.querySelector('[data-price-label]').textContent = service ? (window.ctipText?.('Max fixed · USD') || 'Max fixed · USD') : (form.elements.mode.value === 'exclusive' ? (window.ctipText?.('Max exclusive · USD') || 'Max exclusive · USD') : (window.ctipText?.('Max lease · USD') || 'Max lease · USD'));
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
        state.textContent = (window.ctipText?.('Loading…') || 'Loading…');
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
                    catch (_) { state.textContent = (window.ctipText?.('Device storage unavailable.') || 'Device storage unavailable.'); return; }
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
                if(!library&&card.querySelectorAll){
                    const more=marketNode('details',null,'hub-more');
                    more.append(marketNode('summary',service?(window.ctipText?.('Details & booking') || 'Details & booking'):(window.ctipText?.('Details & licenses') || 'Details & licenses')));
                    for(const n of card.querySelectorAll('.ctip-store-buy-actions,[data-buy],[data-eng-order],.market-actions'))more.append(n);
                    card.append(more);
                }
            });
            const added=Array.from(grid.children).slice(start);
            if(library)page.items.forEach((x,i)=>marketReview(added[i],'product','beat',x));
            else void marketCardExtras(service?'service':'product',service?'engineering':'beat',page.items,added);
            offset = page.next_offset;
            more.hidden = !page.has_more;
            more.textContent = 'Load more';
            state.textContent = offset && window.ctipRu ? 'Загружено: ' + offset : offset ? offset + ' ' + (library ? 'orders' : service ? 'services' : 'beats') + ' loaded' : (window.ctipText?.('No matches. Try resetting the filters.') || 'No matches. Try resetting the filters.');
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

// Category navigation shared by the website and Telegram.
function mountCategories(legacy, kind, mini = false, studioTab = '') {
    if (!legacy) return;
    const product = kind === 'product';
    const categories = product ?
        {loops:'Loops',samples:'Samples',drum_kits:'Drum kits',presets:'Presets',projects:'Project files',resources:'Resources',bundles:'Bundles'} :
        {audio:'Audio',design:'Design',video:'Video',media:'Media',promotion:'Promotion',management:'Management',studio:'Studio',events:'Live & events'};
    const labels = studioTab ? (['sales','inbox','active'].includes(studioTab)?{}:{mine:'Listings',publish:product?'+ Publish pack':'+ Offer service'}) : product ?
        {legacy:'Beats',catalog:'Packs',history:'My downloads'} :
        {legacy:'Mix & master',catalog:'Creative services',history:'Sent briefs'};
    const base = (mini ? '/miniapp/api' : 'https://ctip-bot.onrender.com/api/ctip')+'/market/'+kind+'/';
    const esc = value => String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
    const options = Object.entries(categories).map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('');
    const root = document.createElement('section');
    if (legacy.previousElementSibling?.classList.contains('market-switch')) legacy.previousElementSibling.remove();
    root.className='market-switch';
    root.innerHTML=`<style>
.market-switch{color:#f4f4f5;min-width:0;margin:16px 0;text-align:left}
.market-switch [hidden]{display:none!important}
.market-switch .ms-nav{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:16px}
.market-switch :is(button,input,select,textarea){font:inherit;font-size:14px;line-height:1.4;padding:11px 13px;border:1px solid #44444a;color:#fff;background:#1a1a1e;border-radius:10px;box-sizing:border-box;min-width:0;margin:0}
.market-switch button{cursor:pointer;width:auto;font-weight:600}
.market-switch button:hover{border-color:#fa4456}
.market-switch button:disabled{opacity:.55}
.market-switch button[aria-pressed=true],.market-switch button[type=submit]{background:#b91d32;border-color:#da3548}
.market-switch :is(input:not([type=checkbox]),textarea,select){width:100%}
.market-switch input[type=checkbox]{width:17px;height:17px;vertical-align:middle;accent-color:#d52c3b}
.market-switch form,.market-switch label:not(.ms-check){display:grid;gap:9px;min-width:0}
.market-switch form{gap:14px;margin:12px 0;max-width:740px}
.market-switch .ms-filter{grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));align-items:end}
.market-switch .ms-items{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr));gap:14px}
.market-switch article,.market-switch .ms-publish{padding:18px;border:1px solid #303036;border-radius:15px;background:#121215;overflow-wrap:anywhere;min-width:0}
.market-switch :is(p,label,summary,details){font-size:14px;line-height:1.55;color:#d0ced5}
.market-switch p{white-space:pre-wrap;margin:10px 0}
.market-switch h3{margin:8px 0;font-size:21px}
.market-switch small{color:#ff8792;font-size:12px;letter-spacing:.07em;text-transform:uppercase}
.market-switch summary{cursor:pointer;margin:12px 0}
.market-switch [role=status]{color:#e1c4c6;font-size:14px;margin:12px 0;overflow-wrap:anywhere}
</style><div class="ms-nav"></div><div class="ms-view"></div>`;
    legacy.before(root);
    const nav=root.querySelector('.ms-nav'), view=root.querySelector('.ms-view');
    let revision=0,activeOnly=studioTab==='active';
    async function api(path,body) {
        const headers={};
        if(!path.startsWith('catalog?')){
            if(mini) await ensureSession();
            else {
                const {data:{session}}=await _supabase.auth.getSession();
                if(!session) throw Error('Sign in and link your CTIP account first.');
                headers.Authorization='Bearer '+session.access_token;
            }
        }
        if(body && !(body instanceof FormData)){
            headers['Content-Type']='application/json';
            body=JSON.stringify(body);
        }
        const res=await fetch(base+path,{method:body?'POST':'GET',body,headers,cache:'no-store',credentials:mini?'same-origin':'omit'});
        if(!res.ok){
            if(res.status>=500) throw Error('Marketplace temporarily unavailable. Please retry.');
            throw Error((await res.text()).slice(0,240)||'Request failed');
        }
        return path.startsWith('file?') ? res.blob() : res.json();
    }
    const uploads='<label>Cover · JPG, PNG or WebP up to 4 MB<input type="file" name="cover" accept=".jpg,.jpeg,.png,.webp"></label><label>Public audio preview · MP3 up to 8 MB<input type="file" name="preview" accept=".mp3,audio/mpeg"></label><p>Optional. Anyone can save your preview. Upload a short demo, not the full product.</p>';
    function draw(tab, notice=''){
        const ticket=++revision;
        for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.panel===tab));
        legacy.hidden=tab!=='legacy';
        legacy.style.display=legacy.hidden?'none':'';
        view.replaceChildren();
        if(tab==='legacy')return;
        const browse=tab==='catalog'||tab==='mine';
        view.innerHTML=(browse?`<form class="ms-filter"><label>Title<input type="search" name="q" maxlength="80" placeholder="Search by title"></label><label>Category<select name="category"><option value="">All categories</option>${options}</select></label><button type="submit">Search</button></form>`:'')+
            '<div role="status"></div><div class="ms-items"></div><button hidden type="button">Load more</button>';
        const state=view.querySelector('[role=status]'),items=view.querySelector('.ms-items'),more=view.lastElementChild;
        if(studioTab&&tab==='inbox'){
            const toggle=marketNode('button',activeOnly?'Show all briefs':'Needs action only');
            toggle.onclick=()=>{activeOnly=!activeOnly;draw('inbox')};
            view.prepend(toggle);
        }
        const say=message=>{state.textContent=message;};
        async function run(btn,fn,out=state){
            btn.disabled=true;
            out.textContent='Working…';
            try{await fn();}catch(e){out.textContent=e.message;}finally{btn.disabled=false;}
        }
        if(tab==='stats'){
            say('Loading your statistics…');
            api('stats').then(page=>{
                if(ticket!==revision)return;
                say('Your completed orders · all time · test credits only. Pending orders and refunds excluded.');
                marketStats(items,page.items,product);
            }).catch(err=>say(err.message));
            return;
        }
        if(tab==='publish'){
            const form=document.createElement('form');
            form.className='ms-publish';
            form.innerHTML=`<small>${product?'Store · Digital pack':'Services · Fixed or custom rate'}</small>
              <label>Category<select required name="category">${options}</select></label>
              ${uploads}
              <label>Price · CTIP test credits<input name="price" type="number" min="0.01" max="100000" step="0.01" placeholder="${product?'Leave blank for free':'Leave blank for custom quote'}"></label>
              <p>${product?'Leave blank for a free download. Paid packs unlock immediately.':'Leave blank to quote each brief. Deliver a ZIP up to 20 MB. Credits are held until approval.'} Test credits only. No cash value.</p>
              <label>Title<input required maxlength="120" name="title" placeholder="${product?'Midnight drum kit':'Cover art for a single'}"></label>
              <label>Description<textarea name="description" rows="3" maxlength="4000" required placeholder="${product?'Contents, format, software & compatibility':'What will the client receive?'}"></textarea></label>
              ${product?'<label>ZIP · up to 20 MB<input type="file" name="pack" accept=".zip" required></label><p>Audio, MIDI, presets, projects, video, images, PDF or TXT. Max 100 MB unpacked. Do not include executables.</p>':'<label>Delivery days<input name="delivery_days" type="number" min="1" max="365" required></label><label>Included revisions<input name="revisions" type="number" min="0" max="100" required></label><p>Publishing invites project briefs. Manage them under Received briefs and discuss details in CTIP Messages. No payment is taken.</p>'}
              <label>${product?'License & usage rights':'Scope & conditions'}<textarea rows="4" name="terms" maxlength="10000" required></textarea></label>
              <label class="ms-check"><input type="checkbox" name="rights" value="yes" required> I have the rights to publish this listing and its contents.</label>
              <button type="submit">Publish</button><div role="status"></div>`;
            view.append(form);
            form.onsubmit=e=>{
                e.preventDefault();
                const data=new FormData(form);
                run(form.querySelector('button'),async()=>{
                    if(product&&data.get('pack').size>20*1024*1024)throw Error('ZIP exceeds 20 MB.');
                    await api('publish',data);
                    if(ticket===revision)draw('mine','Published.');
                },form.lastElementChild);
            };
            return;
        }
        function card(x){
            const rate=x.amount_cents ? (Number(x.amount_cents)/100).toFixed(2)+' CTIP test credits' : (product?'Free':'Custom quote');
            const el=document.createElement('article');
            el.innerHTML=`<small>${esc(categories[x.category])} · v${esc(x.version_no)}</small><h3>${esc(x.title)}</h3>
                <p>${esc(x.name||x.peer||'CTIP member')} · ${esc(rate)}${tab==='catalog'?'':' · '+esc(x.status)}</p>
                ${browse&&!product?'<p>'+esc(x.delivery_days)+' days · '+esc(x.revisions)+' revisions</p>':''}
                <p>${esc(x.description||x.brief)}</p>
                <details><summary>${product?'License':'Scope & conditions'}</summary><p>${esc(x.terms)}</p></details>
                <div class="ms-controls"></div><div role="status"></div>`;
            const buttons=el.querySelector('.ms-controls'),out=el.lastElementChild;
            function button(label,fn){
                const b=document.createElement('button');b.type='button';b.textContent=label;
                b.onclick=()=>run(b,fn,out);buttons.append(b);
            }
            if(tab==='mine'){
                const editor=document.createElement('details');
                editor.innerHTML='<summary>Update cover or preview</summary><form>'+uploads+'<label class="ms-check"><input name="rights" required type="checkbox" value="yes"> I have the rights to publish these files.</label><button type="submit">Update media</button></form>';
                const edit=editor.querySelector('form');
                edit.onsubmit=e=>{
                    e.preventDefault();
                    const data=new FormData(edit);data.set('id',x.id);
                    run(edit.querySelector('button'),async()=>{
                        await api('media',data);
                        if(ticket===revision)draw('mine','Updated. Unselected files were kept.');
                    },out);
                };
                buttons.append(editor);
                const paused=x.status!=='published';
                button(paused?'Publish':'Pause',async()=>{
                    await api('visibility',{id:x.id,status:paused?'published':'paused'});
                    if(ticket===revision)draw('mine',paused?'Published.':'Paused.');
                });
            } else if(tab==='catalog'){
                const request_id=window.crypto?.randomUUID?.();
                const f=document.createElement('form');
                f.innerHTML=(product?'':'<label>Project brief<textarea required maxlength="4000" rows="3" name="brief" placeholder="Describe the project, deadline and budget"></textarea></label>')+
                    '<label class="ms-check"><input type="checkbox" required> I accept the '+(product?'license':'scope and conditions')+'</label><button type="submit">'+(product?(x.amount_cents?'Buy · '+esc(rate):'Add to downloads'):'Send brief')+'</button>';
                f.onsubmit=e=>{
                    e.preventDefault();
                    if(product&&x.amount_cents&&!confirm('Buy “'+x.title+'” for '+rate+'? Credits will be transferred immediately.'))return;
                    run(f.querySelector('button'),async()=>{
                        await api('request',{id:x.version,request_id,cents:x.amount_cents,brief:f.elements.brief?.value,agree:true});
                        if(ticket===revision)draw('history',product?'Saved. Download your ZIP below.':'Brief sent. No payment taken.');
                    },out);
                };
                buttons.append(f);
            } else {
                const seller=tab==='inbox', status=x.status;
                const line=text=>{const p=document.createElement('p');p.textContent=text;buttons.append(p);};
                if(!product){
                    line('Order '+x.id);
                    line(x.delivery_days+' days · Revisions used '+x.revision+' / '+x.revisions);
                    if(x.revision_note)line('Last requested changes · '+x.revision_note);
                    if(x.delivery_note)line('Delivery note · '+x.delivery_note);
                    if(status==='disputed')line('Credits frozen for review. Send the order ID to CTIP support.');
                }
                async function change(op,extra={}){
                    await api('action',{id:x.id,op,revision:x.revision,...extra});
                    if(ticket===revision)draw(tab,'Order updated.');
                }
                function confirmAction(label,question,op,extra){
                    button(label,async()=>{
                        if(!confirm(question)){out.textContent='';return;}
                        await change(op,extra);
                    });
                }
                function actionForm(html,label,fn){
                    const form=document.createElement('form');
                    form.innerHTML=html+'<button type="submit">'+label+'</button>';
                    form.onsubmit=e=>{
                        e.preventDefault();
                        const data=new FormData(form);
                        run(form.querySelector('button'),()=>fn(data),out);
                    };
                    buttons.append(form);
                }
                if(tab==='sales')line('Order · '+new Date(x.created_at).toLocaleString()+' · '+x.id);
                if((product&&tab==='history'&&status==='completed')||(!product&&['delivered','revision','completed','disputed'].includes(status))){
                    button(product?'Download ZIP':'Download latest delivery',async()=>{
                        const blob=await api('file?id='+encodeURIComponent(x.id));
                        const a=document.createElement('a');
                        a.href=URL.createObjectURL(blob);a.download='CTIP-'+x.id+'.zip';
                        document.body.append(a);a.click();a.remove();
                        setTimeout(()=>URL.revokeObjectURL(a.href),60000);out.textContent='Download requested.';
                    });
                }
                if(!product){
                    if(seller&&status==='requested'){
                        if(x.pricing==='fixed')confirmAction('Confirm rate','Offer this work for '+rate+'?', 'quote',{cents:x.amount_cents});
                        else actionForm('<label>Quote · CTIP test credits<input required type="number" step="0.01" min="0.01" max="100000" name="price"></label>','Send quote',data=>change('quote',{cents:Math.round(Number(data.get('price'))*100)}));
                    }
                    if(!seller&&status==='quoted')confirmAction('Accept & reserve '+rate,'Reserve '+rate+' for “'+x.title+'”? The creator is paid when you approve delivery or a dispute is resolved in their favor.', 'fund',{cents:x.amount_cents});
                    if(status==='requested'||status==='quoted')confirmAction('Cancel request','Close this unpaid request?', 'cancel');
                    if(seller&&['funded','revision'].includes(status)){
                        actionForm('<label>Deliver ZIP · 20 MB max<input name="pack" type="file" accept=".zip" required></label><label>Note<textarea name="note" maxlength="2000"></textarea></label>','Submit delivery',async data=>{
                            if(data.get('pack').size>20*1024*1024)throw Error('ZIP exceeds 20 MB.');
                            data.set('id',x.id);data.set('revision',String(x.revision));
                            await api('deliver',data);
                            if(ticket===revision)draw(tab,'Delivery submitted.');
                        });
                    }
                    if(!seller&&status==='delivered'){
                        if(x.revision<x.revisions)actionForm('<label>Changes requested<textarea name="note" required maxlength="2000"></textarea></label>','Request revision',data=>change('revise',{note:data.get('note')}));
                        confirmAction('Approve & release '+rate,'Approve the latest delivery and release '+rate+' to the creator? This completes the order.', 'accept');
                    }
                    if(['funded','revision','delivered'].includes(status)){
                        if(seller)confirmAction('Refund buyer','Return '+rate+' to the buyer and close the order?', 'refund');
                        confirmAction('Open dispute','Freeze the reserved credits for CTIP review?', 'dispute');
                    }
                    if(x.peer)button('Open Messages',async()=>{
                        if(mini)switchTab('messages',x.peer);else await window.openCtipMessage(x.peer);
                        out.textContent='';
                    });
                }
            }
            if(tab==='history')marketReview(el,kind,kind,x);
            if(browse){
                const more=marketNode('details',null,'hub-more');
                more.append(marketNode('summary',tab==='mine'?'••• Manage':product?'Details & license':(window.ctipText?.('Details & booking') || 'Details & booking')));
                for(const node of Array.from(el.children).slice(3))more.append(node);
                el.append(more);
            }
            items.append(el);
        }
        let start=0,params='',seq=0;
        async function load(reset){
            const current=++seq;
            if(reset){
                start=0;items.replaceChildren();
                params=browse?new URLSearchParams(new FormData(view.querySelector('.ms-filter'))).toString():'';
            }
            more.disabled=true;say((window.ctipText?.('Loading…') || 'Loading…'));
            try{
                const page=await api((browse?tab:'history')+'?view='+tab+(activeOnly&&tab==='inbox'?'&active=1':'')+'&offset='+start+'&'+params);
                if(ticket!==revision||current!==seq)return;
                const startIndex=items.children.length;
                page.items.forEach(card);
                if(browse)void marketCardExtras(kind,kind,page.items,Array.from(items.children).slice(startIndex));
                start+=12;more.hidden=!page.more;more.textContent='Load more';
                say(notice||(!items.children.length?'No listings or requests here yet.':''));
                notice='';
            }catch(e){if(current===seq){say(e.message);more.hidden=false;more.textContent='Retry';}}
            finally{if(current===seq)more.disabled=false;}
        }
        if(browse)view.querySelector('.ms-filter').onsubmit=e=>{e.preventDefault();load(true);};
        more.onclick=()=>load(false);
        load(true);
    }
    for(const [key,label] of Object.entries(labels)){
        const button=document.createElement('button');
        button.type='button';button.textContent=label;button.dataset.panel=key;
        button.onclick=()=>draw(key);nav.append(button);
    }
    draw(activeOnly?'inbox':studioTab||'legacy');
}

function marketBase(kind){
    return (typeof miniMarket==='function'?'/miniapp/api':'https://ctip-bot.onrender.com/api/ctip')+'/market/'+kind+'/';
}
function marketNode(tag,text,cls){
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    if(cls)node.className=cls;
    return node;
}
function ensureCardStyles(){
    if(document.getElementById('ctip-card-styles'))return;
    const style=marketNode('style');
    style.id='ctip-card-styles';
    style.textContent=`
    .ct-feedback{margin:14px 0;text-align:left;overflow-wrap:anywhere;line-height:1.55;color:#e5e5e8;font-size:14px}
    .ct-feedback summary{cursor:pointer;color:#eee;font-size:14px;font-weight:600;list-style-position:inside}
    .ct-feedback summary:focus-visible,.ct-feedback a:focus-visible{outline:2px solid #ff5465}
    .ct-feedback a{display:block;color:#ff8895;text-decoration:underline;padding:4px 0}
    .ct-feedback p{white-space:pre-wrap;margin:8px 0}
    .ct-feedback article,.ct-feedback blockquote{margin:10px 0;padding:12px;background:#1a1b20;border-left:2px solid #d83045;border-radius:4px 10px 10px 4px}
    .ct-feedback form{display:grid;gap:10px;margin-top:12px}
    .ct-feedback :is(select,textarea,button){border:1px solid #44444c;background:#202025;color:white;padding:11px;width:100%;border-radius:8px;box-sizing:border-box;font:inherit}
    .ct-feedback button{background:#b91d32;cursor:pointer}
    .ct-cover{display:block;width:100%;aspect-ratio:16/10;object-fit:contain;background:#09090b;border-radius:10px;margin:0 0 16px}
    .ct-preview{display:block;width:100%;margin:12px 0}
    .ct-score{color:#ffb5bd;font-size:13px;font-weight:bold}
    .ct-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(126px,100%),1fr));gap:10px;margin-top:12px}
    .ct-stats div{padding:12px;border:1px solid #37373b;border-radius:9px;color:#bbb;font-size:12px}
    .ct-stats strong{display:block;color:white;font-size:20px;overflow-wrap:anywhere}
    `;
    document.head.append(style);
}
function marketReview(el,kind,source,order){
    if(!el||order.status!=='completed')return;
    ensureCardStyles();
    const box=marketNode('details',null,'ct-feedback'),title=marketNode('summary','Rate this order');
    const form=marketNode('form');
    form.innerHTML='<label>Rating<select required name="stars"><option value="">Choose 1–5 stars</option><option value="5">★★★★★ · 5</option><option value="4">★★★★ · 4</option><option value="3">★★★ · 3</option><option value="2">★★ · 2</option><option value="1">★ · 1</option></select></label><label>Public review · optional<textarea name="comment" rows="3" maxlength="600" placeholder="How was your experience?"></textarea></label><span>One rating per listing. Your name is hidden. Keep personal details private.</span><button type="submit">Publish review</button><div role="status"></div>';
    form.onsubmit=async e=>{
        e.preventDefault();
        const btn=form.querySelector('button'),msg=form.lastElementChild;
        btn.disabled=true;
        try{
            const headers={'Content-Type':'application/json'},mini=typeof miniMarket==='function';
            if(mini)await ensureSession();
            else{
                const {data:{session}}=await _supabase.auth.getSession();
                if(!session)throw Error('Sign in to review this order.');
                headers.Authorization='Bearer '+session.access_token;
            }
            const result=await fetch(marketBase(kind)+'review',{method:'POST',headers,credentials:mini?'same-origin':'omit',
                body:JSON.stringify({id:order.id,source,stars:Number(form.elements.stars.value),comment:form.elements.comment.value})});
            if(!result.ok)throw Error(result.status===409?'Already reviewed or no eligible completed purchase.':'Review could not be saved.');
            form.remove();title.textContent='Review published';box.open=false;
        }catch(error){msg.textContent=error.message;btn.disabled=false;}
    };
    box.append(title,form);el.append(box);
}
async function marketCardExtras(kind,source,rows,nodes){
    if(!rows.length||typeof document==='undefined')return;
    ensureCardStyles();
    const url=marketBase(kind), prefix='?source='+source+'&';
    async function read(route){
        const res=await fetch(url+route,{cache:'no-store',credentials:'omit'});
        if(!res.ok)throw Error('Details unavailable');
        return res.json();
    }
    let payload;
    try{payload=await read('cards'+prefix+'ids='+rows.map(x=>encodeURIComponent(x.id)).join(','));}
    catch(_){return;}
    const extras=new Map(payload.items.map(x=>[x.id,x]));
    rows.forEach((row,i)=>{
        const x=extras.get(row.id),el=nodes[i];
        if(!x||!el?.isConnected)return;
        const ref=prefix+'id='+encodeURIComponent(row.id);
        const box=marketNode('div',null,'ct-feedback');
        if(x.cover){
            const img=marketNode('img',null,'ct-cover');
            img.alt=row.title||'Cover';img.loading='lazy';img.src=url+'cover'+ref;
            img.onerror=()=>img.remove();el.prepend(img);
        }
        if(x.preview){
            const audio=marketNode('audio',null,'ct-preview');
            audio.controls=true;audio.preload='none';audio.src=url+'preview'+ref;
            audio.setAttribute('aria-label','Audio preview');box.append(audio);
        }
        const count=Number(x.reviews)||0;
        box.append(marketNode('div',count?'★ '+Number(x.rating).toFixed(1)+' / 5 · '+count+(count===1?' rating':' ratings'):'No ratings yet','ct-score'));
        if(source===kind&&/^CTIP-[A-Z0-9]{6,20}$/.test(x.creator)){
            const a=marketNode('a','Creator passport ↗');a.href='https://ctip-bot.onrender.com/id/'+encodeURIComponent(x.creator);
            a.target='_blank';a.rel='noopener noreferrer';box.append(a);
        }
        if(kind==='service'||count){
            const details=marketNode('details'),more=marketNode('button','Load more'),body=marketNode('div');
            more.type='button';more.hidden=true;
            details.append(marketNode('summary',kind==='service'?'Portfolio & reviews':'Read reviews'),body,more);
            let start=0,loaded=false;
            async function next(){
                more.disabled=true;more.textContent='Loading…';more.hidden=false;
                try{
                    const page=await read('details'+ref+'&offset='+start);
                    for(const work of page.portfolio){
                        const link=marketNode('a',work.title+' ↗');link.href=work.url;
                        link.rel='noopener noreferrer nofollow';link.target='_blank';body.append(link);
                    }
                    if(!start&&!page.portfolio.length&&kind==='service')body.append(marketNode('p','No public portfolio items yet.'));
                    for(const r of page.reviews){
                        const quote=marketNode('blockquote');
                        quote.append(marketNode('strong','★ '+r.stars+' · Completed order · '+new Date(r.created_at).toLocaleDateString()));
                        if(r.comment)quote.append(marketNode('p',r.comment));
                        body.append(quote);
                    }
                    start+=page.reviews.length;loaded=true;more.hidden=!page.more;more.textContent='More reviews';
                }catch(_){more.textContent='Retry';}finally{more.disabled=false;}
            }
            details.ontoggle=()=>{if(details.open&&!loaded&&!more.disabled)next();};
            more.onclick=next;box.append(details);
        }
        const inside=el.querySelector('.hub-more');
        if(inside){
            for(const node of box.querySelectorAll('audio,.ct-score'))el.insertBefore(node,inside);
            inside.append(box);
        }else el.append(box);
    });
}
function marketStats(parent,items,product){
    ensureCardStyles();
    for(const source of product?['product','beat']:['service','engineering']){
        const x=items.find(r=>r.source===source)||{};
        const block=marketNode('article');
        block.append(marketNode('small',({product:'Packs',beat:'Beats',service:'Creative services',engineering:'Mix & master'})[source]));
        const grid=marketNode('div',null,'ct-stats');
        for(const [name,value] of [['Paid orders',x.paid||0],['Free orders',x.free||0],['Customers',x.customers||0],['Completed · test credits',Number(x.credits||0).toFixed(2)],['Ratings',x.reviews||0],['Average',x.rating?'★ '+Number(x.rating).toFixed(1):'—']]){
            const tile=marketNode('div',name);tile.prepend(marketNode('strong',value));grid.append(tile);
        }
        block.append(grid);parent.append(block);
    }
}

function mountSellerStudio(root,mini=false,initial){
    const el=marketNode;
    const shell=el('section',null,'seller-studio');
    shell.innerHTML=`<style>
.seller-studio{color:#fafafa;max-width:1120px;margin:18px auto;text-align:left;overflow-wrap:anywhere}
.seller-studio .ss-row{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.seller-studio button{cursor:pointer;background:#202024;border:1px solid #444;color:white;font:inherit;border-radius:10px;padding:10px 13px;width:auto}
.seller-studio button[aria-pressed=true],.seller-studio button:hover{background:#b91d32;border-color:#da3548}
.seller-studio .ss-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(345px,100%),1fr));gap:12px}
.seller-studio article,.seller-studio .member,.seller-studio details{background:#141416;border:1px solid #303036;border-radius:14px;padding:16px;min-width:0;margin:10px 0}
.seller-studio :is(input,textarea,select){max-width:100%;box-sizing:border-box;padding:10px;color:white;background:#202024;border:1px solid #555;border-radius:8px}
.seller-studio [hidden]{display:none!important}.seller-studio form{display:grid;gap:9px;min-width:0}
.seller-studio form :is(input:not([type=checkbox]),textarea,select){width:100%}
.seller-studio small{color:#ff909c}.seller-studio summary{cursor:pointer}.seller-studio p{margin:10px 0}
</style><small>CTIP / MARKETPLACE</small><h2>Seller Studio</h2><div class="ss-row"></div><div></div>`;
    root.replaceChildren(shell);
    const nav=shell.querySelector('.ss-row'),host=shell.lastElementChild;
    const tabs={home:'Overview',listings:'Listings',orders:'Orders',feedback:'Reviews'};
    function button(parent,title,fn){
        const b=el('button',title);b.type='button';b.onclick=fn;parent.append(b);return b;
    }
    async function sellerFetch(path,options={}){
        const headers={...options.headers};
        if(mini)await ensureSession();
        else{
            const {data:{session}}=await _supabase.auth.getSession();
            if(!session)throw Error('Sign in and link your CTIP account to open Seller Studio.');
            headers.Authorization='Bearer '+session.access_token;
        }
        const base=mini?'/miniapp/api/':'https://ctip-bot.onrender.com/api/ctip/';
        const res=await fetch(base+path,{...options,headers,cache:'no-store',credentials:mini?'same-origin':'omit'});
        if(!res.ok)throw Error(res.status>=500?'Could not load Seller Studio. Try again.':(await res.text()).slice(0,200)||'Request failed');
        return res;
    }
    async function read(path){return (await sellerFetch('market/product/'+path)).json();}
    async function draw(tab,sub='mine'){
        if(!shell.isConnected)return;
        if(tab==='orders'){tab='service';sub='inbox'}
        if(tab==='listings')tab='product';
        const orders=['inbox','active','orders','sales'].includes(sub);
        const parent=['home','feedback'].includes(tab)?tab:orders?'orders':'listings';
        for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.tab===parent));
        const panel=el('div','Loading…');host.replaceChildren(panel);
        if(parent==='orders'||parent==='listings'){
            const picker=el('select');picker.setAttribute('aria-label',orders?'Order type':'Listing type');
            for(const [id,title] of Object.entries({product:'Packs',service:'Creative services',beat:'Beats',mix:'Mix & master'}))
                picker.add(new Option(title,id,false,id===tab));
            picker.onchange=()=>draw(picker.value,orders?({product:'sales',service:'inbox'}[picker.value]||'orders'):'mine');
            host.prepend(picker);
        }
        try{
            if(tab==='home'){
                const {tasks,totals}=await read('overview');
                const actions=el('div',null,'ss-row'),grid=el('div',null,'ss-grid');
                panel.replaceChildren(el('h3','Open orders'),actions,el('p','Open disputes · '+count(tasks.disputes)),el('h3','Completed orders · all time'),grid);
                function count(n){return n===100?'100+':n}
                button(actions,'Service briefs · '+count(tasks.briefs),()=>draw('service','active'));
                button(actions,'Engineering · '+count(tasks.mixing),()=>draw('mix','orders'));
                button(actions,'Paid beats · '+count(tasks.beats),()=>draw('beat','orders'));
                marketStats(grid,totals,true);marketStats(grid,totals,false);
            }else if(tab==='product'||tab==='service'){
                const legacy=el('div');panel.replaceChildren(legacy);mountCategories(legacy,tab,mini,sub);
            }else if(tab==='beat')await sellerBeats(panel,sellerFetch,orders,sub==='upload');
            else if(tab==='mix')await mixing(panel,orders);
            else{
                const filter=el('select'),list=el('div');filter.setAttribute('aria-label','Review category');
                for(const [key,name] of Object.entries({'':'All reviews',product:'Packs',service:'Services',beat:'Beats',engineering:'Mix & master'}))filter.add(new Option(name,key));
                panel.replaceChildren(filter,list);
                const more=button(panel,'Load more',()=>load(false));
                async function load(reset){
                    more.disabled=filter.disabled=true;
                    if(reset)list.replaceChildren();
                    const offset=list.children.length;
                    try{
                        const page=await read('feedback?source='+filter.value+'&offset='+offset);
                        for(const item of page.items){
                            const card=el('article');
                            card.append(el('small',item.stars+' / 5 ★ · '+item.source+' · '+new Date(item.created_at).toLocaleDateString()),el('h3',item.title),el('p',item.comment||'Rating only'));
                            list.append(card);
                        }
                        if(!offset&&!page.items.length)list.append(el('p','No verified reviews yet.'));
                        more.hidden=!page.more;
                    }catch(e){if(panel.isConnected)alert(e.message)}
                    finally{more.disabled=filter.disabled=false}
                }
                filter.onchange=()=>load(true);await load(true);
            }
        }catch(e){panel.replaceChildren(el('p',e.message));button(panel,'Retry',()=>draw(tab,sub))}
    }
    async function mixing(panel,ordersOnly){
        if(mini)await ensureSession();
        const rows=await engineeringApi('/orders?view=engineer');
        if(!panel.isConnected)return;
        const editor=el('details');
        editor.innerHTML=`<summary>Manage engineering services</summary><form>
 <label>Service</label><select name="service_type" required><option value="mixing">Mixing</option><option value="mastering">Mastering</option><option value="mixing_mastering">Mixing + Mastering</option></select>
 <label>Pricing model</label><select name="pricing_mode" required><option value="fixed">Fixed price</option><option value="quote">Custom quote</option><option value="both">Fixed price + custom quote</option></select>
 <label>Fixed price (USD)</label><input name="fixed_price" type="number" min="0.01" max="100000" step="0.01" placeholder="25.00">
 <label>Description</label><textarea name="description" maxlength="700" placeholder="Describe your service…"></textarea>
 <button class="btn btn-fill" type="submit">PUBLISH / UPDATE SERVICE</button></form>`;
        const form=editor.querySelector('form');
        panel.replaceChildren(editor,el('h3','Engineering orders'));
        editor.open=!ordersOnly;editor.hidden=ordersOnly;
        const orders=rows.filter(o=>o.is_engineer);
        if(!orders.length)panel.append(el('p','No engineering orders yet.'));
        for(const o of orders){
            const card=el('article');
            card.append(el('small',o.status),el('h3',o.service_type.replaceAll('_',' ')),el('p',o.brief));
            button(card,'Manage order',()=> (mini?viewMiniEngineeringOrder:openEngineeringOrderDetails)(o.id,panel,()=>draw('mix','orders')));
            panel.append(card);
        }
        if(ordersOnly)return;
        form.hidden=true;
        await serviceManager(form,engineeringApi);
        if(!form.elements.is_active){editor.replaceChildren(el('p','Engineering settings unavailable. Check your Engineer role.'));return}
        form.hidden=false;
        form.onsubmit=async event=>{
            event.preventDefault();
            const d=Object.fromEntries(new FormData(form)),save=form.querySelector('button');
            save.disabled=true;
            try{
                await engineeringApi('/services',{method:'POST',body:JSON.stringify({...d,is_active:d.is_active!=='false',fixed_price:d.pricing_mode==='quote'?null:d.fixed_price})});
                if(panel.isConnected){alert('Service saved.');draw('mix')}
            }catch(e){alert(e.message)}finally{save.disabled=false}
        };
    }
    for(const [key,name] of Object.entries(tabs))button(nav,name,()=>draw(key)).dataset.tab=key;
    if(initial==='upload')draw('beat','upload');
    else if(initial==='engineering')draw('mix','orders');
    else if(initial==='product'||initial==='service')draw(initial,'publish');
    else draw(initial||'home');
}

async function sellerBeats(content,sellerFetch,ordersFirst,uploadFirst){
    const esc = value => String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
async function updateStudioBeat(beatId,form){
 if(!form.reportValidity())return;
 const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Saving…';
 const payload=Object.fromEntries(new FormData(form).entries());
 try{
  const res=await sellerFetch('studio/beats/'+encodeURIComponent(beatId)+'/edit',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!res.ok){const e=await res.json().catch(()=>({}));throw Error(e.message||'Could not update release');}
  await loadStudio();
 }catch(e){button.disabled=false;button.textContent='Save changes';alert(e.message);}
}

async function toggleBeatVisibility(beatId,button){
 button.disabled=true;button.textContent='Saving…';
 try{
  const res=await sellerFetch('studio/beats/'+encodeURIComponent(beatId)+'/visibility',{method:'POST',credentials:'same-origin'});
  if(!res.ok){const e=await res.json().catch(()=>({}));throw Error(e.message||'Could not update release');}
  await loadStudio();
 }catch(e){button.disabled=false;button.textContent='Try again';alert(e.message);}
}
async function loadStudio(){
 content.innerHTML='<div class="empty">Loading CTIP Studio…</div>';
 try{
  
  const res=await sellerFetch('studio',{credentials:'same-origin'});
  if(!res.ok){const e=await res.json().catch(()=>({}));throw Error(e.message||'Studio is available to approved Beatmakers.');}
  const data=await res.json(),s=data.stats||{},beats=data.beats||[],orders=data.orders||[];
  const beatCards=beats.map(b=>{
   const status=b.is_sold_exclusive?'Sold exclusively':(b.is_hidden?'Hidden':'Published');
   const action=b.is_hidden?'Show in Store':'Hide from Store';
   const editForm=b.is_sold_exclusive?'':'<details style="margin-top:10px"><summary class="open">Edit release details</summary><form class="edit-form" data-edit-beat="'+esc(b.id)+'" style="display:grid;gap:9px;margin-top:12px"><label>Title<input name="title" maxlength="80" required value="'+esc(b.title||'')+'"></label><label>Genre<input name="genre" maxlength="40" required value="'+esc(b.genre||'')+'"></label><label>BPM<input name="bpm" type="number" min="1" max="300" value="'+esc(b.bpm||'')+'"></label><label>Tags<input name="tags" maxlength="300" value="'+esc((b.tags||[]).join(', '))+'"></label><label>Lease price<input name="price_lease" type="number" min="0" max="100000" step="0.01" required value="'+esc(b.price_lease||'0')+'"></label><label>Exclusive price<input name="price_exclusive" type="number" min="0" max="100000" step="0.01" required value="'+esc(b.price_exclusive||'0')+'"></label><button class="play" type="submit">Save changes</button></form></details>';
   return '<article class="card member"><h3>'+esc(b.title||'Untitled')+'</h3><div class="roles">'+esc(b.genre||'Various')+(b.bpm?' · '+esc(b.bpm)+' BPM':'')+'</div><div class="meta"><span class="pill">'+esc(status)+'</span></div><p class="bio">Lease $'+esc(b.price_lease||'—')+' · Exclusive $'+esc(b.price_exclusive||'—')+'</p>'+(b.is_sold_exclusive?'<p class="sub">This release is locked after exclusive sale.</p>':'<button class="play" data-toggle-beat="'+esc(b.id)+'">'+action+'</button>')+editForm+'</article>';
  }).join('');
  const orderCards=orders.map(o=>'<article class="card member"><h3>'+esc(o.title||'Beat order')+'</h3><div class="roles">Buyer: '+esc(o.buyer||'CTIP Member')+'</div><div class="meta"><span class="pill">'+esc((o.license_type||'').toUpperCase())+'</span><span class="pill">'+esc(o.status||'unknown')+'</span></div><p class="bio">$'+esc(o.amount)+' '+esc(o.currency||'USD')+'</p><div class="sub">'+esc(o.created_at||'')+'</div></article>').join('');
  const upload='<section class="card member" style="margin-top:16px"><div class="eyebrow">NEW RELEASE</div><h3 style="margin:8px 0">Upload a beat</h3><p class="bio">Upload a preview and the clean audio file. Both are stored in private CTIP storage.</p><form id="studio-upload-form" style="display:grid;gap:9px"><label>Title<input name="title" maxlength="80" required></label><label>Genre<input name="genre" maxlength="40" required></label><label>BPM<input name="bpm" type="number" min="1" max="300"></label><label>Key<input name="musical_key" maxlength="20"></label><label>Tags<input name="tags" maxlength="300"></label><label>Lease price (USD)<input name="price_lease" type="number" min="0" max="100000" step="0.01" required></label><label>Exclusive price (USD)<input name="price_exclusive" type="number" min="0" max="100000" step="0.01" required></label><label>Preview audio<input name="preview_file" type="file" accept="audio/*" required></label><label>Clean audio<input name="clean_file" type="file" accept="audio/*" required></label><label>Cover (optional)<input name="cover_file" type="file" accept="image/jpeg,image/png,image/webp"></label><button class="play" type="submit">Publish release</button></form><div class="sub">Limits: 20 MB per audio file, 5 MB cover. Exclusive price must be at least Lease.</div></section>';

  const releases='<h3>My beats · latest 100</h3><div class="ss-grid">'+(beatCards||'<p>No beats yet.</p>')+'</div>';
  const sales='<h3>Beat orders · latest 50</h3><div class="ss-grid">'+(orderCards||'<p>No incoming orders yet.</p>')+'</div>';
  content.innerHTML=ordersFirst?sales:'<details class="hub-more" '+(uploadFirst?'open':'')+'><summary>+ Upload beat</summary>'+upload+'</details>'+releases;
  content.querySelectorAll('[data-toggle-beat]').forEach(btn=>btn.addEventListener('click',()=>toggleBeatVisibility(btn.dataset.toggleBeat,btn)));
  content.querySelectorAll('[data-edit-beat]').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();updateStudioBeat(form.dataset.editBeat,form);}));
  const uploadForm=content.querySelector('#studio-upload-form');
  if(uploadForm)uploadForm.addEventListener('submit',async event=>{
   event.preventDefault();if(!uploadForm.reportValidity())return;
   const button=uploadForm.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Uploading…';
   try{
    const uploadRes=await sellerFetch('studio/upload',{method:'POST',credentials:'same-origin',body:new FormData(uploadForm)});
    if(!uploadRes.ok){const e=await uploadRes.json().catch(()=>({}));throw Error(e.message||'Upload failed');}
    const result=await uploadRes.json();alert('Release published: '+result.title);await loadStudio();
   }catch(e){button.disabled=false;button.textContent='Publish release';alert(e.message);}
  });
 }catch(e){content.innerHTML='<div class="empty">'+esc(e.message||'Could not load CTIP Studio.')+'</div>';}
}
await loadStudio();
}

function initHub(mini){
 const site=!mini;
 const tr = site && window.ctipText ? window.ctipText : value => value;
 const el = (tag, text, cls) => marketNode(tag, tr(text), cls);
 const groups=mini?{
 home:{home:'Home',about:'About'},store:{store:'Store',engineering:'Services',requests:'Requests'},
 community:{community:'Network',collaborations:'Collabs',messages:'Messages'},
 account:{account:'Profile',studio:'Seller Studio',orders:'Orders',wallet:'Wallet'}
 }:{
 home:{home:'Home',feed:'Posts',event:'Events',apply:'Join'},
 'ctip-store':{'ctip-store':'Store',engineering:'Services',requests:'Requests'},
 network:{network:'Network',collabs:'Collabs',messages:'Messages'},
 profile:{profile:'Profile',seller:'Seller Studio'}
 };
 const [home,market,community,profile]=Object.keys(groups),studio=mini?'studio':'seller';
 const bar=el('nav',null,'hub-bar'),sub=el('div',null,'hub-sub'),tools=el('div',null,'hub-tools');
 const paths={Home:'M3 10 12 3l9 7v11h-6v-8H9v8H3Z',Market:'M4 8h16l1 13H3ZM8 10V7a4 4 0 0 1 8 0v3',Create:'M12 5v14M5 12h14',Community:'M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21a8 7 0 0 1 16 0M18 5q6 4 0 7l4 5',Profile:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0Z',Menu:'M4 6h16M4 12h16M4 18h16',Messages:'M3 4h18v13H9l-6 4Z',Alerts:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 21h4'};
 function btn(parent,name,fn,icon=false){
  const label=parent===bar || parent===tools || parent===sub || dialog.contains(parent) ? tr(name) : name;
  const b=el('button');b.type='button';b.title=label;b.setAttribute('aria-label',label);
  if(icon)b.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
  b.append(marketNode('span',label));b.onclick=fn;parent.append(b);return b;
 }
 const header=document.querySelector(mini?'header.top':'body>header');
 header.children[0].after(tools);document.body.append(bar);
 const main=document.querySelector('main');
 if(mini)main.before(sub);else main.prepend(sub);
 const dialog=el('dialog',null,'hub-dialog');document.body.append(dialog);
 function go(id,option){
  if(dialog.open)dialog.close();
  if((id==='messages'&&site)||id==='collabs'){
   showPage('profile');
   const target=document.getElementById(id==='messages'?'ctip-messages-panel':'ctip-collaborations-panel');
   if(target.hidden)document.getElementById('ctip-account-link-panel').scrollIntoView();
   else target.scrollIntoView();
   return;
  }
  if(mini)switchTab(id,option);else showPage(id,option);
 }
 if(site)btn(bar,'Menu',()=>document.body.classList.toggle('slim'),true);
 for(const [name,id] of Object.entries({Home:home,Market:market,Create:'create',Community:community,Profile:profile})){
  btn(bar,name,id==='create'?create:()=>go(id),true).dataset.group=id;
 }
 btn(tools,'Messages',()=>go('messages'),true);
 btn(tools,'Alerts',()=>go(community,'notifications'),true);
 async function identity(){
  try{
   const a=mini?(await ensureSession()).account:await accountLinkRequest('/link-status');
   const roles=(a.ctip_roles||a.roles||[]).map(r=>r.toLowerCase());
   return {name:a.ctip_name||a.name,linked:!!(a.public_id||a.ctip_id),roles,has:r=>roles.includes(r)||roles.includes('admin')};
  }catch{return {roles:[],has:()=>false}}
 }
 async function create(){
  dialog.replaceChildren(el('h2','Create'));btn(dialog,'Close ×',()=>dialog.close()).className='hub-close';
  const menu=el('div','Checking profile…');dialog.append(menu);dialog.showModal();
  const a=await identity();menu.replaceChildren();
  const add=(name,id,option)=>btn(menu,name,()=>go(id,option));
  if(a.linked){
   if(a.has('beatmaker'))add('Upload beat',studio,'upload');
   if(a.roles.length){add('Publish pack',studio,'product');add('Offer service',studio,'service')}
   if(a.has('engineer'))add('Mix & master',studio,'mix');
   if(a.has('artist'))add('Create request','requests','new');
   add('Start collaboration',mini?'collaborations':'collabs');
  }else menu.append(el('p','Sign in and connect your CTIP ID to publish.'));
  if(site&&['artist','admin'].includes(window.userRole))btn(menu,'Publish release',()=>{go(profile);document.getElementById('publish-heading').scrollIntoView()});
  add('Profile & roles',profile);
 }
 async function dashboard(root){
  const box=el('section',null,'hub-home');root.replaceChildren(box);
  box.append(el('small','CTIP / MORE THAN MUSIC'),el('h1','Find your sound.'),el('p','Open beta preview · Accounts by invitation only. No real payments. Test credits have no cash value.'));
  const a=await identity();if(!box.isConnected)return;
  if(a.linked)box.lastChild.textContent=site && window.ctipRu ? 'Добро пожаловать'+(a.name?', '+a.name:'')+'!' : 'Welcome, '+(a.name||'creator')+'.';
  const grid=el('div',null,'hub-grid');box.append(grid);
  function tile(title,desc,id,option){
   const b=btn(grid,tr(title),()=>go(id,option));b.append(el('small',tr(desc)+' ↗'));return b;
  }
  if(a.has('engineer'))tile('Engineering','Manage client orders',studio,'engineering');
  if(a.has('beatmaker'))tile('Beat requests','Find artists looking for beats','requests');
  if(a.has('artist')||!a.linked){tile('Explore beats','Preview the catalog',market);tile('Find a creator','Browse services','engineering')}
  if(a.linked&&a.roles.length)tile('Seller Studio','Sales, tasks and reviews',studio);
  tile('Community','Discover members',community);
  if(!a.linked)tile('Member access','Sign in or link an invited account',profile);
  const preview=el('a','Explore the ecosystem ↗');preview.href=mini?'/hub-preview':'/ecosystem-preview.html';box.append(preview);
  if(!a.linked||!a.roles.length){
   try{
    const res=await fetch(marketBase('product')+'catalog?view=catalog');
    if(!res.ok||!box.isConnected)return;
    const {items}=await res.json();
    if(!items?.length)return;
    const recent=el('div',null,'hub-grid');
    box.append(el('h3','New in Store'),recent);
    for(const item of items.slice(0,3)){
     const b=btn(recent,item.title,()=>{
      go(market);
      const scope=document.getElementById(mini?'content':market);
      scope.querySelector('[data-panel="catalog"]')?.click();
      const f=scope.querySelector('.ms-filter');
      if(f&&/^[a-zA-Z0-9 .-]{1,80}$/.test(item.title)){f.elements.q.value=item.title;f.requestSubmit()}
     });
     b.append(marketNode('small',item.name||'CTIP creator'));
    }
   }catch{}
   return;
  }
  try{
   const headers={};
   if(site)headers.Authorization='Bearer '+(await _supabase.auth.getSession()).data.session.access_token;
   const res=await fetch(marketBase('product')+'overview',{headers,cache:'no-store'});
   if(!res.ok||!box.isConnected)return;
   const {tasks,totals}=await res.json();
   const n=x=>x===100?'100+':x;
   const stats=el('div',null,'hub-stats');
   stats.append(el('small','YOUR WORK'),el('p',totals.reduce((sum,t)=>sum+Number(t.paid)+Number(t.free),0)+tr(' completed orders · ')+n(tasks.briefs)+tr(' active briefs · ')+n(tasks.mixing)+tr(' engineering orders')));
   btn(stats,'View orders →',()=>go(studio,'orders'));grid.before(stats);
  }catch{}
 }
 window.hubPage=(id,option)=>{
  const key=id==='request-detail'?'requests':id;
  const group=Object.keys(groups).find(g=>key in groups[g]);
  for(const b of bar.children)b.setAttribute('aria-current',group===b.dataset.group?'page':'false');
  sub.replaceChildren();
  for(const [dest,label] of Object.entries(groups[group]||{}))btn(sub,label,()=>go(dest)).setAttribute('aria-current',dest===key?'page':'false');
  window.scrollTo(0,0);
  if(id==='home')dashboard(mini?content:document.getElementById('home'));
  if(site&&id==='requests')document.querySelector('.request-create-panel').open=option==='new';
 };
 if(site){
  window.hubPage('home');
  _supabase.auth.onAuthStateChange?.(event=>{
   if(event==='SIGNED_OUT'){
    dialog.close();
    document.getElementById('seller').replaceChildren();
    document.getElementById('home').replaceChildren();
    setTimeout(()=>showPage('home'),0);
   }else if(event==='SIGNED_IN'&&document.getElementById('home').classList.contains('active')){
    setTimeout(()=>dashboard(document.getElementById('home')),0);
   }
  });
 }
}
