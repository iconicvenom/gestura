"""Export Abuzaid01/asl-sign-language-classifier to ONNX for browser inference."""
import json
from pathlib import Path

import onnx
import torch
import torch.nn as nn
from huggingface_hub import hf_hub_download
from torchvision import models

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "models" / "asl-sign-language-classifier"
ONNX_DIR = OUT / "onnx"


class ASLResNet(nn.Module):
    def __init__(self, num_classes: int):
        super().__init__()
        self.model = models.resnet50(weights=None)
        num_features = self.model.fc.in_features
        self.model.fc = nn.Sequential(
            nn.Dropout(0.3),
            nn.Linear(num_features, 512),
            nn.BatchNorm1d(512),
            nn.ReLU(),
            nn.Dropout(0.2),
            nn.Linear(512, num_classes),
        )

    def forward(self, x):
        return self.model(x)


def main():
    config_path = hf_hub_download("Abuzaid01/asl-sign-language-classifier", "config.json")
    preprocessor_path = hf_hub_download(
        "Abuzaid01/asl-sign-language-classifier", "preprocessor_config.json"
    )
    weights_path = hf_hub_download(
        "Abuzaid01/asl-sign-language-classifier", "pytorch_model.bin"
    )

    with open(config_path) as f:
        config = json.load(f)

    model = ASLResNet(config["num_classes"])
    state_dict = torch.load(weights_path, map_location="cpu", weights_only=True)
    model.load_state_dict(state_dict)
    model.eval()

    ONNX_DIR.mkdir(parents=True, exist_ok=True)
    onnx_path = ONNX_DIR / "model.onnx"

    dummy = torch.randn(1, 3, 224, 224)
    torch.onnx.export(
        model,
        dummy,
        str(onnx_path),
        input_names=["pixel_values"],
        output_names=["logits"],
        dynamic_axes={"pixel_values": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
    )

    # Transformers.js-compatible config
    js_config = {
        "model_type": "resnet",
        "architectures": ["ResNetForImageClassification"],
        "num_labels": config["num_classes"],
        "id2label": {str(i): name for i, name in enumerate(config["class_names"])},
        "label2id": {name: i for i, name in enumerate(config["class_names"])},
    }

    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / "config.json", "w") as f:
        json.dump(js_config, f, indent=2)

    preprocessor = {
        "do_normalize": True,
        "do_rescale": True,
        "do_resize": True,
        "image_mean": [0.485, 0.456, 0.406],
        "image_std": [0.229, 0.224, 0.225],
        "image_processor_type": "ConvNextImageProcessor",
        "resample": 2,
        "rescale_factor": 0.00392156862745098,
        "size": {"shortest_edge": 224},
    }
    with open(OUT / "preprocessor_config.json", "w") as f:
        json.dump(preprocessor, f, indent=2)

    merged_path = ONNX_DIR / "model.merged.onnx"
    model_proto = onnx.load(str(onnx_path), load_external_data=True)
    onnx.save(model_proto, str(merged_path), save_as_external_data=False)
    merged_path.replace(onnx_path)
    data_file = ONNX_DIR / "model.onnx.data"
    if data_file.exists():
        data_file.unlink()

    print(f"Exported ONNX to {onnx_path}")


if __name__ == "__main__":
    main()
