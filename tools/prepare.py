"""Evaluate the original checkpoints and prepare static and browser experiments."""
import argparse
import base64
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torchvision.datasets import CIFAR10, FashionMNIST

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
REPORT = ROOT / 'reports'
FIXTURES = REPORT / 'fixtures'
FASHION = 'CCN_FashionMNIST_m_03.pth'
COLOR = 'CNN_CIFAR10.pth'
MEAN = [0.4914, 0.4822, 0.4465]
STD = [0.2470, 0.2435, 0.2616]
ROUNDS = [
    ('fashion', 39, [7,9,5], 'High at the ankle, with a flat sole and a rounded toe.'),
    ('color', 82, [1,9,8], 'A low blue body with wheels, viewed from the side.'),
    ('fashion', 6, [6,2,3,4,0], 'A long-sleeved outer layer with a front fastening.'),
    ('color', 67, [0,4,2,3,6], 'A small winged shape with a pointed beak perched against blue.'),
    ('fashion', 49, list(range(10)), 'Long sleeves with a V-shaped neckline and no visible buttons.'),
    ('color', 0, list(range(10)), 'A small furry animal with pointed ears curled up on fabric.'),
]


def block(inputs, outputs, norm=False):
    layers = []
    for channels in (inputs, outputs):
        layers.append(nn.Conv2d(channels, outputs, 3, padding=1))
        if norm:
            layers.append(nn.BatchNorm2d(outputs))
        layers.append(nn.ReLU())
    return nn.Sequential(*layers, nn.MaxPool2d(2))


class Fashion(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv_block1 = block(1, 10)
        self.conv_block2 = block(10, 10)
        self.classifier = nn.Sequential(nn.Flatten(), nn.Linear(490, 10))

    def forward(self, x):
        return self.classifier(self.conv_block2(self.conv_block1(x)))


class Color(nn.Module):
    def __init__(self):
        super().__init__()
        self.firstblock = block(3, 32, True)
        self.secondblock = block(32, 64, True)
        self.thirdblock = block(64, 128)
        self.Classification = nn.Sequential(nn.Flatten(), nn.Linear(4096, 10))

    def forward(self, x):
        # The notebook registers thirdblock but never calls it.
        return self.Classification(self.secondblock(self.firstblock(x)))


class Explain(nn.Module):
    def __init__(self, model):
        super().__init__()
        if isinstance(model, Fashion):
            first, second, classifier = model.conv_block1, model.conv_block2, model.classifier
        else:
            first, second, classifier = model.firstblock, model.secondblock, model.Classification
        self.features = first[:-1]
        self.pool = first[-1]
        self.second = second
        self.classifier = classifier

    def forward(self, x):
        before = self.features(x)
        after = self.pool(before)
        final = self.second(after)
        return self.classifier(final), before, after, final


def encode(array):
    return base64.b64encode(array.tobytes()).decode()


def write(path, data):
    path.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')


@torch.no_grad()
def prepare(kind, dataset, weights, net):
    checkpoint = ROOT / weights
    net.load_state_dict(torch.load(checkpoint, map_location='cpu', weights_only=True), strict=True)
    net.eval()
    explain = Explain(net).eval()
    raw = np.asarray(dataset.data)
    y = np.asarray(dataset.targets)
    x = torch.tensor(raw, dtype=torch.float32) / 255
    if kind == 'color':
        x = ((x - torch.tensor(MEAN)) / torch.tensor(STD)).permute(0, 3, 1, 2).contiguous()
    else:
        x = x.unsqueeze(1)
    assert len(x) == len(y) == 10000
    def predict():
        return torch.cat([net(batch) for batch in x.split(128)]).argmax(1).numpy()
    pred = predict()
    assert np.array_equal(pred, predict())
    correct = int((pred == y).sum())
    print(kind, correct, '/', len(y), flush=True)
    model_path = PUBLIC / (kind + '.onnx')
    if not args.samples_only:
        import onnx
        torch.onnx.export(explain, x[:1], str(model_path), input_names=['image'],
                          output_names=['scores','before','after','final'], opset_version=17,
                          dynamo=False)
        onnx.checker.check_model(str(model_path))
    meta = dict(checkpoint=weights, sha256=hashlib.sha256(checkpoint.read_bytes()).hexdigest(),
                labels=dataset.classes, correct=correct, total=len(y), repeatMatches=True,
                errors={name:int(((y == i) & (pred != i)).sum()) for i,name in enumerate(dataset.classes)})
    if not args.samples_only:
        meta.update(onnxBytes=model_path.stat().st_size, onnxHash=hashlib.sha256(model_path.read_bytes()).hexdigest(), onnx=onnx.__version__)
    cases = []
    rounds = {}
    ids = [int(np.flatnonzero(y == i)[0]) for i in range(10)]
    ids.extend(i for k,i,_,_ in ROUNDS if k == kind)
    for i in dict.fromkeys(ids):
        image = x[i:i+1]
        scores, before, after, final = explain(image)
        torch.testing.assert_close(net(image), scores)
        assert scores.argmax().item() == pred[i]
        outputs = [t.numpy() for t in (scores, before, after, final)]
        cases.append(dict(index=i, pixels=encode(raw[i]), input=encode(image.numpy()),
                          outputs=[encode(t) for t in outputs]))
        for pos,(k,idx,options,clue) in enumerate(ROUNDS):
            if (kind,i) != (k,idx):
                continue
            assert int(y[i]) in options
            ch = int(before[0].flatten(1).std(1).argmax())
            rounds[pos] = dict(kind=kind, index=i, truth=int(y[i]), options=options, clue=clue,
                               pixels=encode(raw[i]), scores=scores[0].tolist(), channel=ch,
                               before=encode(outputs[1][0,ch]), after=encode(outputs[2][0,ch]))
            print('Round', pos+1, 'reference', y[i], 'full', pred[i], 'visible',
                  max(options,key=lambda j:scores[0,j].item()))
    write(FIXTURES / (kind+'.json'), cases)
    return meta, rounds


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--fashion', type=Path, default=ROOT/'.cache'/'data')
    parser.add_argument('--cifar', type=Path, default=ROOT/'.cache'/'data')
    parser.add_argument('--download', action='store_true')
    parser.add_argument('--samples-only', action='store_true')
    args = parser.parse_args()
    torch.set_num_threads(4)
    FIXTURES.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(exist_ok=True)
    fm, f = prepare('fashion', FashionMNIST(args.fashion,train=False,download=args.download), FASHION, Fashion())
    cm, c = prepare('color', CIFAR10(args.cifar,train=False,download=args.download), COLOR, Color())
    write(REPORT/'evaluation.json', dict(torch=torch.__version__, fashion=fm, color=cm))
    write(PUBLIC/'rounds.json', dict(rounds=[(f|c)[i] for i in range(6)],
          correct=dict(fashion=fm['correct'],color=cm['correct'])))
