# Pixelogue release check

This report covers the static build tested locally on Windows.

## Model evidence

| Network | Test result | Export | Browser comparison |
| --- | --- | --- | --- |
| [Fashion-MNIST](https://github.com/burhanalikhan/FashionMNist/blob/74c8390c7c121a2154e810d6ccd171fc8e5632a3/CNN.ipynb) | 8,813 / 10,000 (88.13%) | 33,296 bytes | 12 of 12 predictions matched |
| [CIFAR-10](https://github.com/burhanalikhan/CYFAR10_Computer_Vision/blob/f3b04c50263557675d5304694eb3f1b7e6bf027f/CIFAR.ipynb) | 8,128 / 10,000 (81.28%) | 428,470 bytes | 12 of 12 predictions matched |

Two passes per official test split returned identical labels. These figures use the saved weights in evaluation mode. The earlier notebook figures were 88.14% and 80.80%. Batch normalization in the CIFAR notebook was a reason to recheck the measurement. We have not isolated the exact reason for either difference. The CIFAR model’s unused third block is absent from the exported computation.

The exporter ran under Python 3.13 with PyTorch 2.7.1+cu118 on CPU, torchvision 0.22.1 and ONNX 1.18.0. See [class errors, label order and file hashes](./evaluation.json). The website runs ONNX Runtime Web 1.23.2 with WebAssembly.

The [Chrome reference check](./browser-parity.json) compared 710,664 values including input arrays, raw scores and maps before and after pooling. Each absolute difference was below 0.00001 plus 0.0001 times the absolute reference value. The largest observed difference was under 0.000005. These tests cover the prepared reference images. Personal photos can be quite different from the training sets.

## Website evidence

All five unit tests passed. [Chrome, Firefox and WebKit](./browser-all.json) completed six rounds with deliberate misses, replay, review, lesson controls, both local photo models, clearing a photo, an invalid file and a simulated failed model download. Both photo predictions used test samples encoded as PNG files. The only observed HTTP requests during those experiments fetched public JavaScript, WebAssembly and model files. The storage checks found no local or session storage entries, Cache Storage entries or IndexedDB databases where enumeration was available.

The first local Fashion-MNIST interaction took approximately one second in the desktop browser tests, including loading the runtime. The subsequent CIFAR-10 interaction took under 0.2 seconds with the runtime already loaded. These are local observations, not promises for visitors on other networks.

[Desktop challenge](./screen1440.png) · [Mobile layout](./screen390.png) · [Clothing lesson](./lesson0.png) · [Color lesson](./lesson1.png) · [Photo lab](./crop0.png) · [Models](./models.png)

Physical phone performance, peak device memory, a novice usability session and checks against a publicly hosted URL remain unverified. The mobile captures use resized desktop browser viewports. The failure test intentionally blocks a model request.
