import path from "path";
import { defineConfig, type PluginOption } from "vite";
import vue from "@vitejs/plugin-vue";
import obfuscatorPlugin from "vite-plugin-javascript-obfuscator";

export default defineConfig(({ command }) => {
  const plugins: PluginOption[] = [vue()];

  if (command === "build") {
    plugins.push(
      obfuscatorPlugin({
        include: [/src\/.*\.(ts|js|vue)$/],
        exclude: [/node_modules/],
        apply: "build",
        options: {
          compact: true,
          controlFlowFlattening: true,
          controlFlowFlatteningThreshold: 0.4,
          stringArray: true,
          stringArrayEncoding: ["base64"],
          stringArrayThreshold: 0.75,
          disableConsoleOutput: true,
        },
      }) as PluginOption
    );
  }

  return {
    root: path.resolve(__dirname),
    base: "./",
    plugins,
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
    },
    build: {
      outDir: path.resolve(__dirname, "..", "dist-frontend"),
      emptyOutDir: true,
      sourcemap: false,
      target: "es2022",
      rollupOptions: {
        onwarn(warning, warn) {
          if (warning.code === "SOURCEMAP_ERROR") return;
          warn(warning);
        },
      },
    },
  };
});
