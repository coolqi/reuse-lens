import { useState, useRef } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  ReplaceAmount,
  AppendAmount,
  EntityPicker,
  SoloPicker,
} from "../examples/custom-library";
import "./app.css";
type Entry = {
  props: { name: string; type: string; required: boolean }[];
  source: string;
  line: number;
  importPath: string;
  excerpt: string;
};
declare const __DATA__: Record<string, Entry>;
const repo = "https://github.com/coolqi/reuse-lens";
const names = ["Ada", "Lin", "Alex", "Morgan", "Taylor"];
const choices = ["ReplaceAmount", "AppendAmount", "EntityPicker", "SoloPicker"];
const shapes = {
  keypad:
    "M5 2h14v20H5z M8 6h8M9 10h.1M12 10h.1M15 10h.1M9 14h.1M12 14h.1M15 14h.1M9 18h.1M12 18h3",
  people:
    "M15 21v-3a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v3 M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3 3 0 0 1 0 6M18 14q4 1 4 6",
  reset: "M3 4v6h6M4 9a9 9 0 1 1 1 9",
  code: "M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16",
  copy: "M9 8h12v13H9zM15 4V2H3v13h2",
  link: "M6 18L18 6M7 6h11v11",
  back: "M9 5h13v14H9l-7-7zM12 9l6 6m0-6-6 6",
};
function Icon({ id }: { id: keyof typeof shapes }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      <path d={shapes[id]} />
    </svg>
  );
}
function App() {
  const [en, language] = useState(location.hash === "#en");
  document.documentElement.lang = en ? "en" : "zh-CN";
  const t = (zh: string, eng: string) => (en ? eng : zh);
  const [mode, choose] = useState(0),
    [rev, reset] = useState(0),
    [tab, setTab] = useState(0);
  const [initial, setInitial] = useState("100"),
    [chosen, pick] = useState<string[]>([]),
    [keys, setKeys] = useState(""),
    [copied, copy] = useState("");
  const pads = useRef<HTMLDivElement>(null);
  const amount = mode < 2,
    name = choices[mode],
    api = __DATA__[name];
  const labels = [
    t("首次覆盖", "Replace first"),
    t("末尾追加", "Append digits"),
    t("搜索多选", "Search & retain"),
    t("单选", "Single choice"),
  ];
  const goals = [
    t(
      "首次按键替换原值，之后追加数字。",
      "The first digit replaces the initial value.",
    ),
    t(
      "保留原值，每次输入都在末尾追加。",
      "Each digit appends to the initial value.",
    ),
    t(
      "筛选只改变候选列表，已选客户仍然保留。",
      "Filtering leaves previous selections intact.",
    ),
    t(
      "每次只能选择一位客户，切换后替换原选择。",
      "Choosing another customer replaces the previous one.",
    ),
  ];
  const clear = () => {
    reset((n) => n + 1);
    pick([]);
    setKeys("");
  };
  const src = repo + "/blob/main/" + api.source + "#L" + api.line;
  const snippet =
    "import { " +
    name +
    ' } from "' +
    api.importPath +
    '";\n\n' +
    (amount
      ? "<" + name + ' initial="' + (initial || "0") + '" />'
      : mode === 2
        ? 'const [chosen, setChosen] = useState<string[]>([]);\n<EntityPicker matches={["Ada", "Lin"]} chosen={chosen} onPick={setChosen} />'
        : '<SoloPicker items={["Ada", "Lin"]} />');
  const content = [
    snippet,
    api.props
      .map((p) => p.name + (p.required ? "" : "?") + ": " + p.type)
      .join("\n"),
    api.excerpt,
  ][tab];
  function press(k: string) {
    if (keys.length >= 9) return;
    pads.current?.querySelectorAll("button").forEach((btn) => {
      if (btn.textContent === k) btn.click();
    });
    setKeys((prev) => prev + k);
  }
  return (
    <>
      <header>
        <nav>
          <strong>
            <svg
              width="32"
              height="32"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden
            >
              <circle
                cx="13"
                cy="13"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                d="m21 21 8 8"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path d="m8 13 4 4 6-8" stroke="currentColor" strokeWidth="2.6" />
            </svg>
            Reuse Lens
          </strong>
          <span>{t("组件体验台", "Playground")}</span>
          <button
            onClick={() => {
              language(!en);
              document.documentElement.lang = en ? "zh-CN" : "en";
              location.hash = en ? "zh" : "en";
            }}
          >
            {en ? "中文" : "English"}
          </button>
          <a href={repo}>
            GitHub <Icon id="link" />
          </a>
        </nav>
      </header>
      <main>
        <div className="switch">
          {[
            t("金额输入", "Amount input"),
            t("客户选择", "Customer picker"),
          ].map((label, i) => (
            <button
              key={i}
              aria-pressed={amount === (i === 0)}
              onClick={() => {
                choose(i * 2);
                clear();
              }}
            >
              <Icon id={i ? "people" : "keypad"} />
              {label}
            </button>
          ))}
        </div>
        <article>
          <section>
            <div className="row">
              <h1>
                {amount
                  ? t("输入对比", "Compare inputs")
                  : t("选择对比", "Compare pickers")}
              </h1>
              <button className="reset" onClick={clear}>
                <Icon id="reset" />
                {t("重置", "Reset")}
              </button>
            </div>
            <p>
              {amount
                ? t(
                    "按下数字键，同时观察两种输入方式。",
                    "Press a digit to try both controls at once.",
                  )
                : t(
                    "试着选中 Ada，再搜索 Lin，比较两边的结果。",
                    "Choose Ada, then search for Lin and compare the results.",
                  )}
            </p>
            {amount && (
              <label>
                {t("初始值", "Initial value")}
                <input
                  inputMode="numeric"
                  maxLength={8}
                  value={initial}
                  onChange={(e) => {
                    setInitial(e.target.value.replace(/\D/g, ""));
                    clear();
                  }}
                />
              </label>
            )}
            <div
              className={"compare " + (amount ? "digits" : "customers")}
              key={rev}
              ref={pads}
              aria-live="polite"
            >
              {(amount ? [0, 1] : [2, 3]).map((i) => (
                <div key={i} className={mode === i ? "active" : ""}>
                  <div className="caption">
                    {labels[i]}
                    {mode === i && <span>✓</span>}
                  </div>
                  {i === 0 ? (
                    <ReplaceAmount initial={initial || "0"} />
                  ) : i === 1 ? (
                    <AppendAmount initial={initial || "0"} />
                  ) : i === 2 ? (
                    <>
                      <EntityPicker
                        matches={names}
                        chosen={chosen}
                        onPick={pick}
                      />
                      <p>
                        {t("已选", "Selected")}: {chosen.join(", ") || "—"}
                      </p>
                    </>
                  ) : (
                    <SoloPicker items={names} />
                  )}
                </div>
              ))}
            </div>
            {amount && (
              <>
                <div className="keys">
                  {"123456789".split("").map((k) => (
                    <button
                      key={k}
                      disabled={keys.length >= 9}
                      onClick={() => press(k)}
                    >
                      {k}
                    </button>
                  ))}
                  <button onClick={clear}>{t("清除", "Clear")}</button>
                  <button
                    disabled={keys.length >= 9}
                    onClick={() => press("0")}
                  >
                    0
                  </button>
                  <button
                    className="try"
                    onClick={() => {
                      flushSync(clear);
                      pads.current
                        ?.querySelectorAll("button")
                        .forEach((btn) => {
                          if (btn.textContent === "5") {
                            btn.click();
                            btn.click();
                          }
                        });
                      setKeys("55");
                    }}
                  >
                    {t("连按两次 5", "Try 5 twice")}
                  </button>
                </div>
                <div className="trace">
                  {t("按键记录", "Keystrokes")}{" "}
                  <strong>{keys.split("").join("  →  ") || "—"}</strong>
                </div>
              </>
            )}
          </section>
          <aside>
            <h2>{t("你需要哪种行为？", "Which behavior do you need?")}</h2>
            <div className="options">
              {(amount ? [0, 1] : [2, 3]).map((i) => (
                <button
                  key={i}
                  aria-pressed={mode === i}
                  onClick={() => choose(i)}
                >
                  <i />
                  <div>
                    <b>{labels[i]}</b>
                    <p>{goals[i]}</p>
                  </div>
                </button>
              ))}
            </div>
            <div className="recommend">
              <small>{t("推荐复用", "Recommended component")}</small>
              <h3>{name}</h3>
              <a href={src}>
                {api.source.split("/").pop()}:{api.line} <Icon id="link" />
              </a>
            </div>
            <a href={repo + "/blob/main/test/examples.test.ts"}>
              {t("查看行为测试", "View interaction tests")} <Icon id="link" />
            </a>
          </aside>
        </article>
        <div className="details">
          <div className="tabs">
            <Icon id="code" />
            {[t("用法", "Usage"), "Props", t("源码", "Source")].map(
              (label, i) => (
                <button
                  key={i}
                  aria-pressed={tab === i}
                  onClick={() => setTab(i)}
                >
                  {label}
                </button>
              ),
            )}
            <button
              className="copy"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(content);
                  copy(content);
                  setTimeout(() => copy(""), 1600);
                } catch {
                  window.prompt(t("复制代码", "Copy code"), content);
                }
              }}
            >
              <Icon id="copy" />
              {copied === content ? t("已复制", "Copied") : t("复制", "Copy")}
            </button>
          </div>
          <pre>{content}</pre>
        </div>
        <footer>
          {t(
            "预设场景，组件 API 由 Reuse Lens 在构建时提取。无需登录，不调用 AI。",
            "Preset scenarios with APIs extracted at build time. No account or AI calls.",
          )}{" "}
          <a href={repo + "#connect-a-coding-agent"}>
            {t("接入自己的项目", "Connect your project")} ↗
          </a>
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
