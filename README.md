# AIYO 提示词编辑器 · AIYO Prompt Editor for ComfyUI

在 ComfyUI 中对照编辑中英文提示词。悬停标签会高亮对应的译文，拖动可排序，点击可调权重、禁用或删除。支持离线词库和按需翻译。

Edit English prompts alongside Chinese translations in ComfyUI. Hover over a tag to find its translation, drag to reorder, or click to adjust its weight, disable it or remove it. Use the built-in glossary offline or translate on demand.

![英文提示词与中文释义联动](docs/editor.png)

## 安装 · Installation

在 `ComfyUI/custom_nodes` 目录下运行以下命令，或下载并解压仓库。重启 ComfyUI 并刷新网页。已经使用目录链接安装的用户无需再次安装。

Run this command inside `ComfyUI/custom_nodes`, or extract the repository there. Restart ComfyUI and refresh your browser. If you already use a directory link, keep just one installation.

```sh
git clone https://github.com/SatouTO/ComfyUI-AIYO-Prompt-Editor.git ComfyUI-AIYO-Prompt
```

## English quick start

1. Search for **AIYO** and add **AIYO 提示词编辑器**, or drop the [example workflow](example_workflows/AIYO-Prompt.json) onto the canvas. Double-click the node title to edit.
2. Paste a prompt, or add tags from the side panel. Click **一键翻译** to translate. Choose **应用到节点** to write the result back. Use the `STRING` output for text, or connect `opt_clip` for `CONDITIONING` and `CLIP`.
3. Optional translation providers include your local Codex CLI signed in with ChatGPT, the OpenAI API and the DeepSeek API. Translation sends the selected text to the provider and can consume quota or incur charges. Use translation only on a trusted local ComfyUI instance. Opening workflows and running the node do not trigger translation.

## 开始使用

1. 已有 **AIYO 提示词编辑器** 的工作流直接用原节点。需要新建时，双击画布空白处，搜 **AIYO**，选 **AIYO 提示词编辑器**。也可以拖入[示例工作流](example_workflows/AIYO-Prompt.json)。
2. **双击节点顶部的标题**，或点底部 **打开提示词编辑器**。按住 Shift 双击标题可使用 ComfyUI 原有的标题编辑功能。编辑器顶部 **提示词原文** 会显示节点里的整段内容，可直接输入或粘贴。按回车分段，连按两次留一个空行。原文、上下两栏标签和写回的节点文本保留相同分段。删词、调整权重和拖动排序也会更新原文。拖动原文框右下角可调整高度。
3. 点 **一键翻译** 查看双语对照。也可以在底部快速追加框中输入中文，按回车直接添加，或点 **翻译并添加**。常用标签有内置词库，可离线使用。
4. 点 **应用到节点** 写回。存在中文输入时，默认写入已翻译的英文，缺少英文的词保留原文。取消勾选 **写入英文** 可保留最初的语言。关闭或取消不会改动节点。

也可以在 **AIYO 提示词编辑器**、**WeiLin 提示词编辑器**、**WeiLin 全能提示词编辑器** 或原生 **CLIP 文本编码** 的标题上右键，选 **AIYO 提示词编辑器**。这个操作只编辑所选节点，不会新增节点。上游连线提供的文本需在上游修改。

## 连接翻译服务

点击右上角 **翻译设置**，选择 **ChatGPT 会员**、**GPT API** 或 **DeepSeek**。浏览器会记住选中的服务。只有点击 **一键翻译** 或 **翻译并添加** 才会发送提示词。单次操作超过 64 个词组或 12000 个字符时会分批翻译。生成图片和打开工作流不会触发翻译。

### 使用 ChatGPT 账号

1. 在运行 ComfyUI 的电脑上安装或更新 [Codex CLI](https://developers.openai.com/codex/cli/)。Windows 支持自动查找本机 Codex 桌面应用内的 `codex.exe`，也可使用系统 PATH 中的原生可执行文件。
2. 点编辑器顶部的 **ChatGPT 会员**。如果本机 Codex 已经用 ChatGPT 登录，直接点 **使用会员**。首次使用点 **用 ChatGPT 登录**，在官方浏览器页面完成登录后点 **使用会员**。页面没更新时点 **重新检查**。
3. 回到编辑器点击 **一键翻译**。此方式使用账号的 [Codex 用量](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)，可用额度取决于套餐及账号设置。额度不足或登录失效时会停止，不会自动改用 API。

![ChatGPT 会员登录状态和使用入口](docs/member.png)

登录由 [Codex 官方客户端](https://developers.openai.com/codex/auth/) 管理。无需向插件提供账号密码、Cookie、令牌或 API Key。切换账号请在 Codex 中完成。如果 Codex 当前使用 API Key，插件会保留该登录方式，等你主动切换到 ChatGPT 后再使用会员。

会员翻译通过本机 `codex exec` 在只读临时目录中进行，使用临时会话、关闭命令行工具和网页搜索，翻译结束后清理临时文件。仅建议个人在可信的本机环境使用。请勿将该接口暴露为公共服务。

### 使用 GPT API 或 DeepSeek

选择平台，粘贴对应的 API Key。可先 **测试连接**，再点 **保存并使用**。测试连接会查询模型列表，实际翻译还取决于模型权限、网络和可用额度。OpenAI 的 [API 和 ChatGPT 订阅分开计费](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform)。

| 平台 | 默认模型 | 密钥入口 | 接口说明 |
| --- | --- | --- | --- |
| OpenAI GPT | `gpt-5.4-mini` | [创建 OpenAI API Key](https://platform.openai.com/api-keys) | [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) |
| DeepSeek | `deepseek-flash` | [创建 DeepSeek API Key](https://platform.deepseek.com/api_keys) | [DeepSeek API](https://api-docs.deepseek.com/) |

![两个平台分别设置密钥与模型](docs/api.png)

### 本机数据与隐私

- API 翻译可能产生费用。请勿在密钥框内填写网页登录密码。
- 请使用本机 `127.0.0.1` 或 `localhost` 访问。密钥保存在 ComfyUI 进程中，或在 Windows 上使用 [DPAPI](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata) 加密后保存在用户目录 `__aiyo_prompt` 下。可随时在设置中清除。工作流、截图和浏览器存储均无需保存密钥。
- 仅在可信的本机环境使用。其他有权访问同一台电脑和同一 ComfyUI 实例的程序也可能调用已配置的服务。
- 自定义标签和平台偏好保存在浏览器内。应用到节点后，当前页面会暂存译文，刷新页面后可重新翻译。

## 词组与节点连接

- 点击词组可修改文字、增减权重或禁用，拖动任一语言栏的词调整顺序。禁用的词不会写回。点击中文区与英文区各自的复制按钮可分别复制完整文本。
- 按逗号或换行拆分，保留括号中的组合、权重、转义符和模型标记。译文缺失会显示“待翻译”。翻译时对重复内容去重，界面中每一处仍可单独删除。
- 标签库支持搜索、随机添加和导入。每行一对，例如 `morning mist, 晨雾`。LoRA 页签读取本机列表，仅插入提示词标记，实际加载请使用 LoRA 加载节点。
- `opt_text` 用于拼接前缀。只需要文本时直接连接 `STRING` 输出即可。接入 `opt_clip` 后可以使用 `CONDITIONING` 和 `CLIP` 输出。
- 打开 `auto_random` 后，`{sunlight|moonlight}` 这类候选组每次执行时随机取一项。默认关闭。

## 开发与测试

节点使用 ComfyUI V3 接口。已在 ComfyUI 0.50.0、前端 1.62.3、Python 3.13 环境验证。API 翻译复用 ComfyUI 的 aiohttp。会员翻译在 Windows 上使用 Codex CLI 0.180.0-alpha.5 验证。只使用 API 或离线词库时无需安装 Codex。Windows 加密保存需要 pywin32，缺少时仍可使用会话密钥。

`nodes/` 存放节点及翻译服务，`web/` 存放前端，`tests/` 存放离线回归测试。以下命令使用装有 aiohttp 的 Python 和 Node.js 24，在本仓库根目录运行。

```sh
python -m unittest discover -s tests -v
node --test tests/prompt.test.mjs
```

测试使用模拟平台响应，不需要真实密钥。
