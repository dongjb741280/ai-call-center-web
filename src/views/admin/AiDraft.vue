<template>
  <el-button @click="load">机器人草稿</el-button>
  <el-dialog v-model="open" title="机器人草稿" append-to-body width="min(600px, 95vw)"
             :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy">
    <el-form label-position="top" :disabled="busy">
      <el-form-item label="选择草稿">
        <el-select :model-value="draft.id || ''" @change="choose">
          <el-option label="新建机器人" value="" />
          <el-option v-for="row in rows" :key="row.id" :label="row.name" :value="row.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="机器人名称">
        <el-input v-model="draft.name" maxlength="80" />
      </el-form-item>
      <el-form-item label="开场白">
        <el-input v-model="draft.greeting" maxlength="300" />
      </el-form-item>
      <el-form-item label="系统提示词">
        <el-input v-model="draft.prompt" type="textarea" :rows="4" maxlength="2000" show-word-limit />
      </el-form-item>
      <el-form-item label="单轮试聊（使用已保存的提示词）">
        <el-input v-model="question" maxlength="500" placeholder="请输入模拟客户问题">
          <template #append>
            <el-button :disabled="busy || dirty || !question.trim()" @click="test">试聊</el-button>
          </template>
        </el-input>
      </el-form-item>
      <p v-if="answer" aria-live="polite">{{ answer }}</p>
    </el-form>
    <template #footer>
      <el-button :disabled="busy" @click="open = false">关闭</el-button>
      <el-button type="primary" :disabled="!dirty" :loading="busy" @click="save">保存草稿</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/api/request'

const url = '/voxai-admin/admin/engine/'
const open = ref(false)
const rows = ref([])
const busy = ref(false)
const draft = ref({})
const question = ref('')
const answer = ref('')
const saved = ref('')
const dirty = computed(() => JSON.stringify(draft.value) !== saved.value)
watch([draft, question], () => { answer.value = '' }, { deep: true })

function select(row) {
  draft.value = row ? { ...row } : { name: '', greeting: '', prompt: '' }
  saved.value = JSON.stringify(draft.value)
  question.value = ''
}

async function choose(id) {
  if (dirty.value && !await ElMessageBox.confirm('切换会丢弃未保存的修改，继续吗？').catch(() => false)) return
  select(rows.value.find(row => row.id === id))
}

async function run(action, success) {
  if (busy.value) return
  busy.value = true
  try {
    const result = await action()
    if (result.code !== 0) return ElMessage.error(result.message)
    success(result.data)
  } catch {
    ElMessage.error('请求失败，请检查服务连接')
  } finally {
    busy.value = false
  }
}

function load() {
  run(() => request.get(url + 'drafts'), data => {
    rows.value = data
    select(data[0])
    open.value = true
  })
}

function save() {
  run(() => request.post(url + 'drafts', draft.value), row => {
    rows.value = [row, ...rows.value.filter(item => item.id !== row.id)]
    select(row)
    ElMessage.success('草稿已保存')
  })
}

function test() {
  if (!draft.value.id) return ElMessage.warning('请先保存草稿')
  run(() => request.post(url + 'debug/chat', {
    draftId: draft.value.id, revision: String(draft.value.revision), text: question.value
  }, { timeout: 60000 }), data => { answer.value = data.text })
}
</script>
