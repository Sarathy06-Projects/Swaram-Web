import { createRoot } from "react-dom/client";
import VoiceBar from "./VoiceBar";
import "./style.css";

export default defineContentScript({
  matches: ["<all_urls>"],
  runAt: "document_idle",
  cssInjectionMode: "ui",
  async main(ctx) {
    const ui = await createShadowRootUi(ctx, {
      name: "svaram-voice-bar",
      position: "inline",
      anchor: "body",
      onMount(container) {
        const app = document.createElement("div");
        container.append(app);
        const root = createRoot(app);
        root.render(<VoiceBar />);
        return root;
      },
      onRemove(root) {
        root?.unmount();
      },
    });

    browser.runtime.onMessage.addListener((message) => {
      if (message?.type === "TOGGLE_FLOATING_BAR") {
        if (ui.mounted) {
          ui.remove();
        } else {
          ui.mount();
        }
      }
    });
  },
});
