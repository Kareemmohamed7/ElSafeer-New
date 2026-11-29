import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, ROOT, DATA, UPLOADS, getSettings, setSetting, tx } from './db.js';
export const hashPw = (pw) => { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(pw, s, 32).toString('hex'); };
export const checkPw = (pw, h) => { const [s, k] = String(h).split(':'); return k && crypto.timingSafeEqual(Buffer.from(k, 'hex'), crypto.scryptSync(pw, s, 32)); };
export function seed() {
  const s = getSettings();
  let firstPw = '';
  if (!('admin_hash' in s)) { firstPw = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url'); if (!process.env.ADMIN_PASSWORD) { fs.writeFileSync(path.join(DATA, 'FIRST-ADMIN-PASSWORD.txt'), `admin@elsafeer.local\n${firstPw}\nChange it from the admin page: Password.\n`); console.log(`\n=== ElSafeer first run ===\nAdmin email:    admin@elsafeer.local\nAdmin password: ${firstPw}\n(also saved in data/FIRST-ADMIN-PASSWORD.txt - change it after login)\n`); } }
  const defaults = {
    shop_name_ar: 'السفير', shop_name_en: 'ElSafeer',
    tagline_ar: 'منظفات وورقيات ومستحضرات تجميل بالجملة والقطاعي', tagline_en: 'Detergents, paper products & cosmetics, retail and wholesale',
    phone: '', whatsapp: '', email: '', address_ar: '', address_en: '', instapay: '', vodafone: '',
    pay_cod: true, pay_vodafone: true, pay_instapay: true, wholesale_min: 12, wholesale_note_ar: 'سعر الجملة عند شراء 12 قطعة فأكثر من نفس الصنف', wholesale_note_en: 'Wholesale price applies from 12 units of the same item',
    admin_email: 'admin@elsafeer.local', admin_hash: hashPw(firstPw || 'x'), admin_default_pw: true, secret: crypto.randomBytes(24).toString('hex'),
  };
  for (const [k, v] of Object.entries(defaults)) if (!(k in s)) setSetting(k, v);
  if (db.prepare('SELECT COUNT(*) c FROM zones').get().c === 0) {
    const z = [['القاهرة','Cairo',50],['الجيزة','Giza',50],['الإسكندرية','Alexandria',65],['المنوفية','Menoufia',40],['الدلتا والقناة','Delta & Canal',65],['الصعيد','Upper Egypt',90]];
    for (const [a,e,f] of z) db.prepare('INSERT INTO zones(name_ar,name_en,fee) VALUES(?,?,?)').run(a,e,f);
  }
  if (db.prepare('SELECT COUNT(*) c FROM coupons').get().c === 0) db.prepare("INSERT INTO coupons(code,kind,value,min_total) VALUES('WELCOME10','percent',10,200)").run();
  if (db.prepare('SELECT COUNT(*) c FROM products').get().c > 0) return;
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/catalog.json'), 'utf8'));
  const imgDir = path.join(ROOT, 'server/seed-images');
  for (const f of fs.existsSync(imgDir) ? fs.readdirSync(imgDir) : []) fs.copyFileSync(path.join(imgDir, f), path.join(UPLOADS, f));
  tx(() => {
    const ids = {}; let n = 0;
    const mk = (ar, parent) => { const k = (parent || 0) + '/' + ar; if (ids[k]) return ids[k]; ids[k] = Number(db.prepare('INSERT INTO categories(parent_id,name_ar,name_en,sort) VALUES(?,?,?,?)').run(parent || null, ar, cat.cat_en[ar] || '', n++).lastInsertRowid); return ids[k]; };
    for (const c of ['المنظفات','الورقيات','مستحضرات التجميل']) { const id = mk(c); for (const sub of [...new Set([...cat.products.filter(p => p.category === c).map(p => p.sub), ...(cat.subs_extra[c] || [])])]) mk(sub, id); }
    for (const p of cat.products) {
      const cid = mk(p.sub, mk(p.category));
      const r = db.prepare('INSERT INTO products(category_id,name_ar,name_en,brand,images,active,placeholder,admin_note,featured,sort) VALUES(?,?,?,?,?,?,1,?,?,?)')
        .run(cid, p.name, p.name_en, p.brand, JSON.stringify(p.images), p.hidden ? 0 : 1, p.admin_note, p.src_id % 9 === 0 ? 1 : 0, p.src_id);
      p.variants.forEach((v, i) => db.prepare('INSERT INTO variants(product_id,label_ar,label_en,image,price,wholesale_price,stock,sort) VALUES(?,?,?,?,?,?,?,?)')
        .run(r.lastInsertRowid, v.label, v.label_en, v.image || '', v.price, Math.round(v.price * 0.9), 100, i));
    }
  });
}
