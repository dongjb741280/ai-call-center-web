<template>
  <div class="crm-call-button">
    <el-button type="primary" :loading="loading" :disabled="!phone" @click="dial">拨打电话</el-button>
    <el-tag v-if="status" size="small" class="crm-call-status">{{ status }}</el-tag>
  </div>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { dialCrmRecord } from '@/api/crmCall'
import { agentLogin } from '@/api/softphone'
import CallSdk from '@/utils/callSdk'

const props = defineProps({
  bizType: { type: Number, required: true },
  bizId: { type: [Number, String], required: true },
  contactId: { type: [Number, String], default: null },
  phone: { type: String, default: '' },
  callSdk: { type: Object, default: null }
})
const loading = ref(false)
const status = ref('')
let sdk = props.callSdk
let removeMessage = null

const dial = async () => {
  if (!props.phone) return ElMessage.warning('该 CRM 记录没有可拨打号码')
  loading.value = true
  try {
    const result = await dialCrmRecord({ bizType: props.bizType, bizId: props.bizId, contactId: props.contactId })
    const data = result?.data || result
    const login = await agentLogin({ agentKey: data.agentKey, passwd: data.agentPassword, loginType: data.loginType || 2, workType: data.workType || 1 })
    const token = login?.data?.token || login?.token
    if (!token) throw new Error(login?.message || '坐席登录失败')
    if (!sdk) sdk = new CallSdk({ httpBase: data.callHttpBase || '/voxai-call', wsUrl: data.callWsUrl })
    sdk.init({ token, loginType: data.loginType || 2, workType: data.workType || 1, wsUrl: data.callWsUrl })
    removeMessage = sdk.addEventListener('message', (event) => { status.value = event.callState || event.type || '' })
    const response = await sdk.makeCall(data.phone, { followData: { crmBizType: props.bizType, crmBizId: props.bizId, crmContactId: props.contactId, crmUserId: data.userId, crmTenantId: data.tenantId } })
    if (response?.code !== 0) throw new Error(response?.message || '拨号失败')
    status.value = 'CALLING'
  } catch (e) { ElMessage.error(e.message || '拨号失败') } finally { loading.value = false }
}
onBeforeUnmount(() => { if (removeMessage) removeMessage() })
</script>

<style scoped>
.crm-call-button { display: inline-flex; align-items: center; gap: 8px; }
.crm-call-status { margin-left: 4px; }
</style>
