# 🔫 Rob Run Arabic — Discord Bot

بوت واحد يعمل كل شيء بأمر `/setup`

---

## ⚙️ خطوات التشغيل

### 1. إنشاء البوت على Discord
1. روح على https://discord.com/developers/applications
2. اضغط **New Application** → سمّيه
3. روح **Bot** → اضغط **Add Bot**
4. فعّل **Server Members Intent** و **Message Content Intent**
5. انسخ الـ **Token**
6. روح **OAuth2 → General** وانسخ الـ **Client ID**

### 2. دعوة البوت للسيرفر
```
https://discord.com/api/oauth2/authorize?client_id=CLIENT_ID&permissions=8&scope=bot%20applications.commands
```
استبدل `CLIENT_ID` بالـ ID بتاعك

### 3. تثبيت الـ Dependencies
```bash
npm install
```

### 4. إعداد الـ .env
```bash
cp .env.example .env
```
افتح `.env` وحط فيه:
```
BOT_TOKEN=token_هنا
CLIENT_ID=client_id_هنا
```

### 5. تشغيل البوت
```bash
node bot.js
```

---

## 🚀 بعد التشغيل

في السيرفر اكتب:
```
/setup
```
البوت هيعمل كل شيء تلقائياً 🎉

---

## 📋 الأوامر

| الأمر | الوصف | الصلاحية |
|-------|-------|----------|
| `/setup` | يعمل السيرفر كامل | Admin |
| `/commands` | يعرض كل الأوامر | الكل |
| `/verify` | توثيق الحساب | الكل |
| `/clan-apply` | التقديم للكلان | الكل |
| `/accept @user` | قبول تقديم | Mod+ |
| `/reject @user` | رفض تقديم | Mod+ |
| `/blacklist @user` | حظر من التقديم | Admin |
| `/stats` | إحصائيات السيرفر | الكل |
| `/event` | إنشاء إيفنت | Mod+ |
| `/report @user` | بلاغ على لاعب | الكل |

---

## 🏰 نظام الكلان

- كل لاعب عنده **3 محاولات** بس
- الرفض يوصله **DM تلقائي** من البوت
- القبول يديه رتبة **Clan Member** تلقائياً
- Clan Member يشوف `clan-chat` و `clan-announcements` تلقائياً
- اللي يتبلاك لست **ما يقدر يقدم تاني**

---

## 📁 هيكل السيرفر اللي هيتعمل

```
📌 المعلومات
  ├── rules
  ├── announcements
  ├── server-news
  └── roles-info

🎮 اللعبة
  ├── general-chat
  ├── rob-run-tips
  ├── weekly-wipe
  ├── market
  └── looking-for-group

🏰 الكلان (عام)
  ├── clan-rules
  ├── clan-apply
  └── clan-list

🔒 الكلان - أعضاء (Clan Member فقط)
  ├── clan-announcements
  └── clan-chat

✅ التوثيق
  ├── verify-here
  ├── verify-pending (Mod+)
  └── verified-log (Admin)

📸 الميديا
  ├── clips
  ├── screenshots
  ├── memes
  └── fan-art

🔱 الإدارة (Admin/Mod)
  ├── clan-pending
  ├── clan-logs
  ├── report-log
  ├── server-stats
  └── admin-chat

📅 الإيفنتس
  ├── events
  └── partnerships

🎙️ الصوت
  ├── 🔊 General VC
  ├── 🔊 Squad 1
  ├── 🔊 Squad 2
  └── 🔊 AFK
```
