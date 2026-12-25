"""Use the local Codex CLI's own ChatGPT sign-in for explicit translation requests."""
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path


class CodexError(Exception):
    pass


def executable():
    # A launcher may have started ComfyUI without the desktop app's versioned bin on PATH.
    if os.name == "nt" and os.environ.get("LOCALAPPDATA"):
        root = Path(os.environ["LOCALAPPDATA"]) / "OpenAI" / "Codex" / "bin"
        try:
            candidates = [p for p in root.glob("*/codex.exe") if p.is_file()]
            if candidates:
                return str(max(candidates, key=lambda p: p.stat().st_mtime))
        except OSError:
            pass
    name = "codex.exe" if os.name == "nt" else "codex"
    for folder in os.get_exec_path():
        if os.path.isabs(folder):
            found = shutil.which(str(Path(folder) / name))
            if found:
                return found
    return None


def cli_env():
    # Do not forward API keys, endpoint overrides or the parent's agent/session variables.
    keep = {
        "SYSTEMROOT", "WINDIR", "COMSPEC", "PATH", "PATHEXT", "TEMP", "TMP", "TMPDIR",
        "USERPROFILE", "USERNAME", "USER", "HOME", "HOMEDRIVE", "HOMEPATH", "APPDATA",
        "LOCALAPPDATA", "PROGRAMDATA", "PROGRAMFILES", "PROGRAMFILES(X86)", "CODEX_HOME",
        "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY", "SSL_CERT_FILE", "SSL_CERT_DIR",
        "LANG", "LC_ALL", "DISPLAY", "WAYLAND_DISPLAY", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS",
    }
    return {key: value for key, value in os.environ.items() if key.upper() in keep}


def run_cli(binary, args, folder, *, timeout, data=b""):
    try:
        proc = subprocess.run(
            [binary, *args], input=data, cwd=folder, env=cli_env(), timeout=timeout,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, shell=False,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except subprocess.TimeoutExpired:
        raise CodexError("Codex 等待超时。登录后可重新检查，翻译时可尝试减少标签数。") from None
    except OSError:
        raise CodexError("无法启动 Codex，请检查本机 Codex 是否可用。") from None
    # The CLI can emit partial keys, authentication URLs and prompt text. Never relay its output.
    return proc.returncode, proc.stdout.decode("utf-8", "replace").lower()


def check_login(binary, folder):
    code, message = run_cli(binary, ["login", "status"], folder, timeout=12)
    if code == 0 and "logged in using chatgpt" in message:
        return "ready", "已通过 ChatGPT 登录本机 Codex"
    if "not logged in" in message:
        return "signed_out", "请在浏览器中使用 ChatGPT 账号登录 Codex。"
    if code == 0:
        return "other", "本机 Codex 正使用其他登录方式。请先在 Codex 中切换到 ChatGPT 账号。"
    return "error", "无法确认登录状态，请在本机 Codex 中检查登录。"


def status(login=False):
    binary = executable()
    if not binary:
        return {"configured": False, "state": "missing", "message": "未找到本机 Codex，请先安装或更新 Codex。"}
    with tempfile.TemporaryDirectory(prefix="aiyo-login-") as folder:
        state, message = check_login(binary, folder)
        if login and state == "signed_out":
            run_cli(binary, ["login", "-c", 'forced_login_method="chatgpt"'], folder, timeout=180)
            state, message = check_login(binary, folder)
            if state == "signed_out":
                message = "登录尚未完成。请在本机 Codex 登录后重新检查。"
        return {"configured": state == "ready", "state": state, "message": message}


def output_schema(fragments):
    pair = {
        "type": "object", "additionalProperties": False, "required": ["en", "zh"],
        "properties": {"en": {"type": "string"}, "zh": {"type": "string"}},
    }
    return {
        "type": "object", "additionalProperties": False, "required": list(fragments),
        "properties": {index: pair for index in fragments},
    }


def translate(instructions, fragments):
    binary = executable()
    if not binary:
        raise CodexError("未找到本机 Codex，请打开翻译设置检查。")
    with tempfile.TemporaryDirectory(prefix="aiyo-translate-") as folder:
        state, message = check_login(binary, folder)
        if state != "ready":
            raise CodexError(message)
        schema = Path(folder) / "schema.json"
        answer = Path(folder) / "answer.json"
        schema.write_text(json.dumps(output_schema(fragments)), encoding="utf-8")
        args = [
            "--ask-for-approval", "never", "exec", "--ephemeral", "--skip-git-repo-check",
            "--ignore-user-config", "--ignore-rules", "--no-read-memories", "--no-subagents",
            "--sandbox", "read-only", "--web-search", "disabled", "--effort", "low",
            "-c", 'forced_login_method="chatgpt"', "-c", 'model_provider="openai"',
            "-c", "project_doc_max_bytes=0",
            "-c", "developer_instructions=" + json.dumps(instructions + "\nTranslate only. Never use tools."),
            "--output-schema", str(schema), "--output-last-message", str(answer),
        ]
        for feature in ("shell_tool", "unified_exec", "shell_snapshot", "apps", "plugins", "hooks",
                        "memories", "multi_agent_v2", "in_app_browser"):
            args.extend(["--disable", feature])
        data = json.dumps(fragments, ensure_ascii=False).encode("utf-8")
        code, message = run_cli(binary, [*args, "-"], folder, timeout=150, data=data)
        if code or not answer.is_file():
            if any(s in message for s in ("usage limit", "rate limit", "quota", "429", "out of credits")):
                raise CodexError("已达到 Codex 用量或速率限制，请稍后再试。")
            if any(s in message for s in ("401", "unauthorized", "sign in again", "not logged in")):
                raise CodexError("ChatGPT 登录已失效，请在 Codex 重新登录。")
            if any(s in message for s in ("unexpected argument", "unknown feature", "unrecognized option")):
                raise CodexError("当前 Codex 版本不支持所需选项，请更新后重试。")
            raise CodexError("会员翻译未完成，请检查 Codex 登录、网络及套餐权限。")
        if answer.stat().st_size > 262144:
            raise CodexError("译文过长，请减少标签数。")
        return answer.read_text(encoding="utf-8")
