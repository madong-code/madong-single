<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { ElButton, ElInput, ElMessage } from 'element-plus';

import { MadongDemoService, type DemoNote } from '#/plugin/madong_demo/api/madong_demo';

defineOptions({ name: 'MadongDemoNotes' });

const notes = ref<DemoNote[]>([]);
const title = ref('');
const content = ref('');
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    notes.value = await MadongDemoService.listNotes();
  } finally {
    loading.value = false;
  }
}

async function create() {
  if (!title.value.trim()) {
    ElMessage.warning('请输入便签标题');
    return;
  }
  await MadongDemoService.createNote({
    title: title.value.trim(),
    content: content.value,
  });
  title.value = '';
  content.value = '';
  ElMessage.success('便签创建成功');
  await load();
}

onMounted(load);
</script>

<template>
  <div v-loading="loading" class="p-4 space-y-4">
    <h2 class="text-lg font-semibold">Go 示例插件 · 示例便签</h2>
    <div class="flex flex-col gap-2 max-w-xl">
      <ElInput v-model="title" placeholder="便签标题" maxlength="128" />
      <ElInput v-model="content" type="textarea" placeholder="便签内容" :rows="3" />
      <div>
        <ElButton type="primary" @click="create">新增便签</ElButton>
      </div>
    </div>
    <ul class="space-y-2 max-w-xl">
      <li
        v-for="note in notes"
        :key="note.id"
        class="rounded border border-gray-200 p-3"
      >
        <div class="font-medium">{{ note.title }}</div>
        <div v-if="note.content" class="text-sm text-gray-500">{{ note.content }}</div>
      </li>
    </ul>
    <p v-if="!loading && !notes.length" class="text-sm text-gray-400">暂无便签</p>
  </div>
</template>
