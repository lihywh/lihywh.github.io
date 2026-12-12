# 官网教学图解

`copy.cjs` 按产品和语种记录三段文案及配色。`render.cjs` 逐帧画出棋局、拼图、折纸夹层或示例数据，生成 18 秒 H.264、原创短伴奏、三张分镜和 WebVTT。图解与实际应用截图分别维护。`covers.cjs` 从统一目录取图标，生成三种 1200 × 630 首页分享图。应用数量变化时同步调整图标排布。

在本目录运行。需要 Node、npm、FFmpeg 和可显示中日韩及越南文的字体。使用本机可用的 Avenir Next、Hiragino Sans GB、Heiti TC、Hiragino Sans 和 Arial。换机器或字体后逐页检查字形与行距。

```sh
npm ci
site="$(cd ../.. && pwd -P)"
output="$(mktemp -d "${TMPDIR:-/tmp}/amao-clips.XXXXXX")"
node render.cjs "$site" "$output" gopad/ja
node covers.cjs "$site" "$output"
```

省略最后的 `gopad/ja` 可生成全套，单传 `gopad` 可生成一款的图解。每次使用新建的输出目录。只检查排版时设 `STILLS=1`。先核对 3 张分镜、切换动作、结尾、字幕、音轨和语言。交付前检查压缩后 packet 指纹或重编码差异，按最终视频文件重做质检，逐帧核对疑点。封面采用第 1 张分镜。

确认后将最终 MP4、同名 JPG 和 VTT 放入 `download/learn/`。教程正文、字幕和示意局面同时核对。更新 `_app-home/visuals.json` 中相应语言和 SHA-256。教学图解使用 `illustration`，禁止填写虚构的 YouTube ID。未公开的本机素材、下载包、检测中间帧和报告不进入网站。
