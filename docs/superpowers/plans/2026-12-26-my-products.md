# Кабінет «Мої продукти» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Нова сторінка кабінету `/dashboard/products`: ліцензії, куплені шрифти й шрифти з LitoGraph, зі скачуванням доступного.

**Architecture:** Лише сайт LitopysWeb (Astro SSR на Cloudflare). Дані з чинних запитів `api.litopys.win` і `litograph.pro/app/api` з токеном із cookie `litopys_token`. Чиста логіка — в `src/lib/my-products.ts` (тестується Node), сторінка лише малює. Скачування шрифту LitoGraph — через новий серверний маршрут сайту.

**Tech Stack:** Astro (.astro, TypeScript), Node 22 `node:test` з `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-26-my-products-design.md`

## Global Constraints

- Дати лише `ДД.ММ.РРРР` (01.01.2000), ніде ISO чи «26 груд.».
- Без емодзі в інтерфейсі.
- Стиль і розмітка — як у наявних сторінках кабінету (`.dash-wrap`, `.sidebar`, `.card`, `.card-header`, `.badge`, `.no-data`).
- На VPS нічого не міняти. Не комітити й не пушити без прямого прохання користувача (кроки «Commit» нижче пропускаються, доки він не скаже).
- LitoGraph API: `https://litograph.pro/app/api`, заголовок `Authorization: Bearer <litopys_token>`.

## Review Focus

1. LitoGraph-сервер недоступний (503/мережа) — блоки ліцензій і куплених шрифтів малюються, блок LitoGraph показує «Не вдалося отримати дані LitoGraph. Спробуйте пізніше.», сторінка не падає (Task 3, перевірка зі зламаною адресою).
2. Той самий шрифт у кількох замовленнях (відхилене + нове оплачене) — один рядок із найкращим станом (Task 1, тест `dedupes`).
3. Збирання повертає помилку (429 «Сервер ще обробляє…», ліміт тріалу 403) — кнопка повертається, під нею текст помилки із сервера (Task 2 віддає JSON як є; Task 3 показує `error`).
4. Немає жодної ліцензії LitoGraph і жодного проєкту — рядок «немає» + посилання, у блоці проєктів підказка; без «undefined» (Task 1, тест `no license`).
5. Безстрокова ліцензія Літопису (expiresAt null або раніше за createdAt) — «безстрокова», а не дата 1970 (Task 1, тест `perpetual`).

---

### Task 1: Логіка розділу — `src/lib/my-products.ts`

**Files:**
- Create: `src/lib/my-products.ts`
- Test: `tests/my-products.test.ts`

**Interfaces:**
- Produces:
  - `fmtDay(iso: string | null | undefined): string` → `'26.12.2026'`, порожнє → `'—'`.
  - `litopysLicenseLine(license: any, seatsCount: number): { title: string; detail: string } | null` — `null`, якщо ліцензії немає. `title` з мапи `{ full: 'Повна', jbd: 'ЖБД', br: 'ЖОВтР', trial: 'Демо' }`; `detail`: `'безстрокова'` або `'до ДД.ММ.РРРР'` (той самий розрахунок безстроковості, що в `src/pages/dashboard/licenses.astro`: немає дати / дата ≤ createdAt / рік < 2024), далі `' · N ПК'`, якщо `seatsCount > 0`.
  - `litographLicenseLine(session: any): { title: string; detail: string } | null` — з відповіді `POST /session`: `access.phase` → detail: `active` → `'діє'` + `' до ДД.ММ.РРРР'` якщо `access.fullEndsAt`; `trial` → `'тріал'`; `archive` → `'«Архів» до ДД.ММ.РРРР'` (`archiveEndsAt`); `grace` → `'скінчилась, лише перегляд до ДД.ММ.РРРР'` (`closesAt`); `pending` → `'оформлення на перевірці, лише перегляд до ДД.ММ.РРРР'`. `null`, якщо `session` немає. `title`: `'Місячна'` / `'Безстрокова'` / `'Тріал'` за `session.license?.type` і `expiresAt`, інакше `'LitoGraph'`.
  - `litographBuildBlock(session: any): string | null` — `null`, якщо `session.access.canBuild`, інакше той самий текст причини, що в detail вище (з великої літери).
  - `type PurchasedFont = { name: string; orderId: number; itemIndex: number; boughtAt: string; state: 'ready' | 'waiting' | 'rejected' }`
  - `purchasedFonts(orders: any[]): PurchasedFont[]` — пункти, де `item.id` починається з `'font-'` або є `item.downloadFile`. Стан: `order.status === 'Відхилено'` → `rejected`; `item.confirmed && item.downloadFile` → `ready`; інакше `waiting`. Один рядок на шрифт (ключ — `item.id || item.name`): перевага `ready` > `waiting` > `rejected`, при рівних — новіше `order.createdAt`. `name` без префікса «Шрифт ». Сортування за назвою.

- [ ] **Step 1: Write the failing tests** у `tests/my-products.test.ts` (`node:test`, `assert/strict`, імпорт `../src/lib/my-products.ts`):
  - `fmtDay`: `'2026-12-26T10:00:00Z'` → `'26.12.2026'`; `null` → `'—'`.
  - `perpetual`: `litopysLicenseLine({ type: 'full', expiresAt: null, createdAt: '2026-01-01' }, 2)` → `{ title: 'Повна', detail: 'безстрокова · 2 ПК' }`; з `expiresAt: '2027-01-31T00:00:00Z'` → detail `'до 31.01.2027 · 2 ПК'`; `null` → `null`.
  - `no license`: `litographLicenseLine(null)` → `null`; `litographBuildBlock({ access: { canBuild: true } })` → `null`.
  - `grace`: `litographBuildBlock({ access: { phase: 'grace', canBuild: false, closesAt: '2026-12-29T00:00:00Z' } })` → `'Скінчилась, лише перегляд до 29.12.2026'`.
  - `dedupes`: два замовлення з `items: [{ id: 'font-litopys-3', name: 'Шрифт Litopys-3' }]` — старе `status: 'Відхилено'`, нове з `confirmed: true, downloadFile: 'Litopys-3.zip'` → один елемент `{ name: 'Litopys-3', state: 'ready', orderId: <нове>, itemIndex: 0 }`; пункт `{ id: 'litopys-full' }` не потрапляє.

- [ ] **Step 2: Run** `node --experimental-strip-types --test tests/my-products.test.ts` — Expected: FAIL (модуля немає).
- [ ] **Step 3: Implement** функції в `src/lib/my-products.ts` за Interfaces. Дата — локальна, як у решті кабінету: `toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric' })` дає `26.12.2026`.
- [ ] **Step 4: Run** ту саму команду — Expected: усі PASS.
- [ ] **Step 5: Commit** (лише з дозволу) `src/lib/my-products.ts tests/my-products.test.ts`.

### Task 2: Маршрут скачування шрифту LitoGraph — `src/pages/api/litograph-font.ts`

**Files:**
- Create: `src/pages/api/litograph-font.ts`

**Interfaces:**
- Produces: `POST /api/litograph-font` з JSON `{ projectDir: string }` → тіло ZIP з `content-type` і `content-disposition` відповіді LitoGraph; помилка → JSON LitoGraph як є з його статусом; без cookie → `401 { ok:false, error:'unauthorized' }`; мережа → `502 { ok:false, error:'network' }`.

- [ ] **Step 1: Implement** `export const POST: APIRoute` за зразком `src/pages/api/download-font/[orderId].ts`: токен із cookie, `projectDir` — рядок довжиною 1–200, інакше `400`. Запит `fetch('https://litograph.pro/app/api/download/font', { method: 'POST', headers: { Authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ projectDir }) })`. Успіх — `new Response(res.body, { headers })` з двома заголовками; неуспіх — `Response.json(await res.json().catch(() => ({ ok:false, error:'bad_response' })), { status: res.status })`.
- [ ] **Step 2: Verify** `npm run build` — Expected: збірка без помилок. Потім `npm run dev` і `curl -s -X POST localhost:4321/api/litograph-font -d '{}' -H 'content-type: application/json'` — Expected: `{"ok":false,"error":"unauthorized"}` зі статусом 401.
- [ ] **Step 3: Commit** (лише з дозволу).

### Task 3: Сторінка `/dashboard/products` і пункт меню

**Files:**
- Create: `src/pages/dashboard/products.astro`
- Modify: sidebar у `src/pages/dashboard/index.astro`, `licenses.astro`, `orders.astro`, `security.astro`, `site-stats.astro` — новий `<a href="/dashboard/products" class="nav-item">` одразу після пункту «Акаунт», з `active` на новій сторінці; іконка — наявна `/icon-file-stack.svg`.

**Interfaces:**
- Consumes: усе з Task 1; `POST /api/litograph-font` з Task 2; наявний `GET /api/download-font/[orderId]?item=` (той самий клієнтський код скачування blob, що в `orders.astro`, рядки ~215–255).

- [ ] **Step 1: Implement** фронтматер: `Promise.allSettled` на `api.litopys.win/me`, `/licenses/seats`, `/orders` і `litograph.pro/app/api/session` (POST) + `litograph.pro/app/api/cmd/project:list` (POST, тіло `{}`; дані в `data`, елементи `{ projectDir, name, lastOpenedAt }`). Будь-яка відмова LitoGraph → `litographError = true`.
- [ ] **Step 2: Implement** розмітку трьох `.card`:
  - «Ліцензії»: рядок Літопису (`litopysLicenseLine`, «Керувати →» на `/dashboard/licenses`; `null` → «немає» + `/tsiny`), рядок LitoGraph (`litographLicenseLine`, «Відкрити →» на `https://litograph.pro/app/`).
  - «Куплені шрифти»: `purchasedFonts`; `ready` — кнопка «Завантажити» з `data-order-id`/`data-item-index`; `waiting` — «чекає підтвердження оплати»; `rejected` — «замовлення відхилено»; порожньо — «Куплених шрифтів поки немає.» + посилання `/litopys/shrifty`.
  - «Мої шрифти з LitoGraph»: `litographError` → текст з Review Focus 1; проєкти з датою `fmtDay(lastOpenedAt)`; кнопка «Зібрати й завантажити» з `data-project-dir`, якщо `litographBuildBlock(session) === null`, інакше причина; порожньо — «Тут з'являються проєкти з онлайн-LitoGraph і синхронізовані з ПК.»
- [ ] **Step 3: Implement** клієнтський скрипт: кнопки шрифтів — як в `orders.astro`; кнопки LitoGraph — `fetch('/api/litograph-font', { method:'POST', body: JSON.stringify({ projectDir }) })`, на час запиту текст «Збираю…» і `disabled`; 401 → `/login?next=/dashboard/products`; інша помилка → під кнопкою `error` з JSON або «Не вдалося зібрати шрифт. Спробуйте ще раз.»; успіх → blob, ім'я з `content-disposition` (`filename*=UTF-8''…`).
- [ ] **Step 4: Verify** `npm run build` — без помилок; `npm run dev`, відкрити `/dashboard/products` без входу — Expected: редірект на вхід, як інші сторінки кабінету. Тимчасово зламати адресу LitoGraph (напр. `litograph.invalid`) і переконатися, що сторінка рендериться з текстом помилки (з токеном користувача — перевіряє користувач, див. нижче), потім повернути адресу.
- [ ] **Step 5: Verify (користувач)** після входу на локальному `npm run dev`: три блоки з його даними, «Завантажити» качає куплений шрифт, «Зібрати й завантажити» качає ZIP проєкту.
- [ ] **Step 6: Commit** (лише з дозволу).
