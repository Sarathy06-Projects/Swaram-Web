import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Svaram",
    description: "Voice typing for the web",
    permissions: ["commands", "tabs"],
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
