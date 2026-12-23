// Keyboard + mouse input with optional pointer lock.
// When pointer lock is not active (or with ?nolock=1), the arrow keys turn the camera
// and the mouse buttons still work, so the game stays playable everywhere.

export class Input {
  constructor(dom, { nolock = false } = {}) {
    this.dom = dom;
    this.nolock = nolock;
    this.keys = new Set();
    this.justPressed = new Set();
    this.dx = 0;
    this.dy = 0;
    this.locked = false;
    this.everLocked = false;
    this.enabled = false; // mouse buttons / mouse look only when the game is running
    this.button = { left: false, right: false };
    this.clicked = new Set();
    this.onLockChange = null;

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(code);
      this.justPressed.add(code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.button.left = false;
      this.button.right = false;
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked || (!this.nolock && e.buttons === 1 && this.everLocked && false)) {
        this.dx += e.movementX || 0;
        this.dy += e.movementY || 0;
      }
    });

    document.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (e.button === 0) {
        this.button.left = true;
        this.clicked.add(0);
      } else if (e.button === 2) {
        this.button.right = true;
      }
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.button.left = false;
      else if (e.button === 2) this.button.right = false;
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.dom;
      if (this.locked) this.everLocked = true;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  requestLock() {
    if (this.nolock) return;
    try {
      const p = this.dom.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {
      /* pointer lock not available (e.g. headless) */
    }
  }

  exitLock() {
    try {
      if (document.pointerLockElement) document.exitPointerLock();
    } catch (e) {
      /* ignore */
    }
  }

  down(code) {
    return this.keys.has(code);
  }

  pressed(code) {
    return this.justPressed.has(code);
  }

  mouseDown(button) {
    return this.button[button];
  }

  wasClicked(button) {
    return this.clicked.has(button);
  }

  consumeMouse() {
    const r = { dx: this.dx, dy: this.dy };
    this.dx = 0;
    this.dy = 0;
    return r;
  }

  endFrame() {
    this.justPressed.clear();
    this.clicked.clear();
  }

  reset() {
    this.keys.clear();
    this.justPressed.clear();
    this.clicked.clear();
    this.button.left = false;
    this.button.right = false;
    this.dx = 0;
    this.dy = 0;
  }
}
