# 码BTI · GitHub 代码人格测试

**在线体验：[yniantongtian-oss.github.io/mabti](https://yniantongtian-oss.github.io/mabti/)**

![码BTI](assets/og.jpg)

输入 GitHub 用户名，从提交时间、commit 信息和仓库习惯里鉴定出 16 种代码人格中的一种，并生成一张能直接发朋友圈、小红书的分享卡片。

- **纯静态，没有后端**：访客的浏览器直接请求 GitHub 公开 API，在本地计算，数据不经过任何服务器。
- **国内能打开**：不依赖外部 CDN 和网络字体，只要能访问 api.github.com。
- **内容**：16 种人格、50 枚成就徽章（SSR / SR / R）、56 种语言称号、代码生物钟、技术成分、commit 口头禅、好友合盘。
- **分享卡片**：1080×1440（3:4，小红书原生比例），自带二维码，扫码直达这个人的完整报告。

## 四个维度怎么算

| 维度 | 字母 | 依据 |
| --- | --- | --- |
| 协作方式 | E 开源社交 / I 独立闭关 | 在别人仓库里的提交占比、给别人合并的 PR 数、近 90 天的 PR / Issue / Review 互动、关注者数量 |
| 技术广度 | N 探索尝鲜 / S 专注深耕 | 语言种类、每年新建仓库数、建完就停更的仓库占比、Fork 占比、Star 别人的频率、提交集中度 |
| 提交风格 | T 严谨规范 / F 随性感性 | `feat:` 这类规范前缀的占比、提交信息长度、update / fix 这类短句的占比、正文、emoji 和感叹号 |
| 作息节奏 | J 规律作息 / P 随机爆肝 | 工作日白天、深夜（22–5 点）和周末的提交占比 |

每个维度是几项信号的加权平均，再用一条 S 曲线换算成百分比。报告会列出决定结果的具体证据。权重在 `js/persona.js` 的各个 `signals*` 函数里，曲线中心在 `CALIBRATION` 里，上线后可以按真实的类型分布微调。

几个细节：

- **时区**：用的是 commit 里记录的作者时区，所以凌晨 3 点就是作者自己的凌晨 3 点。网页编辑器和 CI 产生的 `+00:00` 提交，会按作者常用的时区修正。如果大部分提交是 Cursor、Claude 这类云端 AI 代理完成的（它们的时钟常是美国时间），会改用访客浏览器的时区。报告里也可以手动切换时区，链接会带上 `?tz=8` 这样的参数。
- **冒名提交**：任何人都能伪造 commit 的作者邮箱，名人账号下常有成千上万条假提交，日期还常被设到 2099 年。码BTI 会排除未来日期和 UUID 式的垃圾信息，只保留作者自己仓库里的、自己推送的、或者通过 GitHub 网页合并的提交。
- **AI 代笔**：署名了 AI 合作者（Co-Authored-By: Claude、Copilot 等）的提交不计入提交风格的分析，但会解锁「人机合一」徽章。
- **数据来源**：GitHub 在 2025 年 10 月把动态接口里的 commit 信息删掉了，所以提交信息和时间来自 commit 搜索接口，动态接口只用来统计互动类型。

## 部署到 GitHub Pages

1. 在 GitHub 新建一个公开仓库（比如 `mabti`），把这个目录推上去：

   ```bash
   git remote add origin https://github.com/<你的用户名>/mabti.git
   git push -u origin main
   ```

2. 仓库的 Settings → Pages → Build and deployment：Source 选 **Deploy from a branch**，Branch 选 `main` 和 `/ (root)`，保存。
3. 一两分钟后打开 `https://<你的用户名>.github.io/mabti/`。
4. 编辑 `js/config.js`：`url` 填上面的网址（卡片二维码会用它），`repo` 填仓库地址（页脚会出现源代码链接，方便大家 Star）。
5. 把 `index.html` 里 `og:image` 的值改成完整网址 `https://<你的用户名>.github.io/mabti/assets/og.jpg`，链接分享到 Twitter、Telegram 时才会显示预览图。

也可以放到任何静态托管上（Cloudflare Pages、Netlify、自己的服务器），不需要构建。注意 vercel.app 域名在国内打不开。

## 本地运行

ES 模块不能用 `file://` 直接打开，需要起一个静态服务器：

```bash
python3 -m http.server 8080   # 然后打开 http://localhost:8080
```

## 测试

```bash
npm test                      # 单元测试：日期和时区、提交风格、打分、徽章、冒名提交过滤
node test/browser.mjs         # 浏览器测试（需要 Playwright）。接口由 test/fixtures.mjs 里的虚构账号模拟
node tools/make-assets.mjs    # 重新生成 assets/ 里的示例卡片和分享预览图
node tools/build-demo.mjs     # 生成不联网的预览版（内置示例数据），输出到 dist-demo/
```

## 修改

| 想改 | 位置 |
| --- | --- |
| 人格、维度、语言称号的文案 | `js/content.js` |
| 徽章的规则和文案 | `js/persona.js` 里的 `BADGES` |
| 分享卡片 | `js/card.js` |
| 网站配色和字号 | `css/style.css` 顶部的变量 |

## 限制

- GitHub 未登录接口每个 IP 每小时 60 次，搜索每分钟 10 次。测一个人大约用 3–6 次普通请求和 3 次搜索，结果在浏览器里缓存 6 小时。同一个公司或学校网络里很多人同时测，可能会被限流。页面会给出提示，也可以在页脚填一个不带任何权限的 Token。
- 只能看到公开数据。私有仓库、公司内部 GitLab 里的工作都看不到。
- commit 搜索只覆盖仓库的默认分支，只取最近 100 条。

流量大起来之后，可以加一个带 Token 和缓存的小代理（比如 Cloudflare Worker），再把 `js/github.js` 里的 `API` 换成代理地址。

## 声明

码BTI 仅供娱乐，不构成任何专业评估。灵感来自 MBTI，与 MBTI® 商标持有方及 GitHub 官方均无关。

[MIT License](LICENSE)
