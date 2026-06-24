<script setup>
import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount,
} from "vue";
import registerTheme from "@utils/registerTheme";
import fetchNui from "@utils/fetchNui";
import { theme } from "@stores/theme";
import { useNuiEvent } from "@composables/useNuiEvent";
import { useKeyHandler } from "@composables/useKeyHandler";
import { vTooltip } from "@/directives/tooltip";
import Item from "@components/Item";
import VirtualList from "@components/VirtualList";
import Left from "@icons/Left";
import Scribble from "@icons/Scribble";
import Search from "@icons/Search";

const display = ref(false);
const menus = ref([]);
const current = ref(null);
const search = ref("");
const listRef = ref(null);
const searchRef = ref(null);
// Índice (em visibleMenus) destacado pela navegação por teclado.
const activeIndex = ref(-1);

// Acima disso, mostra o campo de busca no topo da lista.
const SEARCH_THRESHOLD = 8;

// Normaliza p/ busca: remove acentos e caixa.
const norm = (s) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const stripHtml = (s) => (s ?? "").replace(/<[^>]*>/g, "");

const findMenu = (id, list = menus.value) => {
  if (!id && id !== 0) return null;
  if (!list || list.length <= 0) return null;
  for (const m of list) {
    if ("id" in m && m.id === id) return m;
    if (m.submenus) {
      const found = findMenu(id, m.submenus);
      if (found) return found;
    }
  }
  return null;
};

const view = computed(() => {
  if (!current.value)
    return { id: "", menus: menus.value, title: "", parentId: "" };
  if (!("id" in current.value))
    return { id: "", menus: [], title: "", parentId: "" };
  const id = current.value.id;
  if (!id && id !== 0) return { id: "", menus: [], title: "", parentId: "" };
  const m = findMenu(id);
  return m
    ? {
        id: "id" in m ? String(m.id) : "",
        parentId:
          typeof m.parentId === "string" || typeof m.parentId === "number"
            ? String(m.parentId)
            : "",
        title: m.title,
        menus: m.submenus,
      }
    : { id: "", menus: [], title: "", parentId: "" };
});

const showSearch = computed(
  () => (view.value.menus?.length ?? 0) > SEARCH_THRESHOLD,
);

// Itens do menu atual, filtrados pela busca (título + descrição, sem acento).
const visibleMenus = computed(() => {
  const list = view.value.menus ?? [];
  const q = norm(search.value.trim());
  if (!q) return list;
  return list.filter(
    (m) =>
      norm(stripHtml(m.title)).includes(q) ||
      norm(stripHtml(m.description)).includes(q),
  );
});

// Troca de menu zera a busca.
watch(
  () => view.value.id,
  () => {
    search.value = "";
  },
);

const removeMenu = (id, list = menus.value) => {
  if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (m) {
      if ("id" in m && m.id === id) {
        list.splice(i, 1);
        return true;
      }
      if (m.submenus && removeMenu(id, m.submenus)) return true;
    }
  }
  return false;
};

const goBack = (id) => {
  const parentId = view.value.parentId;
  if (parentId && parentId.trim() !== "") {
    const key = isNaN(Number(parentId)) ? parentId : Number(parentId);
    current.value = findMenu(key);
  } else {
    current.value = null;
  }
  if (id) removeMenu(id);
};

const clickTrigger = (trigger, server, param) => {
  fetchNui("Clicked", { Trigger: trigger, Server: server, Param: param });
};

const isSelectable = (m) =>
  !!(
    (m.submenus && m.submenus.length) ||
    (m.trigger && String(m.trigger).trim() !== "")
  );

// Índices navegáveis (pula progress e itens sem ação).
const selectable = computed(() => {
  const out = [];
  visibleMenus.value.forEach((m, i) => {
    if (isSelectable(m)) out.push(i);
  });
  return out;
});

// Ativa o item destacado: mesma lógica do clique no Item.
const activate = (m) => {
  if (!m) return;
  if (m.submenus && m.submenus.length && "id" in m && (m.id || m.id === 0)) {
    current.value = findMenu(m.id);
  }
  if (m.trigger && String(m.trigger).trim() !== "") {
    clickTrigger(m.trigger, m.server, m.param);
  }
  if (m.back) {
    goBack(
      typeof m.parentId === "string" || typeof m.parentId === "number"
        ? m.parentId
        : "",
    );
  }
};

// Move o destaque entre os selecionáveis (com wrap) e rola até ele.
const move = (dir) => {
  const sel = selectable.value;
  if (!sel.length) return;
  let pos = sel.indexOf(activeIndex.value);
  if (pos === -1) pos = dir > 0 ? -1 : 0;
  pos = (pos + dir + sel.length) % sel.length;
  activeIndex.value = sel[pos];
  nextTick(() => listRef.value?.scrollToIndex(activeIndex.value));
};

const inInput = () =>
  typeof document !== "undefined" &&
  document.activeElement &&
  document.activeElement.tagName === "INPUT";

// Lista mudou (menu/busca): zera o destaque (só volta ao usar as setas).
watch(visibleMenus, () => {
  activeIndex.value = -1;
});

const addButton = (data) => {
  if (!data) return;
  const {
    Title,
    Description,
    Trigger,
    Param,
    ParentId,
    Server,
    Back,
    Icon,
    Id,
  } = data;
  if (
    (typeof ParentId !== "string" &&
      typeof ParentId !== "number" &&
      ParentId !== false) ||
    typeof Title !== "string" ||
    typeof Description !== "string" ||
    typeof Trigger !== "string" ||
    (typeof Param !== "string" && typeof Param !== "boolean") ||
    typeof Server !== "boolean"
  )
    return;
  const button = {
    parentId: ParentId,
    title: Title,
    description: Description,
    trigger: Trigger,
    param: Param,
    server: Server,
    back: Back ?? false,
    icon: typeof Icon === "string" ? Icon : "",
    submenus: [],
  };
  // Id opcional p/ permitir UpdateItem/RemoveItem depois.
  if (typeof Id === "string" || typeof Id === "number") button.id = Id;
  if (
    ParentId === false ||
    (typeof ParentId !== "string" && typeof ParentId !== "number")
  ) {
    menus.value.push(button);
  } else {
    const m = findMenu(ParentId);
    if (m) m.submenus.push(button);
  }
};

const addMenu = (data) => {
  if (!data) return;
  const { Title, Description, Id, ParentId, Icon } = data;
  if (
    (typeof Id !== "string" && typeof Id !== "number") ||
    typeof Title !== "string" ||
    typeof Description !== "string"
  )
    return;
  if (ParentId !== undefined && typeof ParentId !== "string") return;
  const menu = {
    id: Id,
    parentId: ParentId,
    title: Title,
    description: Description,
    icon: typeof Icon === "string" ? Icon : "",
    submenus: [],
  };
  if (ParentId) {
    const m = findMenu(ParentId);
    if (m) m.submenus.push(menu);
  } else {
    menus.value.push(menu);
  }
};

const addProgress = (data) => {
  if (!data) return;
  const {
    Title,
    Description,
    ParentId,
    Icon,
    Value,
    Segments,
    Color,
    Gradient,
    Id,
    Trigger,
    Param,
    Server,
    Back,
  } = data;
  if (typeof Title !== "string" || typeof Description !== "string") return;
  if (ParentId !== undefined && typeof ParentId !== "string") return;
  const item = {
    type: "progress",
    parentId: ParentId,
    title: Title,
    description: Description,
    icon: typeof Icon === "string" ? Icon : "",
    value: typeof Value === "number" ? Value : 0,
    segments: typeof Segments === "number" ? Segments : 0,
    color: typeof Color === "string" ? Color : undefined,
    gradient: Gradient === true,
    submenus: [],
  };
  // Opcional: torna o progress clicável como um botão.
  if (typeof Trigger === "string") item.trigger = Trigger;
  if (typeof Param === "string" || typeof Param === "boolean")
    item.param = Param;
  if (typeof Server === "boolean") item.server = Server;
  if (Back !== undefined) item.back = Back === true;
  if (typeof Id === "string" || typeof Id === "number") item.id = Id;
  if (ParentId) {
    const m = findMenu(ParentId);
    if (m) m.submenus.push(item);
  } else {
    menus.value.push(item);
  }
};

// Item genérico: escolhe o tipo via `Type` ("button" | "menu" | "progress").
// Sem Type → "button".
const addItem = (data) => {
  if (!data) return;
  if (data.Type === "menu") addMenu(data);
  else if (data.Type === "progress") addProgress(data);
  else addButton(data);
};

useNuiEvent("AddItem", addItem);

// Lote de itens (qualquer tipo). Payload = array, ou { Items: [...] }.
useNuiEvent("AddItems", (data) => {
  const list = Array.isArray(data) ? data : data?.Items;
  if (Array.isArray(list)) list.forEach(addItem);
});

// Atualiza qualquer item (por Id) ao vivo — só os campos enviados. Reativo,
// funciona mesmo se o item estiver fora da viewport (virtualizado).
useNuiEvent("UpdateItem", (data) => {
  if (data?.Id === undefined) return;
  const m = findMenu(data.Id);
  if (!m) return;
  if (typeof data.Title === "string") m.title = data.Title;
  if (typeof data.Description === "string") m.description = data.Description;
  if (typeof data.Icon === "string") m.icon = data.Icon;
  if (typeof data.Value === "number") m.value = data.Value;
  if (typeof data.Segments === "number") m.segments = data.Segments;
  if (typeof data.Color === "string") m.color = data.Color;
  if (data.Gradient !== undefined) m.gradient = data.Gradient === true;
  if (typeof data.Trigger === "string") m.trigger = data.Trigger;
  if (typeof data.Param === "string" || typeof data.Param === "boolean")
    m.param = data.Param;
  if (typeof data.Server === "boolean") m.server = data.Server;
  if (data.Back !== undefined) m.back = data.Back === true;
});

useNuiEvent("RemoveItem", (data) => {
  if (data?.Id === undefined) return;
  removeMenu(data.Id);
});

useNuiEvent("Open", () => {
  display.value = true;
});

useNuiEvent("Close", () => {
  display.value = false;
  current.value = null;
  menus.value = [];
  activeIndex.value = -1;
});

useKeyHandler("Escape", () => {
  fetchNui("Close");
  display.value = false;
  current.value = null;
  menus.value = [];
  activeIndex.value = -1;
});

// Navegação por teclado.
useKeyHandler("ArrowDown", (e) => {
  if (!display.value) return;
  e.preventDefault();
  move(1);
});
useKeyHandler("ArrowUp", (e) => {
  if (!display.value) return;
  e.preventDefault();
  move(-1);
});
useKeyHandler("Enter", (e) => {
  if (!display.value) return;
  e.preventDefault();
  activate(visibleMenus.value[activeIndex.value]);
});
useKeyHandler("ArrowLeft", (e) => {
  if (!display.value || inInput()) return;
  e.preventDefault();
  if (current.value) goBack();
});
useKeyHandler("Backspace", (e) => {
  if (!display.value || inInput()) return;
  e.preventDefault();
  if (current.value) goBack();
});

// Digitou um caractere com a busca visível? Manda o foco pro campo (o próprio
// caractere já entra no input).
const focusSearchOnType = (e) => {
  if (!display.value || !showSearch.value || inInput()) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
  searchRef.value?.focus();
};
onMounted(() => window.addEventListener("keydown", focusSearchOnType));
onBeforeUnmount(() => window.removeEventListener("keydown", focusSearchOnType));

onMounted(() => {
  registerTheme({
    main: {
      rgb: true,
      fromTo: true,
      hover: true,
      grayscaleCheck: true,
      default: "#5865f2",
    },
    mainText: { rgb: true, default: "#ffffff" },
    shadow: { variable: "shadow", default: true },
    common: { rgb: true, default: "#6fc66a" },
    rare: { rgb: true, default: "#6ac6c5" },
    epic: { rgb: true, default: "#c66a75" },
    legendary: { rgb: true, default: "#c6986a" },
  });
});
</script>

<template>
  <div class="size-full flex items-center justify-center">
    <Transition name="fade">
      <div
        v-if="display && theme.shadow"
        class="absolute z-0 top-0 left-0 size-full bg-default pointer-events-none"
      >
        <div class="opacity-50">
          <Scribble
            class="absolute -top-[25rem] -left-[17.5rem] w-[50rem] h-[50rem] opacity-5"
            :class="theme.grayscale ? 'text-white' : 'text-main'"
          />
          <div
            class="absolute -top-[34.5rem] -left-[30rem] w-[60rem] h-[60rem] opacity-40"
            :class="
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle'
            "
          ></div>
          <Scribble
            class="absolute -top-[29.5rem] -left-[25rem] w-[50rem] h-[50rem]"
            :class="theme.grayscale ? 'text-white opacity-50' : 'text-main'"
          />
          <div
            class="absolute -top-[17.5rem] -left-[15.5rem] w-[60rem] h-[60rem] opacity-20"
            :class="
              theme.grayscale
                ? 'bg-shadow-circle-grayscale'
                : 'bg-shadow-circle'
            "
          ></div>
        </div>
      </div>
    </Transition>
    <Transition name="fade-left" appear>
      <div
        v-if="display"
        :key="view.id"
        class="absolute top-1/2 -translate-y-1/2 left-10 z-50 w-96 flex flex-col gap-2 max-h-[80%] overflow-hidden"
      >
        <div v-if="current" class="flex items-center gap-4">
          <button
            v-tooltip="'Voltar'"
            class="w-10 h-10 min-w-10 min-h-10 max-w-10 max-h-10 flex items-center justify-center text-sm font-semibold text-white/50 transition-colors rounded-md bg-from/50"
            :class="
              theme.grayscale
                ? 'hover:bg-white hover:text-from'
                : 'hover:bg-main hover:text-mainText'
            "
            @click="goBack()"
          >
            <Left class="w-5 h-5 min-w-5 min-h-5 max-w-5 max-h-5" />
          </button>
          <div class="flex-1 pr-1 leading-none">
            <p class="text-xs font-medium text-white/50">Você está em:</p>
            <h1
              class="text-lg font-extrabold leading-tight"
              v-html="view.title"
            ></h1>
          </div>
        </div>
        <div v-if="showSearch" class="relative mt-2">
          <Search
            class="size-5 absolute top-1/2 right-4 -translate-y-1/2 pointer-events-none text-white/50"
          />
          <input
            ref="searchRef"
            v-model="search"
            type="text"
            placeholder="Pesquisar"
            class="w-full rounded-lg bg-from/50 ring-1 ring-white/5 py-3 pl-4 pr-12 text-sm placeholder:text-white/50 transition"
            :class="theme.grayscale ? 'focus:ring-white' : 'focus:ring-main'"
          />
        </div>
        <VirtualList
          ref="listRef"
          :items="visibleMenus"
          class="flex-1 scrollbar-hide pr-1 mt-2"
          v-slot="{ item, index }"
        >
          <Item
            :item="item"
            :active="index === activeIndex"
            @hover="activeIndex = -1"
            @open-menu="current = findMenu($event)"
            @click-trigger="clickTrigger"
            @go-back="goBack"
          />
        </VirtualList>
        <p
          v-if="showSearch && visibleMenus.length === 0"
          class="text-sm text-white/40 px-1 mt-1"
        >
          Nenhum resultado.
        </p>
      </div>
    </Transition>
  </div>
</template>
