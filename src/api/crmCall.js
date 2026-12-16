import request from './request'

export const dialCrmRecord = (data) => request({ url: '/crm/call/dial', method: 'post', data })
export const getCrmCallRecords = (bizType, bizId) => request({ url: '/crm/call/records', method: 'get', params: { bizType, bizId } })
export const getCrmRecording = (id) => request({ url: `/crm/call/recording/${id}`, method: 'get' })
