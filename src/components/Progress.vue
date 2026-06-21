<script setup>
import { ref, computed, watch, onBeforeUnmount } from "vue";

/**
 * Barra de progresso. Três modos:
 *  - contínua (segments = 0): barra única preenchida por `value`%.
 *  - segmentada cor única (segments > 0): N blocos preenchidos na cor `color`.
 *  - segmentada gradiente (segments > 0 + gradient): blocos com escala
 *    vermelho→verde conforme a posição (tipo nível/qualidade).
 *
 * O preenchimento é uma única frente animada (líquido): o nível avança/recua
 * em uma só direção, então nunca há dois dashes enchendo ao mesmo tempo.
 */
const props = defineProps({
  // 0..100
  value: { type: Number, default: 0 },
  // 0 = contínua; > 0 = nº de blocos
  segments: { type: Number, default: 0 },
  // cor única (CSS). Default: cor principal do tema.
  color: { type: String, default: "rgb(var(--main))" },
  // ativa a escala vermelho→verde nos blocos preenchidos
  gradient: { type: Boolean, default: false },
});

const EMPTY = "rgb(255 255 255 / 0.12)";

// cor "heat" por posição t (0..1): vermelho (h0) → verde (h130)
const heat = (t) => `hsl(${Math.round(t * 130)} 62% 48%)`;

// Alvo (fração 0..1) e valor animado que persegue o alvo.
const target = computed(() =>
  Math.min(1, Math.max(0, (props.value || 0) / 100)),
);
const frac = ref(target.value);

let raf = null;
const tick = () => {
  const diff = target.value - frac.value;
  if (Math.abs(diff) < 0.0005) {
    frac.value = target.value;
    raf = null;
    return;
  }
  frac.value += diff * 0.18; // easing exponencial (~liquido)
  raf = requestAnimationFrame(tick);
};
watch(target, () => {
  if (raf == null) raf = requestAnimationFrame(tick);
});
onBeforeUnmount(() => {
  if (raf != null) cancelAnimationFrame(raf);
});

// Dashes: cada um recebe a fração que "transbordou" da frente única.
const blocks = computed(() => {
  const n = Math.max(0, Math.floor(props.segments || 0));
  if (n <= 0) return [];
  const exact = frac.value * n;
  return Array.from({ length: n }, (_, i) => ({
    fill: Math.min(1, Math.max(0, exact - i)),
    color: props.gradient ? heat(n === 1 ? 1 : i / (n - 1)) : props.color,
  }));
});

const barStyle = computed(() =>
  props.gradient
    ? {
        width: frac.value * 100 + "%",
        backgroundImage: `linear-gradient(to right, ${heat(0)}, ${heat(1)})`,
      }
    : { width: frac.value * 100 + "%", backgroundColor: props.color },
);
</script>

<template>
  <!-- contínua -->
  <div
    v-if="blocks.length === 0"
    class="h-1 w-full rounded-full bg-white/10 overflow-hidden"
  >
    <div class="h-full rounded-full" :style="barStyle"></div>
  </div>
  <!-- segmentada -->
  <div v-else class="flex w-full gap-1">
    <div
      v-for="(b, i) in blocks"
      :key="i"
      class="h-1 flex-1 rounded-full overflow-hidden"
      :style="{ backgroundColor: EMPTY }"
    >
      <div
        class="h-full rounded-full"
        :style="{ width: b.fill * 100 + '%', backgroundColor: b.color }"
      ></div>
    </div>
  </div>
</template>
