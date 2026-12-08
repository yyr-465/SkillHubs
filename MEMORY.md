> 工作区说明：本仓库曾随开发环境迁移（2026-08-15），现于独立工作区维护；git 历史与远程 origin 连续、无分叉。本文档内路径均为相对/通用表述，不含本机盘符。

## SH-INT-M2 — 导入重试与工作流复核的本地集成（2026-12-07）

- 以 SH-002 的 `532cd06` 为第一父提交，并入已签收的 M2 `3883aea`。盘点页保留复制定位和复核返回，共用 `InventoryLocations` 的窄屏排版。Catalog 目录重试与 V1 复核仍各自管理状态。
- 集成验收分别检查键盘打开窄屏菜单并切换中英文，以及从本地目录 Catalog 进入 V1 复核再返回时的状态边界。证据以集成候选的实际运行结果为准。

# SH-002 — Web 本地目录重试（2026-11-26）

- 同一浏览器会话内，重试按含根目录名的相对文件路径识别 Skill，比较完整 UTF-8 文件内容，统计新增、未变和覆盖。上次成功的条目保留到切换目录或返回示例目录。原生选择器使用目录句柄区分同名目录。备用选择器只提供相对路径，同名根目录可先返回示例目录再切换。
- 中英文反馈显示读取或解析失败的路径及原因。覆盖仅更新当前会话的 Skill 元数据与正文。

# M2 — 工作流能力覆盖（2026-11-17）

- M2.0 从正式发布的 `1ec5ea864760df34046b0b4b6c6487bf906d5510` 建立独立检出，首个工作流来自 M1 的本地盘点导入及证据定位。M1 的正式 Pages 构建和部署均采用该提交。[M1 发布运行](https://github.com/yyr-465/SkillHubs/actions/runs/43904737219)
- M2 复用 V1 和 M1 的会话边界。名称、描述和声明兼容性的整词短语命中产生可追溯候选。同名安装保留各自身份，同哈希只提供 `SKILL.md` 的比较依据。来源状态和诊断分别展示。[M2 规格](docs/m2-workflow-coverage.md)
- 人工判定按工作流步骤和能力分别记录。无论有无候选，都从待确认开始。用户可以手工核实覆盖；补充建议只来自已确认相关且已核实可用性的缺口。更换清单会开启新会话，真实数据和判定留在本机。
- 后续匹配规则、界面和真实试用依序验收。用同一份合成 V1 和独立人工预期复核候选及交互。真实试用需核实短语漏匹配、声明兼容性的可读性和用户对扫描限制的理解。[独立预期](qa/m2/expected.md) · [实施任务](docs/m2-implementation.md)

## M2.1 本地分析接口

- `analyzeWorkflowCoverage({ manifest, workflow, includedOptionalStepIds })` 同步处理 M1 已验证的清单。M2.2 从盘点会话传入清单、`inventoryDeliveryWorkflow` 和已选的可选步骤 ID。`WorkflowCoverageInput`、`WorkflowCoverageResult` 及候选和证据类型保存在匹配器模块。[匹配器](src/lib/workflowCoverage.ts) · [内置定义](src/lib/inventoryWorkflow.ts)
- 界面按步骤 ID 和能力 ID 查找工作流标签，按安装 ID 和来源 ID 回到盘点记录。分析结果只读引用当前快照的来源、诊断与定位。任一来源状态非 `scanned`、存在诊断或省略诊断数大于零，即标记扫描受限。即使来源标为 `scanned`，诊断也仍可独立触发提示。
- 初始结果的 `review.status` 为 `pending`，`confirmedGaps` 为空。M2.2 在当前快照会话中按 `(stepId, requirementId)` 持有人工决定。冻结分析样例的 `reviewActions` 用于后续界面验收。[聚焦测试](tests/inventory-workflow.test.ts)

## M2.2 盘点评审会话

- 工作流选择、可选步骤和人工决定都归成功导入的 `snapshot.revision` 所有。无效导入和取消保留当前快照，同一文件成功重导也会创建新评审。清除、离页和页面隐藏沿用 M1 读取版本与会话清理。[盘点页](src/pages/Inventory/index.tsx)
- 评审动作在本地校验当前能力行和安装身份。补充建议按工作流顺序从同时核实目标相关性和可用性的缺口派生。关闭可选步骤只删除该步骤的决定。分析和决定留在页面内存。[评审规则](src/lib/workflowReview.ts)
- 候选和无命中行复用盘点的安装定位，返回时恢复原能力行的焦点。相同文件哈希、声明兼容性和命中字段原文供用户检查适用性。Edge 验收用冻结合成清单和独立的默认、翻译配置构建观察网络与存储。[接入规格](docs/m2-review-integration.md) · [Edge 验收](qa/m2/edge.mjs)

# M1 — 本地 Skills 资产盘点（2026-11-16）

- 产品方向从浏览 Skills 转向资产盘点与优化。M1 验收路径为扫描至少 200 份安装、导出版本化 JSON、在 Web 导入并查看带依据的重复候选。使用统计、能力缺口和自动管理操作留待后续；未观测到使用不能解释为从未使用。
- [M1 审计及技术规格](docs/m1-local-skills-inventory.md) 基于本地 `3bf4e20`。沿用现有 Web 和 pnpm 工程，Local Agent 用 Node.js + TypeScript；清单以安装位置标识，区分共享目录、完全相同的 `SKILL.md` 和描述相同的待评估项。CLI 仅导出元数据与证据，不修改原 Skill；Web 盘点页会话内处理，与现有 Catalog 和桌面数据分开。
- M1 在本地实现，未发布。复跑任务、合成预期和分层验收结果见 [M1 验收记录](docs/m1-acceptance.md)。
- 用户指定 Codex 接手 SkillHub 的审计和路线设计。每阶段开工前审查产品范围、证据边界和验收标准，交付后对照仓库、测试与实测记录独立验收。路线延续多工具本地盘点、可解释的冗余比较和按用户目标评估工作流覆盖。使用分析需要先验证数据来源、观测覆盖和隐私边界，缺失的使用记录标记为未知。
- V1 单一契约同时生成可移植 Schema、推导类型，并给 CLI 和 Web 提供严格校验。总览分别数安装记录、原始 `SKILL.md` 字节哈希，以及成功或部分扫描的逻辑来源。重叠目录合并安装身份并保留所有来源定位；来源按类型、作用域和路径标识，同一物理目录可能对应多条来源。绝对根路径只显示在 CLI 的本机图例，通过来源 ID 对照 Web 相对路径。
- CLI 将发现的 `SKILL.md` 所在目录视作包边界；嵌套资源不会被计作额外安装。旧浏览器目录导入沿用原规则，两种入口的数量可以不同。盘点页只处理已通过 V1 校验的文本和证据，不接入 Catalog、README 翻译或浏览器存储。
- M1 交付验收沿用规格中的 200 份有效安装加无效邻居，在 Windows 与 Edge 环境记录 CLI 扫描到导出（≤5 秒）和选中文件到 Web 首次出结果（≤1 秒）的实测值，并验证证据可追溯、源文件无改动、导入数据无网络传输和浏览器持久化。
- 2026-11-16 合成本地技术验收通过，共 200 个安装位置、198 种字节内容、8 个已扫描来源。Edge 普通及启用翻译配置的生产构建均通过，观测到 0 个盘点页面请求、0 次存储操作。真实 Windows junction 与 Edge 回归需允许本地链接创建和 localhost 连接。旧浏览器导入的原生目录对话框复测仍待执行。
- M1.9 修复了 `SKILL.md` 同名目录遮挡安装的问题。仅匹配名称的普通文件形成包边界并参与大小写冲突判断。同名普通目录保留诊断，扫描继续。Windows 11 x64 上使用 Node `v22.23.2` 完成 21 项盘点测试，零跳过，扫描子进程使用同一可执行文件。Edge 文件选择导入验证了恢复的安装和三组候选定位。[M1.9 验收记录](docs/m1-acceptance.md#m19-local-verification-2026-11-16)
- M1.10 真实用户试用签收通过。两个独立 Skill 包的预期与实扫均为 A `1`、B `1`、去重总计 `2`。首轮报告一个来源目录缺失，使用完整目录路径并在本机确认目录存在后重跑，两个来源均已扫描且诊断为零。Web 文件选择导入成功。此次两类候选均未出现，沿用 200 份安装的合成候选定位证据。用户确认无已知漏检。[M1.10 验收记录](docs/m1-acceptance.md#m110-real-user-trial-2026-11-16)
- M1 发布复验以候选提交的干净检出为准。使用 Pages 的 Node 22、pnpm 11.7.0 和冻结锁文件安装。Edge 复用生产构建，在 `/SkillHubs/` 子路径验证直达、刷新、文件选择和 Catalog 回归。将 SHA 和验收记录保存在候选提交之外，便于复验同一份源码。

# Phase 14 — Web 公开版收尾（2026-11-10）

- [SkillHub Web](https://yyr-465.github.io/SkillHubs/) 是当前最终公开版本。Windows 桌面安装包、文档和源码作为历史测试发行保留，原 1.0.0 路线见 [历史计划](docs/desktop/windows-release-roadmap.md)，桌面生产签名门禁仍有效。
- Web 发布使用 `main` 上的 Pages 工作流。默认 8 个样例来自静态 Catalog；本地目录内容仅在当前页面会话中读取和使用。浏览器可保留偏好、搜索和访问记录。远程 HTTPS 图标及 README 图片可能向图片托管方发出请求。
- 公开站点直接展示 Original README，翻译服务当前关闭。Web 验收和提交范围见 [技术规格](docs/tech-spec.md)。
- Web 指南和技术规格集中在 `docs/`，桌面签名、数据目录和历史计划集中在 `docs/desktop/`。早期桌面截图留存在本地工作区和 Git 历史。

# Web 本地目录最终验收（2026-09-23）

- 本轮在 `src/lib/localSkills.ts` 由叶目录 ID 改为相对路径编码 ID，规避不同目录同名 Skill 冲突；相同相对路径每次计算稳定。Catalog 使用原静态 ID，不受本地 ID 规则影响。
- `src/lib/webApi.ts` 增加旧目录名 ID 的收藏/最近访问兼容迁移：仅当旧目录名唯一对应一个已载入的本地 Skill 时补充新 ID；重复目录名旧记录无法安全判定归属，保持原样。
- 用户于 2026-09-23 完成真实 Edge 人工验收：Windows 原生目录选择器正常加载 `qa/fixtures/local-skill-folder`；页面显示 5 个有效 Skill；Original README 正常显示；重新加载本地目录时 Network 没有新增 HTTP 请求；点击 `Back to sample catalog` 后恢复默认 8 个 Skill。基于用户现场确认，本地目录加载人工验收通过。
- fixture 文件经凭据特征扫描未发现 API key、password、secret、token 或私钥标记；均为惰性 Markdown 示例。
- 自动检查：`test:readme`、`test:catalog`、`tests/web-regressions.test.ts`、lint、`build:web` 与 `git diff --check` 均退出成功。lint 有 19 条既有警告；build 有既有大 chunk 提示。Catalog 生成产物为 8 项，ID 未改变。
- 用户现场确认覆盖了选择器、5 个有效 Skill、Original README、重载时无新增 HTTP 请求和恢复 8 个 Catalog Skill。既有自动化结果覆盖无效文件跳过、嵌套路径 ID 稳定及同名路径隔离；此次未另行在 UI 中逐项记录两个同名 Skill 的 ID/README 标记，也未得到独立的跳过数页面截图。对外发布前仍需按常规 review 检查最终待提交 diff 和目标构建产物；本轮不 commit、push 或部署。

# Web 版构建与发布状态（2026-09-22）

Web 是当前主要公开产品，GitHub Pages 公网地址：
**https://yyr-465.github.io/SkillHubs/**

- 默认 Catalog 有 8 个 Skill。`web-catalog/skills/<id>/SKILL.md` 是唯一可编辑源；`public/catalog/` 是提交到 Git 的生成快照，供本地预览与审查使用。
- `pnpm run build:web` 先生成并校验 Catalog，再执行 `tsc -b && vite build`；普通 `pnpm run build` 语义不变。生成器对空源、无效目录或 Skill 失败，并清除过期的生成 Markdown。
- `.github/workflows/pages.yml` 在 `main` 推送或手动触发时运行冻结安装、lint、README/Catalog/Worker 测试、Worker 类型检查、Web build，以及生成产物的已跟踪差异和未跟踪文件检查，全部通过后才部署。Catalog 源文件更新时需一并提交生成快照。
- Web 允许用户主动选择本地文件夹，由浏览器递归读取 `SKILL.md`，不执行桌面自动扫描或 SQLite 持久化；加载文件夹不会自动上传。翻译基础设施存在，但公开 Web 未配置真实后端，翻译入口隐藏。
- 2026-09-22 本轮仅改 Web 工程维护性与文档，未修改桌面 Rust 与 release workflow。`scripts/deploy-gh-pages.ps1` 保留为手动回退。

历史记录中要求每次改动后手动推送 `gh-pages`，现以 GitHub Actions 的 Pages 工作流为主要发布渠道；手动脚本仅在需要回退时使用。

# Web README 按需 AI 翻译（2026-09-21）

- 2026-09-22 产品状态：真实 Provider 接入暂停；未配置模型 API、Key 或 Cloudflare Secret，未部署翻译 Worker。Web 构建缺少有效 `VITE_TRANSLATION_API_URL` 时隐藏“翻译至中文”入口并正常展示 Original；翻译客户端、IndexedDB、sourceHash、Worker、Provider 抽象、Prompt 和测试均保留。桌面端不变。
- README 首次打开始终显示 Original；只有用户点击“翻译至中文”后才查询缓存或请求服务，成功后自动切换中文并显示“中文 / Original”切换。
- Catalog Skill 与浏览器加载的本地 Skill 使用同一条前端链路。当前 README 在浏览器中规范化并计算 SHA-256，缓存键为 `promptVersion + targetLanguage + sourceHash`，Skill ID 只作元数据，避免同 ID 不同内容串缓存。
- 中文译文存入 IndexedDB `skillhub-readme-translations`，不使用 localStorage 保存大文本。README 内容变化会产生新 Hash，旧缓存自然失效。
- 本地 Skill 第一次翻译前显示隐私确认：只发送当前 README，不上传文件夹内其他文件。确认标记可存在 localStorage，但 README 内容不会写入其中。
- 浏览器只调用可配置的 `VITE_TRANSLATION_API_URL` HTTPS 服务，协议见 `docs/translation-api.md`；模型 Key 只能存在服务端环境变量。未配置后端时 Original 仍可阅读，生产环境没有伪翻译或浏览器直连模型的回退。
- 已撤销未提交的静态 `web-catalog/translations/`、生成器翻译复制逻辑及 `public/catalog` Hash 变更。桌面端 Rust、SQLite、备份、Settings 和既有 IPC 均未修改；桌面详情仍只显示 Original。
- 当前仓库、Git HEAD、远程 main 和线上 Pages 的默认 Web Catalog 均为 8 个示例 Skill；浏览器本地加载数量取决于用户选择的目录。
- 验证：README 按需翻译测试通过；TypeScript 直接检查与 `pnpm run build` 通过；lint 0 错误（19 条既有警告）；i18n 342/342 键一致；Rust 单线程全量测试 48/48；Edge 无头模式确认 Original README 与翻译按钮布局正常。`pnpm exec tsc -b` 在当前 Windows pnpm 环境无法解析 `tsc`，但 `node node_modules/typescript/bin/tsc -b` 和 build 内的 `tsc -b` 均通过。
- 第二阶段后端位于 `worker/`：Cloudflare Worker 暴露 `POST /api/translate-readme`，使用可替换的 `TranslationProvider` 和一个 OpenAI-compatible 实现；模型 Key 仅使用 `MODEL_API_KEY` Worker Secret，URL/模型通过服务端变量配置。
- Worker 将 README 限制为 32,000 UTF-8 bytes、完整请求限制为 40,960 bytes，并复算前端同规则的 SHA-256；Cloudflare 原生限流为每 IP 每 60 秒 5 次，绑定缺失时 fail closed；模型调用 45 秒超时。
- CORS 仅允许 `https://yyr-465.github.io`、`http://localhost:1420` 和 `http://127.0.0.1:1420`。日志不记录 README、IP、路径、凭据或 Provider 原始错误，只记录 request ID、Hash 前 12 位、字节数、耗时、状态、Provider 与模型。
- Worker 自动测试全部使用 mock，不调用真实付费模型。首次真实翻译仍需 Cloudflare 部署权限、最终 Worker URL、模型 Provider HTTPS URL/模型名/API Key，并在自动检查通过后用一个公开 Catalog Skill 和一个公开本地测试 Skill 验收。
# P1-5 — Web MVP iteration (user feedback, 2026-08-17)

Follow-up changes after the user opened the Web build and reviewed it:

- **Language switch bug**: switching language in `WebControls` only took effect
  after the async `saveSettings` round-trip; theme worked because `applyTheme`
  is synchronous. Fixed by calling `setCurrentLang(lang)` synchronously in
  `setLanguage` before persisting.
- **Load local Skill folder** (opt-in, client-side): new `src/lib/localSkills.ts`
  picks a directory via File System Access API `showDirectoryPicker`
  (Chrome/Edge) or an `<input webkitdirectory>` fallback, recursively walks
  for `SKILL.md`, parses single-line front matter, and returns `Skill[]` +
  markdown bodies. `src/lib/webApi.ts` gained `setLocalSkills()`/
  `hasLocalSkills()` as an in-memory override of the static catalogue, so the
  same browse/search/detail UI renders local Skills. `LoadLocalSkills`
  component is wired into `WebDashboard` and `SkillList` (web only). Files are
  parsed entirely in the browser — nothing is uploaded, no backend, no API key.
- **Product decision**: keep "sample catalogue + optional local loading"
  structure (default is the 8-skill catalogue; local loading is opt-in).
- **Local count semantics**: the loaded count equals the number of `SKILL.md`
  files found recursively (case-insensitive). It does NOT read the desktop
  database, so AI-categorized / manually-edited / imported Skills that are not
  on disk do not appear. Skipped files (no valid front matter) are surfaced in
  the load message.
- **Categorization**: AI categorization is desktop-only (writes to desktop DB,
  needs a DeepSeek API key — the static Web build cannot hold one without
  leaking it). Added `src/lib/categorize.ts`: an offline, bilingual
  keyword-rule categorizer (11 categories) applied via `withSuggestedCategory`
  to local Skills lacking `category:`. Explicit front-matter `category` always
  wins. Documented in `WEB.md` Known limitations and in the Dashboard note.
- **Card grid fix**: web now uses a plain non-virtualised `SkillGrid`
  (`grid grid-cols-4 gap-4`, fixed uniform spacing); `VirtualSkillList` stays
  desktop-only (needed for the 5000-skill target). Root cause of the broken
  arrangement was a mismatch between the JS chunk size (container width) and
  Tailwind responsive classes (viewport width).
- **Serving pitfall**: Python 3.14 `python -m http.server` serves `.js` as
  `text/plain`, which browsers reject for `<script type="module">` → blank
  page. Added `scripts/serve-web.py` (correct MIME: `.js → text/javascript`).
  Recommended local preview: `pnpm preview` or `python scripts/serve-web.py`.
- **Deployed (2026-08-17)**: Web MVP is live at
  https://yyr-465.github.io/SkillHubs/ via GitHub Pages `gh-pages` branch,
  pushed with `scripts/deploy-gh-pages.ps1` (uses `git config http.sslBackend
  openssl` because this machine's schannel TLS is broken — SEC_E_NO_CREDENTIALS).
  `.github/workflows/pages.yml` prepared for future auto-deploy on push to
  `main` (needs source committed + Pages Source: GitHub Actions).
- Verification after iteration: `tsc -b`/`pnpm run build` 0 (2698 modules),
  lint 0 errors / 19 pre-existing warnings; Rust side unchanged (cargo 48/48).
  Note: `pnpm exec tsc --noEmit` on the solution tsconfig is a no-op — the
  real type check is `tsc -b` (run by `pnpm run build`).
# P1-5 — Free Web MVP (read-only SkillHub web edition)

- New Web edition shares the desktop frontend through a data-layer abstraction: `src/lib/runtime.ts` detects the runtime (`__TAURI_INTERNALS__`) and routes every command either to the Tauri IPC bridge (desktop, unchanged) or to `src/lib/webApi.ts` (Web). Both stores call the unified `invoke`, so the same components render in both builds.
- Web data source is a static catalogue (`public/catalog/index.json` + `public/catalog/skills/<id>.md`), generated by `scripts/generate-catalog.mjs` from committed sources under `web-catalog/skills/<id>/SKILL.md` (single-line YAML front matter; execution declarations are ignored). 8 example Skills seed the catalogue.
- Web build is read-only: no local scan, dependency check, execution, import/export, backup, AI categorization, or tags. Those commands fail closed in the web data layer and their UI is hidden. Execution remains desktop/Local Agent only.
- `src/main.tsx` selects HashRouter on Web (shareable deep links on static hosts) and BrowserRouter in Tauri, and injects a Web-only CSP meta tag. `App.tsx` mounts `WebDashboard` on Web and drops Settings/ErrorLog/Conflicts routes.
- Web-only UI: `WebDashboard` page and `WebControls` (language/theme) in the sidebar; SkillDetail gains a copy-link share button and a read-only safety note; favourites/search-history/recent-views persist to localStorage. `vite.config.ts` uses relative `base` for sub-path hosting.
- Security: CSP injected on Web; react-markdown renders Markdown only (no raw HTML); highlightText escapes before dangerouslySetInnerHTML; SVG icons rendered via inert `<img>` data URI; no secrets stored.
- Verification: tsc --noEmit 0, lint 0 errors / 19 pre-existing warnings, `pnpm run build` 0 (2694 modules), cargo build 0, cargo test 48/48. Static-serve smoke test served index.html, catalog JSON (8 skills), and skill markdown. Real browser interaction QA remains external.
- Docs: `WEB.md` (scope, data source/update, deploy, security). Full acceptance per P1-5.
# Phase 8 — FTS5 Full-text Search & Search History / Recent Views

## Direction A: FTS5 Full-text Search

- **Architecture**: External content FTS5 virtual table (`skills_fts`) referencing `skills` table via `rowid`.
- **Tokenization**: `unicode61` — works well for both English and Chinese text.
- **Sync Strategy**: Rebuild entire index after bulk operations (`replace_all_skills`, `import_skills_from_json`). Rebuild also after individual `update_skill`. No per-row DELETE/INSERT — external content FTS5 does not support individual row manipulation reliably via `DELETE`.
- **`rebuild_fts_index()`**: Calls only `INSERT INTO skills_fts(skills_fts) VALUES('rebuild')` — no preceding `DELETE`, which caused SQLITE_CORRUPT on external content tables.
- **`query_skills`**: Search condition changed from `name LIKE ? OR description LIKE ?` to `skills.rowid IN (SELECT rowid FROM skills_fts WHERE skills_fts MATCH ?)`.
- **`search_suggestions`**: New Tauri command returning top-N matching skills for auto-complete.
- **Keyword Highlighting**: `highlightText()` utility in `lib/utils.ts` returns HTML with `<mark>` tags. Used in `SkillCard` via `dangerouslySetInnerHTML`. Source data is local files so XSS risk is acceptable.

## Direction B: Search History / Recent Views

- **Tables**: `search_history` (id, query, created_at) with max 50 entries. `recent_views` (id, skill_id FK, viewed_at) with max 30 entries.
- **`add_recent_view`**: Uses upsert pattern — if same `skill_id` exists, update `viewed_at`; otherwise INSERT.
- **`Dashboard`**: "Recently Viewed" section appears between favorites card and breakdown cards. Shows up to 6 mini-cards.
- **`SearchBar`**: Dropdown merges suggestions (top section) and search history (bottom section), separated by a divider. Glass effect via `backdrop-blur-xl`.
- **Entry Points**: Search history recorded on Enter key or suggestion/history click. Recent views recorded in `SkillDetail` via `useEffect` on `skill?.id`.

## FTS5 Caveats

- `rusqlite` needs both `bundled` and `vtab` features for FTS5 virtual table support.
- FTS5 MATCH syntax supports advanced operators (`"phrase"`, `+word`, `-word`, `AND`, `OR`).
- Simple word queries work directly. For very short single letters, FTS5 may return empty results — `unicode61` tokenizer min token size is 1 by default.
- Tests use in-memory FTS5 setup without the initial rebuild (rebuild happens via `replace_all_skills`).

# Phase 8.2 — Tag System

- **Tables**: \	ags\ (id, name UNIQUE, color, created_at) + \skill_tags\ (skill_id, tag_id, PRIMARY KEY). Created in \init_db()\ after FTS5 tables.
- **Backend**: 6 new db functions (create_tag, delete_tag, get_all_tags, assign_tag, remove_tag, get_skill_tags) + 6 new Tauri Commands (registered in \generate_handler![]\, now 31 total).
- **\SkillQuery\**: Extended with \	ag_ids: Option<Vec<i64>>\ — OR-logic filtering via subquery on \skill_tags\.
- **Frontend**: TagBadge (colored pill), TagManager (dialog for assign/remove/create), tag cloud on Dashboard, tag filter in FilterBar dropdown, batch tag add in BatchOperationBar.
- **Skills table unchanged** (10 columns) — tags stored in separate association table.
- **i18n**: 15 new keys in both en.json and zh.json for tag-related UI text.

## Phase 8.2 Pitfalls

### 1. SQLite schema 初始化问题
- **execute_batch 拆分**：多语句 execute_batch 在某些 rusqlite 版本上有解析问题，改为独立的 conn.execute() 更可靠。
- **CREATE INDEX 必须在列创建之后**：idx_skills_favorite 建在 avorite 列被 ALTER TABLE ADD COLUMN 之前，删库重建时会崩溃。所有依赖后期 ADD COLUMN 的索引必须移到 ADD COLUMN 之后。

### 2. 数据库列名被污染
- skill_tags 表不知什么原因混进了 	ag 列（而非 	ag_id），导致 INSERT 报 NOT NULL constraint failed: skill_tags.tag。
- 解决：在 init_db 中加 has_bad_tag 检测，发现 	ag 列存在时直接 DROP TABLE 重建。

### 3. Tauri v2 参数名转换
- Tauri v2 命令参数名默认要求 camelCase（前端），Rust 端用 snake_case 会被自动转换。
- 例如：Rust skill_id: String → 前端发 { skillId } 而不是 { skill_id }。
- struct 字段（如 AssignTagRequest { skill_id, tag_id }）保持 snake_case。

### 4. Store actions 的 async 错误处理
- Store action 内部 catch 后 set({ error }) 再 	hrow e，这样调用方可以 catch 并显示错误。
- 如果只 set({ error }) 不 throw，调用方会以为操作成功。
- TagManager 的 onClick={async () => { try { await onAssign() } catch(e) { showError(e) } }} 模式是推荐的。

## Phase 8.3b — Categorization Conflict Remediation

- Categorization history and `skills.category` are written through `rusqlite::Transaction`; a missing skill produces an error and automatic rollback instead of leaving an open transaction.
- Conflict list and count use the same `ROW_NUMBER()` CTE, ordered by `created_at DESC, id DESC`, so Dashboard totals and list contents share one rule.
- The Tauri contract is `resolve_conflicts(ResolveConflictsRequest)`; the frontend sends all selected resolutions in one invoke call while the backend commits each skill independently.
- Dashboard refreshes conflict count on mount and immediately after AI categorization finishes, keeping both the conflict card and sidebar glow current without reloading.
- Focused database coverage includes empty history, conflict detection, manual resolution, rollback, audit ordering, and a 5,000-skill performance scenario.
- Live DeepSeek end-to-end verification still requires runtime API configuration; no secret values belong in project files or memory.
- A conflict is resolved by any history entry newer than the latest AI result, even when the manual choice keeps that same AI category. Comparing only `skills.category` cannot distinguish “unreviewed” from “confirmed new.”
- Historical reasons are immutable audit text. The conflict UI suppresses legacy reasons that do not match the current UI language and shows a localized explanation; new reasons follow `settings.language` at categorization time.
- `idx_categorization_history_skill_order` supports both latest-history checks and the 5,000-skill conflict performance target.

### 5. 获取 skill tags 改用本地 state 操作
- get_skill_tags 有 SQL 子查询问题，改为在 ssignTag 中用 get() 读取 llTags 找到对应 tag 对象，手动追加到 skillTags 数组。

### Phase 8.5A — Safe Skill Execution Foundation
- `parser.rs` accepts only explicit `execution` YAML front matter; Markdown code blocks are never inferred as commands.
- Execution declarations validate command, string args, relative non-traversing working directory, 1–3600 second timeout, and mandatory confirmation.
- `prepare_skill_execution` returns a non-executable preview. Real process execution remains disabled until an allowlist and minimal capability policy are defined.

### Phase 8.5B — Custom Theme Foundation
- Custom themes reuse `custom_primary` and `custom_background`; no settings migration or dependency was added.
- `src/lib/theme.ts` validates six-digit hex colors, computes luminance/foreground colors, and defines six static presets.
- Settings changes apply immediately for preview; only `saveSettings` persists them. Switching away from custom removes inline CSS overrides.

### Phase 8.5C — Updater Preparation
- Official Tauri v2 updater API was checked; the required plugin is not installed because repository URL, signed endpoint, public key, and release permissions are not confirmed.
- Settings now shows the running version and an explicit unavailable state instead of pretending an update check succeeded.
- No updater permission, endpoint, signing key, workflow, or release upload was added.

### Phase 8.5C — GitHub Release configuration
- Repository confirmed as `https://github.com/yyr-465/SkillHubs`; production target is Windows x64 stable releases.
- Tauri updater public key and GitHub Releases `latest.json` endpoint are configured in `src-tauri/tauri.conf.json`.
- Updater signing uses `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` GitHub Actions secrets; secret values are not stored in the repository.
- `.github/workflows/release.yml` builds signed Windows artifacts on `v*.*.*` tags with `contents: write` permission.
- The updater plugin is enabled in both Rust and frontend. Real release verification still requires pushing the workflow and publishing a tagged GitHub Release.

### Project Progress Prompt
- `PROJECT_PROGRESS_PROMPT.md` consolidates completed capabilities, architectural reasoning, unresolved risks, priorities, and a reusable Phase X development prompt.
- The document distinguishes configured update infrastructure from real release verification and keeps safe skill execution disabled until an allowlist and capability policy exist.

### Phase 8.5A — Exit Cleanup

- `RunEvent::ExitRequested` invokes `ExecutionManager::kill_all()` through `AppState`.
- Windows managed processes are assigned to a native Job Object by PID; termination therefore covers descendants such as `git cat-file --batch` and helper processes.
- Cleanup emits start, per-process, and finished messages to stderr for runtime verification.
- Cargo checks and all 37 backend tests pass; real desktop exit verification still requires running the packaged app and checking `tasklist`.

## Phase 9 — Safe Skill Execution Minimum Loop

- Added an explicit `execute_skill` request requiring user confirmation; Markdown code blocks remain non-executable.
- The first execution policy is intentionally narrow: only `echo`, `python`, `python3`, and `node` are accepted, shell metacharacters are rejected, and commands are started without a shell.
- Working directories are limited to the Skill source directory or a validated single-level relative child; process timeout follows the declaration and stdout/stderr are capped at 16 KiB in the returned result.
- Every completed or timed-out execution writes an `execution_audit` row. Start failures and user cancellation do not execute a process and are returned as explicit errors.
- Skill detail now exposes the action after a confirmation preview. This is a minimum closed loop, not a general shell runner; broader capabilities still require a reviewed allowlist and policy.

### Phase 9 — Execution Process Ownership Fix

- `ExecutionManager` retains each `ManagedProcess` in its registry after the worker finishes; only the child handle may be consumed by normal output collection.
- `ManagedProcess` retains its `ProcessGroup` until `kill_all()` clears the registry, and cleanup safely handles processes whose child handle was already consumed.
- Regression coverage verifies a finished execution remains registered until cleanup and is then removed.

### Phase 8.5A — Async lock contention fix

- `ExecutionHandle` owns `ManagedProcess` directly; process waiting no longer holds a manager-level async mutex across `await`.
- `ManagedProcess` extracts its child from a short-lived async mutex before waiting, while `kill_all()` terminates the retained Windows Job Object directly.
- Regression tests cover cleanup during a long-running execution and Windows job-tree cleanup; Rust checks and 40 backend tests pass.

### Phase 8.5A — Final Exit Cleanup Status: COMPLETE

- Real Windows desktop QA passed with Tauri 2.11.4 using `pnpm tauri dev`.
- Test skill: `qa-execution-git-long`.
- Three `git.exe` processes were observed while the skill was running.
- Closing the Tauri application triggered `ExitRequested` cleanup and terminated the complete process tree through the Windows Job Object.
- `tasklist | findstr git.exe` returned no remaining process.
- Phase 8.5A Release Gate is complete; no remaining issues are recorded.

### Phase 8.5B — Theme Hardening

- `src/lib/theme.ts` accepts only normalized hex, rgb, and hsl colors; CSS keywords, variables, URLs, and injection strings are rejected.
- Custom theme preview rejects invalid color input, exposes a user-visible error, validates primary contrast before persistence, and supports restoring the saved baseline through cancel.
- Custom mode injects the complete theme variable set and removes all custom overrides when switching to system, light, or dark.
- Frontend type check, production build, and focused theme parser/contrast tests pass. Lint remains warning-only due to pre-existing project warnings.
- Real Tauri window QA completed on Windows: system, light, dark, and custom modes were exercised; all six presets were visible; Settings was checked at normal and 760px narrow window sizes. No overflow, cutoff, overlap, broken border, or unreadable text was observed. The dev process tree was closed after verification.
### Phase 8.5C — Updater Hardening

- Added the exact frontend and Rust process plugin version `2.3.1` to support relaunch after update installation.
- Update handling now models checking, availability, downloading, ready-to-install, installing, installed, cancelled, and failed states, with coarse network/signature/download error classification.
- Settings exposes download progress and an explicit install-and-restart action. Signature verification remains enabled through the configured Tauri updater public key and endpoint.
- Release workflow now pins `tauri-apps/tauri-action@v2`; signing inputs remain GitHub Actions secret references only.
- Verification passed for TypeScript, production build, Rust check, and 40 Rust tests. Real GitHub Release publication, signed artifact verification, clean-machine upgrade, and data-preservation QA remain pending.

### Phase 8.5C — v0.1.2 no-update copy fix

- `settings.updateUnavailable` now means the updater check returned no available release: English uses `You are using the latest version.` and Chinese uses `当前已是最新版本`.
- The fix release version is `0.1.2`, aligned across package, Cargo, Cargo lock, and Tauri configuration.
- This change does not alter updater endpoints, signing configuration, versions, database behavior, or release artifacts.
- Local TypeScript, lint, production build, Rust build, and 40 Rust tests pass. Windows VM failure-mode testing and public Release verification remain external QA tasks.

### Phase 8.5C — v0.1.3 network error UX

- Update-check connection failures are classified as `network`; download failures remain `download_interrupted`.
- Settings displays localized, actionable messages instead of raw updater errors and changes the check action to `Retry` after failure or cancellation.
- The version is aligned at `0.1.3`; TypeScript, lint, production build, Rust build, and 40 Rust tests pass before release.

### Phase 8.5C — v0.1.4 updater failure QA

- An isolated QA app identifier and manifest exercise a real mismatched-signature failure without changing the production endpoint or public key.
- Update download and install failures now use localized actionable messages instead of raw plugin errors.
- Downloading exposes a cancel action that freezes progress, closes updater resources, records `cancelled`, and prevents transition to install. The upstream updater API has no native abort token, so transport-level cancellation remains a plugin limitation.
- `v0.1.5` is a version-only signed QA target used to test the `v0.1.4` interruption and cancellation behavior.

### Phase 8.5C — Windows updater acceptance results

- Signed upgrades `0.1.1 → 0.1.2`, `0.1.2 → 0.1.3`, `0.1.3 → 0.1.4`, and `0.1.4 → 0.1.5` completed with automatic restart.
- `0.1.5` reports `当前已是最新版本`; network failure, mismatched signature, interrupted download, user cancellation, and retry paths showed localized actionable states.
- Interrupted and cancelled downloads never exposed the install action. Signature failure used an isolated app identifier and mismatched valid signature; the temporary endpoint and QA config were removed after testing.
- Three test Skills, three categories, one favorite, and saved language/theme settings remained intact and readable after upgrades.
- Update UI passed dark/light and minimum-window checks with no observed clipping, overlap, obscured action, or unreadable state.

### Phase 9 — Security closure audit (2026-07-19)

- Fixed a backend confirmation gap: `start_skill_execution` now requires `confirmed: true`, and the frontend sends it only from the confirmation action.
- Terminal execution records are no longer overwritten by stale completion work; stdout/stderr are capped at 16 KiB with typed truncation flags.
- Frontend type check, lint, production build, and Rust build pass. Rust tests have 39 passes and one environment-sensitive Windows assertion failure that checks for any system-wide `git.exe`.
- Phase 9 remains `Implementation Complete / Verification Pending`: execution audit wiring, Windows x64 runtime matrix, and Desktop Visual QA remain required before `COMPLETE`.

### Phase 9 — Execution audit wiring (2026-07-19)

- `ExecutionManager` receives the shared SQLite connection and writes one sanitized `execution_audit` row per terminal execution.
- An internal `audit_written` guard prevents cancellation, timeout, shutdown, or stale completion paths from writing twice.
- Audit detail is fixed safe text; command is already allowlist-validated and no args, environment, or paths are persisted.
- Windows cleanup coverage no longer uses a machine-wide process-name assertion; it checks the specific execution registry entry after cleanup.
- Local Rust tests pass 40/40. Packaged Windows x64 runtime and Desktop Visual QA are still pending, so Phase 9 is not COMPLETE.

### Phase 9 — Host verification update (2026-07-26)

- Host `pnpm exec tsc --noEmit`, `pnpm run lint`, `pnpm run build`, `cargo build`, and `cargo test` all pass.
- Rust tests remain 40/40; lint and Rust warnings are non-blocking existing warnings.
- No host-side verification blocker remains. Windows x64 runtime execution and Desktop Visual QA are still external gates.

### Phase 9 — Narrow execution UI fix (2026-07-26)

- Execution dialog now uses viewport-aware sizing with horizontal overflow hidden and wrapping preview fields for narrow windows.
- Terminal execution results now expose an explicit Retry action that resets the old result and requests a fresh confirmation preview before creating a new execution.
- TypeScript check, lint, and production build pass. VM revalidation of narrow layout and Retry remains pending.

### Phase 9 — COMPLETE (2026-07-30)

- Windows x64 QA passed success, non-zero failure, timeout, cancellation, Retry, and application-exit cleanup using a managed `git.exe` test execution.
- No managed `git.exe` remained after cancellation or application exit.
- Retry produced a different execution ID, confirming a new execution instead of reusing stale state.
- Execution UI passed dark, light, full-width, and narrow-window checks after viewport-aware dialog sizing was corrected.
- Long stderr remained scrollable and did not break the result layout.
- Focused audit coverage verifies one terminal audit row and sanitized spawn-failure detail without internal paths.
- Host TypeScript, lint, production build, and Rust checks pass; Rust tests pass 42/42.
- Phase 9 release gate is complete.

### Phase 10 — Production signing workflow (2026-07-30)

- Production release workflow now builds Tauri updater artifacts before publishing, signs Windows `.exe` and `.msi` files through Azure Artifact Signing with SHA-256 and RFC3161 timestamping, verifies Authenticode status, validates `latest.json`, and only then uploads the release assets.
- Updater key continuity is preserved: the existing public key and endpoint were not changed. Updater private key and Azure signing configuration remain GitHub Actions secret references only.
- The production release gate cannot be completed locally without the configured Azure signing account/certificate profile and GitHub Actions permissions; unsigned local QA must remain separate from production release generation.
- Public baseline audit of GitHub Release `v0.1.5` found NSIS and MSI installers with Authenticode status `NotSigned`; the release had updater `.sig` files and `latest.json` but did not satisfy the Windows publisher-signature gate.
- GitHub CLI is not installed or authenticated in the local environment, so Actions secret names and workflow-run status cannot be inspected through `gh`; public Release metadata was checked without reading any secret.
- Authenticode changes installer bytes, so the workflow must regenerate the Tauri updater `.sig` files after Authenticode and update `latest.json` from those final signatures. This ordering was added to prevent a release that passes one signature layer while failing the other.
- `pnpm run tauri:build:qa` completed locally without updater signing secrets and produced exactly two visibly labeled `SkillHub QA` installers. Both were intentionally `NotSigned`, and no QA `.sig` or `latest.json` was generated.
- Production release creates `SHA256SUMS.txt` from the final Authenticode-signed and updater-signed artifact set and uploads it with generated release notes.
- The existing updater key pair stored in GitHub Actions was verified by a manual continuity workflow: it successfully signed a challenge and its key ID matched the public key embedded in `tauri.conf.json`.
- The original local updater private-key password could not be recovered. A replacement key pair was generated outside the repository with a new recoverable password, its public/private continuity was verified, and an offline encrypted private-key copy was restored from removable media and used successfully to sign a challenge.
- The active updater public key and GitHub signing secrets remain unchanged. The replacement key must not become active until an old-key-signed bridge release has been installed by existing clients.
- Azure Artifact Signing Public Trust is not an available enrollment path for the current maintainer. SignPath Foundation free OSS code signing was selected for Authenticode instead.
- The Azure-based release workflow was a superseded local prototype and was removed from the active workflow. Until SignPath onboarding is complete, the release workflow deliberately fails every version-tag run before build or publication.
- `README.md`, `PRIVACY.md`, and `CODE_SIGNING_POLICY.md` now document the product, network behavior, uninstallation, signing roles, release provenance, and SignPath Foundation policy requirements without containing secret values.
- GitHub MFA was enabled for the maintainer, the latest public release page was updated with the required code-signing and privacy-policy links, and the SignPath Foundation OSS application was submitted on 2026-07-30.
- SignPath Foundation rejected the application on 2026-08-05 because the project does not yet have enough external trust and visibility signals (community adoption, independent references, or institutional backing). Do not reapply until those signals have materially improved, and never manufacture engagement. The release workflow must remain fail-closed in the meantime.

### SkillHub 1.0.0 public-release roadmap (2026-07-30)

- `可公开发布的正式版剩余路线.md` is the source of truth for the remaining path to Windows x64 public release.
- The roadmap sequences production signing, first-run diagnostics, backup/recovery, stability/security QA, and the 1.0.0 release candidate as Phases 10–14.
- Public release requires all release gates; implementation without external signing, clean-VM upgrade, recovery, and final RC evidence remains `Implementation Complete / Verification Pending`.

### Phase 11 progress (2026-08-01)

- Added optional `skill_directory` settings and recursive configured-directory scanning.
- Added first-use empty Dashboard onboarding and a Settings environment diagnostics action.
- Execution preparation now checks allowlisted executables before spawn and reports missing dependencies.
- Added a documentation-only bundled sample Skill under `public/sample-skill/SKILL.md`.

### Phase 11 — Desktop QA findings (2026-08-03)

- Dashboard now keeps a visible `Change directory` action when Skills exist and provides `Clear directory` to safely return to the unconfigured onboarding state without deleting Skill files.
- Selected-directory state is explicit but path-safe: the UI says a Skill directory is selected and does not expose its absolute path.
- Skill-detail source metadata no longer renders an absolute source path; it shows a generic configured-directory label instead.
- Execution preflight error dialogs reuse the Edit Skill modal backdrop/card treatment, keeping background content unreadable; missing executable copy is bilingual and instructs users to install or configure PATH.
- Real desktop QA passed for unconfigured, missing directory, empty directory, invalid SKILL.md, Git-missing and other-allowlist-missing preflight. The remaining VM/permission/network scenarios are tracked in `qa/phase-11/PHASE11-QA-REPORT.md`.

### Phase 11 — Continuation verification (2026-08-05)

- Database initialization now falls back to a full in-memory schema when an isolated QA database cannot be opened; scan errors use a localized, path-safe storage message.
- Scanner accepts a selected Skill folder whose root contains `SKILL.md`; the regression test and real clean-VM Desktop run both confirmed discovery of the first real Skill.
- Real Desktop evidence now covers unreadable-directory, database-not-writable, updater-unavailable, and 760px narrow-window checks. The clean VM displayed one real Skill in under one minute, confirmed by the user, so the <=5 minute requirement passes.
- The narrow-window acceptance contract was clarified on 2026-08-07: QA targets the application's declared minimum supported width (approximately 900px content width), not an exact 760px viewport. Light and dark minimum-width Desktop evidence passed.
- Rust tests pass 43/43 after the scanner and database changes; TypeScript, build, lint, and Rust build remain passing with existing warnings only.

### Public product strategy (2026-08-07)

- Because free Windows code signing is currently unavailable and the SignPath Foundation application was rejected for insufficient external trust signals, the project will prioritize core product quality and a free Web MVP before paying for an independent domain, code signing, or formal desktop distribution.
- The public sequence is: core experience → free Web version → open-source documentation → real users, feedback, and STARs → domain/signing/formal release investment.
- STAR is an exposure signal, not the sole success criterion; do not manufacture engagement. Web should focus on public browsing, search, detail, categorization, sharing, and documentation, while local scanning, dependency checks, and execution remain desktop/Local Agent responsibilities.
# Phase 12 — Data backup, restore & migration safety (2026-08-08)

- **New module**: `src-tauri/src/backup.rs` — versioned backup format (format id `skillhub-backup`, version 1), full backup/restore/preview, validation, and unit tests.
- **Backup contents**: skills metadata (including category + favorite columns), tags + name-based associations, search history, recent views, categorization history, execution audit, and settings. `api_key` is deliberately excluded from the `settings` section.
- **Restore**: parse + validate (format, version, count/string bounds, required id/name) before any write; the multi-table write runs in a single rusqlite transaction and rolls back fully on failure. Idempotent via natural-key dedupe (INSERT OR IGNORE / WHERE NOT EXISTS) so a repeat restore creates no duplicate associations or audit rows.
- **Restore UI**: Settings → Backup & Restore with Create backup, Restore from backup, and Verify database. Restore shows a preview (counts per section + warnings) and requires explicit confirmation.
- **Skills upsert detail**: skills are restored with `INSERT ... ON CONFLICT(id) DO UPDATE`, NOT `INSERT OR REPLACE` — the latter deletes the existing row and (with the bundled SQLite's default foreign-key cascade) wipes dependent associations and changes rowid, breaking idempotency. This was caught by the idempotency test.
- **Corruption/migration detection**: `db::init_db` now runs `PRAGMA integrity_check` and `PRAGMA user_version`; a newer schema is refused. Before any migration it copies the raw file to `skills.db.pre-migrate-<ts>.bak`, and on a corrupt/unreadable startup it preserves `skills.db.corrupt-<ts>.bak` before the in-memory fallback.
- **Schema versioning**: `CURRENT_SCHEMA_VERSION = 1` tracked via `PRAGMA user_version`; set at the end of `init_schema`.
- **New commands**: `backup_data`, `preview_restore`, `restore_data`, `verify_database`, `get_data_directory`. Diagnostics also gained a `database-integrity` item.
- **Docs**: `DATA_DIRECTORY.md` defines install/over-install/uninstall/rollback/machine-migration behavior and the backup format.
- **Verification**: `cargo test` 46/46 pass (3 new backup tests: round-trip counts+fields, idempotency, invalid-backup rejection with no writes). `pnpm exec tsc --noEmit` exit 0.
- **KNOWN ISSUE — RESOLVED (P0-1, react-router-dom build failure)**: the previously recorded `pnpm run build` failure is fixed. Actual root cause was NOT a broken `react-router-dom` tarball but the robocopy de-referenced `node_modules`: every pnpm symlink/junction (top-level and nested) had been flattened into copies, so transitive re-exports (`react-router-dom` → `react-router`, `@tanstack/react-virtual` → `@tanstack/virtual-core`) and runtime imports (`vite` → `rolldown`) could not resolve because those transitive packages were missing at top level. Fix: re-hoisted all runtime packages to top-level `node_modules` (135 added; `@types/*` excluded — the only multi-version conflict `@types/unist@2/3` is type-only and irrelevant under `skipLibCheck` and at runtime). No version or `pnpm-lock.yaml` change was made. Verification: `pnpm exec tsc --noEmit` exit 0, `tsc -b` exit 0, `pnpm run build` exit 0 (vite built, 2690 modules), `pnpm run lint` 0 errors / 19 pre-existing warnings, `cargo build` exit 0, `cargo test` 46/46. Note: under the DSH sandbox, `vite build`'s `exec("net use")` realpath optimization hits the named-pipe EPERM boundary and needs full-access; in a normal environment plain `pnpm run build` passes.

# P0-2 — Network availability re-check

- The prior "本机无网络" (no network) assumption is WRONG. Network IS available through Node.js/pnpm: `pnpm ping` returns PONG for `https://registry.npmjs.org/` and `https://registry.npmmirror.com/`; `pnpm view react-router` fetched `8.3.0`; a throwaway `pnpm add picocolors@1.1.1` completed the full pipeline (download → store → link) in 1.4s; Node `fetch` to `api.github.com`/`github.com` returned HTTP 200.
- The false "offline" impression came from two NON-network artifacts: `curl.exe` fails with `schannel: SEC_E_NO_CREDENTIALS` (TLS credential issue — DNS/TCP resolve and connect fine), and `npm` fails with sandbox `EPERM` writing `%LOCALAPPDATA%\npm-cache\_cacache`. Neither is a network outage.
- All offline stores/caches are empty (project `.pnpm-store`, `%LOCALAPPDATA%\pnpm-cache` (metadata only, no tarballs), `npm-cache\_cacache`, the migrated project backup's `.pnpm-store`), so a true offline `pnpm install --offline` would still fail; but online `pnpm install` works, so offline recovery is unnecessary for new/changed deps.
- Default registry: `https://registry.npmjs.org/`; mirror `https://registry.npmmirror.com` also reachable.

# Phase 12 — Sign-off wrap-up (P1-3)

- `pnpm run build` now passes after the P0-1 fix (`tsc -b && vite build` exit 0), clearing the last Phase 12 blocker; `cargo test` is 47/47 after adding `backup::tests::rescan_repaints_source_path_and_preserves_metadata`.
- Machine-migration repoint is now regression-covered: after restore, `replace_all_skills` upserts by skill id and updates `source_path` to the re-scanned local path while preserving `favorite` (not in the upsert column set), tags (separate table), and the saved category when the re-scan finds none (`category = COALESCE(NULLIF(excluded.category,''), skills.category)`). The `INSERT ... ON CONFLICT(id) DO UPDATE` idempotent design is unchanged; no `INSERT OR REPLACE` was reintroduced, and `api_key` remains excluded from backup/settings.
- Phase 12 is sign-off ready; the Phase 13 pre-check (all Required Checks passing) is unblocked.

# P0-1 / P1-3 — Remaining risks (剩余风险)

- **P0-1-R1 (node_modules 非标准结构)**: the build fix used a flat re-hoist of runtime packages to top-level `node_modules` instead of restoring pnpm's canonical symlink/junction layout. It builds and tests cleanly today, but any future `pnpm install` (dependency-tree change) should run `pnpm install --frozen-lockfile` (network is available per P0-2) to restore the canonical layout; do not keep hand-editing `node_modules`.
- **P0-1-R2 (`@types/*` 未提升)**: the flat hoist excluded all `@types/*` because `@types/unist` exists in two versions (2.0.11 / 3.0.3); type-checking currently relies on `skipLibCheck: true`. If `skipLibCheck` is ever disabled, transitive `@types/*` resolution may break — prefer a canonical `pnpm install` over disabling `skipLibCheck`.
- **P0-1-R3 (环境注意, 非缺陷)**: under the DSH sandbox, `vite build`'s `exec("net use")` realpath optimization hits the named-pipe EPERM boundary and needs full-access; in a normal environment `pnpm run build` passes.
- **P1-3-R4 (桌面 UI 验证)**: machine-migration repoint is covered by a backend regression test, but the actual desktop UI flow (Settings → change directory → re-scan → repoint, bilingual / dark / light / narrow window) is external QA not exercised in this sandbox (no GUI).
- **P1-3-R5 (skill_directory 重指向 UX 契约)**: after a migrated restore, `settings.skill_directory` still holds the old machine's path; the user must re-select a directory through the UI (no manual DB/JSON editing). This contract needs real-desktop verification. Source: `总结/phase12总结.md` 已知边界.

# Phase 13 — Stability, security & real-data QA (COMPLETE)

- All Required Checks pass: tsc --noEmit 0, tsc -b 0, lint 0 errors / 19 warnings, build 0 (vite 2690 modules), cargo build 0, cargo test 48/48 (added `test_representative_5000_skill_search_filter_tags`).
- Security fixes (P1): (1) `SkillIcon` SVG icons were injected via `dangerouslySetInnerHTML` without escaping — a malicious SKILL.md SVG could run script; now rendered through an inert `<img data:image/svg+xml>` data URI. (2) `tauri.conf.json` CSP was `null`; set a conservative CSP (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: http:; connect-src 'self' ipc: http://ipc.localhost; font-src 'self' data:; object-src 'none'`) — runtime needs desktop verification. (3) capabilities `fs` scope narrowed from `$HOME/**`+`$APPDATA/**` to `$DESKTOP/**`+`$DOCUMENT/**`+`$DOWNLOAD/**`.
- Supply chain: `js-yaml` 5.2.1→5.3.0 (DoS on untrusted SKILL.md YAML), `react-router-dom` 7.18.1→7.18.2 (RSC CSRF; SPA unaffected but bumped). Remaining `pnpm audit` findings are build-time transitive deps (nanoid via vite→postcss, postcss via vite) — P2, cleared on a future vite/@tailwindcss refresh, not runtime.
- **Real pnpm store found**: `D:\.pnpm-store\v11` (~1.5GB, full content) is the original store — the earlier P0-2 "store empty" was wrong (it looked at the wrong `.pnpm-store`). The dependency upgrade used `pnpm install --store-dir "D:\.pnpm-store\v11"`, which ALSO restored the canonical node_modules (resolves P0-1 R1 flat-hoist).
- i18n parity verified: en/zh 310/310 keys, no missing, no empty. Error sanitization: no path leakage found. Concurrency model sound (DbState `Arc<Mutex<Connection>>`, categorizer `AtomicBool` guard, ExecutionManager `Mutex` registry + Windows Job Object tree cleanup), covered by existing tests.
- P2 dispositions recorded in `qa/phase-13/PHASE13-QA-REPORT.md`: keyboard accessibility partial (no dialog-level Escape), no explicit multi-threaded concurrency stress test, build-time deps (nanoid/postcss).

# 会话进度快照（Session Progress Snapshot）

## 今天已完成
- **P0-1**：修复 `pnpm run build` 失败（react-router 类型错误）。根因是 robocopy 解引用破坏了 pnpm symlink 结构；最终通过 `pnpm install --store-dir "D:\.pnpm-store\v11"` 恢复 canonical node_modules。
- **P0-2**：确认网络实际可用（pnpm/npm/GitHub 均可达，PONG）；纠正"无网络"误判（curl schannel / npm EPERM 均非断网）；发现真实 store `D:\.pnpm-store\v11`（~1.5GB）。
- **P1-3**：Phase 12 收尾，新增 `rescan_repaints_source_path_and_preserves_metadata` 回归测试，换机重指向（重扫描后 source_path 重指向 + 保留分类/标签/收藏）验证通过。
- **剩余风险**：写入 MEMORY（P0-1-R1~R3、P1-3-R4/R5），新建 `解决剩余风险Prompts.md`（含解决 Prompt）。
- **Phase 13**：全部 Required Checks 通过（cargo test 48/48）；修复 4 个 P1（SkillIcon SVG XSS、CSP null、fs 权限过宽、js-yaml DoS）+ react-router P2；新增 5000 数据集测试；输出 `qa/phase-13/PHASE13-QA-REPORT.md`。

## 当前状态
- Phase 11 PASS（既定）、Phase 12 可签收、Phase 13 COMPLETE。
- 所有 Required Checks 通过（tsc / lint / build / cargo build / cargo test 48/48）。
- 无 P0/P1 缺陷；P2 均有处置结论。
- 遗留外部 QA：桌面 GUI（CSP 运行时、换机重指向 UI、主题/键盘视觉）需真实 Tauri 环境。

## 明天待办（建议顺序）
1. **P1-5 Web MVP** —— 战略最高优先级，独立于桌面签名，可立即开始（数据层抽象 + 静态 catalog + 免费托管）。
2. **P2-6 / P2-7 / P2-8**（签名/密钥）—— 依赖外部条件（SignPath 被拒），未满足时保持 fail-closed、如实标 BLOCKED。
3. **桌面 GUI 外部 QA**（CSP 运行时验证、换机重指向 UI 视觉交互）—— 有真实 Tauri 环境时做。

# P3-9 — 清理遗留 QA 夹具（COMPLETE，2026-08-18）

- 删除 qa/phase-11/fixtures/db-not-writable-profile/ 整个夹具树（内含 0 字节 skills.db，带 DELL:(DENY)(W) DENY-write ACE）。
- 删除方式：cmd /c rd /s /q（PowerShell Remove-Item 会被 DENY-write ACE 拒绝——删除前需写权限清属性；rd 走目录 DELETE_CHILD，不受影响）。
- 验证：qa/phase-11/fixtures/ 为空（目录保留，符合项目约定）；git status 无新增改动（qa/ 本就 untracked，59 条未提交条目数不变）；工作区内无其他 skills.db（正式数据库在 %APPDATA%，未受影响，未触碰任何 ACL）。
- 观察（未处理，不在 P3-9 范围）：工作区根目录（SkillHub 仓库之外）还遗留一份 phase-11 的 text-audit.md 零散副本，是迁移时带出的，不在 P3-9 范围内。

# 会话进度快照（2026-08-18）

## 今天已完成

- **P3-9**：清理遗留 QA 夹具（删除 qa/phase-11/fixtures/db-not-writable-profile/，含 0 字节 skills.db + DENY-write ACE）。PowerShell Remove-Item 被 DENY-write ACE 拒绝，改用 cmd /c rd /s /q 成功；fixtures 目录保持为空；git 状态无新增改动。
- **提交 59 条未提交改动**：按主题拆成 4 个 commit（onboarding / backup / security / web），删除 3 个一次性 QA 导入 json（qa-skill-*.json，grep 确认无任何引用），解除 tsconfig.app.tsbuildinfo 跟踪（*.tsbuildinfo 已在 .gitignore，属历史误跟踪；git rm --cached，文件留盘自动再生成）。
- **路径脱敏（chore: scrub）**：删除陈旧一次性修补脚本 .fix.py；清理 MEMORY.md、db.rs 注释、PHASE11-CONTINUATION-PROMPT、deploy-gh-pages.ps1 注释中的本机盘符路径（统一改为相对/通用表述）；MEMORY.md 顶部新增迁移说明（不含盘符）。全仓库 grep 验证 0 残留。
- **push 至 GitHub**：DSH 沙箱内 git 无法非交互取得凭据（named-pipe EPERM 阻断凭据提示脚本），由用户在自有终端 push 完成；仓库本地 config 已设 http.sslBackend=openssl（本机 schannel 损坏的既定 workaround，仅本地生效不提交）。
- **GitHub Pages 自动部署闭环**：pages.yml 首次运行失败（Pages Source 仍是分支部署，deploy-pages 需 GitHub Actions 源）；切换 Source 为 GitHub Actions 后重跑成功，后续 push main 自动部署。已验证站点 200、JS/CSS MIME 正确、catalog 8 个示例 Skill 完整。
- **P1-7 开始**：README 更新（Try it online 区块、Release status 补 Web MVP 状态、Web edition build & deploy 小节、Contributing 链接）；新建 CONTRIBUTING.md（开发环境、目录结构、Required Checks、Conventional-Commits 规范、安全规则：不提交 secret / 本机路径）。

## 当前状态

- 本地 main 领先远程 1 个 commit（600be1f docs: add CONTRIBUTING guide）待 push。
- 自动部署已启用：push main → pages.yml → GitHub Pages（Source 已切 GitHub Actions）。
- 旧目录（原 Codex 工作区）仍为备份：历史停在 30837f4、含当时未提交改动；勿从该目录 push，避免历史分叉。

## 明天待办（建议顺序）

1. push 待提交的 600be1f（docs: CONTRIBUTING），确认 pages.yml run 成功。
2. **P1-7 剩余**：README 配图（qa/phase-11/evidence/ 现成桌面截图 + Web 线上截图）；Quick start 首次使用小节。
3. **P3-12 技术债**（低优先级，可穿插）：筛选双写、chrono、TOCTOU、cargo fmt 等 11 项；其中 fs 权限（风险 7）若确认有缺口应优先。
4. **桌面 GUI 外部 QA**（CSP 运行时验证、换机重指向 UI 视觉交互）—— 有真实 Tauri 环境时做。
5. **P2-6 / P2-7 / P2-8**（签名/密钥）—— 仍 BLOCKED（SignPath 被拒，需真实信任信号，对应 P1-8 积累真实用户/反馈）。

# P1-7 后续 — README 截图待重传（2026-08-19）

- P1-7 配图相关 2 个 commit：dbd2ff7（README Quick start + 桌面截图）、8228e33（Web 版截图）——**已由用户 push 至远程**；仅 8115421（本次 MEMORY 记录）待 push。
- **用户检查发现**：当前 README 配图（docs/images/desktop-onboarding.png、desktop-first-skill.png、web-home.png）不是同一版本的照片，界面版本不一致，不能作为正式配图。
- **待办（A-3，用户决定留到最后处理，2026-08-19）**：后续重新上传同一版本的正确截图，替换 docs/images/ 下的图片并核对 README 引用；替换后提交 push 即可（README 引用不变）。

# P3-12 — 潜在风险与技术债处置（COMPLETE，2026-08-19）

来源：总结/8.3a潜在风险.md（7 项）+ 总结/8.3b潜在风险.md（4 项）= 11 项。结论：**2 项已修复，9 项接受并记录理由**。

## 已修复

| 项 | 内容 | 修复 | 验证 |
| --- | --- | --- | --- |
| 风险 7（P2，安全相关） | 打包导出依赖 plugin-fs mkdir，受 fs scope 约束；原用文件保存对话框选目录，基线目录（$DESKTOP/$DOCUMENT/$DOWNLOAD）之外 mkdir 会被 scope 拒绝且**静默失败**（仅 console.error） | ExportDialog.savePackage 改用 open({ directory: true, recursive: true }) 目录选择器（dialog 会动态放行所选目录递归子路径）；失败时显示双语错误 export.packageFailed（en/zh 各 +1 键） | tsc --noEmit 0、lint 0 错（19 既有警告）、pnpm run build 0 |
| 技术债 1（P1） | query_skills 内联筛选与 build_filter_conditions 双写（6 个条件逐字等价），新增筛选字段需同步两处 | query_skills 改为调用 build_filter_conditions()，共用同一代码路径 | cargo test 48/48，cargo build 无新增警告 |

## 接受并记录理由

| 项 | 内容 | 结论 |
| --- | --- | --- |
| 技术债 2 | 时间戳无 chrono；parse_ym 仅认 YYYY-MM，极端年份边界 | 接受：date_added 全部来自 SKILL.md front-matter，格式统一；format_timestamp 为标准 civil_from_days 算法，2020-2030 精确。数据源多样化时再引入 chrono |
| 技术债 3 | savePackage stat→mkdir TOCTOU | 接受：需用户在毫秒级连点两次导出才可能触发，手动场景不现实；自动定时导出时改 Rust 端 create_dir_all+重试 |
| 技术债 4 | CSV 前置 BOM 影响代码解析者 | 接受：Excel 中文兼容标准做法；未来如需纯 CSV 可加 no_bom 选项 |
| 技术债 5 | 报表描述截断硬编码 80 字符 | 接受：truncate 本身已参数化（max_len），80 是调用点展示权衡；可配置化推迟 |
| 技术债 6 | tags 逗号连接 | 接受：csv crate 自动给含逗号字段加引号，解析无副作用 |
| 技术债 8 | 8.3b 之前被旧版本覆盖的分类无历史记录 | 接受：历史数据缺口不可恢复，无需代码改动 |
| 技术债 9 | reason 依赖 DeepSeek 遵守 Reason: 格式 | 接受：不遵守时分类仍保存、理由为空（优雅降级）；已有语言回归测试 |
| 技术债 10 | DeepSeek 端到端验证依赖运行时配置 | 接受：外部门禁（P3-10），需用户提供运行时 API 配置；代码无改动 |
| 技术债 11 | cargo fmt --check 大量差异 | 接受：实测 196 处 hunk / 12 个源文件，全仓格式化产生巨大无关 diff；推迟到 Phase 14 RC 前作为独立格式化提交 |

## 遗留外部验证

- 风险 7 修复的桌面运行时行为（Windows 下目录选择器 + scope 放行）需真实 Tauri 环境 QA（本沙箱无 GUI）。
- 本次改动 4 文件：ExportDialog/index.tsx、i18n/en.json、i18n/zh.json、src-tauri/src/db.rs。

# P1-6 文档交付物（部分完成，2026-08-19）

- 已交付（不依赖签名）：.github/ISSUE_TEMPLATE（bug_report / feature_request / config.yml）、SECURITY.md、docs/installation.md、docs/getting-started.md、docs/safe-execution.md、docs/backup-restore.md、docs/known-limitations.md、docs/release-notes-template.md；README 新增 Documentation 链接区（内部链接已验证）。
- 待签名门禁解锁后才可完成：1.0.0 RC 生成与干净 VM 端到端验收（Phase 14 其余部分）。
- 提交：1dd023a（issue 模板 + SECURITY）、e92686e（用户文档 + README 链接区）；本地领先远程 6 个 commit 待 push。
# P2-8 — SignPath 重申请门槛清单（产出，2026-08-19）

- 已产出 `docs/signpath-readiness.md`：信号清单（A 社区采用 / B 独立引用 / C 机构背书 / D 项目健康度）+ 建议阈值 + 硬性门槛 H1-H4 + 重新申请明确时机 + 季度复核机制。
- GitHub API 实测基线（2026-08-19）：stars 0 / forks 0 / open issues 0 / subscribers 0；仓库活跃（当日有 push）、MIT、wiki 开启、资料与 CI 齐备。
- 结论：外部可见度为零，当前不具重新申请条件；预计需数月真实积累（A3 ≥ 3 外部 issue/讨论 或 B1 ≥ 2 独立引用 + H1-H4 全满足）。
- 下一次季度复核：2026-11-30。
# 会话进度快照（2026-08-19）

## 今天已完成

- **P1-7 收尾**：Quick start + 桌面截图 + Web 截图已 push（dbd2ff7、8228e33）；截图版本不一致问题记录为 A-3（用户决定留到最后处理）。
- **P3-12 全部处置**：11 项中 2 项修复（风险 7 导出目录选择器 + 双语错误提示；技术债 1 筛选条件去重，净删 62 行），9 项接受并记录理由；cargo test 48/48、tsc/lint/build 全过。
- **P1-6 文档交付物（A-1）**：issue 模板 + SECURITY.md + 6 篇用户文档 + release notes 模板 + README Documentation 区（已 push）。
- **P2-8 门槛清单（A-2）**：docs/signpath-readiness.md，GitHub API 实测基线（stars/forks/issues 全 0）。
- **B 类桌面 QA 清单**：qa/desktop-qa-checklist.md（8 节：CSP/换机重指向/主题键盘/导出备份/5000 数据集/执行回归/DeepSeek 端到端/归档）。

## 当前状态

- 本地领先远程 3 个 commit 待 push：8fc61ff（P2-8 清单）、e5c3f39（A-3 标记）、qa/desktop-qa-checklist.md + 本快照（见下）。
- 沙箱内可独立推进的工作已全部完成；剩余均需用户侧（截图、真实桌面 QA、DeepSeek API 配置）。

## 明天待办（建议顺序）

1. push 待提交 commit（8fc61ff、e5c3f39、QA 清单快照）。
2. **B 类桌面 GUI QA**（按 qa/desktop-qa-checklist.md 执行；重点：CSP 运行时、换机重指向 UI、风险 7 导出目录选择器、5,000 数据集冒烟）。
3. **P3-10** DeepSeek 端到端（提供运行时 API 配置后）。
4. **A-3** README 截图重传（留到最后，用户提供同一版本截图）。
