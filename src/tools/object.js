function initObjectTool(editor) {
  const renderer = editor.renderer;
  const canvas = renderer.app.canvas;
  let drag = null;

  function worldFromEvent(e) {
    return renderer.screenToWorld(e.clientX, e.clientY);
  }

  function snapped(e, x, y) {
    return editor.snapObjectPoint(x, y, !!e.altKey);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (editor.currentTool !== 'object') return;
    if (e.button !== 0) return;
    if (renderer.isPanning || renderer.spaceDown) return;

    const w = worldFromEvent(e);
    const hit = renderer.hitTestObject ? renderer.hitTestObject(w.x, w.y) : null;

    if (hit) {
      editor.setObjectInstanceSelection(hit.id);
      drag = {
        id: hit.id,
        origX: hit.x,
        origY: hit.y,
        startWorld: w,
        moved: false,
        pointerId: e.pointerId,
      };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      e.preventDefault();
      return;
    }

    const def = editor.selectedObjectCatalogId ? editor.getObjectDef(editor.selectedObjectCatalogId) : null;
    if (!def) {
      editor.setStatus('Seleccioná un objeto del catálogo o hacé clic sobre una instancia.');
      return;
    }

    const p = snapped(e, w.x, w.y);
    const inst = editor.addObjectInstanceAt(def.id, p.x, p.y);
    if (!inst) return;
    editor.setObjectInstanceSelection(inst.id);
    drag = {
      id: inst.id,
      origX: inst.x,
      origY: inst.y,
      startWorld: w,
      moved: false,
      pointerId: e.pointerId,
      justCreated: true,
    };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    editor.setStatus(`Objeto "${def.name}" colocado en (${inst.x}, ${inst.y}). Arrastrá para moverlo.`);
    e.preventDefault();
  });

  window.addEventListener('pointermove', (e) => {
    if (!drag || (e.pointerId !== undefined && drag.pointerId !== undefined && e.pointerId !== drag.pointerId)) return;
    const inst = editor.getObjectInstance(drag.id);
    if (!inst) { drag = null; return; }

    const w = worldFromEvent(e);
    const p = snapped(e, drag.origX + (w.x - drag.startWorld.x), drag.origY + (w.y - drag.startWorld.y));
    if (p.x === inst.x && p.y === inst.y) return;

    editor.updateObjectInstance(drag.id, { x: p.x, y: p.y }, { history: false, markDirty: false, refresh: false });
    drag.moved = true;
    if (renderer && renderer.renderObjectInstances) renderer.renderObjectInstances();
    if (editor.ui && editor.ui.refreshObjects) editor.ui.refreshObjects();
  });

  window.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const inst = editor.getObjectInstance(drag.id);
    const moved = !!(inst && (inst.x !== drag.origX || inst.y !== drag.origY));
    if (moved) {
      const id = drag.id;
      const final = { x: inst.x, y: inst.y };
      const original = { x: drag.origX, y: drag.origY };
      editor.history.push({
        type: 'object-instance-move',
        do: () => editor.updateObjectInstance(id, final, { history: false }),
        undo: () => editor.updateObjectInstance(id, original, { history: false }),
      });
      editor.markDirty();
      editor.setStatus(`Objeto movido a (${inst.x}, ${inst.y}).`);
    }
    drag = null;
  });

  return { get drag() { return drag; } };
}

window.initObjectTool = initObjectTool;
