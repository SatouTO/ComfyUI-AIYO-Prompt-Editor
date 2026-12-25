import test from "node:test";
import assert from "node:assert/strict";
import { parsePrompt, editSource, promptLines, serialize, removeTags, moveTag, appendTags, pairFor, normalize, batches, withWeight } from "../web/prompt.js";
import { dictionary, library, importTerms } from "../web/library.js";

const terms = dictionary(library);
const pair = text => pairFor({ text }, source => terms.get(normalize(source)));

test("preserves separators, nesting, escaped punctuation and trailing whitespace", () => {
    const source = "  sky, (sunset, sky:1.2)， name \\(place\\), a\\,b,\n[sea:lake:0.6], {sky|moonlight}, ";
    const doc = parsePrompt(source);
    assert.equal(doc.items.length, 6);
    assert.equal(serialize(doc), source);
    assert.equal(pair(doc.items[1].text).zh, "日落、天空");
    assert.equal(pair("(月光:1.2)").en, "(moonlight:1.2)");
    assert.equal(pair("blue_sky").zh, "蓝天");
    assert.equal(pair("name \\(place\\)").en, "name \\(place\\)");
    assert.equal(pair("not in dictionary").zh, "待翻译");
});

test("private model names and control syntax are not sent as fragments", () => {
    for (const tag of ["<lora:my_file:0.8>", "embedding:my_tensor", "__my_wildcard__", "BREAK", "AND"]) {
        assert.deepEqual(pair(tag).sources, []);
        assert.equal(pair(tag).en, tag);
        assert.doesNotMatch(pair(tag).zh, /[a-z]/i);
    }
    assert.deepEqual(pair("(silver hair:1.2)").sources, ["silver hair"]);
});

test("deletion and movement target exactly one occurrence", () => {
    const doc = parsePrompt("sky, smile, sky, sunset");
    assert.equal(serialize(removeTags(doc, (_, i) => i === 2)), "sky, smile, sunset");
    assert.equal(serialize(removeTags(doc, (_, i) => i === 0)), "smile, sky, sunset");
    assert.equal(serialize(moveTag(doc, 1, 3)), "sky, sky, sunset, smile");
    assert.equal(serialize(appendTags(doc, parsePrompt("蓝天"))), "sky, smile, sky, sunset, 蓝天");
    doc.items[0].off = true;
    assert.equal(serialize(doc), "smile, sky, sunset");
});

test("tag weights, library import and translation batches", () => {
    assert.equal(withWeight("(sky:1.2)", -0.1), "(sky:1.1)");
    assert.equal(withWeight("(sky:1.1)", -0.1), "sky");
    assert.equal(importTerms("morning mist, 晨雾\npond,池塘")[0].zh, "晨雾");
    assert.throws(() => importTerms("term, English"));
    assert.deepEqual(batches(["sky","sky","蓝天"]), [["sky","蓝天"]]);
    assert.deepEqual(batches(Array.from({ length: 68 }, (_, i) => String(i))).map(x => x.length), [64, 4]);
    assert.throws(() => batches(["x".repeat(12001)]));
});

test("editing the full prompt keeps line breaks, weights and disabled tags", () => {
    const start = parsePrompt("sky, sunset, forest, blue eyes, smile");
    start.items[0].off = true;
    start.items[2].off = true;
    const value = "  月光，(silver hair:1.2),\nwind, ";
    const edited = editSource(start, value);
    assert.equal(serialize(edited), value);
    assert.equal(serialize(start), "sunset, blue eyes, smile");
    assert.deepEqual(edited.items.filter(item => item.off).map(item => item.text), ["sky", "forest"]);
    const removed = removeTags(edited, item => item.text === "(silver hair:1.2)");
    assert.equal(serialize(removed), "  月光,\nwind, ");
    assert.equal(serialize(editSource(removed, "")), "");
});

test("hard breaks stay on both sides when editing or removing the first tag of a paragraph", () => {
    const doc = parsePrompt("sky, clouds,\r\n\r\nsunlight, smile\nmoonlight\n");
    assert.deepEqual(promptLines(doc), [[0, 1], [], [2, 3], [4], []]);
    const removed = removeTags(doc, (_, index) => index === 2);
    assert.equal(serialize(removed), "sky, clouds,\r\n\r\nsmile\nmoonlight\n");
    assert.deepEqual(promptLines(removed), [[0, 1], [], [2], [3], []]);
    doc.items[2].off = true;
    assert.equal(serialize(doc), serialize(removed));
    const extra = appendTags(parsePrompt("sky"), parsePrompt("\n\n月光"));
    assert.equal(serialize(extra), "sky\n\n月光");
    assert.equal(serialize(extra, item => pair(item.text).en), "sky\n\nmoonlight");
});
