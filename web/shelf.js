import { categories, library, dictionary, importTerms } from "./library.js";
import { normalize } from "./prompt.js";
import { icon } from "./view.js";

export function shelf({ api, $, sheet, notice, add, changed, signal }) {
    let custom = [];
    try {
        const saved = JSON.parse(localStorage.getItem("aiyo.terms") ?? "[]");
        if (Array.isArray(saved)) custom = saved.filter(p => typeof p?.en === "string" && typeof p?.zh === "string");
    } catch { notice("自定义标签读取失败，请重新导入。", "error"); }
    let index = dictionary(library.concat(custom));
    let tab = "tags", current = "全部", loras, filtered = [];

    function save(entries) {
        localStorage.setItem("aiyo.terms", JSON.stringify(entries));
        custom = entries;
        index = dictionary(library.concat(custom));
        changed();
    }

    function choose(group) {
        current = group;
        for (const button of $("#groups").children) button.classList.toggle("active", button.textContent === group);
        render();
        $("#shelf").scrollTop = 0;
    }

    function render() {
        const isTag = tab === "tags";
        const query = normalize($("#search").value);
        const area = $("#shelf");
        area.replaceChildren();
        if (isTag) {
            filtered = custom.concat(library).filter(t =>
                (current === "全部" || current === t.group) && normalize(t.en + " " + t.zh).includes(query));
        } else {
            filtered = (loras ?? []).filter(l => normalize(l).includes(query));
        }
        $("#random").disabled = !filtered.length;
        if (!filtered.length) {
            const empty = document.createElement("div");
            empty.className = "empty";
            empty.textContent = !isTag && !loras ? "正在读取模型…" : "没有匹配项";
            area.append(empty);
            return;
        }
        for (const entry of filtered) {
            const row = document.createElement("div");
            row.className = "row";
            const button = document.createElement("button");
            button.innerHTML = `<i></i><span></span><small></small><div class="space"></div>${icon("add")}`;
            button.querySelector("small").textContent = isTag ? entry.en : entry;
            if (isTag) {
                button.dataset.group = entry.group;
                button.querySelector("span").textContent = entry.zh;
                button.onclick = () => add(entry.en);
            } else {
                button.onclick = () => {
                    const weight = $("#strength input").valueAsNumber;
                    if (!Number.isFinite(weight)) return notice("请填写有效权重。", "error");
                    const name = entry.replace(/\.[^.]+$/, "").replaceAll("\\", "/");
                    add(`<lora:${name}:${weight}>`);
                };
            }
            row.append(button);
            if (entry.group === "自定义") {
                const remove = document.createElement("button");
                remove.innerHTML = icon("x");
                remove.className = "icon";
                remove.title = "从自定义词库删除";
                remove.onclick = () => { save(custom.filter(term => term !== entry)); render(); };
                row.append(remove);
            }
            area.append(row);
        }
    }

    $("#panel").onclick = () => {
        $("aside").hidden = !$("aside").hidden;
        $("#panel").classList.toggle("active", !$("aside").hidden);
    };
    $("#hide-panel").onclick = $("#panel").onclick;
    const narrow = matchMedia("(max-width:1080px)");
    function adjustPanel() {
        $("aside").hidden = narrow.matches;
        $("#panel").classList.toggle("active", !narrow.matches);
    }
    narrow.addEventListener("change", adjustPanel, { signal });
    adjustPanel();
    $("#search").oninput = () => {
        if (tab === "tags" && $("#search").value) choose("全部");
        else render();
    };
    $("#random").onclick = () => add(filtered[Math.floor(Math.random() * filtered.length)].en);
    $("#import").onclick = () => {
        sheet("导入双语标签", `<label class="field">每行一对，用逗号分隔。标签保存在此浏览器。
            <textarea id="terms" rows="8" placeholder="morning mist, 晨雾&#10;gentle breeze, 微风"></textarea></label>`,
            [["取消", "subtle", () => $(".sheet").close()], ["导入", "accent", () => {
                const terms = importTerms($("#terms").value);
                const merged = new Map(custom.concat(terms).map(term => [normalize(term.en), term]));
                save([...merged.values()]);
                $("#search").value = "";
                choose("自定义");
                $(".sheet").close();
                notice("已导入 " + terms.length + " 个标签。", "success");
            }]]);
    };

    for (const group of ["全部", ...categories]) {
        const button = document.createElement("button");
        button.textContent = group;
        button.onclick = () => choose(group);
        $("#groups").append(button);
    }
    const tabs = $(".shelf-head").querySelectorAll("[data-tab]");
    for (const button of tabs) {
        button.onclick = async () => {
            tab = button.dataset.tab;
            const isTag = tab === "tags";
            for (const b of tabs) b.classList.toggle("active", b === button);
            $("#search").value = "";
            $("#search").placeholder = isTag ? "搜索中文或英文" : "搜索本地 LoRA";
            $("#groups").hidden = $("#shelf-tools").hidden = !isTag;
            $("#strength").hidden = $("#lora-tip").hidden = isTag;
            render();
            if (!isTag && !loras) {
                try {
                    const response = await api.fetchApi("/models/loras");
                    if (!response.ok) throw Error();
                    loras = await response.json();
                    render();
                } catch {
                    if (tab === "loras") $("#shelf").textContent = "无法读取本机 LoRA 列表。";
                }
            }
        };
    }
    choose("全部");
    return source => index.get(normalize(source));
}
