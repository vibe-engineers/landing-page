import { CreateMLCEngine, type MLCEngine } from '@mlc-ai/web-llm'
import { runDemo } from './inference'
import { modelId, type DemoRequest, type WorkerReply } from './protocol'

let engine: MLCEngine | undefined
let pending = Promise.resolve()

/** Sends the same reply contract for initial and warm requests. */
function reply(message: WorkerReply) {
  self.postMessage(message)
}

/** Initializes on explicit use and keeps one engine across all four actions. */
async function handleRequest(request: DemoRequest) {
  if (!engine) {
    try {
      if (!navigator.gpu || typeof globalThis.caches?.open !== 'function') {
        reply({ type: 'error', stage: 'load' })
        return
      }
      engine = await CreateMLCEngine(
        modelId,
        {
          // WebLLM restarts its counter when transferring cached weights to the GPU.
          // Only the file-fetch phase represents download progress.
          initProgressCallback: ({ progress, text }) =>
            reply({
              type: 'progress',
              progress:
                text.startsWith('Fetching param cache') &&
                Number.isFinite(progress)
                  ? Math.max(0, Math.min(1, progress))
                  : 0,
            }),
        },
        { context_window_size: 1024, temperature: 0 }
      )
    } catch {
      reply({ type: 'error', stage: 'load' })
      return
    }
  }
  reply({ type: 'ready' })
  try {
    reply({ type: 'result', result: await runDemo(engine, request) })
  } catch {
    reply({ type: 'error', stage: 'run' })
  }
}

self.addEventListener('message', ({ data }: MessageEvent<DemoRequest>) => {
  pending = pending.then(() => handleRequest(data))
})
