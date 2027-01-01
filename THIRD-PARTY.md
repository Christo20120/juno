# What Juno uses

None of these are in this repository. The installer downloads them from their official sources.

| Part | Used for | Licence |
| --- | --- | --- |
| [Electron](https://github.com/electron/electron) | The app window | MIT |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Running the speech models | Apache 2.0 |
| [X-ASR](https://github.com/Gilgamesh-J/X-ASR), converted by sherpa-onnx | Turning speech into words | Apache 2.0 |
| [Kokoro v1.0](https://huggingface.co/hexgrad/Kokoro-82M), converted by sherpa-onnx | Juno's voice | Apache 2.0 |

`tools/make-words.js` builds extra pronunciations from Kokoro's word list on your PC.

Claude Code is not included. Install it yourself from Anthropic, under Anthropic's terms.
