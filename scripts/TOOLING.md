# TypeScript 工具源码

兼容包的独立编译入口为 `scripts/build-adapters.ts`，由 Node 26 直接执行。CI 仍在工具类型图中严格检查此文件，并检查其语法可以直接擦除。单包打包不再为每个适配器重复生成整个仓库的测试工具。

安装锁定依赖后，先运行 `npm run tooling:build`。该入口先用 `tsconfig.tools.json`（NodeNext 工具）及 `tsconfig.test-tools.json`（Bundler 测试）对各自完整依赖图严格检查，再用同一锁定 TypeScript 编译器仅生成配置明确列出的 CTS/MTS 根文件，输出同目录 `.cjs/.mjs`，保留模块形式、CLI 路径及 `__dirname`。不生成传递导入的原生 TS 副本，以免拆分有状态的 CI 模块。入口不可绕过类型检查。测试以 Bundler 解析真实浏览器模块的类型，与实际 esbuild/Vite 加载路径相同；工具本身仍按 NodeNext 检查。两个配置都保留 strict 和 noUncheckedIndexedAccess，CTS/MTS 输出统一按 NodeNext 生成，保留 CJS 严格模式及原模块身份。

工具输出按 `.gitignore` 管理。修改 `.cts` 或 `.mts` 源码后执行 `npm run tooling:build`，无需为 CI 单独提交测试回执或生成的 `ci-cases.cjs`。

`npm run tooling:check` 只检查。`build`、`framework:build`、`ci:check`、`ci:build` 及原型构建会先编译工具；独立第二次构建也从复制的源码重新生成，不复制第一次输出。直接运行工具或专项测试前，先执行 `tooling:build`。

根目录 TS 研究脚本和 Vite 配置另由 `tsconfig.research-tools.json` 检查。配置使用 Preserve/Bundler，因为 Vite 配置会通过真实导出取得已编译 CTS 的类型；它不要求把 CJS 模块变成 ESM。

`ci:check` 另检查以原生 TS 执行的入口是否只使用可擦除语法；附加反例证明 enum 会被拒绝。这是严格类型检查之外的语言特性检查，不取代它。Vite/CTS/MTS编译路径不被错误要求只能使用原生可擦除语法。

当前采用Node 26 Only（>=26.12.1 <27），两套Actions读取 `.node-version` 固定26.12.1，类型声明与锁文件同步为Node26。`.npmrc`启用engine-strict；preinstall及工具/CI引导还会检查实际Node，不能把npm警告当成版本限制。Node26原生擦除用于既有CI TS模块；编译型CTS中的 `export =`、`import = require`仍由锁定编译器生成CJS，不能直接交给原生擦除执行。依赖安装前路径使用已提交的生成CJS，不能依赖尚未安装的编译器启动自身。

`tests/tooling-types.cts/.mts` 是只供类型检查的正反合同；无效调用不会运行。它们验证两种消费者均取得真实 CJS 导出、参数和返回类型，而非裸 `require` 的 `any`。


2026-10-24 工具链修补：Vite最低提高到7.3.7，锁文件实际为7.3.7；作者配方使用同一安全最低版本。此补丁针对开发服务器的编辑器调用、路径及中间件安全公告，不改变玩家浏览器目标，也不代表所有依赖永远无漏洞。原始7.3.6审计保留在历史证据中。


设备测量页保持单个离线HTML：维护 `tools/device-probe.ts` 与 `tools/device-probe.template.html`，先 `npm run tooling:build`，再 `node scripts/build-device-probe.mjs --write` 更新生成页。`ci:check`使用 `--check` 拒绝未同步输出，不修改源码或生成页；专用严格配置启用noUncheckedIndexedAccess。生成HTML仍可直接file打开，没有外部脚本请求，不读取Cookie/存储或游戏数据。


### Generated preview pages

The settings, official Hub and special-weather preview servers reference browser TypeScript in `prototypes/evolution-integration/`. `npm run typecheck` checks these entries with `vue-tsc -p tsconfig.preview-pages.json`; typing a server's template string alone does not check the code inside it. Research CI runs `integration-preview-pages` after `framework-build` against the real local servers. The test waits for asynchronous preview initialization before exercising native controls; it does not access game saves or validate physical devices.


### CI 与录制脚本

标准流程与研究流程共用 [CI 入口](../docs/CI.md)。`scripts/ci/runner.ts` 由 Node 26 直接执行。

Browser recorder sources (`scripts/record-*.cts`) use the existing strict test-tools graph so imports of browser APIs use their real Bundler/DOM types. They are excluded only from the separate NodeNext graph, not from checking or emission. `build-tooling.mts` checks both configurations before emitting the same `.cjs` paths. The three migrated recorders retain their URLs, waits, FFmpeg options and default media destinations; typechecking does not create replacement showcase videos.
