"""ComfyUI-Knoten „Coepenick: nahtlos durch Verschieben“.

Bildmodelle auf Transformer-Basis (Z-Image, FLUX) kacheln nicht von selbst, und
das zirkuläre Auffüllen der Faltungen (ComfyUI-seamless-tiling) greift bei ihnen
nicht. Dieser Knoten verschiebt das latente Bild vor jedem Rechenschritt zyklisch
um einen zufälligen Versatz und schiebt das Ergebnis zurück. Der Bildrand liegt
so in jedem Schritt an anderer Stelle mitten im Bild und wird dort wie jede
andere Stelle ausgearbeitet – das fertige Bild schließt links↔rechts und
oben↔unten an. Dazu den VAE mit zirkulärem Auffüllen nehmen (MakeCircularVAE).

Einrichten: diese Datei nach ComfyUI/custom_nodes/ kopieren, ComfyUI neu starten.
"""

import torch


class CoepenickNahtlos:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "model": ("MODEL",),
            "seed": ("INT", {"default": 0, "min": 0, "max": 2**31 - 1}),
        }}

    RETURN_TYPES = ("MODEL",)
    FUNCTION = "patch"
    CATEGORY = "coepenick"

    def patch(self, model, seed):
        patched = model.clone()
        generator = torch.Generator().manual_seed(seed)

        def wrapper(apply_model, args):
            x = args["input"]
            height, width = x.shape[-2:]
            # gerade Versätze, damit das 2×2-Raster der Bildflicken erhalten bleibt
            dy = int(torch.randint(0, max(1, height // 2), (1,), generator=generator)) * 2
            dx = int(torch.randint(0, max(1, width // 2), (1,), generator=generator)) * 2
            out = apply_model(torch.roll(x, (dy, dx), (-2, -1)), args["timestep"], **args["c"])
            return torch.roll(out, (-dy, -dx), (-2, -1))

        patched.set_model_unet_function_wrapper(wrapper)
        return (patched,)


NODE_CLASS_MAPPINGS = {"CoepenickNahtlos": CoepenickNahtlos}
NODE_DISPLAY_NAME_MAPPINGS = {"CoepenickNahtlos": "Coepenick: nahtlos durch Verschieben"}
