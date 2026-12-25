import { settingsForm } from "./view.js";
import { batches } from "./prompt.js";

const services = {
    codex: { name: "ChatGPT 会员" },
    openai: { name: "GPT API", keys: "https://platform.openai.com/api-keys", models: ["gpt-5.4-mini", "gpt-5.4"] },
    deepseek: { name: "DeepSeek", keys: "https://platform.deepseek.com/api_keys", models: ["deepseek-flash", "deepseek-v4-pro"] },
};

export function accounts({ api, $, sheet, feedback, notice, signal }) {
    const saved = localStorage.getItem("aiyo.provider");
    let provider = Object.hasOwn(services, saved) ? saved : "openai";
    let config, member, checking;
    async function request(action, body = {}) {
        let response;
        try {
            response = await api.fetchApi("/aiyo_prompt/" + action, {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-Aiyo-Editor": "1" },
                body: JSON.stringify(body), signal, cache: "no-store",
            });
        } catch {
            throw Error("连接本机 ComfyUI 失败，请检查服务是否仍在运行。");
        }
        if (response.status === 403) throw Error("请在本机用 127.0.0.1 或 localhost 打开 ComfyUI。");
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) throw Error(data?.error || "无法连接翻译插件，请重启 ComfyUI 并刷新页面。");
        return data;
    }

    function profileFor(id) {
        return id === "codex" ? member : config?.profiles[id];
    }

    function paint(container, current) {
        for (const button of $(container).querySelectorAll("[data-provider]")) {
            const id = button.dataset.provider;
            const active = id === current;
            const profile = profileFor(id);
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", active);
            button.querySelector("i").classList.toggle("ready", !!profile?.configured);
            button.title = id === "codex" ? profile?.message || "通过本机 Codex 使用 ChatGPT 账号"
                : profile?.configured ? profile.model : "尚未配置 API Key";
        }
    }

    function select(id) {
        provider = id;
        localStorage.setItem("aiyo.provider", id);
        paint("header", id);
        notice(id === "codex" ? "已选择 ChatGPT 会员，翻译将使用 Codex 额度。"
            : "已选择 " + services[id].name + " · " + profileFor(id).model, "success");
    }

    async function checkMember(action = "status") {
        if (checking) return checking;
        checking = request(action, { provider: "codex" }).then(data => {
            if (!data.state) throw Error("会员入口需要新版后台，请重启 ComfyUI 后刷新页面。");
            member = data;
        }).catch(error => {
            member = { state: "error", message: error.message, configured: false };
        }).finally(() => {
            checking = null;
            paint("header", provider);
        });
        return checking;
    }

    async function settings(first = provider) {
        let current = first;
        try { config = await request("status"); }
        catch (error) { notice(error.message, "error"); return; }
        if (signal.aborted || $(".sheet").open) return;

        async function refreshMember(action) {
            const state = $("#member-state");
            $("#use-service").hidden = true;
            $("#test-service").hidden = true;
            state.className = "";
            state.textContent = action === "login" ? "请在弹出的浏览器中完成登录，最多等待 3 分钟…"
                : "正在检查本机 Codex 登录状态…";
            await checkMember(action);
            if (!state.isConnected || current !== "codex") return;
            paint(".form", current);
            state.textContent = member.message;
            state.className = member.configured ? "success" : member.state === "signed_out" ? "" : "error";
            $("#test-service").hidden = false;
            $("#use-service").hidden = !member.configured && member.state !== "signed_out";
            $("#use-service").textContent = member.configured ? "使用会员" : "用 ChatGPT 登录";
        }

        function show(id) {
            current = id;
            const isMember = id === "codex";
            paint(".form", id);
            feedback("");
            $("#key").value = "";
            $("#api-fields").hidden = isMember;
            $("#member-fields").hidden = !isMember;
            $("#forget").hidden = true;
            $("#test-service").textContent = isMember ? "重新检查" : "测试连接";
            if (isMember) return refreshMember("status");
            const service = services[id], profile = profileFor(id);
            $("#test-service").hidden = $("#use-service").hidden = false;
            $("#use-service").textContent = "保存并使用";
            $("#key").placeholder = profile.configured ? "已保存 · 留空继续使用，输入新密钥可替换" : "粘贴 " + service.name + " 的 API Key";
            $("#get-key").href = service.keys;
            $("#model").value = profile.model;
            $("#models").replaceChildren(...service.models.map(m => new Option(m, m)));
            $("#remember").checked = config.canRemember && (profile.remember || !profile.configured);
            $("#remember").disabled = !config.canRemember;
            $("#forget").hidden = !profile.configured && !profile.error;
            feedback(profile.error || "");
        }
        function payload() {
            return { provider: current, model: $("#model").value.trim(), key: $("#key").value.trim(), remember: $("#remember").checked };
        }
        sheet("翻译设置", settingsForm, [
            ["清除密钥", "danger", async () => {
                if (!window.confirm("确定清除 " + services[current].name + " 的本机密钥？")) return;
                config = await request("clear", { provider: current });
                paint("header", provider);
                show(current);
                feedback("密钥已清除。", "success");
            }, "forget"],
            ["测试连接", "subtle", async () => {
                if (current === "codex") return refreshMember("status");
                feedback("正在检查密钥与模型权限…");
                const { listed } = await request("test", payload());
                feedback(listed ? "已连接，模型在可用列表中。" : "密钥有效，但列表中未找到这个模型。请核对模型名称。", listed ? "success" : "");
            }, "test-service"],
            ["保存并使用", "accent", async () => {
                if (current === "codex") {
                    if (!member?.configured) return refreshMember("login");
                } else {
                    config = await request("save", payload());
                }
                select(current);
                $(".sheet").close();
            }, "use-service"],
        ]);
        for (const button of $(".form").querySelectorAll("[data-provider]")) {
            button.onclick = () => { if (current !== button.dataset.provider) show(button.dataset.provider); };
        }
        show(current);
        if (current !== "codex") $("#key").focus();
    }

    $("#settings").onclick = () => settings();
    for (const button of $("header").querySelectorAll("[data-provider]")) {
        button.onclick = () => {
            const id = button.dataset.provider;
            if (!profileFor(id)?.configured || id === "codex" && provider === id) return settings(id);
            select(id);
        };
    }
    paint("header", provider);
    if (provider === "codex") checkMember();
    request("status").then(data => {
        config = data;
        if (!saved && provider === "openai" && !profileFor("openai").configured && profileFor("deepseek").configured) {
            provider = "deepseek";
        }
        paint("header", provider);
    }).catch(error => notice(error.message, "error"));

    return async function translate(texts) {
        const selected = provider;
        if (selected === "codex" && checking) await checking;
        if (!profileFor(selected)?.configured) {
            await settings(selected);
            return null;
        }
        const groups = batches(texts);
        const result = new Map();
        let skipped = 0;
        for (const [i, batch] of groups.entries()) {
            notice(`${services[selected].name} 正在翻译  ${i + 1} / ${groups.length} …`);
            const { pairs } = await request("translate", { provider: selected, texts: batch }).catch(error => {
                if (selected === "codex") {
                    member = undefined;
                    paint("header", provider);
                }
                throw error;
            });
            batch.forEach((source, j) => {
                if (!pairs[j]) { skipped++; return; }
                const { en, zh } = pairs[j];
                // Never let generated punctuation create a new tag or a model directive.
                const safe = en.replace(/[\r\n,，、;；:|<>{}()[\]\\]+/g, " ").replace(/\s+/g, " ").trim();
                if (!safe) throw Error("模型没有返回有效的英文提示词。");
                result.set(source, { en: safe, zh });
            });
        }
        return { terms: result, skipped };
    };
}
