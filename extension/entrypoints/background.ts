export default defineBackground(() => {
  async function toggleActiveTab() {
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (activeTab?.id === undefined) {
      return { ok: false, message: "No active tab is available." };
    }

    try {
      await browser.tabs.sendMessage(activeTab.id, { type: "TOGGLE_FLOATING_BAR" });
      return { ok: true };
    } catch {
      return { ok: false, message: "The voice bar is unavailable on this page." };
    }
  }

  browser.runtime.onMessage.addListener((message) => {
    if (message?.type === "TOGGLE_FLOATING_BAR") {
      return toggleActiveTab();
    }
    return undefined;
  });

  browser.commands.onCommand.addListener((command) => {
    if (command === "toggle-floating-bar") {
      void toggleActiveTab();
    }
  });
});
