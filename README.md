# ระบบประเมินมาตรฐานระบบบริการสุขภาพ HS4 — โรงพยาบาลโขงเจียม

โปรเจก `hs42026` พัฒนาด้วยสถาปัตยกรรมสมัยใหม่และปรับปรุงความปลอดภัยสำหรับใช้งานจริงบน HTTPS หลัง Reverse Proxy:

- **Astro 5 (SSR + Node Adapter)** — Server-side rendering ประสิทธิภาพสูง
- **REST API** — Endpoints ครบทุกฟังก์ชันภายใต้ `/api/*` (JSON + Multipart Upload)
- **Tailwind CSS v4** — Utility-first CSS พร้อม Responsive Design
- **Font Awesome 6 (`@fortawesome/fontawesome-free`)** — ไอคอนครบชุดแบบ Local Bundle
- **MySQL (`mysql2/promise`)** — เชื่อมต่อฐานข้อมูล `hs4_db` โดยตรงพร้อม Prepared Statements

---

## การติดตั้งและรันโปรเจก

### 1. ติดตั้ง Dependencies
```bash
npm install
```

### 2. ตั้งค่า Environment Variables
คัดลอกไฟล์ `.env.example` เป็น `.env` แล้วกำหนดค่าการเชื่อมต่อฐานข้อมูล MySQL (`hs4_db`) และ `SESSION_SECRET`:
```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASS=
DB_NAME=hs4_db

# ต้องมีความยาวอย่างน้อย 32 ตัวอักษรใน Production
# สร้างคีย์สุ่มด้วย: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
SESSION_SECRET=your-long-random-secret-at-least-32-chars

# การตั้งค่าสำหรับรันหลัง Reverse Proxy (Nginx / Apache / Cloudflare) บน HTTPS
TRUST_PROXY=true
COOKIE_SECURE=true
ALLOWED_ORIGINS=https://your-hospital-domain.go.th

HOST=127.0.0.1
PORT=4321
```

### 3. รันโหมดพัฒนา (Development)
```bash
npm run dev
```

### 4. Build และรันโหมด Production
```bash
npm run build
NODE_ENV=production npm start
```

---

## มาตรการความปลอดภัยที่ติดตั้งไว้
- **Strict RBAC + Real-Time Session Verification**: ตรวจสอบ `status = '1'` และ `role` ล่าสุดจาก MySQL ทุกครั้งที่เรียกหน้า/API ที่ต้องใช้สิทธิ์ (ปิดบัญชีหรือลดสิทธิ์มีผลทันที)
  - **Admin**: จัดการหมวดหลัก, หมวดรอง, เกณฑ์การประเมิน, ผู้ใช้งาน และลบเอกสารทั้งหมด
  - **User**: อัปโหลดเอกสาร, ลบเฉพาะเอกสารที่ตัวเองอัปโหลด, และแก้ไขโปรไฟล์ตัวเองผ่าน `/profile`
  - **Guest**: อ่านข้อมูลและเปิดดูเอกสารเท่านั้น
- **CSRF & Origin Validation**: เปิด `security.checkOrigin: true` พร้อม Middleware ตรวจสอบ `Origin`/`Referer` รองรับ Reverse Proxy (`X-Forwarded-Proto`, `X-Forwarded-Host`, `ALLOWED_ORIGINS`)
- **HTTP Security Headers**: `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`
- **Brute-Force Rate Limiting**: จำกัดการ Login 10 ครั้ง / 5 นาที ต่อ IP (รองรับ `X-Forwarded-For` / `CF-Connecting-IP`)
- **File Upload Magic-Byte Validation**: ตรวจสอบลายเซ็นไบต์จริงของไฟล์ (PDF, PNG, JPEG, DOC, DOCX, XLS, XLSX) ป้องกันการปลอมนามสกุลไฟล์ พร้อมป้องกัน Path Traversal และกำหนด `CSP sandbox` ใน `/uploads/:filename`
- **DOM XSS Prevention**: ใช้ `textContent` และ DOM API แทน `innerHTML` ในทุกจุดที่แสดงข้อมูลจากผู้ใช้/เซิร์ฟเวอร์

---

## โครงสร้าง REST API Endpoints

| Method | Endpoint | คำอธิบาย | สิทธิ์ |
|---|---|---|---|
| `GET` | `/api/health` | ตรวจสอบสถานะระบบ (`ok` / `degraded`) | Public |
| `POST` | `/api/auth/login` | เข้าสู่ระบบ (Rate Limit 10 ครั้ง/5 นาที) | Public |
| `POST` | `/api/auth/logout` | ออกจากระบบ | Public |
| `GET` | `/api/auth/me` | ตรวจสอบสถานะผู้ใช้ปัจจุบัน | Public |
| `GET` | `/api/topics` | ดึงรายการหมวดหลักทั้งหมดพร้อมจำนวนเอกสาร | Public |
| `POST` | `/api/topics` | เพิ่มหมวดหลักใหม่ | Admin |
| `GET` | `/api/topics/:id` | ดึงรายละเอียดหมวดหลักพร้อมหมวดรอง/หมวดย่อย/เอกสาร | Public |
| `PUT` | `/api/topics/:id` | แก้ไขชื่อหมวดหลัก | Admin |
| `DELETE` | `/api/topics/:id` | ลบหมวดหลัก | Admin |
| `GET` | `/api/sections` | ดึงรายการหมวดรอง (`?topic_id=`) | Public |
| `POST` | `/api/sections` | เพิ่มหมวดรองใหม่ | Admin |
| `PUT` | `/api/sections/:id` | แก้ไขหมวดรอง | Admin |
| `DELETE` | `/api/sections/:id` | ลบหมวดรอง | Admin |
| `GET` | `/api/sub-sections` | ดึงรายการเกณฑ์การประเมิน (`?topic_id=&section_id=`) | Public |
| `POST` | `/api/sub-sections` | เพิ่มเกณฑ์การประเมิน | Admin |
| `PUT` | `/api/sub-sections/:id` | แก้ไขเกณฑ์การประเมิน | Admin |
| `DELETE` | `/api/sub-sections/:id` | ลบเกณฑ์การประเมิน (ป้องกันหากมีเอกสารผูกอยู่) | Admin |
| `GET` | `/api/documents` | ดึงรายการเอกสาร (`?topic_id=&section_id=&subsec_id=`) | Public |
| `POST` | `/api/documents` | อัปโหลดไฟล์เอกสาร (สูงสุด 2 ไฟล์ / 20MB + Magic Bytes) | Auth |
| `DELETE` | `/api/documents/:id` | ลบเอกสารทั้งในฐานข้อมูลและไฟล์ใน `uploads/` | Admin / Owner |
| `GET` | `/api/users` | ดึงรายการผู้ใช้งาน | Admin |
| `POST` | `/api/users` | เพิ่มผู้ใช้งานใหม่ | Admin |
| `GET` | `/api/users/:id` | ดึงข้อมูลผู้ใช้งานรายบุคคล | Admin / Self |
| `PUT` | `/api/users/:id` | แก้ไขข้อมูลผู้ใช้งาน | Admin / Self |
| `DELETE` | `/api/users/:id` | ลบผู้ใช้งาน | Admin |
| `GET` | `/api/settings` | ดึงชื่อโรงพยาบาล พื้นที่รับผิดชอบ และชื่อระบบ | Admin |
| `PUT` | `/api/settings` | บันทึกข้อมูลโรงพยาบาลและชื่อระบบสำหรับใช้งานทั่วทั้งเว็บไซต์ | Admin |
| `GET` | `/uploads/:filename` | ให้บริการไฟล์เอกสารจาก `uploads/` | Public |
