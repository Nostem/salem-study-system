// A single mount per page. Never let a late request replace a newer selection.
export function questionMount(attribute: string) {
  const mount = document.getElementById('question-mount')!;
  let active: AbortController | undefined;

  function clear() {
    active?.abort();
    mount.replaceChildren();
    mount.removeAttribute('aria-busy');
  }

  async function show(slug: string, ready: (detail: HTMLElement) => void, retrying = false) {
    clear();
    const controller = new AbortController();
    active = controller;
    mount.setAttribute('aria-busy', 'true');
    const status = document.createElement('p');
    status.role = 'status';
    status.textContent = 'Loading question…';
    mount.append(status);
    let detail: HTMLElement;
    try {
      if (!/^[a-z0-9_-]+$/.test(slug)) throw new Error('Invalid question');
      const template = document.createElement('template');
      if (import.meta.env.DEV) {
        const local = document.querySelector<HTMLTemplateElement>(`template[data-quiz-part="${slug}"]`);
        if (!local) throw new Error('Missing template');
        template.content.append(local.content.cloneNode(true));
      } else {
        const url = new URL(`${mount.dataset.parts}${slug}.json`, location.href);
        if (url.origin !== location.origin) throw new Error('Invalid question URL');
        const response = await fetch(url, { signal: controller.signal, redirect: 'error' });
        if (!response.ok) throw new Error('Question unavailable');
        const part = await response.json();
        if (part.slug !== slug || typeof part.body !== 'string') throw new Error('Wrong question');
        // Only same-origin, build-generated Astro markup, never user input.
        template.innerHTML = part.body;
      }
      const section = template.content.firstElementChild;
      if (!(section instanceof HTMLElement) || section.getAttribute(attribute) !== slug) {
        throw new Error('Question mismatch');
      }
      detail = section;
    } catch {
      if (controller.signal.aborted) return;
      mount.removeAttribute('aria-busy');
      const error = document.createElement('p');
      error.role = 'alert';
      error.id = 'question-error';
      error.textContent = 'Could not load this question. If retry fails after a site update, reload the page. Unsaved answers may be lost.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'study-button study-button--secondary';
      retry.textContent = 'Retry question';
      retry.setAttribute('aria-describedby', error.id);
      retry.onclick = () => void show(slug, ready, true);
      mount.replaceChildren(error, retry);
      retry.focus();
      return;
    }
    if (controller.signal.aborted) return;
    mount.removeAttribute('aria-busy');
    mount.replaceChildren(detail);
    detail.classList.remove('hidden');
    ready(detail);
    if (retrying && !detail.contains(document.activeElement)) {
      const target = detail.querySelector<HTMLElement>('h2') ?? detail;
      target.tabIndex = -1;
      target.focus();
    }
  }
  return { show, clear };
}
