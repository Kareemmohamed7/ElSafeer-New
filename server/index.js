import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, ROOT, UPLOADS, getSettings, setSetting, tx } from './db.js';
import { seed, hashPw, checkPw } from './seed.js';
seed();
export const app = express();
app.use(express.json({ limit: '12mb' }));
const DIST = path.join(ROOT, 'client/dist');
const err = (res, code, msg) => res.status(code).json({ error: msg });
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v, max = 500) => String(v ?? '').slice(0, max).trim();
const PRIVATE = ['admin_hash', 'secret', 'admin_email', 'admin_default_pw'];
const publicSettings = () => { const s = getSettings(); PRIVATE.forEach(k => delete s[k]); return s; };
const jparse = (t) => { try { return JSON.parse(t); } catch { return []; } };
const variantsOf = (pid, all) => db.prepare(`SELECT * FROM variants WHERE product_id=? ${all ? '' : 'AND active=1'} ORDER BY sort,id`).all(pid);
const outProd = (p, all) => ({ ...p, images: jparse(p.images), variants: variantsOf(p.id, all) });

// ---------- public ----------
app.get('/api/settings', (req, res) => res.json({ settings: publicSettings(), zones: db.prepare('SELECT * FROM zones WHERE active=1 ORDER BY id').all() }));
app.get('/api/categories', (req, res) => {
  const cats = db.prepare('SELECT * FROM categories WHERE active=1 ORDER BY sort,id').all();
  const counts = Object.fromEntries(db.prepare('SELECT category_id c, COUNT(*) n FROM products WHERE active=1 GROUP BY category_id').all().map(r => [r.c, r.n]));
  const kids = (id) => cats.filter(c => c.parent_id === id).map(c => ({ ...c, count: counts[c.id] || 0 }));
  const tree = cats.filter(c => !c.parent_id).map(c => { const subs = kids(c.id); return { ...c, subs, count: subs.reduce((a, s) => a + s.count, 0) + (counts[c.id] || 0) }; });
  res.json({ categories: tree });
});
app.get('/api/products', (req, res) => {
  const w = ['p.active=1']; const a = [];
  if (req.query.cat) { w.push('(p.category_id=? OR p.category_id IN (SELECT id FROM categories WHERE parent_id=?))'); a.push(num(req.query.cat), num(req.query.cat)); }
  if (req.query.featured) w.push('p.featured=1');
  if (req.query.q) { w.push('(p.name_ar LIKE ? OR p.name_en LIKE ? OR p.brand LIKE ?)'); const q = `%${str(req.query.q, 60)}%`; a.push(q, q, q); }
  let rows = db.prepare(`SELECT p.* FROM products p WHERE ${w.join(' AND ')} ORDER BY p.sort,p.id`).all(...a).map(p => outProd(p)).filter(p => p.variants.length);
  const minP = (p) => Math.min(...p.variants.map(v => v.price));
  if (req.query.sort === 'price_asc') rows.sort((x, y) => minP(x) - minP(y));
  if (req.query.sort === 'price_desc') rows.sort((x, y) => minP(y) - minP(x));
  if (req.query.sort === 'new') rows.sort((x, y) => y.id - x.id);
  res.json({ products: rows });
});
app.get('/api/products/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(num(req.params.id));
  if (!p) return err(res, 404, 'not found');
  const related = db.prepare('SELECT * FROM products WHERE active=1 AND category_id=? AND id<>? ORDER BY RANDOM() LIMIT 4').all(p.category_id, p.id).map(x => outProd(x));
  res.json({ product: outProd(p), related });
});
const unit = (v, qty, s) => (qty >= num(s.wholesale_min, 12) && v.wholesale_price > 0 && v.wholesale_price < v.price ? v.wholesale_price : v.price);
function discountFor(code, subtotal) {
  if (!code) return { discount: 0 };
  const c = db.prepare('SELECT * FROM coupons WHERE code=? AND active=1').get(str(code, 30).toUpperCase());
  if (!c) return { discount: 0, bad: true };
  if (subtotal < c.min_total) return { discount: 0, bad: true, min: c.min_total };
  return { discount: Math.round(c.kind === 'percent' ? subtotal * c.value / 100 : Math.min(c.value, subtotal)), code: c.code };
}
function quote(body) {
  const s = getSettings();
  const lines = []; let subtotal = 0; let wholesale = false;
  for (const it of Array.isArray(body.items) ? body.items.slice(0, 100) : []) {
    const v = db.prepare('SELECT v.*, p.name_ar, p.name_en, p.active pa FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=?').get(num(it.variant_id));
    const qty = Math.max(1, Math.min(9999, Math.floor(num(it.qty, 1))));
    if (!v || !v.active || !v.pa) throw new Error('item_unavailable');
    if (v.stock < qty) throw new Error('stock:' + v.name_ar);
    const price = unit(v, qty, s); if (price < v.price) wholesale = true;
    lines.push({ v, qty, price }); subtotal += price * qty;
  }
  if (!lines.length) throw new Error('empty');
  const zone = body.zone_id ? db.prepare('SELECT * FROM zones WHERE id=? AND active=1').get(num(body.zone_id)) : null;
  const shipping = zone ? zone.fee : 0;
  const d = discountFor(body.coupon, subtotal);
  return { lines, subtotal, shipping, discount: d.discount, coupon: d.code || '', total: subtotal - d.discount + shipping, zone, wholesale };
}
app.post('/api/coupons/check', (req, res) => { const d = discountFor(req.body.code, num(req.body.subtotal)); if (d.bad) return err(res, 400, d.min ? 'min:' + d.min : 'invalid'); res.json(d); });
app.post('/api/orders/quote', (req, res) => { try { const q = quote(req.body); res.json({ subtotal: q.subtotal, shipping: q.shipping, discount: q.discount, total: q.total, wholesale: q.wholesale }); } catch (e) { err(res, 400, e.message); } });
app.post('/api/orders', (req, res) => {
  const b = req.body || {}; const s = getSettings();
  const name = str(b.name, 80), phone = str(b.phone, 20).replace(/[\s-]/g, '');
  if (name.length < 2 || !/^\+?\d{8,15}$/.test(phone)) return err(res, 400, 'invalid_contact');
  if (!b.zone_id) return err(res, 400, 'zone_required');
  if (str(b.address, 300).length < 5) return err(res, 400, 'address_required');
  const payment = str(b.payment, 20);
  if (!['cod', 'vodafone', 'instapay'].includes(payment) || !s['pay_' + (payment === 'cod' ? 'cod' : payment)]) return err(res, 400, 'invalid_payment');
  try {
    const out = tx(() => {
      const q = quote(b);
      const number = 'ES' + Date.now().toString(36).toUpperCase().slice(-6) + crypto.randomInt(10, 99);
      const o = db.prepare('INSERT INTO orders(number,name,phone,zone_id,zone_name,address,notes,kind,payment,payment_ref,subtotal,shipping,discount,total,coupon) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(number, name, phone, q.zone.id, q.zone.name_ar, str(b.address, 300), str(b.notes, 400), q.wholesale ? 'wholesale' : 'retail', payment, str(b.payment_ref, 80), q.subtotal, q.shipping, q.discount, q.total, q.coupon);
      for (const l of q.lines) {
        db.prepare('INSERT INTO order_items(order_id,product_id,variant_id,name,label,price,qty) VALUES(?,?,?,?,?,?,?)').run(o.lastInsertRowid, l.v.product_id, l.v.id, l.v.name_ar, l.v.label_ar, l.price, l.qty);
        db.prepare('UPDATE variants SET stock=stock-? WHERE id=?').run(l.qty, l.v.id);
      }
      return { number, total: q.total };
    });
    res.json(out);
  } catch (e) { err(res, 400, e.message); }
});
app.get('/api/orders/track', (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE number=? AND phone=?').get(str(req.query.number, 30).toUpperCase(), str(req.query.phone, 20).replace(/[\s-]/g, ''));
  if (!o) return err(res, 404, 'not found');
  res.json({ order: { ...o, items: db.prepare('SELECT * FROM order_items WHERE order_id=?').all(o.id) } });
});
app.post('/api/orders/cancel', (req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE number=? AND phone=?').get(str(req.body?.number, 30).toUpperCase(), str(req.body?.phone, 20).replace(/[\s-]/g, ''));
  if (!o) return err(res, 404, 'not found');
  if (o.status === 'new') {
    tx(() => { for (const i of db.prepare('SELECT * FROM order_items WHERE order_id=?').all(o.id)) db.prepare('UPDATE variants SET stock=stock+? WHERE id=?').run(i.qty, i.variant_id); db.prepare("UPDATE orders SET status='cancelled', cancel_by='customer' WHERE id=?").run(o.id); });
    return res.json({ status: 'cancelled' });
  }
  if (o.status === 'confirmed') { db.prepare("UPDATE orders SET status='cancel_requested', cancel_by='customer' WHERE id=?").run(o.id); return res.json({ status: 'cancel_requested' }); }
  if (o.status === 'cancel_requested' || o.status === 'cancelled') return res.json({ status: o.status });
  err(res, 400, 'cannot_cancel');
});
app.post('/api/contact', (req, res) => {
  const b = req.body || {}; if (str(b.body, 1000).length < 3) return err(res, 400, 'empty');
  db.prepare('INSERT INTO messages(name,phone,body) VALUES(?,?,?)').run(str(b.name, 80), str(b.phone, 20), str(b.body, 1000)); res.json({ ok: true });
});

// ---------- admin ----------
const sign = (p) => crypto.createHmac('sha256', getSettings().secret).update(p).digest('hex');
app.post('/api/admin/login', (req, res) => {
  const s = getSettings(); const { email, password } = req.body || {};
  if (str(email, 100).toLowerCase() !== s.admin_email.toLowerCase() || !checkPw(String(password || ''), s.admin_hash)) return err(res, 401, 'bad_credentials');
  const exp = Date.now() + 7 * 864e5; res.json({ token: exp + '.' + sign('a' + exp), default_pw: !!s.admin_default_pw });
});
const admin = express.Router();
admin.use((req, res, next) => {
  const [exp, sig] = String(req.headers.authorization || '').replace('Bearer ', '').split('.');
  if (!exp || !sig || Number(exp) < Date.now() || sig !== sign('a' + exp)) return err(res, 401, 'auth');
  next();
});
app.use('/api/admin', admin);
admin.post('/password', (req, res) => {
  const s = getSettings(); const { current, next } = req.body || {};
  if (!checkPw(String(current || ''), s.admin_hash)) return err(res, 400, 'wrong_current');
  if (String(next || '').length < 8) return err(res, 400, 'short');
  setSetting('admin_hash', hashPw(String(next))); setSetting('admin_default_pw', false); res.json({ ok: true });
});
admin.get('/dashboard', (req, res) => {
  const one = (q, ...a) => db.prepare(q).get(...a);
  res.json({
    orders_new: one("SELECT COUNT(*) c FROM orders WHERE status='new'").c, cancel_requests: one("SELECT COUNT(*) c FROM orders WHERE status='cancel_requested'").c, orders_total: one('SELECT COUNT(*) c FROM orders').c,
    revenue: one("SELECT COALESCE(SUM(total),0) t FROM orders WHERE status NOT IN ('cancelled')").t,
    products: one('SELECT COUNT(*) c FROM products').c, active: one('SELECT COUNT(*) c FROM products WHERE active=1').c,
    placeholders: one('SELECT COUNT(*) c FROM products WHERE placeholder=1').c, hidden: one('SELECT COUNT(*) c FROM products WHERE active=0').c,
    low_stock: db.prepare('SELECT p.id,p.name_ar,v.label_ar,v.stock FROM variants v JOIN products p ON p.id=v.product_id WHERE v.stock<=5 AND v.active=1 AND p.active=1 LIMIT 10').all(),
    messages: one('SELECT COUNT(*) c FROM messages WHERE read=0').c, default_pw: !!getSettings().admin_default_pw,
    recent: db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 6').all(),
  });
});
admin.get('/products', (req, res) => {
  const rows = db.prepare('SELECT * FROM products ORDER BY sort,id').all().map(p => outProd(p, true));
  res.json({ products: rows });
});
const saveProduct = (id, b) => tx(() => {
  const imgs = (Array.isArray(b.images) ? b.images : []).map(i => (typeof i === 'string' ? { url: i, label: '' } : { url: str(i.url, 300), label: str(i.label, 80) })).filter(i => i.url);
  const f = [num(b.category_id) || null, str(b.name_ar, 150), str(b.name_en, 150), str(b.brand, 80), str(b.desc_ar, 3000), str(b.desc_en, 3000), JSON.stringify(imgs), b.featured ? 1 : 0, b.active === false || b.active === 0 ? 0 : 1, str(b.admin_note, 500)];
  if (!f[1]) throw new Error('name_required');
  if (id) { db.prepare('UPDATE products SET category_id=?,name_ar=?,name_en=?,brand=?,desc_ar=?,desc_en=?,images=?,featured=?,active=?,admin_note=? WHERE id=?').run(...f, id); }
  else id = Number(db.prepare('INSERT INTO products(category_id,name_ar,name_en,brand,desc_ar,desc_en,images,featured,active,admin_note,sort) VALUES(?,?,?,?,?,?,?,?,?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM products))').run(...f).lastInsertRowid);
  if (Array.isArray(b.variants)) {
    const keep = [];
    b.variants.forEach((v, i) => {
      const vals = [str(v.label_ar, 80), str(v.label_en, 80), str(v.image, 300), Math.max(0, num(v.price)), Math.max(0, num(v.old_price)), Math.max(0, num(v.wholesale_price)), Math.floor(num(v.stock)), i, v.active === false || v.active === 0 ? 0 : 1];
      if (v.id && db.prepare('SELECT 1 FROM variants WHERE id=? AND product_id=?').get(v.id, id)) { db.prepare('UPDATE variants SET label_ar=?,label_en=?,image=?,price=?,old_price=?,wholesale_price=?,stock=?,sort=?,active=? WHERE id=?').run(...vals, v.id); keep.push(v.id); }
      else keep.push(Number(db.prepare('INSERT INTO variants(label_ar,label_en,image,price,old_price,wholesale_price,stock,sort,active,product_id) VALUES(?,?,?,?,?,?,?,?,?,?)').run(...vals, id).lastInsertRowid));
    });
    for (const old of db.prepare('SELECT id FROM variants WHERE product_id=?').all(id)) if (!keep.includes(old.id)) db.prepare('UPDATE variants SET active=0 WHERE id=?').run(old.id);
    if (b.price_confirmed) db.prepare('UPDATE products SET placeholder=0 WHERE id=?').run(id);
  }
  return id;
});
admin.post('/products', (req, res) => { try { const id = saveProduct(0, req.body || {}); res.json({ product: outProd(db.prepare('SELECT * FROM products WHERE id=?').get(id), true) }); } catch (e) { err(res, 400, e.message); } });
admin.put('/products/:id', (req, res) => { try { const id = saveProduct(num(req.params.id), req.body || {}); res.json({ product: outProd(db.prepare('SELECT * FROM products WHERE id=?').get(id), true) }); } catch (e) { err(res, 400, e.message); } });
admin.patch('/variants/:id', (req, res) => {
  const v = db.prepare('SELECT * FROM variants WHERE id=?').get(num(req.params.id)); if (!v) return err(res, 404, 'nf');
  const b = req.body || {};
  db.prepare('UPDATE variants SET price=?,wholesale_price=?,stock=? WHERE id=?').run(b.price !== undefined ? Math.max(0, num(b.price)) : v.price, b.wholesale_price !== undefined ? Math.max(0, num(b.wholesale_price)) : v.wholesale_price, b.stock !== undefined ? Math.floor(num(b.stock)) : v.stock, v.id);
  if (b.price !== undefined) db.prepare('UPDATE products SET placeholder=0 WHERE id=?').run(v.product_id);
  res.json({ ok: true });
});
admin.patch('/products/:id', (req, res) => { const b = req.body || {}; if ('active' in b) db.prepare('UPDATE products SET active=? WHERE id=?').run(b.active ? 1 : 0, num(req.params.id)); if ('featured' in b) db.prepare('UPDATE products SET featured=? WHERE id=?').run(b.featured ? 1 : 0, num(req.params.id)); res.json({ ok: true }); });
admin.delete('/products/:id', (req, res) => { const id = num(req.params.id); if (db.prepare('SELECT 1 FROM order_items WHERE product_id=?').get(id)) { db.prepare('UPDATE products SET active=0 WHERE id=?').run(id); return res.json({ hidden: true }); } db.prepare('DELETE FROM variants WHERE product_id=?').run(id); db.prepare('DELETE FROM products WHERE id=?').run(id); res.json({ ok: true }); });
admin.get('/categories', (req, res) => res.json({ categories: db.prepare('SELECT c.*,(SELECT COUNT(*) FROM products p WHERE p.category_id=c.id) n FROM categories c ORDER BY sort,id').all() }));
admin.post('/categories', (req, res) => { const b = req.body || {}; if (!str(b.name_ar)) return err(res, 400, 'name_required'); const r = db.prepare('INSERT INTO categories(parent_id,name_ar,name_en,sort) VALUES(?,?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM categories))').run(num(b.parent_id) || null, str(b.name_ar, 80), str(b.name_en, 80)); res.json({ id: Number(r.lastInsertRowid) }); });
admin.put('/categories/:id', (req, res) => { const b = req.body || {}; db.prepare('UPDATE categories SET name_ar=?,name_en=?,active=? WHERE id=?').run(str(b.name_ar, 80), str(b.name_en, 80), b.active === false ? 0 : 1, num(req.params.id)); res.json({ ok: true }); });
admin.delete('/categories/:id', (req, res) => { const id = num(req.params.id); if (db.prepare('SELECT 1 FROM products WHERE category_id=?').get(id) || db.prepare('SELECT 1 FROM categories WHERE parent_id=?').get(id)) return err(res, 400, 'not_empty'); db.prepare('DELETE FROM categories WHERE id=?').run(id); res.json({ ok: true }); });
admin.get('/orders', (req, res) => res.json({ orders: db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 300').all().map(o => ({ ...o, items: db.prepare('SELECT * FROM order_items WHERE order_id=?').all(o.id) })) }));
admin.patch('/orders/:id', (req, res) => {
  const ST = ['new', 'confirmed', 'cancel_requested', 'shipped', 'delivered', 'cancelled']; const st = str(req.body.status, 20); if (!ST.includes(st)) return err(res, 400, 'status');
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(num(req.params.id)); if (!o) return err(res, 404, 'nf');
  tx(() => { if (st === 'cancelled' && o.status !== 'cancelled') for (const i of db.prepare('SELECT * FROM order_items WHERE order_id=?').all(o.id)) db.prepare('UPDATE variants SET stock=stock+? WHERE id=?').run(i.qty, i.variant_id);
    if (o.status === 'cancelled' && st !== 'cancelled') for (const i of db.prepare('SELECT * FROM order_items WHERE order_id=?').all(o.id)) db.prepare('UPDATE variants SET stock=stock-? WHERE id=?').run(i.qty, i.variant_id);
    db.prepare('UPDATE orders SET status=? WHERE id=?').run(st, o.id); });
  res.json({ ok: true });
});
const crud = (name, table, cols) => {
  admin.get('/' + name, (req, res) => res.json({ rows: db.prepare(`SELECT * FROM ${table} ORDER BY id`).all() }));
  admin.post('/' + name, (req, res) => { const b = req.body || {}; try { db.prepare(`INSERT INTO ${table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`).run(...cols.map(c => (typeof b[c] === 'number' ? b[c] : c === 'code' ? str(b[c], 30).toUpperCase() : (c.startsWith('name') || c === 'kind' ? str(b[c], 80) : num(b[c]))))); res.json({ ok: true }); } catch (e) { err(res, 400, 'invalid'); } });
  admin.put('/' + name + '/:id', (req, res) => { const b = req.body || {}; db.prepare(`UPDATE ${table} SET ${cols.map(c => c + '=?').join(',')}, active=? WHERE id=?`).run(...cols.map(c => (c.startsWith('name') || c === 'kind' ? str(b[c], 80) : c === 'code' ? str(b[c], 30).toUpperCase() : num(b[c]))), b.active === false || b.active === 0 ? 0 : 1, num(req.params.id)); res.json({ ok: true }); });
  admin.delete('/' + name + '/:id', (req, res) => { db.prepare(`DELETE FROM ${table} WHERE id=?`).run(num(req.params.id)); res.json({ ok: true }); });
};
crud('zones', 'zones', ['name_ar', 'name_en', 'fee']);
crud('coupons', 'coupons', ['code', 'kind', 'value', 'min_total']);
admin.get('/settings', (req, res) => res.json({ settings: publicSettings() }));
admin.put('/settings', (req, res) => {
  const ok = ['shop_name_ar', 'shop_name_en', 'tagline_ar', 'tagline_en', 'phone', 'whatsapp', 'email', 'address_ar', 'address_en', 'instapay', 'vodafone', 'pay_cod', 'pay_vodafone', 'pay_instapay', 'wholesale_min', 'wholesale_note_ar', 'wholesale_note_en'];
  for (const k of ok) if (k in (req.body || {})) setSetting(k, typeof req.body[k] === 'boolean' ? req.body[k] : k === 'wholesale_min' ? Math.max(1, num(req.body[k], 12)) : str(req.body[k], 300));
  res.json({ ok: true });
});
admin.get('/messages', (req, res) => res.json({ messages: db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 200').all() }));
admin.patch('/messages/:id', (req, res) => { db.prepare('UPDATE messages SET read=1 WHERE id=?').run(num(req.params.id)); res.json({ ok: true }); });
admin.post('/upload', (req, res) => {
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/.exec(String(req.body?.data || ''));
  if (!m) return err(res, 400, 'image_only');
  const buf = Buffer.from(m[2], 'base64'); if (buf.length > 8e6) return err(res, 400, 'too_big');
  const name = 'u' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex') + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]);
  fs.writeFileSync(path.join(UPLOADS, name), buf); res.json({ url: '/uploads/' + name });
});
admin.use((req, res) => err(res, 404, 'nf'));

// ---------- static / SEO ----------
app.use('/uploads', express.static(UPLOADS, { maxAge: '7d', setHeaders: (r) => r.setHeader('X-Content-Type-Options', 'nosniff') }));
app.use('/assets', express.static(path.join(DIST, 'assets'), { maxAge: '30d', immutable: true }));
app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nSitemap: ${req.protocol}://${req.get('host')}/sitemap.xml\n`));
app.get('/sitemap.xml', (req, res) => {
  const base = `${req.protocol}://${req.get('host')}`;
  const urls = ['/', '/products', '/about', '/contact', ...db.prepare('SELECT id FROM products WHERE active=1').all().map(p => '/product/' + p.id)];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${base}${u}</loc></url>`).join('')}</urlset>`);
});
app.use('/api', (req, res) => err(res, 404, 'nf'));
app.use(express.static(DIST));
app.get('*', (req, res) => { const f = path.join(DIST, 'index.html'); fs.existsSync(f) ? res.sendFile(f) : res.status(503).send('Run: npm run build'); });
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`ElSafeer store running: http://localhost:${port}   (admin: /admin)`));
}
