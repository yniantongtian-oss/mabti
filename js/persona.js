// Scores the four axes, picks the persona and badges, and computes compatibility.

import {
  AXES, PERSONAS, GHOST, TEMPERAMENTS, LANG_TITLES, LANG_COLORS,
  temperamentOf, partnerOf, nemesisOf,
} from './content.js';
import { clamp, norm, sigmoid, sum, hash32, fmtNum, pct, hourLabel, shortId } from './util.js';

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

function signalsEI(f) {
  const s = [];
  const { collab: c, ev: e, msgs: m } = f;
  if (f.sample.commits >= 8) {
    s.push(signal(norm(c.othersRatio, 0.05, 0.6), 0.3, c.othersRatio >= 0.15
      ? `${pct(c.othersRatio)} 的提交在别人的仓库里`
      : c.othersRatio < 0.03 ? '几乎所有提交都在自己的仓库里' : `${pct(1 - c.othersRatio)} 的提交在自己的仓库里`));
  }
  if (e.n >= 10) {
    s.push(signal(norm(e.socialRatio, 0.05, 0.45), 0.25, e.social
      ? `近 90 天参与了 ${e.social} 次 PR、Issue 或 Review`
      : '近 90 天没有参与过 PR 或 Issue 讨论'));
  }
  if (c.mergedPRs != null) {
    s.push(signal(norm(Math.log10(1 + c.mergedPRs), 0, 2.3), 0.25, c.mergedPRs
      ? `给别人的项目合并过 ${fmtNum(c.mergedPRs)} 个 PR`
      : '还没有给别人的项目合并过 PR'));
  }
  s.push(signal(norm(Math.log10(1 + f.prof.followers), 1, 3.7), 0.12, `${fmtNum(f.prof.followers)} 位关注者`));
  if (m.n >= 10) {
    s.push(signal(norm(m.humanCoauthor, 0, 0.2), 0.08,
      m.humanCoauthor >= 0.05 ? `${pct(m.humanCoauthor)} 的提交有别的开发者共同署名` : null));
  }
  return s;
}

function signalsNS(f) {
  const s = [];
  const { repo: r, ev: e, collab: c } = f;
  if (r.own >= 2) {
    s.push(signal(norm(r.distinctLangs, 2, 7), 0.25, `仓库里用过 ${r.distinctLangs} 种语言`));
    s.push(signal(norm(r.perYear, 1, 8), 0.2, `平均每年新建 ${r.perYear.toFixed(1)} 个仓库`));
  }
  if (r.oldCount >= 3) {
    s.push(signal(norm(r.shortLivedRatio, 0.1, 0.5), 0.2,
      `${pct(r.shortLivedRatio)} 的仓库建好后没几天就停更了`));
  }
  if (r.total >= 5) s.push(signal(norm(r.forkRatio, 0.1, 0.6), 0.1, `${r.forks} 个仓库是 Fork 来的`));
  if (e.n >= 10) s.push(signal(norm(e.watchRatio, 0.05, 0.4), 0.1, `近 90 天 Star 了 ${e.watch} 个项目`));
  if (f.sample.commits >= 8) {
    s.push(signal(norm(1 - c.topShare, 0.2, 0.75), 0.15, c.topShare >= 0.5
      ? `${pct(c.topShare)} 的提交都在 ${c.topRepo}`
      : `最近的提交分散在 ${c.distinctRepos} 个仓库`));
  }
  return s;
}

function signalsTF(f) {
  const s = [];
  const { msgs: m, repo: r } = f;
  if (m.n >= 5) {
    const loud = m.emoji + m.exclaim * 0.5 + m.emotional;
    s.push(signal(norm(m.conventional, 0.05, 0.6), 0.25, m.conventional < 0.05
      ? '几乎不用 feat: / fix: 这类规范前缀'
      : `${pct(m.conventional)} 的提交信息用了 feat: / fix: 这类规范前缀`));
    s.push(signal(norm(m.avgLen, 12, 45), 0.2, `提交信息平均 ${Math.round(m.avgLen)} 个字符`));
    s.push(signal(1 - norm(m.lazy, 0.05, 0.5), 0.25, m.lazy < 0.05
      ? '几乎没有 update、fix 这类敷衍的提交信息'
      : `${pct(m.lazy)} 的提交信息是 update、fix 这类短句`));
    s.push(signal(norm(m.body, 0.02, 0.35), 0.1, m.body >= 0.1 ? `${pct(m.body)} 的提交写了详细正文` : null));
    s.push(signal(1 - norm(loud, 0.02, 0.25), 0.1, loud >= 0.08 ? `${pct(Math.min(1, loud))} 的提交带 emoji、感叹号或情绪词` : null));
  }
  if (r.own >= 3) {
    s.push(signal(norm(r.descRatio, 0.3, 0.9), m.n >= 5 ? 0.1 : 0.5, `${pct(r.descRatio)} 的仓库写了简介`));
    if (m.n < 5) s.push(signal(norm(r.licenseRatio, 0.1, 0.7), 0.3, `${pct(r.licenseRatio)} 的仓库声明了开源协议`));
  }
  return s;
}

function signalsJP(f) {
  const t = f.time;
  if (t.n < 6) return [];
  return [
    signal(norm(t.work, 0.25, 0.75), 0.45, t.work < 0.1
      ? '工作日白天几乎不写代码'
      : `${pct(t.work)} 的提交在工作日白天（9–19 点）`),
    signal(1 - norm(t.lateNight, 0.08, 0.4), 0.35, t.lateNight < 0.03
      ? '晚上 10 点以后几乎不提交代码'
      : `${pct(t.lateNight)} 的提交在晚上 10 点到凌晨 5 点`),
    signal(1 - norm(t.weekend, 0.12, 0.4), 0.2, t.weekend < 0.03
      ? '周末几乎不碰代码'
      : `${pct(t.weekend)} 的提交在周末`),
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

const latestLine = (f) => {
  const l = f.time.latest;
  return l && l.hour < 5 ? `，最晚一次在 ${String(l.hour).padStart(2, '0')}:${String(l.minute).padStart(2, '0')}` : '';
};

// Ordered by tier, then by how fun they are. Within a group only the first match is kept.
export const BADGES = [
  { id: 'star10k', group: 'stars', tier: 'SSR', icon: '🌟', name: '万星大佬',
    test: (f) => f.repo.stars >= 10000, text: (f) => `自己的仓库一共收获了 ${fmtNum(f.repo.stars)} 个 Star` },
  { id: 'followers10k', group: 'fame', tier: 'SSR', icon: '👑', name: '顶流开发者',
    test: (f) => f.prof.followers >= 10000, text: (f) => `${fmtNum(f.prof.followers)} 人关注了你` },
  { id: 'founder', tier: 'SSR', icon: '🦖', name: 'GitHub 元老',
    test: (f) => f.prof.createdYear <= 2009, text: (f) => `${f.prof.createdYear} 年就注册了 GitHub，比很多同事的工龄还长` },
  { id: 'vampire', group: 'night', tier: 'SSR', icon: '🧛', name: '吸血鬼作息',
    test: (f) => f.time.n >= 20 && f.time.peakHour >= 1 && f.time.peakHour <= 4 && f.time.deepNight >= 0.25,
    text: (f) => `最活跃的时间是凌晨 ${f.time.peakHour} 点，${pct(f.time.deepNight)} 的提交发生在 0–5 点` },

  { id: 'star1k', group: 'stars', tier: 'SR', icon: '⭐', name: '千星作者',
    test: (f) => f.repo.stars >= 1000, text: (f) => `自己的仓库一共收获了 ${fmtNum(f.repo.stars)} 个 Star` },
  { id: 'night', group: 'night', tier: 'SR', icon: '🌙', name: '凌晨三点战士',
    test: (f) => f.time.n >= 15 && f.time.deepNight >= 0.15,
    text: (f) => `${pct(f.time.deepNight)} 的提交发生在凌晨 0–5 点${latestLine(f)}` },
  { id: 'ai', tier: 'SR', icon: '🤖', name: '人机合一',
    test: (f) => f.msgs.total >= 10 && f.msgs.ai >= 0.2,
    text: (f) => `${pct(f.msgs.ai)} 的提交署名了 AI 合作者。你负责按回车，AI 负责写代码` },
  { id: 'early', tier: 'SR', icon: '🐓', name: '闻鸡起码',
    test: (f) => f.time.n >= 15 && f.time.early >= 0.12,
    text: (f) => `${pct(f.time.early)} 的提交在早上 5–8 点，别人还在睡觉` },
  { id: 'pits', tier: 'SR', icon: '🕳️', name: '开坑不填',
    test: (f) => f.repo.oldCount >= 6 && f.repo.shortLivedRatio >= 0.45,
    text: (f) => `${pct(f.repo.shortLivedRatio)} 的仓库建好后没几天就停更了` },
  { id: 'upload', tier: 'SR', icon: '📤', name: '网页上传党',
    test: (f) => f.msgs.upload >= 3, text: (f) => `${f.msgs.upload} 次提交叫 "Add files via upload"，把 GitHub 当网盘用` },
  { id: 'typo', tier: 'SR', icon: '✏️', name: 'Typo 终结者',
    test: (f) => f.msgs.typo >= 3, text: (f) => `修过 ${f.msgs.typo} 次错别字，手速比脑子快` },
  { id: 'conventional', tier: 'SR', icon: '📏', name: '规范强迫症',
    test: (f) => f.msgs.n >= 15 && f.msgs.conventional >= 0.6,
    text: (f) => `${pct(f.msgs.conventional)} 的提交都是 feat: / fix: 格式` },
  { id: 'emoji', tier: 'SR', icon: '🎨', name: 'Emoji 艺术家',
    test: (f) => f.msgs.n >= 10 && f.msgs.emoji >= 0.25, text: (f) => `${pct(f.msgs.emoji)} 的提交信息带 emoji` },
  { id: 'burst', tier: 'SR', icon: '⚡', name: '单日爆肝',
    test: (f) => f.time.source === 'commits' && (f.time.maxDay?.count || 0) >= 25,
    text: (f) => `${f.time.maxDay.day} 这一天提交了 ${f.time.maxDay.count} 次` },
  { id: 'streak', tier: 'SR', icon: '🔥', name: '连续打卡',
    test: (f) => f.time.source === 'commits' && f.time.streak >= 14, text: (f) => `连续 ${f.time.streak} 天都有提交` },
  { id: 'oss', tier: 'SR', icon: '🎁', name: '开源贡献者',
    test: (f) => (f.collab.mergedPRs || 0) >= 20, text: (f) => `给别人的项目合并过 ${fmtNum(f.collab.mergedPRs)} 个 PR` },
  { id: 'polyglot', tier: 'SR', icon: '🧪', name: '语言收藏家',
    test: (f) => f.repo.distinctLangs >= 8, text: (f) => `仓库里出现过 ${f.repo.distinctLangs} 种语言` },
  { id: 'popular', group: 'fame', tier: 'SR', icon: '👥', name: '人气开发者',
    test: (f) => f.prof.followers >= 1000, text: (f) => `${fmtNum(f.prof.followers)} 人关注了你` },
  { id: 'veteran', tier: 'SR', icon: '🦕', name: '十年老码农',
    test: (f) => f.prof.ageYears >= 10 && f.prof.createdYear > 2009,
    text: (f) => `码龄 ${Math.floor(f.prof.ageYears)} 年，GitHub 改版你都见过好几次` },

  { id: 'star100', group: 'stars', tier: 'R', icon: '✨', name: '百星作者',
    test: (f) => f.repo.stars >= 100, text: (f) => `自己的仓库一共收获了 ${fmtNum(f.repo.stars)} 个 Star` },
  { id: 'echo', tier: 'R', icon: '🔁', name: 'Update 复读机',
    test: (f) => f.msgs.lazy >= 0.3 && (f.msgs.lazyTop[0]?.count || 0) >= 5,
    text: (f) => `提交信息写过 ${f.msgs.lazyTop[0].count} 次「${f.msgs.lazyTop[0].word}」` },
  { id: 'emotional', tier: 'R', icon: '🫠', name: '情绪外露',
    test: (f) => f.msgs.emotionalCount >= 3 && f.msgs.emotionTop.length > 0,
    text: (f) => `提交记录里出现了 ${f.msgs.emotionTop[0].count} 次「${f.msgs.emotionTop[0].word}」` },
  { id: 'weekend', tier: 'R', icon: '🗓️', name: '周末无休',
    test: (f) => f.time.n >= 15 && f.time.weekend >= 0.35, text: (f) => `${pct(f.time.weekend)} 的提交发生在周末` },
  { id: 'ninefive', tier: 'R', icon: '🕘', name: '准点下班',
    test: (f) => f.time.n >= 20 && f.time.work >= 0.85 && f.time.lateNight < 0.03 && f.time.weekend < 0.05,
    text: (f) => `${pct(f.time.work)} 的提交在工作日白天，晚上和周末从不碰代码` },
  { id: 'fixer', tier: 'R', icon: '🧯', name: 'Bug 消防员',
    test: (f) => f.msgs.n >= 10 && f.msgs.fix >= 0.3, text: (f) => `${pct(f.msgs.fix)} 的提交都在修 bug` },
  { id: 'essay', tier: 'R', icon: '📜', name: 'Commit 散文家',
    test: (f) => f.msgs.n >= 10 && (f.msgs.avgLen >= 55 || f.msgs.body >= 0.3),
    text: (f) => (f.msgs.body >= 0.3 ? `${pct(f.msgs.body)} 的提交都写了正文` : `提交信息平均 ${Math.round(f.msgs.avgLen)} 个字符`) },
  { id: 'terse', tier: 'R', icon: '🤐', name: '惜字如金',
    test: (f) => f.msgs.n >= 10 && f.msgs.avgLen <= 9, text: (f) => `提交信息平均只有 ${f.msgs.avgLen.toFixed(1)} 个字符` },
  { id: 'reviewer', tier: 'R', icon: '🧐', name: 'Review 判官',
    test: (f) => f.ev.reviews >= 10, text: (f) => `近 90 天做了 ${f.ev.reviews} 次 Code Review` },
  { id: 'talker', tier: 'R', icon: '💬', name: '评论区常驻',
    test: (f) => f.ev.n >= 20 && f.ev.commentRatio >= 0.3, text: (f) => `近 90 天发了 ${f.ev.comments} 条评论` },
  { id: 'releaser', tier: 'R', icon: '📦', name: '发版狂魔',
    test: (f) => f.ev.releases >= 5, text: (f) => `近 90 天发布了 ${f.ev.releases} 个版本` },
  { id: 'stargazer', tier: 'R', icon: '💫', name: 'Star 收藏家',
    test: (f) => f.ev.watch >= 30 || (f.ev.n >= 20 && f.ev.watchRatio >= 0.4), text: (f) => `近 90 天 Star 了 ${f.ev.watch} 个项目` },
  { id: 'forker', tier: 'R', icon: '🍴', name: 'Fork 收藏家',
    test: (f) => f.repo.forks >= 15 && f.repo.forkRatio >= 0.5, text: (f) => `${f.repo.forks} 个仓库是 Fork 来的，打开过几个？` },
  { id: 'aidev', tier: 'R', icon: '🦾', name: 'AI 弄潮儿',
    test: (f) => f.repo.flags.ai >= 2, text: (f) => `${f.repo.flags.ai} 个仓库和 AI、大模型或 Agent 有关` },
  { id: 'dotfiles', tier: 'R', icon: '🧹', name: '环境装修工',
    test: (f) => f.repo.flags.dotfiles, text: () => '有一个 dotfiles 仓库，配置环境的时间比写代码还长' },
  { id: 'leetcode', tier: 'R', icon: '🧠', name: '刷题选手',
    test: (f) => f.repo.flags.leetcode, text: () => '有一个刷题仓库，在准备面试吗？' },
  { id: 'blogger', tier: 'R', icon: '🏠', name: '博客装修工',
    test: (f) => f.repo.flags.blog, text: () => '有个人博客仓库，主题换了好几次，文章写了几篇？' },
  { id: 'awesome', tier: 'R', icon: '📚', name: 'Awesome 收藏家',
    test: (f) => f.repo.flags.awesome, text: () => '收藏了 awesome 系列清单，看完的不多' },
  { id: 'student', tier: 'R', icon: '🎓', name: '课设战士',
    test: (f) => f.repo.flags.student, text: () => '仓库里有作业和课程设计' },
  { id: 'hello', tier: 'R', icon: '👋', name: 'Hello World 收藏家',
    test: (f) => f.repo.flags.hello >= 3, text: (f) => `有 ${f.repo.flags.hello} 个 test、demo、learn 之类的练手仓库` },
  { id: 'reverter', tier: 'R', icon: '⏪', name: '后悔药常备',
    test: (f) => f.msgs.revert >= 3, text: (f) => `撤销过 ${f.msgs.revert} 次提交` },
  { id: 'merger', tier: 'R', icon: '🔀', name: 'Merge 达人',
    test: (f) => f.msgs.total >= 15 && f.msgs.mergeRatio >= 0.35, text: (f) => `${pct(f.msgs.mergeRatio)} 的提交是 Merge` },
  { id: 'cjk', tier: 'R', icon: '🀄', name: '母语编程',
    test: (f) => f.msgs.n >= 10 && f.msgs.cjk >= 0.6, text: (f) => `${pct(f.msgs.cjk)} 的提交信息用中文写` },
  { id: 'signoff', tier: 'R', icon: '✍️', name: '签名控',
    test: (f) => f.msgs.n >= 10 && f.msgs.signoff >= 0.5, text: () => '提交几乎都带 Signed-off-by，内核开发者既视感' },
  { id: 'aloof', tier: 'R', icon: '😎', name: '高冷大佬',
    test: (f) => f.prof.followers >= 200 && f.prof.following <= 5,
    text: (f) => `${fmtNum(f.prof.followers)} 人关注你，你只关注了 ${f.prof.following} 人` },
  { id: 'social', tier: 'R', icon: '🤝', name: '互关达人',
    test: (f) => f.prof.following >= 200 && f.prof.following >= 2 * f.prof.followers,
    text: (f) => `关注了 ${fmtNum(f.prof.following)} 位开发者` },
  { id: 'pages', tier: 'R', icon: '🌐', name: 'Pages 站长',
    test: (f) => f.repo.pages >= 3, text: (f) => `${f.repo.pages} 个仓库开了 GitHub Pages` },
  { id: 'archivist', tier: 'R', icon: '🗄️', name: '仓库考古学家',
    test: (f) => f.repo.own >= 10 && f.repo.staleRatio >= 0.7, text: (f) => `${pct(f.repo.staleRatio)} 的仓库两年没更新了` },
  { id: 'dormant', tier: 'R', icon: '🪦', name: '账号长草',
    test: (f) => f.idleDays != null && f.idleDays > 365, text: (f) => `上次公开活动是 ${f.idleDays} 天前` },
  { id: 'newbie', tier: 'R', icon: '🐣', name: '新手村村民',
    test: (f) => f.prof.ageYears < 1, text: () => '注册 GitHub 还不到一年' },
  { id: 'mystery', tier: 'R', icon: '🥷', name: '神秘人',
    test: (f) => f.prof.mystery, text: () => '没有名字，没有简介，深藏不露' },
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
  return { ...l, color: langColor(l.name), title: LANG_TITLES[l.name] || `${l.name} 信徒` };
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

const VERDICTS = [
  [85, '天作之合', '建议直接结对编程'],
  [70, '神仙搭档', '一起做项目，效率翻倍'],
  [55, '相安无事', '可以一起开会，别一起改同一个文件'],
  [40, '需要磨合', '建议先统一代码风格'],
  [0, '互为天敌', '建议分仓库开发'],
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
  if (relation === 'partner') lines.push(`天选搭档：${pa.partnerWhy}`);
  else if (relation === 'nemesis') lines.push(`四个字母全部相反：${pa.nemesisWhy}`);
  else if (relation === 'same') lines.push('同一种人格，看对方的代码像在照镜子。');
  else if (relation === 'mixed') {
    lines.push([
      '',
      '码BTI 只有一个字母相同，相处全靠互相包容。',
      '码BTI 有两个字母相同，一半默契，一半互补。',
      '码BTI 只差一个字母，像是平行宇宙里的同一个人。',
    ][shared]);
  }

  const ha = fa.time.peakHour;
  const hb = fb.time.peakHour;
  if (ha != null && hb != null) {
    const diff = Math.min(Math.abs(ha - hb), 24 - Math.abs(ha - hb));
    if (diff <= 2) lines.push(`你们都在${hourLabel(ha)}前后最活跃，生物钟重合度 ${Math.round(clockScore)}%。`);
    else if (diff >= 8) lines.push(`一个在${hourLabel(ha)}写代码，一个在${hourLabel(hb)}写代码。一个下线了，另一个刚上线。`);
    else lines.push(`最活跃的时间相差 ${diff} 小时，生物钟重合度 ${Math.round(clockScore)}%。`);
  }

  const la = fa.repo.langs[0]?.name;
  const lb = fb.repo.langs[0]?.name;
  if (sharedLangs.length) lines.push(`都写 ${sharedLangs.slice(0, 3).join('、')}，技术栈重合度 ${Math.round(langScore)}%。`);
  else if (la && lb) lines.push(`技术栈毫无交集：一个写 ${la}，一个写 ${lb}。`);

  return { total, verdict, advice, relation, typeScore, clockScore: Math.round(clockScore), langScore: Math.round(langScore), sharedLangs, lines };
}
