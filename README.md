# Szumworks

Lokalna fabryka oprogramowania na Claude Code. Plan: [Claude Doc](https://claude.ai/artifact/JuXnvbh4ds4393WD8mRmu7).

## Uruchomienie

Node 26.

```bash
npm install
npm start
```

Aplikacja działa pod http://127.0.0.1:4310.

| Polecenie             | Co robi                                               |
| --------------------- | ----------------------------------------------------- |
| `npm start`           | buduje interfejs i uruchamia serwer                   |
| `npm run dev`         | serwer i Vite z przeładowaniem, http://127.0.0.1:4311 |
| `npm run check`       | typy, Biome, knip, ds:check, testy i build            |
| `npm run db:generate` | migracja po zmianie `apps/server/src/db/schema.ts`    |

## Zadania i Strażnik

Strażnika włączasz per projekt w zakładce Zespół (częstotliwości w Harmonogramie). Czyta GitHub przez `gh`, nic tam nie zapisuje; wyniki kontroli trafiają do zadań w lokalnej bazie. Kontrola bramki pobiera gałąź główną (`git fetch`) i uruchamia polecenia projektu w osobnym worktree.

### Tablica na GitHubie

Przycisk „Utwórz tablicę na GitHubie” w Zadaniach tworzy prywatną tablicę `Szumworks` na Twoim koncie. Wymaga `gh` z zakresem `project` (`gh auth refresh -s project`).

- Zadania synchronizują się co minutę, a zmiany z aplikacji idą od razu. Gdy ta sama karta zmieniła się w obu miejscach, wygrywa GitHub, a poprzednia wartość trafia do historii zadania.
- Zadania „Tylko lokalne” i dotyczące bezpieczeństwa nie opuszczają komputera.
- Karta dodana na GitHubie staje się zadaniem, gdy w polu `Projekt` ma nazwę projektu.
- „Zamień na issue” publikuje zadanie w repozytorium projektu, po pokazaniu tekstu.
- `SZUMWORKS_BOARD_TITLE` zmienia nazwę tworzonej tablicy, np. do prób.

## Dane

`~/.szumworks/` (zmienisz przez `SZUMWORKS_HOME`):

- `szumworks.db` – baza SQLite,
- `backups/daily-*.db` – kopia raz dziennie, 14 ostatnich,
- `backups/pre-migration-*.db` – kopia przed migracją istniejącej bazy, 5 ostatnich.

Przywracanie: zatrzymaj aplikację, usuń `szumworks.db-wal` i `szumworks.db-shm`, podmień `szumworks.db` wybraną kopią.

Pozostałe zmienne: `.env.example`. Plik `.env` nie jest wczytywany, ustaw je w powłoce.
