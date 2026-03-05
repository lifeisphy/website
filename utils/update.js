// 定时后台任务：每3600秒自动更新全局变量
const {update_options} = require('../options.js');
const { setInterval } = require('timers');
var files = require('./files.js');
var sources = require('./sources.js');
const { syncArticleIndex } = require('./article_index.js');
// 你要定时刷新的全局变量示例
global.lastUpdateTime = Date.now();

function updateGlobals() {
    // 这里写你需要定时刷新的逻辑
    global.lastUpdateTime = Date.now();
    // 例如刷新bgmList、pictureList等
    sources.update();
    files.update();
    const syncResult = syncArticleIndex();
    if (!syncResult.success) {
        console.error('[AutoUpdate] Article index sync failed:', syncResult.error);
    }
    console.log('[AutoUpdate] Global variables updated at', new Date().toISOString());
}
if(update_options.do_update) {
    // 启动定时器（每3600秒刷新一次）
    setInterval(updateGlobals, update_options.period * 1000);
    // 启动时立即刷新一次
    updateGlobals();
}else {
    updateGlobals();
}