<script setup lang="ts">
import type { Component } from 'vue';

import { computed, markRaw } from 'vue';
import { useRouter } from 'vue-router';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  VbenIcon,
  VbenIconButton,
} from '#/core/ui/primitives';

import { headerEntryRegistry } from './registry';
import type { HeaderEntry } from './types';

const props = defineProps<{ entry?: HeaderEntry }>();

const router = useRouter();
const allEntries = headerEntryRegistry.getVisibleEntries();
const entries = computed(() =>
  props.entry ? [props.entry] : allEntries.value,
);

function resolveIcon(
  icon?: string | Component,
): string | Component | undefined {
  if (!icon) return undefined;
  return typeof icon === 'string' ? icon : markRaw(icon);
}

// 每次响应式更新只求值一次 badge，避免模板中重复调用
const badgeMap = computed(() => {
  const result = new Map<string, number | boolean>();
  for (const entry of entries.value) {
    const badge = entry.button?.badge;
    result.set(entry.id, typeof badge === 'function' ? badge() : false);
  }
  return result;
});

function renderBadge(entry: HeaderEntry): number | boolean {
  return badgeMap.value.get(entry.id) ?? false;
}

function badgeLabel(b: number): string {
  return b > 99 ? '99+' : String(b);
}
</script>

<template>
  <template v-for="entry in entries" :key="entry.id">
    <!-- button 模式 -->
    <VbenIconButton
      v-if="entry.renderAs === 'button' && entry.button"
      :title="entry.button.title"
      :class="['relative mr-1', entry.button.class]"
      @click="entry.button.onClick?.(router)"
    >
      <VbenIcon
        v-if="resolveIcon(entry.button.icon)"
        :icon="resolveIcon(entry.button.icon)"
      />
      <!-- 红点 -->
      <span
        v-if="renderBadge(entry) === true"
        class="absolute right-1 top-1 size-2 rounded-full bg-red-500"
      />
      <!-- 数字 -->
      <span
        v-else-if="
          typeof renderBadge(entry) === 'number' &&
          (renderBadge(entry) as number) > 0
        "
        class="absolute -right-0.5 -top-0.5 flex size-[14px] items-center justify-center rounded-full bg-red-500 text-[10px] font-medium text-white"
      >
        {{ badgeLabel(renderBadge(entry) as number) }}
      </span>
    </VbenIconButton>

    <!-- dropdown 模式 -->
    <DropdownMenu v-else-if="entry.renderAs === 'dropdown' && entry.dropdown">
      <DropdownMenuTrigger as-child>
        <VbenIconButton class="mr-1" :title="entry.dropdown.title">
          <VbenIcon
            v-if="resolveIcon(entry.dropdown.icon)"
            :icon="resolveIcon(entry.dropdown.icon)"
          />
        </VbenIconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <template v-for="item in entry.dropdown.items" :key="item.key">
          <DropdownMenuSeparator v-if="item.divided" />
          <DropdownMenuItem
            v-else
            :disabled="item.disabled"
            @select="item.onClick?.(router)"
          >
            <VbenIcon
              v-if="resolveIcon(item.icon)"
              class="mr-2 size-4"
              :icon="resolveIcon(item.icon)"
            />
            {{ item.label }}
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenu>

    <!-- component 模式 -->
    <component
      v-else-if="entry.renderAs === 'component' && entry.component"
      :is="entry.component.is"
      v-bind="entry.component.props ?? {}"
    />
  </template>
</template>
