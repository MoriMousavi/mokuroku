/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { analyze, generate } = require("./generate-i18n.cjs");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "mokuroku-i18n-"));
const dictionary = {
  direct: "direct",
  helper: "helper",
  lazy: "lazy",
  reexported: "reexported",
  copied: "copied",
  destructured: "destructured",
  nested: "nested",
  choiceA: "a",
  choiceB: "b",
  prefixOne: "one",
  prefixTwo: "two",
  unused: "unused",
};
for (let i = 0; i < 25; i++) dictionary[`extra${i}`] = `extra ${i}`;

function write(file, content) {
  const full = path.join(root, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function page(name, component) {
  write(
    `src/app/${name}/page.tsx`,
    `import { t } from "@/lib/i18n";
import { pickMessages } from "@/lib/i18n/pick";
import { Component } from "@/components/${component}";
export default function Page() {
  const messages = t("fa");
  return <Component messages={pickMessages(messages, "src/components/${component}")} />;
}`,
  );
}

try {
  write(
    "tsconfig.json",
    JSON.stringify({
      compilerOptions: {
        target: "ES2017",
        module: "esnext",
        moduleResolution: "bundler",
        jsx: "react-jsx",
        strict: true,
        paths: { "@/*": ["./src/*"] },
        baseUrl: ".",
        noLib: true,
      },
      include: ["src"],
    }),
  );
  write("src/lib/i18n/fa.ts", `export const fa = ${JSON.stringify(dictionary)} as const;`);
  write("src/lib/i18n/en.ts", `export const en = ${JSON.stringify(dictionary)} as const;`);
  write(
    "src/lib/i18n/index.ts",
    `import { fa } from "./fa";
export type Messages = typeof fa;
export function t(locale: string): Messages { return fa; }`,
  );
  write(
    "src/lib/i18n/pick.ts",
    `import type { Messages } from "./index";
export function pickMessages(m: Messages, id: string): Messages { return m; }`,
  );

  write(
    "src/components/helper.ts",
    `export function helper(dict: any) { return dict.helper; }`,
  );
  write(
    "src/components/lazy.tsx",
    `import type { Messages } from "@/lib/i18n";
export function Lazy({ messages }: { messages: Messages }) {
  const copy = { ...messages };
  const { destructured } = copy;
  return <div>{copy.lazy}{copy.copied}{destructured}</div>;
}`,
  );
  write("src/components/barrel.ts", `export * from "./reexported";`);
  write(
    "src/components/reexported.ts",
    `import type { Messages } from "@/lib/i18n";
export function read(m: Messages) { return m["reexported"]; }`,
  );
  write(
    "src/components/main.tsx",
    `"use client";
import type { Messages } from "@/lib/i18n";
import { helper } from "./helper";
import { read } from "./barrel";
export function Component({ messages }: { messages: Messages }) {
  const load = () => import("./lazy");
  const choice = true ? "choiceA" : "choiceB";
  const nested = { payload: messages };
  const { payload } = nested;
  return <div>
    {messages.direct}{helper(messages)}{read(messages)}
    {messages[choice as "choiceA" | "choiceB"]}
    {payload.nested}
    {String(load)}
  </div>;
}`,
  );
  page("main", "main");

  write(
    "src/components/template.tsx",
    `"use client";
import type { Messages } from "@/lib/i18n";
export function Component({ messages, suffix }: { messages: Messages; suffix: string }) {
  return <div>{messages[\`prefix\${suffix}\` as \`prefix\${string}\`]}</div>;
}`,
  );
  page("template", "template");

  const dynamicCases = {
    dynamic: `return <div>{(messages as any)[key]}</div>;`,
    enumeration: `return <div>{JSON.stringify(messages)}</div>;`,
    spread: `return <div {...messages} />;`,
    array: `const all = [messages]; return <div>{all[0][key as keyof Messages]}</div>;`,
  };
  for (const [name, body] of Object.entries(dynamicCases)) {
    write(
      `src/components/${name}.tsx`,
      `"use client";
import type { Messages } from "@/lib/i18n";
export function Component({ messages, keyName: key }: { messages: Messages; keyName: string }) {
  ${body}
}`,
    );
    page(name, name);
  }

  let result = analyze(root);
  const main = result.results.get("src/components/main");
  assert(main, "main component should be analyzed");
  for (const key of [
    "direct",
    "helper",
    "lazy",
    "reexported",
    "copied",
    "destructured",
    "nested",
    "choiceA",
    "choiceB",
  ]) {
    assert(main.keys.includes(key), `main component must include ${key}`);
  }
  assert(!main.keys.includes("unused"), "unrelated keys should be omitted");
  assert.deepStrictEqual(main.reasons, []);

  const template = result.results.get("src/components/template");
  assert(template.keys.includes("prefixOne") && template.keys.includes("prefixTwo"));
  assert(!template.keys.includes("unused"));

  for (const name of Object.keys(dynamicCases)) {
    const subset = result.results.get(`src/components/${name}`);
    assert.strictEqual(
      subset.keys.length,
      Object.keys(dictionary).length,
      `${name} should conservatively include every key`,
    );
  }

  generate({ root, quiet: true });
  generate({ root, check: true, quiet: true });

  // A newly added translation must make the generated files stale and then be
  // included after regeneration.
  fs.appendFileSync(
    path.join(root, "src/components/helper.ts"),
    `\nexport function added(dict: any) { return dict.unused; }\n`,
  );
  assert.throws(() => generate({ root, check: true, quiet: true }), /out of date/);
  result = generate({ root, quiet: true });
  assert(result.results.get("src/components/main").keys.includes("unused"));

  fs.appendFileSync(
    path.join(root, "src/components/helper.ts"),
    `\nimport { t } from "@/lib/i18n";\nexport const full = t("fa").direct;\n`,
  );
  assert.throws(() => generate({ root, quiet: true }), /complete translation dictionaries/);

  console.log("Translation analysis tests passed.");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
