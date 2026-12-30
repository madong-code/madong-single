<script lang="ts" setup>
import type { RendererElement } from 'vue';

defineOptions({
  name: 'CollapseTransition',
});

// Matches the 0.2s CSS collapse transition in transition.css.
const TRANSITION_MS = 220;

const reset = (el: RendererElement) => {
  el.style.maxHeight = '';
  el.style.overflow = el.dataset.oldOverflow;
  el.style.paddingTop = el.dataset.oldPaddingTop;
  el.style.paddingBottom = el.dataset.oldPaddingBottom;
  el.style.marginTop = el.dataset.oldMarginTop;
  el.style.marginBottom = el.dataset.oldMarginBottom;
};

// Vue uses requestAnimationFrame to remove *-from classes and detect CSS
// transition end. In background or throttled windows rAF never fires, leaving
// the submenu ul stuck at max-height:0 while its children overflow visibly and
// intercept clicks on sibling menu groups. Drive both steps from explicit
// hooks with a timer instead.
const on = {
  afterEnter(el: RendererElement) {
    reset(el);
  },

  afterLeave(el: RendererElement) {
    reset(el);
  },

  beforeEnter(el: RendererElement) {
    if (!el.dataset) el.dataset = {};

    el.dataset.oldPaddingTop = el.style.paddingTop;
    el.dataset.oldMarginTop = el.style.marginTop;

    el.dataset.oldPaddingBottom = el.style.paddingBottom;
    el.dataset.oldMarginBottom = el.style.marginBottom;
    el.dataset.oldOverflow = el.style.overflow;
    if (el.style.height) el.dataset.elExistsHeight = el.style.height;

    el.style.maxHeight = 0;
    el.style.paddingTop = 0;
    el.style.marginTop = 0;
    el.style.paddingBottom = 0;
    el.style.marginBottom = 0;
    el.style.overflow = 'hidden';
  },

  beforeLeave(el: RendererElement) {
    if (!el.dataset) el.dataset = {};
    el.dataset.oldPaddingTop = el.style.paddingTop;
    el.dataset.oldMarginTop = el.style.marginTop;
    el.dataset.oldPaddingBottom = el.style.paddingBottom;
    el.dataset.oldMarginBottom = el.style.marginBottom;
    el.dataset.oldOverflow = el.style.overflow;
    el.style.maxHeight = `${el.scrollHeight}px`;
    el.style.overflow = 'hidden';
  },

  enter(el: RendererElement, done: () => void) {
    void el.offsetHeight;
    el.classList.remove('collapse-transition-enter-from');
    el.classList.add('collapse-transition-enter-to');

    if (el.dataset.elExistsHeight) {
      el.style.maxHeight = el.dataset.elExistsHeight;
    } else if (el.scrollHeight === 0) {
      el.style.maxHeight = 0;
    } else {
      el.style.maxHeight = `${el.scrollHeight}px`;
    }

    el.style.paddingTop = el.dataset.oldPaddingTop;
    el.style.paddingBottom = el.dataset.oldPaddingBottom;
    el.style.marginTop = el.dataset.oldMarginTop;
    el.style.marginBottom = el.dataset.oldMarginBottom;
    el.style.overflow = 'hidden';

    setTimeout(done, TRANSITION_MS);
  },

  enterCancelled(el: RendererElement) {
    reset(el);
  },

  leave(el: RendererElement, done: () => void) {
    void el.offsetHeight;
    el.classList.remove('collapse-transition-leave-from');
    el.classList.add('collapse-transition-leave-to');

    if (el.scrollHeight !== 0) {
      el.style.maxHeight = 0;
      el.style.paddingTop = 0;
      el.style.paddingBottom = 0;
      el.style.marginTop = 0;
      el.style.marginBottom = 0;
    }

    setTimeout(done, TRANSITION_MS);
  },

  leaveCancelled(el: RendererElement) {
    reset(el);
  },
};
</script>

<template>
  <transition name="collapse-transition" v-on="on">
    <slot></slot>
  </transition>
</template>
