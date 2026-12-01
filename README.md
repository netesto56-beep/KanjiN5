# Kanji N5

Веб-приложение для тренировки кандзи уровня JLPT N5: флеш-карточки с четырьмя
отметками знания, фильтром и сводкой.

Данные и прогресс теперь хранятся в **Supabase** (Postgres + Auth), а не в
localStorage. Если облако недоступно, интерфейс продолжает работать: отметки
остаются на экране и отправляются повторно, когда связь восстанавливается.

## Стек

- Vite 5 (dev-сервер и сборка)
- `@supabase/supabase-js`
- Чистые ES-модули без фреймворков

## Запуск

```bash
npm install
npm run dev          # http://127.0.0.1:5173
```

Сборка: `npm run build`, предпросмотр сборки: `npm run preview`.

## Настройка Supabase

### 1. Переменные окружения

Скопируйте `.env.example` в `.env` и заполните значения из
**Project Settings → API**:

```env
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon или publishable key>
```

Для локальной разработки также поддерживаются `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

### 2. Схема и права

В SQL Editor по порядку:

1. `supabase_schema_fixed.sql` — таблицы `kanji`, `users`, `user_progress`,
   RLS-политики и триггер создания профиля (вы уже выполнили).
2. `supabase_seed_kanji.sql` — заполняет `kanji` из `kanji.json` и выдаёт
   `GRANT`-права ролям API, без которых PostgREST возвращает
   `permission denied for table kanji`.

Если `kanji.json` изменится, пересоберите сид: `pnpm seed:sql`.

Проверка ключей и таблиц без запуска браузера:

```bash
pnpm check:supabase
```

### 3. Пользователи

Пользователи создаются в **Authentication → Users** (или кнопкой
«Зарегистрироваться» в приложении). Если в проекте включено подтверждение
email, регистрация требует перехода по ссылке из письма.

## Как устроено

| Файл | Назначение |
|---|---|
| `supabase/client.js` | Единый клиент Supabase и чтение `.env` |
| `auth/auth.service.js` | Вход, регистрация, выход, подписка на сессию |
| `repositories/kanji.repository.js` | Кандзи из таблицы `kanji`, откат на `kanji.json` |
| `repositories/progress.repository.js` | Прогресс в `user_progress` (кандзи ↔ `kanji_id`) |
| `lib/offline-store.js` | Кэш прогресса и очередь несохранённых отметок |
| `app.js` | Интерфейс, оптимистичные сохранения, повторная отправка |
| `domain/` | Чистая логика выбора карточки и сводки |
| `scripts/` | Генератор сида, проверка Supabase, smoke-тесты |

### Поведение при ошибках сохранения

1. Отметка сразу применяется в интерфейсе и кэшируется локально.
2. Запись уходит в Supabase; при ошибке она попадает в очередь повтора.
3. Очередь отправляется при следующем успешном сохранении, событии `online`,
   возвращении на вкладку и по таймеру.
4. Сводка и карточка никогда не откатываются из-за сетевой ошибки — внизу
   показывается статус синхронизации.

## Скрипты

```bash
npm run dev              # dev-сервер
npm run build            # production-сборка в dist/
npm run seed:sql         # пересобрать supabase_seed_kanji.sql из kanji.json
npm run validate:kanji   # проверить структуру kanji.json перед заливкой
npm run check:supabase   # проверить URL, ключ и доступ к таблицам
npm run check:rls        # проверить изоляцию данных двумя тестовыми аккаунтами
```

### Тестирование

```bash
npm run test             # юнит-тесты (Vitest)
npm run test:e2e         # E2E-тесты (Playwright)
npm run test:all         # все тесты
```

### CI/CD и деплой

Проект настроен на автоматический деплой на GitHub Pages через GitHub Actions:

1. **Workflow** `.github/workflows/deploy.yml` запускается при пуше в `main` или PR.
2. **Job `test`** — устанавливает зависимости, запускает юнит-тесты (`npm run test`) и E2E-тесты (`npm run test:e2e`).
3. **Job `build`** — после успешных тестов собирает проект (`npm run build`), передавая переменные `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` из секретов GitHub. Экшен `actions/configure-pages@v5` вычисляет `base_path` репозитория и передаёт его в `BASE_PATH`; Vite использует его в `vite.config.js`, поэтому CSS и JS грузятся из `/ИМЯ_РЕПОЗИТОРИЯ/assets/...`, а не из корня домена.
4. **Job `deploy`** — только для ветки `main`, публикует папку `dist` на GitHub Pages (используются официальные экшены `actions/upload-pages-artifact` и `actions/deploy-pages`).

Для работы деплоя добавьте в **Settings → Secrets and variables → Actions** два секрета:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Также включите GitHub Pages в **Settings → Pages** → Source: "GitHub Actions".

Если после деплоя не загружается CSS, проверьте в собранном `dist/index.html`, что пути к ресурсам начинаются с `/<имя-репозитория>/assets/`. После исправления сделайте жёсткое обновление страницы (`Ctrl+F5`), чтобы сбросить кэш GitHub Pages.

Проверка безопасности (два аккаунта, RLS) — пошагово в
[RLS_TESTING.md](RLS_TESTING.md).
