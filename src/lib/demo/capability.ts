/// <reference types="@webgpu/types" />
import { modelId } from './protocol'

const MiB = 1024 ** 2
const softwareRenderer =
  /\b(swiftshader|llvmpipe|lavapipe|softpipe|warp|basic render driver)\b/i

/** Checks the limits requested by WebLLM 0.2.89 and the Qwen model's 256-wide shaders. */
function supportsModel(
  adapter: GPUAdapter & { readonly isFallbackAdapter?: boolean }
): boolean {
  const { features, info, limits } = adapter
  const fallback = info?.isFallbackAdapter ?? adapter.isFallbackAdapter
  const renderer = [info?.architecture, info?.description].join(' ')
  // The largest quantized weight is 116,686,848 bytes, within the runtime's 128 MiB binding.
  return (
    !fallback &&
    !softwareRenderer.test(renderer) &&
    features.has('shader-f16') &&
    limits.maxBufferSize >= 256 * MiB &&
    limits.maxStorageBufferBindingSize >= 128 * MiB &&
    limits.maxComputeWorkgroupStorageSize >= 32 * 1024 &&
    limits.maxStorageBuffersPerShaderStage >= 10 &&
    limits.maxComputeInvocationsPerWorkgroup >= 256 &&
    limits.maxComputeWorkgroupSizeX >= 256
  )
}

/** On low-space revisits, check the pinned WebLLM cache's manifest and keys without reading the weight files. */
async function hasCachedWeights(): Promise<boolean> {
  try {
    const name = 'webllm/model'
    if (!(await caches.has(name))) return false
    const base = `https://huggingface.co/mlc-ai/${modelId}/resolve/main/`
    const cache = await caches.open(name)
    const manifest = await cache.match(base + 'tensor-cache.json')
    if (!manifest) return false
    const { records } = await manifest.json()
    if (!Array.isArray(records) || !records.length) return false
    const keys = new Set((await cache.keys()).map((request) => request.url))
    return records.every(
      (record) =>
        typeof record?.dataPath === 'string' && keys.has(base + record.dataPath)
    )
  } catch {
    return false
  }
}

/** Reserves one GiB for a fresh download, or reuses the weights already on this device. */
async function hasCacheSpace(): Promise<boolean> {
  try {
    const estimate = await navigator.storage?.estimate?.()
    return (
      estimate?.quota === undefined ||
      estimate.quota - (estimate.usage ?? 0) >= 1024 * MiB ||
      (await hasCachedWeights())
    )
  } catch {
    // Some browsing modes suppress quota estimates on otherwise capable devices.
    return true
  }
}

/** Checks local hardware before the page offers to download the model. */
export async function canRunLocalDemo(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      typeof Worker !== 'function' ||
      typeof WebAssembly === 'undefined' ||
      typeof globalThis.caches?.open !== 'function'
    ) {
      return false
    }

    const { deviceMemory, hardwareConcurrency } = navigator as Navigator & {
      deviceMemory?: number
    }
    if (
      (deviceMemory !== undefined && deviceMemory < 8) ||
      (hardwareConcurrency !== undefined && hardwareConcurrency < 4)
    ) {
      return false
    }

    const adapter = await navigator.gpu?.requestAdapter({
      powerPreference: 'high-performance',
    })
    if (!adapter || !supportsModel(adapter)) return false
    return hasCacheSpace()
  } catch {
    return false
  }
}
