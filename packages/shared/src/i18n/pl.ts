/**
 * Texts of the server and of this package, in Polish. The shape here is the contract: `en.ts` has to
 * match it. Read them through `messages()` at the moment of use, never into a module-level constant.
 */
export const pl = {
  board: {
    addedOnGithub: "Dodane na GitHubie.",
    backToIdeas: "Bez kryteriów akceptacji zadanie wraca do Pomysłów.",
    cardGone: "Karta została usunięta lub zarchiwizowana na GitHubie. Zadanie zostaje tylko lokalnie.",
    cardRefused: (title: string, reason: string) => `„${title}”: ${reason}`,
    changeRefused: (reason: string) => `Odrzucono zmianę z GitHuba: ${reason}`,
    conflict: (field: string, previous: string) =>
      `Konflikt (${field}): wygrał GitHub. W aplikacji było: „${previous}”.`,
    converted: (url: string) => `Zamieniono na issue: ${url}`,
    fieldChanged: (field: string) => `GitHub: ${field}`,
    fieldRefused: (field: string, reason: string) => `Odrzucono zmianę z GitHuba (${field}): ${reason}`,
    fields: {
      criteria: "kryteria",
      description: "cel",
      line: "linia",
      modules: "moduły",
      priority: "priorytet",
      project: "projekt",
      state: "stan",
      title: "tytuł"
    },
    keptLocal: "Zadanie jest tylko lokalne, więc karta zniknęła z tablicy.",
    missingNames: (names: string) =>
      `Na tablicy brakuje: ${names}. Przywróć te nazwy na GitHubie, wtedy synchronizacja ruszy.`,
    public: "Tablica jest publiczna. Ustaw ją na GitHubie jako prywatną, wtedy synchronizacja ruszy.",
    reasons: {
      criteriaNeeded: "w tym stanie potrzebne jest kryterium",
      criteriaToStart: "bez kryteriów akceptacji zadanie nie może ruszyć",
      guardTaskStays: "zadanie Strażnika zostaje w projekcie",
      noModule: "nie ma takiego modułu",
      noProject: "nie ma takiego projektu",
      unknownColumn: "nieznana kolumna",
      unknownValue: "nieznana wartość"
    },
    valueChanged: (field: string, from: string, to: string) => `GitHub: ${field} „${from}” → „${to}”`
  },
  checks: {
    ci: {
      criterion: (branch: string) => `Ostatni przebieg każdego z tych workflow na ${branch} jest zielony`,
      title: (branch: string) => `Czerwone CI na ${branch}`
    },
    dependabot: {
      criterion: "Każdy PR Dependabota z listy jest scalony albo zamknięty z powodem",
      title: (count: string) => `Czekające PR-y Dependabota: ${count}`
    },
    failed: "Kontrola zakończyła się błędem",
    gate: {
      criterion: (branch: string) => `Bramka przechodzi na gałęzi ${branch}`,
      failed: (commit: string) => `Bramka nie przeszła na commicie ${commit}.`,
      failedStep: (command: string, cwd: string, commit: string) =>
        `Polecenie \`${command}\` w ${cwd}, commit ${commit}:`,
      interrupted: "Bramka została przerwana",
      title: (branch: string) => `Bramka nie przechodzi na ${branch}`
    },
    names: {
      criterion: "Sprawdzenie nazw nie zgłasza nic w tym projekcie",
      suggestion: (names: string) => `propozycja: ${names}`,
      teamPlace: (member: string) => `Zespół: ${member}`,
      title: (count: number) => `Nieaktualne nazwy agentów: ${count}`
    },
    noProjectFolder: "Nie ma folderu projektu",
    security: {
      code: "kod",
      criterion: "Każdy alert z listy jest naprawiony albo odrzucony z powodem",
      title: (count: string) => `Alerty bezpieczeństwa: ${count}`
    }
  },
  errors: {
    alreadyPublic: "To zadanie jest już publicznym issue",
    appClosing: "Aplikacja się zamyka",
    cannotPublish: "Tego zadania nie można zamienić na issue",
    criteriaRequired: "Bez kryteriów akceptacji zadanie nie może ruszyć",
    fullPathRequired: "Podaj pełną ścieżkę, np. ~/Projekty/nazwa",
    gateRunning: "Bramka tego projektu już działa",
    ghSilent: "gh nie odpowiada",
    githubSilent: "GitHub nie odpowiada",
    githubUnknownFormat: "GitHub odpowiedział w nieznanym formacie",
    guardTaskProject: "Zadanie Strażnika zostaje w swoim projekcie",
    invalidYaml: (reason: string) => `Niepoprawny YAML: ${reason}`,
    missingBoardField: (name: string) => `Na tablicy brakuje pola ${name}`,
    missingBoardOption: (name: string) => `Na tablicy brakuje opcji ${name}`,
    noBranch: (branch: string) => `Nie ma gałęzi ${branch} z commitem`,
    noCheck: "Nie ma takiej kontroli",
    noFolder: "Nie ma takiego folderu",
    noFolderAt: (folder: string) => `Nie ma folderu ${folder}`,
    noFolderInCommit: (folder: string, commit: string) => `Nie ma folderu ${folder} w commicie ${commit}.`,
    noFrontmatter: "Brak nagłówka frontmatter",
    noGateCommand: "Projekt nie ma żadnego polecenia bramki",
    noGithubRepository: "Projekt nie ma repozytorium na GitHubie",
    noMember: "Nie ma takiego członka zespołu",
    noProfile: "Nie ma takiego profilu",
    noProject: "Nie ma takiego projektu",
    noTask: "Nie ma takiego zadania",
    noTemplate: "Nie ma takiego wzorca",
    notGitRepository: "To nie jest repozytorium Gita",
    projectExists: "Projekt z tym folderem już jest dodany",
    targetExists: "Folder docelowy już istnieje",
    taskChanged: "Zadanie zmieniło się w tym czasie. Zamknij panel i otwórz je ponownie.",
    taskTextChanged: "Tekst zadania zmienił się w międzyczasie. Sprawdź go jeszcze raz przed publikacją.",
    teamExists: "Projekt ma już zespół",
    templateInUse: "Wzorzec jest używany w zespole, więc nie można go usunąć",
    unknownModules: (paths: string) => `Projekt nie ma modułu: ${paths}`
  },
  member: {
    describe: "Członek bez podstawy potrzebuje opisu",
    limits: "Limity muszą być dodatnimi liczbami, a tury i minuty całkowitymi",
    name: "Podaj nazwę",
    permissions: "Można odebrać tylko uprawnienia, które daje rola",
    pickBase: "Wskaż podstawę"
  },
  profiles: {
    developer: (label: string) => `Programista ${label}`,
    other: "Inne",
    reviewer: (label: string) => `Recenzent ${label}`,
    tester: (label: string) => `Tester ${label}`,
    typescript: "TypeScript i Node",
    unknownTechnology: "Nieznana"
  },
  prompt: {
    agentHint: (ref: string) => `Użyj subagenta \`${ref}\`.`,
    commandHint: (ref: string) => `Polecenie programisty: \`${ref}\`.`,
    criteria: "Kryteria akceptacji",
    developer: "Programista",
    env: "Zmienne środowiskowe",
    first: (command: string, where: string) => `Najpierw \`${command}\` (${where}).`,
    gate: "Bramka",
    goal: "Cel",
    inFolder: (path: string) => `w ${path}`,
    inRoot: "w głównym folderze",
    lines: { discovery: "odkrywanie", features: "nowe funkcje", maintenance: "utrzymanie" },
    modules: "Moduły",
    project: (name: string, path: string, branch: string, line: string) =>
      `Projekt: ${name} (\`${path}\`), gałąź główna \`${branch}\`, linia: ${line}.`,
    readyWhenGreen: "Zadanie jest gotowe dopiero, gdy bramka przechodzi.",
    setYourself: "ustaw samodzielnie",
    skillHint: (ref: string) => `Użyj skilla \`${ref}\`.`
  },
  validation: {
    checkInterval: "Częstotliwość to co najmniej 15 minut",
    chooseModule: "Wybierz moduł",
    chooseProject: "Wybierz projekt",
    costPositive: "Limit kosztu musi być dodatni",
    emptyCommand: "Polecenie nie może być puste",
    emptyCriterion: "Kryterium nie może być puste",
    envName: "Niepoprawna nazwa zmiennej",
    folder: "Podaj folder",
    githubUrl: "Podaj adres repozytorium na GitHubie",
    mainBranch: "Podaj gałąź główną",
    moduleName: "Podaj nazwę modułu",
    modulePath: "Podaj ścieżkę modułu",
    modulesRequired: "Projekt musi mieć co najmniej jeden moduł",
    name: "Podaj nazwę",
    pathInRepository: "Ścieżka musi leżeć w repozytorium",
    projectName: "Podaj nazwę projektu",
    targetFolder: "Podaj folder docelowy",
    timePositive: "Limit czasu musi być dodatnią liczbą całkowitą",
    title: "Podaj tytuł",
    turnsPositive: "Limit tur musi być dodatnią liczbą całkowitą",
    uniqueModulePaths: "Ścieżki modułów nie mogą się powtarzać"
  }
};

export type Messages = typeof pl;
