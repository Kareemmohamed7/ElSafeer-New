import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
export const UPLOADS = path.join(DATA, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });
export const db = new DatabaseSync(process.env.DB_FILE || path.join(DATA, 'store.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY AUTOINCREMENT, parent_id INTEGER, name_ar TEXT NOT NULL, name_en TEXT DEFAULT '', sort INTEGER DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY AUTOINCREMENT, category_id INTEGER, name_ar TEXT NOT NULL, name_en TEXT DEFAULT '', brand TEXT DEFAULT '', desc_ar TEXT DEFAULT '', desc_en TEXT DEFAULT '', images TEXT DEFAULT '[]', featured INTEGER DEFAULT 0, active INTEGER DEFAULT 1, placeholder INTEGER DEFAULT 0, admin_note TEXT DEFAULT '', sort INTEGER DEFAULT 0, created TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS variants(id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL, label_ar TEXT DEFAULT '', label_en TEXT DEFAULT '', image TEXT DEFAULT '', price REAL DEFAULT 0, old_price REAL DEFAULT 0, wholesale_price REAL DEFAULT 0, stock INTEGER DEFAULT 0, sort INTEGER DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS zones(id INTEGER PRIMARY KEY AUTOINCREMENT, name_ar TEXT, name_en TEXT, fee REAL DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS coupons(id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE, kind TEXT DEFAULT 'percent', value REAL, min_total REAL DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT UNIQUE, name TEXT, phone TEXT, zone_id INTEGER, zone_name TEXT, address TEXT, notes TEXT, kind TEXT, payment TEXT, payment_ref TEXT, subtotal REAL, shipping REAL, discount REAL, total REAL, coupon TEXT, status TEXT DEFAULT 'new', created TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS order_items(id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, product_id INTEGER, variant_id INTEGER, name TEXT, label TEXT, price REAL, qty INTEGER);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT, body TEXT, read INTEGER DEFAULT 0, created TEXT DEFAULT (datetime('now')));
`);
try { db.exec("ALTER TABLE orders ADD COLUMN cancel_by TEXT DEFAULT ''"); } catch {}
export const getSettings = () => Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(r => [r.key, JSON.parse(r.value)]));
export const setSetting = (k, v) => db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, JSON.stringify(v));
export const tx = (fn) => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
