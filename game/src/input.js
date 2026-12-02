// Keyboard and mouse: arrows or WASD drive, Space or Enter confirms, P or Escape
// pauses, M mutes. A click or tap also confirms, so the title screen works with a mouse.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    if (event.key === ' ' || event.key === 'Enter') actions |= ACTION_CONFIRM;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') actions |= ACTION_PAUSE;
    if (event.key === 'm' || event.key === 'M') actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function onPointer(event) {
    event.preventDefault();
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointer);

  function down(...names) {
    return names.some((name) => keys.has(name));
  }

  /** Throttle in [-1, 1] (forward positive) and steering in [-1, 1] (right positive). */
  function drive() {
    const throttle = (down('arrowup', 'w') ? 1 : 0) + (down('arrowdown', 's') ? -1 : 0);
    const steer = (down('arrowright', 'd') ? 1 : 0) + (down('arrowleft', 'a') ? -1 : 0);
    return { throttle, steer };
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { drive, takeActions };
}
