<template>
  <el-button @click="open = true">IntelliCall-Pro 调试</el-button>
  <el-dialog v-model="open" title="IntelliCall-Pro 单项调试" width="min(520px, 94vw)"
             @open="refresh" append-to-body destroy-on-close :before-close="close">
    <el-radio-group v-model="kind" :disabled="busy" @change="reset">
      <el-radio-button value="chat">文本对话</el-radio-button>
      <el-radio-button value="tts">语音合成</el-radio-button>
      <el-radio-button value="asr">语音识别</el-radio-button>
    </el-radio-group>
    <div class="model-status" aria-live="polite">
      <span v-if="statusError">{{ statusError }}</span>
      <span v-else-if="models[kind]">
        {{ models[kind].name === 'HTTP' ? '远程语音服务' : models[kind].name }}
        <el-tag :type="models[kind].busy ? 'warning' : 'info'" size="small">
          {{ models[kind].busy ? '处理中' : '空闲' }}
        </el-tag>
      </span>
      <span v-else>正在查询引擎配置…</span>
      <el-button link type="primary" :loading="checking" @click="refresh">刷新状态</el-button>
    </div>
    <p>使用引擎默认模型。请勿输入真实客户信息。</p>
    <template v-if="kind === 'asr'">
      <p>上传不超过 20 秒的单声道 WAV（16 kHz、16 位 PCM）</p>
      <input type="file" accept=".wav" :disabled="busy" @change="selectFile" />
    </template>
    <el-input v-else v-model="text" type="textarea" :rows="4" :disabled="busy"
              placeholder="输入测试文本" maxlength="500" show-word-limit />
    <p v-if="reply" aria-live="polite">{{ reply }}</p>
    <audio v-if="audio" controls :src="audio" style="width:100%;margin-top:16px" />
    <template #footer>
      <el-button type="primary" :loading="busy" :disabled="kind === 'asr' ? !file : !text.trim()"
                 @click="run">开始调试</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/api/request'

const open = ref(false)
const busy = ref(false)
const kind = ref('chat')
const file = ref(null)
const text = ref('')
const reply = ref('')
const audio = ref('')
const checking = ref(false)
const models = ref({})
const statusError = ref('')
let statusId = 0
let controller

async function refresh() {
  const id = ++statusId
  checking.value = true
  try {
    const result = await request.get('/voxai-admin/admin/engine/debug/capabilities')
    if (id !== statusId) return
    models.value = result.data?.models || {}
    statusError.value = result.code === 0 ? '' : result.message
  } catch {
    if (id === statusId) statusError.value = '无法查询引擎状态'
  } finally {
    if (id === statusId) checking.value = false
  }
}

function reset() {
  file.value = null
  text.value = reply.value = audio.value = ''
}

function close(done) {
  statusId++
  statusError.value = ''
  models.value = {}
  controller?.abort()
  reset()
  done()
}

function selectFile(event) {
  file.value = event.target.files[0]
  reply.value = ''
  if (file.value?.size > 675000) {
    ElMessage.warning('WAV 文件不能超过 675 KB')
    event.target.value = ''
    file.value = null
  }
}

function encode(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

async function run() {
  busy.value = true
  reply.value = audio.value = ''
  controller = new AbortController()
  try {
    const data = kind.value === 'asr' ? { audio: await encode(file.value) } : { text: text.value }
    const result = await request.post('/voxai-admin/admin/engine/debug/' + kind.value,
      data, { timeout: 185000, signal: controller.signal })
    if (result.code !== 0) return ElMessage.error(result.message)
    if (kind.value === 'tts') audio.value = 'data:audio/wav;base64,' + result.data.audio
    else reply.value = result.data.text || '未返回文本'
  } catch {
    if (!controller.signal.aborted) ElMessage.error('调试失败，请检查文件或服务连接')
  } finally {
    busy.value = false
    if (open.value) refresh()
  }
}
</script>

<style scoped>
.model-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
  overflow-wrap: anywhere;
}
</style>
