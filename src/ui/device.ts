// Слабое устройство — меньше частиц (снег, туман, искры). Чистые функции без Phaser (тест tests/android.test.ts).

/**
 * Слабые мобильные GPU (бюджетные телефоны: Mali-G52 у moto g06, Mali-G3x/G5x/T8xx, PowerVR GE8xxx, Adreno 3xx–61x).
 * На них 60 кадров держатся только с меньшим числом частиц.
 */
const WEAK_GPU = /Mali-(G[3-5]\d|T\d{3}|[4-7]\d{2})\b|PowerVR[^,]*\bG[EX]?\d{4}|Adreno[^\d]*([2-5]\d{2}|6[01]\d)\b|IMG BXE|Vivante|SwiftShader/i;

export const isWeakGpu = (renderer: string) => WEAK_GPU.test(renderer);

let rendererName: string | undefined;
/** Название GPU (WebGL RENDERER, без маски, если браузер даёт). Один раз; без WebGL — пусто. */
export function gpuRenderer(): string {
  if (rendererName !== undefined) return rendererName;
  rendererName = '';
  try {
    const gl = typeof document !== 'undefined' ? (document.createElement('canvas').getContext('webgl') as WebGLRenderingContext | null) : null;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      rendererName = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    rendererName = '';
  }
  return rendererName;
}

/**
 * Слабое устройство: не больше 4 ядер, не больше 3 ГБ памяти или бюджетный GPU (isWeakGpu). Тогда эффектов
 * (снежинок, клубов тумана, искр) меньше. nav и renderer — для теста; по умолчанию navigator и WebGL.
 */
export function isLowEndDevice(
  nav: { hardwareConcurrency?: number; deviceMemory?: number } | undefined = globalThis.navigator as never,
  renderer: string = nav === (globalThis.navigator as unknown) ? gpuRenderer() : '',
): boolean {
  if (isWeakGpu(renderer)) return true;
  if (!nav) return false;
  const cores = nav.hardwareConcurrency;
  const mem = nav.deviceMemory;
  return (typeof cores === 'number' && cores > 0 && cores <= 4) || (typeof mem === 'number' && mem > 0 && mem <= 3);
}
