"use strict";
// const options = require('../options.js').filter_options;
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
var envNames = ["Theorem", "Definition", "Lemma", "Proposition", "Corollary", "Example", "Remark"];
var Token = /** @class */ (function () {
    function Token(type, value, position) {
        this.type = type; // Token type (e.g., 'NUMBER', 'PLUS', etc.)
        this.value = value;
        this.position = position; // Position in the input string
    }
    return Token;
}());
var Tree = /** @class */ (function () {
    function Tree(children) {
        this.children = children;
    }
    return Tree;
}());
var MyStack = /** @class */ (function () {
    function MyStack() {
        this.items = [];
    }
    MyStack.prototype.push = function (element) {
        this.items.push(element);
    };
    MyStack.prototype.pop = function () {
        if (this.is_empty())
            throw new Error("pop() from empty stack");
        return this.items.pop();
    };
    MyStack.prototype.top = function () {
        if (this.is_empty())
            throw new Error("top() from empty stack");
        return this.items[this.items.length - 1];
    };
    MyStack.prototype.is_empty = function () {
        return this.items.length === 0;
    };
    MyStack.prototype.isEmpty = function () {
        return this.is_empty();
    };
    return MyStack;
}());
var ASTNode = /** @class */ (function () {
    function ASTNode() {
        this.begin_token = null;
        this.end_token = null;
        this.parent = null;
        this.content = [];
        // this.children = children;
    }
    ASTNode.prototype.type = function () {
        return this.begin_token ? this.begin_token.type : "root";
    };
    ASTNode.prototype.addContent = function (child) {
        if (child instanceof ASTNode)
            child.parent = this;
        this.content.push(child);
    };
    return ASTNode;
}());
var DEBUG = false;
var SyntaxTree = /** @class */ (function () {
    function SyntaxTree() {
        this.root = new ASTNode();
        this.current = this.root;
    }
    SyntaxTree.prototype.type = function () {
        return this.current.type();
    };
    SyntaxTree.prototype.enterScope = function (typeOrToken, value, position) {
        if (DEBUG) {
            console.log("Entering scope ".concat(typeof typeOrToken === "string" ? typeOrToken : typeOrToken.type, " with token ").concat(typeof typeOrToken === "string" ? value : typeOrToken.value));
        }
        var node = new ASTNode();
        if (typeof typeOrToken === "string") {
            if (!value || !position) {
                throw new Error("value and position must be provided when type is string");
            }
            node.begin_token = new Token(typeOrToken, value, position);
        }
        else {
            node.begin_token = typeOrToken;
        }
        this.current.addContent(node);
        this.current = node;
        return node;
    };
    SyntaxTree.prototype.exitScope = function (typeOrToken, value, position) {
        if (DEBUG) {
            console.log("Exiting scope ".concat(this.current.type(), " with token ").concat(typeof typeOrToken === "string" ? typeOrToken : typeOrToken.value));
        }
        if (this.current.parent) {
            if (typeof typeOrToken === "string") {
                if (!value || !position) {
                    throw new Error("value and position must be provided when type is string");
                }
                this.current.end_token = new Token(typeOrToken, value, position);
            }
            else {
                this.current.end_token = typeOrToken;
            }
            this.current = this.current.parent;
        }
        else {
            throw new Error("exitScope() called on root node");
        }
    };
    SyntaxTree.prototype.addContent = function (token) {
        if (DEBUG) {
            console.log("Adding content to ".concat(this.current.type(), ": ").concat(token instanceof Token ? token.value : token.type()));
        }
        this.current.addContent(token);
        return this.current;
    };
    return SyntaxTree;
}());
function build_syntax_tree(buf, pos) {
    var _a, _b, _c, _d, _e, _f;
    if (pos === void 0) { pos = null; }
    var tree = new SyntaxTree();
    // const stack = new MyStack();
    if (DEBUG) {
        console.log('Building syntax tree...');
    }
    var early_stop = (pos !== null);
    if (early_stop && pos !== null) {
        pos = __spreadArray([], pos, true);
    }
    var flag = false;
    for (var row = 0; row < buf.length; row++) {
        if (flag)
            break;
        var line = buf[row];
        var col = 0;
        var _loop_1 = function () {
            var shift = 0;
            if (early_stop && pos !== null) {
                if (row > pos[0] || (col >= pos[1] && row === pos[0])) {
                    flag = true;
                    return "break";
                }
            }
            var substr = line.substring(col);
            if (DEBUG) {
                console.log("Processing line ".concat(row, ", col ").concat(col, ": '").concat(substr, "'"));
            }
            if (substr.startsWith('$$')) {
                if (tree.current.type() === 'display_math') {
                    tree.exitScope('display_math', '$$', [row, col]);
                }
                else {
                    tree.enterScope('display_math', '$$', [row, col]);
                }
                shift = 2;
                col += shift;
            }
            else if (substr.startsWith('%') && math_env(tree.current)) {
                var string = substr.split('\n')[0].split('$$')[0].split('$')[0];
                tree.addContent(new Token('comment', string, [row, col]));
                shift = string.length + 1;
                col += shift;
            }
            else if ([/^\\[\\{}%, $]/].some(function (pattern) { return pattern.test(substr); })) {
                if (DEBUG) {
                    console.log('Escape sequence match');
                }
                tree.addContent(new Token('escape', substr.substring(0, 2), [row, col]));
                shift = 2;
                col += shift;
            }
            else if (substr.match(/^(!?)\[(.*?)\]\((.*?)\)/)) {
                var match = substr.match(/^(!?)\[(.*?)\]\((.*?)\)/);
                if (DEBUG) {
                    console.log("Link/Image match: ".concat(match));
                }
                if (match) {
                    var fullMatch = match[0];
                    var excl = match[1];
                    var description = match[2];
                    var url = match[3];
                    tok = new Token(excl == '' ? 'link' : 'image', fullMatch, [row, col]);
                    tok.desc = description;
                    tok.url = url;
                    tree.addContent(tok);
                    shift = fullMatch.length;
                    col += shift;
                }
            }
            else if (substr.match(/^\$\\fcolorbox\{(.*?)\}\{(.*?)\}\{(.*?)\}\$/)) {
                var match = substr.match(/^\$\\fcolorbox\{(.*?)\}\{(.*?)\}\{(.*?)\}\$/);
                if (match) {
                    var fullMatch = match[0];
                    var name_1 = match[3];
                    if (tree.current.type() == 'environment' && "End " + tree.current.begin_token.value == name_1) {
                        tree.exitScope('environment', name_1, [row, col]);
                    }
                    else {
                        tree.enterScope('environment', name_1, [row, col]);
                    }
                    shift = fullMatch.length;
                    col += shift;
                }
            }
            else if (!math_env(tree.current) && substr.startsWith('**')) {
                // Bold text handling
                if (tree.current.type() === 'bold' && ((_a = tree.current.begin_token) === null || _a === void 0 ? void 0 : _a.value) === '**') {
                    tree.exitScope('bold', '**', [row, col]);
                }
                else {
                    tree.enterScope('bold', '**', [row, col]);
                }
                shift = 2;
                col += shift;
            }
            else if (!math_env(tree.current) && substr.startsWith('*')) {
                // Italic text handling
                if (tree.current.type() === 'italic' && ((_b = tree.current.begin_token) === null || _b === void 0 ? void 0 : _b.value) === '*') {
                    tree.exitScope('italic', '*', [row, col]);
                }
                else {
                    tree.enterScope('italic', '*', [row, col]);
                }
                shift = 1;
                col += shift;
            }
            else if (!math_env(tree.current) && substr.startsWith('~~')) {
                // Strikethrough text handling
                if (tree.current.type() === 'strikethrough' && ((_c = tree.current.begin_token) === null || _c === void 0 ? void 0 : _c.value) === '~~') {
                    tree.exitScope('strikethrough', '~~', [row, col]);
                }
                else {
                    tree.enterScope('strikethrough', '~~', [row, col]);
                }
                shift = 2;
                col += shift;
            }
            else if (!math_env(tree.current) && substr.startsWith('~')) {
                // Subscript text handling
                if (tree.current.type() === 'subscript' && ((_d = tree.current.begin_token) === null || _d === void 0 ? void 0 : _d.value) === '~') {
                    tree.exitScope('subscript', '~', [row, col]);
                }
                else {
                    tree.enterScope('subscript', '~', [row, col]);
                }
                shift = 1;
                col += shift;
            }
            else if (!math_env(tree.current) && substr.startsWith('==')) {
                // Highlight text handling
                if (tree.current.type() === 'highlight' && ((_e = tree.current.begin_token) === null || _e === void 0 ? void 0 : _e.value) === '==') {
                    tree.exitScope('highlight', '==', [row, col]);
                }
                else {
                    tree.enterScope('highlight', '==', [row, col]);
                }
                shift = 2;
                col += shift;
            }
            else if (!math_env(tree.current) && substr.startsWith('^')) {
                // Superscript text handling
                if (tree.current.type() === 'superscript' && ((_f = tree.current.begin_token) === null || _f === void 0 ? void 0 : _f.value) === '^') {
                    tree.exitScope('superscript', '^', [row, col]);
                }
                else {
                    tree.enterScope('superscript', '^', [row, col]);
                }
                shift = 1;
                col += shift;
            }
            else if (substr.startsWith('$')) {
                if (tree.current.type() === 'inline_math') {
                    tree.exitScope('inline_math', '$', [row, col]);
                }
                else {
                    tree.enterScope('inline_math', '$', [row, col]);
                }
                shift = 1;
                col += shift;
            }
            else if (substr.startsWith('\\begin{')) {
                var block_type = substr.substring(7).split('}')[0];
                tree.enterScope('environment', block_type, [row, col]);
                shift = "\\begin{".concat(block_type, "}").length;
                col += shift;
            }
            else if (substr.startsWith('\\end{')) {
                var block_type = substr.substring(5).split('}')[0];
                if (!(tree.current == tree.root) && tree.type() === 'environment') {
                    tree.exitScope('environment', block_type, [row, col]);
                }
                else {
                    printTree(tree.root);
                    // 不匹配的结束标签
                    throw new Error("Unmatched \\end{" + block_type + "} at" + [row, col]);
                }
                shift = "\\end{".concat(block_type, "}").length;
                col += shift;
            }
            else if (substr.match(/^\\(\w+)\{/)) {
                var match = substr.match(/^\\(\w+)\{/);
                if (DEBUG) {
                    console.log("Command match w/ brace: ".concat(match));
                }
                if (match) {
                    tree.enterScope('command', match[1], [row, col]);
                    shift = match[0].length;
                    col += shift;
                }
            }
            else if (substr.match(/^\\(\w+)/)) {
                var match = substr.match(/^\\(\w+)/);
                if (DEBUG) {
                    console.log("Command match w/o brace: ".concat(match));
                }
                if (match) {
                    tree.addContent(new Token('command', match[0], [row, col]));
                    shift = match[0].length;
                    col += shift;
                }
            }
            else if (substr.startsWith('\\left')) {
                var match = substr.match(/^\\left(\\?[\{\|\.\(<]|\\langle)/);
                if (match) {
                    var bracketType = match[1];
                    tree.enterScope('LRBraces', bracketType, [row, col]);
                    shift = match[0].length;
                    col += shift;
                }
            }
            else if (substr.startsWith('\\right')) {
                var match = substr.match(/^\\right(\\?[\}\|\.\)>]|\\rangle)/);
                if (match) {
                    var bracketType = match[1];
                    tree.exitScope('LRBraces', bracketType, [row, col]);
                    shift = match[0].length;
                    col += shift;
                }
            }
            else if (substr.match(/^\\(\w+)/)) {
                var match = substr.match(/^\\(\w+)/);
                if (match) {
                    tree.addContent(new Token('command', match[0], [row, col]));
                    shift = match[0].length;
                    col += shift;
                }
            }
            else if (substr.startsWith('{')) {
                tree.enterScope('group', '{', [row, col]);
                shift = 1;
                col += shift;
            }
            else if (substr.startsWith('}')) {
                if (tree.current != tree.root) {
                    tree.exitScope(tree.current.type(), "}", [row, col]);
                }
                else {
                    throw new Error("Unmatched } at" + [row, col]);
                }
                shift = 1;
                col += shift;
            }
            else {
                if (DEBUG) {
                    console.log('Processing text content');
                }
                // 普通文本内容
                var textStart = col;
                while (true) {
                    if (DEBUG) {
                        console.log("row: ".concat(row, ", col: ").concat(col, ", line[col]: '").concat(line[col], "'"));
                    }
                    if (col >= line.length)
                        break;
                    if (math_env(tree.current)) {
                        if (DEBUG) {
                            console.log('math_env');
                        }
                        match_ = line.substring(col).match(/^[\$\\{}%]/);
                    }
                    else {
                        match_ = line.substring(col).match(/^[\$\\{}\*~=%^]/);
                    }
                    if (match_)
                        break;
                    if (early_stop && pos !== null && (row > pos[0] || (col >= pos[1] && row === pos[0])))
                        break;
                    shift = 1;
                    col += shift;
                }
                if (col > textStart) {
                    var text = line.substring(textStart, col);
                    tree.addContent(new Token('text', text, [row, textStart]));
                }
            }
            if (shift === 0) {
                // 防止死循环
                console.error("No progress at row ".concat(row, ", col ").concat(col, ". Substring: '").concat(substr, "'"));
                throw new Error("Parser is stuck at row " + row + ", col " + col);
            }
        };
        var tok, match_, match_;
        while (col < line.length) {
            var state_1 = _loop_1();
            if (state_1 === "break")
                break;
        }
        tree.addContent(new Token('newline', '\n', [row, line.length]));
    }
    var unclosedTokens = [];
    while (tree.current != tree.root) {
        if (tree.current.begin_token) {
            unclosedTokens.push(tree.current.begin_token);
        }
        tree.current = tree.current.parent; // ! represents for non-null assertion
    }
    return { tree: tree.root, error: [false, [-1, -1]], unclosedTokens: unclosedTokens };
}
// 辅助函数：遍历语法树
function traverseTree(node, callback, callback2, depth) {
    if (callback2 === void 0) { callback2 = function (node, depth) { }; }
    if (depth === void 0) { depth = 0; }
    for (var _i = 0, _a = node.content; _i < _a.length; _i++) {
        var child = _a[_i];
        if (child instanceof ASTNode) {
            callback(child, depth);
            traverseTree(child, callback, callback2, depth + 1);
            callback2(child, depth);
        }
        else if (child instanceof Token) {
            callback(child, depth);
        }
    }
}
// 辅助函数：打印语法树
function printTree(root) {
    traverseTree(root, function (node, depth) {
        var _a, _b, _c, _d;
        var indent = '  '.repeat(depth);
        if (node instanceof Token) {
            console.log("".concat(indent, "Token - ").concat(node.type, ": \"").concat(node.value == '\n' ? '\\n' : node.value, "\" at ").concat(node.position));
            return;
        }
        else if (node instanceof ASTNode) {
            console.log("".concat(indent, "AST Node - ").concat((_a = node.begin_token) === null || _a === void 0 ? void 0 : _a.type, ",").concat((_b = node.begin_token) === null || _b === void 0 ? void 0 : _b.value, " from ").concat((_c = node.begin_token) === null || _c === void 0 ? void 0 : _c.position, " to ").concat((_d = node.end_token) === null || _d === void 0 ? void 0 : _d.position));
            return;
        }
    });
}
function zhihu_tex(tex) {
    return "<img src=\"https://www.zhihu.com/equation?tex=".concat(encodeURIComponent(tex), "\" alt=\"[\u516C\u5F0F]\" eeimg=\"1\" loading=\"lazy\" data-formula=\"").concat(tex, "\">");
}
function ToString(node, option) {
    var _a, _b, _c, _d, _e, _f;
    if (option === undefined) {
        option = { type: 'md' };
    }
    if (node instanceof Token) {
        switch (node.type) {
            case 'image':
                if (option['type'] == 'zhihu')
                    return "";
                else if (option['type'] == 'md')
                    return "![".concat(node.desc, "](").concat(node.url, ")");
                else if (option['type'] == 'tex')
                    return "\\begin{figure}\n\\includegraphics{".concat(node.url, "}\n\\caption{").concat(node.desc, "}\n\\end{figure}");
            case 'link':
                switch (option['type']) {
                    case 'zhihu':
                        return "<a href=\"".concat(node.url, "\" target=\"_blank\">").concat(node.desc, "</a>");
                    case 'md':
                        return "[".concat(node.desc, "](").concat(node.url, ")");
                    case 'tex':
                        return "\\href{".concat(node.url, "}{").concat(node.desc, "}");
                }
            case 'escape':
            case 'text':
                return node.value;
            case 'newline':
                if (option['type'] == 'zhihu') {
                    return '<br>';
                }
                else {
                    return '\n';
                }
            case 'comment': return '';
            case 'command': return "".concat(node.value);
            default:
                throw new Error("Unhandled token type in ToString: ".concat(node.type));
                return '<unknown>';
        }
    }
    else {
        switch (node.type()) {
            case 'environment':
                var begin_val = node.begin_token ? node.begin_token.value : '';
                var end_val = node.end_token ? node.end_token.value : ((_a = node.begin_token) === null || _a === void 0 ? void 0 : _a.value) || '';
                var envnames = envNames.map(function (name) { return name.toLowerCase(); });
                if (envnames.includes(begin_val.toLowerCase())) {
                    if (option['type'] == 'zhihu') {
                        return zhihu_tex("\\fbox{".concat(begin_val, "}")) +
                            node.content.map(function (child) { return ToString(child, option); }).join('') +
                            zhihu_tex("\\fbox{".concat(end_val, "}"));
                    }
                    else if (option['type'] == 'md') {
                        return "$\\fcolorbox{red}{white}{".concat(begin_val, "}$\n") +
                            node.content.map(function (child) { return ToString(child, option); }).join('') +
                            "\n$\\fcolorbox{red}{white}{".concat(end_val, "}$");
                    }
                    else if (option['type'] == 'tex') {
                        return "\\begin{".concat(begin_val, "}\n") +
                            node.content.map(function (child) { return ToString(child, option); }).join('') +
                            "\n\\end{".concat(end_val, "}");
                    }
                }
                else {
                    return "\\begin{".concat(begin_val, "}\n") +
                        node.content.map(function (child) { return ToString(child, option); }).join('') +
                        "\n\\end{".concat(end_val, "}");
                }
            case 'inline_math':
                var content = node.content.map(function (child) { return ToString(child, { 'type': 'md' }); });
                var tex = content.join('');
                if (option['type'] == 'zhihu') {
                    return zhihu_tex(tex);
                }
                else {
                    // var content = node.content.map(child => ToString(child,option));
                    return "$".concat(tex, " $");
                }
            case 'display_math':
                var content = node.content.map(function (child) { return ToString(child, { 'type': 'md' }); });
                var tex = content.join('');
                if (option['type'] == 'zhihu') {
                    return "<p>".concat(zhihu_tex(tex), "</p>");
                }
                else {
                    return "$$".concat(tex, "$$");
                }
            case 'command':
                return "\\".concat((_b = node.begin_token) === null || _b === void 0 ? void 0 : _b.value, "{").concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "}");
            case 'group':
                return "{".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "}");
            case 'LRBraces':
                return "\\left".concat((_c = node.begin_token) === null || _c === void 0 ? void 0 : _c.value).concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "\\right").concat((_d = node.end_token) === null || _d === void 0 ? void 0 : _d.value);
            case "custom":
                return "".concat((_e = node.begin_token) === null || _e === void 0 ? void 0 : _e.value).concat(node.content.map(function (child) { return ToString(child, option); }).join('')).concat((_f = node.end_token) === null || _f === void 0 ? void 0 : _f.value);
            case 'root':
                return node.content.map(function (child) { return ToString(child, option); }).join('');
            case 'bold':
                if (option['type'] == 'zhihu')
                    return "<b>".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "</b>");
                else if (option['type'] == 'md')
                    return "**".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "**");
                else if (option['type'] == 'tex')
                    return "\\textbf{".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "}");
            case 'italic':
                if (option['type'] == 'zhihu')
                    return "<i>".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "</i>");
                else if (option['type'] == 'md')
                    return "*".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "*");
                else if (option['type'] == 'tex')
                    return "\\textit{".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "}");
            case 'strikethrough':
                if (option['type'] == 'zhihu')
                    return "<s>".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "</s>");
                else if (option['type'] == 'md')
                    return "~~".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "~~");
                else if (option['type'] == 'tex')
                    return "\\sout{".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "}");
            case 'subscript':
                if (option['type'] == 'zhihu')
                    return "<sub>".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "</sub>");
                else if (option['type'] == 'md')
                    return "~".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "~");
                else if (option['type'] == 'tex')
                    return "\\textsubscript{".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "}");
            case 'superscript':
                if (option['type'] == 'zhihu')
                    return "<sup>".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "</sup>");
                else if (option['type'] == 'md')
                    return "^".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "^");
                else if (option['type'] == 'tex')
                    return "\\textsuperscript{".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "}");
            case 'highlight':
                if (option['type'] == 'zhihu')
                    return "<mark>".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "</mark>");
                else if (option['type'] == 'md')
                    return "==".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "==");
                else if (option['type'] == 'tex')
                    return "\\hl{".concat(node.content.map(function (child) { return ToString(child, option); }).join(''), "}");
            default:
                throw new Error("Unhandled ASTNode type in ToString: ".concat(node.type()));
                return '<unknown>';
        }
    }
}
function outputToString(root) {
    var result = '';
    traverseTree(root, function (node) {
        var _a, _b, _c, _d;
        if (node instanceof Token) {
            result += node.value;
        }
        else if (node instanceof ASTNode) {
            switch (node.type()) {
                case 'environment':
                    result += "\\begin{".concat((_a = node.begin_token) === null || _a === void 0 ? void 0 : _a.value, "}");
                    break;
                case 'inline_math':
                    result += '$';
                    break;
                case 'display_math':
                    result += '$$';
                    break;
                case 'command':
                    result += "\\".concat((_b = node.begin_token) === null || _b === void 0 ? void 0 : _b.value, "{");
                    break;
                case 'group':
                    result += '{';
                    break;
                case 'LRBraces':
                    result += "\\left".concat((_c = node.begin_token) === null || _c === void 0 ? void 0 : _c.value);
                    break;
                case "custom":
                    result += (_d = node.begin_token) === null || _d === void 0 ? void 0 : _d.value;
                    break;
            }
        }
    }, function (node) {
        var _a, _b, _c;
        if (node instanceof Token) {
            return;
        }
        switch (node.type()) {
            case 'environment':
                result += "\\end{".concat((_a = node.end_token) === null || _a === void 0 ? void 0 : _a.value, "}");
                break;
            case 'inline_math':
                result += '$';
                break;
            case 'display_math':
                result += '$$';
                break;
            case 'command':
            case 'group':
                result += '}';
                break;
            case 'LRBraces':
                result += "\\right".concat((_b = node.end_token) === null || _b === void 0 ? void 0 : _b.value);
                break;
            case "custom":
                result += (_c = node.end_token) === null || _c === void 0 ? void 0 : _c.value;
                break;
        }
    });
    return result;
}
function replaceNode(root, judge, replacer) {
    traverseTree(root, function (node) {
        var _a;
        if (node instanceof ASTNode) {
            if (judge(node)) {
                var newNode = replacer(node);
                // 替换节点
                if (newNode) {
                    (_a = node.parent) === null || _a === void 0 ? void 0 : _a.content.splice(node.parent.content.indexOf(node), 1, newNode);
                }
            }
        }
    });
    return root;
}
// 辅助函数：查找特定类型的节点
function findNodes(root, nodeType) {
    var results = [];
    traverseTree(root, function (node) {
        if (node instanceof ASTNode && node.begin_token && node.begin_token.type === nodeType) {
            results.push(node);
        }
    });
    return results;
}
function math_env(node) {
    var _a, _b;
    // 简单实现，你可以根据需要扩展
    // var str: string[] = [];
    // while(node != null){
    //     if( node.begin_token)
    //         str.push(node.begin_token.type);
    //     node = node.parent!;
    // }
    if (DEBUG) {
        console.log({ nodeType: (_a = node.begin_token) === null || _a === void 0 ? void 0 : _a.type, nodeValue: (_b = node.begin_token) === null || _b === void 0 ? void 0 : _b.value, phase: 'math_env_start' });
    }
    while (node != null) {
        if (node.begin_token) {
            if (node.begin_token.type === 'environment' && ['equation', 'align', 'math', 'display_math'].includes(node.begin_token.value.toLowerCase())) {
                return true;
            }
            if (node.begin_token.type === 'inline_math' || node.begin_token.type === 'display_math') {
                return true;
            }
        }
        node = node.parent;
    }
    return false;
    // return str.includes('inline_math') || str.includes('display_math');
}
function filter_before(md, options) {
    // 处理markdown文件, before converting to html
    var res = build_syntax_tree(md.split('\n'));
    replaceNode(res.tree, function (node) {
        var _a;
        return node.type() === 'command' && ((_a = node.begin_token) === null || _a === void 0 ? void 0 : _a.value) === 'bra';
    }, function (node) {
        var newNode = new ASTNode();
        newNode.begin_token = new Token('LRBraces', '\\langle', node.begin_token.position);
        newNode.end_token = new Token('LRBraces', '|', node.end_token.position);
        node.content.forEach(function (child) {
            newNode.addContent(child);
        });
        return newNode;
    });
    replaceNode(res.tree, function (node) {
        var _a;
        return node.type() === 'command' && ((_a = node.begin_token) === null || _a === void 0 ? void 0 : _a.value) === 'ket';
    }, function (node) {
        var newNode = new ASTNode();
        newNode.begin_token = new Token('LRBraces', '|', node.begin_token.position);
        newNode.end_token = new Token('LRBraces', '\\rangle', node.end_token.position);
        node.content.forEach(function (child) {
            newNode.addContent(child);
        });
        return newNode;
    });
    envNames.forEach(function (str) {
        replaceNode(res.tree, function (node) {
            var _a;
            return node.type() === 'environment' && !!((_a = node.begin_token) === null || _a === void 0 ? void 0 : _a.value) && node.begin_token.value.toLowerCase().startsWith(str.toLowerCase());
        }, function (node) {
            var newNode = new ASTNode();
            newNode.begin_token = new Token('environment', node.begin_token ? node.begin_token.value : '', node.begin_token ? node.begin_token.position : [0, 0]);
            newNode.end_token = new Token('environment', node.end_token ? node.end_token.value : '', node.end_token ? node.end_token.position : [0, 0]);
            node.content.forEach(function (child) {
                newNode.addContent(child);
            });
            return newNode;
        });
    });
    var md;
    md = ToString(res.tree, options);
    return md;
}
function filter_after(html) {
    // 处理html文件, after converting to html
    return html;
}
// import { readFileSync, writeFileSync } from "fs";
// 测试代码
// const str: string = readFileSync('temp/test.md', 'utf8');
// const out = filter_before(str, {zhihu: true});
// writeFileSync('temp/test.html', out);
module.exports = { filter_before: filter_before, filter_after: filter_after };
