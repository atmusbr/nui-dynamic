/**
 * Mock de ambiente NUI (FiveM) para rodar no navegador durante o dev.
 *
 * Fora do jogo não existe `GetParentResourceName`, o `fetch` para
 * `https://<resource>/<callback>` não resolve, e o client nunca dispara os
 * `SendNUIMessage`. Este módulo simula tudo isso. Todo o corpo fica atrás de
 * `import.meta.env.DEV && isBrowser()`, então em produção (`vite build`) vira
 * código morto e some do bundle, e dentro do CEF do FiveM não ativa.
 */
import isBrowser from "@utils/isBrowser";

if (import.meta.env.DEV && isBrowser()) {
  const THEME_URL = "https://cdn.atmus.dev.br/theme.json";
  const BACKGROUND_URL = "https://cdn.atmus.dev.br/background.jpg";
  const FAVICON_URL = "https://cdn.atmus.dev.br/favicon.png";

  // 1) Stub do resource name (usado por fetchNui/registerTheme).
  if (typeof window.GetParentResourceName !== "function") {
    window.GetParentResourceName = () => "dynamic";
  }

  // 2) Intercepta as chamadas NUI (https://<resource>/<callback>).
  const realFetch = window.fetch.bind(window);
  let themeCache = null;

  const getTheme = async () => {
    if (themeCache) return themeCache;
    try {
      const res = await realFetch(THEME_URL);
      themeCache = await res.json();
    } catch (err) {
      console.warn("[mock] falha ao buscar theme.json, usando defaults", err);
      themeCache = {};
    }
    return themeCache;
  };

  const callbacks = {
    Theme: () => getTheme(),
    Clicked: (body) => {
      console.log("[mock] Clicked", body);
      return {};
    },
    Close: () => {
      console.log("[mock] Close");
      return {};
    },
  };

  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : (input?.url ?? "");
    const match = /^https?:\/\/(?:dynamic|vrp|nui-fallback)\/(.+)$/.exec(url);
    if (!match) return realFetch(input, init);

    const method = match[1];
    let body = {};
    try {
      if (init?.body) body = JSON.parse(init.body);
    } catch {
      /* corpo não-JSON, ignora */
    }
    const handler = callbacks[method];
    const data = handler ? await handler(body) : {};
    return new Response(JSON.stringify(data ?? {}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  // 3) Favicon + fundo (simula a cena do jogo atrás da NUI transparente).
  const applyAssets = () => {
    let icon = document.querySelector("link[rel~='icon']");
    if (!icon) {
      icon = document.createElement("link");
      icon.rel = "icon";
      document.head.appendChild(icon);
    }
    icon.href = FAVICON_URL;

    const s = document.body.style;
    s.backgroundImage = `url("${BACKGROUND_URL}")`;
    s.backgroundSize = "cover";
    s.backgroundPosition = "center";
    s.backgroundRepeat = "no-repeat";
  };
  if (document.body) applyAssets();
  else document.addEventListener("DOMContentLoaded", applyAssets);

  // 4) Popula o menu via os mesmos eventos que o client mandaria.
  const send = (Action, Payload) =>
    window.postMessage({ Action, Payload }, "*");

  // Helpers pra testar QUALQUER message pelo console do navegador (window.nui).
  window.nui = {
    send,
    addItem: (p) => send("AddItem", p),
    addItems: (list) => send("AddItems", list),
    update: (Id, fields) => send("UpdateItem", { Id, ...fields }),
    remove: (Id) => send("RemoveItem", { Id }),
    open: () => send("Open"),
    close: () => send("Close"),
  };

  const seed = () => {
    // Topo: lote misto (menu + menu + botão) numa message só via AddItems.
    send("AddItems", [
      {
        Type: "menu",
        Id: "garage",
        Title: "Garagem",
        Description: "Gerencie seus veículos",
        Icon: "atm atm-car-05",
      },
      {
        Type: "menu",
        Id: "shop",
        Title: "Loja de Itens",
        Description: "Compre itens por <yellow>raridade</yellow>",
        Icon: "atm atm-store-01",
      },
      {
        Type: "button",
        ParentId: false,
        Title: "Configurações",
        Description: "Ajuste preferências",
        Trigger: "menu:settings",
        Param: false,
        Server: false,
        Back: false,
        Icon: "atm atm-settings-05",
        Id: "settings_btn",
      },
    ]);

    // Submenus da Garagem (ParentId: "garage").
    send("AddItem", {
      ParentId: "garage",
      Title: "Pegar veículo",
      Description: "Retira o veículo da garagem",
      Trigger: "garage:take",
      Param: "adder",
      Server: false,
      Back: false,
      Icon: "atm atm-car-05",
    });
    send("AddItem", {
      ParentId: "garage",
      Title: "Guardar veículo",
      Description: "Armazena o veículo atual",
      Trigger: "garage:store",
      Param: false,
      Server: true,
      Back: true,
      Icon: "atm atm-car-05",
    });
    send("AddItem", {
      Type: "menu",
      Id: "garage-history",
      Title: "Histórico",
      Description: "Últimos veículos usados",
      ParentId: "garage",
      Icon: "atm atm-history",
    });
    send("AddItem", {
      ParentId: "garage-history",
      Title: "Sultan RS",
      Description: "Usado <green>há 2 horas</green>",
      Trigger: "garage:take",
      Param: "sultanrs",
      Server: false,
      Back: false,
      Icon: "atm atm-car-05",
    });

    // Submenus da Loja (ParentId: "shop").
    send("AddItem", {
      ParentId: "shop",
      Title: "Poção comum",
      Description: "Item <common>comum</common> — barato",
      Trigger: "shop:buy",
      Param: "common",
      Server: true,
      Back: false,
    });
    send("AddItem", {
      ParentId: "shop",
      Title: "Amuleto <epic>épico</epic>",
      Description: "Item <epic>épico</epic> — <rare>raro</rare>",
      Trigger: "shop:buy",
      Param: "epic",
      Server: true,
      Back: false,
    });

    // Teste de carga: menu grande p/ validar virtualização + busca.
    send("AddItem", {
      Type: "menu",
      Id: "stress",
      Title: "Lista grande (500)",
      Description: "Teste de performance + busca",
      Icon: "atm atm-store-01",
    });
    const veiculos = ["Sultan", "Adder", "Zentorno", "Comet", "Banshee"];
    const lote = [];
    for (let i = 1; i <= 500; i++) {
      lote.push({
        ParentId: "stress",
        Title: `${veiculos[i % veiculos.length]} #${i}`,
        Description: `Opção número ${i}`,
        Trigger: "stress:pick",
        Param: String(i),
        Server: false,
        Back: false,
        Icon: "atm atm-car-05",
      });
    }
    send("AddItems", lote); // 500 itens numa message só

    // Progressbars (topo) — exemplos dos três modos.
    send("AddItem", {
      Type: "progress",
      Title: "Exemplo",
      Description: "Exemplo de progressbar.",
      Icon: "atm atm-car-05",
      Value: 100,
      Segments: 3,
    });
    send("AddItem", {
      Type: "progress",
      Id: "example",
      Title: "Exemplo",
      Description: "Exemplo de progressbar.",
      Value: 75,
    });
    send("AddItem", {
      Type: "progress",
      Id: "purity",
      Title: "Pureza",
      Description: "Nível do Fruto.",
      Value: 60,
      Segments: 12,
      Gradient: true,
    });
    send("AddItem", {
      Type: "progress",
      Id: "hydration",
      Title: "Hidratação",
      Description: "Nível de Água da Planta. (clique p/ regar)",
      Icon: "atm atm-droplet",
      Value: 67,
      Segments: 12,
      Color: "#38bdf8",
      // Progress clicável como botão:
      Trigger: "plant:water",
      Param: "tomato",
      Server: false,
    });

    send("Open");

    // ---- Demos automáticos de UpdateItem (ao vivo) ----
    // Hidratação: valor oscila (Value).
    let t = 0;
    setInterval(() => {
      t += 1;
      send("UpdateItem", {
        Id: "hydration",
        Value: Math.round(50 + 45 * Math.sin(t / 5)),
      });
    }, 700);

    // Exemplo: valor + cor mudando (Value + Color).
    const cores = ["#5865f2", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4"];
    let c = 0;
    setInterval(() => {
      c += 1;
      send("UpdateItem", {
        Id: "example",
        Value: (c * 13) % 101,
        Color: cores[c % cores.length],
      });
    }, 1500);

    // Pureza: valor oscila (segmentada com gradiente).
    let p = 0;
    setInterval(() => {
      p += 1;
      send("UpdateItem", {
        Id: "purity",
        Value: Math.round(55 + 40 * Math.sin(p / 4)),
      });
    }, 800);

    // Cheat-sheet no console pra testar o resto na mão.
    console.log(
      [
        "%c[mock] Helpers de teste (window.nui):",
        "  nui.update('hydration', { Value: 100 })            // muda valor",
        "  nui.update('example', { Color: '#22c55e' })        // muda cor",
        "  nui.update('purity', { Segments: 6, Gradient: false }) // muda dashes/gradiente",
        "  nui.update('settings_btn', { Title: 'Novo', Icon: 'store' }) // título/ícone",
        "  nui.remove('settings_btn')                          // remove por Id",
        "  nui.addItem({ ParentId: false, Title: 'Teste', Description: 'x',",
        "               Trigger: 't', Param: false, Server: false, Id: 'teste' })",
        "  nui.addItem({ Type: 'progress', Id: 'fome', Title: 'Fome', Description: '...', Value: 40, Segments: 10 })",
        "  nui.close() / nui.open()",
      ].join("\n"),
      "font-weight:bold",
    );
  };

  // Espera o mount/listeners (useNuiEvent registra no onMounted).
  setTimeout(seed, 50);
}
