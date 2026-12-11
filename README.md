# Alpha-Safety MinePass + Ventsim Control — 3D Demo

Интерактивная 3D-демонстрация подземного горизонта шахты (−150…−180 м) на React + Vite + TypeScript + Three.js.

- **Production URL (Vercel):** `https://ventsim-minepass-demo.vercel.app/`
- **Страница встраивания на Тильде:** `https://matrostuzov.com/ventsim-minepass-demo`

## Локальный запуск и сборка

```bash
npm ci || npm install --legacy-peer-deps
npm run dev
```

Проверка типов и боевая сборка:

```bash
npx tsc --noEmit
npm run build
```

## Экран входа в демо (`LoginGate`)

Перед монтированием 3D/WebGL-сцены приложение отображает экран входа (`src/components/LoginGate.tsx`), проверяющий SHA-256 хеши введённых логина и пароля и сохраняющий состояние сессии в `sessionStorage`.

> **Важно:** это **мягкий клиентский барьер** для защиты демонстрации от случайных посетителей и индексации поисковиками, а не полноценная серверная аутентификация. Не используйте его для защиты конфиденциальных данных или приватных API.

### Как задать свой логин и пароль (SHA-256)

Сгенерируйте 64-символьный SHA-256 хеш (в нижнем регистре) для нужного значения через Node.js:

```bash
node -e "const crypto = require('crypto'); console.log(crypto.createHash('sha256').update(process.argv[1], 'utf8').digest('hex'));" "your-value"
```

Или через системную утилиту:

```bash
printf '%s' 'your-value' | sha256sum
```

Укажите полученные хеши в переменных окружения (локально в `.env` или в настройках **Vercel → Project Settings → Environment Variables**):

```env
VITE_DEMO_LOGIN_SHA256=<sha256-хеш-логина>
VITE_DEMO_PASS_SHA256=<sha256-хеш-пароля>
```

Если переменные окружения не заданы, используются встроенные дефолтные SHA-256 хеши из `src/utils/demoAuth.ts`.

## Встраивание на Тильду и закрытие от индексации

- `index.html` содержит `<meta name="robots" content="noindex, nofollow" />`.
- `vercel.json` выставляет заголовки:
  - `Content-Security-Policy: frame-ancestors 'self' https://matrostuzov.com https://www.matrostuzov.com`
  - `X-Robots-Tag: noindex, nofollow`
- Готовый HTML/CSS-сниппет для блока `T123` на Тильде: [`docs/tilda_embed.html`](docs/tilda_embed.html).
- Пошаговая инструкция по публикации на Тильде: [`docs/TILDA_SETUP.md`](docs/TILDA_SETUP.md).
