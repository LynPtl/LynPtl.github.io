# Fuwari 重构博客设计文档

- 日期：2026-12-29
- 状态：待批准
- 范围：把当前 Hexo 8 + Next 8.27 博客迁移到 Fuwari（Astro 5）模板，保持现有功能、全部文章内容、公式与可读性
- 约束：不推送远端；只改本地工作分支

## 背景与意图

当前仓库是 Hexo 博客，运行 Next 主题，内容 194 篇（`source/_posts`，含 leetcode、AWS、Linux0-Z、Docker、Shell、2041_review、OWASP、Agent、Go、tools 等子目录）。用户要用 `saicaca/fuwari` 模板重构，同时明确要求保住原本功能、文章内容、公式和可读性。

仓库历史里有一次旧的自定义 Astro 迁移（tag `astro-latest`，不是 Fuwari）：它改了文章 URL（`/blog/...`），并在 `8de269f` 把 LeetCode 94/101/102 的公式改成了纯文本。本次不复用该实现，也不重演这两个回退。

## 目标

1. 仓库在本地分支 `refactor-fuwari-blog-migration` 上变成可构建、可预览的 Fuwari 站点（Astro 5 + Svelte + Tailwind + Expressive Code + Pagefind + KaTeX），不推送远端。
2. 194 篇文章全文、标题、日期、标签、分类、正文与公式完整迁移；不丢失任何一篇、不改写正文内容。
3. 原有 URL 全部保留：文章、首页分页、标签/分类（含层级与分页）、归档（含年/月与分页）、`/links/`、`/image-bed.html`，从而保住 Giscus 旧评论（按 pathname 映射）、书签与 SEO。
4. 原有功能对等：Giscus、Busuanzi、搜索、字数/阅读时长、MathJax→KaTeX 公式、代码复制/行号、图片放大、暗色模式、侧边栏头像/社交链接、导航菜单、页脚友链、友链页、图床页、RSS/sitemap、CI 检查。
5. 可读性不下降：公式正常渲染，代码块保留语言高亮/复制/行号，保留 TOC 与灯箱；文章中的 `{% note %}` 转为 Fuwari 提示块，`{% post_link %}` 转为站内链接。

## 非目标

- 不重新设计文章内容、不润色文字、不改标题/日期/标签/分类。
- 不引入新栏目（如 About 页、评论系统更换、统计服务更换）。
- 不迁移旧自定义 Astro 分支的功能（旧 `/friends`、`/blog/...` 等）。
- 不部署、不推送、不操作 GitHub remote。

## 反目标

- 任何旧文章 URL 失效，尤其导致 Giscus 评论对不上。
- 把公式改成纯文本、转义丢失、或让公式被 KaTeX 误解析成乱码。
- 丢文章、丢分类/标签、丢友链/图床功能。
- Hexo 专属 `{% ... %}` 语法残留在页面里显示给读者。

## 约束

- 旧站文章 permalink 为 `/:year/:month/:day/:title/`，其中 `:title` 是 `source/_posts` 下相对路径去扩展名（如 `leetcode/1-两数之和`），canonical 带尾斜杠；Giscus 配置 `mapping: pathname`，评论键依赖该 pathname。
- 旧站为 Hexo 8 + Next 8.27，使用 npm（无 yarn）；CI 使用 Node 24、lychee、Lighthouse。
- Fuwari 上游当前版本：Astro 5.13.10、Svelte 5、Tailwind 3、`astro-expressive-code`、Pagefind 1.4、KaTeX、PhotoSwipe 5、Swup；默认用 pnpm（`preinstall: npx only-allow pnpm`）。Fuwari 默认文章路由为 `/posts/<slug>/`，默认 schema 为单 `category`，默认分页大小 8、分页路由为 Astro 默认。
- 当前文章 frontmatter 字段：`title`（194）、`date`（194）、`tags`（194，其中 1 篇为 null）、`categories`（191，其中 6 篇为两级数组）、`mathjax`（49 篇 true）。无 `updated`、`description`、`image`、`comments`。
- 当前正文出现 `$...$` 的 91 篇（去掉代码与行内代码后），其中仅 49 篇启了 MathJax；4 处字面 `$` 有被 remark-math 误配风险：`2041-21T1-Q4.md` 的 `$2`、`2041-22T2-Q5.md` 的 `$1`/`$2`、`AWS-EC2.md` 的 `$10/hr`、`面经收集.md` 中 Shell 行的两个 `$ip`。
- 已用当前 master 实际跑 Hexo build 得到基线（`public/`，验证后删除）：194 篇文章 URL 用相对路径原文（空格/下划线保留，如 `OWASP_TOP10_2025/OWASP Broken Access Control`、`2041_review/2041-21T1-Q4`），**只有 tag/category 路径经过 Hexo `slugize`**：`Two Pointers`→`Two-Pointers`、`Management & Governance`→`Management-Governance`、`OWASP Top 10`→`OWASP-Top-10`、`2041_review`→`2041-review`（保留大小写；特殊字符/空白/下划线连续替换为单个 `-` 并去首尾 `-`）。基线还有 `/sitemap.xml`（364 条：194 篇 + 153 tag + 13 category + links + home）、`/search.json`、`/tags/`、`/categories/`、`/archives/`、`/links/`、`/image-bed.html`、`/worker.js`。
- 正文中的 12 篇含 Hexo 标签：9 个 `{% note info "..." %}...{% endnote %}`（3 篇 AWS 文章）、9 个 `{% post_link ... %}`（9 篇 LeetCode 文章，目标文章均存在）。
- 所有图片引用为外链（除代码示例里的 `$result` 误匹配），无需搬迁本地图片资源。
- 旧站有 `/android-chrome-192x192.png`、`/android-chrome-512x512.png`、`/apple-touch-icon.png`、`/favicon.ico`、`/favicon-16x16.png`、`/favicon-32x32.png`；`source/worker.js` 与 `source/image-bed.html` 曾发布到站点根。

## 方案选择

### 方案 A（已选）：Fuwari + 旧站兼容层

用 Fuwari 最新模板替换 Hexo，改路由、schema 与少量组件来复刻旧 URL 和功能，补齐 Fuwari 缺失的 Giscus/Busuanzi/友链页/图床页/独立标签分类归档页。
理由：满足全部“保持原样”要求，尤其保住 Giscus 按 pathname 的历史评论和所有旧外链；改动集中在路由与 5 个左右组件，不违背 Fuwari 架构。

### 方案 B（未选）：使用 Fuwari 默认路由和 schema

文章用 `/posts/<slug>/`、分类只取单值、不新增旧标签/分类/归档路径。
理由不选：旧评论（pathname）全部失联，旧书签/SEO 失效；6 篇层级多分类丢失一级；不符合“保持原本功能”。

### 方案 C（未选）：Fuwari 默认路由 + 旧 URL 跳转 + 评论迁移

为旧 URL 生成跳转页，Giscus 改映射或手工迁移 Discussion。
理由不选：跳转仍改变最终 pathname，Giscus 评论仍断；手工迁移 Discussion 不可验证且超出代码重构范围。

## 详细设计

### 1. 技术栈与仓库结构

- 以 Fuwari 上游 `main`（`https://github.com/saicaca/fuwari`）为基础，拷贝 `astro.config.mjs`、`src/`、`public/`、`scripts/`、`package.json`、`pagefind.yml`、`tsconfig.json`、`biome.json`、`svelte.config.js`、`tailwind.config.cjs`、`postcss.config.mjs`、`frontmatter.json`、`.npmrc`、`.vscode` 等必要文件；删除上游演示文章（`src/content/posts/markdown*.md`、`expressive-code.md`、`video.md`、`draft.md`、`guide/`）、演示图片与 `src/content/spec/about.md`。
- 保留 Fuwari `LICENSE`（MIT 归属）；不添加上游 `README`/`CONTRIBUTING`。
- 包管理改 npm（与旧仓库/CI 一致）：去掉 `preinstall` 与 `packageManager`，生成并跟踪 `package-lock.json`（修改 Fuwari `.gitignore` 不再忽略 lockfile）。
- 删除 Hexo 文件与目录：`_config.yml`、`_config.next.yml`、`_config.landscape.yml`、`scaffolds/`、`themes/`、`scripts/friends.js`、`source/` 下旧配置/主题数据（迁移后删除整个 `source/`）、旧 `package-lock.json`、`lighthouserc.js` 按新 dist 重写。旧 Hexo 代码由现有 tag `archive-hexo` 与 git 历史保留。
- 站点配置改为 Fuwari `src/config.ts`。

### 2. 内容迁移

- 文件路径：`source/_posts/**/*.md` → `src/content/posts/**/*.md`，保持相对路径与文件名不变（slug 不变；文章 URL 继续使用相对路径原文，空格/下划线不替换）。
- `src/content/config.ts`：
  - `title: z.string()`
  - `published: z.coerce.date()`（或 `z.date()`；写入 ISO 无时区格式 `YYYY-MM-DDTHH:mm:ssZ`，显示日期与原 `date` 日期部分一致，排序时间一致）
  - `updated` 可选；`draft` 默认 false；`description` 默认空串；`image` 默认空串；`lang` 可选
  - `tags: z.array(z.string()).default([])`（null/空 → `[]`）
  - `categories: z.array(z.string()).default([])`（保留原始数组与顺序，支持层级）
  - `mathjax` 不作为渲染开关；迁移时删除该字段（KaTeX 全站生效）
- Hexo 标签转换：
  - `{% note info "标题" %}\n正文\n{% endnote %}` → `:::note[标题]\n正文\n:::`（9 处，均为 `info`，映射 Fuwari `note` 提示块）
  - `{% post_link <slug> '<text>' %}` → `[<text>](<old-url>)`，old-url 由目标文章 frontmatter 的 `date` + slug 按 `/:year/:month/:day/:slug/` 计算（9 处）；转换脚本验证目标存在，否则报错退出
  - 其他 `{% ... %}` 语法不得残留
- 字面 `$` 转义（保持显示文本不变）：`2041-21T1-Q4.md` 的 `$2` → `\$2`；`2041-22T2-Q5.md` 的 `$1`/`$2` → `\$1`/`\$2`；`AWS-EC2.md` 的 `$10/hr` → `\$10/hr`；`面经收集.md` 第 8 条 Shell 命令中的 `$ip`（两处）→ `\$ip`。其余 `$...$` 原样保留，交给 KaTeX 渲染（含原先未开 MathJax 的 42 篇中的真实公式，属于可读性提升）。
- 公式保持原样：不改写 `$...$` / `$$...$$`、不把公式改成纯文本；反引号内的 `$...$` 保持行内代码（与旧站 MathJax 跳过 code 的行为一致）。
- 日期：`date: YYYY-MM-DD HH:mm:ss` → `published: YYYY-MM-DDTHH:mm:ssZ`；无 `updated`。
- 3 篇无 `categories`（`碎笔.md`、`面经收集.md`、`AWS/AWS-RDS.md`）→ `categories: []`，按“未分类”处理；`面经收集.md` 空 `tags:` → `tags: []`。
- 迁移通过一次性 Node 脚本执行并逐篇保持正文原样（除上述规则），完成后删除脚本。

### 3. URL 与路由兼容

全部保留旧 URL（trailing slash）： 
- 文章：`src/pages/[year]/[month]/[day]/[...slug].astro`，`getStaticPaths` 用 `entry.data.published` 的 UTC 年月日 + `entry.slug`；输出 `/<YYYY>/<MM>/<DD>/<slug>/`。`getPostUrlBySlug` 改为接收 slug + published date（或 entry），更新 PostPage、PostCard、ArchivePanel、RSS、prev/next 等所有调用点；prev/next 在 `getSortedPosts` 里存好 URL 或日期。
- 首页：`/`（第 1 页）与 `/page/[page]/`（2..N，每页 10 篇，对应旧 `per_page: 10`）；不用 Astro 默认分页路径。
- 归档：`/archives/`、`/archives/page/[page]/`、`/archives/[year]/`、`/archives/[year]/page/[page]/`、`/archives/[year]/[month]/`、`/archives/[year]/[month]/page/[page]/`（每页 10，旧 hexo-generator-archive 全量保留，含年/月子归档）；数据与展示逻辑与 `/archive/` 区分：`/archive/` 保留 Fuwari 默认筛选页（可选），`/archives/*` 复刻旧列表。
- 标签：`/tags/`（索引，标题“标签”）、`/tags/[tagSlug]/`、`/tags/[tagSlug]/page/[page]/`（每页 10；界面显示标签原文，URL 使用 Hexo 兼容 slug）。**slug 规则（与 hexo-util `slugize` 一致，`filename_case=0`）**：去音标/去控制字符 → 把 `[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'<>,.?/]+` 连续串替换为单个 `-` → 折叠重复 `-` → 去首尾 `-`，大小写保持。例：`Two Pointers`→`Two-Pointers`、`AI Security`→`AI-Security`、`Management & Governance`→`Management-Governance`、`OWASP Top 10`→`OWASP-Top-10`、`VS Code`→`VS-Code`、`Cloudflare R2`→`Cloudflare-R2`。链接生成（`getTagUrl`）、路由 `getStaticPaths`、分页、RSS/搜索和校验脚本必须共用同一 `hexoSlugize` helper（如 `src/utils/hexo-slug.ts`），不能直接拿原始名称拼 URL。
- 分类：`/categories/`、`/categories/[...categorySlug]/`、`/categories/[...categorySlug]/page/[page]/`（每页 10；层级路径 `A/B`；`categories: [A,B]` 的文章同时归入父级 `A` 与子级 `A/B`；父级计数含后代；索引页列出所有层级节点与计数）。每级名称先 `hexoSlugize` 再用 `/` 连接，例：`Security/OWASP`→`/categories/Security/OWASP/`，`2041_review`→`/categories/2041-review/`，`Linux入门/Linux排错`→`/categories/Linux入门/Linux排错/`（中文段落不变）。链接生成（`getCategoryUrl`）、路由、分页与校验共用同一 helper。基线核对：`/categories/Linux入门/` 含 `page/2..4` 且包含子分类文章，`/categories/Security/` 与 `/categories/Security/OWASP/` 并存。
- 静态页：`/links/`（友链页，含提交提示与 Giscus）、`/image-bed.html`（原文件逐字节拷入 `public/`）、`/worker.js`（拷入 `public/`）、favicon/avatar 静态文件拷入 `public/`。
- `/sitemap.xml`：旧站由 hexo-generator-sitemap 生成，必须继续存在。新增 `src/pages/sitemap.xml.ts` 端点，输出站点 canonical URL（至少 194 篇文章 + 所有 tag URL + 所有 category 层级 URL + `/tags/`、`/categories/`、`/links/`、`/`；使用 `https://lynptl.github.io/` 与尾斜杠，不生成旧 `.html` 后缀）；保留 `@astrojs/sitemap` 的 `/sitemap-index.xml` 与 `/sitemap-0.xml`，页脚 Sitemap 链接指向 `/sitemap.xml`。旧站 `/search.json` 属搜索内部实现，被 Pagefind 替代，不要求保留该文件。
- 导航菜单：主页 `/`、标签 `/tags/`、分类 `/categories/`、归档 `/archives/`、友链 `/links/`、图床 `/image-bed.html`（中文标签与旧菜单一致）。
- 不生成 `/about/`；移除 nav 中的 About，`Profile.astro` 头像链接从 `/about/` 改为 `/`（避免死链）。
- `astro.config.mjs`: `site: "https://lynptl.github.io/"`，`trailingSlash: "always"`，`base: "/"`。
- 不在文章页/列表页保留 `/posts/<slug>/` 路由（避免重复内容）。

### 4. 功能对等

- Giscus（新增 `Comments.astro` + `src/config.ts` 中 `giscusConfig`）：沿用旧配置 `repo=LynPtl/LynPtl.github.io`、`repoId=R_kgDOP38XZQ`、`category=Announcements`、`categoryId=DIC_kwDOP38XZc4Cx1-H`、`mapping=pathname`、`reactionsEnabled=1`、`emitMetadata=0`、`inputPosition=bottom`、`loading=lazy`、`lang=zh-CN`；显示在所有文章页与 `/links/`，标签/分类/归档页不显示。主题随 Fuwari 亮/暗模式同步（light/dark），页面切换（Swup `page:view`/`content:replace`）后重新初始化，确保旧评论线程能匹配。
- Busuanzi（新增到 Layout/Footer/PostMeta）：引入 `https://busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js`；页脚展示全站访问量（`busuanzi_value_site_pv`）与访客数（`busuanzi_value_site_uv`）；文章页展示本篇阅读量（`busuanzi_value_page_pv`）；Swup 导航后重新触发更新。
- 搜索：保留 Fuwari Pagefind 方案（`build` 脚本 `astro build && pagefind --site dist`），确认中文关键词能搜到文章；保留旧站 `/` 快捷键打开搜索（若非输入框内）与点击搜索面板。`pagefind.yml` 已排除 KaTeX 与 `[data-pagefind-ignore]`。
- 字数/阅读时长：保留 Fuwari `remarkReadingTime`（`remarkPluginFrontmatter.words/minutes`），文章卡片与详情页展示。
- 代码块：Expressive Code 保留复制按钮（Fuwari 自定义复制插件）、语言徽标、`wrap: true`；默认开启行号（`showLineNumbers: true`）以匹配旧 Hexo `line_number: true`；确认所有使用语言可高亮。
- 公式：`remark-math` + `rehype-katex` + `katex.css`；验证零 `.katex-error`，并抽查行内/行间公式与原字面 `$`。
- 图片放大：保留 Fuwari 内置 PhotoSwipe 灯箱（替代旧 Fancybox），文章内图片可点击放大。
- 灯箱/懒加载：保留 PhotoSwipe；验证懒加载如模板未实现则给 markdown 图片加 `loading="lazy"`（低风险补齐）。
- 暗色模式与主题色：保留 Fuwari 亮/暗/跟随系统与色相选择；旧站无横幅，`banner.enable=false`。
- TOC：`toc.enable=true`，`depth=3`，保留文章右侧目录（旧 Next 有目录）。
- 社交/侧栏：`profileConfig`：头像 `/android-chrome-512x512.png`，name `Lyn Ptl`，bio 沿用站点 description“由于 Bug 过于可爱，我决定给它们建个博客，顺便混个 UNSW 文凭。”；links 保留 GitHub（`https://github.com/LynPtl`）、Email（`mailto:ptlantern@gmail.com`）、QQ（`tencent://message/?uin=2763909063`）；图标用 Fuwari 的 iconify 名称（如 `fa6-brands:github`、`fa6-solid:envelope`、`fa6-brands:qq`，若 qq 不可用换等价图标）。
- 站点信息：`siteConfig.title: "LynPtl's Blog"`，`subtitle: "Lyn Ptl"`，`description` 与旧 `_config.yml` 一致，`lang: "zh_CN"`（菜单/内容为中文，Fuwari 中文 i18n），favicon 数组使用旧 6 个图标文件。
- 友链：`source/_data/links.yml` 迁移为 `src/data/links.json`（或等价模块）；`src/pages/links.astro` 用 Fuwari 主题样式渲染 `.friends-grid`/`.friend-card`（保留头像、名称、描述、`onerror` 回退 `ui-avatars.com`、新窗口打开、提交提示块 `<div class="friend-submit-tip">`），标题“友链”，含 Giscus 评论；样式迁移自 `source/_data/style.styl` 并适配 Fuwari CSS 变量。
- 页脚：Fuwari Footer 增加旧 `footer.swig` 的“友情链接: 内卷地狱 | index | 发哥的云计算课堂 | 黑兔由帝”一行（数据来自 links），保留版权、RSS、Sitemap、Powered by Astro & Fuwari。
- License：保留 Fuwari 默认 CC BY-NC-SA 4.0（与旧 Next 默认一致）。
- RSS/Sitemap：保留 `@astrojs/rss` 与 `@astrojs/sitemap`；链接使用新 canonical URL。
- Swup 页面过渡：保留 Fuwari 默认；新增的 Giscus/Busuanzi 初始化挂到 Swup hooks。

### 5. 配置与数据摘要

- `PAGE_SIZE = 10`（Fuwari 默认 8 → 改 10）。
- `src/config.ts`：上述 site/nav/profile/license/expressiveCode/giscus 配置。
- `src/content/config.ts`：上述 posts schema（`categories` 数组、published 日期、tags 默认空数组）。
- `astro.config.mjs`：site、trailingSlash、现有 Fuwari 集成（svelte、tailwind、swup、icon、expressiveCode、sitemap、markdown 插件）；Expressive Code defaultProps 加 `showLineNumbers: true`；移除不需要的 about 相关内容。
- `src/data/links.json`：与旧 `links.yml` 5 条完全一致（LynPtl、index、内卷地狱、发哥的云计算课堂、黑兔由帝）。
- `scripts/new-post.js`：改为输出新 schema frontmatter（`published`、`tags: []`、`categories: []` 等），保留 `npm run new-post -- <filename>`。

### 6. 构建、CI 与清理

- `package.json`：沿用 Fuwari scripts（`dev`、`build`、`preview`、`check`、`new-post`、`format`、`lint`），去掉 pnpm 限制；依赖版本沿用 Fuwari main（Astro 5.13.10 等），不升 Astro 6。
- 本地构建：`npm install` → `npm run check` → `npm run build` → `npm run preview`。
- `.github/workflows/pages.yml` 更新：
  - Node 24、`npm ci`、`npm run check`、`npm run build`
  - lychee 检查 `./dist/**/*.html`
  - Lighthouse CI 检查 dist（`lighthouserc.js` `staticDistDir: './dist'`，阈值沿用 0.6）
  - 上传 `./dist`
- `.github/dependabot.yml` 保留。
- `.gitignore`：保留 Fuwari 忽略项，但允许跟踪 `package-lock.json`（去掉该行），保留 `__pycache__/` 等旧项可选。
- 清理：删除 Hexo 配置/主题/脚手架/scripts/source 旧结构、Fuwari 演示内容与未使用的 about spec；保留 `LICENSE`。
- 不修改 `.git` 远端、不提交/推送远端（提交仅本地按需）。

### 7. 验证计划

- `npm run check`（astro check）无错误；`npm run build` 成功（含 Pagefind）。
- 内容完整性审计（一次性脚本/抽查）：
  - `src/content/posts` 恰好 194 篇，路径与旧 `source/_posts` 一一对应
  - 每篇 title/date 日/ tags/ categories 与原 frontmatter 一致（日期按 UTC 日期部分比较）
  - 正文去掉 HEXO 转换与 `\$` 转义后与原文逐字一致；无 `{%` 残留
- 路由完整性审计：从当前 master 的 Hexo 基线 `public/` 提取全部 HTML 路由，与 Fuwari 构建的 `dist/` 路由逐一对照（至少 194 篇文章、首页 `/page/2..20/`、154 个 tag 路径含分页、14 个 category 路径含分页、归档 `/archives/` + `/archives/page/N/` + 年/月子路径及分页、`/links/`、`/image-bed.html`、`/worker.js`、favicons、`/sitemap.xml`）；重点验证含空格/下划线的文章路径（`OWASP Broken Access Control`、`2041_review/...`）和 slug 化 tag/category 路径（`Two-Pointers`、`2041-review`）。
- 公式检查：扫描 `dist/**/*.html` 无 `.katex-error`；18 项公式样本（含 `11-盛最多水的容器` 的 `$n-1$`、`42-接雨水` 的 `\min` 公式、`303/304/560` 的 `$$...$$`、`131` 的 `\cdot`、`22` 的 `\frac`/`\sqrt`）输出含 KaTeX 节点；4 处转义字面 `$` 输出保持 `$1`/`$2`/`$10/hr`/`$ip` 文本；原先未开 MathJax 的 LeetCode 公式也渲染。
- Hexo 语法：9 个 note 转为 Fuwari admonition 且标题保留（如“Config vs CloudTrail”）；9 个 post_link 指向计算出的旧 URL 且目标页面存在；页面无 `{%` 文本。
- 关键功能（`npm run preview` + 浏览器打开验证）：
  - 首页第 1 页 10 篇、`/page/2/` 可用
  - 旧文章 URL 正常打开；`/tags/`、`/tags/LeetCode/`、`/categories/`、`/categories/Linux入门/`、`/categories/Linux入门/Linux排错/`、`/archives/`、`/archives/2025/`、`/archives/2025/10/` 正常
  - `/links/` 卡片 + 提交提示 + Giscus 容器；文章页 Giscus 容器与路径匹配；Swup 站内跳转后 Giscus/Busuanzi 正常
  - Busuanzi 脚本/元素存在于页脚与文章页（离线时外部脚本可能不返回，验证标记和网络请求即可）
  - Pagefind 中文搜索返回结果（生产构建预览）
  - 代码块复制按钮、行号、图片灯箱、TOC、暗色模式切换
  - `/image-bed.html` 页面正常加载
 - `dist/rss.xml`、`dist/sitemap.xml`、`dist/sitemap-index.xml` 存在，且 `/sitemap.xml` 覆盖 194 篇文章 + 153 个 tag slug + 13 个 category 路径 + 首页/标签索引/分类索引/links
- 不运行 Hexo 构建作为最终验证；以新站点构建与页面行为为准。

### 8. 留给构建者

- 组件拆分与文件名、路由文件布局、辅助函数签名。
- Swup hooks 下 Giscus/Busuanzi 重新初始化的具体实现（避免重复插入 iframe/脚本）。
- CSS 从旧 `style.styl` 到 Fuwari 样式的迁移细节与暗色适配。
- 搜索 `/` 快捷键挂载位置（全局监听排除输入框）。
- 行号 `showLineNumbers` 在 Expressive Code 配置中的确切字段写法（若 `defaultProps` 不支持则用等价方案）。
- 测试/审计脚本的具体实现（一次性脚本，验证后删除）。
- 不需要再次确认的细节：图标 fallback、具体组件样式微调、文案/错误处理。
- 其余按上述已定规则执行：Hexo `slugize` 兼容、文章 URL 原文路径、`/sitemap.xml` 保留。
