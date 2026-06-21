<script setup>
import { ref, watch } from "vue";

/**
 * Renderiza inline um SVG salvo em `public/icons/<name>.svg`, buscado em runtime.
 * Como vai inline (v-html), o `fill="currentColor"` do SVG herda a cor do texto,
 * então o ícone acompanha o tema/hover. O cliente customiza só largando arquivos
 * `.svg` na pasta `icons/` — sem rebuild, sem lista fixa.
 */
const props = defineProps({
  name: { type: String, default: "" },
});

// Cache compartilhado entre instâncias (svg string ou null = falhou/inexistente).
const cache = new Map();
const svg = ref("");

async function load(name) {
  if (!name) {
    svg.value = "";
    return;
  }
  if (cache.has(name)) {
    svg.value = cache.get(name) ?? "";
    return;
  }
  try {
    const res = await fetch(`icons/${encodeURIComponent(name)}.svg`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    cache.set(name, text);
    if (props.name === name) svg.value = text;
  } catch (err) {
    cache.set(name, null);
    if (props.name === name) svg.value = "";
    console.warn(`[Icon] não encontrei icons/${name}.svg`, err);
  }
}

watch(() => props.name, load, { immediate: true });
</script>

<template>
  <span v-if="svg" class="icon-slot" v-html="svg"></span>
</template>

<style scoped>
.icon-slot {
  display: inline-flex;
}
.icon-slot :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
