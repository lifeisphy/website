// const options = require('../options.js').filter_options;



type Position = [number, number];

class Token {
    public type: string;
    public value: string;
    public position: Position;
    public desc?: string;
    public url?: string;
    constructor(type: string, value: string, position: Position) {
        this.type = type;       // Token type (e.g., 'NUMBER', 'PLUS', etc.)
        this.value = value;
        this.position = position; // Position in the input string
    }
}

class Tree {
    public children: any[];
    
    constructor(children: any[]) {
        this.children = children;
    }
}

class MyStack {
    public items: Token[];
    
    constructor() {
        this.items = [];
    }
    
    push(element: Token): void {
        this.items.push(element);
    }
    
    pop(): Token {
        if (this.is_empty())
            throw new Error("pop() from empty stack");
        return this.items.pop()!;
    }
    
    top(): Token {
        if (this.is_empty())
            throw new Error("top() from empty stack");
        return this.items[this.items.length - 1];
    }
    
    is_empty(): boolean {
        return this.items.length === 0;
    }
    
    isEmpty(): boolean {
        return this.is_empty();
    }
}

class ASTNode {
    public begin_token: Token | null;
    public end_token: Token | null;
    public content: (Token | ASTNode)[];
    // public children: ASTNode[];
    public parent: ASTNode | null;
    
    constructor() {
        this.begin_token = null;
        this.end_token = null;
        this.parent = null;
        this.content = [];
        // this.children = children;
    }
    type(): string {
        return this.begin_token ? this.begin_token.type : "root";
    }
    addContent(child: ASTNode | Token): void {
        if( child instanceof ASTNode)
            child.parent = this;
        this.content.push(child);
    }

}

class SyntaxTree {
    public root: ASTNode;
    public current: ASTNode;
    
    constructor() {
        this.root = new ASTNode();
        this.current = this.root;
    }
    type(): string {
        return this.current.type();
    }
    enterScope(type: string, value: string, position: Position): ASTNode;
    enterScope(token: Token): ASTNode;

    enterScope(typeOrToken: string | Token, value?: string, position?: Position): ASTNode {
        console.log(`Entering scope ${typeof typeOrToken === "string" ? typeOrToken : typeOrToken.type} with token ${typeof typeOrToken === "string" ? value : typeOrToken.value}`);
        const node = new ASTNode();
        if (typeof typeOrToken === "string") {
            if(! value || !position) {
                throw new Error("value and position must be provided when type is string");
            }
            node.begin_token = new Token(typeOrToken, value, position);
        } else {
            node.begin_token = typeOrToken;
        }
        this.current.addContent(node);
        this.current = node;
        return node;
    }

    exitScope(typeOrToken: string | Token, value?:string, position?: Position): void {
        console.log(`Exiting scope ${this.current.type()} with token ${typeOrToken instanceof Token ? typeOrToken.value : typeOrToken}`);
        if (this.current.parent) {
            
            if(typeof typeOrToken === "string") {
                if(! value || !position) {
                    throw new Error("value and position must be provided when type is string");
                }
                this.current.end_token = new Token(typeOrToken, value, position);
            }else{
                this.current.end_token = typeOrToken;
            }
            this.current = this.current.parent;
        } else {
            throw new Error("exitScope() called on root node");
        }
    }
    addContent(token: Token | ASTNode): ASTNode {
        console.log(`Adding content to ${this.current.type()}: ${token instanceof Token ? token.value : token.type()}`);
        this.current.addContent(token);
        return this.current;
    }
}

interface SyntaxTreeResult {
    tree: ASTNode;
    error: [boolean, Position];
    unclosedTokens?: Token[];
}

function build_syntax_tree(buf: string[], pos: Position | null = null): SyntaxTreeResult {
    const tree = new SyntaxTree();
    // const stack = new MyStack();
    console.log('Building syntax tree...');
    const early_stop = (pos !== null);
    if (early_stop && pos !== null) {
        pos = [...pos] as Position;
    }
    
    let flag = false;
    
    for (let row = 0; row < buf.length; row++) {
        if (flag) break;
        
        const line = buf[row];
        let col = 0;
        while (col < line.length) {
            let shift = 0;
            if (early_stop && pos !== null) {
                if (row > pos[0] || (col >= pos[1] && row === pos[0])) {
                    flag = true;
                    break;
                }
            }
            
            const substr = line.substring(col);
            console.log(`Processing line ${row}, col ${col}: '${substr}'`);
            if (substr.startsWith('$$')) {
                if ( tree.current.type() === 'display_math') {
                    tree.exitScope('display_math', '$$', [row, col]);
                } else {
                    tree.enterScope('display_math', '$$', [row, col]);
                }
                shift = 2;
                col += shift;
            } else if (substr.startsWith('%') && math_env(tree.current)) {
                const string = substr.split('\n')[0].split('$$')[0].split('$')[0];
                tree.addContent(new Token('comment', string, [row, col]));
                shift = string.length + 1;
                col += shift;
            } else if ([/^\\[\\{}%, $]/].some(pattern => pattern.test(substr))) {
                console.log('Escape sequence match');
                tree.addContent(new Token('escape', substr.substring(0, 2), [row, col]));
                shift = 2;
                col += shift;
            } else if (substr.match(/^(!?)\[(.*?)\]\((.*?)\)/)){
                const match = substr.match(/^(!?)\[(.*?)\]\((.*?)\)/);
                console.log(`Link/Image match: ${match}`);
                if (match) {
                    const fullMatch = match[0];
                    const excl = match[1];
                    const description = match[2];
                    const url = match[3];
                    var tok = new Token( excl==''?'link' : 'image', fullMatch, [row, col]);
                    tok.desc = description;
                    tok.url = url;
                    tree.addContent(tok);
                    shift = fullMatch.length;
                    col += shift;
                }
            } else if (substr.match(/^\$\\fcolorbox\{(.*?)\}\{(.*?)\}\{(.*?)\}\$/)) {
                const match = substr.match(/^\$\\fcolorbox\{(.*?)\}\{(.*?)\}\{(.*?)\}\$/);
                if (match) {
                    const fullMatch = match[0];
                    const name = match[3];
                    if(tree.current.type() == 'environment' &&  "End " + tree.current.begin_token!.value == name) {
                        tree.exitScope('environment', name, [row, col]);
                    }else {
                        tree.enterScope('environment', name, [row, col]);
                    }
                    shift = fullMatch.length;
                    col += shift;
                }
            } else if (!math_env(tree.current) &&substr.startsWith('**')){
                // Bold text handling
                if (tree.current.type() === 'bold' && tree.current.begin_token?.value === '**') {
                    tree.exitScope('bold', '**', [row, col]);
                } else {
                    tree.enterScope('bold', '**', [row, col]);
                }
                shift = 2;
                col += shift;
            } else if(!math_env(tree.current) &&substr.startsWith('*')){
                // Italic text handling
                if (tree.current.type() === 'italic' && tree.current.begin_token?.value === '*') {
                    tree.exitScope('italic', '*', [row, col]);
                } else {
                    tree.enterScope('italic', '*', [row, col]);
                }
                shift = 1;
                col += shift;
            } else if (!math_env(tree.current) &&substr.startsWith('~~')) {
                // Strikethrough text handling
                if (tree.current.type() === 'strikethrough' && tree.current.begin_token?.value === '~~') {
                    tree.exitScope('strikethrough', '~~', [row, col]);
                } else {
                    tree.enterScope('strikethrough', '~~', [row, col]);
                }
                shift = 2;
                col += shift;
            } else if (!math_env(tree.current) &&substr.startsWith('~')) {
                // Subscript text handling
                if (tree.current.type() === 'subscript' && tree.current.begin_token?.value === '~') {
                    tree.exitScope('subscript', '~', [row, col]);
                } else {
                    tree.enterScope('subscript', '~', [row, col]);
                }
                shift = 1;
                col += shift;
            } else if (!math_env(tree.current) &&substr.startsWith('==')) {
                // Highlight text handling
                if (tree.current.type() === 'highlight' && tree.current.begin_token?.value === '==') {
                    tree.exitScope('highlight', '==', [row, col]);
                } else {
                    tree.enterScope('highlight', '==', [row, col]);
                }
                shift = 2;
                col += shift;
            } else if (!math_env(tree.current) && substr.startsWith('^')) {
                // Superscript text handling
                if (tree.current.type() === 'superscript' && tree.current.begin_token?.value === '^') {
                    tree.exitScope('superscript', '^', [row, col]);
                } else {
                    tree.enterScope('superscript', '^', [row, col]);
                }
                shift = 1;
                col += shift;
            
            } else if (substr.startsWith('$')) {
                if ( tree.current.type() === 'inline_math') {
                    tree.exitScope('inline_math', '$', [row, col]);
                } else {
                    tree.enterScope('inline_math', '$', [row, col]);
                }
                shift = 1;
                col += shift;
            } else if (substr.startsWith('\\begin{')) {
                const block_type = substr.substring(7).split('}')[0];
                tree.enterScope('environment', block_type, [row, col]);
                shift = `\\begin{${block_type}}`.length;
                col += shift;
            } else if (substr.startsWith('\\end{')) {
                const block_type = substr.substring(5).split('}')[0];
                if (!(tree.current == tree.root) && tree.type() === 'environment') {
                    tree.exitScope('environment', block_type, [row, col]);
                } else {
                    printTree(tree.root);
                    // 不匹配的结束标签
                    throw new Error("Unmatched \\end{" + block_type + "} at" + [row, col]);
                }
                shift = `\\end{${block_type}}`.length;
                col += shift;
            } else if (substr.match(/^\\(\w+)\{/)) {
                const match = substr.match(/^\\(\w+)\{/);
                console.log(`Command match w/ brace: ${match}`);
                if (match) {
                    tree.enterScope('command', match[1], [row, col]);
                    shift = match[0].length;
                    col += shift;
                }
            } else if (substr.match(/^\\(\w+)/)) {
                const match = substr.match(/^\\(\w+)/);
                console.log(`Command match w/o brace: ${match}`);
                if (match) {
                    tree.addContent(new Token('command', match[0], [row, col]));
                    shift = match[0].length;
                    col += shift;
                }
            } else if (substr.startsWith('\\left')){
                const match = substr.match(/^\\left(\\?[\{\|\.\(<]|\\langle)/);
                if (match) {
                    const bracketType = match[1];
                    tree.enterScope('LRBraces', bracketType, [row, col]);
                    shift = match[0].length;
                    col += shift;
                }
            } else if (substr.startsWith('\\right')){
                const match = substr.match(/^\\right(\\?[\}\|\.\)>]|\\rangle)/);
                if (match) {
                    const bracketType = match[1];
                    tree.exitScope('LRBraces', bracketType, [row, col]);
                    shift = match[0].length;
                    col += shift;
                }
            } else if (substr.match(/^\\(\w+)/)) {
                const match = substr.match(/^\\(\w+)/);
                if (match) {
                    tree.addContent(new Token('command', match[0], [row, col]));
                    shift = match[0].length;
                    col += shift;
                }
            } else if (substr.startsWith('{')) {
                tree.enterScope('group', '{', [row, col]);
                shift = 1;
                col += shift;
            } else if (substr.startsWith('}')) {
                if (tree.current != tree.root) {
                    tree.exitScope(tree.current.type(), "}", [row, col]);
                } else {
                    throw new Error("Unmatched } at" + [row, col]);
                }
                shift = 1;
                col += shift;
            } else {
                console.log('Processing text content');
                // 普通文本内容
                let textStart = col;
                while (true) {
                    // console.log(`row: ${row}, col: ${col}, line[col]: '${line[col]}'`);
                    if (col >= line.length) break;
                    if(math_env(tree.current)){
                        // console.log('math_env');
                        var match_ = line.substring(col).match(/^[\$\\{}%]/);
                    }else {
                        var match_ = line.substring(col).match(/^[\$\\{}\*~=%^]/);
                    }
                    if (match_) break;
                    if (early_stop && pos !== null && (row > pos[0] || (col >= pos[1] && row === pos[0]))) break;
                    
                    shift = 1;
                    col += shift;
                }
                if (col > textStart) {
                    const text = line.substring(textStart, col);
                    tree.addContent(new Token('text', text, [row, textStart]));
                }
            }
            if(shift === 0) {
                // 防止死循环
                console.error(`No progress at row ${row}, col ${col}. Substring: '${substr}'`);
                throw new Error("Parser is stuck at row " + row + ", col " + col);
            }
        }
        tree.addContent(new Token('newline', '\n', [row, line.length]));
    }
    var unclosedTokens: Token[] = [];
    while (tree.current != tree.root) {
        if (tree.current.begin_token) {
            unclosedTokens.push(tree.current.begin_token);
        }
        tree.current = tree.current.parent!; // ! represents for non-null assertion
    }
    return { tree: tree.root, error: [false, [-1, -1]], unclosedTokens: unclosedTokens };
}

// 辅助函数：遍历语法树
function traverseTree(node: ASTNode, callback: (node: ASTNode | Token, depth: number) => void, callback2: (node: ASTNode | Token, depth: number) => void = (node, depth) => {}, depth: number = 0): void {
    for (const child of node.content) {
        if( child instanceof ASTNode){
            callback(child, depth);
            traverseTree(child, callback, callback2, depth + 1);
            callback2(child, depth);
        }else if(child instanceof Token){
            callback(child, depth);
        }
    }
}

// 辅助函数：打印语法树
function printTree(root: ASTNode): void {
    traverseTree(root, (node: ASTNode | Token, depth: number) => {
        const indent = '  '.repeat(depth);
        if( node instanceof Token) {
            console.log(`${indent}Token - ${node.type}: "${node.value=='\n'?'\\n':node.value}" at ${node.position}`);
            return;
        }else if(node instanceof ASTNode) {
            console.log(`${indent}AST Node - ${node.begin_token?.type},${node.begin_token?.value} from ${node.begin_token?.position} to ${node.end_token?.position}`);
            return;
        }
    });
}
function zhihu_tex(tex:string): string {
    return `<img src="https://www.zhihu.com/equation?tex=${encodeURIComponent(tex)}" alt="[公式]" eeimg="1" loading="lazy" data-formula="${tex}">`;
}
function ToString(node: ASTNode | Token, option?: FilterOptions): string {
    if (node instanceof Token) {
        switch (node.type) {
            case 'image':
                if (option?.zhihu)
                    return ``;
                else
                    return `![${node.desc}](${node.url})`;
            case 'link':
                return `[${node.desc}](${node.url})`;
            case 'escape':
            case 'text':
                return node.value;
            case 'newline':
                if(option?.zhihu){
                    return '<br>';
                }else{
                    return '\n';
                }
            case 'comment': return '';
            case 'command': return `${node.value}`;
            default:
                throw new Error(`Unhandled token type in ToString: ${node.type}`);
                return '<unknown>';
        }
    } else {
        switch (node.type()) {
            case 'environment':
                if(option?.zhihu){
                    var end_val:string = node.end_token ? node.end_token.value : node.begin_token?.value || '';
                    end_val = ['End','end'].includes(end_val.substring(0, 4)) ? end_val : 'End ' + node.begin_token!.value;
                    return zhihu_tex(`\\fbox{${node.begin_token?.value}}`) + 
                            node.content.map(child => ToString(child,option)).join('') + 
                            zhihu_tex(`\\fbox{${end_val}}`);
                }else
                return `\\begin{${node.begin_token?.value}}${node.content.map(child => ToString(child,option)).join('')}\\end{${node.end_token?.value}}`;
            case 'inline_math':
                var content = node.content.map(child => ToString(child,{zhihu: false}));
                var tex = content.join('');
                if(option?.zhihu){
                    return zhihu_tex(tex);
                } else {
                    // var content = node.content.map(child => ToString(child,option));
                    return `$${tex} $`;
                }
            case 'display_math':
                var content = node.content.map(child => ToString(child,{zhihu: false}));
                var tex = content.join('');
                if(option?.zhihu){
                    return `<p>${zhihu_tex(tex)}</p>`;
                } else {
                    return `$$${tex}$$`;
                }
            case 'command':
                return `\\${node.begin_token?.value}{${node.content.map(child => ToString(child,option)).join('')}}`;
            case 'group':
                return `{${node.content.map(child => ToString(child,option)).join('')}}`;
            case 'LRBraces':
                return `\\left${node.begin_token?.value}${node.content.map(child => ToString(child,option)).join('')}\\right${node.end_token?.value}`;
            case "custom":
                return `${node.begin_token?.value}${node.content.map(child => ToString(child,option)).join('')}${node.end_token?.value}`;
            case 'root':
                return node.content.map(function (child) { return ToString(child,option); }).join('');
            case 'bold':
                if( option?.zhihu)
                    return `<b>${node.content.map(child => ToString(child,option)).join('')}</b>`;
                else
                    return `**${node.content.map(child => ToString(child,option)).join('')}**`;
            case 'italic':
                if( option?.zhihu)
                    return `<i>${node.content.map(child => ToString(child,option)).join('')}</i>`;
                else
                    return `*${node.content.map(child => ToString(child,option)).join('')}*`;
            case 'strikethrough':
                if( option?.zhihu)
                    return `<s>${node.content.map(child => ToString(child,option)).join('')}</s>`;
                else
                    return `~~${node.content.map(child => ToString(child,option)).join('')}~~`;
            case 'subscript':
                if( option?.zhihu)
                    return `<sub>${node.content.map(child => ToString(child,option)).join('')}</sub>`;
                else
                    return `~${node.content.map(child => ToString(child,option)).join('')}~`;
            case 'superscript':
                if( option?.zhihu)
                    return `<sup>${node.content.map(child => ToString(child,option)).join('')}</sup>`; 
                else
                    return `^${node.content.map(child => ToString(child,option)).join('')}^`;
            case 'highlight':
                if( option?.zhihu)
                    return `<mark>${node.content.map(child => ToString(child,option)).join('')}</mark>`;
                else
                    return `==${node.content.map(child => ToString(child,option)).join('')}==`;
            
            default:
                throw new Error(`Unhandled ASTNode type in ToString: ${node.type()}`);
                return '<unknown>';
        }
    }
}
function outputToString(root: ASTNode): string {
    let result = '';
    traverseTree(root, 
        (node: ASTNode | Token) => {
        if (node instanceof Token) {
            result += node.value;
        }else if(node instanceof ASTNode){
            switch(node.type()){
                case 'environment':
                    result += `\\begin{${node.begin_token?.value}}`;
                    break;
                case 'inline_math':
                    result += '$';
                    break;
                case 'display_math':
                    result += '$$';
                    break;
                case 'command':
                    result += `\\${node.begin_token?.value}{`;
                    break;
                case 'group':
                    result += '{';
                    break;
                case 'LRBraces':
                    result += `\\left${node.begin_token?.value}`;
                    break;
                case "custom":
                    result += node.begin_token?.value;
                    break;
            }
        }
    }, (node: ASTNode | Token) => {
        if( node instanceof Token) {
            return;
        }
        switch(node.type()){
            case 'environment':
                result += `\\end{${node.end_token?.value}}`;  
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
                result += `\\right${node.end_token?.value}`;
                break;
            case "custom":
                result += node.end_token?.value;
                break;
        }
    });
    return result;
}
function replaceNode(root: ASTNode, judge: (node: ASTNode) => boolean, replacer: (node: ASTNode) => ASTNode): ASTNode {
    traverseTree(root, (node: ASTNode | Token) => {
        if (node instanceof ASTNode) {
            if (judge(node)) {
                const newNode = replacer(node);
                // 替换节点
                if (newNode) {
                    node.parent?.content.splice(node.parent.content.indexOf(node), 1, newNode);
                }
            }
        }
    });
    return root;
}

// 辅助函数：查找特定类型的节点
function findNodes(root: ASTNode, nodeType: string): ASTNode[] {
    const results: ASTNode[] = [];
    traverseTree(root, (node: ASTNode | Token) => {
        if(node instanceof ASTNode && node.begin_token && node.begin_token.type === nodeType) {
            results.push(node);
        }
    });
    return results;
}

function math_env(node: ASTNode): boolean {
    // 简单实现，你可以根据需要扩展
    // var str: string[] = [];
    // while(node != null){
    //     if( node.begin_token)
    //         str.push(node.begin_token.type);
    //     node = node.parent!;
    // }
    // console.log(str);
    while(node != null){
        if( node.begin_token){
            if(node.begin_token.type === 'environment' && ['equation','align','math','display_math'].includes(node.begin_token.value.toLowerCase())){
                return true;
            }
            if( node.begin_token.type === 'inline_math' || node.begin_token.type === 'display_math'){
                return true;
            }
        }
        node = node.parent!;
    }
    return false;
    // return str.includes('inline_math') || str.includes('display_math');
}

interface FilterOptions {
    zhihu?: boolean;
    [key: string]: any;
}

function filter_before(md: string, options?: FilterOptions): string {
// 处理markdown文件, before converting to html
    var res = build_syntax_tree(md.split('\n'));
    replaceNode(res.tree, (node: ASTNode) => {
        return node.type() === 'command' && node.begin_token?.value === 'bra';
    }, (node: ASTNode) => {
        const newNode = new ASTNode();
        newNode.begin_token = new Token('LRBraces', '\\langle', node.begin_token!.position);
        newNode.end_token = new Token('LRBraces', '|', node.end_token!.position);
        node.content.forEach(child => {
            newNode.addContent(child);
        });
        return newNode;
    });
    replaceNode(res.tree, (node: ASTNode) => {
        return node.type() === 'command' && node.begin_token?.value === 'ket';
    }, (node: ASTNode) => {
        const newNode = new ASTNode();
        newNode.begin_token = new Token('LRBraces', '|', node.begin_token!.position);
        newNode.end_token = new Token('LRBraces', '\\rangle', node.end_token!.position);
        node.content.forEach(child => {
            newNode.addContent(child);
        });
        return newNode;
    });
    var envNames:string[] = ["Theorem", "Definition", "Lemma", "Proposition", "Corollary", "Example", "Remark"];
    envNames.forEach((str: string) => {
        replaceNode(res.tree, (node: ASTNode) => {
            return node.type() === 'environment' && !!node.begin_token?.value && node.begin_token.value.toLowerCase().startsWith(str.toLowerCase());
        }, (node: ASTNode) => {
            const newNode = new ASTNode();
            newNode.begin_token = new Token('environment', node.begin_token ? node.begin_token.value : '', node.begin_token ? node.begin_token.position : [0, 0]);
            newNode.end_token = new Token('environment', node.end_token ? node.end_token.value : '', node.end_token ? node.end_token.position : [0, 0]);
            node.content.forEach(child => {
                newNode.addContent(child);
            });
            return newNode;
        });
    });
    var md: string;
    md = ToString(res.tree, options);
    return md;
}

function filter_after(html: string): string {
    // 处理html文件, after converting to html
    
    return html;
}

// import { readFileSync, writeFileSync } from "fs";
// 测试代码
// const str: string = readFileSync('temp/test.md', 'utf8');
// const out = filter_before(str, {zhihu: true});
// writeFileSync('temp/test.html', out);


module.exports = { filter_before, filter_after };