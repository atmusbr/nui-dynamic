<script setup>
import { ref, computed, watch, onBeforeUnmount } from "vue";
import { theme } from "@stores/theme";
import Right from "@icons/Right";
import Icon from "@components/Icon";
import Progress from "@components/Progress";

const props = defineProps({
  item: { type: Object, required: true },
  // Item destacado pela navegação por teclado.
  active: { type: Boolean, default: false },
});
const emit = defineEmits(["clickTrigger", "goBack", "openMenu", "hover"]);

const isProgress = computed(() => props.item.type === "progress");

// Número da % conta suave até o valor alvo (mesma cadência da barra).
const animValue = ref(props.item.value || 0);
let raf = null;
const tickNum = () => {
  const target = props.item.value || 0;
  const diff = target - animValue.value;
  if (Math.abs(diff) < 0.5) {
    animValue.value = target;
    raf = null;
    return;
  }
  animValue.value += diff * 0.18;
  raf = requestAnimationFrame(tickNum);
};
watch(
  () => props.item.value,
  () => {
    if (raf == null) raf = requestAnimationFrame(tickNum);
  },
);
onBeforeUnmount(() => {
  if (raf != null) cancelAnimationFrame(raf);
});

const hasTrigger = computed(
  () =>
    "trigger" in props.item &&
    props.item.trigger &&
    props.item.trigger.trim() !== "",
);
const hasSubmenus = computed(
  () => props.item.submenus && props.item.submenus.length > 0,
);
const interactive = computed(() => hasTrigger.value || hasSubmenus.value);

// Destaque unificado: mouse (hover) OU teclado (active).
const hovered = ref(false);
const highlight = computed(
  () => interactive.value && (hovered.value || props.active),
);

const handleClick = () => {
  if (
    hasSubmenus.value &&
    "id" in props.item &&
    (props.item.id || props.item.id === 0)
  ) {
    emit("openMenu", props.item.id);
  }
  if (hasTrigger.value) {
    emit(
      "clickTrigger",
      props.item.trigger,
      props.item.server,
      props.item.param,
    );
  }
  if ("back" in props.item && props.item.back) {
    emit(
      "goBack",
      typeof props.item.parentId === "string" ||
        typeof props.item.parentId === "number"
        ? props.item.parentId
        : "",
    );
  }
};
</script>

<template>
  <div
    class="bg-from/50 rounded-lg py-3 px-4 relative overflow-hidden w-full ring-1 ring-white/5 transition-colors"
    :class="[
      interactive ? 'cursor-pointer' : '',
      highlight
        ? theme.grayscale
          ? 'bg-white text-from'
          : 'bg-main text-mainText'
        : '',
    ]"
    @mouseenter="
      hovered = true;
      interactive && emit('hover');
    "
    @mouseleave="hovered = false"
    @click="handleClick"
  >
    <div class="relative flex items-center gap-3">
      <div
        v-if="item.icon"
        class="flex items-center justify-center size-10 min-w-10 rounded-lg transition-colors"
        :class="
          highlight
            ? theme.grayscale
              ? 'bg-from/20 text-from'
              : 'bg-mainText/10 text-mainText'
            : 'bg-white/5 text-white/70'
        "
      >
        <Icon :name="item.icon" class="size-5 min-w-5" />
      </div>
      <div class="flex-1">
        <h1 class="font-semibold" v-html="item.title"></h1>
        <p
          class="text-sm transition-colors"
          :class="
            highlight
              ? theme.grayscale
                ? 'text-from/50'
                : 'text-mainText/50'
              : 'text-white/50'
          "
          v-html="item.description"
        ></p>
      </div>
      <span
        v-if="isProgress"
        class="text-xs font-semibold tabular-nums text-white/70"
      >
        {{ Math.round(animValue) }}%
      </span>
      <Right
        v-if="hasSubmenus"
        class="size-5 min-w-5 transition-colors"
        :class="
          highlight
            ? theme.grayscale
              ? 'text-from'
              : 'text-mainText'
            : 'text-white/50'
        "
      />
    </div>
    <Progress
      v-if="isProgress"
      class="mt-3"
      :value="item.value"
      :segments="item.segments"
      :color="item.color"
      :gradient="item.gradient"
    />
  </div>
</template>
