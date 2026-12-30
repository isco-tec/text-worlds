const isText = (node: Node): boolean => node.nodeType === 3;
const isLineBreak = (node: Node): boolean => node.nodeName === 'BR';
const isLeftOut = (node: Node): boolean => /^(SCRIPT|STYLE|TEMPLATE|CANVAS)$/.test(node.nodeName);

function read(node: Node): string {
  if (isText(node)) return (node.textContent ?? '').replace(/\s+/g, ' ');
  if (isLineBreak(node)) return '\n';
  if (isLeftOut(node)) return '';
  return Array.from(node.childNodes, read).join('');
}

/** The words in an element as a browser shows them: `<br>` starts a new line, and nothing else. */
export const readWords = (element: Node): string =>
  read(element)
    .split('\n')
    .map((line) => line.replace(/ +/g, ' ').trim())
    .join('\n')
    .trim();
