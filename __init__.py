import folder_paths
from comfy_api.latest import ComfyExtension
from server import PromptServer

from .nodes.editor import AiyoPromptEditor
from .nodes.translator import register_routes

WEB_DIRECTORY = "./web"


class AiyoExtension(ComfyExtension):
    async def on_load(self):
        register_routes(PromptServer.instance.routes, folder_paths.get_system_user_directory("aiyo_prompt"))

    async def get_node_list(self):
        return [AiyoPromptEditor]


async def comfy_entrypoint():
    return AiyoExtension()
