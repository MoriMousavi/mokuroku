/* eslint-disable @typescript-eslint/no-require-imports */
// Generates conservative translation subsets for client components.
// Usage: node scripts/generate-i18n.cjs [--check] [--report]
"use strict";

const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const DEFAULT_ROOT = path.resolve(__dirname, "..");
const GENERATED = "src/lib/i18n/generated";
const CLIENT_DICTIONARIES = [
  {
    component: "src/components/library/global-book-sheet.tsx",
    output: `${GENERATED}/global-book-sheet.ts`,
    locale: "fa",
  },
  {
    component: "src/components/people/people-panel.tsx",
    output: `${GENERATED}/people-panel.ts`,
    locale: "fa",
    exportName: "personMessages",
  },
  {
    component: "src/components/publishers/publishers-panel.tsx",
    output: `${GENERATED}/publishers-panel.ts`,
    locale: "fa",
    exportName: "publisherMessages",
  },
];

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walkFiles(full) : [full];
  });
}

function unwrapDictionary(node) {
  while (
    node &&
    (ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isParenthesizedExpression(node) ||
      ts.isTypeAssertionExpression(node))
  ) {
    node = node.expression;
  }
  return node;
}

function readDictionary(sf) {
  const result = new Map();
  for (const statement of sf.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const decl of statement.declarationList.declarations) {
      const obj = unwrapDictionary(decl.initializer);
      if (!obj || !ts.isObjectLiteralExpression(obj)) {
        throw new Error(`Unsupported dictionary structure in ${sf.fileName}`);
      }
      for (const prop of obj.properties) {
        if (
          !ts.isPropertyAssignment(prop) ||
          !(
            ts.isIdentifier(prop.name) ||
            ts.isStringLiteral(prop.name) ||
            ts.isNumericLiteral(prop.name)
          ) ||
          !ts.isStringLiteralLike(prop.initializer)
        ) {
          throw new Error(
            `Unsupported dictionary entry in ${sf.fileName}: ${prop.getText()}`,
          );
        }
        result.set(prop.name.text, prop.initializer.text);
      }
    }
  }
  return result;
}

function literalName(node) {
  if (!node) return null;
  if (
    ts.isIdentifier(node) ||
    ts.isStringLiteral(node) ||
    ts.isNumericLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node)
  ) {
    return node.text;
  }
  if (ts.isComputedPropertyName(node)) return literalExpression(node.expression);
  return null;
}

function literalExpression(node) {
  if (
    node &&
    (ts.isStringLiteral(node) ||
      ts.isNumericLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node))
  ) {
    return node.text;
  }
  return null;
}

function directive(sf, name) {
  for (const statement of sf.statements) {
    if (
      ts.isExpressionStatement(statement) &&
      ts.isStringLiteral(statement.expression)
    ) {
      if (statement.expression.text === name) return true;
    } else break;
  }
  return false;
}

function analyze(root = DEFAULT_ROOT) {
  root = path.resolve(root);
  const rel = (f) => toPosix(path.relative(root, f));
  const abs = (f) => path.join(root, f);
  const configPath = abs("tsconfig.json");
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  const options = { ...parsed.options, noEmit: true, incremental: false };

  const generatedDir = abs(GENERATED);
  const files = walkFiles(abs("src")).filter(
    (f) =>
      /\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/.test(f) &&
      !f.endsWith(".d.ts") &&
      !f.startsWith(generatedDir + path.sep),
  );
  const fileSet = new Set(files);
  const program = ts.createProgram(files, options);
  const checker = program.getTypeChecker();
  const sources = files.map((f) => program.getSourceFile(f)).filter(Boolean);

  const faPath = abs("src/lib/i18n/fa.ts");
  const enPath = abs("src/lib/i18n/en.ts");
  const indexPath = abs("src/lib/i18n/index.ts");
  const pickPath = abs("src/lib/i18n/pick.ts");
  const dictionaries = {
    fa: readDictionary(program.getSourceFile(faPath)),
    en: readDictionary(program.getSourceFile(enPath)),
  };
  const keys = [...new Set([...dictionaries.fa.keys(), ...dictionaries.en.keys()])];
  const keySet = new Set(keys);
  const core = new Set([faPath, enPath, indexPath, pickPath]);

  const location = (n) => {
    const sf = n.getSourceFile();
    return `${rel(sf.fileName)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  };

  const resolveCache = ts.createModuleResolutionCache(
    root,
    (f) => f,
    options,
  );
  function resolve(spec, from) {
    const resolved = ts.resolveModuleName(spec, from, options, ts.sys, resolveCache)
      .resolvedModule?.resolvedFileName;
    if (resolved) return path.resolve(resolved);
    return null;
  }

  function isLocalSpec(spec) {
    return spec.startsWith(".") || spec.startsWith("@/") || spec.startsWith("/");
  }

  // Build a conservative module graph, including dynamic imports and re-exports.
  const modules = new Map();
  for (const sf of sources) {
    const info = {
      sf,
      deps: new Set(),
      keys: new Set(),
      all: false,
      reasons: [],
    };
    modules.set(path.resolve(sf.fileName), info);
  }

  function addReason(info, reason) {
    info.all = true;
    if (!info.reasons.includes(reason)) info.reasons.push(reason);
  }

  function addDependency(info, specNode) {
    if (!specNode || !ts.isStringLiteralLike(specNode)) {
      addReason(info, `${location(specNode || info.sf)}: non-literal module import`);
      return;
    }
    const spec = specNode.text;
    // Generated modules are outputs of this analysis. Ignore them even when
    // they have not been created yet, so the first generation is deterministic.
    const localPath = spec.startsWith("@/")
      ? abs("src/" + spec.slice(2))
      : spec.startsWith(".")
        ? path.resolve(path.dirname(info.sf.fileName), spec)
        : null;
    if (localPath && path.resolve(localPath).startsWith(generatedDir + path.sep)) {
      return;
    }
    const resolved = resolve(spec, info.sf.fileName);
    if (resolved && fileSet.has(resolved)) {
      info.deps.add(resolved);
    } else if (!resolved && isLocalSpec(spec)) {
      // Styles and static assets do not execute application code.
      if (!/\.(css|scss|sass|less|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|json)$/i.test(spec)) {
        addReason(info, `${location(specNode)}: unresolved local import ${spec}`);
      }
    } else if (resolved && !resolved.includes(`${path.sep}node_modules${path.sep}`) &&
        !resolved.startsWith(generatedDir + path.sep) &&
        !resolved.endsWith(".d.ts") &&
        /\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/.test(resolved)) {
      addReason(info, `${location(specNode)}: local import outside analyzed source ${spec}`);
    }

    // Include platform-specific variants that a bundler may choose instead.
    if (resolved && fileSet.has(resolved)) {
      const ext = path.extname(resolved);
      const base = resolved.slice(0, -ext.length);
      for (const platform of ["web", "browser", "client"]) {
        for (const e of [".ts", ".tsx", ".js", ".jsx"]) {
          const variant = `${base}.${platform}${e}`;
          if (fileSet.has(variant)) info.deps.add(variant);
        }
      }
    }
  }

  for (const info of modules.values()) {
    const sf = info.sf;
    const visit = (n) => {
      if (ts.isImportDeclaration(n)) {
        const clause = n.importClause;
        if (clause?.isTypeOnly) return;
        const bindings = clause?.namedBindings;
        if (
          clause &&
          !clause.name &&
          bindings &&
          ts.isNamedImports(bindings) &&
          bindings.elements.length > 0 &&
          bindings.elements.every((e) => e.isTypeOnly)
        ) {
          return;
        }
        addDependency(info, n.moduleSpecifier);
        return;
      }
      if (ts.isExportDeclaration(n)) {
        if (!n.isTypeOnly && n.moduleSpecifier) {
          const clause = n.exportClause;
          if (
            clause &&
            ts.isNamedExports(clause) &&
            clause.elements.length > 0 &&
            clause.elements.every((e) => e.isTypeOnly)
          ) {
            return;
          }
          addDependency(info, n.moduleSpecifier);
        }
        return;
      }
      if (ts.isImportEqualsDeclaration(n)) {
        if (!n.isTypeOnly && ts.isExternalModuleReference(n.moduleReference)) {
          addDependency(info, n.moduleReference.expression);
        }
        return;
      }
      if (ts.isCallExpression(n)) {
        if (
          n.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(n.expression) && n.expression.text === "require")
        ) {
          addDependency(info, n.arguments[0]);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }

  function resolveSymbol(symbol) {
    const seen = new Set();
    while (symbol && symbol.flags & ts.SymbolFlags.Alias && !seen.has(symbol)) {
      seen.add(symbol);
      const next = checker.getAliasedSymbol(symbol);
      if (!next || next === symbol) break;
      symbol = next;
    }
    return symbol;
  }

  function symbolOf(node) {
    if (!node) return undefined;
    let symbol;
    if (
      ts.isIdentifier(node) &&
      node.parent &&
      ts.isShorthandPropertyAssignment(node.parent) &&
      node.parent.name === node
    ) {
      symbol = checker.getShorthandAssignmentValueSymbol(node.parent);
    } else {
      symbol = checker.getSymbolAtLocation(node);
    }
    return resolveSymbol(symbol);
  }

  const dictionaryTypes = new Set();
  for (const [file, name] of [
    [faPath, "fa"],
    [enPath, "en"],
  ]) {
    const sf = program.getSourceFile(file);
    const mod = checker.getSymbolAtLocation(sf);
    const sym = mod && checker.getExportsOfModule(mod).find((s) => s.name === name);
    if (sym) dictionaryTypes.add(checker.getTypeOfSymbolAtLocation(sym, sf));
  }

  const typeCache = new Map();
  function isDictionaryType(type, seen = new Set()) {
    if (!type || seen.has(type)) return false;
    if (typeCache.has(type)) return typeCache.get(type);
    seen.add(type);
    let result = false;
    if (dictionaryTypes.has(type)) result = true;
    else if (type.aliasSymbol && type.aliasSymbol.name === "Messages") result = true;
    else if (type.isUnionOrIntersection()) {
      result = type.types.some((t) => isDictionaryType(t, seen));
    } else if (type.flags & ts.TypeFlags.Object) {
      // Partial dictionaries and structurally equivalent objects.
      const props = checker.getPropertiesOfType(type);
      if (props.length >= Math.min(20, keys.length) && props.length > 0) {
        let matches = 0;
        for (const p of props) if (keySet.has(p.name)) matches++;
        result = matches >= props.length * 0.8 && matches >= Math.min(20, keys.length);
      }
      if (!result && type.aliasSymbol) {
        const alias = resolveSymbol(type.aliasSymbol);
        if (alias?.name === "Messages") result = true;
      }
    }
    typeCache.set(type, result);
    return result;
  }

  const tainted = new Set(); // symbols holding a dictionary
  const containerProps = new Set(); // object property names holding a dictionary
  const returning = new Set(); // function declarations returning a dictionary
  const taintedNodes = new Set();
  let changed = false;

  function markSymbol(symbol) {
    if (symbol && !tainted.has(symbol)) {
      tainted.add(symbol);
      changed = true;
    }
  }
  function markDecl(decl) {
    if (!decl) return;
    if (ts.isIdentifier(decl)) {
      markSymbol(symbolOf(decl));
      return;
    }
    if (decl.name && ts.isIdentifier(decl.name)) {
      markSymbol(checker.getSymbolAtLocation(decl.name));
    }
  }
  function markContainer(name) {
    if (name && !containerProps.has(name)) {
      containerProps.add(name);
      changed = true;
    }
  }
  function markReturning(fn) {
    if (fn && !returning.has(fn)) {
      returning.add(fn);
      changed = true;
    }
  }

  function annotationMentionsDictionary(typeNode) {
    if (!typeNode) return false;
    let found = false;
    const visit = (n) => {
      if (found) return;
      if (ts.isTypeReferenceNode(n)) {
        const sym = symbolOf(n.typeName);
        if (
          sym &&
          sym.name === "Messages" &&
          sym.declarations?.some((d) => path.resolve(d.getSourceFile().fileName) === indexPath)
        ) {
          found = true;
          return;
        }
      }
      if (ts.isTypeQueryNode(n)) {
        const sym = symbolOf(n.exprName);
        if (
          sym?.declarations?.some((d) =>
            [faPath, enPath].includes(path.resolve(d.getSourceFile().fileName)),
          )
        ) {
          found = true;
          return;
        }
      }
      // Do not descend into nested object types: those describe containers.
      if (n !== typeNode && (ts.isTypeLiteralNode(n) || ts.isFunctionTypeNode(n))) return;
      ts.forEachChild(n, visit);
    };
    visit(typeNode);
    return found;
  }

  const runtimeNodes = new Map();
  for (const sf of sources) {
    const file = path.resolve(sf.fileName);
    if (core.has(file)) continue;
    const list = [];
    const visit = (n) => {
      if (
        ts.isInterfaceDeclaration(n) ||
        ts.isTypeAliasDeclaration(n) ||
        ts.isImportDeclaration(n) ||
        ts.isExportDeclaration(n) ||
        ts.isImportEqualsDeclaration(n)
      ) {
        return;
      }
      if (ts.isTypeNode(n)) return;
      list.push(n);
      ts.forEachChild(n, visit);
    };
    visit(sf);
    runtimeNodes.set(file, list);
  }

  // Seed declarations annotated with dictionary types and direct dictionary imports.
  for (const sf of sources) {
    const file = path.resolve(sf.fileName);
    if (core.has(file)) continue;
    const visit = (n) => {
      if (ts.isImportDeclaration(n) && n.importClause && !n.importClause.isTypeOnly) {
        const target = resolve(n.moduleSpecifier.text, file);
        const bindings = n.importClause.namedBindings;
        const generatedClient = CLIENT_DICTIONARIES.some(
          (entry) => target === abs(entry.output),
        );
        if (([faPath, enPath].includes(target) || generatedClient) && bindings && ts.isNamedImports(bindings)) {
          for (const e of bindings.elements) {
            if (!e.isTypeOnly) markSymbol(checker.getSymbolAtLocation(e.name));
          }
        }
      }
      if (
        (ts.isParameter(n) ||
          ts.isVariableDeclaration(n) ||
          ts.isPropertyDeclaration(n) ||
          ts.isPropertySignature(n)) &&
        n.type
      ) {
        if (annotationMentionsDictionary(n.type)) {
          if (ts.isPropertySignature(n) || ts.isPropertyDeclaration(n)) {
            markContainer(literalName(n.name));
          }
          if (n.name && ts.isIdentifier(n.name)) markDecl(n);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }

  const identifierTypeCache = new Map();
  function nodeHasDictionaryType(n) {
    if (identifierTypeCache.has(n)) return identifierTypeCache.get(n);
    let result = false;
    try {
      result = isDictionaryType(checker.getTypeAtLocation(n));
    } catch {
      result = false;
    }
    identifierTypeCache.set(n, result);
    return result;
  }

  function functionOf(node) {
    if (!node) return null;
    node = unwrapDictionary(node);
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node) ||
      ts.isMethodDeclaration(node)
    ) {
      return node;
    }
    return null;
  }

  function declarationsOfCallable(expr, seen = new Set()) {
    if (!expr || seen.has(expr)) return [];
    seen.add(expr);
    const direct = functionOf(expr);
    if (direct) return [direct];

    let sym;
    if (ts.isPropertyAccessExpression(expr)) sym = symbolOf(expr.name);
    else sym = symbolOf(expr);
    const out = [];
    for (const decl of sym?.declarations || []) {
      const fn = functionOf(decl);
      if (fn) {
        out.push(fn);
      } else if (ts.isVariableDeclaration(decl) && decl.initializer) {
        out.push(...declarationsOfCallable(decl.initializer, seen));
      } else if (ts.isExportAssignment(decl)) {
        out.push(...declarationsOfCallable(decl.expression, seen));
      } else if (ts.isPropertyAssignment(decl)) {
        out.push(...declarationsOfCallable(decl.initializer, seen));
      } else if (ts.isShorthandPropertyAssignment(decl)) {
        const s = checker.getShorthandAssignmentValueSymbol(decl);
        for (const d of resolveSymbol(s)?.declarations || []) {
          if (functionOf(d)) out.push(d);
          else if (ts.isVariableDeclaration(d) && d.initializer) {
            out.push(...declarationsOfCallable(d.initializer, seen));
          }
        }
      }
    }

    // dynamic(() => import("...").then(...)), React.lazy, memo, forwardRef.
    if (!out.length && ts.isCallExpression(expr)) {
      for (const arg of expr.arguments) {
        const visit = (n) => {
          if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
            const spec = n.arguments[0];
            if (spec && ts.isStringLiteralLike(spec)) {
              const target = resolve(spec.text, n.getSourceFile().fileName);
              if (target && fileSet.has(target)) {
                const mod = checker.getSymbolAtLocation(program.getSourceFile(target));
                if (mod) {
                  // Collect all exported functions from the dynamically imported module.
                  // This is conservative when the selected export cannot be determined.
                  for (const exp of checker.getExportsOfModule(mod)) {
                    const resolved = resolveSymbol(exp);
                    for (const d of resolved.declarations || []) {
                      if (functionOf(d)) out.push(d);
                      else if (
                        ts.isVariableDeclaration(d) &&
                        d.initializer &&
                        functionOf(d.initializer)
                      ) {
                        out.push(functionOf(d.initializer));
                      }
                    }
                  }
                }
              }
            }
            return;
          }
          if (
            (ts.isIdentifier(n) || ts.isPropertyAccessExpression(n)) &&
            n.parent === expr
          ) {
            out.push(...declarationsOfCallable(n, seen));
            return;
          }
          ts.forEachChild(n, visit);
        };
        visit(arg);
      }
    }
    return [...new Set(out)];
  }

  function enclosingFunction(n) {
    for (let p = n.parent; p; p = p.parent) {
      if (functionOf(p)) return p;
      if (ts.isClassDeclaration(p) || ts.isSourceFile(p)) return null;
    }
    return null;
  }

  function isDictionary(n, seen = new Set()) {
    if (!n || seen.has(n)) return false;
    seen.add(n);
    if (taintedNodes.has(n)) return true;

    if (
      ts.isParenthesizedExpression(n) ||
      ts.isAsExpression(n) ||
      ts.isTypeAssertionExpression(n) ||
      ts.isNonNullExpression(n) ||
      ts.isSatisfiesExpression(n) ||
      ts.isAwaitExpression(n)
    ) {
      return isDictionary(n.expression, seen);
    }
    if (ts.isConditionalExpression(n)) {
      return isDictionary(n.whenTrue, seen) || isDictionary(n.whenFalse, seen);
    }
    if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind;
      if (
        op === ts.SyntaxKind.QuestionQuestionToken ||
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.AmpersandAmpersandToken
      ) {
        return isDictionary(n.left, seen) || isDictionary(n.right, seen);
      }
      if (op === ts.SyntaxKind.CommaToken) return isDictionary(n.right, seen);
      if (op === ts.SyntaxKind.EqualsToken) return isDictionary(n.right, seen);
      return false;
    }
    if (ts.isObjectLiteralExpression(n)) {
      return n.properties.some(
        (p) => ts.isSpreadAssignment(p) && isDictionary(p.expression, seen),
      );
    }
    if (ts.isIdentifier(n)) {
      const p = n.parent;
      // Property names are not references to local variables.
      if (p && ts.isPropertyAccessExpression(p) && p.name === n) {
        return containerProps.has(n.text);
      }
      const sym = symbolOf(n);
      if (sym && tainted.has(sym)) return true;
      return nodeHasDictionaryType(n);
    }
    if (ts.isPropertyAccessExpression(n)) {
      return containerProps.has(n.name.text) || nodeHasDictionaryType(n);
    }
    if (ts.isElementAccessExpression(n)) {
      const name = literalExpression(n.argumentExpression);
      return (name !== null && containerProps.has(name)) || nodeHasDictionaryType(n);
    }
    if (ts.isCallExpression(n)) {
      for (const fn of declarationsOfCallable(n.expression)) {
        if (returning.has(fn)) return true;
      }
      // Only inspect calls that could plausibly return translations.
      const text = n.expression.getText();
      if (/(^|\.)(t|getMessages|pickMessages)$/.test(text)) {
        return nodeHasDictionaryType(n);
      }
      return false;
    }
    return false;
  }

  function possibleKeys(index) {
    if (!index) return null;
    if (
      ts.isStringLiteralLike(index) ||
      ts.isNumericLiteral(index)
    ) {
      return keySet.has(index.text) ? [index.text] : [];
    }
    let type;
    try {
      type = checker.getTypeAtLocation(index);
    } catch {
      return null;
    }
    const result = new Set();
    function collect(t) {
      if (!t) return false;
      if (t.isUnion()) return t.types.every(collect);
      if (t.isStringLiteral() || t.isNumberLiteral()) {
        const value = String(t.value);
        if (keySet.has(value)) result.add(value);
        return true;
      }
      if (ts.TypeFlags.TemplateLiteral && t.flags & ts.TypeFlags.TemplateLiteral) {
        const texts = t.texts || [];
        const types = t.types || [];
        // Use fixed prefix and suffix as a conservative filter.
        const prefix = texts[0] || "";
        const suffix = texts[texts.length - 1] || "";
        if (!prefix && !suffix) return false;
        void types;
        for (const k of keys) {
          if (k.startsWith(prefix) && k.endsWith(suffix)) result.add(k);
        }
        return true;
      }
      return false;
    }
    return collect(type) ? [...result] : null;
  }

  function bindDictionary(name, info, node, record) {
    if (!name) return;
    if (ts.isIdentifier(name)) {
      markSymbol(symbolOf(name));
      return;
    }
    if (ts.isObjectBindingPattern(name)) {
      for (const element of name.elements) {
        if (element.dotDotDotToken) {
          bindDictionary(element.name, info, node, record);
          continue;
        }
        const prop = element.propertyName || element.name;
        let selected;
        if (ts.isComputedPropertyName(prop)) {
          selected = possibleKeys(prop.expression);
        } else {
          const key = literalName(prop);
          selected = key !== null ? (keySet.has(key) ? [key] : []) : null;
        }
        if (record) {
          if (selected === null) addReason(info, `${location(element)}: dynamic dictionary destructuring`);
          else selected.forEach((k) => info.keys.add(k));
        }
      }
      return;
    }
    if (record) addReason(info, `${location(node)}: unsupported dictionary binding`);
  }

  // Bind a dictionary passed as an object property to a function parameter.
  function bindProperty(param, propName, info, node, record) {
    markContainer(propName);
    if (!param) return;
    if (ts.isIdentifier(param.name)) {
      // Accesses through param.propName are tracked by container property name.
      return;
    }
    if (ts.isObjectBindingPattern(param.name)) {
      for (const element of param.name.elements) {
        if (element.dotDotDotToken) continue;
        const prop = element.propertyName || element.name;
        const name = literalName(prop);
        if (name === propName || (ts.isComputedPropertyName(prop) && name === null)) {
          bindDictionary(element.name, info, node, record);
        }
      }
    }
  }

  function bindParameter(fn, index, info, node, record) {
    const params = fn.parameters || [];
    let param = params[index];
    if (!param) {
      param = params.find((p) => p.dotDotDotToken);
    }
    if (!param) return true; // unused argument
    if (param.dotDotDotToken) {
      if (record) addReason(info, `${location(node)}: dictionary passed to rest parameter`);
      return false;
    }
    bindDictionary(param.name, info, node, record);
    return true;
  }

  function callTargets(call) {
    const targets = declarationsOfCallable(call.expression);
    if (targets.length) return targets;
    const sig = checker.getResolvedSignature(call);
    const decl = sig?.getDeclaration();
    if (decl && functionOf(decl)) return [decl];
    return [];
  }

  function isExternalExpression(expr) {
    let sym;
    if (ts.isPropertyAccessExpression(expr)) sym = symbolOf(expr.name);
    else sym = symbolOf(expr);
    const decls = sym?.declarations || [];
    return (
      decls.length > 0 &&
      decls.every((d) => !fileSet.has(path.resolve(d.getSourceFile().fileName)))
    );
  }

  function componentTargets(opening) {
    return declarationsOfCallable(opening.tagName);
  }

  // Analyze one use of a dictionary expression. During propagation record=false;
  // the final pass records keys and fallbacks.
  function inspectUse(n, info, record) {
    const p = n.parent;
    if (!p) return;

    // Declaration names.
    if (
      (ts.isVariableDeclaration(p) ||
        ts.isParameter(p) ||
        ts.isBindingElement(p) ||
        ts.isPropertyDeclaration(p) ||
        ts.isPropertySignature(p)) &&
      p.name === n
    ) {
      return;
    }
    if (ts.isPropertyAccessExpression(p) && p.name === n) return;
    if (
      (ts.isPropertyAssignment(p) || ts.isJsxAttribute(p)) &&
      p.name === n
    ) {
      return;
    }
    if (ts.isBindingElement(p) && p.propertyName === n) return;

    if (ts.isPropertyAccessExpression(p) && p.expression === n) {
      const key = p.name.text;
      if (record && keySet.has(key)) info.keys.add(key);
      return;
    }
    if (ts.isElementAccessExpression(p) && p.expression === n) {
      if (record) {
        const selected = possibleKeys(p.argumentExpression);
        if (selected === null) {
          addReason(info, `${location(p)}: dynamic dictionary access ${p.getText()}`);
        } else selected.forEach((k) => info.keys.add(k));
      }
      return;
    }

    if (
      ts.isParenthesizedExpression(p) ||
      ts.isAsExpression(p) ||
      ts.isTypeAssertionExpression(p) ||
      ts.isNonNullExpression(p) ||
      ts.isSatisfiesExpression(p) ||
      ts.isAwaitExpression(p)
    ) {
      if (!taintedNodes.has(p)) {
        taintedNodes.add(p);
        changed = true;
      }
      return;
    }

    if (ts.isConditionalExpression(p)) {
      if (p.condition === n) return;
      if (!taintedNodes.has(p)) {
        taintedNodes.add(p);
        changed = true;
      }
      return;
    }

    if (ts.isVariableDeclaration(p) && p.initializer === n) {
      bindDictionary(p.name, info, p, record);
      return;
    }
    if (ts.isParameter(p) && p.initializer === n) {
      bindDictionary(p.name, info, p, record);
      return;
    }
    if (ts.isBindingElement(p) && p.initializer === n) {
      bindDictionary(p.name, info, p, record);
      return;
    }

    if (ts.isBinaryExpression(p)) {
      const op = p.operatorToken.kind;
      if (
        op === ts.SyntaxKind.EqualsToken ||
        op === ts.SyntaxKind.QuestionQuestionEqualsToken ||
        op === ts.SyntaxKind.BarBarEqualsToken ||
        op === ts.SyntaxKind.AmpersandAmpersandEqualsToken
      ) {
        if (p.right === n) {
          const left = p.left;
          if (ts.isIdentifier(left)) markSymbol(symbolOf(left));
          else if (ts.isPropertyAccessExpression(left)) markContainer(left.name.text);
          else if (
            ts.isElementAccessExpression(left) &&
            literalExpression(left.argumentExpression) !== null
          ) {
            markContainer(literalExpression(left.argumentExpression));
          } else if (record) {
            addReason(info, `${location(p)}: unsupported dictionary assignment`);
          }
          return;
        }
      }
      if (
        op === ts.SyntaxKind.QuestionQuestionToken ||
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.AmpersandAmpersandToken ||
        op === ts.SyntaxKind.CommaToken
      ) {
        if (!taintedNodes.has(p)) {
          taintedNodes.add(p);
          changed = true;
        }
        return;
      }
      if (
        [
          ts.SyntaxKind.EqualsEqualsToken,
          ts.SyntaxKind.EqualsEqualsEqualsToken,
          ts.SyntaxKind.ExclamationEqualsToken,
          ts.SyntaxKind.ExclamationEqualsEqualsToken,
        ].includes(op)
      ) {
        return;
      }
      if (op === ts.SyntaxKind.InKeyword && p.right === n) {
        if (record) {
          const selected = possibleKeys(p.left);
          if (selected === null) addReason(info, `${location(p)}: dynamic dictionary membership test`);
          else selected.forEach((k) => info.keys.add(k));
        }
        return;
      }
    }

    if (ts.isPrefixUnaryExpression(p) && p.operator === ts.SyntaxKind.ExclamationToken) return;
    if (ts.isTypeOfExpression(p)) return;
    if (
      (ts.isIfStatement(p) ||
        ts.isWhileStatement(p) ||
        ts.isDoStatement(p)) &&
      p.expression === n
    ) {
      return;
    }

    if (ts.isSpreadAssignment(p)) {
      const obj = p.parent;
      if (!taintedNodes.has(obj)) {
        taintedNodes.add(obj);
        changed = true;
      }
      return;
    }

    if (ts.isPropertyAssignment(p) && p.initializer === n) {
      const name = literalName(p.name);
      if (name !== null) markContainer(name);
      else if (record) addReason(info, `${location(p)}: dictionary stored under computed property`);
      return;
    }
    if (ts.isShorthandPropertyAssignment(p) && p.name === n) {
      markContainer(p.name.text);
      return;
    }
    if (ts.isPropertyDeclaration(p) && p.initializer === n) {
      markContainer(literalName(p.name));
      return;
    }

    if (ts.isJsxExpression(p)) {
      const attr = p.parent;
      if (attr && ts.isJsxAttribute(attr)) {
        const opening = attr.parent.parent;
        const propName = attr.name.getText();
        markContainer(propName);
        const targets = componentTargets(opening);
        if (targets.length) {
          for (const fn of targets) bindProperty(fn.parameters[0], propName, info, p, record);
          return;
        }
        if (record) addReason(info, `${location(p)}: dictionary passed to unresolved component ${opening.tagName.getText()}`);
        return;
      }
      if (attr && ts.isJsxSpreadAttribute(attr)) {
        // Spreading a dictionary onto a component passes individual translations.
        if (record) addReason(info, `${location(p)}: dictionary spread into JSX`);
        return;
      }
    }

    if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.arguments?.includes(n)) {
      const index = p.arguments.indexOf(n);
      const targets = ts.isCallExpression(p) ? callTargets(p) : [];
      if (targets.length && !p.arguments.slice(0, index + 1).some(ts.isSpreadElement)) {
        for (const fn of targets) bindParameter(fn, index, info, p, record);
        return;
      }
      if (record) {
        const kind = isExternalExpression(p.expression) ? "external" : "unresolved";
        addReason(info, `${location(p)}: dictionary passed to ${kind} function ${p.expression.getText()}`);
      }
      return;
    }

    if (ts.isReturnStatement(p)) {
      const fn = enclosingFunction(p);
      if (fn) {
        markReturning(fn);
        return;
      }
    }
    if (ts.isArrowFunction(p) && p.body === n) {
      markReturning(p);
      return;
    }

    if (ts.isExportAssignment(p)) {
      // Exporting a dictionary makes it available to importers. Imported symbols
      // resolve to the original declaration for named exports; default exports
      // are conservatively treated as a full escape.
      if (record) addReason(info, `${location(p)}: dictionary exported by default`);
      return;
    }

    if (record) {
      addReason(
        info,
        `${location(n)}: unsupported dictionary use (${ts.SyntaxKind[p.kind]}) ${p.getText().replace(/\s+/g, " ").slice(0, 120)}`,
      );
    }
  }

  function candidate(n) {
    return (
      ts.isIdentifier(n) ||
      ts.isPropertyAccessExpression(n) ||
      ts.isElementAccessExpression(n) ||
      ts.isCallExpression(n) ||
      ts.isObjectLiteralExpression(n) ||
      ts.isParenthesizedExpression(n) ||
      ts.isAsExpression(n) ||
      ts.isNonNullExpression(n) ||
      ts.isSatisfiesExpression(n) ||
      ts.isTypeAssertionExpression(n) ||
      ts.isConditionalExpression(n) ||
      ts.isBinaryExpression(n)
    );
  }

  function shouldInspect(n) {
    if (!candidate(n)) return false;
    const p = n.parent;
    if (!p) return false;

    // Ignore names that merely label properties.
    if (ts.isPropertyAccessExpression(p) && p.name === n) return false;
    if (
      (ts.isPropertyAssignment(p) ||
        ts.isPropertySignature(p) ||
        ts.isPropertyDeclaration(p) ||
        ts.isMethodDeclaration(p) ||
        ts.isJsxAttribute(p)) &&
      p.name === n
    ) {
      return false;
    }
    if (ts.isBindingElement(p) && p.propertyName === n) return false;
    if (ts.isJsxAttribute(n)) return false;
    if (
      (ts.isJsxOpeningElement(p) ||
        ts.isJsxClosingElement(p) ||
        ts.isJsxSelfClosingElement(p)) &&
      p.tagName === n
    ) {
      return false;
    }

    // A declaration of a container property is not itself a dictionary value.
    if (
      (ts.isPropertySignature(p) || ts.isPropertyDeclaration(p)) &&
      p.name === n
    ) {
      return false;
    }
    return true;
  }

  // Avoid expensive type queries for unrelated identifiers by preselecting
  // symbols whose declarations are relevant. Type queries are still needed for
  // inferred bindings, so cache them per symbol where possible.
  const symbolTypeCache = new Map();

  function fastDictionary(n) {
    if (ts.isIdentifier(n)) {
      const sym = symbolOf(n);
      if (sym && tainted.has(sym)) return true;
      if (!sym) return false;
      if (!symbolTypeCache.has(sym)) {
        let result = false;
        const decls = sym.declarations || [];
        const local = decls.filter((d) => fileSet.has(path.resolve(d.getSourceFile().fileName)));
        if (local.length) {
          const d = local[0];
          if (
            ts.isVariableDeclaration(d) ||
            ts.isParameter(d) ||
            ts.isBindingElement(d)
          ) {
            try {
              result = isDictionaryType(checker.getTypeOfSymbolAtLocation(sym, d));
            } catch {
              result = false;
            }
          }
        }
        symbolTypeCache.set(sym, result);
      }
      return symbolTypeCache.get(sym);
    }
    if (ts.isPropertyAccessExpression(n)) {
      if (containerProps.has(n.name.text)) return true;
      // Most property accesses return strings or primitives. Check only names
      // that have been declared as dictionary-bearing properties.
      return false;
    }
    if (ts.isElementAccessExpression(n)) {
      const name = literalExpression(n.argumentExpression);
      return name !== null && containerProps.has(name);
    }
    return isDictionary(n);
  }

  // Collect declared container properties from types, including inline props.
  for (const sf of sources) {
    const file = path.resolve(sf.fileName);
    if (core.has(file)) continue;
    const visit = (n) => {
      if (
        (ts.isPropertySignature(n) || ts.isPropertyDeclaration(n)) &&
        n.type &&
        annotationMentionsDictionary(n.type)
      ) {
        markContainer(literalName(n.name));
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }

  // Seed destructured bindings based on their inferred types.
  for (const [, list] of runtimeNodes) {
    for (const n of list) {
      if (ts.isBindingElement(n) && ts.isIdentifier(n.name)) {
        const sym = checker.getSymbolAtLocation(n.name);
        if (sym) {
          try {
            if (isDictionaryType(checker.getTypeOfSymbolAtLocation(sym, n))) markSymbol(sym);
          } catch {
            // Ignore unresolved bindings.
          }
        }
      }
    }
  }

  // Props and other objects can carry dictionaries. Follow destructuring of
  // those properties even when the containing object is untyped.
  function trackContainerBindings(n, info, record) {
    if (!ts.isBindingElement(n) || !ts.isObjectBindingPattern(n.parent)) return;
    const prop = n.propertyName || n.name;
    const name = literalName(prop);
    if (name !== null && containerProps.has(name)) {
      bindDictionary(n.name, info, n, record);
    }
  }

  let iterations = 0;
  do {
    changed = false;
    iterations++;
    for (const [file, list] of runtimeNodes) {
      const info = modules.get(file);
      for (const n of list) {
        trackContainerBindings(n, info, false);
        if (shouldInspect(n) && fastDictionary(n)) inspectUse(n, info, false);
      }
    }
    if (iterations > 30) {
      throw new Error("Translation analysis did not converge");
    }
  } while (changed);

  for (const [file, list] of runtimeNodes) {
    const info = modules.get(file);
    for (const n of list) {
      trackContainerBindings(n, info, true);
      if (shouldInspect(n) && fastDictionary(n)) inspectUse(n, info, true);

      // Additional conservative collection: any statically named access matching
      // a translation key is retained, even if the receiver lost its type.
      if (ts.isPropertyAccessExpression(n) && keySet.has(n.name.text)) {
        info.keys.add(n.name.text);
      } else if (ts.isElementAccessExpression(n)) {
        const key = literalExpression(n.argumentExpression);
        if (key !== null && keySet.has(key)) info.keys.add(key);
      } else if (ts.isBindingElement(n) && ts.isObjectBindingPattern(n.parent)) {
        const key = literalName(n.propertyName || n.name);
        if (key !== null && keySet.has(key)) info.keys.add(key);
      }
    }
  }

  function closure(entry) {
    const seen = new Set();
    const queue = [entry];
    while (queue.length) {
      const file = queue.pop();
      if (seen.has(file)) continue;
      seen.add(file);
      if (core.has(file)) continue;
      const info = modules.get(file);
      if (info) for (const dep of info.deps) if (!seen.has(dep)) queue.push(dep);
    }
    return seen;
  }

  function subset(entries) {
    const selected = new Set();
    const reasons = [];
    let all = false;
    for (const entry of entries) {
      for (const file of closure(entry)) {
        if (core.has(file)) continue;
        const info = modules.get(file);
        if (!info) continue;
        for (const k of info.keys) selected.add(k);
        if (info.all) {
          all = true;
          reasons.push(...info.reasons);
        }
      }
    }
    return {
      keys: all ? [...keys] : keys.filter((k) => selected.has(k)),
      all,
      reasons: [...new Set(reasons)],
    };
  }

  function moduleId(file) {
    return rel(file).replace(/\.(tsx?|jsx?|mts|cts|mjs|cjs)$/, "");
  }

  // Discover server-to-client boundaries automatically, plus explicit pick calls.
  const roots = new Map();
  function addRoot(file, extra) {
    const id = moduleId(file);
    if (!roots.has(id)) roots.set(id, new Set([file]));
    if (extra) roots.get(id).add(extra);
    return id;
  }

  function targetFiles(tag) {
    const result = new Set();
    for (const fn of componentTargets({ tagName: tag })) {
      const f = path.resolve(fn.getSourceFile().fileName);
      if (fileSet.has(f)) result.add(f);
    }
    const sym = ts.isPropertyAccessExpression(tag) ? symbolOf(tag.name) : symbolOf(tag);
    for (const d of sym?.declarations || []) {
      const f = path.resolve(d.getSourceFile().fileName);
      if (fileSet.has(f)) result.add(f);
    }
    return [...result];
  }

  function isClientReachableBoundary(file) {
    return directive(program.getSourceFile(file), "use client");
  }

  const boundaries = [];
  for (const [file, list] of runtimeNodes) {
    const sf = modules.get(file).sf;
    const client = directive(sf, "use client");
    for (const n of list) {
      if (ts.isJsxAttribute(n) && n.initializer && ts.isJsxExpression(n.initializer)) {
        const expr = n.initializer.expression;
        if (!expr) continue;
        const explicit =
          ts.isCallExpression(expr) &&
          ts.isIdentifier(expr.expression) &&
          expr.expression.text === "pickMessages";
        if (!explicit && (client || !fastDictionary(expr))) continue;
        const opening = n.parent.parent;
        const targets = targetFiles(opening.tagName);
        if (explicit) {
          const idNode = expr.arguments[1];
          if (!idNode || !ts.isStringLiteralLike(idNode)) {
            throw new Error(`${location(expr)}: pickMessages requires a literal component identifier`);
          }
          const id = idNode.text;
          const declared = files.find((f) => moduleId(f) === id);
          if (!declared) throw new Error(`${location(expr)}: unknown translation component ${id}`);
          addRoot(declared);
          for (const target of targets) addRoot(declared, target);
          if (!targets.length) {
            // Unknown target: preserve all translations.
            modules.get(declared).all = true;
            modules.get(declared).reasons.push(`${location(expr)}: unresolved target component`);
          }
          boundaries.push({ file, id, targets, explicit: true });
        } else {
          for (const target of targets) {
            if (isClientReachableBoundary(target) || targets.length) {
              const id = addRoot(target);
              for (const other of targets) addRoot(target, other);
              boundaries.push({ file, id, targets, explicit: false });
            }
          }
        }
      }
    }
  }

  // Validate explicit calls that are not directly attached to a JSX attribute.
  for (const [, list] of runtimeNodes) {
    for (const n of list) {
      if (
        ts.isCallExpression(n) &&
        ts.isIdentifier(n.expression) &&
        n.expression.text === "pickMessages"
      ) {
        const p = n.parent;
        const direct =
          ts.isJsxExpression(p) &&
          ts.isJsxAttribute(p.parent);
        const idNode = n.arguments[1];
        if (!idNode || !ts.isStringLiteralLike(idNode)) {
          throw new Error(`${location(n)}: pickMessages requires a literal component identifier`);
        }
        const declared = files.find((f) => moduleId(f) === idNode.text);
        if (!declared) throw new Error(`${location(n)}: unknown translation component ${idNode.text}`);
        addRoot(declared);
        if (!direct) {
          // The resulting subset may flow elsewhere; retain the full dictionary.
          addReason(modules.get(declared), `${location(n)}: indirect use of pickMessages`);
        }
      }
    }
  }

  const results = new Map();
  for (const [id, entries] of [...roots.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    results.set(id, subset([...entries]));
  }

  const clientResults = CLIENT_DICTIONARIES.map((entry) => {
    const file = abs(entry.component);
    if (!fileSet.has(file)) return null;
    return { ...entry, ...subset([file]) };
  }).filter(Boolean);

  // Detect runtime imports of the complete dictionaries from client entry points.
  const clientLeaks = [];
  for (const [file, info] of modules) {
    if (!directive(info.sf, "use client")) continue;
    const seen = new Set([file]);
    const queue = [[file]];
    while (queue.length) {
      const chain = queue.shift();
      const current = chain[chain.length - 1];
      if ([faPath, enPath, indexPath].includes(current)) {
        clientLeaks.push(chain.map(rel).join(" -> "));
        continue;
      }
      const currentInfo = modules.get(current);
      if (!currentInfo) continue;
      if (current !== file && directive(currentInfo.sf, "use server")) continue;
      for (const dep of currentInfo.deps) {
        if (!seen.has(dep)) {
          seen.add(dep);
          queue.push([...chain, dep]);
        }
      }
    }
  }

  return {
    root,
    keys,
    dictionaries,
    results,
    clientResults,
    boundaries,
    clientLeaks,
    modules,
    iterations,
  };
}

function render(analysis) {
  const outputs = new Map();
  const lines = [
    "// This file is generated by scripts/generate-i18n.cjs. Do not edit.",
    'import type { Messages } from "../index";',
    "",
    "export const clientMessageKeys: Record<string, readonly (keyof Messages)[]> = {",
  ];
  for (const [id, result] of analysis.results) {
    lines.push(`  ${JSON.stringify(id)}: [`);
    for (let i = 0; i < result.keys.length; i += 6) {
      lines.push(
        "    " +
          result.keys
            .slice(i, i + 6)
            .map((k) => JSON.stringify(k))
            .join(", ") +
          ",",
      );
    }
    lines.push("  ],");
  }
  lines.push("};", "");
  outputs.set(`${GENERATED}/client-message-keys.ts`, lines.join("\n"));

  for (const entry of analysis.clientResults) {
    const dict = analysis.dictionaries[entry.locale];
    const out = [
      "// This file is generated by scripts/generate-i18n.cjs. Do not edit.",
      'import type { Messages } from "../index";',
      "",
      `export const ${entry.exportName ?? "messages"} = {`,
    ];
    for (const key of entry.keys) {
      const value = dict.has(key) ? dict.get(key) : analysis.dictionaries.fa.get(key);
      out.push(`  ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
    }
    out.push("} as Messages;", "");
    outputs.set(entry.output, out.join("\n"));
  }
  return outputs;
}

function generate({ root = DEFAULT_ROOT, check = false, quiet = false } = {}) {
  const analysis = analyze(root);
  const outputs = render(analysis);
  const stale = [];
  for (const [file, content] of outputs) {
    const full = path.join(root, file);
    const previous = fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
    if (previous === content) continue;
    stale.push(file);
    if (!check) {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
    }
  }
  if (analysis.clientLeaks.length) {
    throw new Error(
      "Client components import complete translation dictionaries:\n" +
        analysis.clientLeaks.join("\n") +
        "\nUse a generated client dictionary or pass translations from a server component.",
    );
  }
  if (check && stale.length) {
    throw new Error(
      `Generated translations are out of date: ${stale.join(", ")}. Run pnpm i18n:generate.`,
    );
  }
  if (!quiet && stale.length) {
    console.log(`[i18n] Updated ${stale.join(", ")}`);
  }
  return analysis;
}

function watch(root = DEFAULT_ROOT) {
  const stateKey = Symbol.for("mokuroku.i18n.watcher");
  if (globalThis[stateKey]) return;
  const { spawn } = require("child_process");
  let timer = null;
  let running = false;
  let pending = false;

  function run() {
    if (running) {
      pending = true;
      return;
    }
    running = true;
    const child = spawn(process.execPath, [__filename], {
      cwd: root,
      stdio: ["ignore", "inherit", "inherit"],
      windowsHide: true,
    });
    const done = () => {
      running = false;
      if (pending) {
        pending = false;
        run();
      }
    };
    child.on("error", (error) => {
      console.error("[i18n]", error.message);
      done();
    });
    child.on("exit", done);
  }

  const watcher = fs.watch(path.join(root, "src"), { recursive: true }, (_event, filename) => {
    if (filename) {
      const name = toPosix(String(filename));
      if (name.startsWith("lib/i18n/generated/")) return;
      if (path.extname(name) && !/\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/.test(name)) return;
    }
    clearTimeout(timer);
    timer = setTimeout(run, 300);
  });
  watcher.unref();
  globalThis[stateKey] = watcher;
}

module.exports = { analyze, generate, render, watch };

if (require.main === module) {
  try {
    const analysis = generate({ check: process.argv.includes("--check") });
    if (process.argv.includes("--report")) {
      const report = (id, result, locale = "fa") => {
        const dict = analysis.dictionaries[locale];
        const full = Object.fromEntries(dict);
        const selected = Object.fromEntries(result.keys.map((k) => [k, dict.get(k)]));
        console.log(
          `${id}: ${result.keys.length}/${dict.size} keys, ${Buffer.byteLength(JSON.stringify(selected))}/${Buffer.byteLength(JSON.stringify(full))} bytes`,
        );
        for (const reason of result.reasons) console.log(`  fallback: ${reason}`);
      };
      for (const [id, result] of analysis.results) report(id, result);
      for (const result of analysis.clientResults) report(`${result.output} (browser)`, result, result.locale);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
