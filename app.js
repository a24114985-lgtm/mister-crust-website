/* ============================================================================
   MISTER_CRUST — app.js — COMPLETE PRODUCTION LOGIC
   ----------------------------------------------------------------------------
   ★ SUPABASE SETUP — Paste this ENTIRE SQL block into Supabase Dashboard
     → SQL Editor → New Query → Run. Sirf ek baar chalana hai.

   -- 1) TABLES
   create extension if not exists "pgcrypto";

   create table if not exists public.content (
     id uuid primary key default gen_random_uuid(),
     type text not null check (type in ('menu_item','category','deal','menu_card','update','review','settings')),
     title text,
     description text,
     price numeric default 0,
     old_price numeric,
     image_url text,
     video_url text,
     category text,
     rating int default 5,
     status text default 'active',
     is_active boolean default true,
     badge text,
     sort_order int default 0,
     metadata jsonb default '{}'::jsonb,
     created_at timestamptz default now(),
     updated_at timestamptz default now()
   );

   create table if not exists public.admin_owners (
     id uuid primary key default gen_random_uuid(),
     user_id uuid unique not null,
     email text,
     created_at timestamptz default now()
   );

   create index if not exists idx_content_type on public.content(type);
   create index if not exists idx_content_active on public.content(is_active);
   create index if not exists idx_content_status on public.content(status);

   -- 2) ENABLE RLS
   alter table public.content enable row level security;
   alter table public.admin_owners enable row level security;

   -- 3) PUBLIC READ: sirf active / approved
   drop policy if exists "public read active content" on public.content;
   create policy "public read active content" on public.content
     for select using (
       (is_active = true and type in ('menu_item','category','deal','menu_card','update','settings'))
       or (type = 'review' and status = 'approved')
     );

   -- 4) ANON INSERT: sirf review with status = 'pending'
   drop policy if exists "anon insert pending review" on public.content;
   create policy "anon insert pending review" on public.content
     for insert with check (type = 'review' and status = 'pending');

   -- 5) OWNER CRUD: sirf jinka UID admin_owners me hai
   drop policy if exists "owner full access content" on public.content;
   create policy "owner full access content" on public.content
     for all using (
       auth.uid() in (select user_id from public.admin_owners)
     ) with check (
       auth.uid() in (select user_id from public.admin_owners)
     );

   -- 6) ADMIN_OWNERS: owner khud apni row dekh sakta hai, koi public read nahi
   drop policy if exists "owner read own admin row" on public.admin_owners;
   create policy "owner read own admin row" on public.admin_owners
     for select using (auth.uid() = user_id);
   drop policy if exists "owner insert own admin row" on public.admin_owners;
   create policy "owner insert own admin row" on public.admin_owners
     for insert with check (auth.uid() = user_id);

   -- 7) updated_at auto-update
   create or replace function public.touch_updated_at() returns trigger as $$
   begin new.updated_at = now(); return new; end; $$ language plpgsql;
   drop trigger if exists trg_content_updated on public.content;
   create trigger trg_content_updated before update on public.content
     for each row execute function public.touch_updated_at();

   -- 8) SEED: Settings + Menu Card + Categories (optional, ek baar)
   insert into public.content (type, title, is_active, metadata) values
   ('settings','Store Settings', true,
     '{"whatsappNumber":"923001234567","address":"Main Bazaar Road, Gojra, Punjab, Pakistan","mapsLink":"https://maps.google.com/?q=Mister+Crust+Gojra","deliveryRadiusKm":8,"minOrder":500,"maxOrder":20000,"deliveryFee":150,"freeDeliveryAbove":3000,"hours":{"monday":{"open":"12:00","close":"23:00","closed":false},"tuesday":{"open":"12:00","close":"23:00","closed":false},"wednesday":{"open":"12:00","close":"23:00","closed":false},"thursday":{"open":"12:00","close":"23:00","closed":false},"friday":{"open":"14:00","close":"23:30","closed":false},"saturday":{"open":"12:00","close":"23:30","closed":false},"sunday":{"open":"12:00","close":"23:30","closed":false}}}'
   ) on conflict do nothing;

   ----------------------------------------------------------------------------
   ★ OWNER ACCOUNT BANANA (IMPORTANT):
   1. Supabase Dashboard → Authentication → Providers → Email ON rakho.
   2. Authentication → Users → Add User → owner ka Email + Password banao.
      ⚠️ "Confirm email" ko OFF / Auto-confirm ON rakho taake login turant ho.
   3. SQL Editor me us user ka UID daal kar owner banao:
      insert into public.admin_owners (user_id, email)
      values ('PASTE-OWNER-UID-HERE', 'owner@mister crust.com');
      UID kahan milega? Authentication → Users → user par click → UID copy.
   4. Authentication → Signups → "Allow new users to sign up" ko OFF kar do.
      Taake koi aur admin account na bana sake.
   5. Kabhi bhi service_role key frontend me mat daalo. Sirf anon key use hoti hai.

   ★ CUSTOM DOMAIN:
   Netlify / Vercel / Hostinger par ye 4 files + hero.jpg + logo.jpg upload karo.
   Domain → DNS me CNAME / A record set karo. SSL auto ON rakho.
   ============================================================================ */

(function(){
"use strict";
const CFG = window.MISTER_CRUST_CONFIG || {};
const FALLBACK = CFG.fallback || { categories:[], menu:[], deals:[], updates:[], reviews:[], menuCard:{} };
const LS_KEY = "mister_crust_demo_v1";
const CART_KEY = "mister_crust_cart_v1";

/* ---------- Helpers ---------- */
const $ = (s, r=document)=>r.querySelector(s);
const $$ = (s, r=document)=>Array.from(r.querySelectorAll(s));
const esc = (s)=>String(s==null?"":s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = (n)=> CFG.currencySymbol + Number(n||0).toLocaleString("en-PK");
const fmtTime = (t)=>{ if(!t) return ""; let [h,m]=t.split(":").map(Number); let ap=h>=12?"PM":"AM"; h=h%12||12; return `${h}:${String(m).padStart(2,"0")} ${ap}`; };
const todayKey = ()=>["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][new Date().getDay()];
function toast(msg){ const el=$("#toast"); el.textContent=msg; el.hidden=false; clearTimeout(el._t); el._t=setTimeout(()=>el.hidden=true,2600); }

/* ---------- State ---------- */
let isDemo = !CFG.supabaseUrl || CFG.supabaseUrl==="SUPABASE_URL" || !CFG.supabaseAnonKey || CFG.supabaseAnonKey==="SUPABASE_ANON_KEY";
let sb = null;
let categories = [...(FALLBACK.categories||[])];
let menuItems = [...(FALLBACK.menu||[])];
let deals = [...(FALLBACK.deals||[])];
let updates = [...(FALLBACK.updates||[])];
let reviews = [...(FALLBACK.reviews||[])];
let settings = {
  whatsappNumber: CFG.whatsappNumber, address: CFG.address, mapsLink: CFG.mapsLink,
  deliveryRadiusKm: CFG.deliveryRadiusKm, minOrder: CFG.minOrder, maxOrder: CFG.maxOrder,
  deliveryFee: CFG.deliveryFee, freeDeliveryAbove: CFG.freeDeliveryAbove, hours: CFG.hours
};
let menuCardUrl = (FALLBACK.menuCard && FALLBACK.menuCard.image_url) || CFG.menuCardImage || CFG.heroImage || "hero.jpg";
let activeCategory = "all";
let searchQuery = "";
let sortMode = "featured";
let cart = {}; // id -> qty (prefix: menu: / deal:)
let currentUser = null;
let adminTab = "menu";

/* ---------- Local Demo Store ---------- */
function loadDemoStore(){
  try{ const raw=localStorage.getItem(LS_KEY); if(!raw) return; const d=JSON.parse(raw);
    if(d.categories) categories=d.categories; if(d.menu) menuItems=d.menu; if(d.deals) deals=d.deals;
    if(d.updates) updates=d.updates; if(d.reviews) reviews=d.reviews; if(d.settings) settings={...settings,...d.settings};
    if(d.menuCardUrl) menuCardUrl=d.menuCardUrl;
  }catch(e){}
}
function saveDemoStore(){
  if(!isDemo) return;
  try{ localStorage.setItem(LS_KEY, JSON.stringify({categories,menu:menuItems,deals,updates,reviews,settings,menuCardUrl})); }catch(e){}
}
function loadCart(){ try{ cart=JSON.parse(localStorage.getItem(CART_KEY)||"{}")||{}; }catch(e){ cart={}; } }
function saveCart(){ try{ localStorage.setItem(CART_KEY, JSON.stringify(cart)); }catch(e){} }

/* ---------- Supabase ---------- */
function initSupabase(){
  if(isDemo) return;
  try{
    if(window.supabase && window.supabase.createClient){
      sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    } else { isDemo=true; }
  }catch(e){ isDemo=true; }
}
async function fetchContent(type){
  if(isDemo || !sb) return null;
  const { data, error } = await sb.from("content").select("*").eq("type", type).order("sort_order",{ascending:true}).order("created_at",{ascending:false});
  if(error){ console.warn("Supabase fetch",type,error.message); return null; }
  return data||[];
}
function mapRow(r){
  const m = r.metadata||{};
  return {
    id: r.id, title: r.title, description: r.description, price: Number(r.price||0),
    old_price: r.old_price!=null?Number(r.old_price):null,
    image_url: r.image_url, video_url: r.video_url, category: r.category||m.category||"",
    rating: r.rating||m.rating||5, status: r.status, is_active: r.is_active,
    badge: r.badge||m.badge||m.tag||"", tag: m.tag||r.badge||"", slug: m.slug||"",
    sort_order: r.sort_order||0, created_at: r.created_at, metadata: m
  };
}
async function loadFromSupabase(){
  if(isDemo || !sb) return;
  try{
    const [cats, menu, dl, ups, revs, cards, setRows] = await Promise.all([
      fetchContent("category"), fetchContent("menu_item"), fetchContent("deal"),
      fetchContent("update"), fetchContent("review"), fetchContent("menu_card"), fetchContent("settings")
    ]);
    if(cats && cats.length) categories = cats.map(mapRow);
    if(menu && menu.length) menuItems = menu.map(mapRow);
    if(dl && dl.length) deals = dl.map(mapRow);
    if(ups) updates = ups.map(mapRow);
    if(revs) reviews = revs.map(mapRow);
    if(cards && cards.length && cards[0].image_url) menuCardUrl = cards[0].image_url;
    if(setRows && setRows.length){
      const m = setRows[0].metadata||{};
      settings = {...settings, ...m, hours: m.hours||settings.hours};
    }
  }catch(e){ console.warn(e); }
}
async function sbInsert(type, payload){
  const { data, error } = await sb.from("content").insert([{ type, ...payload }]).select().single();
  if(error) throw error; return data;
}
async function sbUpdate(id, payload){
  const { error } = await sb.from("content").update(payload).eq("id", id);
  if(error) throw error;
}
async function sbDelete(id){
  const { error } = await sb.from("content").delete().eq("id", id);
  if(error) throw error;
}

/* ---------- Render: Static Settings ---------- */
function renderSettings(){
  $("#addressText").textContent = settings.address||"";
  $("#addressLine").textContent = settings.address||"";
  $("#radiusText").textContent = (settings.deliveryRadiusKm||8)+" km tak";
  $("#minOrderText").textContent = money(settings.minOrder||500);
  $("#maxOrderText").textContent = money(settings.maxOrder||20000);
  $("#feeText").textContent = money(settings.deliveryFee||150)+" • "+money(settings.freeDeliveryAbove||3000)+" se upar FREE";
  $("#minMaxText").textContent = `Min order ${money(settings.minOrder||500)} • Max order ${money(settings.maxOrder||20000)} • Delivery radius ${settings.deliveryRadiusKm||8} km`;
  const maps = $("#mapsBtn"); if(maps) maps.href = settings.mapsLink||"#";
  const wa = $("#drawerWhatsApp"); if(wa) wa.href = `https://wa.me/${settings.whatsappNumber}?text=${encodeURIComponent("Assalam-o-Alaikum Mister Crust! Mujhe order karna hai.")}`;
  const fw = $("#footerWhatsApp"); if(fw) fw.href = `https://wa.me/${settings.whatsappNumber}`;
  $("#footerAddress").textContent = settings.address||"";
  $("#menuCardImg").src = menuCardUrl||"hero.jpg";
  $("#menuCardImg").onerror = function(){ this.onerror=null; this.src="https://images.unsplash.com/photo-1513104890138-7c749659a591?w=1200&q=80&auto=format&fit=crop"; };
  // Hours
  const order = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
  const names = {monday:"Monday",tuesday:"Tuesday",wednesday:"Wednesday",thursday:"Thursday",friday:"Friday",saturday:"Saturday",sunday:"Sunday"};
  const tk = todayKey();
  $("#hoursList").innerHTML = order.map(k=>{
    const h=(settings.hours||{})[k]||{open:"12:00",close:"23:00",closed:false};
    return `<div class="hour-row ${k===tk?"today":""}"><span>${names[k]} ${k===tk?"• Today":""}</span><b>${h.closed?"Closed":fmtTime(h.open)+" – "+fmtTime(h.close)}</b></div>`;
  }).join("");
  const th = (settings.hours||{})[tk]||{};
  $("#drawerHours").textContent = th.closed ? "Aaj Closed Hai" : `Open Today • ${fmtTime(th.open)} – ${fmtTime(th.close)}`;
  $("#footerHours").textContent = th.closed ? "Aaj Closed" : `Aaj: ${fmtTime(th.open)} – ${fmtTime(th.close)}`;
  // Open badge
  const now = new Date(); const mins = now.getHours()*60+now.getMinutes();
  const toM = (t)=>{ const [h,m]=String(t).split(":").map(Number); return h*60+m; };
  let isOpen=false; if(!th.closed && mins>=toM(th.open) && mins<=toM(th.close)) isOpen=true;
  const badge=$("#openBadge"); badge.textContent = isOpen ? "● Abhi OPEN Hai — Order Karo!" : "● Abhi Closed Hai — Kal Order Kar Sakte Ho";
  badge.className = "open-badge " + (isOpen?"open":"closed");
  $("#callBtn").href = "tel:+" + (settings.whatsappNumber||"");
}

/* ---------- Render: Menu ---------- */
function renderCategories(){
  const wrap=$("#categoryChips");
  const cats = categories.filter(c=>c.is_active!==false);
  let html = `<button data-cat="all" class="${activeCategory==="all"?"active":""}">✨ All Items</button>`;
  html += cats.map(c=>{
    const key = c.slug||c.category||c.title;
    return `<button data-cat="${esc(key)}" class="${activeCategory===key?"active":""}">${esc(c.title)}</button>`;
  }).join("");
  wrap.innerHTML=html;
  $$("button",wrap).forEach(b=>b.addEventListener("click",()=>{
    activeCategory=b.dataset.cat; renderCategories(); renderMenu();
    document.getElementById("menu").scrollIntoView({behavior:"smooth"});
  }));
}
function filteredMenu(){
  let list = menuItems.filter(i=>i.is_active!==false);
  if(activeCategory!=="all"){
    list=list.filter(i=>{
      const catSlug = (i.category||"").toLowerCase();
      const catObj = categories.find(c=>(c.slug||c.title||"").toLowerCase()===activeCategory.toLowerCase() || (c.title||"").toLowerCase()===activeCategory.toLowerCase());
      if(catObj){
        const title=(catObj.title||"").toLowerCase(); const slug=(catObj.slug||"").toLowerCase();
        return catSlug===slug || catSlug===title || catSlug===(catObj.id||"");
      }
      return catSlug===activeCategory.toLowerCase();
    });
  }
  if(searchQuery){
    const q=searchQuery.toLowerCase();
    list=list.filter(i=>((i.title||"")+" "+(i.description||"")+" "+(i.category||"")).toLowerCase().includes(q));
  }
  if(sortMode==="price-low") list=[...list].sort((a,b)=>a.price-b.price);
  else if(sortMode==="price-high") list=[...list].sort((a,b)=>b.price-a.price);
  else if(sortMode==="name") list=[...list].sort((a,b)=>String(a.title).localeCompare(String(b.title)));
  else list=[...list].sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
  return list;
}
function renderMenu(){
  const list=filteredMenu();
  const grid=$("#menuGrid");
  $("#menuEmpty").hidden = list.length>0;
  grid.innerHTML = list.map(item=>{
    const img = item.image_url || "hero.jpg";
    const tag = item.tag||item.badge||"";
    return `<article class="menu-card">
      <img src="${esc(img)}" alt="${esc(item.title)}" loading="lazy" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800&q=80&auto=format&fit=crop'">
      <div class="menu-card-body">
        ${tag?`<span class="card-tag">${esc(tag)}</span>`:""}
        <h3>${esc(item.title)}</h3>
        <p>${esc(item.description||"")}</p>
        <div class="card-foot"><span class="price">${money(item.price)}</span><button class="add-btn" data-add="menu:${esc(item.id)}">+ Add</button></div>
      </div>
    </article>`;
  }).join("");
  $$("[data-add]",grid).forEach(b=>b.addEventListener("click",()=>addToCart(b.dataset.add)));
}
function renderDeals(){
  const list=deals.filter(d=>d.is_active!==false);
  const grid=$("#dealsGrid");
  if(!list.length){ grid.innerHTML=`<p class="empty">Abhi koi deal active nahi hai. Menu se order karo.</p>`; return; }
  grid.innerHTML=list.map(d=>{
    const img=d.image_url||"hero.jpg";
    const save = d.old_price && d.old_price>d.price ? `Save ${money(d.old_price-d.price)}` : (d.badge||"Deal");
    return `<article class="deal-card">${d.badge?`<span class="deal-badge">${esc(d.badge)}</span>`:""}<img src="${esc(img)}" alt="${esc(d.title)}" loading="lazy" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800&q=80&auto=format&fit=crop'"><div class="deal-body"><h3>${esc(d.title)}</h3><p>${esc(d.description||"")}</p><div class="deal-price"><b>${money(d.price)}</b>${d.old_price?`<s>${money(d.old_price)}</s>`:""}<span>${esc(save)}</span></div><button class="btn btn-primary btn-block" data-add="deal:${esc(d.id)}">Add Deal to Order →</button></div></article>`;
  }).join("");
  $$("[data-add]",grid).forEach(b=>b.addEventListener("click",()=>addToCart(b.dataset.add)));
}
function renderUpdates(){
  const list=updates.filter(u=>u.is_active!==false);
  const grid=$("#updatesGrid");
  if(!list.length){ grid.innerHTML=`<p class="empty">Abhi koi update nahi hai.</p>`; return; }
  grid.innerHTML=list.map(u=>{
    let media="";
    if(u.video_url) media=`<video src="${esc(u.video_url)}" controls preload="none"></video>`;
    else if(u.image_url) media=`<img src="${esc(u.image_url)}" alt="${esc(u.title)}" loading="lazy">`;
    const date = u.created_at ? new Date(u.created_at).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}) : "";
    return `<article class="update-card">${media}<div><small>${esc(date)}</small><h3>${esc(u.title)}</h3><p>${esc(u.description||"")}</p></div></article>`;
  }).join("");
}
function renderReviews(){
  const approved = reviews.filter(r=> (r.status||"approved")==="approved");
  const grid=$("#reviewsList");
  if(!approved.length){ grid.innerHTML=`<p class="empty">Abhi koi review nahi hai. Pehla review tum likho!</p>`; }
  else{
    grid.innerHTML=approved.map(r=>{
      const stars="★".repeat(Math.max(1,Math.min(5,Number(r.rating||5)))) + "☆".repeat(5-Math.max(1,Math.min(5,Number(r.rating||5))));
      const date = r.created_at ? new Date(r.created_at).toLocaleDateString("en-GB",{day:"numeric",month:"short"}) : "";
      return `<div class="review-card"><div style="display:flex;justify-content:space-between;align-items:center"><strong>${esc(r.title||"Customer")}</strong><span class="stars">${stars}</span></div><p>${esc(r.description||"")}</p><small>${esc(date)}</small></div>`;
    }).join("");
  }
  const avg = approved.length ? (approved.reduce((s,r)=>s+Number(r.rating||5),0)/approved.length) : 4.9;
  $("#avgRating").textContent = avg.toFixed(1);
  $("#avgStars").textContent = "★".repeat(Math.round(avg)) + "☆".repeat(5-Math.round(avg));
  $("#reviewCountText").textContent = `${approved.length} verified reviews`;
}

/* ---------- Cart ---------- */
function findItem(key){
  const [type,id]=String(key).split(":");
  if(type==="deal") return deals.find(d=>String(d.id)===String(id));
  return menuItems.find(m=>String(m.id)===String(id));
}
function cartEntries(){ return Object.entries(cart).map(([key,qty])=>({key, qty, item:findItem(key)})).filter(e=>e.item); }
function cartSubtotal(){ return cartEntries().reduce((s,e)=>s+Number(e.item.price||0)*e.qty,0); }
function addToCart(key){
  cart[key]=(cart[key]||0)+1; saveCart(); renderCart(); toast("Added to order ✓");
}
function setQty(key, qty){
  if(qty<=0) delete cart[key]; else cart[key]=qty; saveCart(); renderCart();
}
function renderCart(){
  const entries=cartEntries();
  const wrap=$("#cartItems");
  const count=entries.reduce((s,e)=>s+e.qty,0);
  $("#cartCount").textContent=count;
  $("#floatingCount").textContent=`${count} item${count!==1?"s":""}`;
  if(!entries.length){
    wrap.innerHTML=`<div class="empty" style="margin:0">Cart khaali hai. Menu se koi tasty item add karo 🍕</div>`;
  } else {
    wrap.innerHTML=entries.map(e=>{
      const img=e.item.image_url||"hero.jpg";
      return `<div class="cart-item"><img src="${esc(img)}" alt="" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1513104890138-7c749659a591?w=200&q=70&auto=format&fit=crop'"><div class="cart-item-info"><strong>${esc(e.item.title)}</strong><span>${money(e.item.price)} each</span></div><div class="qty"><button data-dec="${esc(e.key)}">−</button><b>${e.qty}</b><button data-inc="${esc(e.key)}">+</button></div><strong>${money(e.item.price*e.qty)}</strong></div>`;
    }).join("");
    $$("[data-inc]",wrap).forEach(b=>b.addEventListener("click",()=>setQty(b.dataset.inc,(cart[b.dataset.inc]||0)+1)));
    $$("[data-dec]",wrap).forEach(b=>b.addEventListener("click",()=>setQty(b.dataset.dec,(cart[b.dataset.dec]||0)-1)));
  }
  const sub=cartSubtotal();
  const min=Number(settings.minOrder||0), max=Number(settings.maxOrder||999999);
  let fee=0;
  if(sub>0){
    fee = sub >= Number(settings.freeDeliveryAbove||3000) ? 0 : Number(settings.deliveryFee||150);
    const ot=$("#orderType").value;
    if(ot==="Takeaway"||ot==="Dine-In") fee=0;
  }
  const total=sub+fee;
  $("#billSubtotal").textContent=money(sub);
  $("#billDelivery").textContent=sub===0?money(0):(fee===0?"FREE":money(fee));
  $("#deliveryNote").textContent = fee===0 && sub>0 ? "(FREE)" : "";
  $("#billTotal").textContent=money(total);
  $("#floatingTotal").textContent=money(total);
  const val=$("#billValidation");
  if(sub===0){ val.textContent="Cart khaali hai — pehle koi item add karo."; val.className="bill-validation warn"; }
  else if(sub<min){ val.textContent=`⚠️ Min order ${money(min)} hai. Abhi ${money(min-sub)} aur add karo.`; val.className="bill-validation warn"; }
  else if(sub>max){ val.textContent=`⚠️ Max order ${money(max)} hai. Kuch items kam karo.`; val.className="bill-validation error"; }
  else { val.textContent=`✓ Bill ready hai — ${money(min)} – ${money(max)} ke andar hai.`; val.className="bill-validation ok"; }
  const pct = min>0 ? Math.min(100, Math.round(sub/min*100)) : 100;
  $("#minProgress").style.width=pct+"%";
  const fc=$("#floatingCart");
  if(count>0) fc.classList.add("show"); else fc.classList.remove("show");
  return {sub, fee, total};
}
function buildBillText(){
  const entries=cartEntries();
  const {sub, fee, total}=renderCart();
  const name=$("#custName").value.trim(), phone=$("#custPhone").value.trim(), addr=$("#custAddress").value.trim();
  const ot=$("#orderType").value, pay=$("#paymentMethod").value, note=$("#custNote").value.trim();
  let lines=[];
  lines.push(CFG.whatsappMessageHeader||"New Order:");
  lines.push("");
  lines.push(`*${CFG.businessName||"Mister Crust"} — NEW ORDER*`);
  lines.push(`--------------------------------`);
  entries.forEach((e,i)=>{ lines.push(`${i+1}. ${e.item.title}  x ${e.qty}  = ${money(e.item.price*e.qty)}`); });
  lines.push(`--------------------------------`);
  lines.push(`Subtotal: ${money(sub)}`);
  lines.push(`Delivery: ${fee===0?"FREE":money(fee)}`);
  lines.push(`*TOTAL: ${money(total)}*`);
  lines.push(`--------------------------------`);
  lines.push(`Name: ${name||"-"}`);
  lines.push(`Phone: ${phone||"-"}`);
  lines.push(`Type: ${ot}`);
  lines.push(`Payment: ${pay}`);
  lines.push(`Address: ${addr||"-"}`);
  if(note) lines.push(`Note: ${note}`);
  lines.push("");
  lines.push("Please confirm my order. Shukriya!");
  return lines.join("\n");
}
function validateOrder(){
  const entries=cartEntries();
  if(!entries.length){ toast("Pehle cart me item add karo"); return false; }
  const sub=cartSubtotal();
  if(sub < Number(settings.minOrder||0)){ toast(`Min order ${money(settings.minOrder)} hai`); return false; }
  if(sub > Number(settings.maxOrder||999999)){ toast(`Max order ${money(settings.maxOrder)} hai`); return false; }
  if(!$("#custName").value.trim()){ toast("Naam likho"); $("#custName").focus(); return false; }
  if(!$("#custPhone").value.trim()){ toast("Phone number likho"); $("#custPhone").focus(); return false; }
  if($("#orderType").value==="Delivery" && !$("#custAddress").value.trim()){ toast("Delivery address likho"); $("#custAddress").focus(); return false; }
  return true;
}

/* ---------- Navigation / UI ---------- */
function setupUI(){
  $("#year").textContent=new Date().getFullYear();
  const ham=$("#hamburgerBtn"), drawer=$("#mobileDrawer"), overlay=$("#drawerOverlay");
  function openDrawer(open){
    drawer.classList.toggle("open",open); overlay.classList.toggle("show",open);
    ham.classList.toggle("open",open); drawer.setAttribute("aria-hidden", String(!open));
    ham.setAttribute("aria-expanded", String(open));
  }
  ham.addEventListener("click",()=>openDrawer(!drawer.classList.contains("open")));
  overlay.addEventListener("click",()=>openDrawer(false));
  $("#drawerClose").addEventListener("click",()=>openDrawer(false));
  $$(".drawer-nav a, .drawer-foot a").forEach(a=>a.addEventListener("click",()=>openDrawer(false)));

  // Swipe tabs
  $$("#swipeTabs button").forEach(b=>b.addEventListener("click",()=>{
    $$("#swipeTabs button").forEach(x=>x.classList.remove("active")); b.classList.add("active");
    const t=document.querySelector(b.dataset.target); if(t) t.scrollIntoView({behavior:"smooth"});
  }));
  // Header shadow on scroll
  window.addEventListener("scroll",()=>{
    $("#header").style.boxShadow = window.scrollY>10 ? "0 8px 24px rgba(0,0,0,.35)" : "none";
  },{passive:true});

  // Search / sort
  $("#menuSearch").addEventListener("input",e=>{ searchQuery=e.target.value.trim(); renderMenu(); });
  $("#sortSelect").addEventListener("change",e=>{ sortMode=e.target.value; renderMenu(); });
  $("#orderType").addEventListener("change",()=>renderCart());
  $("#clearCart").addEventListener("click",()=>{ cart={}; saveCart(); renderCart(); toast("Cart clear ho gaya"); });
  $("#cartOpenBtn").addEventListener("click",()=>document.getElementById("order").scrollIntoView({behavior:"smooth"}));
  $("#floatingCart").addEventListener("click",()=>document.getElementById("order").scrollIntoView({behavior:"smooth"}));

  // WhatsApp + Copy
  $("#whatsappOrderBtn").addEventListener("click",()=>{
    if(!validateOrder()) return;
    const text=buildBillText();
    const url=`https://wa.me/${settings.whatsappNumber}?text=${encodeURIComponent(text)}`;
    window.open(url,"_blank");
    toast("WhatsApp khul raha hai — bill ready hai ✓");
  });
  $("#copyBillBtn").addEventListener("click",async()=>{
    if(!validateOrder()) return;
    const text=buildBillText();
    try{ await navigator.clipboard.writeText(text); toast("Bill copy ho gaya ✓"); }
    catch(e){ const ta=document.createElement("textarea"); ta.value=text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); toast("Bill copy ho gaya ✓"); }
  });

  // Menu card zoom / lightbox
  $("#menuCardZoom").addEventListener("click",()=>{ $("#lightboxImg").src=$("#menuCardImg").src; $("#lightbox").hidden=false; });
  $("#lightboxClose").addEventListener("click",()=>$("#lightbox").hidden=true);
  $("#lightbox").addEventListener("click",e=>{ if(e.target.id==="lightbox") $("#lightbox").hidden=true; });

  // Review form
  $("#reviewForm").addEventListener("submit",async(e)=>{
    e.preventDefault();
    const name=$("#revName").value.trim(), text=$("#revText").value.trim(), rating=Number($("#revRating").value);
    const msg=$("#reviewMsg");
    if(!name||!text){ msg.textContent="Naam aur review dono likho."; msg.className="form-msg err"; return; }
    msg.textContent="Bhej rahe hain..."; msg.className="form-msg";
    try{
      if(isDemo || !sb){
        reviews.push({id:"r"+Date.now(), title:name, description:text, rating, status:"pending", created_at:new Date().toISOString()});
        saveDemoStore();
      } else {
        await sbInsert("review",{title:name, description:text, rating, status:"pending", is_active:true});
        await loadFromSupabase(); renderReviews();
      }
      msg.textContent="✓ Shukriya! Review owner ko bhej diya — approve hone ke baad show hoga."; msg.className="form-msg ok";
      $("#reviewForm").reset();
    }catch(err){ msg.textContent="Error: "+err.message; msg.className="form-msg err"; }
  });

  // Admin login modal
  const loginModal=$("#loginModal");
  $("#adminLoginLink").addEventListener("click",()=>{ loginModal.hidden=false; });
  $$("[data-close-login]").forEach(b=>b.addEventListener("click",()=>loginModal.hidden=true));
  $("#loginForm").addEventListener("submit",async(e)=>{
    e.preventDefault();
    const email=$("#loginEmail").value.trim(), pass=$("#loginPassword").value;
    const msg=$("#loginMsg"); msg.textContent="Login ho raha hai..."; msg.className="form-msg";
    try{
      if(isDemo){
        if(email==="owner@test.com" && pass==="admin123"){
          currentUser={email}; loginModal.hidden=true; openAdmin(); msg.textContent="";
        } else { msg.textContent="Demo login: owner@test.com / admin123"; msg.className="form-msg err"; }
        return;
      }
      const { data, error } = await sb.auth.signInWithPassword({email, password:pass});
      if(error) throw error;
      const uid=data.user.id;
      const { data: ownerRow } = await sb.from("admin_owners").select("*").eq("user_id", uid).maybeSingle();
      if(!ownerRow){ await sb.auth.signOut(); throw new Error("Ye account owner nahi hai. Supabase me admin_owners me UID add karo."); }
      currentUser={email, id:uid}; loginModal.hidden=true; openAdmin(); msg.textContent="";
    }catch(err){ msg.textContent="Login failed: "+err.message; msg.className="form-msg err"; }
  });
  $("#adminLogout").addEventListener("click",async()=>{
    if(!isDemo && sb) await sb.auth.signOut();
    currentUser=null; $("#adminShell").hidden=true; toast("Logout ho gaya");
  });
  $("#adminViewSite").addEventListener("click",()=>{ $("#adminShell").hidden=true; document.getElementById("home").scrollIntoView({behavior:"smooth"}); });
  $$("#adminTabs button").forEach(b=>b.addEventListener("click",()=>{
    $$("#adminTabs button").forEach(x=>x.classList.remove("active")); b.classList.add("active");
    adminTab=b.dataset.tab; renderAdmin();
  }));
}

/* ---------- ADMIN ---------- */
function openAdmin(){
  $("#adminEmailLabel").textContent = currentUser ? currentUser.email + (isDemo?" • DEMO MODE (Supabase connect nahi hai)":" • Supabase Connected") : "";
  $("#adminShell").hidden=false;
  renderAdmin();
}
function adminField(label, inner){ return `<div class="admin-card"><label>${label}</label>${inner}</div>`; }
function inputRow(id, ph, val, type="text"){ return `<input id="${id}" type="${type}" placeholder="${ph}" value="${esc(val||"")}">`; }

function renderAdmin(){
  const c=$("#adminContent");
  if(adminTab==="menu") renderAdminMenu(c);
  else if(adminTab==="categories") renderAdminCategories(c);
  else if(adminTab==="deals") renderAdminDeals(c);
  else if(adminTab==="menu-card") renderAdminMenuCard(c);
  else if(adminTab==="updates") renderAdminUpdates(c);
  else if(adminTab==="reviews") renderAdminReviews(c);
  else if(adminTab==="settings") renderAdminSettings(c);
}
async function persistAdminChange(){
  if(isDemo){ saveDemoStore(); }
  else { await loadFromSupabase(); }
  renderSettings(); renderCategories(); renderMenu(); renderDeals(); renderUpdates(); renderReviews(); renderCart(); renderAdmin();
}
function uid(){ return "id_"+Date.now().toString(36)+Math.random().toString(36).slice(2,7); }

function renderAdminMenu(c){
  const catOptions = categories.map(cat=>`<option value="${esc(cat.slug||cat.title)}">${esc(cat.title)}</option>`).join("");
  c.innerHTML = `
    <h3>🍕 Menu Items</h3><p class="muted">Naya item add karo ya neechay se edit / delete karo. Image URL ya link daalo.</p>
    <div class="admin-card"><h4 style="margin:0 0 12px">+ Add New Item</h4>
      <div class="admin-grid">
        <label>Item Name *<input id="amTitle" placeholder="e.g. Pepperoni Blaze Pizza"></label>
        <label>Price (Rs) *<input id="amPrice" type="number" placeholder="1499"></label>
        <label>Category<select id="amCategory">${catOptions}</select></label>
        <label>Tag / Badge<input id="amTag" placeholder="Bestseller / New / (khaali chor do)"></label>
      </div>
      <label>Description<textarea id="amDesc" rows="2" placeholder="Cheese, sauce, toppings..."></textarea></label>
      <label>Image URL / Link<input id="amImg" placeholder="https://... ya hero.jpg"></label>
      <label><input id="amActive" type="checkbox" checked style="width:auto"> Active (customer ko dikhega)</label>
      <button class="btn btn-primary" id="amAdd">Add Item →</button> <span id="amMsg" class="form-msg"></span>
    </div>
    <div class="admin-list" id="amList"></div>`;
  $("#amAdd").addEventListener("click", async()=>{
    const title=$("#amTitle").value.trim(), price=Number($("#amPrice").value);
    if(!title||!price){ $("#amMsg").textContent="Naam aur price zaroori hai."; $("#amMsg").className="form-msg err"; return; }
    const payload={ title, description:$("#amDesc").value.trim(), price, category:$("#amCategory").value, image_url:$("#amImg").value.trim()||"hero.jpg", is_active:$("#amActive").checked, metadata:{tag:$("#amTag").value.trim()}, sort_order: menuItems.length+1 };
    try{
      if(isDemo){ menuItems.push({id:uid(), ...payload, tag:payload.metadata.tag}); }
      else { await sbInsert("menu_item",{...payload, status:"active"}); }
      await persistAdminChange(); toast("Item add ho gaya ✓");
    }catch(e){ toast("Error: "+e.message); }
  });
  const list=$("#amList");
  list.innerHTML = menuItems.map(it=>`
    <div class="admin-row"><img src="${esc(it.image_url||"hero.jpg")}" onerror="this.style.display='none'"><div><strong>${esc(it.title)} — ${money(it.price)}</strong><span>${esc(it.category||"")} • ${esc(it.description||"").slice(0,70)}</span></div><span class="pill ${it.is_active!==false?"on":"off"}">${it.is_active!==false?"Active":"Hidden"}</span><div class="row-actions"><button class="btn-mini" data-edit-menu="${esc(it.id)}">Edit</button><button class="btn-mini" data-toggle-menu="${esc(it.id)}">${it.is_active!==false?"Hide":"Show"}</button><button class="btn-mini danger" data-del-menu="${esc(it.id)}">Delete</button></div></div>
  `).join("") || `<p class="muted">Koi item nahi hai.</p>`;
  $$("[data-del-menu]",list).forEach(b=>b.addEventListener("click",async()=>{
    if(!confirm("Delete karna hai?")) return;
    try{ if(isDemo){ menuItems=menuItems.filter(x=>String(x.id)!==b.dataset.delMenu); } else { await sbDelete(b.dataset.delMenu); } await persistAdminChange(); toast("Delete ho gaya"); }catch(e){ toast(e.message); }
  }));
  $$("[data-toggle-menu]",list).forEach(b=>b.addEventListener("click",async()=>{
    const it=menuItems.find(x=>String(x.id)===b.dataset.toggleMenu); if(!it) return;
    try{ if(isDemo){ it.is_active=!it.is_active; } else { await sbUpdate(it.id,{is_active:!it.is_active}); } await persistAdminChange(); }catch(e){ toast(e.message); }
  }));
  $$("[data-edit-menu]",list).forEach(b=>b.addEventListener("click",()=>{
    const it=menuItems.find(x=>String(x.id)===b.dataset.editMenu); if(!it) return;
    const nt=prompt("Item name:", it.title); if(nt==null) return;
    const np=prompt("Price (Rs):", it.price); if(np==null) return;
    const nd=prompt("Description:", it.description||""); if(nd==null) return;
    const ni=prompt("Image URL:", it.image_url||""); if(ni==null) return;
    (async()=>{ try{ if(isDemo){ it.title=nt; it.price=Number(np); it.description=nd; it.image_url=ni; } else { await sbUpdate(it.id,{title:nt, price:Number(np), description:nd, image_url:ni}); } await persistAdminChange(); toast("Update ho gaya ✓"); }catch(e){ toast(e.message); } })();
  }));
}
function renderAdminCategories(c){
  c.innerHTML=`<h3>🗂 Categories</h3><p class="muted">Menu categories — customer ko chips me dikhengi.</p>
    <div class="admin-card"><h4 style="margin:0 0 12px">+ Add Category</h4><div class="admin-grid"><label>Category Name *<input id="acTitle" placeholder="e.g. Wood-Fired Pizzas"></label><label>Slug (small, no space)<input id="acSlug" placeholder="e.g. pizza"></label></div><button class="btn btn-primary" id="acAdd">Add Category →</button></div>
    <div class="admin-list" id="acList"></div>`;
  $("#acAdd").addEventListener("click",async()=>{
    const title=$("#acTitle").value.trim(); let slug=$("#acSlug").value.trim().toLowerCase().replace(/\s+/g,"-")||title.toLowerCase().replace(/\s+/g,"-");
    if(!title) return toast("Category name likho");
    try{ if(isDemo){ categories.push({id:uid(), title, slug, is_active:true, sort_order:categories.length+1}); } else { await sbInsert("category",{title, status:"active", is_active:true, metadata:{slug}, sort_order:categories.length+1}); } await persistAdminChange(); toast("Category add ho gayi ✓"); }catch(e){ toast(e.message); }
  });
  const list=$("#acList");
  list.innerHTML=categories.map(cat=>`<div class="admin-row"><div><strong>${esc(cat.title)}</strong><span>slug: ${esc(cat.slug||cat.title)}</span></div><span class="pill ${cat.is_active!==false?"on":"off"}">${cat.is_active!==false?"Active":"Hidden"}</span><div class="row-actions"><button class="btn-mini" data-toggle-cat="${esc(cat.id)}">${cat.is_active!==false?"Hide":"Show"}</button><button class="btn-mini danger" data-del-cat="${esc(cat.id)}">Delete</button></div></div>`).join("")||`<p class="muted">Koi category nahi.</p>`;
  $$("[data-del-cat]",list).forEach(b=>b.addEventListener("click",async()=>{ if(!confirm("Category delete karni hai? Items delete nahi honge.")) return; try{ if(isDemo){ categories=categories.filter(x=>String(x.id)!==b.dataset.delCat); } else { await sbDelete(b.dataset.delCat); } await persistAdminChange(); }catch(e){ toast(e.message); } }));
  $$("[data-toggle-cat]",list).forEach(b=>b.addEventListener("click",async()=>{ const it=categories.find(x=>String(x.id)===b.dataset.toggleCat); if(!it) return; try{ if(isDemo){ it.is_active=!it.is_active; } else { await sbUpdate(it.id,{is_active:!it.is_active}); } await persistAdminChange(); }catch(e){ toast(e.message); } }));
}
function renderAdminDeals(c){
  c.innerHTML=`<h3>🔥 Deals / Offers</h3><p class="muted">Combo deals — price aur purani price dono daalo taake saving dikhe.</p>
    <div class="admin-card"><h4 style="margin:0 0 12px">+ Add Deal</h4><div class="admin-grid"><label>Deal Name *<input id="adTitle" placeholder="Family Crust Deal"></label><label>Deal Price (Rs) *<input id="adPrice" type="number" placeholder="2999"></label><label>Old Price (Rs)<input id="adOld" type="number" placeholder="3899"></label><label>Badge<input id="adBadge" placeholder="Save Rs 900 / Most Loved"></label></div><label>Description<textarea id="adDesc" rows="2" placeholder="Kya kya included hai?"></textarea></label><label>Image URL<input id="adImg" placeholder="https://..."></label><button class="btn btn-primary" id="adAdd">Add Deal →</button></div><div class="admin-list" id="adList"></div>`;
  $("#adAdd").addEventListener("click",async()=>{
    const title=$("#adTitle").value.trim(), price=Number($("#adPrice").value);
    if(!title||!price) return toast("Deal name aur price zaroori hai");
    const payload={title, description:$("#adDesc").value.trim(), price, old_price:Number($("#adOld").value)||null, image_url:$("#adImg").value.trim()||"hero.jpg", is_active:true, badge:$("#adBadge").value.trim(), sort_order:deals.length+1};
    try{ if(isDemo){ deals.push({id:uid(), ...payload}); } else { await sbInsert("deal",{...payload, status:"active"}); } await persistAdminChange(); toast("Deal add ho gayi ✓"); }catch(e){ toast(e.message); }
  });
  const list=$("#adList");
  list.innerHTML=deals.map(d=>`<div class="admin-row"><img src="${esc(d.image_url||"hero.jpg")}"><div><strong>${esc(d.title)} — ${money(d.price)} ${d.old_price?`<s>${money(d.old_price)}</s>`:""}</strong><span>${esc(d.description||"").slice(0,70)}</span></div><span class="pill ${d.is_active!==false?"on":"off"}">${d.is_active!==false?"Active":"Hidden"}</span><div class="row-actions"><button class="btn-mini" data-toggle-deal="${esc(d.id)}">${d.is_active!==false?"Hide":"Show"}</button><button class="btn-mini danger" data-del-deal="${esc(d.id)}">Delete</button></div></div>`).join("")||`<p class="muted">Koi deal nahi.</p>`;
  $$("[data-del-deal]",list).forEach(b=>b.addEventListener("click",async()=>{ if(!confirm("Deal delete karni hai?")) return; try{ if(isDemo){ deals=deals.filter(x=>String(x.id)!==b.dataset.delDeal); } else { await sbDelete(b.dataset.delDeal); } await persistAdminChange(); }catch(e){ toast(e.message); } }));
  $$("[data-toggle-deal]",list).forEach(b=>b.addEventListener("click",async()=>{ const it=deals.find(x=>String(x.id)===b.dataset.toggleDeal); if(!it) return; try{ if(isDemo){ it.is_active=!it.is_active; } else { await sbUpdate(it.id,{is_active:!it.is_active}); } await persistAdminChange(); }catch(e){ toast(e.message); } }));
}
function renderAdminMenuCard(c){
  c.innerHTML=`<h3>📋 Menu Card</h3><p class="muted">Full menu card ki image — customer ko Menu Card section me dikhegi.</p>
    <div class="admin-card"><label>Menu Card Image URL *<input id="mcUrl" value="${esc(menuCardUrl)}" placeholder="https://... ya hero.jpg"></label><button class="btn btn-primary" id="mcSave">Save Menu Card →</button><p class="muted small" style="margin-top:10px">Tip: Canva / Photoshop se menu card bana kar image link yahan paste karo.</p></div>
    <div class="admin-card"><p style="margin:0 0 10px"><strong>Preview:</strong></p><img src="${esc(menuCardUrl)}" style="width:100%;max-height:420px;object-fit:cover;border-radius:12px" onerror="this.src='https://images.unsplash.com/photo-1513104890138-7c749659a591?w=900&q=80&auto=format&fit=crop'"></div>`;
  $("#mcSave").addEventListener("click",async()=>{
    const url=$("#mcUrl").value.trim(); if(!url) return toast("Image URL daalo");
    try{
      if(isDemo){ menuCardUrl=url; }
      else {
        const rows=await fetchContent("menu_card");
        if(rows && rows.length) await sbUpdate(rows[0].id,{image_url:url});
        else await sbInsert("menu_card",{title:"Menu Card", image_url:url, is_active:true});
      }
      await persistAdminChange(); toast("Menu Card save ho gaya ✓");
    }catch(e){ toast(e.message); }
  });
}
function renderAdminUpdates(c){
  c.innerHTML=`<h3>📢 Updates</h3><p class="muted">Nayi khabar, offer ya announcement — text + photo ya video link.</p>
    <div class="admin-card"><h4 style="margin:0 0 12px">+ New Update</h4><label>Title *<input id="auTitle" placeholder="New Wood-Fired Oven Live!"></label><label>Description<Textarea id="auDesc" rows="3" placeholder="Detail likho..."></textarea></label><div class="admin-grid"><label>Photo URL<input id="auImg" placeholder="https://... (optional)"></label><label>Video URL<input id="auVideo" placeholder="https://... .mp4 (optional)"></label></div><button class="btn btn-primary" id="auAdd">Publish Update →</button></div><div class="admin-list" id="auList"></div>`;
  $("#auAdd").addEventListener("click",async()=>{
    const title=$("#auTitle").value.trim(); if(!title) return toast("Title likho");
    const payload={title, description:$("#auDesc").value.trim(), image_url:$("#auImg").value.trim(), video_url:$("#auVideo").value.trim(), is_active:true, created_at:new Date().toISOString()};
    try{ if(isDemo){ updates.unshift({id:uid(), ...payload}); } else { await sbInsert("update",{...payload, status:"active"}); } await persistAdminChange(); toast("Update publish ho gaya ✓"); }catch(e){ toast(e.message); }
  });
  const list=$("#auList");
  list.innerHTML=updates.map(u=>`<div class="admin-row">${u.image_url?`<img src="${esc(u.image_url)}">`:""}<div><strong>${esc(u.title)}</strong><span>${esc((u.description||"").slice(0,80))}</span></div><div class="row-actions"><button class="btn-mini danger" data-del-up="${esc(u.id)}">Delete</button></div></div>`).join("")||`<p class="muted">Koi update nahi.</p>`;
  $$("[data-del-up]",list).forEach(b=>b.addEventListener("click",async()=>{ if(!confirm("Update delete karna hai?")) return; try{ if(isDemo){ updates=updates.filter(x=>String(x.id)!==b.dataset.delUp); } else { await sbDelete(b.dataset.delUp); } await persistAdminChange(); }catch(e){ toast(e.message); } }));
}
function renderAdminReviews(c){
  const pending=reviews.filter(r=>(r.status||"pending")==="pending");
  const approved=reviews.filter(r=>r.status==="approved");
  const rejected=reviews.filter(r=>r.status==="rejected");
  const row = (r)=>`<div class="admin-row"><div><strong>${esc(r.title)} — ${"★".repeat(Number(r.rating||5))}</strong><span>${esc(r.description||"")}</span></div><span class="pill ${r.status}">${esc(r.status||"pending")}</span><div class="row-actions">${r.status!=="approved"?`<button class="btn-mini primary" data-approve="${esc(r.id)}">Approve ✓</button>`:""}${r.status!=="rejected"?`<button class="btn-mini" data-reject="${esc(r.id)}">Reject</button>`:""}<button class="btn-mini danger" data-del-rev="${esc(r.id)}">Delete</button></div></div>`;
  c.innerHTML=`<h3>⭐ Reviews Moderation</h3><p class="muted">Sirf Approved reviews website par dikhengi. Pending ko approve ya reject karo.</p>
    <h4>Pending (${pending.length})</h4><div class="admin-list">${pending.map(row).join("")||"<p class='muted'>Koi pending review nahi.</p>"}</div>
    <h4 style="margin-top:20px">Approved (${approved.length})</h4><div class="admin-list">${approved.map(row).join("")||"<p class='muted'>Koi approved review nahi.</p>"}</div>
    <h4 style="margin-top:20px">Rejected (${rejected.length})</h4><div class="admin-list">${rejected.map(row).join("")||"<p class='muted'>Koi rejected review nahi.</p>"}</div>`;
  const bind=(attr, fn)=>$$(`[${attr}]`,c).forEach(b=>b.addEventListener("click",async()=>{ try{ await fn(b.getAttribute(attr)); await persistAdminChange(); toast("Done ✓"); }catch(e){ toast(e.message); } }));
  bind("data-approve", async(id)=>{ if(isDemo){ const r=reviews.find(x=>String(x.id)===id); if(r) r.status="approved"; } else { await sbUpdate(id,{status:"approved"}); } });
  bind("data-reject", async(id)=>{ if(isDemo){ const r=reviews.find(x=>String(x.id)===id); if(r) r.status="rejected"; } else { await sbUpdate(id,{status:"rejected"}); } });
  bind("data-del-rev", async(id)=>{ if(!confirm("Review delete karna hai?")) return; if(isDemo){ reviews=reviews.filter(x=>String(x.id)!==id); } else { await sbDelete(id); } });
}
function renderAdminSettings(c){
  const h=settings.hours||{};
  const dayRow=(key,label)=>{ const d=h[key]||{open:"12:00",close:"23:00",closed:false}; return `<div class="admin-grid" style="align-items:end"><label>${label} Open<input type="time" id="h-${key}-open" value="${esc(d.open)}"></label><label>Close<input type="time" id="h-${key}-close" value="${esc(d.close)}"></label><label style="display:flex;gap:8px;align-items:center;padding-bottom:12px"><input type="checkbox" id="h-${key}-closed" ${d.closed?"checked":""} style="width:auto"> Closed</label></div>`; };
  c.innerHTML=`<h3>⚙️ Store & Delivery Settings</h3><p class="muted">Ye sab website par live update hoga — WhatsApp number, address, delivery rules, hours.</p>
    <div class="admin-card"><h4 style="margin:0 0 12px">WhatsApp & Location</h4>
      <label>WhatsApp Order Number (92 ke saath, bina +)<input id="sWa" value="${esc(settings.whatsappNumber||"")}" placeholder="923001234567"></label>
      <label>Address<Textarea id="sAddr" rows="2">${esc(settings.address||"")}</textarea></label>
      <label>Google Maps Location Link<input id="sMaps" value="${esc(settings.mapsLink||"")}" placeholder="https://maps.google.com/?q=..."></label>
    </div>
    <div class="admin-card"><h4 style="margin:0 0 12px">Delivery Rules</h4><div class="admin-grid">
      <label>Delivery Radius (km)<input id="sRadius" type="number" value="${esc(settings.deliveryRadiusKm)}"></label>
      <label>Delivery Fee (Rs)<input id="sFee" type="number" value="${esc(settings.deliveryFee)}"></label>
      <label>Min Order Bill (Rs)<input id="sMin" type="number" value="${esc(settings.minOrder)}"></label>
      <label>Max Order Bill (Rs)<input id="sMax" type="number" value="${esc(settings.maxOrder)}"></label>
      <label>Free Delivery Above (Rs)<input id="sFree" type="number" value="${esc(settings.freeDeliveryAbove)}"></label>
    </div></div>
    <div class="admin-card"><h4 style="margin:0 0 12px">Opening / Closing Hours</h4>
      ${dayRow("monday","Monday")}${dayRow("tuesday","Tuesday")}${dayRow("wednesday","Wednesday")}${dayRow("thursday","Thursday")}${dayRow("friday","Friday")}${dayRow("saturday","Saturday")}${dayRow("sunday","Sunday")}
    </div>
    <button class="btn btn-primary btn-lg" id="sSave">Save All Settings →</button> <span id="sMsg" class="form-msg"></span>`;
  $("#sSave").addEventListener("click",async()=>{
    const nh={}; ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"].forEach(k=>{ nh[k]={open:$("#h-"+k+"-open").value||"12:00", close:$("#h-"+k+"-close").value||"23:00", closed:$("#h-"+k+"-closed").checked}; });
    const newSettings={ whatsappNumber:$("#sWa").value.trim(), address:$("#sAddr").value.trim(), mapsLink:$("#sMaps").value.trim(), deliveryRadiusKm:Number($("#sRadius").value)||8, deliveryFee:Number($("#sFee").value)||0, minOrder:Number($("#sMin").value)||0, maxOrder:Number($("#sMax").value)||20000, freeDeliveryAbove:Number($("#sFree").value)||3000, hours:nh };
    try{
      if(isDemo){ settings={...settings, ...newSettings}; }
      else {
        const rows=await fetchContent("settings");
        if(rows && rows.length) await sbUpdate(rows[0].id,{metadata:newSettings});
        else await sbInsert("settings",{title:"Store Settings", is_active:true, metadata:newSettings});
        settings={...settings, ...newSettings};
      }
      await persistAdminChange(); $("#sMsg").textContent="✓ Settings save ho gayi!"; $("#sMsg").className="form-msg ok"; toast("Settings save ho gayi ✓");
    }catch(e){ $("#sMsg").textContent="Error: "+e.message; $("#sMsg").className="form-msg err"; }
  });
}

/* ---------- Boot ---------- */
async function boot(){
  loadDemoStore(); loadCart(); initSupabase();
  setupUI();
  // Check existing Supabase session (owner already logged in)
  if(!isDemo && sb){
    try{ const { data } = await sb.auth.getSession(); if(data && data.session) currentUser={email:data.session.user.email, id:data.session.user.id}; }catch(e){}
  }
  await loadFromSupabase();
  renderSettings(); renderCategories(); renderMenu(); renderDeals(); renderUpdates(); renderReviews(); renderCart();
  // If owner session exists, show a subtle hint — dashboard still via footer login
  if(currentUser && !isDemo){ /* keep logged in */ }
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", boot);
else boot();

})();
