import { androidDevice, nativeRequest } from './bridge'

export interface ProductNotice { key: string; title: string; issue: string }
export async function notifyProductAlerts(account: string, source: 'traffic' | 'ads' | 'financial', alerts: readonly ProductNotice[]) {
  if (androidDevice) await nativeRequest('products.notify', { account, source, alerts })
}
