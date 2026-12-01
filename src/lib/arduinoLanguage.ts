import type * as Monaco from 'monaco-editor'

type Api = {
  label: string
  insert: string
  doc: string
  kind?: 'function' | 'constant' | 'keyword'
}

const API: Api[] = [
  { label: 'pinMode', insert: 'pinMode($0)', doc: 'Configure a pin as INPUT, OUTPUT or INPUT_PULLUP.' },
  { label: 'digitalWrite', insert: 'digitalWrite($0)', doc: 'Drive a digital pin HIGH or LOW.' },
  { label: 'digitalRead', insert: 'digitalRead($0)', doc: 'Read a digital pin (HIGH or LOW).' },
  { label: 'analogWrite', insert: 'analogWrite($0)', doc: 'PWM output, 0–255, on pins 3, 5, 6, 9, 10 and 11.' },
  { label: 'analogRead', insert: 'analogRead($0)', doc: 'Read an analog pin, 0–1023.' },
  { label: 'delay', insert: 'delay($0)', doc: 'Pause the sketch for a number of milliseconds.' },
  { label: 'delayMicroseconds', insert: 'delayMicroseconds($0)', doc: 'Pause for microseconds.' },
  { label: 'millis', insert: 'millis()', doc: 'Milliseconds since the sketch started.' },
  { label: 'micros', insert: 'micros()', doc: 'Microseconds since the sketch started.' },
  { label: 'map', insert: 'map($0)', doc: 'Rescale a number from one range to another.' },
  { label: 'constrain', insert: 'constrain($0)', doc: 'Clamp a number between two limits.' },
  { label: 'random', insert: 'random($0)', doc: 'A random integer in a range.' },
  { label: 'randomSeed', insert: 'randomSeed($0)', doc: 'Seed the random number generator.' },
  { label: 'tone', insert: 'tone($0)', doc: 'Play a square wave on a pin.' },
  { label: 'noTone', insert: 'noTone($0)', doc: 'Stop the tone on a pin.' },
  { label: 'Serial.begin', insert: 'Serial.begin($0)', doc: 'Open the serial port at a baud rate.' },
  { label: 'Serial.print', insert: 'Serial.print($0)', doc: 'Print a value with no line break.' },
  { label: 'Serial.println', insert: 'Serial.println($0)', doc: 'Print a value and a line break.' },
  { label: 'Serial.available', insert: 'Serial.available()', doc: 'Bytes waiting to be read.' },
  { label: 'Serial.read', insert: 'Serial.read()', doc: 'Read the next incoming byte.' },
  { label: 'HIGH', insert: 'HIGH', doc: 'Digital high: 5 V, logic 1.', kind: 'constant' },
  { label: 'LOW', insert: 'LOW', doc: 'Digital low: 0 V, logic 0.', kind: 'constant' },
  { label: 'INPUT', insert: 'INPUT', doc: 'Pin mode: high impedance input.', kind: 'constant' },
  { label: 'OUTPUT', insert: 'OUTPUT', doc: 'Pin mode: driven output.', kind: 'constant' },
  { label: 'INPUT_PULLUP', insert: 'INPUT_PULLUP', doc: 'Input with the internal pull-up resistor on.', kind: 'constant' },
  { label: 'LED_BUILTIN', insert: 'LED_BUILTIN', doc: 'Pin 13, the built-in LED.', kind: 'constant' },
  { label: 'const', insert: 'const $0', doc: 'A value that never changes.', kind: 'keyword' },
  { label: 'if', insert: 'if ($0)', doc: 'Run a block when a condition is true.', kind: 'keyword' },
  { label: 'else', insert: 'else {\n\t$0\n}', doc: 'Run a block when the if condition was false.', kind: 'keyword' },
  { label: 'for', insert: 'for ($0)', doc: 'Repeat a block with a counter.', kind: 'keyword' },
  { label: 'while', insert: 'while ($0)', doc: 'Repeat while a condition stays true.', kind: 'keyword' },
  { label: 'setup', insert: 'void setup() {\n\t$0\n}', doc: 'Runs once when the board starts.', kind: 'keyword' },
  { label: 'loop', insert: 'void loop() {\n\t$0\n}', doc: 'Runs over and over after setup().', kind: 'keyword' },
]

/**
 * A completion provider cannot be unregistered by language, only by disposing
 * the handle it returned. Monaco keeps the registrations of every module
 * instance that ever ran, so a hot reload must replace the previous one rather
 * than add to it. The handles live on globalThis to survive those reloads.
 */
const registry = globalThis as typeof globalThis & {
  __arduinoProviders?: Monaco.IDisposable[]
}

export function registerArduino(monaco: typeof Monaco) {
  for (const provider of registry.__arduinoProviders ?? []) provider.dispose()

  if (!monaco.languages.getLanguages().some((l) => l.id === 'arduino')) {
    monaco.languages.register({
      id: 'arduino',
      extensions: ['.ino', '.pde'],
      aliases: ['Arduino', 'arduino'],
    })
  }

  monaco.languages.setLanguageConfiguration('arduino', {
    comments: { lineComment: '//', blockComment: ['/*', '*/'] },
    brackets: [
      ['{', '}'],
      ['[', ']'],
      ['(', ')'],
    ],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
    surroundingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
    ],
    indentationRules: {
      increaseIndentPattern: /^.*\{[^}"']*$/,
      decreaseIndentPattern: /^\s*\}/,
    },
  })

  const monarch: Monaco.languages.IMonarchLanguage = {
    defaultToken: '',
    tokenPostfix: '.arduino',
    keywords: [
      'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break',
      'continue', 'return', 'goto', 'sizeof', 'struct', 'union', 'enum', 'typedef',
      'class', 'public', 'private', 'protected', 'new', 'delete', 'namespace', 'using',
      'template', 'operator', 'try', 'catch', 'throw', 'volatile', 'static', 'const', 'extern',
    ],
    typeKeywords: [
      'void', 'int', 'long', 'short', 'char', 'float', 'double', 'bool', 'boolean',
      'byte', 'word', 'String', 'unsigned', 'signed', 'size_t', 'auto',
      'uint8_t', 'int8_t', 'uint16_t', 'int16_t', 'uint32_t', 'int32_t',
    ],
    constants: ['HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'true', 'false', 'NULL', 'PI'],
    builtins: [
      'pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'analogRead',
      'delay', 'delayMicroseconds', 'millis', 'micros', 'map', 'constrain',
      'random', 'randomSeed', 'tone', 'noTone', 'attachInterrupt', 'detachInterrupt',
      'interrupts', 'noInterrupts', 'Serial', 'setup', 'loop',
    ],
    operators: ['=', '>', '<', '!', '~', '?', ':', '==', '<=', '>=', '!=', '&&', '||', '++', '--', '+', '-', '*', '/', '&', '|', '^', '%', '<<', '>>', '>>>'],
    symbols: /[=><!~?:&|+\-*\/\^%]+/,
    tokenizer: {
      root: [
        [/\/\/.*$/, 'comment'],
        [/\/\*/, { token: 'comment', next: '@comment' }],
        [/#\s*[a-zA-Z_]\w*/, 'keyword.directive'],
        [/[A-Za-z_]\w*/, {
          cases: {
            '@typeKeywords': 'type',
            '@keywords': 'keyword',
            '@constants': 'constant',
            '@builtins': 'predefined',
            '@default': 'identifier',
          },
        }],
        [/\d*\.\d+([eE][-+]?\d+)?[fF]?/, 'number.float'],
        [/0[xX][0-9a-fA-F]+/, 'number.hex'],
        [/\d+/, 'number'],
        [/"([^"\\]|\\.)*$/, 'string.invalid'],
        [/"/, { token: 'string.quote', next: '@string' }],
        [/'[^\\']'/, 'string'],
        [/'/, 'string.invalid'],
        [/[{}()\[\]]/, '@brackets'],
        [/@symbols/, { cases: { '@operators': 'operator', '@default': 'delimiter' } }],
        [/[;,.]/, 'delimiter'],
      ],
      comment: [
        [/[^/*]+/, 'comment'],
        [/\*\//, 'comment', '@pop'],
        [/[/*]/, 'comment'],
      ],
      string: [
        [/[^\\"]+/, 'string'],
        [/\\./, 'string.escape.invalid'],
        [/"/, { token: 'string.quote', next: '@pop' }],
      ],
    },
  }

  monaco.languages.setMonarchTokensProvider('arduino', monarch)

  registry.__arduinoProviders = [
    monaco.languages.registerCompletionItemProvider('arduino', {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position)
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        }
        return {
          suggestions: API.map((item) => ({
            label: item.label,
            kind:
              item.kind === 'constant'
                ? monaco.languages.CompletionItemKind.Constant
                : item.kind === 'keyword'
                  ? monaco.languages.CompletionItemKind.Keyword
                  : monaco.languages.CompletionItemKind.Function,
            insertText: item.insert,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            documentation: { value: item.doc },
            detail: 'Arduino',
            range,
          })),
        }
      },
    }),
  ]

  // Registrations cannot be undone, so a hot update of this file reloads the
  // page instead of layering another copy onto the widget.
  if (import.meta.hot) import.meta.hot.accept(() => import.meta.hot!.invalidate())
}
