// Separators belong to the gap before each tag. Reordering exchanges tags, not gaps.
export function parsePrompt(source) {
    const stack = [], items = [];
    const closing = { "(": ")", "[": "]", "{": "}", "<": ">", "（": "）" };
    let start = 0, end = 0;
    function finish(pos) {
        const part = source.slice(start, pos);
        const text = part.trim();
        if (text) {
            const index = start + part.indexOf(text);
            items.push({ before: source.slice(end, index), text });
            end = index + text.length;
        }
        start = pos + 1;
    }
    for (let i = 0; i < source.length; i++) {
        const c = source[i];
        if (c === "\\") { i++; continue; }
        if (closing[c]) stack.push(closing[c]);
        else if (c === stack.at(-1)) stack.pop();
        else if (!stack.length && /[,，、;；\r\n]/.test(c)) finish(i);
    }
    finish(source.length);
    return { items, tail: source.slice(end) };
}

// The text box shows the active prompt. Keep muted tags available for re-enabling.
export function editSource(doc, value) {
    const updated = parsePrompt(value);
    if (!updated.items.length) return updated;
    doc.items.forEach((item, index) => {
        if (!item.off) return;
        if (index === 0) {
            const first = updated.items[0];
            updated.items.unshift({ ...item, before: first.before });
            first.before = doc.items.find(entry => !entry.off)?.before || ", ";
        } else {
            updated.items.splice(index, 0, item);
        }
    });
    return updated;
}

// If the first word on a line is muted or removed, the next word inherits the line break.
function collectTags(doc, omit, emit) {
    const result = [];
    let lineStart = "";
    doc.items.forEach((item, index) => {
        if (/[\r\n]/.test(item.before)) lineStart = item.before;
        if (omit(item, index)) return;
        const before = result.length ? lineStart || item.before : doc.items[0].before;
        result.push(emit(item, index, before));
        lineStart = "";
    });
    return result;
}

export function removeTags(doc, predicate) {
    const items = collectTags(doc, predicate, (item, _, before) =>
        item.before === before ? item : { ...item, before });
    return { ...doc, items, tail: items.length ? doc.tail : "" };
}

export function promptLines(doc) {
    const lines = [[]];
    function breaks(gap) {
        const count = gap.match(/\r\n?|\n/g)?.length || 0;
        for (let i = 0; i < count; i++) lines.push([]);
    }
    doc.items.forEach((item, i) => {
        breaks(item.before);
        lines.at(-1).push(i);
    });
    breaks(doc.tail);
    return lines;
}

export function moveTag(doc, from, to) {
    const reordered = doc.items.slice();
    reordered.splice(to, 0, reordered.splice(from, 1)[0]);
    return { ...doc, items: reordered.map((item, i) => ({ ...item, before: doc.items[i].before })) };
}

export function appendTags(doc, added) {
    if (!doc.items.length || !added.items.length) return added.items.length ? added : doc;
    const items = added.items.slice();
    const separator = /[,，、;；\n\r]/.test(doc.tail) ? doc.tail : ", ";
    const before = /[\r\n]/.test(items[0].before) ? doc.tail + items[0].before
        : /\s$/.test(separator) ? separator : separator + " ";
    items[0] = { ...items[0], before };
    return { items: doc.items.concat(items), tail: added.tail };
}

export function serialize(doc, value = item => item.text) {
    const pieces = collectTags(doc, item => item.off, (item, i, before) => before + value(item, i));
    return pieces.length || !doc.items.length ? pieces.join("") + doc.tail : "";
}

const han = /\p{Script=Han}/u;
const syntax = /(<[^>\n]*>|__[^_\n]+(?:_[^_\n]+)*__|embedding:[^\s,，()]+|\\.|[\[\](){}|,，、;\n:（）]|\b(?:BREAK|AND)\b)/gu;
const special = token => {
    if (token.startsWith("<")) return /^<lora:/i.test(token) ? "附加模型" : "模型标记";
    if (token.startsWith("__")) return "通配符";
    if (token.startsWith("embedding:")) return "嵌入向量";
    if (token === "BREAK") return "分段";
    if (token === "AND") return "组合";
    return "";
};

export function fragments(text) {
    return text.split(syntax).map((token, i) => {
        if (i % 2 || !/\p{L}/u.test(token)) return { literal: token, label: special(token) };
        return { source: token.trim(), token };
    });
}

export function normalize(text) {
    return text.toLowerCase().trim().replaceAll("_", " ").replace(/\s+/g, " ");
}

export function pairFor(item, lookup) {
    let en = "", missingEn = false, missingZh = false, group;
    const zh = [], sources = [];
    for (const part of fragments(item.text)) {
        if (!part.source) {
            en += part.literal;
            if (part.label) zh.push(part.label);
            continue;
        }
        const { source, token } = part;
        const pair = lookup(source);
        const chinese = han.test(source);
        sources.push(source);
        group ??= pair?.group;
        if (chinese && !pair?.en) missingEn = true;
        en += chinese ? token.replace(source, () => pair?.en || "…") : token;
        if (chinese && !/[a-zA-Z]/.test(source)) zh.push(source);
        else if (pair?.zh) zh.push(pair.zh);
        else { zh.push("待翻译"); missingZh = true; }
    }
    return { en, zh: zh.join("、") || "数值标记", missingEn, missingZh, group, sources };
}

export function withWeight(text, delta) {
    const match = text.match(/^\((.*):(-?\d*\.?\d+)\)$/s);
    const weight = Math.round((Number(match?.[2] ?? 1) + delta) * 100) / 100;
    const inner = match ? match[1] : text;
    return weight === 1 ? inner : `(${inner}:${weight})`;
}

export function batches(texts) {
    const result = [];
    let size = 0, batch = [];
    for (const text of new Set(texts)) {
        if (text.length > 12000) throw Error("单个标签超过 12000 字，请分段后再试。");
        if (batch.length === 64 || size + text.length > 12000) {
            result.push(batch);
            batch = [];
            size = 0;
        }
        batch.push(text);
        size += text.length;
    }
    if (batch.length) result.push(batch);
    return result;
}
