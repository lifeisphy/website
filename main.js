const express = require('express');
const path = require('path');
const app = express();
const options = require('./options.js').options;
const { renderStaticMarkdownPage } = require('./utils/static_serve.js');

const notes = require('./notes.js');
require('./utils/update.js');

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
    renderStaticMarkdownPage(req, res, path.join(__dirname, 'public', 'main.md'));
});

app.get('/about', (req, res) => {
    renderStaticMarkdownPage(req, res, path.join(__dirname, 'public', 'about.md'));
});

app.use(options.site_root, notes);


// parse from command line arguments
process.argv.forEach((arg, idx, arr) => {
    if (arg === '--port' && arr[idx + 1]) {
        options.PORT = parseInt(arr[idx + 1], 10);
    }
    if (arg === '--host' && arr[idx + 1]) {
        options.HOST = arr[idx + 1];
    }
    if (arg == '--convert' && arr[idx + 1]) {
        console.log('convert mode');
        var filename = arr[idx + 1];
        const { file_convert_zhihu } = require('./utils/converter.js');
        file_convert_zhihu(filename);
        process.exit(0);
    }
});
var server = app.listen(options.PORT, options.HOST, () => {
    console.log(`Server is running at http://${options.HOST}:${options.PORT}`);
    console.log(`Notes page is running at http://${options.HOST}:${options.PORT}`+options.site_root);
});
