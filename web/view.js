const paths = {
    logo: "M3 8a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-5l-6 4v-4a4 4 0 0 1-3-4z M7 13l3-6 3 6M8 11h4m4-4v6",
    settings: "M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
    x: "M6 6l12 12M6 18 18 6",
    add: "M5 12h14M12 5v14",
    remove: "M5 12h14",
    undo: "M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v2",
    redo: "M15 5l5 5-5 5m5-5H10a6 6 0 0 0-6 6v2",
    trash: "M3 6h18M9 6V3h6v3m-10 0 1.5 15h11L19 6M10 10v7m4-7v7",
    edit: "m15 5 4 4M4 20l5-1 12-12-4-4L5 15z",
    key: "M13 11a5.6 5.6 0 1 1 2 2l-4 4H8v3H4v-4zM17.5 6.5h.01",
    check: "m4 12 5 5L20 6",
    copy: "M9 9h12v12H9zM15 6V3H3v12h3",
    unique: "M8 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3M8 12V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2Zm4-4 2 2 3-3",
    translate: "M2 5h12M8 3v2m3 0c-.5 5-3 9-9 12m3-9c2 4 4 6 7 7m0 6 5-12 5 12m-8-4h6",
    link: "M9 14l6-5M9 8l3-3a5 5 0 0 1 7 7l-3 3m-1 1-3 3a5 5 0 0 1-7-7l3-3",
    grid: "M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z",
    panel: "M3 4h18v16H3zM14 4v16",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
    dice: "M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM7 7h.2M12 12h.2m4.8 5h.2",
    import: "M12 3v12M7 8l5-5 5 5M4 14v6h16v-6",
    arrow: "M5 12h14m-6-6 6 6-6 6",
    external: "M14 4h6v6M20 4 9 15M10 5H4v15h15v-6",
    lock: "M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3",
};

export function icon(name) {
    return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
}

function tool(id, glyph, hint, label = "", style = "") {
    return `<button type="button" id="${id}" class="${style} ${label ? "" : "icon"}" title="${hint}" aria-label="${hint}">${icon(glyph)}${label}</button>`;
}

const tabs = `<div class="switch providers"><button data-provider="openai"><i></i>GPT API</button><button data-provider="codex"><i></i>ChatGPT 会员</button><button data-provider="deepseek"><i></i>DeepSeek</button></div>`;
const band = (lang, name) => `<section class="band">
    <div class="band-title"><b>${lang === "en" ? "EN" : "中"}</b>${name}
        <span class="space"></span>${tool("copy-" + lang, "copy", "复制" + name, "复制", "ghost copy")}
    </div>
    <div class="pairs" lang="${lang}" id="${lang}" role="list" aria-label="${name}"></div>
</section>`;

export const template = `
<dialog class="studio" aria-label="AIYO 提示词编辑器">
    <header>
        <div class="logo">${icon("logo")}</div>
        <h1>AIYO <span>提示词编辑器</span></h1>
        <span id="node" class="muted"></span>
        <div class="space"></div>
        ${tabs}
        ${tool("settings", "settings", "翻译设置", "翻译设置", "subtle")}
        <i class="rule"></i>${tool("close", "x", "关闭编辑器")}
    </header>
    <div class="body">
        <main>
            <section class="source-block">
                <div class="source-tools">
                    <label for="source">${icon("edit")}提示词原文</label>
                    <span id="characters"></span>
                    <span class="space"></span>
                    <button id="last-run" class="copy" hidden>上次输出</button>
                    ${tool("copy-source", "copy", "复制提示词原文", "复制", "ghost copy")}
                </div>
                <textarea id="source" rows="4" spellcheck="false" autocomplete="off" placeholder="在这里输入或粘贴完整提示词，用逗号或换行分隔…"></textarea>
            </section>
            <div class="bar">
                <strong>双语对照</strong><span id="count"></span>
                <i class="rule"></i>${tool("undo", "undo", "撤销")}${tool("redo", "redo", "重做")}
                ${tool("unique", "unique", "去除重复标签")}${tool("clear", "trash", "清空全部标签")}
                <div class="space"></div>
                ${tool("translate", "translate", "用所选服务翻译全部标签", "一键翻译", "accent")}
                ${tool("panel", "panel", "展开或收起标签库")}
            </div>
            <div class="canvas">
                ${band("en", "英文提示词")}
                <div class="divider"><span>${icon("link")}</span></div>
                ${band("zh", "中文释义")}
            </div>
            <div class="composer">
                <textarea spellcheck="false" id="entry" rows="1" autocomplete="off" placeholder="快速追加提示词，回车添加…" aria-label="添加提示词"></textarea>
                ${tool("add", "add", "直接添加", "添加", "subtle")}
                <button id="quick" class="soft" title="用所选服务翻译输入框内容并添加">翻译并添加${icon("arrow")}</button>
            </div>
        </main>
        <aside>
            <div class="shelf-head">
                <div class="switch"><button data-tab="tags" class="active">标签库</button><button data-tab="loras">LoRA</button></div>
                ${tool("hide-panel", "x", "收起标签库")}
            </div>
            <label class="search">${icon("search")}<input type="search" id="search" placeholder="搜索中文或英文" aria-label="搜索标签库"></label>
            <div id="groups"></div>
            <label id="strength" hidden>权重<input type="number" step="0.1" value="1" aria-label="LoRA 权重"></label>
            <div id="shelf"></div>
            <div id="shelf-tools">
                ${tool("random", "dice", "从当前列表随机添加一个标签", "随机添加", "subtle")}
                ${tool("import", "import", "批量导入双语标签", "导入", "subtle")}
            </div>
            <p id="lora-tip" hidden>只插入模型标签。加载模型需配合 LoRA 加载节点。</p>
        </aside>
    </div>
    <footer>
        <div role="status" id="status"></div>
        <div class="space"></div>
        <label id="output-choice" hidden><input type="checkbox" checked id="as-en">写入英文</label>
        <button id="cancel" class="subtle">取消</button>
        ${tool("apply", "check", "应用到节点", "应用到节点", "accent")}
    </footer>
</dialog>
<dialog class="sheet" aria-label="编辑选项">
    <div class="sheet-title"><h2></h2><div class="space"></div>${tool("dismiss", "x", "关闭窗口")}</div>
    <div class="form"></div>
    <p id="feedback" role="status"></p>
    <div class="actions"></div>
</dialog>`;

export const settingsForm = `
    ${tabs}
    <section id="member-fields" hidden>
        <div class="account">
            <div class="logo">${icon("logo")}</div>
            <div><strong>ChatGPT · 本机 Codex</strong><p id="member-state" role="status"></p></div>
        </div>
        <p>使用 ChatGPT 套餐中的 Codex 额度。只在你点击翻译时发送提示词，额度不足时不会自动切换到 API。</p>
        <a id="codex-guide" href="https://developers.openai.com/codex/cli/" target="_blank" rel="noopener noreferrer">安装 Codex 或查看登录说明 ${icon("external")}</a>
    </section>
    <div id="api-fields">
    <label class="field"><span>API Key <a target="_blank" rel="noopener noreferrer" id="get-key">获取密钥${icon("external")}</a></span>
        <input type="password" id="key" autocomplete="new-password" spellcheck="false" placeholder="粘贴所选平台的 API Key">
    </label>
    <label class="field">模型名称<input id="model" spellcheck="false" list="models" autocomplete="off"></label>
    <datalist id="models"></datalist>
    <label class="option"><input type="checkbox" id="remember">在此电脑加密保存</label>
    <div id="privacy">${icon("lock")}<span>密钥仅在本机使用，不写入工作流。取消勾选时，仅保存到本次 ComfyUI 退出为止。翻译时会将提示词发给所选平台，可能产生费用。</span></div>
    </div>
`;
