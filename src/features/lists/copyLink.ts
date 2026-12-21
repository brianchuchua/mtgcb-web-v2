// Copies text that is still on its way (a link the save has not returned yet).
//
// Safari only allows a copy that starts inside the click, so where the browser can take a promise
// the copy starts now and the text arrives later. Other browsers accept a copy shortly after the
// click. A page not served over https has no clipboard API at all, so the last resort is the old
// selection copy. Answers whether anything was copied; it never throws.
export const copyWhenReady = async (text: Promise<string | null>): Promise<boolean> => {
  const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;

  if (clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      const blob = text.then((value) => {
        if (!value) throw new Error('Nothing to copy');
        return new Blob([value], { type: 'text/plain' });
      });
      await clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
      return true;
    } catch {
      // Falls through to the plain copy below.
    }
  }

  let value: string | null;
  try {
    value = await text;
  } catch {
    return false;
  }
  if (!value) return false;

  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(value);
      return true;
    } catch {
      // Falls through to the selection copy.
    }
  }
  return copyBySelection(value);
};

export const copyText = (value: string): Promise<boolean> => copyWhenReady(Promise.resolve(value));

const copyBySelection = (value: string): boolean => {
  if (typeof document === 'undefined') return false;
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  // Inside the open dialog, or its focus trap takes the selection straight back.
  const host = document.querySelector('[role="dialog"]') ?? document.body;
  host.appendChild(field);
  try {
    field.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
  }
};
