# HTML Viewer（Morz 插件）

在 Morz 主区域视图中预览仓库内的 `.html` / `.htm` 文档，默认沙箱运行，脚本被拦截。

## 文件

```
morz-html-viewer/
├── manifest.json
├── main.js
└── README.md
```

## 安装

1. 把整个 `morz-html-viewer` 文件夹放到 Morz 插件目录
   （桌面端：设置 → 第三方插件 → 「打开目录」）。
2. 重启 Morz，在设置 → 第三方插件中启用 **HTML Viewer**。

## 功能入口

- **命令面板**：搜索「预览 HTML 文档 / Preview HTML document」，在选择器中挑选文件；或「按路径打开 HTML / Open HTML by path」，粘贴仓库内相对路径直接打开。
- **右侧面板**：勾选「HTML 文档」面板，列出仓库内全部 HTML 文件，点击即预览。
- **文件树右键**：对任意 `.html` / `.htm` 文件右键 → 插件 →「预览 HTML」。

## 视图工具条

- **预览 / 源码**：在渲染结果与 HTML 源码之间切换（源码以纯文本展示，自动转义）。
- **重新加载**：重新从磁盘读取当前文件。
- **复制路径**：复制当前文件的仓库路径。

## 设置

- **预览中允许 JavaScript**：默认关闭。关闭时预览 iframe 为空 `sandbox`，脚本、表单、弹窗均被拦截；
  打开后才授予 `allow-scripts allow-same-origin`。

## 已知限制

- 预览通过 iframe `srcdoc` 渲染，HTML 内引用的**相对路径资源**（同目录图片、CSS、JS）
  无法解析到仓库文件；绝对地址与公网 URL 可正常加载。
- 插件只做只读预览，不提供 HTML 编辑能力。
- 最低宿主版本：0.3.15。
