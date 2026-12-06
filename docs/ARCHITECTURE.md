# Архитектура Flipwise

PWA с карточками: всё работает в браузере, своего бэкенда нет. Пути к коду даны от `src/`, остальные — от корня репозитория.

## Карта

| Папка                 | Что внутри                                                                 | Кто зависит                                              |
| --------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------- |
| `app`                 | запуск, роутер, переходы, тема, обновление PWA, `useBack`, шторка настроек | `main.tsx`, большинство features                         |
| `design`              | UI-примитивы, пружины, тосты; зависит только от `i18n`                     | `app`, все features                                      |
| `db`                  | схема Dexie, репозитории, live-query хуки                                  | `app`, features, `lib`                                   |
| `lib`                 | чистые хелперы: сравнение ответов, импорт, бэкап, поиск, настройки         | `app`, `db`, features, `i18n`                            |
| `i18n`                | строки UI (`ru.ts`) и склонения                                            | `app`, `design`, features, `lib`                         |
| `features/decks`      | главная, страница и редактор колоды, импорт                                | `app`, `flashcards`, `hard`, `search`                    |
| `features/flashcards` | карточки со свайпом, режим предложений                                     | `app`, `study`                                           |
| `features/learn`      | раунды Learn и их движок                                                   | `app`, `study`                                           |
| `features/test`       | тест, генератор и проверка                                                 | `app`, `study`                                           |
| `features/study`      | общее для трёх режимов                                                     | `decks`, `flashcards`, `learn`, `test`                   |
| `features/hard`       | «Трудные слова»                                                            | `app`, `decks`                                           |
| `features/search`     | поиск по всем колодам                                                      | `app`                                                    |
| `features/ai`         | примеры: промпты, провайдеры, шторки                                       | `decks`, `flashcards`, `settings`                        |
| `features/settings`   | тема, озвучка, ключи ИИ, бэкап                                             | `app`, `decks`                                           |
| `features/tts`        | озвучка через Web Speech API                                               | `ai`, `decks`, `flashcards`, `learn`, `settings`, `test` |

## Путь данных

1. `db/db.ts`: таблицы `decks`, `cards`, `progress`, `sessions` (`version(1)`).
2. Запись идёт через репозитории `db/decks.ts`, `db/progress.ts`, `db/sessions.ts`.
3. Чтение: хуки `db/hooks.ts` поверх `useCachedLiveQuery`. Dexie сам обновляет экран после записи, а кэш по ключу даёт данные в первом кадре после «назад» (`db/useCachedLiveQuery.ts`).
4. Настройки хранятся отдельно, в localStorage (`lib/storage.ts`, `useSetting`).

```mermaid
flowchart LR
  IDB[(IndexedDB)] --> H[db/hooks] --> P[страница feature]
  P --> E[движок]
  P --> R[репозитории] --> IDB
  LS[(localStorage)] <--> P
```

### Что Flashcards, Learn и Test берут из `features/study`

|                                                                       | Flashcards           | Learn    | Test            |
| --------------------------------------------------------------------- | -------------------- | -------- | --------------- |
| `useStudyRoute` (загрузка, 404, минимум карточек)                     | да, от 1             | да, от 2 | да, от 2        |
| `scope.ts` (все / незнакомые / избранные / трудные, размер)           | да                   | да       | да, без размера |
| `useSavedSession` (сохранённая сессия)                                | да, напрямую         | да, [1]  | да, [1]         |
| `StudyShell`                                                          | нет, свой `StudyBar` | да       | да              |
| `useRestartUndo` (`useSavedSession.ts`: «Отменить» после перезапуска) | да                   | да       | да              |

[1] Learn и Test берут его через `useStudySession`: у Flashcards состояние держит свой редьюсер.

Сессии всех трёх режимов лежат в `sessions` с id `${deckId}:${mode}` (`db/sessions.ts`). Flashcards сохраняет раунд эффектом на странице, пока выполняется `flashUnfinished` (`flashcards/FlashcardsPage/flashSession.ts`): был свайп и итога ещё нет, иначе запись удаляется. Не `index > 0`, потому что удалённые карточки пропускаются без свайпа. Вместе с раундом хранятся `content` и выбор карточек: при продолжении они важнее настроек. «Слова» и «Предложения» — два вида одного раунда: переключение меняет только то, что на карточке, а карточка без примеров в режиме предложений показывает слово. Раунд, в котором не осталось ни одной существующей карточки, не продолжается и не предлагается на плитке (`flashResumable`). Удалённые карточки отфильтровываются из выбора на каждом рендере, а не при загрузке: первый кадр после возврата показывает карточки из кэша. «Отменить» после перезапуска пишет сессию сама, потому что тост переживает экран. `progress.flash` пишется на каждый свайп, как и раньше. `study/sessionProgress.ts` решает по правилам движков, показывать ли «Продолжить» на странице колоды.

### Пример: открыл колоду и начал учить

1. `/deck/:id` → `decks/DeckPage` ждёт колоду, карточки, прогресс, трудные слова и три сессии, потом рисует всё сразу.
2. Плитка Learn (`decks/DeckPage/ModeTiles.tsx`) ведёт на `/deck/:id/learn`; чанк грузится лениво (`app/router.tsx`).
3. `useStudyRoute({ minCards: MIN_CARDS })` (2, `study/cards.ts`) отдаёт `loading`, `missing` или `ready`.
4. `useStudySession` → `useSavedSession` читает сессию. С `?fresh=1` старая сбрасывается и предлагается «Отменить».
5. Сессии нет: `learn/LearnSetup.tsx` → выбор набора; `?scope=` важнее запомненного (`useStudyScope`, `study/StudyScopePicker.tsx`).
6. Старт (`learn/LearnPage.tsx`): `selectStudyCards` → `createLearnState` → `persist` → `saveSession`.
7. Ответ: `submitAnswer` → `recordAnswer` (прогресс карточки) + `persist` (сессия вместе с `feedback`, поэтому после выхода снова видны вердикт и «Мой ответ верный»).
8. Все карточки выучены: `persist` удаляет сессию (`study/useSavedSession.ts`, `persistSession`).

### Безопасный импорт бэкапа

`lib/backup.ts` читает и проверяет JSON v1. `lib/backupImport.ts` проверяет совпадения ID и пишет в одной транзакции. При замене снимок четырёх таблиц остаётся в памяти на время тоста. Отмена сравнивает полное содержимое базы со снимком после импорта и восстанавливает прежнее состояние только при совпадении. Добавление позволяет пропустить совпавшие наборы или явно создать копии.

`settings/SettingsSheet/useBackupImport.ts` управляет выбором файла и повторной попыткой. После замены `SettingsProvider` вызывает переход на главную из `App`, закрывает настройки и показывает тост после завершения закрытия и снятия `inert`. При записи настройки закрыть нельзя. После импорта и отмены сбрасывается кэш запросов.

Если наборов нет, бэкап импортируется сразу в режиме `skip`, без вопроса «Как импортировать?»: `skip` ничего не стирает, даже если набор появился в другой вкладке. Пустая главная (`decks/FirstRun.tsx`) вызывает тот же хук напрямую, без листа настроек.

### Импорт текста

`decks/ImportSheet.tsx` разбирает текст и показывает превью. Страница набора пишет карточки через `appendCards` (возвращает id), редактор — через `useDeckRows.importCards` (возвращает ключи строк). Оба показывают «Добавлено» с «Отменить» через `decks/useImportedToast.ts`: тост закрывается, когда экран уходит, иначе отмена прошла бы под занятием или редактор сохранил бы удалённые карточки снова. Отмена на странице набора — `deleteCards` вместе с прогрессом.

## Движки

| Файл                             | Вход                                                                        | Выход                                                                                                             |
| -------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `features/learn/learnEngine.ts`  | карточки, сторона ответа, типы вопросов, id выбранных карточек; затем ответ | JSON-состояние `LearnState` (раунды до 7 карточек); `submitAnswer` → `{ state, correct, match }`                  |
| `features/test/testGenerator.ts` | карточки, `{ count, types, answerWith }`; затем ответы                      | `generateTest` → вопросы; `gradeTest` → `{ items, correct, total, percent }`; `nextUnanswered` → куда идти дальше |
| `features/ai/prompt.ts`          | слово, перевод, языки, уровень; затем сырой ответ модели                    | `{ system, user }`; `parseExamples` → до 3 примеров или `AiError`; `parseBatchExamples` → `{ results, missing }`  |

Движки с случайностью принимают `rng`. Сеть для ИИ: `ai/ExamplesSheet.tsx` / `ai/bulk.ts` → `ai/examples.ts` → `ai/providers/*`; результат пишут `updateCardExamples` и `setExamplesIfUnchanged` из `db/decks.ts`.

## Решения

- **Hash router**, потому что GitHub Pages отдаёт `index.html` только на `/` (`app/router.tsx`).
- **Данные только в IndexedDB, без бэкенда**: приложение local-first и без аккаунта (`README.md`). Почему именно так, подробнее не задокументировано; синхронизация и прокси запланированы (`ROADMAP.md`, этапы 4–5). Браузер просят не вытеснять базу (`app/App.tsx`).
- **Свой AI-ключ у каждого**, потому что сайт публичный и общий ключ в клиент класть нельзя (`ROADMAP.md`).
- **Префикс `flipwise.`**, потому что GitHub Pages держит все проекты пользователя на одном origin (`lib/storage.ts`).
- **`MAX_CARDS = 250`**, потому что все карточки колоды смонтированы на странице: 600 открываются ~0,8 с при CPU ×4 (`lib/limits.ts`). Старые большие колоды не обрезаются; причина не задокументирована.
- **Удаление с «Отменить» вместо диалога**: причина не задокументирована (правило в `CLAUDE.md`; снимок и восстановление в `db/decks.ts`).
- **Позицию тоста задаёт экран**, а не вызывающий код (`useToastPlacement`, `design/Toast`): тост переживает навигацию, и только экран знает, какие кнопки у него внизу. `StudyBar` поднимает тосты наверх, главная и редактор — над нижней кнопкой. Опция `top` нужна только тостам, показанным до монтирования экрана сессии (`useRestartUndo`).
- **Строки редактора читают данные из контекста** (`DeckEditor/rowsContext.ts`), а не из пропсов: у `Reorder.Item` всегда включён `drag`, и перерисовка любой строки заставляет Motion перемерить все строки списка (на 250 — ~250 `getBoundingClientRect` на символ). `RowList` рендерится только при смене порядка ключей, оболочка строки (`EditorRow`) — при смене номера или фильтра, при вводе — только поля (`RowFields`). Проверяет `e2e/perf.spec.ts`.
- **Чанки `ai-*`**, потому что SDK весят ~1 МБ и нужны только при генерации: `vite.config.ts` даёт им имена `ai-*`, убирает из precache и кэширует при первом использовании; SDK грузятся через `import()` в `ai/providers/*`.
- **Тест — по одному вопросу на экране, индекс не в сессии** (`test/TestForm.tsx`): сессия хранит только ответы, а форма открывается на первом неотвеченном вопросе (всё отвечено — на последнем). Цена: после «Назад» и перезагрузки окажешься не там, где был. Тап по варианту отвечает и через 250 мс переходит дальше; это `onClick` с `detail > 0`, а не `onChange`, чтобы стрелки в группе только выбирали и тап по уже отмеченному варианту тоже переходил. Поле письменного ответа одно на все вопросы и стоит вне `AnimatePresence`: так iOS не закрывает клавиатуру между письменными вопросами. Уходящий вопрос `inert`, чтобы второй тап не ответил на него.
- **Без анимации на «назад»**, потому что система уже показала свой снимок, а `mode="wait"` дал бы пустой кадр (`app/RootLayout.tsx`).

## Где странно

- Цикл импортов: `app/SettingsContext.tsx` → `settings/SettingsSheet` → `AiSection.tsx` → `useKeyCheck.ts` → `ai/AiErrorBox.tsx` → `app/SettingsContext.tsx`.
- Папки зависят друг от друга: `app` ↔ features (`useBack`, `RouteError`, `SettingsContext`, `theme`), `study` ↔ `flashcards`/`learn`/`test` (обратная сторона — `study/sessionProgress.ts`), `i18n` ↔ `lib` (`i18n/ru.ts`, `lib/languages.ts`).
- Таблицы читаются мимо `db/hooks.ts`: `study/useSessionProgress.ts`, `flashcards/FlashcardsPage/useFlashSession.ts`, `search/SearchPage.tsx`, `ai/ExamplesSheet.tsx`. `lib/backupImport.ts` сам пишет в базу.
- Файлы компонентов длиннее ~200 строк: `flashcards/SwipeCard.tsx` (268), `learn/LearnPage.tsx` (205), `ai/ExamplesSheet.tsx` (254), `decks/ImportSheet.tsx` (268, вместе с `PreviewTable`), `flashcards/FlashcardsPage/index.tsx` (263), `decks/DeckEditor/index.tsx` (210), `learn/QuestionView/index.tsx` (210), `ai/BulkExamplesSheet.tsx` (209).
- Тест длиннее ~300 строк: `decks/DeckEditor/index.test.tsx` (312).
- Минимум карточек задан числом `2` вместо `MIN_CARDS`: `decks/DeckPage/ModeTiles.tsx`, `hard/HardStudyButtons.tsx`.
- Русский текст вне `i18n/ru.ts`: название и описание демо-колоды (`db/seed.ts`).
- Hex-цвета в коде: `app/theme.ts` повторяет значения из `index.html` и `vite.config.ts`.
