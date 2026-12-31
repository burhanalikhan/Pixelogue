# Pixelogue

**Live website** · [pixelogue-phi.vercel.app](https://pixelogue-phi.vercel.app/)

Play six rounds against Burhan Ali Khan’s Fashion-MNIST and CIFAR-10 classifiers. Open a result to inspect the model input, try a max pooling calculation and follow the matching PyTorch code. Photo lab handles personal pictures in the browser.

## Run the website

Use Node.js 24 and npm from the project folder. The exported weights and six prepared examples are included. Python is only needed to regenerate them.

```powershell
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5180
```

Open [the development site](http://127.0.0.1:5180). To preview the release, use the following commands and open the address printed by Vite.

```powershell
npm.cmd run build
npm.cmd run preview
```

Use a web server to serve the contents of `dist`. Opening the HTML directly from disk can block modules and model loading. The [release report](./reports/Release.md) covers local verification.

## Where to start reading

| File | What to look for |
| --- | --- |
| [main.tsx](./src/main.tsx) | Round order, guess locking, scores, review and replay |
| [model.ts](./src/model.ts) | Model labels, normalization, scoring and patch coordinates |
| [Visual.tsx](./src/Visual.tsx) | Enlarged pixels, channel selection, softmax and interactive pooling |
| [Lab.tsx](./src/Lab.tsx) | Image decoding, cropping, brightness and discarding stale predictions |
| [inference.ts](./src/inference.ts) | Single-threaded WebAssembly inference and feature map selection |
| [prepare.py](./tools/prepare.py) | Rebuilding the classifiers, evaluating both test splits and preparing ONNX and sample data |

The opening illustration uses a blue tint with darker ink for brighter clothing pixels. The lesson shows the original grayscale values. For a scored round, each side gets the same options. The score counts the highest model score within those choices. The lesson always shows the distribution over all ten labels. The six curated examples cannot estimate test accuracy.

## Recreate the model artifacts

For optional regeneration, place the original two PyTorch checkpoints in this folder using the names in [evaluation.json](./reports/evaluation.json). They are excluded from Git. Use a fresh Python 3.12 or 3.13 environment. The [requirements](./tools/requirements.txt) target the PyTorch and ONNX versions used in the release. The three website artifacts are `public/fashion.onnx`, `public/color.onnx` and `public/rounds.json`. Rebuild the website after regenerating them.

```powershell
uv venv --python 3.12 .model-env
uv pip install --python .model-env/Scripts/python.exe -r tools/requirements.txt
.\.model-env\Scripts\python.exe tools/prepare.py --download
```

For existing datasets, replace `--download` with `--fashion <folder containing FashionMNIST> --cifar <folder containing cifar-10-batches-py>`. Use trusted copies of the original datasets. The exporter uses evaluation mode and does not train or modify the original checkpoints.

## Verify the build

Run the unit tests and production browser suite with Chrome installed. The browser suite starts and closes its own local Vite preview on port 4196.

```powershell
npm.cmd test
npm.cmd run build
npx.cmd playwright install firefox webkit
npm.cmd run test:browser
```

After preparing reference inputs, start the development server on port 5180 and run `node tests/parity.mjs` from a second terminal. This checks all 10 class examples plus the additional challenge cases for each model. The test reads local fixtures from `reports/fixtures`. Those test inputs are excluded from the website.

## Publish when ready

Use a static host with HTTPS. Upload the contents of `dist` together. Keep the relative paths and serve WebAssembly as `application/wasm`. Enable compression for the runtime. Revalidate the HTML, JSON and ONNX files together when changing models. The ZIP contains the complete build. Keep the previous release available until both models and the first round work from the published URL. Restore the previous build as a unit if necessary.

The development server is intended for local use. Only the static build belongs on the public host. The ONNX model files are downloadable by design. Personal images are processed on the visitor’s device.
