import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export async function api(path, opt = {}) {
  const token = localStorage.getItem('es_admin');
  const r = await fetch('/api' + path, { method: opt.method || 'GET', headers: { 'Content-Type': 'application/json', ...(path.startsWith('/admin') && token ? { Authorization: 'Bearer ' + token } : {}) }, body: opt.body ? JSON.stringify(opt.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && path.startsWith('/admin') && path !== '/admin/login') { localStorage.removeItem('es_admin'); location.href = '/admin'; } throw Object.assign(new Error(j.error || 'error'), { code: j.error }); }
  return j;
}
export function AppProvider({ children }) {
  const [lang, setLang] = useState(load('es_lang', 'ar'));
  const [cart, setCart] = useState(load('es_cart', []));
  const [favs, setFavs] = useState(load('es_favs', []));
  const [shop, setShop] = useState({ settings: {}, zones: [] });
  const [cats, setCats] = useState([]);
  const [toast, setToast] = useState('');
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; localStorage.setItem('es_lang', JSON.stringify(lang)); }, [lang]);
  useEffect(() => localStorage.setItem('es_cart', JSON.stringify(cart)), [cart]);
  useEffect(() => localStorage.setItem('es_favs', JSON.stringify(favs)), [favs]);
  const refresh = useCallback(() => { api('/settings').then(setShop).catch(() => {}); api('/categories').then(j => setCats(j.categories)).catch(() => {}); }, []);
  useEffect(refresh, [refresh]);
  const T = (ar, en) => (lang === 'en' ? en : ar);
  const nm = (o, k = 'name') => (lang === 'en' ? o?.[k + '_en'] || o?.[k + '_ar'] : o?.[k + '_ar']) || '';
  const S = shop.settings;
  const shopName = lang === 'en' ? S.shop_name_en || 'ElSafeer' : S.shop_name_ar || 'السفير';
  const money = (n) => `${Number(n || 0).toLocaleString(lang === 'en' ? 'en-US' : 'ar-EG', { maximumFractionDigits: 2 })} ${lang === 'en' ? 'EGP' : 'ج.م'}`;
  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2200); };
  const wmin = Number(S.wholesale_min) || 12;
  const unit = (l) => (l.qty >= wmin && l.wholesale_price > 0 && l.wholesale_price < l.price ? l.wholesale_price : l.price);
  const addToCart = (p, v, qty = 1) => {
    setCart(c => { const i = c.findIndex(x => x.variant_id === v.id); if (i >= 0) { const n = [...c]; n[i] = { ...n[i], qty: Math.min(v.stock, n[i].qty + qty) }; return n; }
      return [...c, { variant_id: v.id, product_id: p.id, name_ar: p.name_ar, name_en: p.name_en, label_ar: v.label_ar, label_en: v.label_en, image: v.image || p.images?.[0]?.url || '', price: v.price, wholesale_price: v.wholesale_price, stock: v.stock, qty }]; });
    flash(T('تمت الإضافة للسلة', 'Added to cart'));
  };
  const setQty = (id, q) => setCart(c => c.map(x => (x.variant_id === id ? { ...x, qty: Math.max(1, Math.min(x.stock || 9999, q)) } : x)));
  const remove = (id) => setCart(c => c.filter(x => x.variant_id !== id));
  const toggleFav = (id) => setFavs(f => (f.includes(id) ? f.filter(x => x !== id) : [...f, id]));
  const subtotal = cart.reduce((a, l) => a + unit(l) * l.qty, 0);
  const value = useMemo(() => ({ lang, setLang, T, nm, money, cart, setCart, addToCart, setQty, remove, favs, toggleFav, shop, S, cats, refresh, shopName, toast, flash, unit, subtotal, wmin }), [lang, cart, favs, shop, cats, toast]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
