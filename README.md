# MMSH BOARD — Local Logistics Management & Cargo Monitoring System

**Smart Logistics. Real-Time Control.**

MMSh Logistika kompaniyasi uchun ichki yuklarni joylashtirish, kuzatish, real vaqtda sinxronlashtirish, avtomatik eslatmalar berish va arxivlash platformasi (100 tagacha foydalanuvchi uchun).

---

## Arxitektura va Modullar

| Modul | Yo‘nalish | Vazifasi |
|---|---|---|
| **MMSH BOARD** | `/board` | Katta monitor va televizorlar uchun lokal tarmoqdagi jonli yuklar doskasi |
| **MMSH APP** | `/app/*` | Mobil qurilmalar uchun Telegram Mini App (mustaqil interfeys va autentifikatsiya) |
| **MMSH ADMIN** | `/admin/*` | Desktop administrator boshqaruv paneli (JWT himoyalangan) |
| **MMSH BOT** | Telegraf | Telegram foydalanuvchilari uchun asosiy kirish nuqtasi |
| **Backend API** | `:4000` | Express + TypeScript + Prisma (PostgreSQL) + Socket.IO + Server-side Reminder Engine |

> **Muhim:** Telegram Mini App (`/app/*`) va Desktop Dashboard (`/board`, `/admin/*`) bir-biridan to‘liq mustaqil ishlaydi va bir-biriga yo‘naltirmaydi.

---

## Tezkor ishga tushirish (Docker Compose)

1. `.env` faylini yarating:
   ```bash
   cp .env.example .env
   ```
   `.env` ichida `TELEGRAM_BOT_TOKEN`, `MINI_APP_URL` (HTTPS domen) va `JWT_SECRET` qiymatlarini kiriting.

2. Barcha servislarni ishga tushiring:
   ```bash
   docker compose up -d --build
   ```

3. Boshlang‘ich ma‘lumotlar va Admin hisobini yaratish:
   ```bash
   docker exec mmsh_backend npx prisma db seed
   ```
   Standart Admin login/parol: `admin` / `admin123` (kirganingizdan so‘ng albatta o‘zgartiring!).

4. Brauzerda oching (lokal tarmoqda):
   - Desktop Dashboard: `http://<SERVER_IP>/board`
   - Admin Panel: `http://<SERVER_IP>/admin`
   - Telegram Mini App: `https://<YOUR_HTTPS_DOMAIN>/app`

---

## Lokal ishlab chiqish (Development)

### 1. PostgreSQL
PostgreSQL bazasini ishga tushiring (`docker compose up -d postgres`) va `backend/.env` faylini yarating (`cp backend/.env.example backend/.env`).

### 2. Backend
```bash
cd backend
npm install
npx prisma db push
npx prisma db seed
npm run dev
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```
- Desktop Dashboard: `http://localhost:3000/board`
- Admin Panel: `http://localhost:3000/admin`
- Telegram Mini App (demo rejimda): `http://localhost:3000/app`

---

## Telegram Mini App uchun HTTPS (Lokal serverda)

Telegram Mini App faqat **HTTPS** orqali ochiladi. Ofisdagi lokal serverda buni eng oson yo‘llari:
1. **Cloudflare Tunnel (`cloudflared`)** — oq IP talab qilmaydi, bepul HTTPS beradi:
   ```bash
   cloudflared tunnel --url http://localhost:80
   ```
   Hosil bo‘lgan `https://...` manzilni `.env` dagi `MINI_APP_URL` ga va `@BotFather` dagi Web App URL ga kiriting.
2. **Nginx + Let's Encrypt (Certbot)** — agar ofisda statik IP va domen bo‘lsa.

---

## PostgreSQL Avtomatik Zaxira Nusxa (Backup)

`scripts/backup.sh` skriptini cron orqali har kuni tungi 02:00 da ishga tushirish mumkin:
```bash
chmod +x scripts/backup.sh
# crontab -e
0 2 * * * /path/to/mmsh-board/scripts/backup.sh >> /var/log/mmsh_backup.log 2>&1
```
