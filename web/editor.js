import { appendTags, editSource, moveTag, normalize, pairFor, parsePrompt, promptLines, removeTags, serialize, withWeight } from "./prompt.js";
import { template, icon } from "./view.js";
import { accounts } from "./accounts.js";
import { shelf } from "./shelf.js";

const sessionTerms = new Map();

export function openEditor({ api, id, source, lastRun, commit }) {
    if (document.getElementById("aiyo-prompt-host")) return;
    const host = document.createElement("div");
    host.id = "aiyo-prompt-host";
    const root = host.attachShadow({ mode: "open" });
    const $ = selector => root.querySelector(selector);
    root.innerHTML = template;
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = new URL("./editor.css", import.meta.url).href;
    root.prepend(style);
    document.body.append(host);

    const main = $(".studio"), modal = $(".sheet"), entry = $("#entry");
    const sourceBox = $("#source");
    const controller = new AbortController();
    const tools = { api, $, sheet, feedback, notice, signal: controller.signal };
    const previous = [], next = [];
    let doc = { ...parsePrompt(source), translations: new Map(sessionTerms) };
    let pairs = [], busy = false, dragIndex = null;
    let typing = null;

    function notice(text, type = "") {
        $("#status").textContent = text;
        $("#status").className = type;
    }
    function feedback(text, type = "") {
        $("#feedback").textContent = text;
        $("#feedback").className = type;
    }
    function sheet(title, form, actions) {
        if (modal.open || !host.isConnected) return;
        $("h2").textContent = title;
        $(".form").innerHTML = form;
        $(".actions").replaceChildren();
        feedback("");
        for (const [label, style, run, name] of actions) {
            const button = document.createElement("button");
            button.textContent = label;
            button.className = style;
            if (name) button.id = name;
            button.onclick = async () => {
                const controls = [...modal.querySelectorAll("button,input,textarea")].filter(el => !el.disabled);
                controls.forEach(el => el.disabled = true);
                try { await run(); }
                catch (error) { feedback(error.message, "error"); }
                finally { controls.forEach(el => el.disabled = false); }
            };
            $(".actions").append(button);
        }
        modal.showModal();
    }
    modal.onclose = () => { $(".form").replaceChildren(); $(".actions").replaceChildren(); };
    $("#dismiss").onclick = () => modal.close();
    const lookup = shelf({ ...tools, add, changed: () => render() });
    const translate = accounts(tools);
    const getPair = item => pairFor(item, source => {
        const local = lookup(source);
        const translated = doc.translations.get(source);
        return translated ? { ...translated, group: local?.group } : local;
    });
    const english = () => serialize(doc, (item, i) => pairs[i].missingEn ? item.text : pairs[i].en);
    const pending = () => pairs.some((p, i) => !doc.items[i].off && p.missingEn);

    function change(newDoc, continueTyping = false) {
        if (!continueTyping) {
            previous.push(doc);
            if (previous.length > 80) previous.shift();
        }
        typing = null;
        next.length = 0;
        doc = { ...newDoc, translations: newDoc.translations ?? doc.translations };
        render();
    }

    function history(from, to) {
        if (!from.length) return;
        typing = null;
        to.push(doc);
        doc = from.pop();
        render();
    }

    function showEnd() {
        for (const area of root.querySelectorAll("#source, .pairs")) area.scrollTop = area.scrollHeight;
    }
    function add(value) {
        const input = parsePrompt(value);
        if (!input.items.length) return;
        change(appendTags(doc, input));
        showEnd();
    }
    function flush() {
        if (!entry.value.trim()) return;
        add(entry.value);
        entry.value = "";
    }

    function highlight(index, lang, on) {
        for (const area of root.querySelectorAll(".pairs")) {
            const token = area.querySelector(`[data-index="${index}"]`);
            if (!token) continue;
            token.classList.toggle("linked", on);
            if (!on || area.lang === lang) continue;
            const target = token.getBoundingClientRect(), viewport = area.getBoundingClientRect();
            if (target.top < viewport.top || target.bottom > viewport.bottom) {
                area.scrollTop += target.top - viewport.top - (viewport.height - target.height) / 2;
            }
        }
    }

    function tag(item, index, lang) {
        const pair = pairs[index];
        const missing = lang === "en" ? pair.missingEn : pair.missingZh;
        const el = document.createElement("div");
        el.className = "tag" + (item.off ? " off" : "") + (missing ? " unknown" : "");
        el.dataset.index = index;
        el.dataset.group = pair.group ?? "";
        el.draggable = true;
        el.setAttribute("role", "listitem");
        el.innerHTML = `<button class="word"></button><button class="delete">${icon("x")}</button>`;
        const [word, remove] = el.children;
        word.textContent = pair[lang];
        word.title = item.off ? "已禁用，点击编辑" : "点击编辑，拖动排序";
        remove.setAttribute("aria-label", "删除 " + pair[lang]);
        remove.title = "删除中英文对照词";
        el.onpointerenter = () => highlight(index, lang, true);
        el.onpointerleave = () => highlight(index, lang, false);
        el.onfocusin = () => highlight(index, lang, true);
        el.onfocusout = () => highlight(index, lang, false);
        word.onclick = () => editTag(index);
        remove.onclick = () => change(removeTags(doc, (_, i) => i === index));
        el.ondragstart = event => {
            dragIndex = index;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", item.text);
        };
        el.ondragover = event => {
            if (dragIndex === null) return;
            event.preventDefault();
            el.classList.add("over");
        };
        el.ondragleave = () => el.classList.remove("over");
        el.ondrop = event => {
            event.preventDefault();
            el.classList.remove("over");
            if (dragIndex !== null && dragIndex !== index) change(moveTag(doc, dragIndex, index));
            dragIndex = null;
        };
        el.ondragend = () => { dragIndex = null; };
        return el;
    }

    function render() {
        const raw = serialize(doc).replace(/\r\n?/g, "\n");
        if (sourceBox.value !== raw) {
            const scroll = sourceBox.scrollTop;
            sourceBox.value = raw;
            sourceBox.scrollTop = scroll;
        }
        $("#characters").textContent = Array.from(raw).length + " 字符";
        $("#copy-source").disabled = !raw;
        const enabled = doc.items.filter(item => !item.off);
        pairs = doc.items.map(getPair);
        const lines = promptLines(doc);
        for (const lang of ["en", "zh"]) {
            const area = $("#" + lang);
            const top = area.scrollTop;
            const rows = lines.map(indices => {
                const row = document.createElement("div");
                row.className = "prompt-line";
                row.setAttribute("role", "presentation");
                row.append(...indices.map(i => tag(doc.items[i], i, lang)));
                return row;
            });
            area.replaceChildren(...rows);
            if (!pairs.length) {
                const empty = document.createElement("div");
                empty.className = "empty";
                empty.textContent = lang === "en" ? "在上方输入提示词，或从标签库添加" : "对应的中文释义会显示在这里";
                area.replaceChildren(empty);
            }
            area.scrollTop = top;
            $("#copy-" + lang).disabled = !enabled.length;
        }
        $("#count").textContent = enabled.length === pairs.length ? pairs.length : enabled.length + " / " + pairs.length;
        $("#undo").disabled = !previous.length;
        $("#redo").disabled = !next.length;
        $("#unique").disabled = pairs.length < 2;
        $("#clear").disabled = !pairs.length && !raw;
        $("#output-choice").hidden = !doc.items.some(item => /\p{Script=Han}/u.test(item.text));
        const count = pairs.filter((p, i) => !doc.items[i].off && (p.missingEn || p.missingZh)).length;
        if (pending()) notice(`${count} 个词待翻译，缺少英文的词会保留原文。`);
        else if (count) notice(`${count} 个词待翻译，点击「一键翻译」补全中文。`);
        else if (!pairs.length) notice("常用标签可离线对照。可在右上角选择会员或 API 翻译。");
        else notice("悬停查看对应词，点击编辑，拖动排序。");
    }

    function editTag(index) {
        const item = doc.items[index];
        sheet("编辑标签", `<label class="field">提示词<input id="single" spellcheck="false"></label>
            <label class="option"><input type="checkbox" id="enabled">启用此标签</label>`,
            [["减权重", "subtle", () => { $("#single").value = withWeight($("#single").value, -0.1); }],
             ["加权重", "subtle", () => { $("#single").value = withWeight($("#single").value, 0.1); }],
             ["完成", "accent", () => {
                const text = $("#single").value.trim();
                if (parsePrompt(text).items.length !== 1) throw Error("请输入一个标签。批量修改请使用顶部原文框。");
                const items = doc.items.slice();
                items[index] = { ...item, text, off: !$("#enabled").checked };
                change({ ...doc, items });
                modal.close();
             }]]);
        $("#single").value = item.text;
        $("#enabled").checked = !item.off;
        $("#single").focus();
    }

    function readSource(event) {
        if (event.isComposing || sourceBox.value === serialize(doc).replace(/\r\n?/g, "\n")) return;
        const type = event.inputType;
        const grouped = ["insertText", "deleteContentBackward", "deleteContentForward"].includes(type);
        const merge = grouped && type === typing?.type && event.timeStamp - typing.time < 700;
        change(editSource(doc, sourceBox.value), merge);
        if (sourceBox.selectionEnd === sourceBox.value.length) {
            for (const area of root.querySelectorAll(".pairs")) area.scrollTop = area.scrollHeight;
        }
        typing = grouped ? { type, time: event.timeStamp } : null;
    }

    sourceBox.addEventListener("input", readSource);
    sourceBox.addEventListener("compositionend", readSource);
    sourceBox.onblur = sourceBox.onpointerdown = () => { typing = null; };
    $("#last-run").hidden = lastRun == null;
    $("#last-run").onclick = () => {
        sheet("上次输出", `<label class="field">工作流上次执行时输出的完整提示词
            <textarea id="result" rows="9" readonly></textarea></label>`, [
            ["取消", "subtle", () => modal.close()],
            ["替换原文", "accent", () => {
                change(parsePrompt(lastRun));
                modal.close();
            }],
        ]);
        $("#result").value = lastRun;
    };

    async function runTranslation(quick) {
        if (busy) return;
        if (quick && !entry.value.trim()) { entry.focus(); notice("请先在输入框中填写要翻译的词。"); return; }
        if (!quick) flush();
        const target = quick ? parsePrompt(entry.value).items : doc.items;
        const texts = target.filter(item => !item.off).flatMap(item => getPair(item).sources);
        if (!texts.length) { notice("请先添加需要翻译的提示词。"); (quick ? entry : sourceBox).focus(); return; }
        busy = true;
        const serviceButtons = root.querySelectorAll("header [data-provider], #settings");
        serviceButtons.forEach(button => button.disabled = true);
        $("#translate").disabled = $("#quick").disabled = $("#apply").disabled = true;
        if (quick) entry.readOnly = $("#add").disabled = true;
        try {
            const result = await translate(texts);
            if (!result || !host.isConnected) return;
            const translations = new Map(doc.translations);
            for (const [source, pair] of result.terms) {
                translations.set(source, pair);
                if (/\p{Script=Han}/u.test(source)) translations.set(pair.en, pair);
            }
            const updated = quick ? appendTags(doc, parsePrompt(entry.value)) : doc;
            change({ ...updated, translations });
            if (quick) {
                entry.value = "";
                showEnd();
            }
            const message = "已翻译 " + result.terms.size + " 个词组。";
            if (result.skipped) notice(message + "另有 " + result.skipped + " 项译文不完整，已保留原词。");
            else notice(message, "success");
        } catch (error) { notice(error.message, "error"); }
        finally {
            busy = false;
            serviceButtons.forEach(button => button.disabled = false);
            $("#translate").disabled = $("#quick").disabled = $("#apply").disabled = false;
            entry.readOnly = $("#add").disabled = false;
        }
    }

    async function copy(text) {
        try { await navigator.clipboard.writeText(text); notice("已复制到剪贴板。", "success"); }
        catch { notice("无法使用剪贴板，请检查浏览器权限。", "error"); }
    }
    $("#copy-source").onclick = () => copy(sourceBox.value);
    for (const lang of ["en", "zh"]) {
        $("#copy-" + lang).onclick = () => {
            const missing = pairs.some((pair, i) => !doc.items[i].off && (lang === "en" ? pair.missingEn : pair.missingZh));
            if (missing) return notice("仍有待翻译的词，请补全后再复制。", "error");
            const text = lang === "en" ? english() : serialize(doc, (_, i) => pairs[i].zh)
                .replace(/[,，;；、][ \t]*(?=\r?\n)/g, "").replace(/[,;；、][ \t]*/g, "，");
            copy(text);
        };
    }

    $("#node").textContent = id == null || id === -1 ? "" : "#" + id;
    $("#add").onclick = () => { flush(); entry.focus(); };
    $("#translate").onclick = () => runTranslation(false);
    $("#quick").onclick = () => runTranslation(true);
    $("#undo").onclick = () => history(previous, next);
    $("#redo").onclick = () => history(next, previous);
    $("#clear").onclick = () => change(parsePrompt(""));
    $("#unique").onclick = () => {
        const seen = new Set();
        const updated = removeTags(doc, item => {
            const key = normalize(item.text);
            if (seen.has(key)) return true;
            if (!item.off) seen.add(key);
            return false;
        });
        if (updated.items.length === doc.items.length) return notice("没有重复的词。");
        change(updated);
    };
    $("#apply").onclick = () => {
        flush();
        try {
            commit($("#as-en").checked ? english() : serialize(doc));
            for (const [key, pair] of doc.translations) sessionTerms.set(key, pair);
            while (sessionTerms.size > 2000) sessionTerms.delete(sessionTerms.keys().next().value);
            main.close();
        } catch (error) { notice(error.message, "error"); }
    };
    $("#cancel").onclick = $("#close").onclick = () => main.close();
    main.onclose = () => { controller.abort(); host.remove(); };
    entry.onkeydown = event => {
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !entry.readOnly) {
            event.preventDefault();
            flush();
        }
    };
    root.addEventListener("keydown", event => {
        event.stopPropagation();
        if (modal.open || event.isComposing || (event.target !== sourceBox && event.target.matches("input,textarea"))) return;
        const key = event.key.toLowerCase();
        if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
            event.preventDefault();
            (event.shiftKey || key === "y" ? $("#redo") : $("#undo")).click();
        }
    });
    // Outside the shadow root ComfyUI sees the host div, so it would also paste graph nodes.
    // Keep the browser's normal clipboard behavior inside all editor fields.
    for (const type of ["keyup", "copy", "cut", "paste"]) {
        root.addEventListener(type, event => event.stopPropagation());
    }
    render();
    main.showModal();
    sourceBox.focus();
}
