// All the copy lives here, so it can be edited without touching the logic.

export const AXES = {
  EI: { title: '协作方式', first: 'E', second: 'I', firstName: '开源社交', secondName: '独立闭关',
    hint: '在别人仓库里的提交、合并的 PR、Review 和讨论' },
  NS: { title: '技术广度', first: 'N', second: 'S', firstName: '探索尝鲜', secondName: '专注深耕',
    hint: '用过的语言、新建仓库的速度、建完就没再动过的仓库' },
  TF: { title: '提交风格', first: 'T', second: 'F', firstName: '严谨规范', secondName: '随性感性',
    hint: 'commit 信息是 feat: 这样的规范格式，还是 update、改改' },
  JP: { title: '作息节奏', first: 'J', second: 'P', firstName: '规律作息', secondName: '随机爆肝',
    hint: '工作日白天、深夜和周末的提交占比' },
};

export const TEMPERAMENTS = {
  NT: { name: '极客派', en: 'Geeks', blurb: '爱探索，也讲规范。技术是你的乐园。' },
  NF: { name: '灵感派', en: 'Dreamers', blurb: '爱探索，凭感觉。代码是你表达自己的方式。' },
  SJ: { name: '工匠派', en: 'Crafters', blurb: '专注一处，作息规律。稳定是你的超能力。' },
  SP: { name: '游侠派', en: 'Rangers', blurb: '专注一处，随时开工。灵活是你的生存之道。' },
};

export const temperamentOf = (code) =>
  code[1] === 'N' ? `N${code[2]}` : `S${code[3]}`;

// Best match flips E/I and J/P. Nemesis is the opposite on all four letters.
const flip = { E: 'I', I: 'E', N: 'S', S: 'N', T: 'F', F: 'T', J: 'P', P: 'J' };
export const partnerOf = (code) => flip[code[0]] + code[1] + code[2] + flip[code[3]];
export const nemesisOf = (code) => [...code].map((c) => flip[c]).join('');

export const PERSONAS = {
  INTJ: {
    name: '闭关架构师', en: 'The Lone Architect',
    tagline: '一个人，一块白板，一整套系统。',
    desc: '你习惯先想清楚再动手。仓库不多，但每个都有完整的目录结构和像样的 README；commit 信息规范，提交时间规律得像定时任务。你对新技术保持好奇，最后只会选你论证过的那一个。',
    quote: '这个设计从一开始就错了。',
    power: '从零设计一整套系统',
    weakness: '觉得队友写的都是技术债',
    partnerWhy: 'TA 负责挑战你的设计，你负责把 TA 的想法落地。',
    nemesisWhy: 'TA 的 README 里有 12 个动图，你的 README 里有 12 张架构图。',
  },
  INTP: {
    name: '深夜造轮子学家', en: 'The Wheel Reinventor',
    tagline: '现成的库？不如我自己写一个。',
    desc: '什么都想亲手实现一遍：解析器、玩具编译器、第四个 TODO App。你的提交信息写得很认真，作息却很随缘，白天像在摸鱼，凌晨两点灵感上线。仓库里语言五花八门，每个轮子都停在 v0.1。',
    quote: '现有的库都不够优雅，我自己写一个。',
    power: '三天学会一门新语言',
    weakness: '项目永远停在 v0.1',
    partnerWhy: '你负责造轮子，TA 负责把轮子装到车上。',
    nemesisWhy: 'TA 只想把需求做完准时下班，你想先把框架重写一遍。',
  },
  ENTJ: {
    name: '开源指挥官', en: 'The Maintainer-in-Chief',
    tagline: '别人在写代码，你在规划生态。',
    desc: '你在别人的仓库里和在自己的仓库里一样活跃：提 PR、做 Review、定 Roadmap。commit 规范，作息稳定，连发版都有固定节奏。在你眼里，没有测试的 PR 等于没写。',
    quote: '这个 PR 先补测试再说。',
    power: '把一盘散沙带成社区',
    weakness: '新人看到你的 Review 意见就不敢再提 PR',
    partnerWhy: 'TA 造出最酷的轮子，你让全世界都用上它。',
    nemesisWhy: 'TA 说"能跑就行"，你问"测试呢"。',
  },
  ENTP: {
    name: 'Issue 辩论家', en: 'The Issue Debater',
    tagline: '我有个更好的想法……',
    desc: '哪个仓库你都想去提个 PR，哪个 issue 你都要讨论两句。你会的框架超过十个，commit 写得条理清楚，作息却毫无规律，深夜还在评论区和维护者讨论 API 设计哲学。',
    quote: '我有个更好的想法。',
    power: '一眼看出别人代码里的问题',
    weakness: '自己仓库的 README 还写着 TODO',
    partnerWhy: '你提出一百个想法，TA 挑出能落地的那一个。',
    nemesisWhy: 'TA 只想让系统稳定运行，你又提了一个重构方案。',
  },
  INFJ: {
    name: '独立开发梦想家', en: 'The Indie Dreamer',
    tagline: '这次真的要上线了。',
    desc: '你作息规律、热爱生活，每个周末都在推进自己的小产品。会的东西很多，换过好几套技术栈，commit 信息却全凭心情："update"、"改改"、"今天也要加油"。你相信它总有一天会改变世界，至少会改变你自己。',
    quote: '这次是真的要上线了。',
    power: '坚持做自己喜欢的东西',
    weakness: '用户数 = 自己 + 家人',
    partnerWhy: 'TA 帮你把产品分享给全世界，你帮 TA 把热情变成能用的东西。',
    nemesisWhy: 'TA 的口头禅是"先上线再说"，你还在打磨第三版 Logo。',
  },
  INFP: {
    name: '灵感型开坑大师', en: 'The Pit Digger',
    tagline: '这个想法太酷了，先建个仓库。',
    desc: '凌晨三点灵感涌现，立刻新建仓库，第二天醒来就忘了。你的主页像一座未完成作品博物馆：五种语言、二十个仓库，很多只有一次 initial commit。commit 信息随心所欲，但每个坑都曾经是一个梦想。',
    quote: '这个想法太酷了，先建个仓库。',
    power: '点子比 bug 还多',
    weakness: 'README 比代码还长',
    partnerWhy: '你负责挖坑，TA 负责拉人来填。',
    nemesisWhy: 'TA 想给每个仓库补上 CI，你已经开了下一个坑。',
  },
  ENFJ: {
    name: '开源布道师', en: 'The Evangelist',
    tagline: '欢迎 PR，有问题随时问～',
    desc: '你热心回复每一个 issue，耐心教新人提第一个 PR，README 里写满了"欢迎贡献"。作息规律，commit 风格轻松随意。你写的代码不一定最多，但大家愿意因为你留下来一起写。',
    quote: '欢迎 PR！有问题随时问～',
    power: '把路人变成贡献者',
    weakness: '回 issue 回到忘了写代码',
    partnerWhy: 'TA 挖的坑，总能被你拉来的人填上。',
    nemesisWhy: '你写了三段热情的回复，TA 回了一个 👍。',
  },
  ENFP: {
    name: '开源气氛组', en: 'The Hype Engine',
    tagline: '这个也太酷了吧！先 Star 了！',
    desc: '新框架发布，第一个 Star 来自你；Fork 了两百个仓库，给全世界提过 issue。你什么都想试，什么时间都在线，commit 信息里全是感叹号。热情是你最大的生产力，三分钟热度是你唯一的 bug。',
    quote: '这个也太酷了吧！',
    power: '永远知道最新最火的项目',
    weakness: 'Fork 的仓库从来没打开过',
    partnerWhy: '你带来灵感和热闹，TA 把它做成真正的产品。',
    nemesisWhy: 'TA 看到你的 commit 信息"终于好了！！！"，血压直接拉满。',
  },
  ISTJ: {
    name: '人形 Linter', en: 'The Human Linter',
    tagline: '先把 lint 跑过再说。',
    desc: '你的 commit 遵循规范，提交时间集中在工作日白天，一个项目能认真维护很多年。你不追新框架，只把手上的东西做到零 warning。你的代码和你的作息一样规律。',
    quote: '先把 lint 跑过再说。',
    power: '代码零 warning',
    weakness: '看到别人的 commit 只写了 "fix" 就血压升高',
    partnerWhy: 'TA 冲在一线救火，你守住质量底线。',
    nemesisWhy: 'TA 一天开三个新坑，你一个坑维护五年。',
  },
  ISFJ: {
    name: '沉默守护者', en: 'The Silent Guardian',
    tagline: '我顺手修了一下。',
    desc: '你默默维护着一个大家都在用、却没人知道是谁写的项目。不争不抢，按时修 bug，作息规律，commit 信息写得很随意，但线上从不出事。你是开源世界里最被低估的那种人。',
    quote: '我顺手修了一下。',
    power: '稳，非常稳',
    weakness: '你的付出总被当成理所当然',
    partnerWhy: 'TA 负责热闹地宣传，你负责安静地兜底。',
    nemesisWhy: '你刚把系统调稳，TA 又提了一个重构 PR。',
  },
  ESTJ: {
    name: 'Code Review 判官', en: 'The Review Judge',
    tagline: 'Request changes.',
    desc: '你的 Review 意见比别人的代码还长。规范、流程、测试覆盖率，一样都不能少。你在团队仓库里极其活跃，作息规律，commit 信息无可挑剔。大家最怕你，也最离不开你。',
    quote: 'Request changes.',
    power: '一眼发现漏掉的边界条件',
    weakness: '周五下午也会 Request changes',
    partnerWhy: 'TA 话少活好，是唯一能一次通过你 Review 的人。',
    nemesisWhy: 'TA 的 PR 没有测试、没有描述，标题叫"改了点东西"。',
  },
  ESFJ: {
    name: '团队粘合剂', en: 'The Team Glue',
    tagline: '我来帮你看看～',
    desc: '哪里需要你，你就出现在哪里：回 issue、合 PR、帮同事 debug、组织周会。作息规律，commit 信息随意，但团队离了你就转不起来。你自己的仓库已经三个月没动了。',
    quote: '我来帮你看看～',
    power: '让整个项目保持运转',
    weakness: '帮别人修 bug，自己的需求延期',
    partnerWhy: '你给 TA 的灵感兜底，TA 给你的团队带来惊喜。',
    nemesisWhy: '你只想按时交付，TA 想先重写框架。',
  },
  ISTP: {
    name: '深夜 Bug 狙击手', en: 'The Bug Sniper',
    tagline: '……已修复。',
    desc: '话少活好。凌晨两点，你一个人定位了困扰团队三天的 bug，提交一行修复，commit 信息写得清清楚楚，然后去睡觉。你专精少数几门语言，不爱社交，作息随缘，出手必中。',
    quote: '……已修复。',
    power: '断点一打，问题无处可逃',
    weakness: '从不解释自己是怎么修好的',
    partnerWhy: '你的 PR 是唯一能一次通过 TA Review 的。',
    nemesisWhy: 'TA 发来三段热情的感谢，你只回了一个 👍。',
  },
  ISFP: {
    name: 'Vibe Coding 艺术家', en: 'The Vibe Coder',
    tagline: '能跑就别动它。',
    desc: '代码靠感觉，commit 全叫 "update"，能跑就行。灵感来了通宵写，没灵感就消失一个月。你守着自己喜欢的那一两门语言独自创作，不问规范。你写的不是代码，是心情。',
    quote: '能跑就别动它。',
    power: '截止日期前一晚火力全开',
    weakness: '一个月后看不懂自己写的代码',
    partnerWhy: 'TA 帮你收拾残局，你给 TA 带来惊喜。',
    nemesisWhy: 'TA 让你补测试、补文档、重写 commit 信息。',
  },
  ESTP: {
    name: '线上救火队长', en: 'The Firefighter',
    tagline: '先上线，有问题再说。',
    desc: '哪里有线上事故，哪里就有你。凌晨 hotfix、周末发版、到处给别人的仓库提修复，又快又准还刺激。commit 信息倒是写得很专业：hotfix: 修复生产环境崩溃。',
    quote: '先上线，有问题再说。',
    power: '在生产环境 debug 手不抖',
    weakness: 'git push --force 用得太顺手',
    partnerWhy: '你冲锋陷阵，TA 帮你把住质量关。',
    nemesisWhy: '你要今晚上线，TA 还在打磨交互细节。',
  },
  ESFP: {
    name: '开源显眼包', en: 'The Show-off',
    tagline: '看我新做的这个！',
    desc: 'README 有动图，commit 带 emoji，个人主页挂着 3D 贡献墙。你在哪个仓库，哪个仓库就热闹。你专注在自己擅长的领域，社交满分，作息随性。快乐编程，快乐 push。',
    quote: '看我新做的这个！',
    power: '把普通项目包装成爆款',
    weakness: '写 README 的时间比写代码还长',
    partnerWhy: '你负责热闹，TA 负责兜底。',
    nemesisWhy: '你的 README 里有 12 个动图，TA 的 README 里有 12 张架构图。',
  },
};

// Shown for accounts with no public footprint at all.
export const GHOST = {
  code: 'NULL',
  name: '赛博幽灵', en: 'The Ghost',
  tagline: '来过，但没有留下痕迹。',
  desc: '没有公开仓库，没有公开提交，也没有公开动态。你可能把代码都放在了私有仓库，也可能只是来 GitHub 下载软件的。总之，你的代码人格是一个空指针。',
  quote: 'git status: nothing to commit, working tree clean',
};

export const ORG = {
  code: 'ORG',
  name: '这是一个组织账号',
  desc: '组织没有人格，只有 KPI。换一个个人账号试试吧。',
};

// Nicknames by main language. Anything missing falls back to "<lang> 信徒".
export const LANG_TITLES = {
  JavaScript: '回调地狱幸存者', TypeScript: '类型体操运动员', Python: '调包侠', Java: 'CRUD 大师',
  Go: 'if err != nil 复读机', Rust: '借用检查器搏击手', 'C++': '段错误收藏家', C: '指针驯兽师',
  'C#': '.NET 工匠', PHP: '世界上最好的语言传人', Ruby: 'Rails 浪漫派', Swift: '果园工人',
  Kotlin: '安卓搬砖人', 'Objective-C': '方括号遗老', Dart: 'Flutter 跨端人', Shell: '命令行魔法师',
  HTML: '切图仔', CSS: '居中大师', SCSS: '样式表工匠', Less: '样式表工匠', Vue: '尤大的信徒',
  Svelte: '无虚拟 DOM 主义者', 'Jupyter Notebook': '炼丹师', R: '统计学信徒', MATLAB: '科研民工',
  Lua: '游戏脚本手艺人', 'Vim Script': '编辑器装修工', 'Emacs Lisp': 'Emacs 修行者', Haskell: '范畴论受害者',
  Scala: '隐式转换大师', Elixir: '并发魔法师', Clojure: '括号收藏家', Zig: '底层新浪潮', Solidity: '链上搬砖人',
  Dockerfile: '容器装箱工', HCL: '云上包工头', Nix: '可复现原教旨主义者', TeX: '论文排版师',
  Assembly: '硬核到底的人', Verilog: '芯片民工', SystemVerilog: '芯片民工', VHDL: '芯片民工',
  Perl: '正则表达式巫师', Julia: '科学计算新贵', PowerShell: 'Windows 运维侠', Makefile: '构建系统考古学家',
  Batchfile: '.bat 老炮', Fortran: '超算遗老', Erlang: '电信级稳定', OCaml: '函数式实用派', 'F#': '.NET 函数式信徒',
  Groovy: 'Gradle 调参师', Cuda: 'GPU 驯服者', Mojo: '赶时髦的炼丹师', Astro: '内容站玩家', MDX: '内容站玩家',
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
