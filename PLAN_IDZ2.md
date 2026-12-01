# План ИДЗ2: Автотесты и CI/CD для Kanji N5

## Обзор проекта
- **Стек**: Vite 5, ES-модули, Supabase (Auth + DB), чистый JS без фреймворков
- **Точка входа**: `app.js` (UI + orchestration), чистая логика в `domain/`
- **Сборка**: `pnpm build` → папка `dist/`

---

## 1. ТЕСТЫ: Выбор фреймворков и стратегия

### 1.1 Рекомендуемые фреймворки
| Уровень | Фреймворк | Обоснование |
|---------|-----------|-------------|
| **Unit** | **Vitest** | Нативная поддержка Vite/ESM, быстрый, совместим с Jest API, работает с `import.meta` |
| **E2E** | **Playwright** | Кроссбраузерный, поддерживает auth flow, надежный для SPA с Supabase |

**Почему НЕ Jest**: Требует лишней конфигурации для ESM + Vite.  
**Почему НЕ Cypress**: Тяжелее, сложнее в CI без GUI.

### 1.2 Структура тестов
```
tests/
├── unit/
│   ├── domain/
│   │   ├── card-selector.test.js      # selectNextKanji, WEIGHTS, защита от дублей
│   │   └── progress-summary.test.js   # computeSummary, formatSummary
│   ├── lib/
│   │   └── offline-store.test.js      # readProgressCache, writePending и т.д.
│   └── repositories/
│       ├── kanji.repository.test.js
│       └── progress.repository.test.js
├── e2e/
│   ├── auth.spec.js                   # вход, регистрация, выход
│   ├── card-flow.spec.js              # основной сценарий: показ → флип → оценка → сохранение
│   └── edge-cases.spec.js             # двойной клик, офлайн, смена фильтра
├── setup/
│   ├── vitest.setup.js                # глобальные моки для unit
│   └── playwright.setup.js            # auth state, test users
└── fixtures/
    ├── kanji-sample.json
    └── mock-supabase.js
```

### 1.3 Конкретные тесты (MVP — по одному на категорию)

#### Unit: `domain/card-selector.test.js`
- **Основной сценарий**: `selectNextKanji` возвращает индекс карточки с весом `unknown > hard > easy > known`
- **Пограничный случай**: `lastShownIndex` защита — при единственном кандидате не выбрасывает ошибку, при нескольких — не возвращает дубль подряд

#### Unit: `domain/progress-summary.test.js`
- **Основной сценарий**: `computeSummary` корректно считает `unknown` для карточек без прогресса
- **Пограничный случай**: пустой `progress` + непустой `allKanji` → все `unknown`

#### E2E: `e2e/card-flow.spec.js` (Playwright)
- **Основной сценарий**: авторизация → показ карточки → клик «Показать ответ» → выбор оценки → проверка, что прогресс обновился в UI и ушел в Supabase (через мок или test-аккаунт)
- **Пограничный случай**: быстрые клики по кнопке оценки (double-click защита) — отправляется только один запрос, UI не ломается

### 1.4 npm-скрипты
```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "test:e2e:ui": "playwright test --ui",
    "test:all": "pnpm test && pnpm test:e2e"
  }
}
```

---

## 2. ПУБЛИКАЦИЯ: GitHub Actions → GitHub Pages

### 2.1 Файл `.github/workflows/deploy.yml`
```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          version: 9
          run_install: false

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Run unit tests
        run: pnpm test

      - name: Build
        env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}
        run: pnpm build

      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

### 2.2 Настройки в GitHub (нужно сделать ВРУЧНУЮ перед первым пушем)

| Настройка | Где делается | Значение |
|-----------|--------------|----------|
| **Secrets** | Settings → Secrets and variables → Actions → New repository secret | `VITE_SUPABASE_URL` = `https://rzjavhlqmwvlvifizisj.supabase.co` |
| | | `VITE_SUPABASE_ANON_KEY` = ваш publishable/anonym key из Supabase Dashboard |
| **GitHub Pages** | Settings → Pages → Build and deployment | Source: **GitHub Actions** (не Deploy from branch!) |
| **Branch protection** (опционально) | Settings → Branches → Add rule | `main` → Require status checks: `build` |

> ⚠️ В коде (vite.config.js) используется `envPrefix: ['VITE_', 'NEXT_PUBLIC_']`. В workflow мы передаём `VITE_*` — это правильно, Vite их подхватит при сборке.

---

## 3. ДОКУМЕНТАЦИЯ

### 3.1 Обновление `README.md`
Добавить разделы:
- **Тестирование**: как запускать unit и e2e, что покрывают
- **CI/CD**: как работает deploy, где смотреть логи
- **Переменные окружения**: ссылка на `.env.example`

### 3.2 Создание `.env.example`
```env
# Supabase (Project Settings → API)
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-or-publishable-key>

# Альтернативные имена (также работают через vite.config.js envPrefix)
# NEXT_PUBLIC_SUPABASE_URL=
# NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

---

## 4. ПОРЯДОК ВЫПОЛНЕНИЯ (после согласования)

| Шаг | Действие | Файлы |
|-----|----------|-------|
| 1 | Установить Vitest + Playwright + зависимости | `package.json`, `pnpm-lock.yaml` |
| 2 | Настроить `vitest.config.js` (globals, environment, setup) | `vitest.config.js` |
| 3 | Настроить `playwright.config.js` (baseURL, projects, webServer) | `playwright.config.js` |
| 4 | Написать unit-тесты (2 файла) | `tests/unit/domain/*.test.js` |
| 5 | Написать e2e-тесты (2 файла) | `tests/e2e/*.spec.js` |
| 6 | Добавить npm-скрипты | `package.json` |
| 7 | Создать `.github/workflows/deploy.yml` | `.github/workflows/deploy.yml` |
| 8 | Обновить `README.md` | `README.md` |
| 9 | Создать `.env.example` | `.env.example` |
| 10 | Проверить локально: `pnpm test`, `pnpm test:e2e`, `pnpm build` | — |
| 11 | Пуш в main → проверить GitHub Actions → включить Pages в настройках репо | GitHub UI |

---

## 5. ВОПРОСЫ К ВАМ ПЕРЕД НАЧАЛОМ

1. **E2E тесты**: Использовать реальный Supabase test-проект или мокать API через MSW/Playwright network mocks? (Реальный — надежнее, но требует тестовых пользователей; моки — быстрее и изолированнее)
2. **База для E2E**: Создать отдельный Supabase проект для CI или использовать текущий с тестовыми пользователями?
3. **Покрытие**: Достаточно ли по одному тесту на категорию для MVP, или добавить больше кейсов сразу?
4. **Node версия**: В CI использовать Node 20 (LTS) — ок?
5. **pnpm версия**: Зафиксировать `pnpm@9` в `packageManager` поле `package.json`?

---

**Согласуете план? После вашего «Ок» приступаю к реализации по шагам.**