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
      <el-form-item v-if="draft.id" label="平台发布记录">
        <el-button :disabled="dirty || busy" @click="publish(0)">发布已保存草稿</el-button>
        <el-button :disabled="busy" @click="history">查看版本</el-button>
        <span style="margin-left:12px">{{ draft.releaseNo ? '当前 V' + draft.releaseNo : '未发布' }}</span>
      </el-form-item>
      <el-form-item v-if="versions.length" label="选择试聊版本">
        <el-select v-model="selected" style="width:100%">
          <el-option label="已保存草稿" :value="0" />
          <el-option v-for="item in versions" :key="item.releaseNo" :value="item.releaseNo"
                     :label="'V' + item.releaseNo + ' · ' + item.name + ' · ' + new Date(item.publishedAt).toLocaleString()" />
        </el-select>
      </el-form-item>
      <div v-if="snapshot">
        <p>开场白 · {{ snapshot.greeting }}</p>
        <p style="white-space:pre-wrap;overflow-wrap:anywhere">提示词 · {{ snapshot.prompt }}</p>
        <el-button v-if="selected < draft.releaseNo" :disabled="busy || dirty" @click="publish(selected)">
          回滚至 V{{ selected }}
        </el-button>
      </div>
      <el-form-item :label="selected ? '单轮试聊 · V' + selected : '单轮试聊 · 已保存草稿'">
        <el-input v-model="question" maxlength="500" placeholder="请输入模拟客户问题">
          <template #append>
            <el-button :disabled="busy || dirty || !draft.id || !question.trim()" @click="test">试聊</el-button>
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
const versions = ref([])
const selected = ref(0)
const snapshot = computed(() => versions.value.find(row => row.releaseNo === selected.value))
watch([draft, question, selected], () => { answer.value = '' }, { deep: true })

function select(row) {
  versions.value = []
  selected.value = 0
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

function history() {
  run(() => request.get(url + 'drafts/' + draft.value.id + '/releases'), data => {
    versions.value = data
    if (!data.length) ElMessage.info('暂无发布记录')
    else selected.value = data[0].releaseNo
  })
}

async function publish(restore) {
  const message = restore ? '将 V' + restore + ' 作为新版本发布，保留当前草稿？' : '确认发布当前草稿到平台？'
  if (!await ElMessageBox.confirm(message).catch(() => false)) return
  const { id, revision, releaseNo } = draft.value
  run(() => request.post(url + 'drafts/' + id + '/releases', null, {
    params: { revision, current: releaseNo, restore }
  }), next => {
    const updated = { ...draft.value, releaseNo: next }
    rows.value = rows.value.map(row => row.id === id ? updated : row)
    select(updated)
    ElMessage.success('已发布 V' + next)
  })
}

function test() {
  if (!draft.value.id) return ElMessage.warning('请先保存草稿')
  run(() => request.post(url + 'debug/chat', {
    draftId: draft.value.id, releaseNo: selected.value || undefined, revision: String(draft.value.revision), text: question.value
  }, { timeout: 60000 }), data => { answer.value = data.text })
}
</script>
