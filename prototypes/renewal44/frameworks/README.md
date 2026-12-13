# #44 三框架小样

这轮建议保留现有 Vue。三版都能完成交互，下一次 rAF 的分布没有拉开差距。Solid 在独立页面中比 Vue 少 21,355 字节 gzip JS，适合把独立下载量作为首要目标时继续试验。现有 UI 已加载 Vue，在其中添加另一套运行时的实际增量需要单独算。这里没有覆盖整套 UI 迁移成本。

## 本地复跑

在仓库根目录先按项目锁文件安装依赖，测试复用仓库的 Playwright。用 Node 26 和 Windows Chrome 运行以下命令。

```powershell
Set-Location prototypes/renewal44/frameworks
npm ci
npm run build
npm test
npm run bench
```

在仓库的 `tests/artifacts/renewal44/frameworks/` 下直接打开 `solid/index.html`、`svelte/index.html` 或 `vue/index.html` 即可离线试用。点击导航切换设置和商店。点按工具柄或向内滑动展开，上下拖移，拖过中线换边。所有设置仅在这次挂载中生效，刷新复原。测试产物仅留本机。每次复跑会重写相应的输出文件。

## 范围与条件

- 基线为 `feature/44-ui-renewal` 的 `6642e69`。Node 26.13.0、Vite 7.3.7、Windows 无头 Chrome 158.0.8127.108。三次 production 构建分别生成一个 IIFE。每份 HTML 含一套运行时、项目真实的 `framework/host.ts`、一份组件代码、相同 CSS 及内嵌 SVG。
- `solid.tsx`、`App.svelte`、`App.vue` 各自负责状态、派生列表、事件、渲染、焦点与清理。共用商品、手势判定、Host 注册和挂载代码。工具柄复用 MotionHub 的 8 px 拖动、28 px 内滑及中线换边规则，未移植完整 MotionHub。三版均通过 `passage` 挂载并在 Host 场景失效时卸载。
- 搜索框是各组件内稳定的原生 input。没有接入游戏原有节点、Loader、真实交易、存档或第三方适配器。Chrome CDP 触摸和组字注入无法验证真人手势、系统返回、软键盘或 Android WebView。

## 实测

|版本|JS 字节|JS gzip -9 字节|独立 HTML 字节|DOM p50 / p90 ms|下一 rAF p50 / p90 ms|
|---|---:|---:|---:|---:|---:|
|SolidJS 1.9.21|26,971|10,788|34,669|0.4 / 1.0|3.5 / 3.6|
|Svelte 5.61.0|55,246|21,411|62,945|0.4 / 1.0|3.5 / 3.6|
|Vue 3.5.43|81,826|32,143|89,522|0.5 / 0.9|3.5 / 3.6|

`sizes.json` 记录完整页面 SHA-256。锁文件重装后重建得到相同 SHA。JS 字节包含 Host 和组件逻辑，未计入页面 CSS 和 SVG。

三版功能通过。每版保留 settings、edge、list、detail、wide 五张 PNG。检查覆盖配色与字号草稿放弃、120% 应用、工具柄点按和内滑、上下拖动与换边、触摸取消回滚、Escape 回焦、组字中不筛选、取消与提交“海”后追加“岸”、同节点与焦点、缺货禁买、换色模拟购买、390×780 至 1280×800 再切回、返回原商品和列表滚动位置 285 px。每版另做三次 Host 销毁、重挂，检查挂载数量、旧回焦任务、默认状态、工具柄响应和 Host 错误。事件记录见 `functional.json`。

首次检查里 Svelte 返回列表后焦点落错，对象引用比较没有认出原商品。三版现按商品 ID 判断。早期整页截图会让视口变化改写工具柄位置，改用 CSS 限定显示位置和固定视口截图。Chrome 每次组字可有多次 compositionupdate，检查分别核对两次开始、两次结束并保留更新序列。

`bench.json` 保存逐次结果。三轮顺序为 Solid → Svelte → Vue、Svelte → Vue → Solid、Vue → Solid → Svelte。每轮每版新开独立页面，在 390×780 下做五组预览、放弃、开柄、进店、筛选、清空、看详情、返回共八个脚本动作，首组作为预热，余下每版共 96 次参与汇总。用 performance.now 从触发动作量到 MutationObserver 观察到目标 DOM，再量到下一次 rAF 回调。这里包含浏览器调度及测试观察开销，没有测绘制上屏、真实输入延迟、冷启动或内存。样本小，无法据此判断体感优劣。
