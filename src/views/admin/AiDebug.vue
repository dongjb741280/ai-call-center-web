<template>
  <el-button @click="open = true">IntelliCall-Pro 调试</el-button>
  <el-dialog v-model="open" title="IntelliCall-Pro 单项调试" width="min(520px, 94vw)"
             append-to-body destroy-on-close :before-close="close">
    <el-radio-group v-model="kind" :disabled="busy" @change="reset">
      <el-radio-button value="chat">文本对话</el-radio-button>
      <el-radio-button value="tts">语音合成</el-radio-button>
      <el-radio-button value="asr">语音识别</el-radio-button>
    </el-radio-group>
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
let controller

function reset() {
  file.value = null
  text.value = reply.value = audio.value = ''
}

function close(done) {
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
  }
}
</script>
