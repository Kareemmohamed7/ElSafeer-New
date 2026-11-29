import React, { useEffect, useState, useCallback } from 'react';
import { Routes, Route, NavLink, useNavigate } from 'react-router-dom';
import { useApp, api } from './ctx.jsx';

async function uploadFile(file) {
  const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = data; });
  const k = Math.min(1, 1200 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  return (await api('/admin/upload', { method: 'POST', body: { data: c.toDataURL('image/jpeg', 0.88) } })).url;
}
const useLoad = (path, key) => { const [d, setD] = useState(null); const load = useCallback(() => api(path).then(j => setD(key ? j[key] : j)), [path]); useEffect(() => { load(); }, [load]); return [d, load, setD]; };

function Login({ onIn }) {
  const { T, lang, setLang } = useApp(); const [f, setF] = useState({ email: '', password: '' }); const [e, setE] = useState('');
  const go = async (ev) => { ev.preventDefault(); try { const j = await api('/admin/login', { method: 'POST', body: f }); localStorage.setItem('es_admin', j.token); onIn(); } catch { setE(T('بيانات الدخول غير صحيحة', 'Wrong email or password')); } };
  return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '1rem' }}><form className="card" style={{ width: 'min(400px,100%)' }} onSubmit={go}>
    <h1>{T('لوحة تحكم السفير', 'ElSafeer admin')}</h1>
    <div className="field"><label>{T('البريد', 'Email')}</label><input type="email" dir="ltr" value={f.email} onChange={x => setF({ ...f, email: x.target.value })} /></div>
    <div className="field"><label>{T('كلمة السر', 'Password')}</label><input type="password" dir="ltr" value={f.password} onChange={x => setF({ ...f, password: x.target.value })} /></div>
    {e ? <p className="err">{e}</p> : null}<button className="btn" style={{ width: '100%' }}>{T('دخول', 'Sign in')}</button>
    <p style={{ textAlign: 'center' }}><a href="#" onClick={x => { x.preventDefault(); setLang(lang === 'ar' ? 'en' : 'ar'); }}>{lang === 'ar' ? 'English' : 'العربية'}</a></p></form></div>;
}

function Dashboard() {
  const { T, money } = useApp(); const [d] = useLoad('/admin/dashboard');
  if (!d) return null;
  return (<><h1>{T('الرئيسية', 'Dashboard')}</h1>
    {d.default_pw ? <p className="note">{T('كلمة السر الحالية هي الافتراضية. غيّرها من صفحة "كلمة السر" قبل نشر الموقع.', 'You are using the default password. Change it under "Password" before launch.')}</p> : null}
    {d.placeholders ? <p className="note">{T(`${d.placeholders} منتج بأسعار تجريبية. عدّل السعر من صفحة المنتجات وهتتحول لسعر حقيقي.`, `${d.placeholders} products still have placeholder prices. Edit the price in Products and it becomes confirmed.`)}</p> : null}
    {d.hidden ? <p className="note">{T(`${d.hidden} منتج مخفي عن العملاء لأن اسمه غير واضح. راجعه وفعّله من صفحة المنتجات.`, `${d.hidden} products are hidden from customers because their names are unclear. Review and activate them in Products.`)}</p> : null}
    <div className="stats">{[[d.orders_new, T('طلبات جديدة', 'New orders')], [d.cancel_requests, T('طلبات إلغاء', 'Cancel requests')], [d.orders_total, T('كل الطلبات', 'All orders')], [money(d.revenue), T('إجمالي المبيعات', 'Sales total')], [d.active + ' / ' + d.products, T('منتجات ظاهرة', 'Visible products')], [d.messages, T('رسائل جديدة', 'New messages')]].map((s, i) => <div className="card stat" key={i}><b>{s[0]}</b><span>{s[1]}</span></div>)}</div>
    <h2>{T('آخر الطلبات', 'Recent orders')}</h2><div className="scroll"><table className="tbl"><tbody>{d.recent.map(o => <tr key={o.id}><td>{o.number}</td><td>{o.name}</td><td>{money(o.total)}</td><td><span className="tag">{o.status}</span></td></tr>)}</tbody></table></div>
    {d.low_stock.length ? <><h2>{T('مخزون منخفض', 'Low stock')}</h2><div className="scroll"><table className="tbl"><tbody>{d.low_stock.map((s, i) => <tr key={i}><td>{s.name_ar} {s.label_ar}</td><td>{s.stock}</td></tr>)}</tbody></table></div></> : null}</>);
}

function PriceCell({ v, field, onSaved }) {
  const [x, setX] = useState(v[field]); useEffect(() => setX(v[field]), [v[field]]);
  const save = async () => { if (Number(x) !== Number(v[field])) { await api('/admin/variants/' + v.id, { method: 'PATCH', body: { [field]: Number(x) } }); onSaved(); } };
  return <input type="number" min="0" value={x} onChange={e => setX(e.target.value)} onBlur={save} onKeyDown={e => e.key === 'Enter' && e.target.blur()} />;
}

function ProductForm({ p, cats, onClose, onSaved }) {
  const { T, nm } = useApp();
  const [f, setF] = useState(p || { name_ar: '', name_en: '', brand: '', desc_ar: '', desc_en: '', category_id: '', images: [], variants: [{ label_ar: '', label_en: '', price: 0, wholesale_price: 0, stock: 100, image: '' }], active: 1, featured: 0, admin_note: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const setV = (i, k, v) => set('variants', f.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const addImgs = async (files) => { setBusy(true); try { const urls = []; for (const fl of files) urls.push(await uploadFile(fl)); set('images', [...f.images, ...urls.map(url => ({ url, label: '' }))]); } catch { setErr(T('تعذر رفع الصورة', 'Upload failed')); } setBusy(false); };
  const vImg = async (i, file) => { if (!file) return; setBusy(true); try { const url = await uploadFile(file); setF(x => ({ ...x, images: [...x.images, { url, label: '' }], variants: x.variants.map((v, j) => (j === i ? { ...v, image: url } : v)) })); } catch { setErr(T('تعذر رفع الصورة', 'Upload failed')); } setBusy(false); };
  const save = async () => {
    setErr(''); if (!f.name_ar.trim()) return setErr(T('اكتب الاسم بالعربي', 'Arabic name is required'));
    try { const body = { ...f, price_confirmed: true }; p ? await api('/admin/products/' + p.id, { method: 'PUT', body }) : await api('/admin/products', { method: 'POST', body }); onSaved(); } catch { setErr(T('تعذر الحفظ', 'Save failed')); }
  };
  const flat = cats.flatMap(c => (c.parent_id ? [] : [c, ...cats.filter(s => s.parent_id === c.id)]));
  return (<div className="modal"><div className="box">
    <h2>{p ? T('تعديل منتج', 'Edit product') : T('منتج جديد', 'New product')}</h2>
    <div className="row2"><div className="field"><label>{T('الاسم بالعربي', 'Arabic name')}</label><input value={f.name_ar} onChange={e => set('name_ar', e.target.value)} /></div><div className="field"><label>{T('الاسم بالإنجليزي', 'English name')}</label><input dir="ltr" value={f.name_en} onChange={e => set('name_en', e.target.value)} /></div></div>
    <div className="row2"><div className="field"><label>{T('القسم', 'Category')}</label><select value={f.category_id || ''} onChange={e => set('category_id', e.target.value)}><option value="">-</option>{flat.map(c => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{nm(c)}</option>)}</select></div><div className="field"><label>{T('الماركة', 'Brand')}</label><input value={f.brand} onChange={e => set('brand', e.target.value)} /></div></div>
    <div className="row2"><div className="field"><label>{T('الوصف بالعربي', 'Arabic description')}</label><textarea rows="2" value={f.desc_ar} onChange={e => set('desc_ar', e.target.value)} /></div><div className="field"><label>{T('الوصف بالإنجليزي', 'English description')}</label><textarea dir="ltr" rows="2" value={f.desc_en} onChange={e => set('desc_en', e.target.value)} /></div></div>
    <div className="field"><label>{T('الصور', 'Images')}</label><div className="imgs">{f.images.map((im, i) => <div key={i}><img src={im.url} alt="" /><button onClick={() => set('images', f.images.filter((_, j) => j !== i))}>×</button></div>)}<label className="btn alt sm" style={{ alignSelf: 'center' }}>+ {T('رفع صور', 'Upload')}<input type="file" accept="image/*" multiple hidden onChange={e => addImgs([...e.target.files])} /></label></div></div>
    <label>{T('الأنواع / الأحجام والأسعار', 'Variants / sizes & prices')}</label>
    {f.variants.map((v, i) => (<div className="vrow" key={v.id || i}>
      <label style={{ margin: 0 }}>{v.image ? <img src={v.image} alt="" /> : <div className="ph" />}<input type="file" accept="image/*" hidden onChange={e => vImg(i, e.target.files[0])} /></label>
      <div><label>{T('الاسم/الحجم (عربي)', 'Label (AR)')}</label><input value={v.label_ar} onChange={e => setV(i, 'label_ar', e.target.value)} /></div>
      <div><label>{T('الاسم/الحجم (إنجليزي)', 'Label (EN)')}</label><input dir="ltr" value={v.label_en} onChange={e => setV(i, 'label_en', e.target.value)} /></div>
      <div><label>{T('السعر', 'Price')}</label><input type="number" min="0" value={v.price} onChange={e => setV(i, 'price', e.target.value)} /></div>
      <div><label>{T('سعر الجملة', 'Wholesale')}</label><input type="number" min="0" value={v.wholesale_price} onChange={e => setV(i, 'wholesale_price', e.target.value)} /></div>
      <div><label>{T('المخزون', 'Stock')}</label><input type="number" value={v.stock} onChange={e => setV(i, 'stock', e.target.value)} /></div>
      <button className="btn danger sm" onClick={() => set('variants', f.variants.filter((_, j) => j !== i))}>×</button></div>))}
    <button className="btn alt sm" onClick={() => set('variants', [...f.variants, { label_ar: '', label_en: '', price: 0, wholesale_price: 0, stock: 100, image: '' }])}>+ {T('نوع / حجم جديد', 'Add variant')}</button>
    <div className="row2" style={{ marginTop: '1rem' }}><div className="field"><label><input type="checkbox" style={{ width: 'auto' }} checked={!!f.active} onChange={e => set('active', e.target.checked ? 1 : 0)} /> {T('ظاهر للعملاء', 'Visible to customers')}</label><label><input type="checkbox" style={{ width: 'auto' }} checked={!!f.featured} onChange={e => set('featured', e.target.checked ? 1 : 0)} /> {T('منتج مميز (الرئيسية)', 'Featured (home page)')}</label></div><div className="field"><label>{T('ملاحظة داخلية (لا تظهر للعملاء)', 'Internal note (hidden)')}</label><input value={f.admin_note} onChange={e => set('admin_note', e.target.value)} /></div></div>
    {err ? <p className="err">{err}</p> : null}
    <div style={{ display: 'flex', gap: '.6rem' }}><button className="btn" disabled={busy} onClick={save}>{T('حفظ', 'Save')}</button><button className="btn alt" onClick={onClose}>{T('إلغاء', 'Cancel')}</button></div></div></div>);
}

function Products() {
  const { T, nm } = useApp(); const [list, load] = useLoad('/admin/products', 'products'); const [cats] = useLoad('/admin/categories', 'categories');
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [ed, setEd] = useState(null); const [flt, setFlt] = useState('');
  if (!list || !cats) return null;
  const sub = (id) => [id, ...cats.filter(c => c.parent_id == id).map(c => c.id)];
  const rows = list.filter(p => (!q || (p.name_ar + p.name_en + p.brand).toLowerCase().includes(q.toLowerCase())) && (!cat || sub(+cat).includes(p.category_id)) && (!flt || (flt === 'ph' ? p.placeholder : flt === 'hid' ? !p.active : true)));
  const catName = (id) => { const c = cats.find(x => x.id === id); return c ? nm(c) : '-'; };
  const del = async (p) => { if (confirm(T('حذف المنتج؟', 'Delete this product?'))) { await api('/admin/products/' + p.id, { method: 'DELETE' }); load(); } };
  return (<><h1>{T('المنتجات', 'Products')}</h1>
    <div className="toolbar"><input style={{ maxWidth: 260 }} placeholder={T('بحث...', 'Search...')} value={q} onChange={e => setQ(e.target.value)} />
      <select value={cat} onChange={e => setCat(e.target.value)}><option value="">{T('كل الأقسام', 'All categories')}</option>{cats.filter(c => !c.parent_id).flatMap(c => [<option key={c.id} value={c.id}>{nm(c)}</option>, ...cats.filter(s => s.parent_id === c.id).map(s => <option key={s.id} value={s.id}>— {nm(s)}</option>)])}</select>
      <select value={flt} onChange={e => setFlt(e.target.value)}><option value="">{T('الكل', 'All')}</option><option value="ph">{T('أسعار تجريبية', 'Placeholder prices')}</option><option value="hid">{T('مخفي', 'Hidden')}</option></select>
      <button className="btn" onClick={() => setEd('new')}>+ {T('منتج جديد', 'New product')}</button><span style={{ color: 'var(--mut)' }}>{rows.length}</span></div>
    <div className="scroll"><table className="tbl"><thead><tr><th></th><th>{T('المنتج', 'Product')}</th><th>{T('الأنواع (السعر / الجملة / المخزون)', 'Variants (price / wholesale / stock)')}</th><th></th></tr></thead><tbody>
      {rows.map(p => (<tr key={p.id} style={!p.active ? { opacity: .65 } : null}>
        <td style={{ width: 60 }}>{p.images[0] ? <img src={p.images[0].url} alt="" width="48" height="48" style={{ objectFit: 'contain' }} /> : null}</td>
        <td><b>{p.name_ar}</b><br /><span style={{ color: 'var(--mut)' }} dir="ltr">{p.name_en}</span><br /><span className="tag">{catName(p.category_id)}</span> {p.placeholder ? <span className="tag w">{T('سعر تجريبي', 'placeholder')}</span> : null} {!p.active ? <span className="tag g">{T('مخفي', 'hidden')}</span> : null}{p.admin_note ? <div style={{ fontSize: '.8rem', color: 'var(--acc)' }}>{p.admin_note}</div> : null}</td>
        <td>{p.variants.map(v => <div key={v.id} style={{ display: 'flex', gap: '.3rem', alignItems: 'center', marginBottom: '.25rem', flexWrap: 'wrap' }}><span style={{ minWidth: 110 }}>{nm(v, 'label') || '-'}</span><PriceCell v={v} field="price" onSaved={load} /><PriceCell v={v} field="wholesale_price" onSaved={load} /><PriceCell v={v} field="stock" onSaved={load} /></div>)}</td>
        <td><button className="btn alt sm" onClick={() => setEd(p)}>{T('تعديل', 'Edit')}</button> <button className="btn alt sm" onClick={async () => { await api('/admin/products/' + p.id, { method: 'PATCH', body: { active: !p.active } }); load(); }}>{p.active ? T('إخفاء', 'Hide') : T('تفعيل', 'Show')}</button> <button className="btn danger sm" onClick={() => del(p)}>×</button></td></tr>))}
    </tbody></table></div>
    {ed ? <ProductForm p={ed === 'new' ? null : ed} cats={cats} onClose={() => setEd(null)} onSaved={() => { setEd(null); load(); }} /> : null}</>);
}

function Categories() {
  const { T, nm, refresh } = useApp(); const [cats, load] = useLoad('/admin/categories', 'categories'); const [n, setN] = useState({ name_ar: '', name_en: '', parent_id: '' });
  if (!cats) return null;
  const add = async () => { if (!n.name_ar) return; await api('/admin/categories', { method: 'POST', body: n }); setN({ name_ar: '', name_en: '', parent_id: '' }); load(); refresh(); };
  const upd = async (c) => { await api('/admin/categories/' + c.id, { method: 'PUT', body: c }); load(); refresh(); };
  const del = async (c) => { try { await api('/admin/categories/' + c.id, { method: 'DELETE' }); load(); refresh(); } catch { alert(T('لا يمكن حذف قسم به منتجات أو أقسام فرعية', 'Cannot delete a category that has products or subcategories')); } };
  const Row = ({ c, sub }) => { const [x, setX] = useState(c); return <tr><td style={{ paddingInlineStart: sub ? '2rem' : undefined }}><input style={{ width: '100%' }} value={x.name_ar} onChange={e => setX({ ...x, name_ar: e.target.value })} onBlur={() => upd(x)} /></td><td><input dir="ltr" style={{ width: '100%' }} value={x.name_en} onChange={e => setX({ ...x, name_en: e.target.value })} onBlur={() => upd(x)} /></td><td>{c.n}</td><td><button className="btn alt sm" onClick={() => upd({ ...x, active: !x.active })}>{c.active ? T('ظاهر', 'Shown') : T('مخفي', 'Hidden')}</button> <button className="btn danger sm" onClick={() => del(c)}>×</button></td></tr>; };
  return (<><h1>{T('الأقسام', 'Categories')}</h1>
    <div className="card" style={{ marginBottom: '1rem' }}><div className="row2"><input placeholder={T('الاسم بالعربي', 'Arabic name')} value={n.name_ar} onChange={e => setN({ ...n, name_ar: e.target.value })} /><input dir="ltr" placeholder={T('الاسم بالإنجليزي', 'English name')} value={n.name_en} onChange={e => setN({ ...n, name_en: e.target.value })} /></div>
      <div style={{ display: 'flex', gap: '.6rem', marginTop: '.6rem', flexWrap: 'wrap' }}><select style={{ maxWidth: 260 }} value={n.parent_id} onChange={e => setN({ ...n, parent_id: e.target.value })}><option value="">{T('قسم رئيسي', 'Top-level')}</option>{cats.filter(c => !c.parent_id).map(c => <option key={c.id} value={c.id}>{T('فرعي تحت: ', 'Under: ')}{nm(c)}</option>)}</select><button className="btn" onClick={add}>+ {T('إضافة', 'Add')}</button></div></div>
    <div className="scroll"><table className="tbl"><thead><tr><th>AR</th><th>EN</th><th>{T('منتجات', 'Products')}</th><th></th></tr></thead><tbody>{cats.filter(c => !c.parent_id).flatMap(c => [<Row key={c.id} c={c} />, ...cats.filter(s => s.parent_id === c.id).map(s => <Row key={s.id} c={s} sub />)])}</tbody></table></div></>);
}

function Orders() {
  const { T, money } = useApp(); const [list, load] = useLoad('/admin/orders', 'orders'); const [open, setOpen] = useState(null);
  if (!list) return null;
  const ST = { new: T('جديد', 'New'), confirmed: T('تم التأكيد', 'Confirmed'), cancel_requested: T('طلب إلغاء من العميل', 'Cancel requested'), shipped: T('خرج للتوصيل', 'Shipped'), delivered: T('تم التسليم', 'Delivered'), cancelled: T('ملغي', 'Cancelled') };
  const PAY = { cod: T('عند الاستلام', 'COD'), vodafone: 'Vodafone Cash', instapay: 'InstaPay' };
  return (<><h1>{T('الطلبات', 'Orders')}</h1>{!list.length ? <p className="empty">{T('لا توجد طلبات بعد', 'No orders yet')}</p> : null}
    <div className="scroll"><table className="tbl"><tbody>{list.map(o => (<React.Fragment key={o.id}><tr onClick={() => setOpen(open === o.id ? null : o.id)} style={{ cursor: 'pointer' }}><td><b>{o.number}</b><br /><small>{o.created}</small></td><td>{o.name}<br /><span dir="ltr">{o.phone}</span></td><td>{money(o.total)}<br />{o.status === 'cancel_requested' ? <span className="tag w">{T('العميل طلب الإلغاء', 'customer asked to cancel')}</span> : null}{o.status === 'cancelled' && o.cancel_by === 'customer' ? <span className="tag g">{T('ألغاه العميل', 'cancelled by customer')}</span> : null} <span className="tag">{PAY[o.payment]}</span> {o.kind === 'wholesale' ? <span className="tag w">{T('جملة', 'wholesale')}</span> : null}</td>
      <td onClick={e => e.stopPropagation()}><select value={o.status} onChange={async e => { await api('/admin/orders/' + o.id, { method: 'PATCH', body: { status: e.target.value } }); load(); }}>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td></tr>
      {open === o.id ? <tr><td colSpan="4" style={{ background: '#fafdfc' }}><p>{o.zone_name} - {o.address}{o.notes ? ' | ' + o.notes : ''}</p>{o.payment_ref ? <p>{T('مرجع التحويل: ', 'Transfer ref: ')}{o.payment_ref}</p> : null}{o.items.map(i => <div key={i.id}>{i.name} {i.label} ×{i.qty} = {money(i.price * i.qty)}</div>)}<p>{T('الشحن', 'Shipping')}: {money(o.shipping)} {o.discount ? ` | ${T('خصم', 'Discount')}: ${money(o.discount)}` : ''}</p></td></tr> : null}</React.Fragment>))}</tbody></table></div></>);
}

function Simple({ title, path, cols, fresh }) {
  const { T } = useApp(); const [rows, load] = useLoad(path, 'rows'); const [n, setN] = useState(fresh);
  if (!rows) return null;
  const Row = ({ r }) => { const [x, setX] = useState(r); const save = async (v) => { await api(path + '/' + r.id, { method: 'PUT', body: v }); load(); }; return <tr>{cols.map(c => <td key={c.k}><input dir={c.ltr ? 'ltr' : undefined} type={c.num ? 'number' : 'text'} style={{ width: '100%', minWidth: 80 }} value={x[c.k]} onChange={e => setX({ ...x, [c.k]: e.target.value })} onBlur={() => save(x)} /></td>)}<td style={{ whiteSpace: 'nowrap' }}><button className="btn alt sm" onClick={() => save({ ...x, active: !x.active })}>{r.active ? T('مفعل', 'On') : T('موقوف', 'Off')}</button> <button className="btn danger sm" onClick={async () => { await api(path + '/' + r.id, { method: 'DELETE' }); load(); }}>×</button></td></tr>; };
  return (<><h2>{title}</h2><div className="scroll"><table className="tbl"><thead><tr>{cols.map(c => <th key={c.k}>{c.h}</th>)}<th></th></tr></thead><tbody>{rows.map(r => <Row key={r.id + '-' + r.active} r={r} />)}</tbody></table></div>
    <div className="card" style={{ marginTop: '.6rem', display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>{cols.map(c => <input key={c.k} style={{ flex: '1 1 120px' }} dir={c.ltr ? 'ltr' : undefined} type={c.num ? 'number' : 'text'} placeholder={c.h} value={n[c.k]} onChange={e => setN({ ...n, [c.k]: e.target.value })} />)}<button className="btn" onClick={async () => { try { await api(path, { method: 'POST', body: n }); setN(fresh); load(); } catch { alert('!'); } }}>+ {T('إضافة', 'Add')}</button></div></>);
}
function Shipping() {
  const { T, refresh } = useApp();
  return (<><h1>{T('الشحن والكوبونات', 'Shipping & coupons')}</h1>
    <Simple title={T('أسعار الشحن حسب المنطقة', 'Shipping fee by area')} path="/admin/zones" fresh={{ name_ar: '', name_en: '', fee: '' }} cols={[{ k: 'name_ar', h: T('المنطقة (عربي)', 'Area (AR)') }, { k: 'name_en', h: T('المنطقة (إنجليزي)', 'Area (EN)'), ltr: 1 }, { k: 'fee', h: T('سعر الشحن', 'Fee'), num: 1 }]} />
    <div style={{ height: '1.5rem' }} />
    <Simple title={T('كوبونات الخصم', 'Discount coupons')} path="/admin/coupons" fresh={{ code: '', kind: 'percent', value: '', min_total: '' }} cols={[{ k: 'code', h: T('الكود', 'Code'), ltr: 1 }, { k: 'kind', h: 'percent / fixed', ltr: 1 }, { k: 'value', h: T('القيمة', 'Value'), num: 1 }, { k: 'min_total', h: T('أقل إجمالي', 'Min total'), num: 1 }]} /></>);
}

function Settings() {
  const { T, refresh } = useApp(); const [s, , setS] = useLoad('/admin/settings', 'settings'); const [ok, setOk] = useState(false);
  if (!s) return null;
  const set = (k, v) => setS({ ...s, [k]: v });
  const F = ({ k, h, ltr, num }) => <div className="field"><label>{h}</label><input dir={ltr ? 'ltr' : undefined} type={num ? 'number' : 'text'} value={s[k] ?? ''} onChange={e => set(k, e.target.value)} /></div>;
  const save = async () => { await api('/admin/settings', { method: 'PUT', body: s }); refresh(); setOk(true); setTimeout(() => setOk(false), 2000); };
  return (<><h1>{T('الإعدادات', 'Settings')}</h1><div className="card"><div className="row2"><F k="shop_name_ar" h={T('اسم المتجر (عربي)', 'Shop name (AR)')} /><F k="shop_name_en" h={T('اسم المتجر (إنجليزي)', 'Shop name (EN)')} ltr /></div>
    <div className="row2"><F k="tagline_ar" h={T('وصف قصير (عربي)', 'Tagline (AR)')} /><F k="tagline_en" h={T('وصف قصير (إنجليزي)', 'Tagline (EN)')} ltr /></div>
    <div className="row2"><F k="phone" h={T('رقم الهاتف', 'Phone')} ltr /><F k="whatsapp" h={T('رقم واتساب (بصيغة دولية مثل 2010...)', 'WhatsApp (international, e.g. 2010...)')} ltr /></div>
    <div className="row2"><F k="email" h={T('البريد', 'Email')} ltr /><F k="wholesale_min" h={T('أقل كمية لسعر الجملة', 'Wholesale minimum qty')} num /></div>
    <div className="row2"><F k="address_ar" h={T('العنوان (عربي)', 'Address (AR)')} /><F k="address_en" h={T('العنوان (إنجليزي)', 'Address (EN)')} ltr /></div>
    <h3>{T('طرق الدفع', 'Payment methods')}</h3>
    <div className="pay">{[['pay_cod', T('الدفع عند الاستلام', 'Cash on delivery')], ['pay_vodafone', 'Vodafone Cash'], ['pay_instapay', 'InstaPay']].map(([k, h]) => <label key={k}><input type="checkbox" checked={!!s[k]} onChange={e => set(k, e.target.checked)} />{h}</label>)}</div>
    <div className="row2" style={{ marginTop: '.8rem' }}><F k="vodafone" h={T('رقم فودافون كاش', 'Vodafone Cash number')} ltr /><F k="instapay" h={T('عنوان إنستاباي (IPA)', 'InstaPay address (IPA)')} ltr /></div>
    <button className="btn" onClick={save}>{T('حفظ', 'Save')}</button> {ok ? <span className="ok" style={{ marginInline: '.6rem' }}>✓</span> : null}</div></>);
}
function Messages() { const { T } = useApp(); const [m, load] = useLoad('/admin/messages', 'messages'); if (!m) return null; return <><h1>{T('الرسائل', 'Messages')}</h1>{!m.length ? <p className="empty">{T('لا توجد رسائل', 'No messages')}</p> : null}{m.map(x => <div key={x.id} className="card" style={{ marginBottom: '.6rem', opacity: x.read ? .6 : 1 }}><b>{x.name}</b> <span dir="ltr">{x.phone}</span> <small>{x.created}</small><p>{x.body}</p>{!x.read ? <button className="btn alt sm" onClick={async () => { await api('/admin/messages/' + x.id, { method: 'PATCH' }); load(); }}>{T('تم القراءة', 'Mark read')}</button> : null}</div>)}</>; }
function Password() { const { T } = useApp(); const [f, setF] = useState({ current: '', next: '' }); const [m, setM] = useState(''); const go = async () => { try { await api('/admin/password', { method: 'POST', body: f }); setM('ok'); setF({ current: '', next: '' }); } catch (e) { setM(e.code); } }; return <><h1>{T('كلمة السر', 'Password')}</h1><div className="card" style={{ maxWidth: 420 }}><div className="field"><label>{T('الحالية', 'Current')}</label><input type="password" dir="ltr" value={f.current} onChange={e => setF({ ...f, current: e.target.value })} /></div><div className="field"><label>{T('الجديدة (8 أحرف على الأقل)', 'New (min 8 chars)')}</label><input type="password" dir="ltr" value={f.next} onChange={e => setF({ ...f, next: e.target.value })} /></div><button className="btn" onClick={go}>{T('تغيير', 'Change')}</button>{m === 'ok' ? <p className="ok">✓</p> : m ? <p className="err">{T('تعذر التغيير. تأكد من كلمة السر الحالية وأن الجديدة 8 أحرف على الأقل', 'Could not change. Check the current password and use 8+ characters')}</p> : null}</div></>; }

export default function Admin() {
  const { T, lang, setLang } = useApp(); const nav = useNavigate();
  const [auth, setAuth] = useState(!!localStorage.getItem('es_admin')); const [open, setOpen] = useState(false);
  if (!auth) return <Login onIn={() => { setAuth(true); nav('/admin'); }} />;
  const links = [['', T('الرئيسية', 'Dashboard'), true], ['products', T('المنتجات', 'Products')], ['categories', T('الأقسام', 'Categories')], ['orders', T('الطلبات', 'Orders')], ['shipping', T('الشحن والكوبونات', 'Shipping & coupons')], ['messages', T('الرسائل', 'Messages')], ['settings', T('الإعدادات', 'Settings')], ['password', T('كلمة السر', 'Password')]];
  return (<><div className="admbar"><button className="btn alt sm" onClick={() => setOpen(!open)}>☰</button><b>{T('لوحة تحكم السفير', 'ElSafeer admin')}</b></div>
    <div className="adm"><aside className={open ? 'open' : ''} onClick={() => setOpen(false)}><h3 style={{ color: '#fff' }}>{T('لوحة التحكم', 'Admin')}</h3>
      {links.map(([to, h, end]) => <NavLink key={to} to={'/admin/' + to} end={end || false} className={({ isActive }) => (isActive ? 'on' : '')}>{h}</NavLink>)}
      <a href="/" target="_blank">{T('عرض المتجر ↗', 'View store ↗')}</a><a href="#" onClick={e => { e.preventDefault(); setLang(lang === 'ar' ? 'en' : 'ar'); }}>{lang === 'ar' ? 'English' : 'العربية'}</a>
      <a href="#" onClick={e => { e.preventDefault(); localStorage.removeItem('es_admin'); setAuth(false); }}>{T('خروج', 'Sign out')}</a></aside>
      <main><Routes><Route index element={<Dashboard />} /><Route path="products" element={<Products />} /><Route path="categories" element={<Categories />} /><Route path="orders" element={<Orders />} /><Route path="shipping" element={<Shipping />} /><Route path="messages" element={<Messages />} /><Route path="settings" element={<Settings />} /><Route path="password" element={<Password />} /></Routes></main></div></>);
}
