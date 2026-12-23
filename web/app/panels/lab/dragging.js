/* Dragging a layer by its handle, with a finger or the mouse. */
import { scroller } from '../../ui/layout.js';

/** The row follows the pointer of `event`; when it is let go, `dropped(at)` gets its new place in the list. */
export function dragRow(event, row, dropped) {
  if (event.button > 0) return;
  const list = row.parentNode;
  const handle = event.currentTarget;
  const { pointerId } = event;
  // Everything folds up while a layer is moving; it stays under the finger.
  const before = row.getBoundingClientRect().top;
  list.classList.add('moving');
  row.classList.add('moved');
  scroller().scrollTop += row.getBoundingClientRect().top - before;
  handle.setPointerCapture(pointerId);

  const isBelow = other => !!(row.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
  function follow({ clientY }) {
    for (const other of list.children) {
      if (other === row) continue;
      const { top, height } = other.getBoundingClientRect();
      const middle = top + height / 2;
      if (isBelow(other) && clientY > middle) {
        other.after(row);
        handle.setPointerCapture(pointerId); // a row that is put elsewhere loses it
      } else if (!isBelow(other) && clientY < middle) {
        other.before(row);
        handle.setPointerCapture(pointerId);
        break;
      }
    }
  }
  function end() {
    handle.removeEventListener('pointermove', follow);
    handle.removeEventListener('pointerup', end);
    handle.removeEventListener('pointercancel', end);
    list.classList.remove('moving');
    row.classList.remove('moved');
    dropped([...list.children].indexOf(row));
  }
  handle.addEventListener('pointermove', follow);
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
