// Synthetic GitHub accounts in the shape the REST API returns, plus a router that
// answers API URLs from them. Used by the unit tests and the browser tests, since
// the real API is not reachable from CI. All accounts are fictional.

import { rng, hash32, pad2 } from '../js/util.js';

const DAY = 864e5;
export const NOW = Date.UTC(2026, 9, 26, 4, 0, 0);

const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');

function gitDate(utc, off) {
  const d = new Date(utc + off * 60000).toISOString().slice(0, 19);
  const a = Math.abs(off);
  return `${d}.000${off < 0 ? '-' : '+'}${pad2(Math.floor(a / 60))}:${pad2(a % 60)}`;
}

const hex = (R, n) => Array.from({ length: n }, () => Math.floor(R() * 16).toString(16)).join('');

function weighted(R, weights) {
  const entries = Array.isArray(weights)
    ? weights.map((w, i) => [i, w])
    : Object.entries(weights).map(([k, w]) => [Number.isNaN(+k) ? k : +k, w]);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let x = R() * total;
  for (const [k, w] of entries) {
    x -= w;
    if (x <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

// A moment within the last `span` days on the local wall clock (offset `off`).
function moment(R, { hours, weekend = 2 / 7, span = 120, off = 480, now = NOW }) {
  const wantWeekend = R() < weekend;
  for (let tries = 0; tries < 200; tries++) {
    const localDay = Math.floor((now + off * 60000) / DAY) * DAY - Math.floor(R() * span) * DAY;
    const wd = new Date(localDay).getUTCDay();
    if ((wd === 0 || wd === 6) !== wantWeekend) continue;
    const utc = localDay + weighted(R, hours) * 3600e3 + Math.floor(R() * 3600) * 1000 - off * 60000;
    if (utc <= now) return utc;
  }
  return now - DAY;
}

const PREFIX = ['tiny', 'mini', 'rusty', 'fast', 'lazy', 'little', 'simple', 'yet-another', 'hello',
  'my', 'nano', 'toy', 'micro', 'super', 'pocket', 'quick', 'happy'];
const WORDS = ['parser', 'cli', 'toolkit', 'notes', 'bot', 'engine', 'lab', 'kit', 'server', 'app', 'core', 'utils',
  'site', 'game', 'tracker', 'compiler', 'vm', 'lang', 'db', 'cache', 'proxy', 'scraper', 'editor', 'shell', 'chat',
  'player', 'timer', 'todo', 'wiki', 'blog-engine', 'renderer', 'raytracer', 'emulator', 'json', 'router'];

function repoName(R, used) {
  for (;;) {
    const name = `${PREFIX[Math.floor(R() * PREFIX.length)]}-${WORDS[Math.floor(R() * WORDS.length)]}`;
    if (!used.has(name)) { used.add(name); return name; }
  }
}

function genRepos(R, login, o) {
  const used = new Set(o.names || []);
  const out = [];
  const created0 = Date.parse(o.since);
  for (let i = 0; i < o.count; i++) {
    const name = o.names?.[i] || repoName(R, used);
    const created = created0 + R() * (NOW - created0 - 40 * DAY);
    const short = R() < o.shortLived;
    const pushed = short ? created + R() * DAY : Math.min(NOW - DAY, created + (0.2 + R()) * (NOW - created));
    out.push({
      id: hash32(login + name), name, full_name: `${login}/${name}`, owner: { login }, private: false, fork: false,
      html_url: `https://github.com/${login}/${name}`,
      description: R() < o.descRatio ? `${name.replace(/-/g, ' ')}: a small side project` : null,
      language: o.langs ? weighted(R, Object.fromEntries(o.langs)) : null,
      stargazers_count: i === 0 ? (o.topStars || 0) : Math.floor(R() * R() * (o.starsMax || 20)),
      forks_count: Math.floor(R() * 5), size: short && R() < 0.4 ? 0 : Math.floor(50 + R() * 5000),
      created_at: iso(created), updated_at: iso(pushed), pushed_at: iso(pushed), archived: false,
      license: R() < o.licenseRatio ? { key: 'mit', spdx_id: 'MIT', name: 'MIT License' } : null,
      topics: o.topics?.[i] || [], has_pages: i < (o.pages || 0), open_issues_count: 0,
    });
  }
  for (let i = 0; i < (o.forks || 0); i++) {
    const name = `${WORDS[i % WORDS.length]}-fork-${i}`;
    const created = NOW - (30 + R() * 900) * DAY;
    out.push({
      id: hash32(login + name), name, full_name: `${login}/${name}`, owner: { login }, private: false, fork: true,
      html_url: `https://github.com/${login}/${name}`, description: 'forked', language: 'JavaScript',
      stargazers_count: 0, forks_count: 0, size: 900, created_at: iso(created), updated_at: iso(created),
      pushed_at: iso(created - 50 * DAY), archived: false, license: null, topics: [], has_pages: false,
      open_issues_count: 0,
    });
  }
  return out.sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at));
}

function commitItem(R, { login, repo, msg, utc, off, committer }) {
  const sha = hex(R, 40);
  const date = gitDate(utc, off);
  const web = committer === 'web-flow';
  const owner = repo.split('/')[0];
  return {
    sha, node_id: `C_${sha.slice(0, 12)}`, html_url: `https://github.com/${repo}/commit/${sha}`,
    commit: {
      author: { name: login, email: `${login}@users.noreply.github.com`, date },
      committer: {
        name: web ? 'GitHub' : committer,
        email: web ? 'noreply@github.com' : `${committer}@users.noreply.github.com`,
        date,
      },
      message: msg, comment_count: 0,
    },
    author: { login }, committer: { login: committer },
    repository: { full_name: repo, name: repo.split('/')[1], owner: { login: owner }, fork: false, private: false },
    score: 1,
  };
}

function genCommits(R, login, c) {
  const items = [];
  for (let i = 0; i < c.n; i++) {
    const [repo, committer = login] = c.repos[weighted(R, c.repos.map((r) => r[2] ?? 1))];
    let msg = typeof c.messages === 'function' ? c.messages(R, i) : c.messages[Math.floor(R() * c.messages.length)];
    if (c.body && R() < c.body) msg += `\n\n${c.bodyText || 'Explain the change and why it was needed.'}`;
    if (c.trailer && R() < c.trailerRatio) msg += `\n\n${c.trailer}`;
    const utc = moment(R, { hours: c.hours, weekend: c.weekend, span: c.span, off: c.off });
    items.push(commitItem(R, { login, repo, msg, utc, off: c.webOff != null && R() < 0.2 ? 0 : c.off, committer }));
  }
  return items;
}

function genEvents(R, login, e) {
  const out = [];
  for (const [type, count] of Object.entries(e.counts)) {
    for (let i = 0; i < count; i++) {
      const foreign = R() < (e.foreign?.[type] ?? e.foreignDefault ?? 0.1);
      const repo = foreign ? `${e.foreignOwners?.[i % e.foreignOwners.length] || 'someone'}/project-${i % 9}` : `${login}/repo-${i % 7}`;
      const utc = moment(R, { hours: e.hours, weekend: e.weekend ?? 2 / 7, span: 88, off: e.off ?? 480 });
      const action = type === 'PullRequestEvent' ? (R() < 0.6 ? 'opened' : 'closed')
        : type === 'IssuesEvent' ? 'opened'
          : ['IssueCommentEvent', 'WatchEvent', 'PullRequestReviewEvent'].includes(type) ? (type === 'WatchEvent' ? 'started' : 'created')
            : null;
      out.push({
        id: String(hash32(`${login}${type}${i}`)), type, actor: { login }, repo: { name: repo },
        payload: action ? { action } : {}, public: true, created_at: iso(utc),
      });
    }
  }
  return out.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

function user(login, u) {
  return {
    login, id: hash32(login) % 9000000, node_id: `U_${login}`, type: u.type || 'User', site_admin: false,
    avatar_url: `https://avatars.githubusercontent.com/u/${hash32(login) % 9000000}?v=4`,
    html_url: `https://github.com/${login}`, name: u.name ?? null, company: u.company ?? null, blog: u.blog ?? '',
    location: u.location ?? null, email: null, hireable: null, bio: u.bio ?? null, twitter_username: null,
    public_repos: u.publicRepos ?? 0, public_gists: u.gists ?? 0, followers: u.followers ?? 0,
    following: u.following ?? 0, created_at: `${u.created}T08:00:00Z`, updated_at: iso(NOW - 10 * DAY),
  };
}

// ---- archetypes ---------------------------------------------------------------------------

const NIGHT = { 21: 2, 22: 6, 23: 9, 0: 10, 1: 9, 2: 7, 3: 4, 4: 1, 10: 1, 11: 1, 14: 2, 15: 2, 16: 2, 20: 2 };
const OFFICE = { 9: 6, 10: 12, 11: 12, 12: 2, 13: 3, 14: 12, 15: 12, 16: 11, 17: 9, 18: 4 };

const SPECS = {
  'demo-night-owl': (R, login) => {
    const repos = genRepos(R, login, {
      count: 22, forks: 3, since: '2017-04-01', shortLived: 0.25, descRatio: 0.8, licenseRatio: 0.7, starsMax: 40,
      topStars: 260, names: ['tinyjson', 'lox-rs', 'gopher-vm', 'toy-lisp'],
      langs: [['Rust', 6], ['Go', 4], ['Python', 3], ['TypeScript', 3], ['C', 2], ['Haskell', 1], ['Zig', 1]],
    });
    const msgs = ['feat(parser): support unicode escapes', 'fix(lexer): handle CRLF line endings',
      'refactor: split the eval loop into smaller functions', 'docs: explain the ownership rules in README',
      'perf: cache compiled regexes between runs', 'test: add fuzz cases for the tokenizer',
      'feat(vm): add tail call optimisation', 'fix(gc): free cycles found by the mark phase',
      'chore: bump toolchain to the latest stable', 'feat: pretty-print errors with source spans'];
    return {
      user: user(login, { name: 'Ye Lin', bio: 'Writing toy compilers for fun', location: 'Hangzhou', created: '2017-03-14', followers: 46, following: 31, publicRepos: 25, gists: 4 }),
      repos,
      commits: genCommits(R, login, {
        n: 100, off: 480, hours: NIGHT, weekend: 0.35, span: 260, body: 0.3, messages: msgs,
        repos: [[`${login}/tinyjson`, login, 45], [`${login}/lox-rs`, login, 20], [`${login}/gopher-vm`, login, 15],
          [`${login}/toy-lisp`, login, 12], ['rust-lang/rustlings', login, 8]],
      }),
      events: genEvents(R, login, { counts: { PushEvent: 60, WatchEvent: 18, CreateEvent: 10, IssuesEvent: 2, IssueCommentEvent: 3, ForkEvent: 2 }, hours: NIGHT, foreignDefault: 0.05, foreign: { WatchEvent: 1, ForkEvent: 1 } }),
      mergedPRs: 2,
    };
  },

  'demo-vibe-coder': (R, login) => ({
    user: user(login, { created: '2021-06-01', followers: 8, following: 20, publicRepos: 6 }),
    repos: genRepos(R, login, {
      count: 5, forks: 1, since: '2021-06-10', shortLived: 0.2, descRatio: 0.2, licenseRatio: 0,
      names: ['my-homepage', 'mini-game', 'note-web'],
      langs: [['JavaScript', 3], ['HTML', 1], ['CSS', 1]],
    }),
    commits: genCommits(R, login, {
      n: 70, off: 480, weekend: 0.45, span: 300,
      hours: { 0: 3, 1: 3, 2: 2, 10: 1, 13: 2, 14: 3, 15: 2, 16: 2, 20: 3, 21: 4, 22: 4, 23: 4 },
      messages: ['update', 'update', 'update', 'update', 'fix', 'fix', 'tweaks', 'it runs now', 'FINALLY works!!', 'upload',
        'Add files via upload', 'Update index.html', 'Update index.html', '🎨 styling', '✨ new page', 'commit', 'fixed',
        'test', 'aaa', 'fix a bug', 'changed it again', '1', 'Update style.css', 'good enough for now'],
      repos: [[`${login}/my-homepage`, login, 70], [`${login}/mini-game`, login, 20], [`${login}/note-web`, login, 10]],
    }),
    events: genEvents(R, login, { counts: { PushEvent: 30, CreateEvent: 3, WatchEvent: 2 }, hours: { 0: 2, 1: 2, 14: 3, 21: 4, 22: 4 }, foreignDefault: 0 }),
    mergedPRs: 0,
  }),

  'demo-maintainer': (R, login) => ({
    user: user(login, { name: 'Maya Chen', bio: 'Maintainer of kubeflow-lite. Reviews are a love language.', company: '@acme-cloud', location: 'Shanghai', created: '2012-04-20', followers: 8600, following: 12, publicRepos: 34 }),
    repos: genRepos(R, login, {
      count: 30, forks: 4, since: '2012-05-01', shortLived: 0.06, descRatio: 0.95, licenseRatio: 0.9, starsMax: 400,
      topStars: 12400, names: ['kubeflow-lite', 'gocron', 'yaml-lint'],
      langs: [['Go', 22], ['TypeScript', 5], ['Shell', 2], ['Makefile', 1]],
    }),
    commits: genCommits(R, login, {
      n: 100, off: 480, hours: { ...OFFICE, 20: 2, 21: 2 }, weekend: 0.06, span: 180, body: 0.4,
      messages: ['feat(scheduler): add priority queues for batch jobs', 'fix(api): return 409 when the job already exists',
        'docs: document the upgrade path from v1 to v2', 'refactor(store): move etcd access behind an interface',
        'test(e2e): cover node drain during rollout', 'ci: run integration tests on arm64',
        'chore(deps): bump client-go to v0.31', 'perf(watch): batch informer updates'],
      repos: [[`${login}/kubeflow-lite`, login, 55], ['acme-cloud/platform', 'web-flow', 25], ['acme-cloud/sdk-go', login, 15], [`${login}/gocron`, login, 5]],
    }),
    events: genEvents(R, login, {
      counts: { PullRequestReviewEvent: 50, IssueCommentEvent: 50, PullRequestEvent: 30, PushEvent: 40, IssuesEvent: 10, ReleaseEvent: 8, WatchEvent: 6, CreateEvent: 6 },
      hours: OFFICE, weekend: 0.05, foreignDefault: 0.6, foreignOwners: ['acme-cloud', 'kubernetes', 'golang'],
    }),
    mergedPRs: 420,
  }),

  'demo-pit-digger': (R, login) => ({
    user: user(login, { name: 'Ari Kim', bio: 'Started another project, again', created: '2019-09-01', followers: 120, following: 300, publicRepos: 48 }),
    repos: genRepos(R, login, {
      count: 38, forks: 10, since: '2019-09-05', shortLived: 0.7, descRatio: 0.3, licenseRatio: 0.1, starsMax: 15,
      names: ['awesome-ideas', 'learn-rust', 'hello-world', 'test', 'my-first-game', 'blog'],
      langs: [['Python', 4], ['JavaScript', 4], ['Rust', 2], ['Go', 2], ['Swift', 1], ['Kotlin', 1], ['Dart', 1], ['Lua', 1], ['Elixir', 1]],
    }),
    commits: genCommits(R, login, {
      n: 80, off: 480, weekend: 0.4, span: 400,
      hours: { 23: 6, 0: 8, 1: 8, 2: 6, 3: 4, 14: 2, 15: 2, 20: 3, 21: 3, 22: 5 },
      messages: ['init', 'first commit', 'update', 'wip', 'messing around', 'got an idea', 'finally runs!', 'yet another new project',
        '🚧 wip', 'fix', 'change', 'Initial commit', 'add readme', 'parking this here', 'todo'],
      repos: Array.from({ length: 25 }, (_, i) => [`${login}/idea-${i}`, login, 1]),
    }),
    events: genEvents(R, login, { counts: { CreateEvent: 40, WatchEvent: 60, ForkEvent: 10, PushEvent: 40, IssuesEvent: 2 }, hours: { 23: 3, 0: 4, 1: 4, 2: 2, 15: 1, 21: 2 }, foreign: { WatchEvent: 1, ForkEvent: 1 }, foreignDefault: 0.03 }),
    mergedPRs: 1,
  }),

  'demo-nine-to-five': (R, login) => ({
    user: user(login, { name: 'Wang Shou', bio: 'Backend, Java, home by six', company: 'an online store', location: 'Beijing', created: '2016-02-10', followers: 23, following: 5, publicRepos: 9 }),
    repos: genRepos(R, login, {
      count: 8, forks: 1, since: '2016-03-01', shortLived: 0, descRatio: 1, licenseRatio: 0.75, starsMax: 30,
      names: ['order-service', 'spring-notes', 'deploy-scripts'],
      langs: [['Java', 6], ['Kotlin', 1], ['Shell', 1]],
    }),
    commits: genCommits(R, login, {
      n: 100, off: 480, hours: OFFICE, weekend: 0, span: 200, body: 0.1, bodyText: 'Scope: order module. Verified on staging.',
      messages: ['feat(order): add an order export endpoint', 'fix(user): redirect correctly after the session expires', 'refactor: split the payment callback handler',
        'docs: update the deployment guide', 'test: cover stock deduction with unit tests', 'chore: upgrade Spring Boot to 3.3.4',
        'feat(coupon): support stacking discount rules', 'fix(order): prevent overselling under concurrent orders', 'perf: index the order list query'],
      repos: [[`${login}/order-service`, login, 75], ['mall-team/gateway', login, 15], [`${login}/spring-notes`, login, 10]],
    }),
    events: genEvents(R, login, { counts: { PushEvent: 50, CreateEvent: 5, PullRequestEvent: 5, IssuesEvent: 2 }, hours: OFFICE, weekend: 0, foreignDefault: 0.1 }),
    mergedPRs: 0,
  }),

  'demo-hype': (R, login) => ({
    user: user(login, { name: 'Kiki', bio: 'Wants to try everything ✨', created: '2018-01-20', followers: 900, following: 1500, publicRepos: 70 }),
    repos: genRepos(R, login, {
      count: 30, forks: 40, since: '2018-02-01', shortLived: 0.3, descRatio: 0.5, licenseRatio: 0.4, starsMax: 80,
      topStars: 640, names: ['dark-mode-everything', 'emoji-commit', 'awesome-cute-ui'],
      langs: [['TypeScript', 6], ['JavaScript', 5], ['Vue', 3], ['Svelte', 2], ['Python', 2], ['Rust', 1], ['Go', 1], ['CSS', 2]],
    }),
    commits: genCommits(R, login, {
      n: 80, off: 480, weekend: 0.35, span: 160,
      hours: { 11: 3, 12: 3, 13: 2, 20: 4, 21: 6, 22: 6, 23: 5, 0: 4, 1: 3, 2: 1 },
      messages: ['✨ add dark mode!!', '🐛 fix typo in README 😅', '🎉 first release!', 'update deps 🚀', 'finally fixed it!!!',
        'wow it works', '💄 make it prettier', 'feat: rainbow buttons 🌈', 'oops', 'lol forgot this file',
        '🔥 remove old stuff', 'add more emoji'],
      repos: [[`${login}/dark-mode-everything`, login, 12], [`${login}/emoji-commit`, login, 8], [`${login}/awesome-cute-ui`, login, 6],
        ['vuejs/core', 'web-flow', 10], ['sveltejs/svelte', 'web-flow', 8], ['tailwindlabs/heroicons', 'web-flow', 8],
        ['vitejs/vite', 'web-flow', 10], ['withastro/astro', 'web-flow', 10], ['denoland/deno', 'web-flow', 8], ['rust-lang/book', 'web-flow', 6], [`${login}/side-quest`, login, 6]],
    }),
    events: genEvents(R, login, {
      counts: { WatchEvent: 70, IssuesEvent: 25, IssueCommentEvent: 40, PullRequestEvent: 30, ForkEvent: 15, PushEvent: 20 },
      hours: { 12: 2, 21: 4, 22: 4, 23: 3, 0: 2, 1: 1 }, foreignDefault: 0.8, foreignOwners: ['vuejs', 'vitejs', 'sveltejs', 'withastro'],
    }),
    mergedPRs: 85,
  }),

  'demo-ai-pair': (R, login) => ({
    user: user(login, { name: 'Sam', bio: 'shipping agents', created: '2020-05-05', followers: 300, following: 80, publicRepos: 14 }),
    repos: genRepos(R, login, {
      count: 12, forks: 2, since: '2020-06-01', shortLived: 0.2, descRatio: 0.9, licenseRatio: 0.8, starsMax: 60, topStars: 1500,
      names: ['mcp-weather', 'agent-playground', 'rag-notes'],
      topics: [['mcp', 'llm'], ['agents', 'claude'], ['rag', 'llm']],
      langs: [['TypeScript', 5], ['Python', 6], ['Go', 1]],
    }),
    commits: genCommits(R, login, {
      n: 90, off: -420, hours: { 9: 3, 10: 5, 11: 5, 13: 4, 14: 5, 15: 5, 16: 4, 21: 3, 22: 2 }, weekend: 0.15, span: 120,
      messages: (R2) => (R2() < 0.7
        ? ['feat: add streaming tool results to the agent loop', 'fix: retry tool calls on transient network errors',
          'refactor: extract prompt templates into a registry', 'docs: add a quickstart for the MCP server'][Math.floor(R2() * 4)]
          + '\n\nCo-Authored-By: Claude <noreply@anthropic.com>'
        : ['wip', 'fix', 'tweak prompt', 'ship it'][Math.floor(R2() * 4)]),
      repos: [[`${login}/mcp-weather`, login, 40], [`${login}/agent-playground`, login, 40], [`${login}/rag-notes`, login, 20]],
    }),
    events: genEvents(R, login, { counts: { PushEvent: 50, PullRequestEvent: 10, IssueCommentEvent: 10, WatchEvent: 15, ReleaseEvent: 6 }, hours: { 10: 3, 14: 3, 15: 3, 21: 1 }, off: -420 }),
    mergedPRs: 12,
  }),

  // A famous account: most commits that claim to be theirs are forgeries.
  'demo-legend': (R, login) => {
    const legit = genCommits(R, login, {
      n: 40, off: -480, hours: { 11: 2, 13: 3, 14: 4, 15: 4, 16: 4, 17: 3, 19: 2, 20: 2, 22: 1 }, weekend: 0.3, span: 150,
      messages: ['mm: fix page cache race in writeback', 'sched: avoid double accounting of idle time',
        'net: drop stale neighbour entries on link down', 'Merge tag for the next release cycle'],
      trailer: `Signed-off-by: ${login} <${login}@example.org>`, trailerRatio: 1,
      repos: [[`${login}/kernelish`, login, 1]],
    });
    const uuid = () => `${hex(R, 8)}-${hex(R, 4)}-${hex(R, 4)}-${hex(R, 4)}-${hex(R, 12)}`;
    const forged = [
      ...Array.from({ length: 30 }, () => commitItem(R, { login, repo: 'prankster/committed', msg: uuid(), utc: NOW - R() * 300 * DAY, off: 60, committer: login })),
      ...Array.from({ length: 30 }, () => commitItem(R, { login, repo: 'someone/sandbox', msg: 'Happy New Year!', utc: NOW - R() * 300 * DAY, off: 180, committer: 'someone' })),
      ...Array.from({ length: 10 }, () => commitItem(R, { login, repo: 'someone/sandbox', msg: 'from the future', utc: Date.UTC(2099, 11, 31), off: 180, committer: 'someone' })),
    ];
    return {
      user: user(login, { name: 'Legend', created: '2008-05-01', followers: 210000, following: 0, publicRepos: 7 }),
      repos: genRepos(R, login, { count: 6, forks: 1, since: '2008-06-01', shortLived: 0, descRatio: 0.6, licenseRatio: 0.5, topStars: 180000, starsMax: 3000, names: ['kernelish'], langs: [['C', 5], ['Shell', 1]] }),
      commits: [...forged, ...legit].sort((a, b) => b.commit.author.date.localeCompare(a.commit.author.date)),
      events: genEvents(R, login, { counts: { PushEvent: 30 }, hours: { 14: 3, 15: 3, 16: 3, 20: 1 }, off: -480, foreignDefault: 0 }),
      mergedPRs: 30,
    };
  },

  // Most work lands as AI co-authored PRs merged by agents whose clock reads
  // US Eastern time, while the person lives in UTC+8 (their events show it).
  'demo-agent': (R, login) => ({
    user: user(login, { name: 'Alex Gu', created: '2025-03-01', followers: 12, following: 30, publicRepos: 23 }),
    repos: genRepos(R, login, {
      count: 18, forks: 5, since: '2025-03-05', shortLived: 0.3, descRatio: 0.9, licenseRatio: 0.6, starsMax: 10,
      langs: [['Python', 5], ['TypeScript', 4], ['TeX', 2], ['Lean', 1], ['C', 2]],
    }),
    commits: genCommits(R, login, {
      n: 60, off: -240, weekend: 0.3, span: 60, hours: { 11: 4, 12: 6, 13: 3 },
      messages: (R2) => ['Add retries, page ranges and a response cache (#6)', 'feat(app): plan local sync and find duplicates (#10)',
        'Fix host protection faults and add control-loop coverage (#4)', 'Audit the review queue and add an MCP server (#2)'][Math.floor(R2() * 4)]
        + '\n\nCo-Authored-By: Claude <noreply@anthropic.com>',
      repos: Array.from({ length: 10 }, (_, i) => [`${login}/proj-${i}`, 'web-flow', 1]),
    }),
    events: genEvents(R, login, { counts: { PushEvent: 20, PullRequestEvent: 30, CreateEvent: 15 }, hours: { 23: 3, 0: 4, 1: 2 }, off: 480, foreignDefault: 0 }),
    mergedPRs: 0,
  }),

  'demo-ghost': (R, login) => ({
    user: user(login, { created: '2023-03-03', followers: 0, following: 2, publicRepos: 0 }),
    repos: [], commits: [], events: [], mergedPRs: 0,
  }),

  'demo-org': (R, login) => ({
    user: user(login, { type: 'Organization', name: 'Demo Org', created: '2015-01-01', publicRepos: 120 }),
    repos: [], commits: [], events: [], mergedPRs: 0,
  }),
};

export const LOGINS = Object.keys(SPECS);

const cache = new Map();
export function account(login) {
  const key = login.toLowerCase();
  if (!SPECS[key]) return null;
  if (!cache.has(key)) {
    const acc = SPECS[key](rng(hash32(key)), key);
    const own = acc.commits
      .filter((c) => c.repository.owner.login === key)
      .sort((a, b) => a.commit.author.date.localeCompare(b.commit.author.date));
    acc.firstCommit = own[0] || null;
    cache.set(key, acc);
  }
  return cache.get(key);
}

// Answer a GitHub API URL from the fixtures: { status, headers, body }.
export function route(url, { rateLimited = false } = {}) {
  const u = new URL(url);
  const p = u.pathname;
  const q = u.searchParams;
  const isSearch = p.startsWith('/search/');
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'x-ratelimit-resource': isSearch ? 'search' : 'core',
    'x-ratelimit-limit': isSearch ? '10' : '60',
    'x-ratelimit-remaining': rateLimited ? '0' : isSearch ? '9' : '57',
    'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800),
  };
  if (rateLimited) {
    return { status: 403, headers, body: { message: 'API rate limit exceeded for 1.2.3.4. (But here\'s the good news: Authenticated requests get a higher rate limit.)' } };
  }
  const json = (body, status = 200) => ({ status, headers, body });
  const notFound = () => json({ message: 'Not Found', documentation_url: 'https://docs.github.com/rest' }, 404);
  let m;
  if ((m = p.match(/^\/users\/([^/]+)$/))) {
    const acc = account(m[1]);
    return acc ? json(acc.user) : notFound();
  }
  if ((m = p.match(/^\/users\/([^/]+)\/repos$/))) {
    const acc = account(m[1]);
    if (!acc) return notFound();
    const per = Number(q.get('per_page') || 30);
    const page = Number(q.get('page') || 1);
    return json(acc.repos.slice((page - 1) * per, page * per));
  }
  if ((m = p.match(/^\/users\/([^/]+)\/events\/public$/))) {
    const acc = account(m[1]);
    if (!acc) return notFound();
    const per = Number(q.get('per_page') || 30);
    const page = Number(q.get('page') || 1);
    return json(acc.events.slice((page - 1) * per, page * per));
  }
  if (p === '/search/commits' || p === '/search/issues') {
    const query = q.get('q') || '';
    const login = (query.match(/author:([^\s]+)/) || [])[1];
    const acc = login && account(login);
    if (!acc) return json({ message: 'Validation Failed', errors: [{ message: 'The listed users cannot be searched.' }] }, 422);
    if (p === '/search/issues') return json({ total_count: acc.mergedPRs, incomplete_results: false, items: [] });
    if (q.get('order') === 'asc') return json({ total_count: acc.commits.length, incomplete_results: false, items: acc.firstCommit ? [acc.firstCommit] : [] });
    // Like the real API, honour an author-date upper bound.
    const bound = (query.match(/author-date:<=(\d{4}-\d{2}-\d{2})/) || [])[1];
    const items = bound ? acc.commits.filter((c) => c.commit.author.date.slice(0, 10) <= bound) : acc.commits;
    return json({ total_count: items.length, incomplete_results: false, items: items.slice(0, Number(q.get('per_page') || 30)) });
  }
  return notFound();
}

// Install a fetch that serves api.github.com from the fixtures (Node tests).
export function mockFetch(options = {}) {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    const r = route(String(url), options);
    return new Response(JSON.stringify(r.body), { status: r.status, headers: r.headers });
  };
  return calls;
}
