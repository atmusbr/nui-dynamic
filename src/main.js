import { createApp } from "vue";
import App from "./App.vue";
import isBrowser from "@utils/isBrowser";
import "./style.css";

async function bootstrap() {
  // Mock de NUI só no dev E só fora do FiveM (navegador). Em produção
  // `import.meta.env.DEV` é false → import dinâmico vira código morto e o mock
  // NÃO entra no bundle. Dentro do CEF do FiveM (debug), isBrowser() é false →
  // mock não carrega. O await garante o patch de fetch antes do mount.
  if (import.meta.env.DEV && isBrowser()) {
    await import("./mock/browser");
  }
  createApp(App).mount("#app");
}

bootstrap();
