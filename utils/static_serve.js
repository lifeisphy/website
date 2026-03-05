const fs = require('fs');
const { marked } = require('marked');
const matter = require('gray-matter');
const ejs = require('ejs');
const path = require('path');

const options = require('../options.js').options;
function renderStaticMarkdownPage(req, res, markdownFilePath) {
    let markdownFileContent;
    try {
        markdownFileContent = fs.readFileSync(markdownFilePath, 'utf8');
    } catch (err) {
        res.status(404).send('File Not Found: ' + markdownFilePath);
        return;
    }

    const parsed = matter(markdownFileContent);
    const htmlRawContent = marked(parsed.content || '');
    const opts = {
        full_page: req.query.partial !== 'true',
        is_slides: false,
        file_tree: global.file_tree || [],
        gen_toc: false,
        has_md: true,
        show_pageupdown_button: false,
        show_header: false,
        show_footer: false,
        show_time: false,
        tags: parsed.data?.tags || [],
        tagsurl: path.join(options.site_root, 'tags'),
        content: htmlRawContent,
        allow_comments: false,
        show_comments: false,
        comments_count: 0,
        SpecifiedScreenWidth: 500,
        max_comment_limit_per_page: options.max_comment_limit_per_page,
    };

    ejs.renderFile(options.page_template, opts, function (err, str) {
        if (err) {
            console.error('Error rendering template:', err);
            res.status(500).send('Error rendering template');
            return;
        }
        res.send(str);
    });
}
module.exports = { renderStaticMarkdownPage };