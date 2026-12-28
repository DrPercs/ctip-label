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
            const added=Array.from(grid.children).slice(start);
            if(library)page.items.forEach((x,i)=>marketReview(added[i],'product','beat',x));
            else void marketCardExtras(service?'service':'product',service?'engineering':'beat',page.items,added);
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

// Category navigation shared by the website and Telegram.
function mountCategories(legacy, kind, mini = false) {
    if (!legacy) return;
    const product = kind === 'product';
    const categories = product ?
        {loops:'Loops',samples:'Samples',drum_kits:'Drum kits',presets:'Presets',projects:'Project files',resources:'Resources',bundles:'Bundles'} :
        {audio:'Audio',design:'Design',video:'Video',media:'Media',promotion:'Promotion',management:'Management',studio:'Studio',events:'Live & events'};
    const labels = product ?
        {legacy:'Beats',catalog:'Packs',history:'My downloads',sales:'Sales',mine:'My packs',stats:'Seller stats',publish:'+ Publish pack'} :
        {legacy:'Mix & master',catalog:'Creative services',history:'Sent briefs',inbox:'Received briefs',mine:'My listings',stats:'Seller stats',publish:'+ Offer service'};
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
    let revision=0;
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
            items.append(el);
        }
        let start=0,params='',seq=0;
        async function load(reset){
            const current=++seq;
            if(reset){
                start=0;items.replaceChildren();
                params=browse?new URLSearchParams(new FormData(view.querySelector('.ms-filter'))).toString():'';
            }
            more.disabled=true;say('Loading…');
            try{
                const page=await api((browse?tab:'history')+'?view='+tab+'&offset='+start+'&'+params);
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
    draw('legacy');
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
        if(source===kind)el.querySelector('.ms-controls').before(box);else el.append(box);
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
