// All the copy lives here, so it can be edited without touching the logic.

export const AXES = {
  EI: { title: 'Collaboration', first: 'E', second: 'I', firstName: 'Social', secondName: 'Solo',
    hint: 'Commits in other people’s repos, merged PRs, reviews and discussions' },
  NS: { title: 'Breadth', first: 'N', second: 'S', firstName: 'Explorer', secondName: 'Specialist',
    hint: 'Languages used, how often new repos appear, repos abandoned soon after creation' },
  TF: { title: 'Commit style', first: 'T', second: 'F', firstName: 'Structured', secondName: 'Freestyle',
    hint: 'Commit messages like “feat: add parser” versus “update” and “fix stuff”' },
  JP: { title: 'Schedule', first: 'J', second: 'P', firstName: 'Steady', secondName: 'Spontaneous',
    hint: 'Share of commits on weekday daytime, late at night and at weekends' },
};

// "INTP" -> ["Solo", "Explorer", "Structured", "Spontaneous"]
export const codeNames = (code) =>
  Object.values(AXES).map((a, i) => (code[i] === a.first ? a.firstName : a.secondName));

export const TEMPERAMENTS = {
  NT: { name: 'Geeks', blurb: 'Curious and rigorous. Tech is your playground.' },
  NF: { name: 'Dreamers', blurb: 'Curious and freewheeling. Code is how you express yourself.' },
  SJ: { name: 'Crafters', blurb: 'Focused and on schedule. Stability is your superpower.' },
  SP: { name: 'Rangers', blurb: 'Focused and ready to ship at any hour. Flexibility keeps you alive.' },
};

export const temperamentOf = (code) =>
  code[1] === 'N' ? `N${code[2]}` : `S${code[3]}`;

// Best match flips E/I and J/P. Nemesis is the opposite on all four letters.
const flip = { E: 'I', I: 'E', N: 'S', S: 'N', T: 'F', F: 'T', J: 'P', P: 'J' };
export const partnerOf = (code) => flip[code[0]] + code[1] + code[2] + flip[code[3]];
export const nemesisOf = (code) => [...code].map((c) => flip[c]).join('');

export const PERSONAS = {
  INTJ: {
    name: 'The Lone Architect',
    tagline: 'One person, one whiteboard, one entire system.',
    desc: 'You think before you type. You don’t have many repos, but each one has a clean layout and a proper README. Your commit messages follow the rules and your commit times look like a cron job. You’re curious about new tech, but you only adopt what you’ve already argued yourself into.',
    quote: 'This design was wrong from the start.',
    power: 'Designs an entire system from scratch',
    weakness: 'Considers every teammate’s code tech debt',
    partnerWhy: 'They poke holes in your designs; you turn their ideas into something real.',
    nemesisWhy: 'Their README has 12 GIFs. Yours has 12 architecture diagrams.',
  },
  INTP: {
    name: 'The Wheel Reinventor',
    tagline: 'Use an existing library? I’ll write my own.',
    desc: 'You want to build everything yourself: a parser, a toy compiler, your fourth to-do app. Your commit messages are careful; your schedule is not. You look idle by day, and inspiration arrives at 2 a.m. Your repos span half a dozen languages, and every wheel is stuck at v0.1.',
    quote: 'None of the existing libraries are elegant enough.',
    power: 'Learns a new language over a weekend',
    weakness: 'Every project stays at v0.1 forever',
    partnerWhy: 'You build the wheels; they put them on a car.',
    nemesisWhy: 'They want to ship the feature and log off. You want to rewrite the framework first.',
  },
  ENTJ: {
    name: 'The Maintainer-in-Chief',
    tagline: 'Others write code. You plan the ecosystem.',
    desc: 'You’re as busy in other people’s repos as in your own: opening PRs, reviewing, writing roadmaps. Your commits follow conventions, your hours are steady, and even your releases ship on a cadence. In your book, a PR without tests doesn’t exist.',
    quote: 'Add tests and I’ll take another look.',
    power: 'Turns a pile of contributors into a community',
    weakness: 'Newcomers read your review comments and never open another PR',
    partnerWhy: 'They build the coolest wheel; you get the whole world using it.',
    nemesisWhy: 'They say “it works on my machine.” You ask “where are the tests?”',
  },
  ENTP: {
    name: 'The Issue Debater',
    tagline: 'I have a better idea…',
    desc: 'Every repo gets a PR from you, and every issue gets your two cents. You know a dozen frameworks, your commit messages are crisp, and your hours are chaos. It’s midnight and you’re still in a thread, debating API design philosophy with a maintainer.',
    quote: 'Have you considered a completely different approach?',
    power: 'Spots the flaw in anyone’s code at a glance',
    weakness: 'Your own README still says TODO',
    partnerWhy: 'You pitch a hundred ideas; they pick the one that can ship.',
    nemesisWhy: 'They just want the system to stay up. You just opened another refactor proposal.',
  },
  INFJ: {
    name: 'The Indie Dreamer',
    tagline: 'This time I’m really going to launch.',
    desc: 'You keep regular hours, have a life, and spend every weekend on your side project. You’ve tried plenty of stacks, but your commit messages run on vibes: “update”, “tweaks”, “you got this”. You believe it will change the world one day, or at least change you.',
    quote: 'This time it’s actually shipping.',
    power: 'Keeps building the thing you love',
    weakness: 'User count: you and your mom',
    partnerWhy: 'They show your product to the world; you turn their enthusiasm into something usable.',
    nemesisWhy: 'Their motto is “ship it tonight.” You’re on logo version three.',
  },
  INFP: {
    name: 'The Serial Starter',
    tagline: 'Cool idea. Let me create a repo.',
    desc: 'Inspiration strikes at 3 a.m., a new repo appears, and by morning it’s forgotten. Your profile is a museum of unfinished work: five languages, twenty repos, many with a single initial commit. Your commit messages say whatever you feel like, but every one of those repos was a dream once.',
    quote: 'This is such a cool idea, let me make a repo.',
    power: 'More ideas than bugs',
    weakness: 'The README is longer than the code',
    partnerWhy: 'You start the projects; they bring the people who finish them.',
    nemesisWhy: 'They want CI on every repo. You’ve already started the next one.',
  },
  ENFJ: {
    name: 'The Evangelist',
    tagline: 'PRs welcome! Ask me anything.',
    desc: 'You answer every issue, walk newcomers through their first PR, and your README says “contributions welcome” in bold. Regular hours, relaxed commit messages. You may not write the most code, but people stick around because of you.',
    quote: 'PRs welcome! Happy to help.',
    power: 'Turns drive-by visitors into contributors',
    weakness: 'Answers so many issues there’s no time left to code',
    partnerWhy: 'The projects they start get finished by the people you bring in.',
    nemesisWhy: 'You write three warm paragraphs. They reply with a 👍.',
  },
  ENFP: {
    name: 'The Hype Engine',
    tagline: 'This is so cool! Starred!',
    desc: 'When a new framework drops, the first star is yours. You’ve forked two hundred repos and opened issues all over GitHub. You want to try everything, you’re online at all hours, and your commit messages are full of exclamation marks. Enthusiasm is your superpower; a three-day attention span is your only bug.',
    quote: 'Wait, this is SO cool!',
    power: 'Always knows what’s trending',
    weakness: 'Never opened most of those forks',
    partnerWhy: 'You bring the ideas and the energy; they build the actual product.',
    nemesisWhy: 'They read your commit message “FINALLY WORKS!!!” and their blood pressure spikes.',
  },
  ISTJ: {
    name: 'The Human Linter',
    tagline: 'Get lint passing first.',
    desc: 'Your commits follow conventions, land on weekdays during office hours, and the same project gets years of care. You don’t chase frameworks; you take what you have to zero warnings. Your code is as regular as your schedule.',
    quote: 'Let’s get lint passing first.',
    power: 'Zero warnings',
    weakness: 'Blood pressure rises at every commit that just says “fix”',
    partnerWhy: 'They fight the fires; you hold the quality line.',
    nemesisWhy: 'They start three projects a day. You’ve maintained one for five years.',
  },
  ISFJ: {
    name: 'The Silent Guardian',
    tagline: 'Oh, I fixed that on the way.',
    desc: 'You quietly maintain the project everyone uses and nobody knows who wrote. No drama, bugs fixed on time, regular hours. Your commit messages are casual, but production never goes down on your watch. You’re the most underrated kind of open-source contributor.',
    quote: 'Fixed it while I was in there.',
    power: 'Steady. Very steady.',
    weakness: 'Your work gets taken for granted',
    partnerWhy: 'They do the loud promotion; you quietly keep things running.',
    nemesisWhy: 'You just stabilized the system. They just opened a refactor PR.',
  },
  ESTJ: {
    name: 'The Review Judge',
    tagline: 'Request changes.',
    desc: 'Your review comments are longer than other people’s code. Conventions, process, coverage: none of it is optional. You’re everywhere in the team repos, your hours are regular, and your commit messages are flawless. Everyone fears you a little, and nobody can work without you.',
    quote: 'Request changes.',
    power: 'Finds the missing edge case at a glance',
    weakness: 'Requests changes on Friday afternoons too',
    partnerWhy: 'They say little and deliver a lot. Theirs are the only PRs that pass your review on the first try.',
    nemesisWhy: 'Their PR has no tests, no description, and is titled “changed some stuff”.',
  },
  ESFJ: {
    name: 'The Team Glue',
    tagline: 'Let me take a look.',
    desc: 'Wherever you’re needed, you show up: answering issues, merging PRs, debugging with teammates, running the weekly sync. Your commit messages are casual, but the team would stall without you. Meanwhile your own repo hasn’t moved in three months.',
    quote: 'Want me to take a look?',
    power: 'Keeps the whole project moving',
    weakness: 'Fixes everyone else’s bugs while your own tickets slip',
    partnerWhy: 'You cover their chaos; they bring surprises to your team.',
    nemesisWhy: 'You want to ship on time. They want to rewrite the framework first.',
  },
  ISTP: {
    name: 'The Bug Sniper',
    tagline: '…fixed.',
    desc: 'Few words, solid work. At 2 a.m. you track down the bug that stumped the team for three days, push a one-line fix with a precise commit message, and go to bed. You stick to a few languages, skip the social stuff, keep odd hours, and never miss.',
    quote: '…fixed.',
    power: 'One breakpoint and the bug has nowhere to hide',
    weakness: 'Never explains how it got fixed',
    partnerWhy: 'Your PRs are the only ones that pass their review on the first try.',
    nemesisWhy: 'They send three warm paragraphs of thanks. You reply with a 👍.',
  },
  ISFP: {
    name: 'The Vibe Coder',
    tagline: 'If it runs, don’t touch it.',
    desc: 'You code by feel, every commit is called “update”, and if it runs, it ships. When inspiration hits you code all night; when it doesn’t you vanish for a month. You stick to the one or two languages you love and create alone, conventions be damned. You don’t write code, you write moods.',
    quote: 'It works. Don’t touch it.',
    power: 'Peak output the night before the deadline',
    weakness: 'Can’t read your own code a month later',
    partnerWhy: 'They clean up after you; you bring them surprises.',
    nemesisWhy: 'They want tests, docs and rewritten commit messages.',
  },
  ESTP: {
    name: 'The Firefighter',
    tagline: 'Ship it now, fix it later.',
    desc: 'Wherever production is on fire, you’re there. Midnight hotfixes, weekend releases, fixes sent to other people’s repos: fast, precise and a little reckless. Your commit messages, oddly, are very professional: “hotfix: stop crash in production”.',
    quote: 'Ship it. We’ll fix it later.',
    power: 'Debugs in production without shaking',
    weakness: 'A little too comfortable with git push --force',
    partnerWhy: 'You charge in; they guard the quality gate.',
    nemesisWhy: 'You want to ship tonight. They’re still polishing the details.',
  },
  ESFP: {
    name: 'The Show-off',
    tagline: 'Check out what I just made!',
    desc: 'Your README has GIFs, your commits have emoji, and your profile has a 3D contribution graph. Any repo you’re in gets lively. You stick to what you’re good at, socialize like a pro and code whenever the mood strikes. Happy coding, happy pushing.',
    quote: 'Check out this thing I made!',
    power: 'Packages any project into a viral hit',
    weakness: 'Spends longer on the README than on the code',
    partnerWhy: 'You bring the party; they handle the cleanup.',
    nemesisWhy: 'Your README has 12 GIFs. Theirs has 12 architecture diagrams.',
  },
};

// Shown for accounts with no public footprint at all.
export const GHOST = {
  code: 'NULL',
  name: 'The Ghost',
  tagline: 'Was here. Left no trace.',
  desc: 'No public repos, no public commits, no public activity. Maybe all your code lives in private repos, or maybe you only come to GitHub to download releases. Either way, your code personality is a null pointer.',
  quote: 'nothing to commit, working tree clean',
};

export const ORG = {
  code: 'ORG',
  name: 'This is an organization',
  desc: 'Organizations don’t have personalities, only KPIs. Try a personal account.',
};

// Nicknames by main language. Anything missing falls back to "<lang> Devotee".
export const LANG_TITLES = {
  JavaScript: 'Callback Hell Survivor', TypeScript: 'Type Gymnast', Python: 'pip install Enjoyer',
  Java: 'AbstractFactoryBean Architect', Go: 'if err != nil Repeater', Rust: 'Borrow Checker Wrestler',
  'C++': 'Segfault Collector', C: 'Pointer Tamer', 'C#': '.NET Artisan', PHP: 'Heir to the Best Language',
  Ruby: 'Rails Romantic', Swift: 'Apple Orchard Hand', Kotlin: 'Android Whisperer',
  'Objective-C': 'Square Bracket Veteran', Dart: 'Flutter Fan', Shell: 'Command-line Wizard', HTML: 'Div Stacker',
  CSS: 'Centering Master', SCSS: 'Stylesheet Artisan', Less: 'Stylesheet Artisan', Vue: 'Vue Devotee',
  Svelte: 'Virtual DOM Skeptic', 'Jupyter Notebook': 'Notebook Alchemist', R: 'Statistics Believer',
  MATLAB: 'Lab Bench Coder', Lua: 'Game Scripting Artisan', 'Vim Script': 'Editor Decorator',
  'Emacs Lisp': 'Emacs Monk', Haskell: 'Category Theory Survivor', Scala: 'Implicit Conversion Wizard',
  Elixir: 'Concurrency Mage', Clojure: 'Parenthesis Collector', Zig: 'Low-level New Wave', Solidity: 'On-chain Laborer',
  Dockerfile: 'Container Packer', HCL: 'Cloud Contractor', Nix: 'Reproducibility Purist', TeX: 'Paper Typesetter',
  Assembly: 'Hardcore All the Way Down', Verilog: 'Silicon Laborer', SystemVerilog: 'Silicon Laborer',
  VHDL: 'Silicon Laborer', Perl: 'Regex Wizard', Julia: 'Scientific Computing Upstart',
  PowerShell: 'Windows Ops Hero', Makefile: 'Build System Archaeologist', Batchfile: '.bat Old-timer',
  Fortran: 'Supercomputer Elder', Erlang: 'Nine Nines Uptime', OCaml: 'Pragmatic Functionalist',
  'F#': '.NET Functionalist', Groovy: 'Gradle Tuner', Cuda: 'GPU Tamer', Mojo: 'Trend-chasing Alchemist',
  Astro: 'Content Site Builder', MDX: 'Content Site Builder',
};

// Approximate GitHub linguist colors for the language bar.
export const LANG_COLORS = {
  JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572a5', Java: '#b07219', Go: '#00add8',
  Rust: '#dea584', 'C++': '#f34b7d', C: '#555555', 'C#': '#178600', PHP: '#4f5d95', Ruby: '#701516',
  Swift: '#f05138', Kotlin: '#a97bff', 'Objective-C': '#438eff', Dart: '#00b4ab', Shell: '#89e051',
  HTML: '#e34c26', CSS: '#663399', SCSS: '#c6538c', Less: '#1d365d', Vue: '#41b883', Svelte: '#ff3e00',
  'Jupyter Notebook': '#da5b0b', R: '#198ce7', MATLAB: '#e16737', Lua: '#000080', 'Vim Script': '#199f4b',
  'Emacs Lisp': '#c065db', Haskell: '#5e5086', Scala: '#c22d40', Elixir: '#6e4a7e', Clojure: '#db5855',
  Zig: '#ec915c', Solidity: '#aa6746', Dockerfile: '#384d54', HCL: '#844fba', Nix: '#7e7eff', TeX: '#3d6117',
  Assembly: '#6e4c13', Verilog: '#b2b7f8', Perl: '#0298c3', Julia: '#a270ba', PowerShell: '#012456',
  Makefile: '#427819', Erlang: '#b83998', OCaml: '#ef7a08', Groovy: '#4298b8', Cuda: '#3a4e3a',
};
