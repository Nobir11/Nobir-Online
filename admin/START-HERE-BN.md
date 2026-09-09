# Nobir website publishing update • 8 September 2026

এই package আপনার দেওয়া Public ও Admin v2 ZIP-এর update। Existing database content, accounts, storage files বা analytics history মুছে ফেলার কোনো কাজ করা হয়নি। SQL-ও নতুন field/table যোগ করে; পুরোনো content rewrite করে না।

## 1. নতুন SQL চালান

1. বর্তমান Admin → Backup & Maintenance থেকে data backup download করুন। Media backup আলাদা হলে সেটিও রাখুন।
2. নতুন Admin ZIP extract করুন।
3. `supabase/UPDATE-PUBLISHING-2026-09-08.sql` Notepad দিয়ে খুলে পুরোটা copy করুন।
4. Supabase → SQL Editor → New query → paste → Run।
5. Success এলে পরের ধাপে যান। Error হলে সেখানেই থামুন এবং error পাঠান।

আগের v2 website setup থাকলে পুরোনো SQL আবার চালানোর প্রয়োজন নেই। এই নতুন SQL `nh_admin()`-এর উপর নির্ভর করে না। Live database-এ এই migration এখানে চালানো হয়নি।

## 2. Admin deploy

নতুন Admin ZIP আপনার আগের **Admin Netlify project**-এ deploy করুন। Admin-এর আগের login, invite, student এবং course configuration আগের মতোই থাকবে।

## 3. Public deploy: এই ধাপটি এবার আলাদা

Blog-এর প্রথম HTML response এবং live sitemap তৈরি করতে এই package-এ Netlify Functions আছে। **শুধু Netlify Drop-এ Public ZIP drag-and-drop করলে এই fix চালু হবে না।** Public files এবং Functions একসঙ্গে deploy করতে হবে।

Windows-এ সহজ পদ্ধতি:

1. [Node.js](https://nodejs.org/en/download) থেকে বর্তমান LTS install করুন, যদি আগে না থাকে।
2. Public ZIP পুরোটা extract করুন। ZIP-এর ভেতর থেকেই script চালাবেন না।
3. Extract করা folder-এর `DEPLOY-PUBLIC-WINDOWS.cmd` double-click করুন।
4. Browser-এ Netlify login করুন।
5. Existing project link করার সময় **nobirstrategy.online-এর Public project** বাছুন। Admin project বা নতুন project বাছবেন না।
6. Script Public files ও Functions deploy করবে। Success না এলে window-এর error পাঠান।

Terminal দিয়ে করতে চাইলে Public ZIP extract করা folder-এ একে একে:

```sh
npx --yes netlify-cli login
npx --yes netlify-cli link
npx --yes netlify-cli deploy --prod --dir . --functions netlify/functions --no-build
```

এই Public folder আগেই prepared আছে, তাই app dependencies install বা নতুন build লাগবে না। CLI নিজে প্রয়োজনীয় deployment tooling নেয়। নতুন server code শুধু existing public publishable key ব্যবহার করে। কোনো service-role key browser বা deploy script-এ দিতে হবে না।

পরবর্তী Public update-ও Functions-সহ CLI বা Git deploy দিয়ে করবেন। শুধু static ZIP upload করলে Functions বাদ পড়ে blog ভেঙে যেতে পারে।

Netlify reference: https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/
CLI command reference: https://cli.netlify.com/commands/deploy/

## 4. Blog / Google Search Console

Deploy-এর পরে Netlify Functions তালিকায় `blog-article`, `blog-list`, `blog-sitemap` দেখুন।

- `https://nobirstrategy.online/blog` খুলে একটি article ক্লিক করুন।
- Article-এর View Page Source-এ নিজের title, article body ও নিজের canonical URL থাকবে। Published article-এর robots হবে `index, follow`।
- Article canonical format: `https://nobirstrategy.online/blog-post?slug=YOUR-EXISTING-SLUG`। পুরোনো `.html` ও trailing slash URL-ও একই article দেখায় এবং একই canonical জানায়। Slug বা database ID বদলানো হয়নি।
- `https://nobirstrategy.online/sitemap.xml`-এ একই article URL দেখুন। Sitemap এখন static site pages-এর সঙ্গে current published articles যোগ করে।
- Search Console → Sitemaps → `sitemap.xml` submit / resubmit করুন।
- Article URL Inspection → Test Live URL → indexing allowed ও correct canonical দেখলে Request Indexing করুন।
- Admin থেকে পরের article publish করলে নতুন Public ZIP লাগবে না। Publish time এলে article list ও sitemap-এর পরের request-এ সেটি আসবে। Draft, archived বা future-dated article প্রকাশ পাবে না।

Private Admin, login ও student pages-এর indexing restriction রাখা হয়েছে। Missing article 404 দেয়; temporary database error 503 দেয়, published article-কে ভুলভাবে noindex করে না।

Technical fix Google-এর indexing অনুমোদনযোগ্য করে; কখন বা আদৌ Google index করবে, সেটি Google-এর সিদ্ধান্ত। Search Console-এর আগের report live test করার পরও কিছু সময় পুরোনো তথ্য দেখাতে পারে।

Google reference: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
Sitemap reference: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap

## 5. Work controls

Admin → Work → New / Edit Project:

- **Portfolio section:** dropdown থেকে section বাছুন। Automatic রাখলে category / media অনুযায়ী group হবে। আগের custom section value রাখা আছে।
- **Featured placement → Show in the top-right featured space:** tick দিলে Work page-এর ডানদিকের featured জায়গায় card দেখাবে। Featured label নিজের মতো লিখুন। একাধিক select হলে সবচেয়ে কম Display order-এর item দেখাবে।
- Role, industry, duration, tools, challenge, approach, deliverables, results, evidence notes, alt text এবং SEO fields যোগ হয়েছে।
- Primary PDF বা gallery PDF visitor সাইটের ভেতরের popup-এ পড়তে পারবে। Browser PDF preview সমর্থন না করলে Download PDF button আছে। Browser address bar Supabase-এ যাবে না; file storage আগের জায়গাতেই থাকবে।
- Gallery files project খুললেই load হয়, পুরো Work catalog-এর সব gallery একসঙ্গে আনা হয় না।

## 6. Client Voices

Admin → **Client Voices** → Add feedback:

- Client name, role/company, feedback text, screenshot upload, screenshot description, optional avatar ও original source link দিন।
- Rating শুধু client দিলে ব্যবহার করুন। Rating ছাড়া publish করা যায়।
- Status Published করুন। Display order দিয়ে ক্রম ঠিক করুন।
- শুধু লেখা, শুধু screenshot, অথবা দুইটাই দেওয়া যায়।
- Archive করলে public section থেকে সরবে, data থাকবে।
- আগের quote-card design রাখা হয়েছে। আগে file-এ লেখা static testimonials `release-notes/PREVIOUS-CLIENT-VOICES.html`-এ সংরক্ষিত আছে। এগুলো আপনার সত্যিকারের client feedback যাচাই ছাড়া নতুন database-এ auto-publish করা হয়নি।
- নতুন testimonials table data backup-এর মধ্যে অন্তর্ভুক্ত হয়েছে।

## 7. Product controls

Admin → Products → New / Edit Product:

- **Store section:** dropdown থেকে নির্দিষ্ট section বা Automatic।
- **Featured placement:** top-right product hero-তে দেখানোর checkbox ও নিজের label, যেমন Featured / New launch / Most useful। একাধিক select হলে lowest Display order wins।
- **Access:** Free / Paid। Card-এর উপরের পুরো width-এর ribbon-এ একবার Free বা Paid দেখায়। নিচের duplicate Free label বাদ গেছে।
- **Promotion:** none / discount / limited / new।
- Discount দিতে current Price ও বেশি Original price দিন। যেমন 10 ও 20 দিলে badge নিজে 50% off দেখায়। Invalid discount save হবে না।
- Limited-time / New release label নিজের মতো দেওয়া যায়। Optional end date শেষে promotion badge ও crossed-out price লুকাবে; actual product price নিজে বদলাবে না।
- Free badge gentle animation on/off করা যায়; reduced-motion preference থাকলে animation বন্ধ থাকে।
- Short description, full description, author, version, format, language, pages, file size, copyright, license, included items, requirements, updates/support এবং SEO fields দেওয়া যায়।
- Primary / View Details buttons-এর label ও visibility আগের মতো control করতে পারবেন। Buttons ছোট screen-এ wrap করবে।
- Paid file path public catalog-এ প্রকাশ করা হয় না। Paid product-এর HTTPS checkout link ব্যবহার করুন।

## 8. ছবি, favicon ও analytics

- আপনার নতুন portrait lossless WebP-তে রাখা হয়েছে। Original foreground pixels ও transparency একই, retouch বা background পরিবর্তন করা হয়নি। Home hero position/layout আগের আছে।
- আপনার ছবির face crop দিয়ে Public ও Admin favicon দেওয়া হয়েছে। Browser পুরোনো favicon cache করলে hard refresh করুন।
- Hero ও CMS cover-এর descriptive alt text দেওয়া হয়েছে; Work / Products alt text নিজেও edit করতে পারবেন।
- Admin visitor analytics panel এবং তার script সরানো হয়েছে। Historical analytics database rows delete করা হয়নি। Analytics-ই আগের site slowness-এর কারণ ছিল কি না, সেটি নিশ্চিত করা হয়নি।

## যাচাই ও সীমা

Local JavaScript compilation, real editor save callbacks with a stub database, product filtering/offer calculations, PDF dialog, server-rendered blog HTML, sitemap, scheduled/draft exclusions, 404/503 responses এবং ZIP integrity পরীক্ষা করা হয়েছে। ফল `release-notes/VALIDATION.json`-এ আছে।

Live Netlify deploy, authenticated Supabase changes, real browser visual QA এবং Search Console-এর live test এই পরিবেশ থেকে করা হয়নি। Deploy-এর পরে একটি draft product/work/testimonial publish করে controls ও PDF নিজে দেখুন। Database content এই ZIP-এ embedded নয়, আপনার existing Supabase-এই থাকে।
