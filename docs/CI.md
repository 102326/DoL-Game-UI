# UI 持续集成

普通分支推送不自动跑整套 CI。面向 main 的 PR 由 [Kraft Work CI](../.github/workflows/build.yml) 检查类型、单元、构建、包和常用交互。合并后不自动重复。历史原型由 [Motion Evolution](../.github/workflows/golden-spin-prototype.yml) 手动运行。两条工作流都不发布。

| 使用场景 | 浏览器范围 | 设备布局 |
| --- | --- | --- |
| 日常 PR 或手动 smoke | 10 项常用交互 | 8 组视口、2 次转屏、6 个边界宽度、4 个反例 |
| 手动 standard | 全部 49 个入口 | 全部常规设备，宽度扫描含 CSS 断点两侧 |
| 手动 deep | 同 standard | 另加 DPR、窗口尺寸和更密的宽度扫描 |

## 本地复现

使用 [.node-version](../.node-version) 对应的 Node 26、锁定依赖和 Python 3.12。下面是 PR 路径。已有依赖的工作区可从相关步骤开始，改过工具源码要先编译。

```sh
npm ci
npm run ci:check
npm run ci:unit
npm run ci:build
npm run ci:packages
npx playwright install chromium
npm run ci:smoke
```

- `ci:check` 编译工具并检查类型、Host 合同和生成输入。工作流还用 Ruby 检查 GitHub 协作文件。
- `ci:unit` 跑数据边界、偏好、资源释放和原生操作等用例。测试清单和执行方式在 [runner.ts](../scripts/ci/runner.ts)。新增场景优先放进对应套件。
- `ci:build` 构建 UI、Host 和适配包。`ci:packages` 检查 ZIP 成员、版本、依赖、许可和摘要，独立重建并比对。CI 保留的 9 个包包括历史回归样本，发行只取当次发布清单。
- `ci:browser` 在 Chromium 验交互、视觉边界和兼容。运行时测试组共用一次新构建的独立夹具，每项仍用独立进程。单跑这组可用 `node scripts/ci/runner.ts runtime`。手动执行工作流可选 deep 扩展视口。模拟视口无法验证真机键盘或手势。
- 原型对照先按研究工作流准备固定的历史提交、构建原型和 Host，再执行 `npm run ci:research`。检查当前设置页可单独运行 `node prototypes/renewal44/live.mts` 和 `node prototypes/renewal44/live-check.mts`。本机可用 `REVIEW_TTF` 指定测试字体，未提供时字体预览单列为未测。

## 失败时看哪里

先看失败步骤的命令、场景和原始报错。单个进程异常退出、超时或收到信号都会让套件失败。其它独立用例继续运行，前置构建失败则停止。修改 CTS 后执行 `npm run tooling:build`，再用日志里的 Node 命令复现。需要检查完整操作序列时，按 runner 设置 `SW_TEST_ENTRY` 为测试文件名。

只运行一次的 Vite 夹具关闭了目录监听。新加入口时把依赖扫描限定在夹具实际导入的模块，避免让本机保存的 HTML 参与预构建。手动打开的预览服务器保留热更新。

标准工作流只在失败时收集受控夹具写入的 `tests/artifacts/ci-failures/`（3 天），成功时保留 `dist/ci-packages/`（7 天）。研究工作流保留三张设置页中性预览（7 天）。真实游戏、私人配置和设备记录留在本地。

`validate` 执行检查。分支保护依赖的 `moody-gate` 直接读取其结果，只有 success 可通过。以前的断言计数、每进程回执、证据锁和跨任务回读已移除。历史记录可在对应提交查看。
