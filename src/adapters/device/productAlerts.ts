import { androidDevice, nativeRequest } from './bridge'

export interface ProductNotice { key: string; title: string; issue: string }

export async function notifyProductDigest(account: string, alerts: readonly ProductNotice[]) {
  if (androidDevice && alerts.length) await nativeRequest('products.notify', { account, alerts })
}
