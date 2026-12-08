# ElSafeer Store — full stack

Full-stack storefront: a React front end, a Node.js (Express) + SQLite backend and an admin dashboard, with no external service needed.

## What it does

- Store front with products, categories and cart
- Admin dashboard for products, orders and content
- Express + SQLite backend, single-command setup

## Stack

`React` · `Node.js` · `Express` · `SQLite`

## Run locally

```bash
npm run setup
npm start   # store on :3000, admin on :3000/admin
```

## بالعربي

- متجر كامل: واجهة React + سيرفر Node.js (Express + SQLite) + لوحة تحكم، بدون أي خدمة خارجية.
- بيشتغل محليًا بأمر واحد، وكلمة سر الأدمن بتتولد أول تشغيل.

## Notes

Runs locally on Windows with Node 22 (or `run-windows.bat`). The first run generates an admin password and saves it to `data/FIRST-ADMIN-PASSWORD.txt`.
