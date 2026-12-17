export const saveDelay = 750;

export function openDraft(storage, key, document, canRename) {
  try {
    const draft = JSON.parse(storage().getItem(key));
    if (typeof draft?.content === 'string' && typeof draft.title === 'string' &&
        Number.isSafeInteger(draft.version)) {
      return {
        title: canRename ? draft.title : document.title,
        content: draft.content,
        version: draft.version,
        pending: draft.pending ?? null,
      };
    }
  } catch {
    // A blocked browser store or corrupted draft does not prevent opening a document.
  }
  return null;
}

export function createAutosave({ document, key, canRename, save, online, storage, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let base = document;
  const draft = openDraft(storage, key, base, canRename);
  const loaded = !draft || (draft.title === base.title && draft.content === base.content);
  const acknowledged = draft?.pending?.title === base.title && draft?.pending?.content === base.content &&
    draft.version + 1 === base.version;
  let conflict = !loaded && !acknowledged && draft.version !== base.version;
  let status = loaded ? 'Saved' : conflict ? 'Conflict detected' : 'Unsaved changes';
  let values = loaded ? { title: base.title, content: base.content } : { title: draft.title, content: draft.content };
  let timer;
  let active = false;
  let pending = null;
  let dirty = !loaded;
  let retained = true;
  let snapshot = { ...values, dirty, status, retained };
  const listeners = new Set();

  function notify() {
    snapshot = { ...values, dirty, status, retained };
    for (const listener of listeners) listener();
  }

  function retain() {
    try {
      const store = storage();
      if (dirty) store.setItem(key, JSON.stringify({
        ...values, version: conflict ? draft?.version ?? base.version : base.version, pending,
      }));
      else store.removeItem(key);
      retained = true;
    } catch {
      retained = false;
    }
  }

  function schedule() {
    clearTimer(timer);
    if (!active || pending || !dirty || conflict) return;
    if (online()) timer = setTimer(flush, saveDelay);
  }

  async function flush() {
    clearTimer(timer);
    if (!active || pending || !dirty || conflict) return;
    if (!online()) {
      status = 'Offline';
      notify();
      return;
    }
    const sent = { ...values };
    const patch = { version: base.version };
    if (canRename && sent.title !== base.title) patch.title = sent.title;
    if (sent.content !== base.content) patch.content = sent.content;
    if (patch.title === undefined && patch.content === undefined) {
      dirty = false;
      status = 'Saved';
      retain();
      notify();
      return;
    }
    if (patch.title !== undefined && !patch.title.trim()) {
      status = 'Enter a document title';
      notify();
      return;
    }

    pending = sent;
    status = 'Saving';
    retain();
    notify();
    try {
      base = await save(patch);
      pending = null;
      if (values.title === sent.title) values = { ...values, title: base.title };
      dirty = values.title !== base.title || values.content !== sent.content;
      if (!dirty) values = { title: base.title, content: base.content };
      status = dirty ? (online() ? 'Unsaved changes' : 'Offline') : 'Saved';
      retain();
      notify();
      schedule();
    } catch (error) {
      pending = null;
      conflict = error.status === 409;
      status = conflict ? 'Conflict detected' : online() ? 'Save failed' : 'Offline';
      retain();
      notify();
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      active = true;
      if (dirty && !conflict && !online()) {
        status = 'Offline';
        notify();
      }
      schedule();
    },
    stop() {
      active = false;
      clearTimer(timer);
    },
    connectionChanged() {
      if (!dirty || pending || conflict) return;
      status = online() ? 'Unsaved changes' : 'Offline';
      notify();
      schedule();
    },
    change(changes) {
      values = { ...values, ...changes };
      dirty = Boolean(pending) || values.title !== base.title || values.content !== base.content;
      status = conflict ? 'Conflict detected' : pending ? 'Saving' : !dirty ? 'Saved' : online() ? 'Unsaved changes' : 'Offline';
      retain();
      notify();
      schedule();
    },
    discard() {
      dirty = false;
      retain();
    },
    flush,
  };
}
