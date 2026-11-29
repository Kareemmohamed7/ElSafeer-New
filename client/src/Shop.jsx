import React, { useEffect, useState, useMemo } from 'react';
import { Routes, Route, Link, NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp, api } from './ctx.jsx';

const img0 = (p) => p.images?.[0]?.url || p.variants?.find(v => v.image)?.image || '';
const minPrice = (p) => Math.min(...p.variants.map(v => v.price));

function Card({ p }) {
  const { T, nm, money, favs, toggleFav, addToCart } = useApp();
  const multi = p.variants.length > 1; const v = p.variants[0]; const im = img0(p);
  const same = p.variants.every(x => x.price === v.price);
  return (
    <div className="pc">
      <button className="fav" aria-label="fav" onClick={() => toggleFav(p.id)}>{favs.includes(p.id) ? '♥' : '♡'}</button>
      <Link to={`/product/${p.id}`} className="im">{im ? <img src={im} alt={nm(p)} loading="lazy" /> : <span className="noimg">▢</span>}</Link>
      <div className="bd">
        <Link to={`/product/${p.id}`}><h3>{nm(p)}</h3></Link>
        <div className="pr">{multi && !same ? T('من ', 'From ') : ''}{money(minPrice(p))} {v.old_price > v.price && !multi ? <s>{money(v.old_price)}</s> : null}</div>
        {multi ? <Link className="btn alt sm go" to={`/product/${p.id}`}>{T('اختر النوع', 'Choose option')}</Link>
          : <button className="btn sm go" disabled={v.stock < 1} onClick={() => addToCart(p, v)}>{v.stock < 1 ? T('نفذت الكمية', 'Out of stock') : T('أضف للسلة', 'Add to cart')}</button>}
      </div>
    </div>
  );
}
const Grid = ({ list }) => <div className="grid">{list.map(p => <Card key={p.id} p={p} />)}</div>;

function Layout({ children }) {
  const { T, nm, lang, setLang, cart, favs, cats, shopName, S, toast } = useApp();
  const nav = useNavigate(); const [q, setQ] = useState('');
  const count = cart.reduce((a, l) => a + l.qty, 0);
  const wa = (S.whatsapp || '').replace(/\D/g, '');
  return (<>
    <header className="top">
      <div className="wrap bar">
        <Link to="/" className="logo"><i>{lang === 'en' ? 'E' : 'س'}</i>{shopName}</Link>
        <form className="search" onSubmit={e => { e.preventDefault(); nav('/products?q=' + encodeURIComponent(q)); }}><input value={q} onChange={e => setQ(e.target.value)} placeholder={T('ابحث عن منتج...', 'Search products...')} /></form>
        <button className="iconbtn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label="language">{lang === 'ar' ? 'English' : 'العربية'}</button>
        <Link to="/favorites" className="iconbtn">♥{favs.length ? <b>{favs.length}</b> : null}</Link>
        <Link to="/cart" className="iconbtn"><span>{T('السلة', 'Cart')}</span>{count ? <b>{count}</b> : null}</Link>
      </div>
      <nav className="cats"><div className="wrap">
        <NavLink to="/products">{T('كل المنتجات', 'All products')}</NavLink>
        {cats.filter(c => c.count > 0).map(c => <NavLink key={c.id} to={`/products?cat=${c.id}`}>{nm(c)}</NavLink>)}
        <NavLink to="/offers">{T('العروض', 'Offers')}</NavLink><NavLink to="/track">{T('تتبع طلبك', 'Track order')}</NavLink>
      </div></nav>
    </header>
    <main className="wrap" style={{ minHeight: '60vh' }}>{children}</main>
    <footer className="ft"><div className="wrap fcols">
      <div><h3>{shopName}</h3><p>{lang === 'en' ? S.tagline_en : S.tagline_ar}</p></div>
      <div><h3>{T('روابط', 'Links')}</h3><Link to="/about">{T('من نحن', 'About us')}</Link><Link to="/info">{T('الشحن والأسئلة الشائعة والخصوصية', 'Shipping, FAQ & privacy')}</Link><Link to="/contact">{T('اتصل بنا', 'Contact')}</Link></div>
      <div><h3>{T('تواصل', 'Contact')}</h3>{S.phone ? <a href={'tel:' + S.phone}>{S.phone}</a> : null}{S.email ? <a href={'mailto:' + S.email}>{S.email}</a> : null}<span>{lang === 'en' ? S.address_en : S.address_ar}</span></div>
      <div><h3>{T('طرق الدفع', 'Payment')}</h3><span>{T('الدفع عند الاستلام · فودافون كاش · إنستاباي', 'Cash on delivery · Vodafone Cash · InstaPay')}</span></div>
    </div></footer>
    {wa ? <a className="wa" href={'https://wa.me/' + wa} target="_blank" rel="noreferrer">WhatsApp</a> : null}
    {toast ? <div className="toast">{toast}</div> : null}
  </>);
}

function Home() {
  const { T, nm, cats, S, lang } = useApp();
  const [feat, setFeat] = useState([]); const [all, setAll] = useState([]);
  useEffect(() => { api('/products').then(j => { setAll(j.products); setFeat(j.products.filter(p => p.featured).slice(0, 8)); }); }, []);
  const withImg = all.filter(p => img0(p)).slice(0, 6);
  return (<>
    <section className="hero">
      <div><span className="badge">{T('جملة وقطاعي', 'Retail & wholesale')}</span><h1>{T('كل احتياجات بيتك من المنظفات والورقيات في مكان واحد', 'All your home cleaning and paper products in one place')}</h1>
        <p>{lang === 'en' ? S.tagline_en : S.tagline_ar}</p><Link to="/products" className="btn">{T('تسوق الآن', 'Shop now')}</Link></div>
      <div className="pics">{withImg.map(p => <div key={p.id}><img src={img0(p)} alt="" /></div>)}</div>
    </section>
    <section className="sec"><h2>{T('الأقسام', 'Categories')}</h2><div className="catgrid">{cats.filter(c => c.count > 0).map(c => <Link key={c.id} to={`/products?cat=${c.id}`} className="cat">{nm(c)}<small>{c.count} {T('منتج', 'products')}</small></Link>)}</div></section>
    {feat.length ? <section className="sec"><h2>{T('منتجات مميزة', 'Featured')}<Link to="/products">{T('عرض الكل', 'View all')}</Link></h2><Grid list={feat} /></section> : null}
    <section className="sec"><h2>{T('وصل حديثا', 'New arrivals')}</h2><Grid list={[...all].sort((a, b) => b.id - a.id).slice(0, 8)} /></section>
    <section className="sec card"><h2>{T('لماذا السفير؟', 'Why ElSafeer?')}</h2><div className="catgrid">
      <div>✓ {T('أسعار جملة للكميات', 'Wholesale prices for bulk')}</div><div>✓ {T('توصيل لكل المحافظات', 'Delivery across Egypt')}</div><div>✓ {T('الدفع عند الاستلام أو فودافون كاش أو إنستاباي', 'Cash on delivery, Vodafone Cash or InstaPay')}</div></div></section>
  </>);
}

function Products({ offers, favorites }) {
  const { T, nm, cats, favs } = useApp();
  const [sp, setSp] = useSearchParams(); const cat = sp.get('cat') || ''; const q = sp.get('q') || ''; const sort = sp.get('sort') || '';
  const [list, setList] = useState(null);
  useEffect(() => { setList(null); api(`/products?cat=${cat}&q=${encodeURIComponent(q)}&sort=${sort}`).then(j => setList(j.products)); }, [cat, q, sort]);
  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n); };
  let shown = list || [];
  if (offers) shown = shown.filter(p => p.variants.some(v => v.old_price > v.price));
  if (favorites) shown = shown.filter(p => favs.includes(p.id));
  const visible = cats.filter(c => c.count > 0);
  return (<div style={{ paddingBlock: '1.2rem' }}>
    {offers ? <h1>{T('العروض', 'Offers')}</h1> : favorites ? <h1>{T('المفضلة', 'Favorites')}</h1> : null}
    <div className="chips"><a className={!cat ? 'on' : ''} href="#" onClick={e => { e.preventDefault(); set('cat', ''); }}>{T('الكل', 'All')}</a>{visible.map(c => <a key={c.id} href="#" className={cat == c.id ? 'on' : ''} onClick={e => { e.preventDefault(); set('cat', c.id); }}>{nm(c)}</a>)}</div>
    <div className="shopgrid">
      <aside className="side card"><a href="#" className={!cat ? 'on' : ''} onClick={e => { e.preventDefault(); set('cat', ''); }}>{T('كل المنتجات', 'All products')}</a>
        {visible.map(c => <div key={c.id}><a href="#" className={cat == c.id ? 'on' : ''} onClick={e => { e.preventDefault(); set('cat', c.id); }}>{nm(c)}</a>{c.subs.filter(s => s.count > 0).map(s => <a key={s.id} href="#" className={'sub ' + (cat == s.id ? 'on' : '')} onClick={e => { e.preventDefault(); set('cat', s.id); }}>{nm(s)} ({s.count})</a>)}</div>)}</aside>
      <div>
        <div className="toolbar"><select value={sort} onChange={e => set('sort', e.target.value)}><option value="">{T('الترتيب الافتراضي', 'Default order')}</option><option value="price_asc">{T('السعر: الأقل أولا', 'Price: low to high')}</option><option value="price_desc">{T('السعر: الأعلى أولا', 'Price: high to low')}</option><option value="new">{T('الأحدث', 'Newest')}</option></select>
          {q ? <span className="badge">{q} <a href="#" onClick={e => { e.preventDefault(); set('q', ''); }}>×</a></span> : null}<span style={{ color: 'var(--mut)' }}>{shown.length} {T('منتج', 'products')}</span></div>
        {!list ? <div className="empty">…</div> : shown.length ? <Grid list={shown} /> : <div className="empty">{T('لا توجد منتجات', 'No products found')}</div>}
      </div></div></div>);
}

function Product() {
  const { id } = useParams(); const { T, nm, money, addToCart, favs, toggleFav, S, wmin, cats } = useApp();
  const [d, setD] = useState(null); const [vi, setVi] = useState(0); const [qty, setQty] = useState(1); const [main, setMain] = useState('');
  useEffect(() => { setD(null); setVi(0); setQty(1); api('/products/' + id).then(j => { setD(j); setMain(img0(j.product)); }).catch(() => setD(false)); }, [id]);
  if (d === false) return <div className="empty">{T('المنتج غير موجود', 'Product not found')}</div>;
  if (!d) return <div className="empty">…</div>;
  const p = d.product; const v = p.variants[vi] || p.variants[0];
  const pick = (i) => { setVi(i); const im = p.variants[i].image; if (im) setMain(im); };
  const cat = cats.flatMap(c => [c, ...c.subs]).find(c => c.id === p.category_id);
  const gallery = [...new Set([...p.variants.map(x => x.image).filter(Boolean), ...p.images.map(i => i.url)])];
  const desc = nm(p, 'desc');
  return (<div style={{ paddingBlock: '1.2rem' }}>
    <p style={{ color: 'var(--mut)' }}><Link to="/products">{T('المنتجات', 'Products')}</Link>{cat ? <> / <Link to={`/products?cat=${cat.id}`}>{nm(cat)}</Link></> : null}</p>
    <div className="pd">
      <div className="gal"><div className="main">{main ? <img src={main} alt={nm(p)} /> : <span className="noimg">▢</span>}</div>
        {gallery.length > 1 ? <div className="thumbs">{gallery.map(u => <img key={u} src={u} className={u === main ? 'on' : ''} onClick={() => setMain(u)} alt="" />)}</div> : null}</div>
      <div><h1>{nm(p)}</h1>{p.brand ? <span className="badge">{p.brand}</span> : null}
        <div className="price">{money(v.price)} {v.old_price > v.price ? <s style={{ fontSize: '1rem', color: 'var(--mut)' }}>{money(v.old_price)}</s> : null}</div>
        {v.wholesale_price > 0 && v.wholesale_price < v.price ? <p className="note">{T(`سعر الجملة ${money(v.wholesale_price)} للقطعة عند شراء ${wmin} قطعة أو أكثر`, `Wholesale ${money(v.wholesale_price)} each from ${wmin} units`)}</p> : null}
        {p.variants.length > 1 || nm(v, 'label') ? <><label>{T('اختر النوع / الحجم', 'Choose option / size')}</label><div className="opts">{p.variants.map((x, i) => <button key={x.id} className={'opt' + (i === vi ? ' on' : '')} disabled={x.stock < 1} onClick={() => pick(i)}>{nm(x, 'label') || T('الحجم الأساسي', 'Standard')}</button>)}</div></> : null}
        <div style={{ display: 'flex', gap: '.8rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="qty"><button onClick={() => setQty(Math.max(1, qty - 1))}>−</button><span>{qty}</span><button onClick={() => setQty(Math.min(v.stock || 1, qty + 1))}>+</button></div>
          <button className="btn" disabled={v.stock < 1} onClick={() => addToCart(p, v, qty)}>{v.stock < 1 ? T('نفذت الكمية', 'Out of stock') : T('أضف للسلة', 'Add to cart')}</button>
          <button className="btn alt" onClick={() => toggleFav(p.id)}>{favs.includes(p.id) ? '♥' : '♡'} {T('المفضلة', 'Favorite')}</button></div>
        {v.stock > 0 && v.stock <= 5 ? <p className="err">{T(`باقي ${v.stock} فقط`, `Only ${v.stock} left`)}</p> : null}
        {desc ? <p style={{ marginTop: '1.2rem' }}>{desc}</p> : null}
        {S.whatsapp ? <p><a className="btn alt sm" target="_blank" rel="noreferrer" href={`https://wa.me/${S.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(nm(p))}`}>{T('اسأل عن هذا المنتج على واتساب', 'Ask about this on WhatsApp')}</a></p> : null}
      </div></div>
    {d.related.length ? <section className="sec"><h2>{T('منتجات مشابهة', 'Related products')}</h2><Grid list={d.related} /></section> : null}
  </div>);
}

function Cart() {
  const { T, nm, money, cart, setQty, remove, unit, subtotal, wmin } = useApp();
  if (!cart.length) return <div className="empty"><h2>{T('السلة فاضية', 'Your cart is empty')}</h2><Link className="btn" to="/products">{T('تسوق الآن', 'Shop now')}</Link></div>;
  return (<div style={{ paddingBlock: '1.2rem' }}><h1>{T('سلة المشتريات', 'Shopping cart')}</h1>
    <div className="two"><div className="card">{cart.map(l => (
      <div className="line" key={l.variant_id}>
        {l.image ? <img src={l.image} alt="" /> : <div />}
        <div><Link to={`/product/${l.product_id}`}><b>{nm(l, 'name')}</b></Link><div style={{ color: 'var(--mut)' }}>{nm(l, 'label')}</div><div>{money(unit(l))}{unit(l) < l.price ? <span className="badge" style={{ marginInline: '.4rem' }}>{T('سعر الجملة', 'Wholesale')}</span> : null}</div></div>
        <div style={{ display: 'flex', gap: '.6rem', alignItems: 'center' }}><div className="qty"><button onClick={() => setQty(l.variant_id, l.qty - 1)}>−</button><span>{l.qty}</span><button onClick={() => setQty(l.variant_id, l.qty + 1)}>+</button></div><button className="btn danger sm" onClick={() => remove(l.variant_id)}>{T('حذف', 'Remove')}</button></div>
      </div>))}</div>
      <div className="card sum"><div><span>{T('المجموع', 'Subtotal')}</span><b>{money(subtotal)}</b></div><p style={{ color: 'var(--mut)', fontSize: '.9rem' }}>{T(`سعر الجملة يتفعل تلقائيا عند ${wmin} قطعة من نفس الصنف. الشحن يُحسب في الخطوة التالية.`, `Wholesale price applies automatically from ${wmin} units of one item. Shipping is calculated next.`)}</p><Link className="btn" style={{ width: '100%' }} to="/checkout">{T('إتمام الطلب', 'Checkout')}</Link></div></div></div>);
}

function Checkout() {
  const { T, nm, money, cart, setCart, shop, S, unit, subtotal, lang } = useApp(); const nav = useNavigate();
  const [f, setF] = useState({ name: '', phone: '', zone_id: '', address: '', notes: '', payment: 'cod', payment_ref: '' });
  const [code, setCode] = useState(''); const [cp, setCp] = useState(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const zone = shop.zones.find(z => z.id == f.zone_id); const ship = zone ? zone.fee : 0; const disc = cp?.discount || 0;
  if (!cart.length) return <div className="empty"><Link className="btn" to="/products">{T('السلة فاضية. تسوق الآن', 'Cart is empty. Shop now')}</Link></div>;
  const methods = [['cod', T('الدفع عند الاستلام', 'Cash on delivery'), S.pay_cod], ['vodafone', 'Vodafone Cash', S.pay_vodafone], ['instapay', 'InstaPay', S.pay_instapay]].filter(m => m[2]);
  const apply = async () => { try { setCp(await api('/coupons/check', { method: 'POST', body: { code, subtotal } })); setMsg(''); } catch (e) { setCp(null); setMsg(T('الكوبون غير صالح أو الحد الأدنى لم يتحقق', 'Invalid coupon or minimum not reached')); } };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg('');
    try { const j = await api('/orders', { method: 'POST', body: { ...f, coupon: cp?.code || '', items: cart.map(l => ({ variant_id: l.variant_id, qty: l.qty })) } }); setCart([]); nav('/done/' + j.number + '?phone=' + encodeURIComponent(f.phone) + '&total=' + j.total); }
    catch (er) { setMsg(({ invalid_contact: T('تأكد من الاسم ورقم الموبايل', 'Check name and phone'), zone_required: T('اختر المنطقة', 'Choose your area'), address_required: T('اكتب العنوان بالتفصيل', 'Enter your full address') })[er.code] || (er.code?.startsWith('stock') ? T('الكمية المطلوبة غير متوفرة لأحد المنتجات', 'Requested quantity not available') : T('حدث خطأ، حاول مرة أخرى', 'Something went wrong, try again'))); }
    setBusy(false);
  };
  const payInfo = f.payment === 'vodafone' ? S.vodafone : f.payment === 'instapay' ? S.instapay : '';
  return (<form onSubmit={submit} style={{ paddingBlock: '1.2rem' }}><h1>{T('إتمام الطلب', 'Checkout')}</h1>
    <div className="two"><div className="card">
      <div className="row2"><div className="field"><label>{T('الاسم', 'Full name')}</label><input required value={f.name} onChange={e => set('name', e.target.value)} /></div><div className="field"><label>{T('رقم الموبايل', 'Mobile number')}</label><input required inputMode="tel" value={f.phone} onChange={e => set('phone', e.target.value)} /></div></div>
      <div className="field"><label>{T('المحافظة / المنطقة (يحدد سعر الشحن)', 'Area (sets the shipping fee)')}</label><select required value={f.zone_id} onChange={e => set('zone_id', e.target.value)}><option value="">{T('اختر...', 'Choose...')}</option>{shop.zones.map(z => <option key={z.id} value={z.id}>{nm(z)} - {money(z.fee)}</option>)}</select></div>
      <div className="field"><label>{T('العنوان بالتفصيل', 'Full address')}</label><textarea required rows="2" value={f.address} onChange={e => set('address', e.target.value)} /></div>
      <div className="field"><label>{T('ملاحظات (اختياري)', 'Notes (optional)')}</label><input value={f.notes} onChange={e => set('notes', e.target.value)} /></div>
      <label>{T('طريقة الدفع', 'Payment method')}</label>
      <div className="pay">{methods.map(m => <label key={m[0]} className={f.payment === m[0] ? 'on' : ''}><input type="radio" name="pay" checked={f.payment === m[0]} onChange={() => set('payment', m[0])} />{m[1]}</label>)}</div>
      {payInfo ? <p className="ok" style={{ marginTop: '.6rem' }}>{T('حول المبلغ على: ', 'Transfer to: ')}<b dir="ltr">{payInfo}</b></p> : null}
      {f.payment !== 'cod' ? <div className="field" style={{ marginTop: '.6rem' }}><label>{T('رقم عملية التحويل أو آخر 4 أرقام من رقمك (اختياري)', 'Transfer reference or last 4 digits of your number (optional)')}</label><input value={f.payment_ref} onChange={e => set('payment_ref', e.target.value)} /></div> : null}
    </div>
      <div className="card sum"><h3>{T('ملخص الطلب', 'Order summary')}</h3>
        {cart.map(l => <div key={l.variant_id}><span>{nm(l, 'name')} {nm(l, 'label')} ×{l.qty}</span><span>{money(unit(l) * l.qty)}</span></div>)}
        <div className="field" style={{ display: 'flex', gap: '.4rem', marginTop: '.6rem' }}><input placeholder={T('كود الخصم', 'Coupon code')} value={code} onChange={e => setCode(e.target.value)} /><button type="button" className="btn alt sm" onClick={apply}>{T('تطبيق', 'Apply')}</button></div>
        <div><span>{T('المجموع', 'Subtotal')}</span><span>{money(subtotal)}</span></div>
        {disc ? <div><span>{T('الخصم', 'Discount')}</span><span>-{money(disc)}</span></div> : null}
        <div><span>{T('الشحن', 'Shipping')}</span><span>{zone ? money(ship) : T('اختر المنطقة', 'Choose area')}</span></div>
        <div className="tot"><span>{T('الإجمالي', 'Total')}</span><span>{money(subtotal - disc + ship)}</span></div>
        {msg ? <p className="err">{msg}</p> : null}
        <button className="btn" style={{ width: '100%' }} disabled={busy}>{T('تأكيد الطلب', 'Place order')}</button></div></div></form>);
}

function Done() {
  const { number } = useParams(); const [sp] = useSearchParams(); const { T, money, S } = useApp();
  return <div className="empty"><h1>✓ {T('تم استلام طلبك', 'Order received')}</h1><p>{T('رقم الطلب', 'Order number')}: <b>{number}</b></p><p>{T('الإجمالي', 'Total')}: <b>{money(sp.get('total'))}</b></p>
    <p>{T('احتفظ برقم الطلب ورقم موبايلك لتتبع الطلب. هنتواصل معاك لتأكيد التوصيل.', 'Keep your order number and phone to track it. We will contact you to confirm delivery.')}</p>
    <Link className="btn" to={`/track?number=${number}&phone=${sp.get('phone') || ''}`}>{T('تتبع الطلب', 'Track order')}</Link></div>;
}

function Track() {
  const { T, nm, money } = useApp(); const [sp] = useSearchParams();
  const [n, setN] = useState(sp.get('number') || ''); const [ph, setPh] = useState(sp.get('phone') || ''); const [o, setO] = useState(null); const [e, setE] = useState('');
  const go = async (ev) => { ev?.preventDefault(); try { setO((await api(`/orders/track?number=${encodeURIComponent(n)}&phone=${encodeURIComponent(ph)}`)).order); setE(''); } catch { setO(null); setE(T('لم نجد طلبا بهذه البيانات', 'No order found')); } };
  useEffect(() => { if (n && ph) go(); }, []);
  const ST = { new: T('جديد', 'New'), confirmed: T('تم التأكيد', 'Confirmed'), cancel_requested: T('طلب إلغاء قيد المراجعة', 'Cancellation requested'), shipped: T('خرج للتوصيل', 'Shipped'), delivered: T('تم التسليم', 'Delivered'), cancelled: T('ملغي', 'Cancelled') };
  const [cm, setCm] = useState('');
  const cancel = async () => { if (!confirm(T('تأكيد إلغاء الطلب؟', 'Cancel this order?'))) return; try { await api('/orders/cancel', { method: 'POST', body: { number: o.number, phone: ph } }); setCm(''); go(); } catch { setCm(T('لا يمكن إلغاء الطلب بعد خروجه للتوصيل. تواصل معنا.', 'This order can no longer be cancelled. Please contact us.')); } };
  return (<div style={{ paddingBlock: '1.2rem', maxWidth: 640, marginInline: 'auto' }}><h1>{T('تتبع طلبك', 'Track your order')}</h1>
    <form className="card" onSubmit={go}><div className="field"><label>{T('رقم الطلب', 'Order number')}</label><input value={n} onChange={e => setN(e.target.value)} /></div><div className="field"><label>{T('رقم الموبايل', 'Mobile number')}</label><input value={ph} onChange={e => setPh(e.target.value)} /></div><button className="btn">{T('بحث', 'Search')}</button>{e ? <p className="err">{e}</p> : null}</form>
    {o ? <div className="card sum" style={{ marginTop: '1rem' }}><h3>{o.number} <span className="badge">{ST[o.status]}</span></h3>{o.items.map(i => <div key={i.id}><span>{i.name} {i.label} ×{i.qty}</span><span>{money(i.price * i.qty)}</span></div>)}<div><span>{T('الشحن', 'Shipping')}</span><span>{money(o.shipping)}</span></div><div className="tot"><span>{T('الإجمالي', 'Total')}</span><span>{money(o.total)}</span></div>{['new', 'confirmed'].includes(o.status) ? <button type="button" className="btn danger" onClick={cancel}>{o.status === 'new' ? T('إلغاء الطلب', 'Cancel order') : T('طلب إلغاء الطلب', 'Request cancellation')}</button> : null}{o.status === 'cancel_requested' ? <p className="note">{T('وصلنا طلب الإلغاء وهنراجعه ونتواصل معاك.', 'We received your cancellation request and will contact you.')}</p> : null}{['shipped'].includes(o.status) ? <p className="note">{T('الطلب خرج للتوصيل ولا يمكن إلغاؤه من الموقع. تواصل معنا.', 'The order is out for delivery and cannot be cancelled online. Please contact us.')}</p> : null}{cm ? <p className="err">{cm}</p> : null}</div> : null}</div>);
}

function Contact() {
  const { T, S, lang } = useApp(); const [f, setF] = useState({ name: '', phone: '', body: '' }); const [ok, setOk] = useState(false);
  const send = async (e) => { e.preventDefault(); await api('/contact', { method: 'POST', body: f }); setOk(true); };
  return (<div style={{ paddingBlock: '1.2rem', maxWidth: 640, marginInline: 'auto' }}><h1>{T('اتصل بنا', 'Contact us')}</h1>
    <div className="card" style={{ marginBottom: '1rem' }}>{S.phone ? <p>{T('هاتف: ','Phone: ')}<span dir="ltr">{S.phone}</span></p> : null}{S.email ? <p>{S.email}</p> : null}{(lang === 'en' ? S.address_en : S.address_ar) ? <p>{lang === 'en' ? S.address_en : S.address_ar}</p> : null}{!S.phone && !S.email ? <p style={{ color: 'var(--mut)' }}>{T('أرسل لنا رسالة وهنرد عليك', 'Send us a message and we will reply')}</p> : null}</div>
    {ok ? <p className="ok">{T('وصلتنا رسالتك. شكرا!', 'Message received. Thank you!')}</p> : <form className="card" onSubmit={send}>
      <div className="row2"><div className="field"><label>{T('الاسم', 'Name')}</label><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div><div className="field"><label>{T('الموبايل', 'Phone')}</label><input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></div></div>
      <div className="field"><label>{T('رسالتك', 'Message')}</label><textarea required rows="4" value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></div><button className="btn">{T('إرسال', 'Send')}</button></form>}</div>);
}
const About = () => { const { T, wmin } = useApp(); return <div style={{ paddingBlock: '1.2rem', maxWidth: 760, marginInline: 'auto' }}><h1>{T('من نحن', 'About us')}</h1><div className="card"><p>{T('السفير متجر متخصص في المنظفات والورقيات ومستحضرات التجميل، بنبيع بالقطاعي والجملة ونوصل لكل المحافظات.', 'ElSafeer is a store for detergents, paper products and cosmetics. We sell retail and wholesale and deliver across Egypt.')}</p><p>{T(`أسعار الجملة تتفعل عند شراء ${wmin} قطعة أو أكثر من نفس الصنف.`, `Wholesale prices apply from ${wmin} units of the same item.`)}</p></div></div>; };
const Info = () => { const { T } = useApp(); return <div className="faq" style={{ paddingBlock: '1.2rem', maxWidth: 760, marginInline: 'auto' }}><h1>{T('الشحن والأسئلة الشائعة', 'Shipping & FAQ')}</h1>
  <details open><summary>{T('سياسة الشحن', 'Shipping policy')}</summary><p>{T('سعر الشحن بيختلف حسب المنطقة وبيظهر عند إتمام الطلب. بنتواصل معاك لتأكيد موعد التوصيل.', 'The shipping fee depends on your area and is shown at checkout. We call you to confirm the delivery time.')}</p></details>
  <details><summary>{T('طرق الدفع', 'Payment methods')}</summary><p>{T('الدفع عند الاستلام أو فودافون كاش أو إنستاباي.', 'Cash on delivery, Vodafone Cash or InstaPay.')}</p></details>
  <details><summary>{T('أسعار الجملة', 'Wholesale')}</summary><p>{T('بتتفعل تلقائيا في السلة عند الوصول للحد الأدنى للكمية.', 'Applied automatically in your cart once you reach the minimum quantity.')}</p></details>
  <details><summary>{T('سياسة الخصوصية', 'Privacy policy')}</summary><p>{T('بنستخدم اسمك ورقمك وعنوانك فقط لتنفيذ الطلب والتواصل معاك، ولا نشاركها مع أي جهة أخرى.', 'We use your name, phone and address only to fulfil your order and contact you. We do not share them with anyone else.')}</p></details></div>; };

export default function Shop() {
  return <Layout><Routes>
    <Route index element={<Home />} /><Route path="products" element={<Products />} /><Route path="offers" element={<Products offers />} /><Route path="favorites" element={<Products favorites />} />
    <Route path="product/:id" element={<Product />} /><Route path="cart" element={<Cart />} /><Route path="checkout" element={<Checkout />} /><Route path="done/:number" element={<Done />} />
    <Route path="track" element={<Track />} /><Route path="contact" element={<Contact />} /><Route path="about" element={<About />} /><Route path="info" element={<Info />} />
    <Route path="*" element={<div className="empty">404</div>} /></Routes></Layout>;
}
