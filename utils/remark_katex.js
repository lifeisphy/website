function toInlineMathNode(raw) {
  const expression = raw.slice(1, -1).trim();
  return {
    type: 'inlineCode',
    value: expression,
    data: {
      hProperties: {
        className: ['language-math', 'math-inline'],
      },
    },
  };
}

function toBlockMathNode(raw) {
  const expression = raw.replace(/^\$\$\s*|\s*\$\$$/g, '').trim();
  return {
    type: 'code',
    lang: 'math',
    value: expression,
    data: {
      hProperties: {
        className: ['language-math', 'math-display'],
      },
    },
  };
}

function splitInlineMath(text) {
  const result = [];
  const regex = /\$([^$\n]+?)\$/g;
  let lastIndex = 0;
  let match = regex.exec(text);

  while (match) {
    if (match.index > lastIndex) {
      result.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    result.push(toInlineMathNode(match[0]));
    lastIndex = match.index + match[0].length;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    result.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return result.length > 0 ? result : [{ type: 'text', value: text }];
}

function transformNode(node) {
  if (!node || !Array.isArray(node.children)) {
    return;
  }

  const transformed = [];

  for (const child of node.children) {
    if (child.type === 'paragraph' && Array.isArray(child.children) && child.children.length === 1 && child.children[0].type === 'text') {
      const rawText = child.children[0].value;
      const trimmed = rawText.trim();

      if (/^\$\$[\s\S]+\$\$$/.test(trimmed)) {
        transformed.push(toBlockMathNode(trimmed));
        continue;
      }
    }

    if (child.type === 'text') {
      transformed.push(...splitInlineMath(child.value));
      continue;
    }

    if (child.type !== 'inlineCode' && child.type !== 'code') {
      transformNode(child);
    }

    transformed.push(child);
  }

  node.children = transformed;
}

function remarkKatex() {
  return (tree) => {
    transformNode(tree);
  };
}

module.exports = remarkKatex;
