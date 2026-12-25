import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { openEditor } from "./editor.js";

const editorType = "AiyoPromptEditor";
const buttonName = "打开提示词编辑器";
const fields = new Map([
    [editorType, "text"],
    ["CLIPTextEncode", "text"],
    ["WeiLinPromptUI", "positive"],
    ["WeiLinPromptUIWithoutLora", "positive"],
]);
const lastRun = new WeakMap();
const nodeType = node => node?.comfyClass || node?.type;

function launch(node) {
    const field = fields.get(nodeType(node));
    const widget = node.widgets?.find(w => w.name === field);
    if (!widget) return;
    const original = widget.value ?? "";
    let envelope;
    if (field === "positive" && original.trimStart().startsWith("{")) {
        try {
            const parsed = JSON.parse(original);
            if (typeof parsed?.prompt === "string") envelope = parsed;
        } catch { /* A random prompt group is plain text. */ }
    }
    openEditor({
        api, id: node.id, source: envelope?.prompt ?? original, lastRun: lastRun.get(node),
        commit(text) {
            if (node.inputs?.some(slot => slot.name === field && slot.link != null)) {
                throw Error("此文本由上游节点提供，请在上游编辑或先断开文本连线。");
            }
            if ((widget.value ?? "") !== original) throw Error("节点内容已变化，请复制结果后重新打开编辑器。");
            const value = envelope ? JSON.stringify({ ...envelope, prompt: text }) : text;
            if (value === original) return;
            node.graph?.beforeChange?.(node);
            try {
                widget.value = value;
                if (widget.element?.tagName === "TEXTAREA") widget.element.value = value;
                widget.callback?.(value, app.canvas, node, undefined, undefined);
                node.setDirtyCanvas(true, true);
            } finally {
                node.graph?.afterChange?.(node);
            }
        },
    });
}

function ensureButton(node) {
    if (nodeType(node) !== editorType || node.widgets?.some(w => w.name === buttonName)) return;
    node.addWidget("button", buttonName, null, () => launch(node), { serialize: false });
}

function openFromTitle(event) {
    const { subType, node, originalEvent } = event.detail ?? {};
    if (subType !== "node-double-click" || nodeType(node) !== editorType) return;
    if (originalEvent?.shiftKey || !(originalEvent?.canvasY < node.pos[1])) return;
    // Let Shift + double-click reach ComfyUI's own title editor.
    event.stopPropagation();
    launch(node);
}

app.registerExtension({
    name: "AIYO.PromptEditor",
    beforeRegisterNodeDef(_type, def) {
        // Flatten the old menu even if the running server still has the previous schema.
        if (def.name === editorType && def.category === "AIYO/提示词") def.category = "AIYO";
    },
    setup() {
        app.canvas.canvas.addEventListener("litegraph:canvas", openFromTitle);
    },
    nodeCreated(node) {
        if (nodeType(node) !== editorType) return;
        ensureButton(node);
        node.setSize([Math.max(426, node.size[0]), Math.max(300, node.size[1])]);
        const onExecuted = node.onExecuted;
        node.onExecuted = function (message) {
            if (message?.aiyo_text?.length) lastRun.set(this, message.aiyo_text[0]);
            return onExecuted?.apply(this, arguments);
        };
    },
    loadedGraphNode(node) {
        ensureButton(node);
    },
    getNodeMenuItems(node) {
        if (!fields.has(nodeType(node))) return [];
        return [{ content: "AIYO 提示词编辑器", callback: () => launch(node) }];
    },
});
