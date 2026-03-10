const { pathToFileURL } = require('url');

async function renderMdxToHtml(source, filePath) {
  const jsxRuntime = await import('react/jsx-runtime');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { compile, run } = await import('@mdx-js/mdx');
  const remarkKatex = await import('./remark_katex');
  const rehypeKatex = await import('rehype-katex').default;

  const compiled = await compile(source, {
    outputFormat: 'function-body',
    development: false,
    remarkPlugins: [remarkKatex],
    rehypePlugins: [[rehypeKatex, { throwOnError: false, strict: 'ignore' }]],
  });
//   console.log(String(compiled));
  const result = await run(String(compiled), {
    ...jsxRuntime,
    baseUrl: pathToFileURL(filePath).href,
  });

  const MDXContent = result.default;
//   console.log(MDXContent);
  const html = renderToStaticMarkup(React.createElement(MDXContent));
//   console.log(html);
  return html;
}

module.exports = { renderMdxToHtml };