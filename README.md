# VIRus PUBG Tournament System

نظام ويب لإدارة بطولة PUBG باستخدام Google Apps Script كخادم خلفي، وGoogle Sheets كقاعدة بيانات، وواجهة أمامية مبنية بـ HTML وTailwind CSS وVanilla JavaScript.

يوفر النظام تسجيل الفرق، عرض ترتيب مباشر للفرق النشطة، لوحة تحكم للمدير، وربط بث مباشر من YouTube يظهر لجميع الزوار بدون تسجيل دخول.

## نظرة عامة على المشروع

يهدف مشروع **VIRus PUBG Tournament System** إلى تسهيل إدارة بطولات PUBG الصغيرة والمتوسطة من خلال لوحة بسيطة وسريعة.

أهم الميزات:

- **تسجيل الفرق:** يمكن لأي فريق تسجيل بياناته من خلال نموذج التسجيل في الموقع.
- **Leaderboard مباشر:** يتم عرض الفرق النشطة فقط مرتبة حسب النقاط، ثم القتلات، ثم أقل عدد وفيات.
- **لوحة تحكم المدير:** يستطيع المدير تعديل النقاط والقتلات والوفيات، وتفعيل أو تعطيل الفرق.
- **دمج بث YouTube مباشر:** يستطيع المدير إدخال رابط بث YouTube من لوحة التحكم، ويظهر البث مباشرة في أعلى الموقع لكل الزوار.
- **قاعدة بيانات Google Sheets:** يتم تخزين بيانات الفرق والنتائج داخل Google Sheet.
- **Backend بدون سيرفر خاص:** يتم تشغيل الخادم عبر Google Apps Script Web App.

## هيكل الملفات

```text
VIRus-PUBG-Tournament-System/
├── Code.gs
├── index.html
├── script.js
└── README.md
```

### `Code.gs`

ملف الخادم الخلفي داخل Google Apps Script.

مسؤول عن:

- الاتصال بملف Google Sheets.
- إنشاء أو التحقق من الأعمدة المطلوبة.
- استقبال طلبات الواجهة من خلال `doGet` و`doPost`.
- تنفيذ العمليات التالية:
  - `registerTeam`
  - `login`
  - `getLeaderboard`
  - `updatePoints`
  - `toggleStatus`
  - `updateVideo`
- حماية أوامر المدير باستخدام بيانات الدخول.
- تخزين واسترجاع YouTube Live Stream Video ID عبر `PropertiesService`.

### `index.html`

ملف الواجهة الأمامية.

مسؤول عن:

- عرض واجهة البطولة بتصميم Dark/Neon Gaming باستخدام Tailwind CSS.
- عرض قسم البث المباشر في أعلى الصفحة.
- عرض العد التنازلي والـ Leaderboard.
- عرض نوافذ تسجيل الفريق وتسجيل الدخول.
- عرض لوحة تحكم المدير بعد تسجيل الدخول بنجاح.

### `script.js`

ملف منطق الواجهة الأمامية.

مسؤول عن:

- الاتصال برابط Google Apps Script Web App.
- إرسال واستقبال البيانات عبر `fetch`.
- فتح وإغلاق الـ Modals بأمان.
- تحميل بيانات الـ Leaderboard والبث المباشر عند فتح الصفحة.
- تسجيل دخول المدير وإظهار لوحة التحكم.
- تحديث نتائج الفرق وحالة الفريق ورابط بث YouTube.

## دليل النشر خطوة بخطوة

### 1. إنشاء Google Sheet

1. افتح Google Drive.
2. أنشئ ملف Google Sheets جديد.
3. سمّ الورقة الأولى، مثلاً:

```text
الورقة1
```

4. أضف الأعمدة التالية في الصف الأول بنفس الترتيب:

| العمود | الاسم |
|---|---|
| A | Team Name |
| B | Captain Phone |
| C | Password |
| D | Player 1 |
| E | Player 2 |
| F | Player 3 |
| G | Player 4 |
| H | Status |
| I | Points |
| J | Kills |
| K | Deaths |
| L | Created At |
| M | Updated At |

ملاحظة: الكود في `Code.gs` يستطيع إنشاء هذه الأعمدة تلقائياً إذا كانت الورقة فارغة، لكن إضافتها يدوياً يساعدك على مراجعة قاعدة البيانات بوضوح.

5. انسخ Spreadsheet ID من رابط الشيت.

مثال:

```text
https://docs.google.com/spreadsheets/d/SPREADSHEET_ID_HERE/edit
```

6. افتح `Code.gs` وعدّل الثابت التالي إذا احتجت:

```js
const SPREADSHEET_ID = 'SPREADSHEET_ID_HERE';
const SHEET_NAME = 'الورقة1';
```

### 2. نشر `Code.gs` كـ Google Web App

1. من Google Sheet اختر:

```text
Extensions > Apps Script
```

2. احذف أي كود افتراضي داخل المحرر.
3. الصق محتوى ملف `Code.gs`.
4. اضغط Save.
5. من الأعلى اختر:

```text
Deploy > New deployment
```

6. اضغط أيقونة الترس واختر:

```text
Web app
```

7. اضبط الإعدادات كالتالي:

```text
Execute as: Me
Who has access: Anyone
```

8. اضغط Deploy.
9. وافق على الصلاحيات المطلوبة.
10. انسخ رابط Web App الذي ينتهي غالباً بـ:

```text
/exec
```

مثال:

```text
https://script.google.com/macros/s/XXXXXXXXXXXX/exec
```

### 3. وضع رابط Web App داخل `script.js`

افتح ملف `script.js` وابحث عن:

```js
const GOOGLE_APPS_SCRIPT_URL = 'PASTE_YOUR_EXEC_URL_HERE';
```

استبدل القيمة برابط `/exec` الذي حصلت عليه من Google Apps Script:

```js
const GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/XXXXXXXXXXXX/exec';
```

بعد كل تعديل مهم في `Code.gs`، يجب عمل Deploy جديد أو تحديث النشر الحالي، ثم التأكد من أن رابط `/exec` في `script.js` ما زال صحيحاً.

### 4. استضافة الواجهة مجاناً باستخدام GitHub Pages

1. أنشئ حساباً على GitHub إذا لم يكن لديك حساب.
2. أنشئ Repository جديداً، مثلاً:

```text
virus-pubg-tournament
```

3. ارفع ملفات الواجهة:

```text
index.html
script.js
README.md
```

ملاحظة: ملف `Code.gs` يتم تشغيله داخل Google Apps Script، ويمكن رفعه إلى GitHub للتوثيق فقط، لكنه لا يعمل من GitHub Pages.

4. من صفحة المستودع افتح:

```text
Settings > Pages
```

5. اختر:

```text
Source: Deploy from a branch
Branch: main
Folder: /root
```

6. اضغط Save.
7. بعد دقيقة تقريباً سيظهر رابط الموقع، مثل:

```text
https://USERNAME.github.io/virus-pubg-tournament/
```

## دليل المدير وإعداد البث المباشر

### تسجيل دخول المدير

افتح الموقع، ثم اضغط زر **Login**.

استخدم بيانات الدخول التالية:

```text
Username: admin
Password: 500500
```

بعد تسجيل الدخول بنجاح ستظهر لوحة التحكم **Admin Dashboard** داخل الصفحة.

### إدارة الفرق

من لوحة التحكم يستطيع المدير:

- مشاهدة كل الفرق المسجلة، سواء كانت نشطة أو غير نشطة.
- تعديل:
  - `Points`
  - `Kills`
  - `Deaths`
- الضغط على زر **Save** لحفظ نتائج الفريق في Google Sheets.
- الضغط على زر **Activate / Deactivate** لتغيير حالة الفريق.

حالات الفرق:

- `Pending`: فريق مسجل ولم يتم تفعيله بعد.
- `Active`: فريق ظاهر في الـ Leaderboard العام.
- `Inactive`: فريق غير ظاهر في الـ Leaderboard العام.

مهم: الـ Leaderboard العام يعرض الفرق ذات الحالة `Active` فقط.

## إعداد بث YouTube المباشر

قسم البث المباشر موجود أعلى الصفحة، وهو عام ومتاح لكل الزوار بدون تسجيل دخول.

لكي يظهر البث للزوار:

1. سجّل دخولك كمدير:

```text
Username: admin
Password: 500500
```

2. افتح لوحة التحكم **Admin Dashboard**.
3. ابحث عن حقل:

```text
YouTube live URL or video ID
```

4. الصق رابط بث YouTube المباشر أو Video ID.

أمثلة روابط مقبولة:

```text
https://www.youtube.com/watch?v=VIDEO_ID
https://youtu.be/VIDEO_ID
https://www.youtube.com/live/VIDEO_ID
https://www.youtube.com/embed/VIDEO_ID
```

يمكنك أيضاً إدخال الـ Video ID فقط:

```text
VIDEO_ID
```

5. اضغط زر:

```text
Update Stream
```

6. سيقوم النظام بحفظ Video ID داخل `PropertiesService` في Google Apps Script.
7. بعد الحفظ، سيظهر البث مباشرة في iframe أعلى الموقع لكل الزوار.

لا يحتاج اللاعبون أو المشاهدون إلى تسجيل الدخول لمشاهدة البث. عند فتح الصفحة، يقوم `script.js` بجلب بيانات البث من `Code.gs` مع بيانات الـ Leaderboard، ثم يعرض الفيديو تلقائياً.

### تغيير البث أثناء البطولة

إذا تغيّر رابط البث:

1. ادخل لوحة المدير.
2. ضع الرابط الجديد في حقل YouTube.
3. اضغط **Update Stream**.
4. اطلب من الزوار تحديث الصفحة إذا لم يظهر الفيديو الجديد فوراً.

### إزالة البث

لإزالة البث من الصفحة:

1. ادخل لوحة المدير.
2. امسح محتوى حقل YouTube.
3. اضغط **Update Stream**.

سيتم حذف Video ID من `PropertiesService`، وستظهر رسالة مكان الفيديو تخبر الزوار بأنه لا يوجد بث محدد حالياً.

## ملاحظات مهمة

- لا تشارك بيانات دخول المدير مع اللاعبين.
- يمكن تغيير بيانات المدير من أعلى ملف `Code.gs`:

```js
const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = '500500';
```

- إذا عدّلت `Code.gs` بعد النشر، تذكّر تحديث Deployment في Google Apps Script.
- إذا نقلت المشروع إلى Google Sheet جديد، حدّث `SPREADSHEET_ID` داخل `Code.gs`.
- تأكد أن رابط `GOOGLE_APPS_SCRIPT_URL` في `script.js` هو رابط `/exec` وليس `/dev`.

## API Actions المستخدمة

الواجهة تتعامل مع Google Apps Script من خلال الأكشنات التالية:

```text
registerTeam   تسجيل فريق جديد
login          تسجيل دخول المدير أو الفريق
getLeaderboard جلب الترتيب وبيانات البث
updatePoints   تحديث النقاط والقتلات والوفيات
toggleStatus   تفعيل أو تعطيل الفريق
updateVideo    تحديث رابط بث YouTube
```

أوامر المدير مثل `updatePoints` و`toggleStatus` و`updateVideo` محمية، ولا تعمل إلا عند إرسال بيانات المدير الصحيحة مع الطلب.
