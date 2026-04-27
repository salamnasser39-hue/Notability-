# InkNote PWA 📝

> تطبيق ملاحظات ذكي مستوحى من Notability — يعمل على الأندرويد كـ PWA مستقل

![InkNote](icons/icon.svg)

## ✨ المميزات

| الميزة | التفاصيل |
|--------|---------|
| 🖊️ **قلم ذكي** | كتابة يدوية سلسة بـ Fabric.js مع تغيير الألوان والسمك |
| 🟡 **ماركر** | تحديد شفاف يظهر النص من تحته (Multiply blend mode) |
| ⬜ **ممحاة** | حذف المسارات بالتمرير فوقها |
| ✂️ **أداة الـ Lasso** | تحديد وتحريك ونسخ وحذف أجزاء من الكتابة |
| 📄 **PDF** | رفع PDF وعرضه كخلفية مع التنقل بين الصفحات |
| 🗂️ **مصغرات** | شريط جانبي بمصغرات الصفحات للتنقل السريع |
| 💾 **حفظ** | تصدير الملاحظات مع PDF للطباعة أو الحفظ |
| 📱 **PWA** | تثبيت كتطبيق مستقل على الأندرويد / iOS |
| 🔌 **Offline** | يعمل بدون إنترنت بعد التثبيت |

## 🚀 الرفع على GitHub Pages

### 1. إعداد المستودع
```bash
git init
git add .
git commit -m "Initial commit: InkNote PWA"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/inknote-pwa.git
git push -u origin main
```

### 2. تفعيل GitHub Pages
- اذهب إلى **Settings → Pages**
- اختر **Source: Deploy from a branch**
- اختر **Branch: main / (root)**
- احفظ → سيكون التطبيق على:
  `https://YOUR_USERNAME.github.io/inknote-pwa/`

### 3. توليد الأيقونات (اختياري)
إذا أردت أيقونات حقيقية:
```bash
npm install canvas
node generate-icons.js
```
أو استخدم: https://realfavicongenerator.net مع ملف `icons/icon.svg`

## 📂 هيكل الملفات

```
inknote-pwa/
├── index.html          ← صفحة التطبيق الرئيسية
├── style.css           ← كل الأنماط والتصميم
├── app.js              ← منطق التطبيق الكامل
├── manifest.json       ← إعدادات PWA
├── service-worker.js   ← التخزين المؤقت والعمل Offline
├── generate-icons.js   ← سكريبت توليد الأيقونات
└── icons/
    ├── icon.svg        ← الأيقونة المصدرية
    ├── icon-192.png    ← (يجب توليدها)
    └── icon-512.png    ← (يجب توليدها)
```

## 📱 تثبيت التطبيق على الأندرويد

1. افتح الرابط في **Chrome للأندرويد**
2. اضغط على ⋮ (القائمة الثلاثية)
3. اختر **"إضافة إلى الشاشة الرئيسية"**
4. سيظهر كتطبيق مستقل بدون شريط المتصفح ✅

## ⌨️ اختصارات لوحة المفاتيح

| المفتاح | الأداة |
|---------|-------|
| `P` | قلم |
| `H` | ماركر |
| `E` | ممحاة |
| `L` | لاسو |
| `Ctrl+Z` | تراجع |
| `Ctrl+Y` | إعادة |
| `Delete` | حذف المحدد |

## 🛠️ التقنيات المستخدمة

- **[Fabric.js 5.3](https://fabricjs.com/)** — محرك الرسم على Canvas
- **[PDF.js 3.11](https://mozilla.github.io/pdf.js/)** — عرض ملفات PDF
- **CSS Backdrop-filter** — تأثير الضبابية على القوائم
- **PWA APIs** — Service Worker + Web App Manifest

## 📝 ملاحظات التطوير

- لدعم **تصدير PDF حقيقي** (مع التعليقات مدمجة داخل الملف)، يمكن إضافة مكتبة `jsPDF` أو `pdf-lib`
- لدعم **المزامنة السحابية**، يمكن ربطه بـ Firebase أو Supabase
- لدعم **Apple Pencil pressure sensitivity**، يمكن استخدام `PointerEvent.pressure`

---
صُنع بـ ❤️ | InkNote PWA v1.0
