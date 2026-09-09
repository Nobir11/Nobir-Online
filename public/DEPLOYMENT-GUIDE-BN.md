> SEPTEMBER 8 UPDATE: Follow START-HERE-BN.md first. Older deployment / SQL instructions below are retained for historical reference. Public now needs Netlify Functions deployment.

# Nobir: Public Website ও Admin — চূড়ান্ত আপডেট চালু করার নির্দেশনা

এই আপডেট তোমার দেওয়া দুই ZIP-এর ওপর করা হয়েছে। হোমপেজের মূল ডিজাইন, core capabilities এবং মূল CSS রাখা হয়েছে; অনুমোদিত TikTok link যোগ হয়েছে। About, Services, Work, Products, Academy, Insights ও Contact আলাদাভাবে সাজানো হয়েছে। Live hosting/database-এ এখানে কোনো পরিবর্তন করা হয়নি। নিচের একবারের setup শেষ হলে নতুন backend ফিচারগুলো চালু হবে।

## ১. ফাইলগুলো

- `NOBIR-PUBLIC-PREMIUM-FINAL-2026.zip`: Public website, assets এবং Netlify reading-index function।
- `NOBIR-ADMIN-PREMIUM-FINAL-2026.zip`: Admin, SQL updates ও Supabase Edge Functions।
- `NOBIR-SETUP-AND-BACKUP-2026.zip`: এই নির্দেশনা, release notes, পরীক্ষা, demo landing ZIP এবং তোমার মূল দুই ZIP-এর backup।

মূল ZIP-এর backup live database backup নয়। আগে বর্তমান Netlify deploy দুটি এবং Supabase database/Storage backup রেখে দাও। নতুন project বা নতুন database বানানোর প্রয়োজন নেই।

## ২. একই Supabase project-এ SQL চালাও

Admin ZIP-এর `supabase/` folder ব্যবহার করো। Supabase SQL Editor-এ এই ক্রমে:

1. `PRECHECK-2026.sql`: শুধু পরীক্ষা; missing base table থাকলে আগে existing platform setup ঠিক করো।
2. `SETUP-NEW-VERSION.sql`: আগেই চালানো থাকলে আবার দরকার নেই। Landing Pages, analytics ও CV-এর মূল setup অসম্পূর্ণ থাকলে এটি লাগবে। এটি পুরো platform-এর base profiles/blogs/courses schema তৈরি করে না।
3. `UPDATE-PREMIUM-2026.sql`: সম্পূর্ণ চালাও।
4. `UPDATE-STUDENT-PLATFORM-2026.sql`: সম্পূর্ণ চালাও।

শেষের দুই update transactional ও additive। এগুলো নিজের থেকে কোনো existing content, account বা Storage object মুছে দেয় না। Legacy enrollments রাখা হয় এবং উপযুক্ত active/completed enrollment নতুন learning system-এ নেওয়া হয়। Legacy progress JSON-এ lesson ID বা slug-এর সঙ্গে `true` থাকলে সেটিও নেওয়া হয়; অপরিচিত progress format মূল table-এ অক্ষত থাকে।

SQL error হলে migration থামবে/rollback হবে। Error না বুঝে security policy বাদ দিও না। Source-এ base schema-এর কিছু অংশ ছিল না, তাই live SQL execution ছাড়া সম্পূর্ণ schema compatibility নিশ্চিত বলা যায় না।

## ৩. Public ও Admin আলাদা deploy

Public ZIP extract করে তার root-এ `index.html`, `assets`, `css`, `js`, `_headers`, `_redirects`, `netlify.toml` রাখো। আগের Public Netlify project-এ deploy করো। Admin ZIP-এর root আগের আলাদা Admin project-এ deploy করো। Folder দুটি একসঙ্গে মিশিও না। Domain/DNS/Supabase key বদলানোর প্রয়োজন নেই।

সম্পূর্ণ Google/AI reading endpoint-এর জন্য Public project Git build বা Netlify CLI দিয়ে deploy করো। Function bundle করতে CLI-তে extracted PUBLIC root থেকে:

```sh
netlify deploy --build --prod
```

আগের Public project-ই select/link করবে। শুধু static drag-and-drop করলে main pages চলবে, কিন্তু Netlify function bundle হবে না। সে ক্ষেত্রে পরে Git/CLI deploy করো। Function setup-এর বিস্তারিত `optional-search-index/ENABLE-SEARCH-INDEX.md`-এ আছে।

সরাসরি `/about/`, `/services/`, `/work/`, `/products/`, `/academy/`, `/blog/`, `/contact/` খুলে দেখো। Slash-removal redirect যোগ কোরো না। Homepage-এর CSS edit করার দরকার নেই।

## ৪. Invitation service — আবশ্যক নতুন setup

Admin ZIP-এর `supabase/functions/admin-invite/index.ts` Supabase-এ `admin-invite` নামে deploy করো। `supabase/config.toml`-এ gateway JWT verification false রাখা আছে: function নিজেই bearer token Auth server-এ যাচাই করে, তারপর database-এর admin role যাচাই করে। এই checks মুছবে না।

Server secrets:

| Secret | কী দিতে হবে |
|---|---|
| `ADMIN_ORIGINS` | আসল Admin origin; যেমন `https://your-admin.netlify.app`। একাধিক হলে comma; trailing slash নয়। |
| `ADMIN_SITE_URL` | আসল Admin HTTPS origin। |
| `PUBLIC_SITE_URL` | `https://nobirstrategy.online` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase hosted Edge Functions-এর server environment। এগুলো browser HTML/JS-এ বসাবে না। |

Supabase Auth → URL Configuration-এ অনুমোদিত redirects রাখো:

- আসল Admin origin + `/accept-invite.html`
- আসল Admin origin + `/update-password.html`
- `https://nobirstrategy.online/account.html?mode=activate`
- `https://nobirstrategy.online/account.html?mode=reset`

Auth email provider/SMTP, verified sender এবং email limits পরীক্ষা করো। Public sign-up বন্ধ রাখো; account invitation-only। Default invitation email-এর confirmation link রাখো। Student/member/editor invitation Public account page-এ যায়; Admin invitation Admin activation page-এ যায়। Editor role-কে এই সংস্করণে Admin permission দেওয়া হয়নি।

Invitation callback-এ implicit tokens গ্রহণ এবং normal/reset PKCE flow আলাদাভাবে সামলানো হয়েছে। PKCE password-reset link যে browser-এ request করেছ সেই browser-এ খুলবে। Invitation activate করার পর অন্তত ১২ অক্ষরের password দেবে। পুরোনো মেয়াদোত্তীর্ণ invitation আবার কাজ করবে না; নতুন invite বা password reset লাগবে।

Admin এখন CORS/function connection, session expiry, SMTP delivery ও profile save-এর error স্পষ্ট দেখায়। Email আগে পাঠানো হয়েছে কিন্তু profile save ব্যর্থ হলে সেটিও আলাদা করে দেখায়—বারবার invite না পাঠিয়ে Users/Profile configuration ঠিক করো। তোমার নির্দিষ্ট error screenshot/text দেওয়া ছিল না; live SMTP delivery এখানে পরীক্ষা করা হয়নি।

## ৫. Student ও Admin profile

- Admin sidebar → **My profile**: নিজের নাম ও ছবি পরিবর্তন।
- Public `/account/`: invited student sign-in/activation/reset।
- Public `/dashboard/`: নিজের ছবি, enrolled courses, lessons done, progress, resume/review, completed filter এবং resources।
- Lesson page: completion save এবং ব্যক্তিগত lesson notes। Notes student ও administrator দেখতে পারে।
- Admin → **Users → Manage learning**: course access grant/revoke, progress review/reset, notes review এবং student record JSON download। Curriculum control আগের Courses editor-এ।
- Avatar upload PNG/JPEG/WebP, সর্বোচ্চ 5 MB; নতুন private `avatars` bucket ও signed image URL ব্যবহার করে।

Signed-in student-এর progress Supabase-এ save হওয়ার পরই UI complete দেখায়। Save ব্যর্থ হলে retry message থাকে। আলাদা account-এর progress একসঙ্গে মেশানো হয় না। Guest free learning আগের মতো browser-local থাকে; এটি account নয়। Guest progress স্বয়ংক্রিয়ভাবে authenticated progress-এ import করা হয়নি, যাতে ভুল account-এ অযাচাইকৃত completion না যায়; পুরোনো local data রাখা আছে।

Paid/member course-এ Admin course access দিলে signed-in student lessons পড়তে পারে। Payment নিজে থেকে enrollment grant করে না; payment যাচাই করে Admin access দেবে। Public course resources/cover/overview public তথ্য; protected downloads public `uploads` bucket-এ রাখবে না। Paid-only file delivery নিজের protected checkout/storage provider-এ রাখো।

## ৬. Content publish করার নিয়ম

- **Academy**: static sample courses সরানো হয়েছে। শুধু Dashboard-এর Published course দেখাবে। Course editor-এ direct thumbnail upload আছে; URL দিয়েও রাখা যায়। 16:9 PNG/JPEG/WebP, সর্বোচ্চ 5 MB। Learning points, audience, outcomes, modules/lessons ও resources পূরণ করো।
- **Work**: Portfolio section নাম দাও। একই নামে দেওয়া projects একই বিভাগে থাকবে। Blank রাখলে Featured, Case studies, Creative, Video, Documents অনুযায়ী grouping হবে। Category filter আলাদা। Case details-এ পূর্ণ গল্প, metrics, image gallery, PDF, video ও live link থাকবে।
- **Products**: Store section নাম দিয়ে ebook/PDF, templates, tools ইত্যাদি বিভাগ সাজাও। Blank হলে automatic grouping। Free/Paid, price এবং checkout URL ঠিক দাও। Paid product-এর HTTPS external checkout আবশ্যক; paid file upload checkout provider-এ করো।
- **Insights**: rich text, inline image, cover, category, featured ও schedule ব্যবহার করা যায়। Full article আলাদা page-এ।
- সব collection card-এর thumbnail 16:9; title দুই লাইন, summary দুই লাইন, body একই উচ্চতা। বড় লেখা সংক্ষিপ্তভাবে দেখায়, source থেকে মুছে না। Card থেকে full detail page-এ যায়।
- Course/Work/Product upload চলার সময় Save/close বাধা পায়, যাতে অসম্পূর্ণ file URL publish না হয়।

## ৭. Delete, export ও refresh

Content row-এর trash icon permanent Delete। Confirmation ছাড়া delete হবে না। Course delete করলে তার modules, lessons, enrollments, progress ও notes-ও চলে যেতে পারে; আগে backup করো। শুধু Archive করলে data থাকে। Shared media স্বয়ংক্রিয়ভাবে মুছে দেওয়া হয় না।

**Media** থেকে original download ও explicit file delete করা যায়। Current CMS reference থাকলে deletion আটকায়। বাইরের bookmark/পুরোনো export-এর reference জানা সম্ভব নয়।

**Backup & Maintenance**-এ:

- JSON: CMS, learning records, profiles, user directory, leads, media metadata, settings এবং analytics export। কোনো table ব্যর্থ হলে JSON-এ errors লেখা থাকে এবং UI জানায়।
- CSV: content list-এর পূর্ণ export; spreadsheet formula escaping আছে।
- ZIP: uploads/landing-assets/landing-sources/avatars bucket আলাদাভাবে download। Browser memory বাঁচাতে প্রতি export সর্বোচ্চ 150 MB; বড় collection-এর জন্য Supabase backup/individual downloads।
- **Refresh public website**: public revision বদলায়; open pages প্রায় 60 সেকেন্ডে বা tab-এ ফেরার সময় নতুন content নেয়। অসম্পূর্ণ form থাকলে আগে refresh banner আসে। Content publish করলেও revision বদলায়।

Export চলাকালীন editing থামিয়ে রাখলে snapshot বেশি consistent হবে। JSON backup password, provider settings বা সম্পূর্ণ database restore script নয়। Files-এর ZIP আলাদা। Refresh file delete করে না, storage quota কমায় না, সব visitor browser cache মুছে দিতে পারে না।

## ৮. Optional Netlify CDN purge

`supabase/functions/public-cache-purge/index.ts` একই নামে deploy করো। এই handler-ও নিজে JWT ও admin role যাচাই করে। Server secrets: `NETLIFY_AUTH_TOKEN`, `NETLIFY_SITE_ID` (Public project ID), `ADMIN_ORIGINS`। Refresh button content revision-এর সঙ্গে CDN purge call করবে। Configuration না থাকলে content refresh চলবে, CDN-এর failure/configuration message দেখাবে। Supabase Storage CDN এই function-এর আওতায় নয়।

## ৯. Landing ZIP/PDF

Built static landing page-এর ZIP-এ `index.html` এবং CSS/JS/image/font থাকবে। Root, nested `dist`/`build` folder, uppercase ZIP/INDEX এবং Mac metadata সামলানো হয়। একবারে একটি HTML page supported।

সীমা: ZIP/PDF 20 MB; extracted ZIP 50 MB; 500 files; HTML 1 MB। `.env`, secrets, server code/PHP, node_modules বা unbuilt React source supported নয়। নাম বদলে ZIP করলেও অন্য format গ্রহণ করবে না।

Landing Pages → Add → file upload → ready message → title/description/slug → Published → Save। Public URL `https://nobirstrategy.online/p/your-slug`। Setup-এর `VALID-LANDING-DEMO.zip` দিয়ে প্রথমে যাচাই করতে পারো।

HTML scripts sandbox-এ চলে; parent site session/localStorage পায় না। কিছু embedded tool-এর third-party cookies/top-level navigation লাগলে আলাদা hosting লাগতে পারে। PDF document viewer-এ খোলে; HTML-এ convert হয় না।

## ১০. Contact, newsletter ও search

Contact-এর response text ১২ ঘণ্টা; নিজের budget লিখতে পারে বা suggestion বেছে নিতে পারে। Service-সংশ্লিষ্ট goals ও সহজ form রাখা হয়েছে। Formspree endpoint আগেরটাই।

`/newsletter/` page শেয়ার করা যায়। এটি subscription collection; actual newsletter campaign ও unsubscribe processing নিজের email service-এর কাজ।

Main pages-এ metadata, canonical, structured data, robots, sitemap ও llms reference আছে। Bundled Netlify function deploy হলে:

- `/.netlify/functions/search-index`: current published summaries ও reading links।
- `/.netlify/functions/search-index?mode=sitemap`: live sitemap।
- `/.netlify/functions/search-index?mode=detail&kind=insights&slug=your-slug`: plain HTML article। `kind` হিসেবে work/products/courses-ও চলে।

Search Console-এ `/sitemap.xml` এবং কাজ করছে যাচাই করার পর function sitemap submit করো। Draft/private student records reading index-এ যায় না। Google ranking বা AI answer-এ উল্লেখ নিশ্চিত করা যায় না।

## ১১. Publish-এর পর একবার যাচাই

1. Desktop ও mobile-এ homepage, সাতটি page, menu/footer, detail pages ও card alignment দেখো। এখানে browser screenshot/visual QA চালানো হয়নি।
2. Admin login, নিজের photo, test student invitation, password activation/reset ও sign-in যাচাই করো।
3. Test course cover, lesson, Work section এবং Product section publish করো; draft যেন public না হয়।
4. Student দিয়ে দুই device-এ progress/notes sync; Admin revoke/reset; অন্য student-এর private data পড়তে না পারা যাচাই করো।
5. Test Contact/newsletter submission নিজের inbox-এ দেখো।
6. Demo landing ZIP publish, preview, assets ও delete পরীক্ষা করো।
7. JSON/CSV/file backup, test permanent Delete ও Refresh যাচাই করো।
8. Paid product external checkout ও Admin-granted course access যাচাই করো।

এই পরিবেশে live Supabase access বাধা পেয়েছিল। SQL, real email delivery, payment, hosting/CDN এবং authenticated end-to-end flow live চালানো হয়নি। Source checks ও mocked tests-এর ফল `verification/`-এ আছে। তাই এগুলোকে live-production certification বা 100% security guarantee বলা হচ্ছে না। দীর্ঘমেয়াদি ব্যবহারের জন্য security updates/provider notices পর্যবেক্ষণ প্রয়োজন।

## ১২. Rollback ও পুরোনো নির্দেশনা

আগের Netlify deploy restore করা যায়; মূল দুই ZIP `ORIGINAL-SOURCE-BACKUP.zip`-এ আছে। Frontend rollback permanent database delete undo করে না। নতুন protected catalog ও user directory policies-এর কারণে পুরোনো frontend restore করলে কিছু feature পুনরায় যাচাই লাগবে; security policies আন্দাজ করে সরিও না।

তোমার পুরোনো README/checklist/SQL `legacy-docs/`-এ রাখা হয়েছে। নতুন update-এর ক্ষেত্রে এই guide অনুসরণ করবে।
