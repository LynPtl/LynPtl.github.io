# Fuwari 博客迁移 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把当前 Hexo 8 + Next 博客迁移到 Fuwari（Astro 5）模板，并保留全部旧 URL、194 篇文章、公式与原有功能。

**Architecture:** 以 Fuwari 最新模板为骨架；内容集合改用 `categories: string[]` 与 `published: Date`；路由层复刻 Hexo 的 `/:year/:month/:day/:slug/`、`/tags/<slug>/`、`/categories/<path>/`、`/archives/...`；页面组件层沿用 Fuwari，补齐 Giscus、Busuanzi、友链页、归档/标签/分类列表页。

**Tech Stack:** Astro 5.13.10, Svelte 5, Tailwind 3, Expressive Code, Pagefind 1.4, KaTeX (remark-math + rehype-katex), PhotoSwipe 5, Swup, npm.

**Spec:** `docs/superpowers/specs/2026-12-29-fuwari-migration-design.md`

## Global Constraints

- 不推送远端；只改本地分支 `refactor-fuwari-blog-migration`。
- 文章 URL 使用 `source/_posts` 相对路径原文（空格/下划线保留），`:year/:month/:day/:slug/`，尾斜杠。
- tag/category URL 使用 hexo-util `slugize` 规则（大小写保持，特殊字符/空白/下划线折叠为单个 `-`，去首尾 `-`）；界面显示原始名称。
- 194 篇文章全部迁移，正文不改写；不把公式改成纯文本；4 处字面 `$` 转义为 `\$`。
- 旧 URL 全部保留，包括 `/sitemap.xml`、`/links/`、`/image-bed.html`、`/worker.js`、所有分页/归档/标签/分类路径。
- Giscus 配置沿用：repo `LynPtl/LynPtl.github.io`、repoId `R_kgDOP38XZQ`、category `Announcements`、categoryId `DIC_kwDOP38XZc4Cx1-H`、mapping `pathname`、lang `zh-CN`。
- 使用 npm，不引入 pnpm 限制；Node 24。

## Review Focus

- 含空格/下划线的文章路径（如 `OWASP Broken Access Control`、`2041_review/...`）生成与旧站完全一致的 URL。
- 带特殊字符的 tag/category 名称（`Two Pointers`、`Management & Governance`、`OWASP Top 10`、`VS Code`、`Cloudflare R2`、`2041_review`）的 URL 与旧站一致，分页路径也一致。
- 4 处字面 `$` 与所有真实公式（含非 `mathjax: true` 文章里的 `$...$`）的渲染结果。
- 层级分类 `[A, B]` 同时出现在 `/categories/A/` 与 `/categories/A/B/`，父级计数含后代。
- Swup 站内跳转后 Giscus/Busuanzi/PhotoSwipe/复制按钮仍正常。

---

### Task 1: 引入 Fuwari 骨架并清理 Hexo 结构

**Files:**
- Create: Fuwari 模板文件（`astro.config.mjs`, `package.json`, `tsconfig.json`, `svelte.config.js`, `tailwind.config.cjs`, `postcss.config.mjs`, `biome.json`, `pagefind.yml`, `frontmatter.json`, `.npmrc`, `src/**`, `scripts/new-post.js`, `LICENSE`）
- Delete: Hexo 文件（`_config.yml`, `_config.next.yml`, `_config.landscape.yml`, `scaffolds/`, `themes/`, `source/`, `scripts/friends.js`, `lighthouserc.js` 重写）
- Modify: `.gitignore`, `package.json`

**Interfaces:**
- Produces: 可 `npm install` 的 Fuwari 工程；所有旧内容暂存于临时目录用于迁移。

- [ ] Step 1: 保存 Hexo 基线路由：`mv public "$TEMP/hexo-baseline-public"`（`public/` 为 gitignore 产物，含 194 篇文章与 sitemap）；备份 `source/_posts` 与 `source/_data` 到 `"$TEMP/hexo-source-backup"`。
- [ ] Step 2: 删除 Hexo 专属文件与目录；从 `$TEMP/fuwari-inspect` 拷贝模板文件（排除 `.git`、`src/content/posts` 演示文章、`src/assets/images` 演示图、`src/content/spec/about.md`）。
- [ ] Step 3: 修改 `package.json`：删除 `preinstall` 与 `packageManager`；保留 Fuwari scripts/deps；`npm install` 生成并跟踪 `package-lock.json`。
- [ ] Step 4: 修改 `.gitignore`：去掉 `package-lock.json` 与 `public/` 忽略项（`dist/`、`.astro/`、`node_modules/` 保留）。
- [ ] Step 5: 验证 `npm install` 成功、`npm run check` 在空内容下无结构错误（演示内容删除后允许内容为空）。

**Check:** `node_modules/.bin/astro --version` 输出 5.13.x；`git status` 只显示预期文件。

---

### Task 2: 迁移 194 篇文章与内容 schema

**Files:**
- Create: `src/content/posts/**`（194 篇）、`scripts/migrate-hexo.js`（一次性）、`src/content/config.ts`
- Modify: 每篇 frontmatter/正文按规则转换

**Interfaces:**
- Produces: `posts` collection，字段 `title: string`, `published: Date`, `tags: string[]`, `categories: string[]`, `draft: boolean`, `description: string`, `image: string`, `prev/next` 内部字段。

- [ ] Step 1: 写 `scripts/migrate-hexo.js`（Node，无第三方依赖）：
  - 读取 `$TEMP/hexo-source-backup/_posts`（或已暂存目录）递归 `.md`，输出到 `src/content/posts/` 同相对路径；
  - 解析 frontmatter：`title` 保留 YAML 原值（用简单 YAML 解析/引号处理）；`date` → `published: YYYY-MM-DDTHH:mm:ssZ`；`tags`/`categories` 数组保留，null → `[]`；删除 `mathjax`；
  - 正文：`{% note info "T" %}`→`:::note[T]`，`{% endnote %}`→`:::`；`{% post_link slug 'text' %}`→`[text](<target old URL>)`（由目标文件 `date` + slug 计算，找不到目标报错）；
  - 字面转义：`2041-21T1-Q4.md` `$2`→`\$2`；`2041-22T2-Q5.md` `$1`/`$2`→`\$1`/`\$2`；`AWS-EC2.md` `$10/hr`→`\$10/hr`；`面经收集.md` 的 `$ip` 两处→`\$ip`；
  - 其余正文逐字节保留。
- [ ] Step 2: 运行脚本；验证输出 194 篇，无 `{%` 残留，无 4 处未转义字面 `$`。
- [ ] Step 3: 更新 `src/content/config.ts` 的 posts schema：`categories: z.array(z.string()).default([])`、`published: z.coerce.date()`、`tags` 默认 `[]`、`description`/`image` 默认空串；保留 `prevTitle/prevSlug/nextTitle/nextSlug`（可改为保存完整 URL，供 Task 3 使用）。
- [ ] Step 4: 审计脚本比对原始 frontmatter 与迁移后：路径集合一致、title/tags/categories 一致、日期日部分一致、正文在逆变换后逐字一致。验证后删除临时审计脚本。

**Check:** 194 个文件；`rg '\{%' src/content/posts` 无结果；`rg -n '\$1|\$2|\$10/hr|\$ip'` 无未转义目标。

---

### Task 3: Hexo 兼容 URL/分类/标签数据层

**Files:**
- Create: `src/utils/hexo-slug.ts`
- Modify: `src/utils/url-utils.ts`, `src/utils/content-utils.ts`, `src/constants/constants.ts`

**Interfaces:**
- `hexoSlugize(name: string): string`
- `getPostUrlBySlug(slug: string, published: Date): string` → `/<YYYY>/<MM>/<DD>/<slug>/`
- `getTagUrl(tag: string): string` → `/tags/<hexoSlugize(tag)>/`
- `getCategoryPath(categories: string[]): string[]`（raw segments）
- `getCategorySlug(categories: string[]): string` → 每段 `hexoSlugize` 后 `/` 连接
- `getCategoryUrl(categories: string[]): string` → `/categories/<slug>/`，空数组 → `/categories/` 或未分类处理
- `getSortedPosts()`, `getSortedPostsList()`, `getTagList()`, `getCategoryList()`（按树/前缀计数，父级含后代，返回 raw 名称、slug/url、count）
- `PAGE_SIZE = 10`

- [ ] Step 1: 实现 `hexoSlugize`：NFKD 去组合音标、去控制字符、`[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'<>,.?/]+` → `-`、折叠 `-`、去首尾 `-`。
- [ ] Step 2: 更新 `url-utils.ts`：`getPostUrlBySlug` 新签名；`getTagUrl`/`getCategoryUrl` 使用 slug helper；更新 `getDir` 等不变。
- [ ] Step 3: 更新 `content-utils.ts`：
  - `getSortedPosts` 用 `published` 排序；prev/next 存 slug+title（或完整 URL）；
  - `getTagList` 返回 `{name, slug, count}`，按 raw name 排序；
  - `getCategoryList` 从每篇 `categories` 生成全部前缀（如 `[Linux入门, Linux排错]` → `Linux入门`, `Linux入门/Linux排错`），计数包含后代，返回 `{name, slug, segments, count, url}`；无分类文章不计入 category 列表（或单列未分类，不生成页面）；
  - 新增 `getPostsByTag(tag)`、`getPostsByCategory(segments)` 过滤函数（按 raw name 比较）。
- [ ] Step 4: 写一次性校验脚本核对 slug 结果：`Two Pointers→Two-Pointers`、`Management & Governance→Management-Governance`、`OWASP Top 10→OWASP-Top-10`、`VS Code→VS-Code`、`Cloudflare R2→Cloudflare-R2`、`2041_review→2041-review`，并把全部 153 个 tag 与 13 个 category 路径对照 `$TEMP/hexo-baseline-public` 目录名无差异。

**Check:** 脚本输出 0 差异。

---

### Task 4: 路由层（文章、首页分页、归档、标签、分类、友链、sitemap、RSS）

**Files:**
- Create: `src/pages/[year]/[month]/[day]/[...slug].astro`, `src/pages/index.astro`, `src/pages/page/[page].astro`, `src/components/PostList.astro`(或复用 PostPage), `src/pages/archives/index.astro`, `src/pages/archives/page/[page].astro`, `src/pages/archives/[year]/index.astro`, `src/pages/archives/[year]/page/[page].astro`, `src/pages/archives/[year]/[month]/index.astro`, `src/pages/archives/[year]/[month]/page/[page].astro`, `src/pages/tags/index.astro`, `src/pages/tags/[tag]/index.astro`, `src/pages/tags/[tag]/page/[page].astro`, `src/pages/categories/index.astro`, `src/pages/categories/[...category]/index.astro`, `src/pages/categories/[...category]/page/[page].astro`, `src/pages/links.astro`, `src/pages/sitemap.xml.ts`
- Modify: `src/pages/posts/[...slug].astro`（删除并替换为 date route）、`src/pages/about.astro`（删除）、`src/pages/rss.xml.ts`、`src/components/PostPage.astro`、`PostCard.astro`、`PostMeta.astro`、`ArchivePanel.svelte`、`Categories.astro`、`Tags.astro`、`Pagination.astro`（按需）
- Delete: `src/pages/[...page].astro`（如不需要）、`src/content/spec/about.md`

**Interfaces:**
- 使用 Task 3 的 URL/数据助手；所有路由输出尾斜杠静态 HTML。
- 列表页共用分页组件：每页 10 篇，第一页无 `/page/1/`，第 N 页为 `<base>/page/N/`。
- 归档页 `/archives/` 与 `/archive/`（Fuwari 默认）均可用；旧 `/archives/...` 全覆盖。

- [ ] Step 1: 文章路由 `[year]/[month]/[day]/[...slug].astro`：getStaticPaths 由 `published` UTC 年月日 + `entry.slug` 生成；复用 Fuwari 文章页布局（标题、meta、TOC、License、Giscus、Busuanzi、prev/next）。
- [ ] Step 2: 首页分页：`/` 与 `/page/2..N/`（N=ceil(194/10)=20），第 1 页与后续页共用文章卡片列表与分页链接；页面 title 与旧站一致（Home 标题用站点标题）。
- [ ] Step 3: 标签页：`/tags/` 列出全部 153 个 tag（raw 名、计数、链接）；`/tags/<slug>/` 与 `/tags/<slug>/page/N/` 列出对应文章（每页 10）。
- [ ] Step 4: 分类页：`/categories/` 列出所有层级节点；`/categories/<slug-path>/` 与 `/categories/<slug-path>/page/N/` 列出该分类及后代文章（每页 10）。
- [ ] Step 5: 归档页：`/archives/`、`/archives/page/N/`、`/archives/YYYY/`、`/archives/YYYY/page/N/`、`/archives/YYYY/MM/`、`/archives/YYYY/MM/page/N/`（每页 10，与基线目录集合一致）；保留 `/archive/` 复选框。
- [ ] Step 6: 友链页 `/links/`：渲染 links 数据卡片（头像/名称/描述/新窗口/onerror 回退）+ 提交提示块 + Giscus；`/image-bed.html` 与 `/worker.js` 在 `public/`。
- [ ] Step 7: `/sitemap.xml` 端点：输出 194 篇文章 + 153 tag + 13 category + `/`、`/tags/`、`/categories/`、`/links/` 的 canonical URL；保留 `@astrojs/sitemap`；`/rss.xml` 使用新文章 URL。
- [ ] Step 8: 构建并对比基线路由集合：从 `dist/` 提取全部 HTML 路径，与 `$TEMP/hexo-baseline-public` 的文章/标签/分类/归档/分页路径对照，补全缺失直到 0 差异（允许新增 `/archive/`、`/rss.xml`、`/about` 已删等）。

**Check:** 路由对照脚本 0 差异；输出含空格/下划线文章路径与 slug 化 tag/category 路径。

---

### Task 5: 功能对等组件（Giscus、Busuanzi、导航/页脚、搜索快捷键、代码行号、公式）

**Files:**
- Create: `src/components/Comments.astro`、`src/components/Busuanzi.astro`（或脚本）、`src/data/links.json`
- Modify: `src/config.ts`, `src/components/widget/Profile.astro`, `src/components/Footer.astro`, `src/components/Navbar.astro`（仅配置驱动）、`src/components/Search.svelte`, `src/layouts/Layout.astro`, `astro.config.mjs`, `src/styles/main.css`（friends 样式可放 links 页/scoped）

**Interfaces:**
- `giscusConfig` 导出；`Comments` 组件在文章页与 `/links/` 使用；`Busuanzi` 全站脚本 + 页脚/文章 PV 元素。
- `links.json` 类型 `{name,url,avatar,desc}[]`。

- [ ] Step 1: `src/config.ts`：site title `LynPtl's Blog`、subtitle `Lyn Ptl`、description 原文、lang `zh_CN`、favicon 6 项、banner 关闭、toc 开/depth 3、theme hue 默认；nav：主页/标签/分类/归档/友链/图床；profile：头像 `/android-chrome-512x512.png`、name `Lyn Ptl`、bio 原文、links GitHub/Email/QQ；license 默认开启 CC BY-NC-SA 4.0；giscusConfig 写入旧参数；`src/data/links.json` 拷贝旧 5 条。
- [ ] Step 2: 修改 `Profile.astro` 头像链接到 `/`；`Footer.astro` 增加友情链接一行（`内卷地狱 | index | 发哥的云计算课堂 | 黑兔由帝`）与 busuanzi 全站 PV/UV 元素，Sitemap 链接指向 `/sitemap.xml`。
- [ ] Step 3: `Comments.astro`：插入 giscus script（`data-mapping=pathname`、lazy、zh-CN、reactions=1、emitMetadata=0、inputPosition=bottom），随亮/暗主题同步；在 Swup `page:view`/`content:replace` 后重新挂载，避免重复 iframe。文章页 + `/links/` 使用。
- [ ] Step 4: Busuanzi：Layout 引入 `busuanzi.pure.mini.js`；文章页显示 `busuanzi_value_page_pv`；页脚显示 `busuanzi_value_site_pv`/`site_uv`；Swup 导航后刷新计数（重新加载脚本或调用其逻辑）。
- [ ] Step 5: 搜索：确认 Pagefind 生产构建可用；在全局脚本监听 `/`（非输入框/可编辑区域）打开搜索面板并聚焦；验证中文关键词可搜到文章。
- [ ] Step 6: 代码块：`astro.config.mjs` Expressive Code `defaultProps` 加 `showLineNumbers: true`（与旧 Hexo 行号一致），保留 wrap/copy 按钮/语言徽标；若字段无效则使用等价配置并验证页面行号存在。
- [ ] Step 7: 公式：确认 KaTeX CSS 引入、`remark-math`+`rehype-katex` 生效；扫描 `dist/**/*.html` 无 `.katex-error`；抽查样本公式与 4 处字面 `$`。
- [ ] Step 8: 修改 `scripts/new-post.js` frontmatter 为 `categories: []` 等新 schema；保留 `npm run new-post -- <filename>`。
- [ ] Step 9: 删除 Fuwari 默认 About 相关 nav/页面；保留 `LICENSE`。

**Check:** 文章页出现正确 giscus iframe/data 属性、busuanzi 元素、KaTeX 节点、Expressive Code 行号+复制按钮；`/links/` 卡片与 giscus；`/` 搜索按 `/` 打开。

---

### Task 6: CI、构建脚本、清理与验证

**Files:**
- Modify: `.github/workflows/pages.yml`, `lighthouserc.js`, `.gitignore`, `package.json`
- Delete: 一次性迁移/审计脚本、`$TEMP` 基线（仓库外）、旧 public/node_modules 备份

- [ ] Step 1: 更新 `.github/workflows/pages.yml`：Node 24、`npm ci`、`npm run check`、`npm run build`；lychee `./dist/**/*.html`；lhci autorun；上传 `./dist`。
- [ ] Step 2: `lighthouserc.js` `staticDistDir: './dist'`，保留阈值 0.6。
- [ ] Step 3: 运行 `npm run check`、`npm run build`；修复错误直到通过。
- [ ] Step 4: 运行基线路由对照、内容审计、公式扫描、Hexo 语法检查脚本，全部通过后删除脚本。
- [ ] Step 5: `npm run preview` + 浏览器打开 `/`、`/page/2/`、文章页（含空格/下划线路径与公式）、`/tags/`、`/tags/Two-Pointers/`、`/categories/`、`/categories/2041-review/`、`/categories/Linux入门/Linux排错/`、`/archives/`、`/archives/2025/10/`、`/links/`、`/image-bed.html`；检查暗色模式、TOC、代码复制/行号、灯箱、搜索、Giscus/Busuanzi 挂载、Swup 跳转后功能。
- [ ] Step 6: 删除迁移/审计脚本与临时备份；确认 `git status` 只含预期迁移文件；本地提交（不推送）。

**Check:** `npm run check` 与 `npm run build` 通过；路由/内容/公式审计全绿；浏览器关键页面检查通过；无远端推送。
