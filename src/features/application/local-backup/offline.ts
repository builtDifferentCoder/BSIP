export async function prepareOfflinePage() {
  if (!('serviceWorker' in navigator) || !navigator.onLine) return;
  await navigator.serviceWorker.register('/basip-offline.js', { scope: '/apply' });
  const { active } = await navigator.serviceWorker.ready;
  const paths = performance.getEntriesByType('resource').map(({ name }) => name);
  active?.postMessage({ type: 'cache', assets: [...paths, new URL('/apply/image-worker', location.origin).href] });
}

export async function clearOfflinePage() {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration('/apply');
  const worker = registration?.active;
  if (worker) {
    const channel = new MessageChannel();
    await new Promise<void>((resolve) => {
      const finish = () => { channel.port1.close(); clearTimeout(timer); resolve(); };
      const timer = setTimeout(finish, 1000);
      channel.port1.onmessage = finish;
      worker.postMessage({ type: 'clear' }, [channel.port2]);
    });
  }
  if ('caches' in window) await caches.delete('basip-apply-v1');
}
