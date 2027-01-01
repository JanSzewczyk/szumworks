import type { Messages } from "./pl.ts";

export const en: Messages = {
  board: {
    addedOnGithub: "Added on GitHub.",
    backToIdeas: "Without acceptance criteria the task goes back to Ideas.",
    cardGone: "The card was removed or archived on GitHub. The task stays local only.",
    cardRefused: (title, reason) => `“${title}”: ${reason}`,
    changeRefused: (reason) => `Change from GitHub refused: ${reason}`,
    conflict: (field, previous) => `Conflict (${field}): GitHub won. The app had: “${previous}”.`,
    converted: (url) => `Turned into an issue: ${url}`,
    fieldChanged: (field) => `GitHub: ${field}`,
    fieldRefused: (field, reason) => `Change from GitHub refused (${field}): ${reason}`,
    fields: {
      criteria: "criteria",
      description: "goal",
      line: "line",
      modules: "modules",
      priority: "priority",
      project: "project",
      state: "status",
      title: "title"
    },
    keptLocal: "The task is local only, so its card left the board.",
    missingNames: (names) =>
      `The board is missing: ${names}. Restore these names on GitHub and synchronization resumes.`,
    public: "The board is public. Make it private on GitHub and synchronization resumes.",
    reasons: {
      criteriaNeeded: "this status needs a criterion",
      criteriaToStart: "a task cannot start without acceptance criteria",
      guardTaskStays: "a Guard task stays in its project",
      noModule: "there is no such module",
      noProject: "there is no such project",
      unknownColumn: "unknown column",
      unknownValue: "unknown value"
    },
    valueChanged: (field, from, to) => `GitHub: ${field} “${from}” → “${to}”`
  },
  checks: {
    ci: {
      criterion: (branch) => `The latest run of each of these workflows on ${branch} is green`,
      title: (branch) => `Red CI on ${branch}`
    },
    dependabot: {
      criterion: "Every Dependabot PR on the list is merged, or closed with a reason",
      title: (count) => `Dependabot PRs waiting: ${count}`
    },
    failed: "The check ended with an error",
    gate: {
      criterion: (branch) => `The gate passes on the ${branch} branch`,
      failed: (commit) => `The gate failed on commit ${commit}.`,
      failedStep: (command, cwd, commit) => `Command \`${command}\` in ${cwd}, commit ${commit}:`,
      interrupted: "The gate was interrupted",
      title: (branch) => `The gate fails on ${branch}`
    },
    names: {
      criterion: "The name check reports nothing in this project",
      suggestion: (names) => `suggestion: ${names}`,
      teamPlace: (member) => `Team: ${member}`,
      title: (count) => `Outdated agent names: ${count}`
    },
    noProjectFolder: "The project folder is missing",
    security: {
      code: "code",
      criterion: "Every alert on the list is fixed, or dismissed with a reason",
      title: (count) => `Security alerts: ${count}`
    }
  },
  errors: {
    alreadyPublic: "This task is already a public issue",
    appClosing: "The app is shutting down",
    cannotPublish: "This task cannot be turned into an issue",
    criteriaRequired: "A task cannot start without acceptance criteria",
    fullPathRequired: "Enter a full path, e.g. ~/Projects/name",
    gateRunning: "This project's gate is already running",
    ghSilent: "gh does not respond",
    githubSilent: "GitHub does not respond",
    githubUnknownFormat: "GitHub answered in an unknown format",
    guardTaskProject: "A Guard task stays in its project",
    invalidYaml: (reason) => `Invalid YAML: ${reason}`,
    missingBoardField: (name) => `The board has no ${name} field`,
    missingBoardOption: (name) => `The board has no ${name} option`,
    noBranch: (branch) => `There is no branch ${branch} with a commit`,
    noCheck: "There is no such check",
    noFolder: "There is no such folder",
    noFolderAt: (folder) => `There is no folder ${folder}`,
    noFolderInCommit: (folder, commit) => `There is no folder ${folder} in commit ${commit}.`,
    noFrontmatter: "The frontmatter header is missing",
    noGateCommand: "The project has no gate command",
    noGithubRepository: "The project has no repository on GitHub",
    noMember: "There is no such team member",
    noProfile: "There is no such profile",
    noProject: "There is no such project",
    noTask: "There is no such task",
    noTemplate: "There is no such template",
    notGitRepository: "This is not a Git repository",
    projectExists: "A project with this folder is already added",
    targetExists: "The target folder already exists",
    taskChanged: "The task changed in the meantime. Close the panel and open it again.",
    taskTextChanged: "The task text changed in the meantime. Check it again before publishing.",
    teamExists: "The project already has a team",
    templateInUse: "The template is used in a team, so it cannot be removed",
    unknownModules: (paths) => `The project has no module: ${paths}`
  },
  member: {
    describe: "A member without a base needs a description",
    limits: "Limits must be positive numbers, and turns and minutes whole ones",
    name: "Enter a name",
    permissions: "You can only remove permissions that the role gives",
    pickBase: "Choose a base"
  },
  profiles: {
    developer: (label) => `${label} developer`,
    other: "Other",
    reviewer: (label) => `${label} reviewer`,
    tester: (label) => `${label} tester`,
    typescript: "TypeScript and Node",
    unknownTechnology: "Unknown"
  },
  prompt: {
    agentHint: (ref) => `Use the \`${ref}\` subagent.`,
    commandHint: (ref) => `Developer command: \`${ref}\`.`,
    criteria: "Acceptance criteria",
    developer: "Developer",
    env: "Environment variables",
    first: (command, where) => `First \`${command}\` (${where}).`,
    gate: "Gate",
    goal: "Goal",
    inFolder: (path) => `in ${path}`,
    inRoot: "in the root folder",
    lines: { discovery: "discovery", features: "new features", maintenance: "maintenance" },
    modules: "Modules",
    project: (name, path, branch, line) => `Project: ${name} (\`${path}\`), main branch \`${branch}\`, line: ${line}.`,
    readyWhenGreen: "The task is done only when the gate passes.",
    setYourself: "set it yourself",
    skillHint: (ref) => `Use the \`${ref}\` skill.`
  },
  validation: {
    checkInterval: "The frequency is at least 15 minutes",
    chooseModule: "Choose a module",
    chooseProject: "Choose a project",
    costPositive: "The cost limit must be positive",
    emptyCommand: "A command cannot be empty",
    emptyCriterion: "A criterion cannot be empty",
    envName: "Invalid variable name",
    folder: "Enter a folder",
    githubUrl: "Enter a GitHub repository address",
    mainBranch: "Enter the main branch",
    moduleName: "Enter a module name",
    modulePath: "Enter the module path",
    modulesRequired: "A project needs at least one module",
    name: "Enter a name",
    pathInRepository: "The path must be inside the repository",
    projectName: "Enter a project name",
    targetFolder: "Enter a target folder",
    timePositive: "The time limit must be a positive whole number",
    title: "Enter a title",
    turnsPositive: "The turn limit must be a positive whole number",
    uniqueModulePaths: "Module paths cannot repeat"
  }
};
