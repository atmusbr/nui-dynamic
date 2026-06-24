<script setup>
import {
  ref,
  computed,
  watch,
  onMounted,
  onUpdated,
  onBeforeUnmount,
  nextTick,
} from "vue";

/**
 * Lista virtualizada: só renderiza as linhas visíveis (+ overscan), então
 * aguenta milhares de itens sem travar. Altura por linha é medida em runtime
 * (suporta linhas de tamanhos diferentes: botão, menu, progressbar...).
 *
 * Slot `default` recebe `{ item, index }` para renderizar cada linha.
 */
const props = defineProps({
  items: { type: Array, default: () => [] },
  estimate: { type: Number, default: 72 }, // altura estimada (px) p/ linha não medida
  gap: { type: Number, default: 8 }, // espaço entre linhas (px) — equivale a gap-2
  overscan: { type: Number, default: 6 }, // linhas extras renderizadas fora da viewport
});

const scroller = ref(null);
const inner = ref(null);
const scrollTop = ref(0);
const viewport = ref(0);

// Alturas medidas por índice (Map mutável; `version` dispara recálculo).
const heights = new Map();
const version = ref(0);

const sizeOf = (i) => heights.get(i) ?? props.estimate;

// Offsets acumulados, incluindo o gap entre linhas. offsets[i] = topo da linha i.
const offsets = computed(() => {
  version.value; // dependência p/ recalcular quando medições mudam
  const n = props.items.length;
  const arr = new Array(n + 1);
  arr[0] = 0;
  for (let i = 0; i < n; i++) arr[i + 1] = arr[i] + sizeOf(i) + props.gap;
  return arr;
});
const total = computed(() => offsets.value[props.items.length] || 0);

const range = computed(() => {
  const offs = offsets.value;
  const n = props.items.length;
  if (n === 0) return { start: 0, end: 0 };

  // primeira linha cujo fim ultrapassa o topo visível (busca binária)
  const top = scrollTop.value;
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (offs[mid + 1] <= top) lo = mid + 1;
    else hi = mid;
  }
  const start = Math.max(0, lo - props.overscan);

  const bottom = top + viewport.value;
  let end = lo;
  while (end < n && offs[end] < bottom) end++;
  end = Math.min(n, end + props.overscan);

  return { start, end };
});

const visible = computed(() => {
  const { start, end } = range.value;
  const out = [];
  for (let i = start; i < end; i++)
    out.push({ item: props.items[i], index: i });
  return out;
});

const topPad = computed(() => offsets.value[range.value.start] || 0);
const bottomPad = computed(() =>
  Math.max(0, total.value - (offsets.value[range.value.end] || 0)),
);

const onScroll = () => {
  scrollTop.value = scroller.value ? scroller.value.scrollTop : 0;
};

// Garante que a linha `i` fique visível (usado pela navegação por teclado).
const scrollToIndex = (i) => {
  const el = scroller.value;
  if (!el || i < 0 || i >= props.items.length) return;
  const top = offsets.value[i] || 0;
  const bottom = top + sizeOf(i);
  const cur = el.scrollTop;
  const vh = el.clientHeight;
  if (top < cur) el.scrollTop = top;
  else if (bottom > cur + vh) el.scrollTop = bottom - vh;
};

defineExpose({ scrollToIndex });

// Mede as linhas renderizadas e atualiza o Map de alturas.
const remeasure = () => {
  const root = inner.value;
  if (!root) return;
  let changed = false;
  for (const el of root.querySelectorAll("[data-vindex]")) {
    const i = Number(el.dataset.vindex);
    const h = el.offsetHeight;
    if (h && heights.get(i) !== h) {
      heights.set(i, h);
      changed = true;
    }
  }
  if (changed) version.value++;
};

let ro = null;
onMounted(() => {
  viewport.value = scroller.value ? scroller.value.clientHeight : 0;
  remeasure();
  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(() => {
      viewport.value = scroller.value ? scroller.value.clientHeight : 0;
      remeasure();
    });
    if (scroller.value) ro.observe(scroller.value);
  }
});
onUpdated(remeasure);
onBeforeUnmount(() => ro?.disconnect());

// Lista trocou (busca/menu): zera medições e volta ao topo.
watch(
  () => props.items,
  () => {
    heights.clear();
    version.value++;
    scrollTop.value = 0;
    nextTick(() => {
      if (scroller.value) scroller.value.scrollTop = 0;
      remeasure();
    });
  },
);
</script>

<template>
  <div ref="scroller" class="overflow-y-auto" @scroll="onScroll">
    <div
      ref="inner"
      :style="{ paddingTop: topPad + 'px', paddingBottom: bottomPad + 'px' }"
    >
      <div
        v-for="row in visible"
        :key="row.index"
        :data-vindex="row.index"
        :style="{ marginBottom: gap + 'px' }"
      >
        <slot :item="row.item" :index="row.index" />
      </div>
    </div>
  </div>
</template>
