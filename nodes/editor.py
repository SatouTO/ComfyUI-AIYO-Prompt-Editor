import random
import re

from comfy_api.latest import io

CHOICES = re.compile(r"(?<!\\)\{([^{}]*\|[^{}]*)\}")


class AiyoPromptEditor(io.ComfyNode):
    @classmethod
    def define_schema(cls):
        return io.Schema(
            node_id="AiyoPromptEditor",
            display_name="AIYO 提示词编辑器",
            category="AIYO",
            description="编辑、翻译并输出提示词。接入 opt_clip 后可直接输出条件。翻译只在编辑器内手动触发。",
            search_aliases=["prompt editor", "提示词翻译", "DeepSeek", "GPT"],
            is_output_node=True,
            inputs=[
                io.String.Input("text", multiline=True, default="", dynamic_prompts=False,
                                placeholder="输入提示词，或打开编辑器翻译、整理标签…"),
                io.Boolean.Input("auto_random", default=False, tooltip="每次执行时从 {晨光|月光} 这样的候选组中随机选择一项。"),
                io.String.Input("opt_text", optional=True, force_input=True, tooltip="拼接到当前提示词之前"),
                io.Clip.Input("opt_clip", optional=True),
            ],
            outputs=[
                io.String.Output(display_name="STRING"),
                io.Conditioning.Output(display_name="CONDITIONING", tooltip="需连接 opt_clip"),
                io.Clip.Output(display_name="CLIP", tooltip="需连接 opt_clip"),
            ],
        )

    @classmethod
    def fingerprint_inputs(cls, text, auto_random, **kwargs):
        if auto_random and CHOICES.search(text):
            return float("nan")
        return False

    @classmethod
    def execute(cls, text, auto_random=False, opt_text="", opt_clip=None):
        if auto_random:
            text = CHOICES.sub(lambda m: random.choice(m[1].split("|")).strip(), text)
        text = ", ".join(part for part in (opt_text, text) if part)
        conditioning = None
        if opt_clip is not None:
            conditioning = opt_clip.encode_from_tokens_scheduled(opt_clip.tokenize(text))
        return io.NodeOutput(text, conditioning, opt_clip, ui={"aiyo_text": [text]})
