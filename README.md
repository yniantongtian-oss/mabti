# CodeBTI

**Live: [yniantongtian-oss.github.io/mabti](https://yniantongtian-oss.github.io/mabti/)**

![CodeBTI](assets/og.jpg)

Enter a GitHub username and CodeBTI works out your code personality from your public commit history: one of 16 types, plus badges, a coding-hours chart and a share card you can post.

- **Static, no backend.** The visitor's browser calls the public GitHub API directly and does all the analysis locally. No data passes through a server.
- **No external dependencies.** No CDN, no web fonts, no build step. It only needs to reach api.github.com.
- **What you get.** 16 personalities, 50 badges in three tiers, 56 nicknames for your main language, a coding-hours chart, your commit vocabulary and a compatibility check with a friend.
- **Share card.** A 1080×1440 image with a QR code that opens the full report.

## How the four axes work

| Axis | Letters | Based on |
| --- | --- | --- |
| Collaboration | E Social / I Solo | Share of commits in other people's repos, PRs merged into other projects, PR / issue / review activity in the last 90 days, follower count |
| Breadth | N Explorer / S Specialist | Number of languages, new repos per year, repos abandoned soon after creation, share of forks, how often you star projects, how concentrated your commits are |
| Commit style | T Structured / F Freestyle | Share of `feat:`-style prefixes, message length, share of one-word messages like "update" or "fix", commit bodies, emoji and exclamation marks |
| Schedule | J Steady / P Spontaneous | Share of commits on weekday daytime, late at night (10 p.m. to 5 a.m.) and at weekends |

Each axis is a weighted average of a few signals, mapped to a percentage with a logistic curve. The report lists the evidence behind each result. The weights live in the `signals*` functions in `js/persona.js`, and the curve centres in `CALIBRATION`, so they can be tuned once real traffic shows the type distribution.

Some details:

- **Time zones.** Commit times use the time zone recorded in each commit, so 3 a.m. means 3 a.m. for the author. Commits made in GitHub's web editor or by CI carry `+00:00` and are shifted to the author's usual zone. When most commits come from cloud AI agents such as Cursor or Claude, whose clocks often run on US time, the visitor's browser time zone is used instead. The report also has a time zone switch, and links keep the choice as `?tz=8`.
- **Forged commits.** Anyone can forge a commit's author email, and famous accounts collect huge numbers of fake commits, often dated 2099. CodeBTI drops future dates and junk messages, and keeps only commits in the person's own repos, commits they pushed themselves, and commits merged through GitHub's web interface.
- **AI co-authors.** Commits that credit an AI co-author (Claude, Copilot, Cursor and others) are left out of the commit style analysis, and unlock the "Human-AI Pair" badge.
- **Data sources.** GitHub removed commit messages from the Events API in October 2025, so commit messages and times come from the commit search API. Events are only used to count activity types.
- **Commits in Chinese.** The analyzer also understands commit messages written in Chinese, so `js/analyze.js` keeps a short list of Chinese commit-message keywords.

## Deploy to GitHub Pages

1. Create a public repository and push this directory to it:

   ```bash
   git remote add origin https://github.com/<you>/mabti.git
   git push -u origin main
   ```

2. In the repository, go to Settings → Pages → Build and deployment. Set Source to **Deploy from a branch**, choose `main` and `/ (root)`, and save.
3. After a minute or two, open `https://<you>.github.io/mabti/`.
4. In `js/config.js`, set `url` to that address (share-card QR codes use it) and `repo` to the repository URL (the footer then links to the source).
5. In `index.html`, change `og:image`, `og:url` and the canonical link to your address, so link previews on X, Slack and Telegram show the image.

Any static host works (Cloudflare Pages, Netlify, your own server). There is no build step.

## Run locally

ES modules don't load from `file://`, so start a static server:

```bash
python3 -m http.server 8080   # then open http://localhost:8080
```

## Tests

```bash
npm test                      # unit tests: dates and time zones, commit style, scoring, badges, forged commits
node test/browser.mjs         # browser tests (needs Playwright); GitHub is mocked with the fictional accounts in test/fixtures.mjs
node tools/make-assets.mjs    # regenerate the sample card and link preview image in assets/
node tools/build-demo.mjs     # build an offline preview with the sample data into dist-demo/
```

## Customize

| To change | Edit |
| --- | --- |
| Personalities, axes, language nicknames | `js/content.js` |
| Badge rules and text | `BADGES` in `js/persona.js` |
| Share card | `js/card.js` |
| Site colors and type sizes | Variables at the top of `css/style.css` |

## Limits

- Without a login, GitHub allows 60 API requests an hour per IP address and 10 searches a minute. Analyzing one account takes 3 to 6 regular requests and 3 searches, and results are cached in the browser for 6 hours. Many people testing from one office or campus network can hit the limit; the page explains this and lets visitors add a token that needs no permissions.
- Only public data is visible. Private repos and work on other platforms don't count.
- Commit search only covers default branches, and only the latest 100 commits are read.

If traffic grows, put a small caching proxy with a token in front of the API (a Cloudflare Worker is enough) and point `API` in `js/github.js` at it.

## Disclaimer

CodeBTI is just for fun and isn't a professional assessment of anything. It's inspired by MBTI and isn't affiliated with the Myers-Briggs Company or GitHub.

[MIT License](LICENSE)
