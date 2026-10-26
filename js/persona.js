// Scores the four axes, picks the persona and badges, and computes compatibility.

import {
  AXES, PERSONAS, GHOST, TEMPERAMENTS, LANG_TITLES, LANG_COLORS,
  temperamentOf, partnerOf, nemesisOf,
} from './content.js';
import { clamp, norm, sigmoid, sum, hash32, fmtNum, pct, pad2, hourLabel, shortId } from './util.js';

// Each axis score is a weighted mean of normalised signals in [0, 1] (1 = first
// letter). A logistic curve centred on the typical account then turns it into
// a percentage. Tune the centres once real traffic shows the type distribution.
export const CALIBRATION = {
  EI: { center: 0.2, k: 7 },
  NS: { center: 0.33, k: 6 },
  TF: { center: 0.4, k: 6 },
  JP: { center: 0.55, k: 6 },
};

const signal = (v, w, ev) => ({ v, w, ev });
const plural = (n, word) => `${fmtNum(n)} ${word}${n === 1 ? '' : 's'}`;

function signalsEI(f) {
  const s = [];
  const { collab: c, ev: e, msgs: m } = f;
  if (f.sample.commits >= 8) {
    s.push(signal(norm(c.othersRatio, 0.05, 0.6), 0.3, c.othersRatio >= 0.15
      ? `${pct(c.othersRatio)} of commits are in other people’s repos`
      : c.othersRatio < 0.03 ? 'Almost every commit is in your own repos' : `${pct(1 - c.othersRatio)} of commits are in your own repos`));
  }
  if (e.n >= 10) {
    s.push(signal(norm(e.socialRatio, 0.05, 0.45), 0.25, e.social
      ? `${plural(e.social, 'PR, issue or review event')} in the last 90 days`
      : 'No PR or issue activity in the last 90 days'));
  }
  if (c.mergedPRs != null) {
    s.push(signal(norm(Math.log10(1 + c.mergedPRs), 0, 2.3), 0.25, c.mergedPRs
      ? `${plural(c.mergedPRs, 'PR')} merged into other people’s projects`
      : 'No PRs merged into other people’s projects yet'));
  }
  s.push(signal(norm(Math.log10(1 + f.prof.followers), 1, 3.7), 0.12, plural(f.prof.followers, 'follower')));
  if (m.n >= 10) {
    s.push(signal(norm(m.humanCoauthor, 0, 0.2), 0.08,
      m.humanCoauthor >= 0.05 ? `${pct(m.humanCoauthor)} of commits have another developer as co-author` : null));
  }
  return s;
}

function signalsNS(f) {
  const s = [];
  const { repo: r, ev: e, collab: c } = f;
  if (r.own >= 2) {
    s.push(signal(norm(r.distinctLangs, 2, 7), 0.25, `${plural(r.distinctLangs, 'language')} across your repos`));
    s.push(signal(norm(r.perYear, 1, 8), 0.2, `${r.perYear.toFixed(1)} new repos a year on average`));
  }
  if (r.oldCount >= 3) {
    s.push(signal(norm(r.shortLivedRatio, 0.1, 0.5), 0.2,
      `${pct(r.shortLivedRatio)} of repos stopped getting updates within days`));
  }
  if (r.total >= 5) s.push(signal(norm(r.forkRatio, 0.1, 0.6), 0.1, `${plural(r.forks, 'repo')} forked from others`));
  if (e.n >= 10) s.push(signal(norm(e.watchRatio, 0.05, 0.4), 0.1, `Starred ${plural(e.watch, 'project')} in the last 90 days`));
  if (f.sample.commits >= 8) {
    s.push(signal(norm(1 - c.topShare, 0.2, 0.75), 0.15, c.topShare >= 0.5
      ? `${pct(c.topShare)} of commits are in ${c.topRepo}`
      : `Recent commits are spread over ${plural(c.distinctRepos, 'repo')}`));
  }
  return s;
}

function signalsTF(f) {
  const s = [];
  const { msgs: m, repo: r } = f;
  if (m.n >= 5) {
    const loud = m.emoji + m.exclaim * 0.5 + m.emotional;
    s.push(signal(norm(m.conventional, 0.05, 0.6), 0.25, m.conventional < 0.05
      ? 'Rarely uses prefixes like feat: or fix:'
      : `${pct(m.conventional)} of commit messages start with a prefix like feat: or fix:`));
    s.push(signal(norm(m.avgLen, 12, 45), 0.2, `Commit messages average ${Math.round(m.avgLen)} characters`));
    s.push(signal(1 - norm(m.lazy, 0.05, 0.5), 0.25, m.lazy < 0.05
      ? 'Almost no one-word messages like “update” or “fix”'
      : `${pct(m.lazy)} of commit messages are one-word stubs like “update” or “fix”`));
    s.push(signal(norm(m.body, 0.02, 0.35), 0.1, m.body >= 0.1 ? `${pct(m.body)} of commits explain themselves in a body` : null));
    s.push(signal(1 - norm(loud, 0.02, 0.25), 0.1, loud >= 0.08 ? `${pct(Math.min(1, loud))} of commits have emoji, exclamation marks or feelings` : null));
  }
  if (r.own >= 3) {
    s.push(signal(norm(r.descRatio, 0.3, 0.9), m.n >= 5 ? 0.1 : 0.5, `${pct(r.descRatio)} of repos have a description`));
    if (m.n < 5) s.push(signal(norm(r.licenseRatio, 0.1, 0.7), 0.3, `${pct(r.licenseRatio)} of repos declare a license`));
  }
  return s;
}

function signalsJP(f) {
  const t = f.time;
  if (t.n < 6) return [];
  return [
    signal(norm(t.work, 0.25, 0.75), 0.45, t.work < 0.1
      ? 'Barely codes during weekday working hours'
      : `${pct(t.work)} of commits land on weekdays between 9 a.m. and 7 p.m.`),
    signal(1 - norm(t.lateNight, 0.08, 0.4), 0.35, t.lateNight < 0.03
      ? 'Almost never commits after 10 p.m.'
      : `${pct(t.lateNight)} of commits land between 10 p.m. and 5 a.m.`),
    signal(1 - norm(t.weekend, 0.12, 0.4), 0.2, t.weekend < 0.03
      ? 'Rarely touches code at weekends'
      : `${pct(t.weekend)} of commits land on weekends`),
  ];
}

const SIGNALS = { EI: signalsEI, NS: signalsNS, TF: signalsTF, JP: signalsJP };

export function scoreAxis(key, f) {
  const axis = AXES[key];
  const signals = SIGNALS[key](f).filter((x) => Number.isFinite(x.v));
  const weight = sum(signals.map((x) => x.w));
  const raw = weight >= 0.25 ? sum(signals.map((x) => x.v * x.w)) / weight : null;
  const cal = CALIBRATION[key];
  let p = raw == null ? 50 : 100 * sigmoid((raw - cal.center) * cal.k);
  // Never show a dead heat; break ties the same way every time for this account.
  if (Math.abs(p - 50) < 0.5) p = 50 + (hash32(f.login + key) & 1 ? 1 : -1);
  const isFirst = p >= 50;
  const dominant = clamp(Math.round(isFirst ? p : 100 - p), 51, 99);
  const agree = (x) => (isFirst ? x.v : 1 - x.v) * x.w;
  const evidence = signals
    .filter((x) => x.ev)
    .sort((a, b) => agree(b) - agree(a))
    .slice(0, 2)
    .map((x) => x.ev);
  return {
    key,
    ...axis,
    letter: isFirst ? axis.first : axis.second,
    name: isFirst ? axis.firstName : axis.secondName,
    pct: dominant,
    pctFirst: isFirst ? dominant : 100 - dominant,
    raw,
    low: raw == null || weight < 0.5,
    evidence,
  };
}

// ---- badges --------------------------------------------------------------------------

export const TIERS = {
  SSR: { stars: '★★★', label: 'Legendary' },
  SR: { stars: '★★', label: 'Epic' },
  R: { stars: '★', label: 'Rare' },
};

const latestLine = (f) => {
  const l = f.time.latest;
  return l && l.hour < 5 ? `, the latest at ${pad2(l.hour)}:${pad2(l.minute)}` : '';
};

// Ordered by tier, then by how fun they are. Within a group only the first match is kept.
export const BADGES = [
  { id: 'star10k', group: 'stars', tier: 'SSR', icon: '🌟', name: '10K Stars',
    test: (f) => f.repo.stars >= 10000, text: (f) => `Your own repos have earned ${fmtNum(f.repo.stars)} stars` },
  { id: 'followers10k', group: 'fame', tier: 'SSR', icon: '👑', name: 'Top Influencer',
    test: (f) => f.prof.followers >= 10000, text: (f) => `${fmtNum(f.prof.followers)} people follow you` },
  { id: 'founder', tier: 'SSR', icon: '🦖', name: 'GitHub Pioneer',
    test: (f) => f.prof.createdYear <= 2009, text: (f) => `Joined GitHub in ${f.prof.createdYear}, back when it was a startup` },
  { id: 'vampire', group: 'night', tier: 'SSR', icon: '🧛', name: 'Vampire Hours',
    test: (f) => f.time.n >= 20 && f.time.peakHour >= 1 && f.time.peakHour <= 4 && f.time.deepNight >= 0.25,
    text: (f) => `Peak activity at ${f.time.peakHour} a.m.; ${pct(f.time.deepNight)} of commits land between midnight and 5 a.m.` },

  { id: 'star1k', group: 'stars', tier: 'SR', icon: '⭐', name: '1K Stars',
    test: (f) => f.repo.stars >= 1000, text: (f) => `Your own repos have earned ${fmtNum(f.repo.stars)} stars` },
  { id: 'night', group: 'night', tier: 'SR', icon: '🌙', name: '3 A.M. Warrior',
    test: (f) => f.time.n >= 15 && f.time.deepNight >= 0.15,
    text: (f) => `${pct(f.time.deepNight)} of commits land between midnight and 5 a.m.${latestLine(f)}` },
  { id: 'ai', tier: 'SR', icon: '🤖', name: 'Human-AI Pair',
    test: (f) => f.msgs.total >= 10 && f.msgs.ai >= 0.2,
    text: (f) => `${pct(f.msgs.ai)} of commits credit an AI co-author. You press Enter, the AI writes the code.` },
  { id: 'early', tier: 'SR', icon: '🐓', name: 'Early Bird',
    test: (f) => f.time.n >= 15 && f.time.early >= 0.12,
    text: (f) => `${pct(f.time.early)} of commits land between 5 and 8 a.m., while everyone else sleeps` },
  { id: 'pits', tier: 'SR', icon: '🕳️', name: 'Repo Graveyard',
    test: (f) => f.repo.oldCount >= 6 && f.repo.shortLivedRatio >= 0.45,
    text: (f) => `${pct(f.repo.shortLivedRatio)} of repos stopped getting updates within days of creation` },
  { id: 'upload', tier: 'SR', icon: '📤', name: 'Upload Button Pro',
    test: (f) => f.msgs.upload >= 3, text: (f) => `${f.msgs.upload} commits say “Add files via upload”. GitHub as cloud storage.` },
  { id: 'typo', tier: 'SR', icon: '✏️', name: 'Typo Terminator',
    test: (f) => f.msgs.typo >= 3, text: (f) => `Fixed typos ${f.msgs.typo} times. Fingers faster than brain.` },
  { id: 'conventional', tier: 'SR', icon: '📏', name: 'Convention Enforcer',
    test: (f) => f.msgs.n >= 15 && f.msgs.conventional >= 0.6,
    text: (f) => `${pct(f.msgs.conventional)} of commits use prefixes like feat: and fix:` },
  { id: 'emoji', tier: 'SR', icon: '🎨', name: 'Emoji Artist',
    test: (f) => f.msgs.n >= 10 && f.msgs.emoji >= 0.25, text: (f) => `${pct(f.msgs.emoji)} of commit messages contain emoji` },
  { id: 'burst', tier: 'SR', icon: '⚡', name: 'One-Day Sprint',
    test: (f) => f.time.source === 'commits' && (f.time.maxDay?.count || 0) >= 25,
    text: (f) => `${f.time.maxDay.count} commits on ${f.time.maxDay.day} alone` },
  { id: 'streak', tier: 'SR', icon: '🔥', name: 'Daily Streak',
    test: (f) => f.time.source === 'commits' && f.time.streak >= 14, text: (f) => `Committed ${f.time.streak} days in a row` },
  { id: 'oss', tier: 'SR', icon: '🎁', name: 'Open Source Contributor',
    test: (f) => (f.collab.mergedPRs || 0) >= 20, text: (f) => `${fmtNum(f.collab.mergedPRs)} PRs merged into other people’s projects` },
  { id: 'polyglot', tier: 'SR', icon: '🧪', name: 'Language Collector',
    test: (f) => f.repo.distinctLangs >= 8, text: (f) => `${f.repo.distinctLangs} languages across your repos` },
  { id: 'popular', group: 'fame', tier: 'SR', icon: '👥', name: 'Popular Developer',
    test: (f) => f.prof.followers >= 1000, text: (f) => `${fmtNum(f.prof.followers)} people follow you` },
  { id: 'veteran', tier: 'SR', icon: '🦕', name: 'Decade Veteran',
    test: (f) => f.prof.ageYears >= 10 && f.prof.createdYear > 2009,
    text: (f) => `${Math.floor(f.prof.ageYears)} years on GitHub. You’ve survived several redesigns.` },

  { id: 'star100', group: 'stars', tier: 'R', icon: '✨', name: '100 Stars',
    test: (f) => f.repo.stars >= 100, text: (f) => `Your own repos have earned ${fmtNum(f.repo.stars)} stars` },
  { id: 'echo', tier: 'R', icon: '🔁', name: 'Update Parrot',
    test: (f) => f.msgs.lazy >= 0.3 && (f.msgs.lazyTop[0]?.count || 0) >= 5,
    text: (f) => `Wrote “${f.msgs.lazyTop[0].word}” as a commit message ${f.msgs.lazyTop[0].count} times` },
  { id: 'emotional', tier: 'R', icon: '🫠', name: 'Emotional Committer',
    test: (f) => f.msgs.emotionalCount >= 3 && f.msgs.emotionTop.length > 0,
    text: (f) => `“${f.msgs.emotionTop[0].word}” shows up ${f.msgs.emotionTop[0].count} times in your commit messages` },
  { id: 'weekend', tier: 'R', icon: '🗓️', name: 'Weekend Warrior',
    test: (f) => f.time.n >= 15 && f.time.weekend >= 0.35, text: (f) => `${pct(f.time.weekend)} of commits land on weekends` },
  { id: 'ninefive', tier: 'R', icon: '🕘', name: 'Clocks Out on Time',
    test: (f) => f.time.n >= 20 && f.time.work >= 0.85 && f.time.lateNight < 0.03 && f.time.weekend < 0.05,
    text: (f) => `${pct(f.time.work)} of commits land in weekday working hours; evenings and weekends are code-free` },
  { id: 'fixer', tier: 'R', icon: '🧯', name: 'Bug Firefighter',
    test: (f) => f.msgs.n >= 10 && f.msgs.fix >= 0.3, text: (f) => `${pct(f.msgs.fix)} of commits are bug fixes` },
  { id: 'essay', tier: 'R', icon: '📜', name: 'Commit Essayist',
    test: (f) => f.msgs.n >= 10 && (f.msgs.avgLen >= 55 || f.msgs.body >= 0.3),
    text: (f) => (f.msgs.body >= 0.3 ? `${pct(f.msgs.body)} of commits come with a full body` : `Commit messages average ${Math.round(f.msgs.avgLen)} characters`) },
  { id: 'terse', tier: 'R', icon: '🤐', name: 'Minimalist',
    test: (f) => f.msgs.n >= 10 && f.msgs.avgLen <= 9, text: (f) => `Commit messages average just ${f.msgs.avgLen.toFixed(1)} characters` },
  { id: 'reviewer', tier: 'R', icon: '🧐', name: 'Code Reviewer',
    test: (f) => f.ev.reviews >= 10, text: (f) => `${f.ev.reviews} code reviews in the last 90 days` },
  { id: 'talker', tier: 'R', icon: '💬', name: 'Comment Section Regular',
    test: (f) => f.ev.n >= 20 && f.ev.commentRatio >= 0.3, text: (f) => `${f.ev.comments} comments in the last 90 days` },
  { id: 'releaser', tier: 'R', icon: '📦', name: 'Release Machine',
    test: (f) => f.ev.releases >= 5, text: (f) => `${f.ev.releases} releases in the last 90 days` },
  { id: 'stargazer', tier: 'R', icon: '💫', name: 'Star Collector',
    test: (f) => f.ev.watch >= 30 || (f.ev.n >= 20 && f.ev.watchRatio >= 0.4), text: (f) => `Starred ${f.ev.watch} projects in the last 90 days` },
  { id: 'forker', tier: 'R', icon: '🍴', name: 'Fork Hoarder',
    test: (f) => f.repo.forks >= 15 && f.repo.forkRatio >= 0.5, text: (f) => `${f.repo.forks} of your repos are forks. How many have you opened?` },
  { id: 'aidev', tier: 'R', icon: '🦾', name: 'AI Trendsetter',
    test: (f) => f.repo.flags.ai >= 2, text: (f) => `${f.repo.flags.ai} repos are about AI, LLMs or agents` },
  { id: 'dotfiles', tier: 'R', icon: '🧹', name: 'Dotfiles Decorator',
    test: (f) => f.repo.flags.dotfiles, text: () => 'You have a dotfiles repo. Configuring your setup takes longer than coding.' },
  { id: 'leetcode', tier: 'R', icon: '🧠', name: 'LeetCode Grinder',
    test: (f) => f.repo.flags.leetcode, text: () => 'You have a coding-practice repo. Interview season?' },
  { id: 'blogger', tier: 'R', icon: '🏠', name: 'Blog Theme Tweaker',
    test: (f) => f.repo.flags.blog, text: () => 'You have a blog repo. Many themes tried; how many posts written?' },
  { id: 'awesome', tier: 'R', icon: '📚', name: 'Awesome-list Curator',
    test: (f) => f.repo.flags.awesome, text: () => 'You keep an awesome list. Read much of it?' },
  { id: 'student', tier: 'R', icon: '🎓', name: 'Coursework Survivor',
    test: (f) => f.repo.flags.student, text: () => 'Your repos include homework and course projects' },
  { id: 'hello', tier: 'R', icon: '👋', name: 'Hello World Collector',
    test: (f) => f.repo.flags.hello >= 3, text: (f) => `${f.repo.flags.hello} practice repos named test, demo, learn and the like` },
  { id: 'reverter', tier: 'R', icon: '⏪', name: 'Undo Addict',
    test: (f) => f.msgs.revert >= 3, text: (f) => `Reverted ${f.msgs.revert} commits` },
  { id: 'merger', tier: 'R', icon: '🔀', name: 'Merge Master',
    test: (f) => f.msgs.total >= 15 && f.msgs.mergeRatio >= 0.35, text: (f) => `${pct(f.msgs.mergeRatio)} of commits are merges` },
  { id: 'cjk', tier: 'R', icon: '🀄', name: 'CJK Committer',
    test: (f) => f.msgs.n >= 10 && f.msgs.cjk >= 0.6, text: (f) => `${pct(f.msgs.cjk)} of commit messages are written in Chinese, Japanese or Korean` },
  { id: 'signoff', tier: 'R', icon: '✍️', name: 'Sign-off Stickler',
    test: (f) => f.msgs.n >= 10 && f.msgs.signoff >= 0.5, text: () => 'Nearly every commit carries Signed-off-by. Kernel developer energy.' },
  { id: 'aloof', tier: 'R', icon: '😎', name: 'Aloof Legend',
    test: (f) => f.prof.followers >= 200 && f.prof.following <= 5,
    text: (f) => `${fmtNum(f.prof.followers)} followers; you follow just ${f.prof.following}` },
  { id: 'social', tier: 'R', icon: '🤝', name: 'Follow-back Champion',
    test: (f) => f.prof.following >= 200 && f.prof.following >= 2 * f.prof.followers,
    text: (f) => `Following ${fmtNum(f.prof.following)} developers` },
  { id: 'pages', tier: 'R', icon: '🌐', name: 'Pages Webmaster',
    test: (f) => f.repo.pages >= 3, text: (f) => `${f.repo.pages} repos have GitHub Pages turned on` },
  { id: 'archivist', tier: 'R', icon: '🗄️', name: 'Repo Archaeologist',
    test: (f) => f.repo.own >= 10 && f.repo.staleRatio >= 0.7, text: (f) => `${pct(f.repo.staleRatio)} of repos haven’t changed in two years` },
  { id: 'dormant', tier: 'R', icon: '🪦', name: 'Gathering Dust',
    test: (f) => f.idleDays != null && f.idleDays > 365, text: (f) => `Last public activity was ${f.idleDays} days ago` },
  { id: 'newbie', tier: 'R', icon: '🐣', name: 'Fresh Spawn',
    test: (f) => f.prof.ageYears < 1, text: () => 'Joined GitHub less than a year ago' },
  { id: 'mystery', tier: 'R', icon: '🥷', name: 'Mystery Coder',
    test: (f) => f.prof.mystery, text: () => 'No name, no bio. Keeping it mysterious.' },
];

export function pickBadges(f) {
  const groups = new Set();
  const out = [];
  for (const b of BADGES) {
    let ok = false;
    try { ok = !!b.test(f); } catch { ok = false; }
    if (!ok || (b.group && groups.has(b.group))) continue;
    if (b.group) groups.add(b.group);
    out.push({ id: b.id, tier: b.tier, icon: b.icon, name: b.name, text: b.text(f) });
  }
  return out;
}

export function topLanguage(f) {
  const l = f.repo.langs[0];
  if (!l) return null;
  return { ...l, color: langColor(l.name), title: LANG_TITLES[l.name] || `${l.name} Devotee` };
}

export function langColor(name) {
  return LANG_COLORS[name] || `hsl(${hash32(name) % 360} 55% 55%)`;
}

// ---- result --------------------------------------------------------------------------

export function buildResult(f) {
  const base = { login: f.login, user: f.user, f, badges: pickBadges(f), lang: topLanguage(f) };
  if (f.repo.total === 0 && f.sample.commits === 0 && f.ev.n === 0) {
    return { ...base, kind: 'ghost', code: GHOST.code, persona: GHOST, temp: 'NULL', axes: [], id: shortId(f.login) };
  }
  const axes = Object.keys(AXES).map((k) => scoreAxis(k, f));
  const code = axes.map((a) => a.letter).join('');
  const temp = temperamentOf(code);
  return {
    ...base,
    kind: 'persona',
    code,
    persona: PERSONAS[code],
    temp,
    temperament: TEMPERAMENTS[temp],
    axes,
    partner: partnerOf(code),
    nemesis: nemesisOf(code),
    lowData: axes.filter((a) => a.low).length >= 2,
    id: shortId(f.login + code),
  };
}

// ---- compatibility ----------------------------------------------------------------------

function cosine(a, b) {
  const dot = sum(a.map((x, i) => x * b[i]));
  const na = Math.sqrt(sum(a.map((x) => x * x)));
  const nb = Math.sqrt(sum(b.map((x) => x * x)));
  return na && nb ? dot / (na * nb) : null;
}

const smoothHours = (h) => h.map((v, i) => v + 0.6 * (h[(i + 23) % 24] + h[(i + 1) % 24]) + 0.25 * (h[(i + 22) % 24] + h[(i + 2) % 24]));

// ["Rust", "Go", "Python"] -> "Rust, Go and Python"
const listJoin = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

const VERDICTS = [
  [85, 'Match made in heaven', 'Start pair programming today'],
  [70, 'Dream team', 'Build something together and ship twice as fast'],
  [55, 'Peaceful coexistence', 'Fine in meetings. Just don’t edit the same file.'],
  [40, 'Needs work', 'Agree on a code style first'],
  [0, 'Natural enemies', 'Keep to separate repos'],
];

export function compat(ra, rb) {
  const fa = ra.f;
  const fb = rb.f;
  let typeScore = 40;
  let relation = 'ghost';
  let shared = 0;
  if (ra.kind === 'persona' && rb.kind === 'persona') {
    shared = [...ra.code].filter((c, i) => c === rb.code[i]).length;
    if (ra.code === rb.code) { typeScore = 82; relation = 'same'; }
    else if (partnerOf(ra.code) === rb.code) { typeScore = 100; relation = 'partner'; }
    else if (nemesisOf(ra.code) === rb.code) { typeScore = 12; relation = 'nemesis'; }
    else { typeScore = [12, 40, 58, 72][shared]; relation = 'mixed'; }
  }

  // Most people code in the daytime, so raw cosine similarity sits near 1.
  // Rescale [0.5, 1] onto [0, 100] to make differences visible.
  const cos = cosine(smoothHours(fa.time.hours), smoothHours(fb.time.hours));
  const clockScore = cos == null ? 50 : 100 * clamp((cos - 0.5) / 0.5);

  const names = [...new Set([...fa.repo.langs, ...fb.repo.langs].map((l) => l.name))];
  const vec = (f) => names.map((n) => f.repo.langs.find((l) => l.name === n)?.share || 0);
  const lcos = names.length ? cosine(vec(fa), vec(fb)) : null;
  const langScore = lcos == null ? 50 : 100 * lcos;
  const sharedLangs = fa.repo.langs
    .filter((l) => fb.repo.langs.some((m) => m.name === l.name))
    .map((l) => l.name);

  const total = Math.round(0.4 * typeScore + 0.3 * clockScore + 0.3 * langScore);
  const [, verdict, advice] = VERDICTS.find(([min]) => total >= min);

  const lines = [];
  const pa = ra.persona;
  if (relation === 'partner') lines.push(`Best match: ${pa.partnerWhy}`);
  else if (relation === 'nemesis') lines.push(`All four letters are opposite. ${pa.nemesisWhy}`);
  else if (relation === 'same') lines.push('Same type. Reading each other’s code is like looking in a mirror.');
  else if (relation === 'mixed') {
    lines.push([
      '',
      'Only one letter in common, so this runs on mutual patience.',
      'Two letters in common: half chemistry, half complementary skills.',
      'One letter apart, like the same person in a parallel universe.',
    ][shared]);
  }

  const ha = fa.time.peakHour;
  const hb = fb.time.peakHour;
  if (ha != null && hb != null) {
    const diff = Math.min(Math.abs(ha - hb), 24 - Math.abs(ha - hb));
    if (diff <= 2) lines.push(`You’re both most active around ${hourLabel(ha)}; your schedules overlap ${Math.round(clockScore)}%.`);
    else if (diff >= 8) lines.push(`One of you codes at ${hourLabel(ha)}, the other at ${hourLabel(hb)}. When one logs off, the other logs on.`);
    else lines.push(`Your peak hours are ${diff} hours apart; your schedules overlap ${Math.round(clockScore)}%.`);
  }

  const la = fa.repo.langs[0]?.name;
  const lb = fb.repo.langs[0]?.name;
  if (sharedLangs.length) lines.push(`You both write ${listJoin(sharedLangs.slice(0, 3))}; your stacks overlap ${Math.round(langScore)}%.`);
  else if (la && lb) lines.push(`No overlap at all: one of you writes ${la}, the other ${lb}.`);

  return { total, verdict, advice, relation, typeScore, clockScore: Math.round(clockScore), langScore: Math.round(langScore), sharedLangs, lines };
}
