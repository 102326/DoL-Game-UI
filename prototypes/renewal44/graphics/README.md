# 材质观测台

## 画面选择

三张图均来自桌面 Chromium 离线对照页。从左到右依次为 A（2D）、B（PixiJS）、C（原生 WebGL2）。这里的字母只代表渲染路线，与工具柄方案编号独立。

**雨夜湿玻璃 · 选 A**

![雨夜湿玻璃三路对照](desktop-compare-0.png)

**血月云海 · 选 A**

![血月云海三路对照](desktop-compare-1.png)

**流光亚克力 · B 和 C 都可接受**

![流光亚克力三路对照](desktop-compare-2.png)

这次确定了视觉偏好。是否引入 PixiJS 还需比较实际资源开销和维护成本。

## 离线重建

进入本目录，在已有根依赖、Node 26 和 Playwright Chromium headless shell 的 Windows 工作区运行。子目录依赖固定 PixiJS 8.23.0，不改根依赖。

```powershell
npm ci --ignore-scripts
npm run build
npm run check
../../../node_modules/.bin/tsc.cmd --noEmit --skipLibCheck --target es2023 --module esnext --moduleResolution bundler --strict assets.d.ts main.ts build.mts check.mts tablet.mts
```

直接双击仓库下 `tests/artifacts/renewal44/graphics/index.html`。源码目录的 index.html 是构建模板。打开后选“并排对照”，可暂停、单步、逐个切换，三幅画面共享时刻。追加 `?paused` 可固定在 3.30 秒。窄屏会纵向排布。

## 比较内容

- A 的雨滴复用 wetGlass、CSS 和 SVG 置换，320 × 180 的雨层放大三倍。构建时将私有模拟器换成共享 rainModel 快照，保留绘制和自然拖尾。月景复用 bloodMoonSky，将月心、半径改为适合特写的值，并暴露月面、云体纹理给 B/C。A 的亚克力用 Canvas 2D 重现，仅作材质参考。
- B 使用 PixiJS WebGLRenderer、Mesh、Shader 和 CanvasSource。C 直接编译、绑定纹理，调用 WebGL2 drawArrays。两者各持独立上下文，使用同一 GLSL ES 3.00。雨滴的高度图由 CPU 绘制，每次更新上传，法线、折射、高光和色散由片元着色器计算。微小水珠和 A 的亮斑点缀并未逐点对齐。月景的三层云使用相同速度、相位和云体密度，B/C 单独处理透光。亚克力共享预模糊背景，B/C 增加边缘采样、细粒与动态光泽。
- 背景由本地程序绘制，亚克力文字为同一组 DOM。滑杆、开关只作阅读样例。未接入游戏或采集游戏 DOM，不能证明能在任意网页背景上实现同样折射。
- 画布固定 960 × 540，布局缩放。模拟步长 1/60 秒，单次最多补进 100 毫秒。为核验像素启用 preserveDrawingBuffer。页面暂停后时间不变，仍可用指针改变亚克力反光。

## 本次结果

基于工作区 6642e69。以下摘要对应当时实测的离线页面。提交时 Git 统一为 LF，模板文件末尾的空行已整理，跨平台重建可能产生不同摘要。实测 HTML SHA-256 为 `87da39346e734b0ef16ab0d64e47efa9518ed9898368adbfc659d72484f20895`。场景序号 0、1、2 分别为雨夜、血月、亚克力。路线序号 0、1、2 对应 A、B、C。

- 桌面 Chromium 153.0.8010.12 使用 ANGLE SwiftShader 软件后端。见 desktop.json、desktop-compare-{场景}.png、desktop-{场景}-{路线}.png。三组 B/C RGBA 读回哈希一致。切换、播放、单步、暂停与联动指针检查通过。21 个 GL 上下文均执行了释放流程。禁用 WebGL 后 B/C 显示不可用，手动选择 A 可继续，见 desktop-webgl-off.png。
- Android 17 WebView 158.0.8127.92 使用 Mali-G2-Ultra-NX MC16，见 tablet.json 和 tablet-{场景}.png。每组播放前后两次哈希，共六对 B/C 一致，三个场景播放后均发生变化，GL 错误码均为 0。9 个上下文执行了释放流程。A 雨景只读回底图，雨滴是独立 SVG 和 DOM，需另看真实合成截图。没有在设备上禁用 WebGL 或修改系统设置。
- 首次定位因 WebView 在 CDP 目标列表上报 about:blank 被拒，后续先限定自有进程和标题，再核页面实际地址。第二次 Page.captureScreenshot 超时，后两组时间停留在第 227 步，见 tablet-cdp-timeout.json，原因未定。最终去掉该调用，直接在独立应用前台截屏，剔除系统栏，三组均通过。每轮结束卸载测试包并移除对应转发，最终包、进程与转发均为零，回到原桌面。
- 读回哈希为逐字节 32 位校验，不代表合成后的全部 DOM 像素、跨机器一致或视觉优劣。释放计数不证明驱动已回收全部显存。没有测帧率、功耗或延迟。读回会引发同步等待，不能拿 rAF 或调用次数当呈现帧数。

## 平板复核入口

仅在已授权、设备空闲且解锁时使用。probe.ps1 接收与 ../../host5/composition/android/build.ps1 相同的 PlatformJar、Aapt2、DexJar、ApksigJar、JdkBin 参数。它在忽略目录下生成独立无网络权限 APK，签名后清理临时密钥。使用唯一包名 org.dolui.renewal44.gfxprobe，确认未安装后才可安装，不替换已有应用。启动 .ProbeActivity，将临时本地端口仅转发至该应用 PID 对应的 webview_devtools_remote 套接字。运行 `node tablet.mts <端口> <adb路径>`，省略 adb 路径即跳过前台截屏。结束移除本次转发，停止并卸载本次测试包。
