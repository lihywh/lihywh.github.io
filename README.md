# lihywh.github.io

## App download pages

List apps with a publicly downloadable GitHub Release APK in `download/apps.json`. Each listed path needs an `index.html` with a primary APK download and an `icon.png`. Confirmed Google Play and Samsung Galaxy Store links appear alongside the APK. The catalogue displays every other listed app, with apps in the same group first.

The [site homepage](https://amaoapps.com/) uses that same list for the public app directory in Simplified Chinese (`/`), Traditional Chinese (`/zh-hant/`), and English (`/en/`). Names come from the catalogue. Descriptions and public download channels come from each app's `app-home.json`, with icons from each app folder. Card headings link to the app's official site. An app outside the catalogue does not appear on the homepage. The generator checks that every listed app has a public install channel.

After adding or removing an app or updating its description or download channels, run `python3 scripts/render-app-home.py` and `python3 scripts/update-app-catalog.py`, then commit the affected pages. Both commands support `--check`.

## 首页与应用页语言

访问根目录或应用的默认网址时，[语言菜单](download/app-home.js)优先使用在本站手动选过的语言。没有偏好就按浏览器的语言顺序匹配简体中文、繁體中文或英文。中文先看书写系统，再看地区。全部不匹配时使用英文。日文和越南文目前仅有指定教程。

点击语言名称（包括当前语言）时才把语言代码存入当前浏览器、当前域名的 `localStorage`。选择「跟随浏览器」即可清除。带有明确语言路径或默认页附有效 `?lang=` 的链接只决定本次访问，不改偏好。根目录的简体中文直达链接为 `/?lang=zh-Hans`。语言切换保留其他查询参数和锚点。存储受限时仍能手动切换。禁用脚本时使用原有静态页面和语言链接。

运行 `node --test scripts/test-language.mjs`。在隔离浏览器中复测跨页签重访、指定语言链接、恢复自动判断、禁用存储及单次页面计数。详见下方的统计验收方法。

## 官网图标和目录搜索

[官网图标](favicon.svg)使用小写 a 和金色应用方块。三语应用目录、文章与教程目录、通用支持及错误页使用网站标识。各应用和专属文章保留自己的图标。折纸网页版单独维护，避免影响原有安装与进度。首页的 [Web 应用清单](site.webmanifest)只提供名称和图标，保留浏览器模式。

- 以 SVG 为源。在 macOS 上用 `node scripts/site-icons.mjs "$scratch"` 生成 16、32、48 像素的多尺寸 ICO、180 像素的方形触屏图标及 192、512 像素的 PNG。`scratch` 为已有的本地临时目录。查看不同尺寸的浅色和深色效果，核对后更新 `_app-home/visuals.json` 中五个文件的 SHA-256。提交导出文件，部署不依赖 macOS。
- 共用标签和导出范围见 `scripts/site_brand.py`。应用目录由 `_app-home/directory.html` 与 `scripts/update-app-catalog.py` 生成，文章目录和练习页由 `scripts/tutorials.py` 生成。手写页面同样使用站点标签或自己的产品图标。`scripts/check-pages.py` 检查导出文件、线上内容和响应类型。
- 搜索在本页内匹配应用名称、当前语言的用途说明、教程或文章标题。入口和关键词取自公开目录及内容源。保持静态链接完整，输入不写入 URL、本地存储或统计事件。用 `node --test scripts/test-site-mark.mjs scripts/test-reading.mjs` 回归，再在三语首页与阅读目录检查输入法、清空、键盘和无脚本浏览。检查日语、越南语入口与应用对应，直接安装及商店链接保持原样。

## 官网访问统计

统一首页和正式 App 页默认汇总页面打开次数。每次执行网页脚本至多计一次，按北京时间和固定页面标识累加。首页各语言合计，App 按包名合计其各语言和渠道页。不开启 Google Analytics 也可计数。浏览器拦截脚本或请求时可能漏计，结果不能用于推算独立访客。仅保存按日、按页面的计数。每个新统计日会清理超出 365 天窗口的数据。

基础计数由 `_website-counts/Code.gs` 对应的「lihywh.github.io · 基础页面统计」Apps Script 处理。站长在项目编辑器运行 `reportToday` 或 `reportLast30Days` 查看执行日志。更新允许计数的包名、部署代码和验收规则时，在 Apps Script 的「管理部署」为现有端点发布新版本，保持原端点地址。

GA4 使用独立网站数据流，由 `download/site-analytics.js` 配置。访客可在页面底部允许、拒绝或撤回 Google Analytics 同意。开启后记录页面访问，以及 `apk_click`、`google_play_click` 和 `galaxy_store_click`。事件参数 `app_package` 标识目标 App。按钮点击与实际下载、商店安装分别统计。[网站统计隐私说明](https://lihywh.github.io/privacy/)

GoPad 日本和 APK 批量管理器台湾活动使用固定的 `utm_source`、`utm_medium` 和 `utm_campaign`。X 和 YouTube 使用 `organic_social`，官网日语和繁中教程导向下载页时使用 `website / referral`。允许统计后，GA4 会收到活动参数，对应 App 的 Google Play 按钮会附带同一活动的 Install Referrer。默认页面计数仍只发送计数类别及应用包名。拒绝或撤回同意后按钮恢复原地址。`ga_test=1` 会使用验收资源并在 Install Referrer 中标记测试。

推广文章的来源、活动码、入口和允许到达的 App 在 `download/promotions.json` 中逐篇登记。运行 `python3 -B scripts/sync-promotions.py` 生成脚本，再加 `--check` 校验。只放公开渠道码，不放草稿、测试账号或访客编号。原帖的安装入口在真实发布后核对。允许统计后，入口、指南、下载页和商店按钮分别记录 `promo_arrival`、`guide_open`、`promo_landing` 和各渠道点击，合集只计一次入口。指南内下载按钮触发 `guide_click`，`guide_id` 记录所在指南，保留外部主来源。入口和指南本身不属于统一首页，不进入匿名首页计数。拒绝或撤回不影响安装。

站长报表与测试版安装回执的部署说明和代码在私有运营仓库 `scripts/promotion-report/`。切勿把站长查询逻辑部署到公开收集端。验收流量同时使用测试媒体资源、外层和内层的 `qa_` 渠道及活动码、内层 `analytics_traffic=test`。

用 `node --test scripts/test-*.mjs` 验证活动来源、同意与撤回、跨 App 隔离和验收标记。线上验收从活动网址附加 `ga_test=1` 开始，在验收媒体资源核对页面及按钮事件。GA4 中按事件报表拆分活动时，使用事件范围的 `app_campaign` 与 `app_campaign_source`。商店后台的首开和 7 天设备留存按平台报告口径读取。

官网验收从带 `ga_test=1` 的地址开始，例如 `/?lang=zh-Hans&ga_test=1`。同一页签内继续使用验收模式，新页签重新带上参数。基础计数回查 `reportToday` 的验收次数。测试 GA4 时另允许 Google Analytics，并在「官网验收」媒体资源确认带 `analytics_traffic=test` 的访问和按钮点击。带 `ga_test=0` 的地址会清除本页签的验收状态且跳过该页统计，之后的普通访问恢复正式计数。

## App 首页模板

[在线预览](https://lihywh.github.io/download/app-home-preview/)使用斗兽棋同桌的已公开 APK、正式隐私政策和实际界面。模板渲染为静态 HTML，聊天客户端可直接读取分享卡片，关闭 JavaScript 仍可浏览、下载安装、查看隐私政策和手动复制官网地址。

### 新建或迁移应用页

1. 复制 [`app-home.json`](download/app-home-preview/app-home.json) 到 `/download/<app>/`，或迁入已有官网目录以保留已发出的链接。移除 `preview` 和 `catalog_page`，填写名称、介绍、包名、图标、应用截图、分享图和真实隐私政策地址。目录页以同目录 `icon.png` 为应用图标。分享图建议 1200 × 630，截图填写实际像素和可理解的说明。`lang` 支持 `en`、`zh-Hans`、`zh-Hant`，页面文案与截图选用对应语言。
2. `stores` 按展示顺序配置商店。Google Play 用 `https://play.google.com/store/apps/details?id=<包名>`，三星 Galaxy Store 用 `https://galaxystore.samsung.com/detail/<包名>`。缺少 `status` 或为 `"pending"` 时隐藏入口。确认授权地区与设备能公开安装后改为 `"public"` 并重新生成。如果商店和直装都待开放，用 `availability_note` 告知当前状态，测试链接仅发给获准的测试用户。
3. 获准公开直装时，`apk` 填 GitHub Release 的 `repo`、`tag`、`asset`，以及随该签名包核对的 `version`、`min_android`、`size_bytes`、`sha256`。页面自动生成下载和发行说明链接。站点仓库同时发布多个应用，必须使用对应版本的标签。独立应用发行仓库可省略 `tag` 并使用固定资产名，模板会指向最新正式 Release，文件校验值以该次 Release 为准。统一首页和各 App 官网优先显示「下载 APK」，公开商店入口随后展示。无直装渠道时删除 `apk`，以首个公开商店为主入口。
4. 仅将已核验公开 GitHub Release APK 的应用加入 `download/apps.json`。首页优先展示 APK，并同时展示已确认公开可安装的 Google Play 和三星 Galaxy Store 入口。官网暂时只有商店渠道时保留原地址，公开 APK 就绪后再加入首页。运行下面的命令并提交配置、素材、生成页及目录变更。应用有渠道子页时保留该次分享的渠道页地址，可用 `catalog_page` 指定同一 App 的目录地址并在「更多应用」中排除它。模板预览不加入目录。

```sh
python3 scripts/render-app-home.py
python3 scripts/update-app-catalog.py
python3 scripts/render-app-home.py --check
python3 scripts/update-app-catalog.py --check
```

### 三语文章与教程

[scripts/reading.py](scripts/reading.py) 共用首页推荐位、应用卡片、产品页和阅读目录。每款应用在 [_app-home/blurbs.json](_app-home/blurbs.json) 写简体、繁体及英文的一句话使用场景，产品页长介绍仍在各自的 `app-home.json`。三语目录分别在 `/guides/zh-hans/`、`/guides/zh-hant/` 和 `/guides/`。日语及越南语是单篇试点，单列教程入口。

- 有系列的应用在 `SERIES` 注册，首个在架系列的首篇进入首页推荐。没有系列的应用直接展示操作教程。文章永久路径使用 `story_url`，应用页的 `#explore` 和目录的应用锚点列出整组标题。操作教程保留原地址。
- [踏程系列](_app-home/ride-notes/) 的 `examples.json` 同时决定顺序和示例。三份语言稿按相同文章键维护标题、主题与正文。新增系列还需在完整构建中注册正文生成器，为应用和返回入口补测试。编写展示示例时只用公开的模拟数据。
- 改稿后依次执行 `python3 -B scripts/render-app-home.py` 与 `python3 -B scripts/update-app-catalog.py`。检查新增资源均已由 Git 跟踪，执行 `node --test scripts/test-*.mjs`。在窄屏和桌面重点走查首页、应用页、文章、目录及教程的双向路径。

### 产品页证据与更新

- 在 [stories.json](_app-home/stories.json) 中按应用和语种维护产品标题、首屏题目、搜索摘要、分享说明、场景、限制及独立练习。首屏图 `hero` 与练习例图 `example` 按操作选择，调整图库顺序不会改变选图。缺少界面图时显式填写 `diagram` 和 `interface`。实测版本与公开 APK 对齐后才改 `version`。
- 用 `python3 -B scripts/cover-templates.py` 输出由本地路径映射到 HTML 的 JSON。在同一站点预览根路径下渲染对应文档，等待图标、图片和字体加载完成，按 1200 × 630、设备缩放 1 倍保存 JPEG 到 `cover`。模板在 [_app-home/cover.html](_app-home/cover.html)。检查文字、裁切、画面语言与使用结果。核对后将卡片的哈希、版本和来源路径或 `diagram` 写入 `visuals.json`。不要把菜单图标、单节课海报或另一语言的画面当作产品图。
- 验收先运行 `node --test scripts/test-reading.mjs scripts/test-editorial.mjs scripts/test-lessons.mjs scripts/test-promotion-paths.mjs`。检查产品介绍与练习的区别、三语互链、短课的字幕和演示时点、图证与隐私说明。实际下载、截图中的操作结果和分享客户端展示另行验证。

### 三语上手练习、截图和视频

下载页、应用目录卡片和阅读目录直接显示同语教程题目。英文稿保存在 `guides/<应用>/index.html`，中文练习的情境、操作、问题和答案在 [practice.json](_app-home/practice.json)。原有 APK 管理器繁中备份介绍沿用已公开的网址。GoPad 日文、五子连珠越南文试点读取 [pilots.json](_app-home/pilots.json)，试点提供本地化直装说明、公开 APK 和校验值，保留标明语言的英文产品页。沿用网站的 Google Analytics 同意设置，按文章原路径核对获准的浏览与点击。验收域流量、旧文访问和商店获取量单独处理。详见 [图解生成与验收](_app-home/studio/README.md)。

每个通用页使用 `youtube` 或 `illustration` 其中一种配置，前者可按需切换来源。截图、图解封面、网站分享图、视频和字幕都核对语言与指纹。下载页的分享链接仍是稳定的 App 主地址，独立语种页的 canonical 和 og:url 均指向自身。已有 Galaxy Store 专页保留渠道入口。新增应用时同步更新统一目录、分享图、指南索引与教程，并检查不同语种互相指向的链接。


公开应用在 [lessons.json](_app-home/lessons.json) 中按官网末级目录名和精确语种维护标题、三步练习及配套影片。先从实际发行版、配套指南和片中局面核对操作。每个通用介绍页选一个已核对的同语种视频来源。缺图时以文字和图解提供操作说明。三星专页沿用渠道范围，通用应用页和独立指南可展示视频。

1. 逐张看图中的界面、标题和示例文字。用 `shasum -a 256 文件名` 复核素材，按公开路径在 [visuals.json](_app-home/visuals.json) 记录语言和 SHA-256。无文字的素材可标 `neutral`，混排素材标 `mix` 并保留在原路径。改图需重新核对。暂缺截图时对应语言显式写 `"screenshots": []` 和 `"screenshots_pending": true`，登记补拍项。补齐后移除标记。产品分享图使用同语证据和产品标题。正式应用没有该语言界面时，注明实际界面语言，用同语教学图解替代。
2. 配对公开 YouTube 视频时，核实频道、可见性、片名、对应版本、界面、字幕和讲解。使用自己保有发布权的原片及同语封面，按视频质检流程复核帧与音轨。为 MP4 的核验记录添加对应 `youtube` ID。在练习的 `youtube` 对象填同一 `id`、`file`、`poster`、封面宽高、时长秒数、暂停问题和可用的 WebVTT 字幕。不要把未列出或送审用视频变成公开内容。独立的 GoPad 英文复盘教程同时检查其 HTML 和指南入口。
3. 站内播放器设为 `preload="none"`，播放由用户发起。点击切换时才创建 YouTube 隐私增强播放器。保留站内进度及外链。使用离线文件时只提供本机播放器和外链。新资源需按路径加入 Git，Cloudflare 导出仅读取已跟踪的文件。新增扩展名同时检查导出和 MIME 类型。
4. 执行 `python3 -B scripts/render-app-home.py`、`python3 -B scripts/update-app-catalog.py`，再分别带 `--check` 复验。执行 `node --test scripts/test-*.mjs`。用 320 像素宽和桌面浏览器抽查本机视频、换源、同语导航、分享图及下载入口。视频步骤和应用界面都需人工确认。

### 语言与渠道

多语言应用可在 `translations` 下按语言覆盖名称、介绍、截图、分享图说明和隐私指引。静态语言页共用同一官网分享地址、政策和安装渠道。首页与多语言应用页共用上述语言偏好。

各语言正式页面使用自己的 canonical，并通过 `hreflang` 互相指向。`x-default` 指向应用主页面。首页和应用主页面会自动选语言。相应的默认语言在 canonical、hreflang、分享卡片和站点地图中使用 `?lang=` 固定，其他语种使用独立路径。普通分享地址与 `x-default` 仍使用无参数入口。核验时用不同于目标页面的浏览器偏好打开地图里的地址，确认不跳转。完整运行 `scripts/render-app-home.py` 会同步生成 `sitemap.xml`，收录目录首页、公开应用的语言页面和指定教程。模板预览及渠道专页另有入口。上线后核对公开 XML 和 `robots.txt`，再在 Search Console 提交站点地图并保留回执。

已有三星专页的应用使用同一配置的 `galaxy` 对象生成原 `/galaxy/` 地址。专页展示已核验的 Galaxy Store 安装按钮。应用有公开 APK 时，专页也提供前往通用官网查看下载方式的链接。推荐目录只展示 `apps.json` 中标有 `galaxy: true` 的其他应用。待上架时用 `availability_note` 显示真实状态，保留专页地址。`resources` 可保留网页版、指南、支持和素材入口，`video` 可引用各语言已发布的演示。

### App 内分享与隐私授权

用 `python3 scripts/render-app-home.py --links download/<app>/app-home.json` 读取两个地址并写入该 App 的构建配置或资源。Android 将 `official_url` 传给共享库的 `ShareSite`，再由 `SystemShare` 打开系统分享面板。原有战绩、二维码、邀请和附件沿用各自的载荷，以同一官网地址作为安装入口。Web 模板使用同一 `official_url`，提供系统分享、复制链接及可选中的地址。

App 的隐私授权组件、设置页、官网和商店资料共用 `privacy_url`。按实际功能说明权限的用途、请求时机、拒绝后的可用功能，以及 App 内的管理入口。`privacy_hint` 可把这段指引展示在官网。授权记录和撤回状态由 App 内组件管理，网站只展示政策和指引。多语言政策可在同一公开页面提供切换。按项目已发行版本核对政策中的渠道、数据、SDK 与生效日期。

### 发布回查

- 每次新发、更新或新增渠道，复核首页介绍、截图、分享预览、隐私内容和各语言版本。获准直装的新签名 APK 先上传到对应 Release 并核对匿名下载，再更新 `apk` 的标签、资产名、版本、最低系统、大小和校验值。商店版与官网直装包各自核对，官网继续指向已经公开验收的版本，直到新直装包就绪。
- 以匿名移动端打开官网。核对 320 CSS 像素视口中的安装操作、目标包名或 Bundle ID、隐私链接和「更多应用」。聊天卡片单独核对名称、描述与预览图。
- 从签名候选 App 发起系统分享，在收件端打开并核对官网地址。已有内容、二维码和附件分享按 `appOperation` 工作区的《统一分享模块产品与验收规范》补验。
- 对应授权地区核对商店可安装状态。官网直装实际下载、验签、比对 SHA-256 并用系统安装器验证。分别记录商店审核、公开可安装、实机安装及卡片测试的结果。

### 文章级统计

公开活动在 `download/promotions.json` 登记，仅包含已核准的文章码、平台、媒介、入口和目标应用。新增来源后运行 `python3 -B scripts/sync-promotions.py`，再执行带 `--check` 的同一命令和 `node --test scripts/test-*.mjs`。合并时一同发布生成的脚本。不要把私有草稿、个人标识和测试记录放进登记文件。

获准统计后，单款入口与合集入口产生 `promo_arrival`，指南产生 `guide_open`，目标下载页产生 `promo_landing`。保留外部来源。入口和到达分别计算，不能相加。单独访问指南时使用站内文章码。Play 链接带顶层 UTM 和编码后的 referrer，测试来源及文章码以 qa_ 开头，验收事件走独立 GA4 属性。旧版无参数外链仍可使用，无法回推文章归属。

## 双域名部署

GitHub Pages 保留历史网址和折纸网页版。Cloudflare Pages 使用相同的 main 和下列构建命令，框架选 None，输出目录填 `dist`。每次使用空的输出目录。正式域名为 `https://amaoapps.com`。构建和检查共用 `scripts/site_origins.py`。仅在 Cloudflare Pages 的 main 生产分支自动选择正式模式。分支预览保持禁止索引，pages.dev 始终禁止索引且不发统计。验收使用 `ga_test=1`。

```sh
python3 -B scripts/build-pages.py && python3 -B scripts/check-pages.py dist
```

运行 `node --test scripts/test-*.mjs` 检查两个导出模式、渠道和授权统计。本地正式构建执行 `python3 -B scripts/build-pages.py --out dist --live`，用 `python3 -B scripts/check-pages.py dist --live --remote` 从公网核对主站，另用 `--live --preview` 验证项目预览域。另验根域与 www 转发、隐私正文、商店详情、扫码分享和实际 APK。下载按钮指向 GitHub Releases，仓库名保持不变。外部托管的政策沿用配置中的绝对地址。折纸网页版留在原站以保留浏览器进度。

`python3 -B scripts/render-app-home.py --links --target brand download/gopad/app-home.json` 可查看正式网址。省略 `--target` 时同样使用 `amaoapps.com`。`--target legacy` 生成旧链接。

两站的 canonical、hreflang、分享地址、robots.txt 和站点地图使用同一正式域名。旧站继续直接提供原路径，保留查询参数、已发二维码、app-ads.txt、独立政策和折纸进度。两站的统计脚本各自核对实际主机。修改时重跑生成器和回归，实查新域无全站 noindex、预览域保持 noindex。回退前核对目标提交及其导出模式。旧版未启用正式域名时按原版验收。

## 踏程「骑完之后」

三语文章在 `_app-home/ride-notes/`。各语种使用相同的篇目顺序和模拟数据，来源是 `examples.json`。只放为题目特制的示例，真实轨迹、用户导出文件和诊断包都不能入库。增改题目时核对官网公开版的导出字段、计量单位和按键名，重算答案并核对三种语言的截图。

运行完整的 `python3 -B scripts/render-app-home.py` 写入各篇及站点地图，随后执行 `python3 -B scripts/update-app-catalog.py`。两个命令都支持 `--check`。运行 `node --test scripts/test-ride-notes.mjs` 核对示例、三语入口、复制和下载。
