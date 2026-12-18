// HTML Viewer — 预览仓库内的 .html / .htm 文档。
// SDK 1：views.register 主区域视图、ui.panel 侧边列表、ui.quickPick 选择器、
// ui.fileTreeMenu 文件树右键菜单、settings 配置、vault.read / vault.on。
// 不联网、不接触编辑器内部视图；脚本默认在沙箱 iframe 中拦截。
const DEFAULTS = { allowScripts: false };
const HTML_EXT = ["html", "htm"];

module.exports = {
  async activate(ctx) {
    // 新宿主按界面语言取插件自带译文；旧宿主没有 ctx.i18n 时回退中文
    const t = (key, en, zh) => (ctx.i18n ? ctx.i18n.t(key, { en, zh }) : zh);

    let settings = { ...DEFAULTS, ...(await ctx.settings.get()) };

    // 当前预览状态（闭包保存，视图 tab 复用时保留）
    const state = { path: null, html: "", mode: "preview" };
    // 已挂载视图的 DOM 引用；视图未打开时为 null
    let viewHost = null;
    let toolbarRef = null;

    // ---------- 数据 ----------
    // 汇总宿主可见的全部文件：附件列表优先，快照兜底（旧宿主/非 Markdown 类型）。
    async function collectFiles() {
      const out = new Map();
      const push = (f) => {
        if (f && f.path) out.set(f.path, f);
      };
      try {
        if (typeof ctx.vault.attachments === "function") {
          const att = await ctx.vault.attachments();
          att.forEach(push);
        }
      } catch (err) {
        console.warn("[html-viewer] attachments failed", err);
      }
      try {
        if (typeof ctx.vault.snapshot === "function") {
          const snap = await ctx.vault.snapshot();
          for (const [path] of snap) {
            if (!out.has(path)) {
              const parts = path.split("/");
              const ext = parts[parts.length - 1].split(".").pop();
              out.set(path, { path, basename: parts[parts.length - 1], ext });
            }
          }
        }
      } catch (err) {
        console.warn("[html-viewer] snapshot failed", err);
      }
      return [...out.values()];
    }

    function extOf(f) {
      return String(f.ext || "").replace(/^\./, "").toLowerCase();
    }

    async function listHtmlFiles() {
      const all = await collectFiles();
      return all.filter((f) => HTML_EXT.includes(extOf(f)));
    }

    async function loadPath(path) {
      try {
        const html = await ctx.vault.read(path);
        state.path = path;
        state.html = html;
        paint();
        return true;
      } catch (err) {
        console.warn("[html-viewer] read failed", err);
        ctx.ui.notice(
          t("notice.loadError", "Failed to read the HTML file", "读取 HTML 文件失败"),
          { kind: "error" }
        );
        return false;
      }
    }

    async function openPreview(path) {
      if (!path) {
        ctx.ui.notice(
          t("notice.noFile", "No HTML file selected", "未选择 HTML 文件"),
          { kind: "warning" }
        );
        return;
      }
      if (!viewHost) ctx.views.open("html-preview");
      // 视图渲染可能在下一拍完成，延迟一拍再装填
      ctx.timers.setTimeout(() => { void loadPath(path); }, 0);
    }

    // ---------- 主区域视图 ----------
    function buildShell(container) {
      container.replaceChildren();
      const stage = document.createElement("div");
      stage.className = "hv-stage";

      const iframe = document.createElement("iframe");
      iframe.className = "hv-frame";
      iframe.title = "HTML preview";

      const source = document.createElement("pre");
      source.className = "hv-source";

      const empty = document.createElement("div");
      empty.className = "hv-empty";
      empty.textContent = t("view.empty", "Select an HTML file to preview", "选择一个 HTML 文件开始预览");

      stage.append(iframe, source, empty);
      container.append(stage);
      return { stage, iframe, source, empty };
    }

    function applySandbox(iframe) {
      iframe.sandbox = settings.allowScripts ? "allow-scripts allow-same-origin" : "";
    }

    function paint() {
      if (!viewHost) return;
      const { iframe, source, empty } = viewHost;
      if (!state.path) {
        iframe.style.display = "none";
        source.style.display = "none";
        empty.style.display = "";
        syncToolbar();
        return;
      }
      empty.style.display = "none";
      if (state.mode === "source") {
        iframe.style.display = "none";
        source.style.display = "";
        source.textContent = state.html;
      } else {
        source.style.display = "none";
        iframe.style.display = "";
        applySandbox(iframe);
        iframe.srcdoc = state.html;
      }
      syncToolbar();
    }

    // ---------- 视图工具条 ----------
    function syncToolbar() {
      if (!toolbarRef) return;
      const { previewBtn, sourceBtn, reloadBtn, copyBtn } = toolbarRef;
      previewBtn.classList.toggle("active", state.mode === "preview");
      sourceBtn.classList.toggle("active", state.mode === "source");
      reloadBtn.disabled = !state.path;
      copyBtn.disabled = !state.path;
    }

    function buildToolbar(host) {
      host.replaceChildren();
      const mkBtn = (label) => {
        const btn = document.createElement("button");
        btn.className = "toolbar-button hv-btn";
        btn.textContent = label;
        return btn;
      };
      const previewBtn = mkBtn(t("toolbar.preview", "Preview", "预览"));
      const sourceBtn = mkBtn(t("toolbar.source", "Source", "源码"));
      const reloadBtn = mkBtn(t("toolbar.reload", "Reload", "重新加载"));
      const copyBtn = mkBtn(t("toolbar.copy", "Copy path", "复制路径"));

      previewBtn.addEventListener("click", () => { state.mode = "preview"; paint(); });
      sourceBtn.addEventListener("click", () => { state.mode = "source"; paint(); });
      reloadBtn.addEventListener("click", () => { if (state.path) void loadPath(state.path); });
      copyBtn.addEventListener("click", () => { if (state.path) ctx.ui.copy(state.path); });

      host.append(previewBtn, sourceBtn, reloadBtn, copyBtn);
      toolbarRef = { previewBtn, sourceBtn, reloadBtn, copyBtn };
      syncToolbar();
      return () => { toolbarRef = null; host.replaceChildren(); };
    }

    const ICON_CODE =
      '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/>' +
      '<path d="M14 2v6h6"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>';
    // 面板按钮位：直接用文字 "HTML" 作为图标
    const ICON_TEXT =
      '<text x="12" y="15" text-anchor="middle" font-size="7.5" font-weight="700" ' +
      'fill="currentColor" font-family="system-ui, sans-serif">HTML</text>';

    ctx.views.register({
      id: "html-preview",
      name: t("view.title", "HTML Preview", "HTML 预览"),
      icon: ICON_CODE,
      render(container) {
        viewHost = buildShell(container);
        paint();
        return () => { viewHost = null; };
      },
      toolbar(host) {
        return buildToolbar(host);
      },
    });

    // ---------- 侧边面板：列出仓库内 HTML 文件 ----------
    ctx.ui.panel({
      id: "html-files",
      name: t("panel.title", "HTML Files", "HTML 文档"),
      icon: ICON_TEXT,
      render: async () => {
        const wrap = document.createElement("div");
        wrap.className = "hv-panel";
        const files = await listHtmlFiles();
        if (!files.length) {
          // 诊断：列出宿主当前识别到的附件扩展名分布，便于判断 HTML 是否被索引。
          const diag = document.createElement("div");
          diag.className = "hv-panel-empty";
          const all = await collectFiles();
          const counts = {};
          all.forEach((f) => {
            const e = extOf(f) || "?";
            counts[e] = (counts[e] || 0) + 1;
          });
          const summary = Object.entries(counts)
            .map(([e, n]) => `${e}×${n}`)
            .join("  ");
          diag.textContent = t("panel.empty", "No HTML files in the vault", "仓库中没有 HTML 文件");
          const note = document.createElement("div");
          note.className = "hv-panel-diag";
          note.textContent = summary
            ? `${t("panel.detected", "Detected attachments", "识别到的附件")}：${summary}`
            : t("panel.none", "No file detected", "未识别到任何文件");
          wrap.append(diag, note);
          return wrap;
        }
        for (const f of files) {
          const btn = document.createElement("button");
          btn.className = "hv-file-item";
          const name = document.createElement("span");
          name.className = "hv-file-name";
          name.textContent = f.basename || f.path;
          const sub = document.createElement("span");
          sub.className = "hv-file-path";
          sub.textContent = f.path;
          btn.append(name, sub);
          btn.title = f.path;
          btn.addEventListener("click", () => void openPreview(f.path));
          wrap.append(btn);
        }
        return wrap;
      },
    });

    // ---------- 命令：选择器打开 HTML ----------
    ctx.ui.command({
      id: "preview-html",
      name: t("command.preview", "Preview HTML document", "预览 HTML 文档"),
      run: async () => {
        const files = await listHtmlFiles();
        if (!files.length) {
          ctx.ui.notice(
            t("panel.empty", "No HTML files in the vault", "仓库中没有 HTML 文件"),
            { kind: "warning" }
          );
          return;
        }
        ctx.ui.quickPick({
          placeholder: t("picker.placeholder", "Choose an HTML file", "选择 HTML 文件"),
          items: files.map((f) => ({ label: f.basename || f.path, detail: f.path })),
          onPick: (item) => void openPreview(item.detail),
        });
      },
    });

    // ---------- 命令：按路径直接打开 ----------
    ctx.ui.command({
      id: "open-by-path",
      name: t("command.openPath", "Open HTML by path", "按路径打开 HTML"),
      run: async () => {
        if (typeof ctx.ui.input !== "function") {
          ctx.ui.notice(
            t("notice.noInput", "Input dialog is unavailable", "当前版本不支持路径输入框"),
            { kind: "warning" }
          );
          return;
        }
        const value = await ctx.ui.input({
          title: t("path.title", "Open HTML by path", "按路径打开 HTML"),
          message: t("path.message", "Paste the vault-relative path of an .html / .htm file", "粘贴仓库内 .html / .htm 文件的相对路径"),
          placeholder: "notes/demo.html",
          validate: (v) => (v && v.trim() ? null : t("path.empty", "Path cannot be empty", "路径不能为空")),
        });
        if (value === null || value === undefined) return;
        await openPreview(value.trim());
      },
    });

    // ---------- 文件树右键菜单 ----------
    ctx.ui.fileTreeMenu({
      label: t("menu.preview", "Preview HTML", "预览 HTML"),
      icon: "file-code",
      when: "file",
      enabled: (target) => /\.html?$/i.test(target.path || ""),
      run: (target) => void openPreview(target.path),
    });

    // ---------- 设置 ----------
    ctx.settings.defineSchema([
      {
        key: "allowScripts",
        label: t("settings.scripts", "Allow JavaScript in preview", "预览中允许 JavaScript"),
        type: "boolean",
        value: DEFAULTS.allowScripts,
        help: t(
          "settings.scriptsHelp",
          "Off: the preview iframe is sandboxed and scripts are blocked.",
          "关闭时预览 iframe 处于沙箱状态，脚本会被拦截。"
        ),
      },
    ]);
    ctx.settings.onChange(async () => {
      settings = { ...DEFAULTS, ...(await ctx.settings.get()) };
      paint();
    });

    // ---------- 当前文件在磁盘上被修改后自动刷新 ----------
    if (typeof ctx.vault.on === "function") {
      ctx.vault.on("modify", (path) => {
        if (state.path && path === state.path) {
          ctx.timers.setTimeout(() => { void loadPath(state.path); }, 150);
        }
      });
    }

    // ---------- 样式 ----------
    const style = document.createElement("style");
    style.textContent = [
      ".hv-stage { display:flex; flex-direction:column; width:100%; height:100%; }",
      ".hv-frame { flex:1; width:100%; border:0; background:#fff; }",
      ".hv-source { flex:1; margin:0; padding:12px; overflow:auto;",
      "  font-family:var(--mono-font, monospace); font-size:13px; white-space:pre; }",
      ".hv-empty { margin:auto; opacity:.6; padding:24px; }",
      ".hv-panel { padding:8px; display:flex; flex-direction:column; gap:2px; }",
      ".hv-panel-empty { opacity:.6; padding:6px 8px; }",
      ".hv-panel-diag { margin-top:6px; padding:6px 8px; font-size:12px; opacity:.7; line-height:1.6; }",
      ".hv-file-item { display:block; width:100%; text-align:left; border:0; background:none;",
      "  padding:6px 8px; border-radius:6px; cursor:pointer; font:inherit; }",
      ".hv-file-item:hover { background:var(--ui-hover, rgba(128,128,128,.15)); }",
      ".hv-file-name { display:block; }",
      ".hv-file-path { display:block; font-size:11px; opacity:.55; }",
      ".hv-btn.active { background:var(--ui-hover, rgba(128,128,128,.15)); }",
    ].join("\n");
    document.head.append(style);
    ctx.onDispose(() => style.remove());
  },

  deactivate() {
    // ctx 内建注册面由宿主自动回收；这里没有额外申请的全局资源
  },
};
