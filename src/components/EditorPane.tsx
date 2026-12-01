import { memo, useEffect, useState } from 'react'
import Editor, { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import { registerArduino } from '../lib/arduinoLanguage'

type WorkerCtor = new () => Worker

;(self as unknown as { MonacoEnvironment?: unknown }).MonacoEnvironment = {
  getWorker: () => new (editorWorker as unknown as WorkerCtor)(),
}

registerArduino(monaco)

monaco.editor.defineTheme('breadboard', {
  base: 'vs',
  inherit: true,
  rules: [
    { token: '', foreground: '35322e' },
    { token: 'comment', foreground: 'a89f8f', fontStyle: 'italic' },
    { token: 'keyword', foreground: '8a4fb8' },
    { token: 'keyword.directive', foreground: '7a6a3a', fontStyle: 'bold' },
    { token: 'type', foreground: '0f7d8c' },
    { token: 'type.identifier', foreground: '0f7d8c' },
    { token: 'constant', foreground: 'a4691a' },
    { token: 'predefined', foreground: '27679f' },
    { token: 'identifier', foreground: '3b3730' },
    { token: 'number', foreground: 'b0602c' },
    { token: 'number.float', foreground: 'b0602c' },
    { token: 'number.hex', foreground: 'b0602c' },
    { token: 'string', foreground: '3f7d4d' },
    { token: 'string.quote', foreground: '3f7d4d' },
    { token: 'string.escape', foreground: '9a6a1f' },
    { token: 'operator', foreground: '6b655b' },
    { token: 'delimiter', foreground: '8c857a' },
    { token: 'bracket', foreground: '8c857a' },
  ],
  colors: {
    'editor.background': '#fbfaf6',
    'editor.foreground': '#35322e',
    'editorLineNumber.foreground': '#cdc6b8',
    'editorLineNumber.activeForeground': '#8a8274',
    'editor.lineHighlightBackground': '#f5f2ea',
    'editor.selectionBackground': '#d7e7e1',
    'editor.inactiveSelectionBackground': '#e9efe9',
    'editorCursor.foreground': '#2f8f83',
    'editorIndentGuide.background1': '#eee9df',
    'editorIndentGuide.activeBackground1': '#ddd6c8',
    'editorGutter.background': '#fbfaf6',
    'editorWhitespace.foreground': '#e4ded2',
    'editorBracketMatch.background': '#e3efe9',
    'editorBracketMatch.border': '#a9cdc2',
    'editorWidget.background': '#fffdf9',
    'editorWidget.border': '#e5dfd2',
    'editorWidget.foreground': '#35322e',
    'editorWidget.shadow': '#00000024',
    // The suggestion list needs its own ink: without these it inherits the
    // base theme's white, which is invisible on this pale background.
    'editorSuggestWidget.background': '#fffdf9',
    'editorSuggestWidget.border': '#d9d2c2',
    'editorSuggestWidget.foreground': '#33302b',
    'editorSuggestWidget.selectedBackground': '#e2efe9',
    'editorSuggestWidget.selectedForeground': '#1c4a44',
    'editorSuggestWidget.selectedIconForeground': '#2f8f83',
    'editorSuggestWidget.highlightForeground': '#0e6f7a',
    'editorSuggestWidget.focusHighlightForeground': '#08545d',
    'editorSuggestWidgetStatus.foreground': '#8a8274',
    'editorHoverWidget.background': '#fffdf9',
    'editorHoverWidget.border': '#e5dfd2',
    'scrollbarSlider.background': '#d8d2c550',
    'scrollbarSlider.hoverBackground': '#c9c2b470',
    'editorOverviewRuler.border': '#00000000',
  },
})

loader.config({ monaco })

type Props = {
  value: string
  onChange: (value: string) => void
  problem: { line: number; message: string; source: string } | null
}

// One stable object: a fresh literal on every render makes Monaco re-apply
// every option, which is what turns a chatter of state updates into a laggy
// editor.
const OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  fontSize: 13.5,
  lineHeight: 23,
  fontFamily: "'JetBrains Mono', 'SFMono-Regular', 'Cascadia Code', Consolas, 'Liberation Mono', monospace",
  fontLigatures: true,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  renderLineHighlight: 'line',
  padding: { top: 16, bottom: 16 },
  smoothScrolling: true,
  cursorBlinking: 'smooth',
  cursorSmoothCaretAnimation: 'on',
  tabSize: 2,
  automaticLayout: true,
  wordWrap: 'on',
  overviewRulerLanes: 0,
  hideCursorInOverviewRuler: true,
  scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
  guides: { indentation: false },
  contextmenu: false,
  lineNumbersMinChars: 3,
  glyphMargin: false,
  folding: false,
  quickSuggestions: { other: true, comments: false, strings: false },
  suggestOnTriggerCharacters: true,
  tabCompletion: 'on',
}

/**
 * Memoised: a running sketch updates the console and the pins many times a
 * second, and none of that changes anything the editor draws.
 */
export const EditorPane = memo(function EditorPane({ value, onChange, problem }: Props) {
  // The model only exists once Monaco has mounted, so it is state rather than a
  // ref: the marker effect has to run again when it appears.
  const [model, setModel] = useState<monaco.editor.ITextModel | null>(null)

  // Underline the failing line, but only while the text still matches the text
  // the failure came from: editing the sketch clears the mark.
  useEffect(() => {
    if (!model) return

    if (!problem || problem.source !== value) {
      monaco.editor.setModelMarkers(model, 'arduino', [])
      return
    }

    const line = Math.min(Math.max(1, problem.line), model.getLineCount())
    monaco.editor.setModelMarkers(model, 'arduino', [
      {
        severity: monaco.MarkerSeverity.Error,
        message: problem.message,
        startLineNumber: line,
        startColumn: 1,
        endLineNumber: line,
        endColumn: model.getLineMaxColumn(line),
      },
    ])
  }, [model, problem, value])

  return (
    <div className="editor-shell">
      <div className="editor-host">
        <Editor
          height="100%"
          language="arduino"
          theme="breadboard"
          value={value}
          onChange={(next) => onChange(next ?? '')}
          onMount={(editor) => {
            const next = editor.getModel()
            if (!next) return
            setModel(next)
            if (problem) editor.revealLineInCenterIfOutsideViewport(problem.line)
          }}
          loading={<span className="editor-loading">Loading editor…</span>}
          options={OPTIONS}
        />
      </div>
    </div>
  )
})
