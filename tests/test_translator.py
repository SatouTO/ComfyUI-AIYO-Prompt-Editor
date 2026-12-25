"""Run with the same Python environment as ComfyUI. No external API calls."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from nodes import translator as tr


def response(output):
    return {"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(output)}}]}


class TranslationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        routes = web.RouteTableDef()
        tr.register_routes(routes, temp.name)
        app = web.Application()
        app.add_routes(routes)
        self.client = TestClient(TestServer(app, host="127.0.0.1"))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)
        self.credentials = {"key": "only-a-local-unit-test", "provider": "openai", "model": "gpt-5.4-mini"}

    async def post(self, action, payload, status=200):
        answer = await self.client.post("/aiyo_prompt/" + action, json=payload, headers={"X-Aiyo-Editor": "1"})
        data = await answer.json()
        self.assertEqual(answer.status, status, data)
        self.assertNotIn(self.credentials["key"], str(data))
        return data

    async def test_access_controls(self):
        for headers in ({}, {"X-Aiyo-Editor": "1", "Origin": "https://example.org"},
                        {"X-Aiyo-Editor": "1", "X-Forwarded-For": "192.0.2.1"}):
            result = await self.client.post("/aiyo_prompt/status", json={}, headers=headers)
            self.assertEqual(result.status, 403)
        await self.post("save", {**self.credentials, "provider": "../../test"}, 400)
        await self.post("save", {**self.credentials, "key": "invalid\nheader"}, 400)
        await self.post("translate", {"provider": "deepseek", "texts": ["sky"]}, 400)

    @unittest.skipIf(tr.win32crypt is None, "Windows DPAPI is unavailable")
    async def test_encrypted_profile_and_clear(self):
        data = await self.post("save", {**self.credentials, "remember": True})
        self.assertTrue(data["profiles"]["openai"]["remember"])
        self.assertNotIn(self.credentials["key"].encode(), (self.directory / "openai.dpapi").read_bytes())
        self.assertEqual(tr.Profiles(self.directory).get("openai")["key"], self.credentials["key"])
        data = await self.post("clear", {"provider": "openai"})
        self.assertFalse(data["profiles"]["openai"]["configured"])
        self.assertEqual(list(self.directory.iterdir()), [])

    async def test_auth_and_translation_for_both_providers(self):
        pair = {"en": "blue sky", "zh": "蓝天"}
        for platform, (url, model) in tr.PROVIDERS.items():
            params = {**self.credentials, "provider": platform, "model": model}
            await self.post("save", params)
            self.assertEqual(list(self.directory.iterdir()), [])
            with patch.object(tr.aiohttp, "ClientSession") as session:
                request = MagicMock()
                session.return_value.__aenter__.return_value.request = request
                reply = request.return_value.__aenter__.return_value
                reply.status = 200
                reply.json = AsyncMock(return_value={"data": [{"id": model}]})
                self.assertTrue((await self.post("test", params))["listed"])
                self.assertEqual(request.call_args.args, ("GET", url + "/models"))
                reply.json.return_value = response({"1": pair, "0": {"en": "forest", "zh": "森林"}})
                data = await self.post("translate", {"provider": platform, "texts": ["forest", "蓝天"]})
                self.assertEqual(data["pairs"][1], pair)
                self.assertEqual(request.call_args.args, ("POST", url + "/chat/completions"))
                kwargs = request.call_args.kwargs
                self.assertEqual(kwargs["headers"]["Authorization"], "Bearer " + params["key"])
                self.assertFalse(kwargs["allow_redirects"])
                self.assertEqual(kwargs["json"]["model"], model)
                self.assertEqual(kwargs["json"]["response_format"]["type"], "json_object")
                self.assertNotIn(params["key"], str(kwargs["json"]))
                if platform == "deepseek":
                    self.assertEqual(kwargs["json"]["thinking"], {"type": "disabled"})
                else:
                    self.assertFalse(kwargs["json"]["store"])
                reply.status = 401
                await self.post("translate", {"provider": platform, "texts": ["forest"]}, 400)

    async def test_bad_output_cannot_shift_translations(self):
        await self.post("save", self.credentials)
        pair = {"en": "sky", "zh": "天空"}
        payload = {"provider": "openai", "texts": ["sky", "other"]}
        with patch.object(tr, "call_service", new_callable=AsyncMock) as call:
            call.return_value = response({"0": pair})
            await self.post("translate", payload, 400)
            call.return_value = response({"1": {"en": "other", "zh": "other"}, "0": pair})
            self.assertEqual((await self.post("translate", payload))["pairs"], [pair, None])


    async def test_member_status_is_explicit_and_never_takes_api_keys(self):
        client = tr.codex_client
        with patch.object(client, "executable", return_value="codex"), patch.object(client, "run_cli") as run:
            await self.post("status", {})
            await self.post("translate", {"provider": "codex", "texts": []}, 400)
            await self.post("translate", {"provider": "codex", "texts": ["a"] * 65}, 400)
            await self.post("login", {"provider": "codex", "key": "do-not-read"}, 400)
            await self.post("clear", {"provider": "codex"}, 400)
            await self.post("save", {**self.credentials, "provider": "codex"}, 400)
            run.assert_not_called()
            run.return_value = (0, "logged in using an api key: secret-fragment")
            data = await self.post("login", {"provider": "codex"})
            self.assertFalse(data["configured"])
            self.assertNotIn("secret-fragment", str(data))
            run.assert_called_once()
            self.assertEqual(run.call_args.args[1], ["login", "status"])
            run.side_effect = [(1, "not logged in"), (0, "private url"), (0, "logged in using chatgpt")]
            data = await self.post("login", {"provider": "codex"})
            self.assertTrue(data["configured"])
            self.assertNotIn("private url", str(data))
            self.assertEqual(run.call_args_list[-2].args[1][0], "login")
            self.assertEqual(list(self.directory.iterdir()), [])

    async def test_member_uses_isolated_cli_and_same_pair_checks(self):
        client = tr.codex_client
        words = ["blue sky", "晨雾", "untrusted $(text)"]
        payload = {"provider": "codex", "texts": words}
        pairs = {"2": {"en": "word", "zh": "词"}, "0": {"en": "blue sky", "zh": "蓝天"},
                 "1": {"en": "morning mist", "zh": "晨雾"}}
        folders = []

        def fake_run(args, **kw):
            self.assertNotIn("OPENAI_API_KEY", kw["env"])
            self.assertNotIn("OPENAI_BASE_URL", kw["env"])
            self.assertNotIn("CODEX_API_KEY", kw["env"])
            self.assertFalse(kw["shell"])
            if "exec" not in args:
                self.assertEqual(args[1:], ["login", "status"])
                return subprocess.CompletedProcess(args, 0, b"Logged in using ChatGPT")
            self.assertIn('forced_login_method="chatgpt"', args)
            self.assertIn("--ephemeral", args)
            self.assertIn("--ignore-user-config", args)
            self.assertIn("read-only", args)
            self.assertIn("--no-subagents", args)
            self.assertIn("shell_tool", args)
            self.assertNotIn(words[2], " ".join(args))
            self.assertEqual(list(json.loads(kw["input"]).values()), words)
            schema = Path(args[args.index("--output-schema") + 1])
            self.assertEqual(json.loads(schema.read_text())["required"], ["0", "1", "2"])
            answer = Path(args[args.index("--output-last-message") + 1])
            self.assertEqual(answer.parent, Path(kw["cwd"]))
            folders.append(answer.parent)
            answer.write_text(json.dumps(pairs))
            return subprocess.CompletedProcess(args, 0, b"")

        with (patch.dict(os.environ, {"OPENAI_API_KEY": "test", "CODEX_API_KEY": "test", "OPENAI_BASE_URL": "test"}),
              patch.object(client, "executable", return_value="codex"), patch.object(subprocess, "run", fake_run),
              patch.object(tr, "call_service") as service):
            reply = await self.post("translate", payload)
            self.assertEqual(reply["pairs"], [pairs[str(i)] for i in range(3)])
            del pairs["1"]
            await self.post("translate", payload, 400)
            self.assertTrue(folders and all(not folder.exists() for folder in folders))
            service.assert_not_called()

    async def test_membership_failure_cannot_fall_back_to_api(self):
        client = tr.codex_client
        await self.post("save", self.credentials)
        payload = {"provider": "codex", "texts": ["morning mist"]}
        with (patch.object(client, "executable", return_value=None) as binary,
              patch.object(client, "run_cli") as run, patch.object(tr, "call_service") as service):
            status = await self.post("status", {"provider": "codex"})
            self.assertEqual(status["state"], "missing")
            await self.post("translate", payload, 400)
            run.assert_not_called()
            binary.return_value = "codex"
            run.return_value = (1, "not logged in")
            await self.post("translate", payload, 400)
            self.assertEqual(run.call_count, 1)
            run.side_effect = [(0, "logged in using chatgpt"), (1, "usage limit secret-fragment")]
            failure = await self.post("translate", payload, 400)
            self.assertIn("限制", failure["error"])
            self.assertNotIn("secret-fragment", str(failure))
            service.assert_not_called()


if __name__ == "__main__":
    unittest.main()
