import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Svaram",
    description: "Voice typing for the web",
    permissions: ["commands", "tabs", "storage", "clipboardWrite"],
    host_permissions: ["<all_urls>"],
    commands: {
      "toggle-floating-bar": {
        suggested_key: {
          default: "Alt+Space",
        },
        description: "Show or hide the Svaram voice bar",
      },
    },
  },
});
