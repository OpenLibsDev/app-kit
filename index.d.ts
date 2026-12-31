// Type definitions for @openlibsdev/app-kit 1.1.0: App-Kit, the frame of the OpenLibs apps (src/app-kit/app-kit.js).
// The pieces in src/shared/ have no types of their own: import them as plain ES modules.

/** The running app: App-Kit's object, the same in every OpenLibs app. */
export interface App {
  /** A text of the app in its current language: t("logSaved", { name: "photo.png" }). */
  t(key: string, params?: Record<string, string | number>): string;
  /** A line in the app's Journal; level: "info", "ok", "warn" or "error". */
  log(level: string, text: string | (() => string)): void;
  /** After a finished change of the app's state: one undo step, and the autosave. */
  commit(): void;
  /** Tells the autosave that something changed (an app with its own undo). */
  touch(): void;
  /** Forgets the undo steps: the state as it is now is the first one. */
  reset(): void;
  /** Puts the texts of the current language into the page (or into a part of it) again. */
  applyText(root?: ParentNode): void;
  /** Switches the app to another language, one of the 29 codes ("en", "de", "ar" ...): the same as the app:lang event. */
  setLang(code: string): Promise<void>;
  /** The code of the current language. */
  lang(): string;
  /** The app's texts in the current language: key -> text. */
  texts(): Record<string, string>;
  /** Puts the texts of the current language into the data-i18n... attributes of a part of the page. */
  translate<T extends ParentNode>(root: T): T;
  /** A copy of a block of the template (<template data-block="name">) with its texts in the current language. */
  piece(name: string): Element | DocumentFragment;
  /** The Journal of the app: add(level, text), entries(), clear() ... */
  journal: any;
  /** Saves the project file (what the Export window's "Save project" does). */
  exportProject(): void;
  /** Opens a project file. */
  importProject(file: Blob & { name?: string }): Promise<void>;
  /** Opens a project from its data (the object of a project file); false when it is not this app's project. */
  openProject(data: unknown): Promise<boolean>;
  /** The project as an object (what the project file holds). */
  project(): any;
  /** Saves a file in the browser (a download): a Blob, bytes or text with their type. */
  saveFile(data: Blob | BufferSource | string, filename: string, type?: string): Blob | null;
  /** Whether the app runs in a window of OpenLibs OS. */
  readonly inOs: boolean;
  /** Fills the lists of the template ({name} placeholders) in a part of the page. */
  fill<T extends ParentNode>(root: T, lists?: Record<string, unknown>): T;
  /** Fills one list of the template again. */
  refill<T extends Element>(holder: T, lists?: Record<string, unknown>): T;
  /** Puts an element in one of the states its template gives (data-ol-states). */
  state<T extends Element>(el: T, name: string): T;
  /** Whether the browser can read texts aloud (it has speechSynthesis). */
  canRead(): boolean;
  /** Makes a button read texts aloud with the browser's voices (and the voice chosen in OpenLibs OS); a second press stops it. */
  readAloud(button: HTMLElement, options: ReadOptions): Reader;
  [member: string]: any;
}

/** A piece of text to read aloud; the element, when there is one, is marked while it is read. */
export interface ReadBlock { text: string; el?: Element | null; [field: string]: unknown }

/** What app.readAloud() takes. */
export interface ReadOptions {
  /** The pieces to read, asked for at each press. */
  blocks(): ReadBlock[];
  /** Their language: a code ("de"), "auto" to tell it from the text; the page's language by default. */
  lang?: () => string;
  /** Where to start: the index of a piece, or a test of the pieces (the first that passes). */
  from?: () => number | ((block: ReadBlock, index: number) => boolean);
  /** A piece starts to be read (after it is marked). */
  onBlock?: (block: ReadBlock, index: number) => void;
  /** The reading ended or was stopped. */
  onEnd?: () => void;
  /** A message for the person (no voice for the language, the browser refused ...); "" clears it. */
  message?: (text: string) => void;
}

/** What app.readAloud() returns. */
export interface Reader {
  stop(): void;
  /** Goes on from another piece while reading; false when it is not reading or there is no such piece. */
  seek(to: number | ((block: ReadBlock, index: number) => boolean)): boolean;
  reading(): boolean;
  /** The button's text now: "Read aloud" or "Stop reading". */
  label(): string;
}

/** The parts of App-Kit an app can leave out: their buttons are hidden. undo: "own" keeps the buttons and the shortcuts for the app's own undo. */
export interface Features {
  undo?: boolean | "own";
  project?: boolean;
  journal?: boolean;
  help?: boolean;
  autosave?: boolean;
  shortcuts?: boolean;
  texts?: boolean;
  intro?: boolean;
  share?: boolean;
  /** the Offline button (on a site of your own it shows once App-Kit's worker, src/app-kit/offline-worker.js, serves the page) */
  offline?: boolean;
  [feature: string]: unknown;
}

/** What createApp() takes. */
export interface AppOptions {
  /** The app's name in addresses and files: "qr-code-generator". */
  slug: string;
  /** The app's name for people: "QR-Code-Generator". */
  name?: string;
  version?: string;
  /** The app's folder, with locales/<lang>.json, locales/intro/ and locales/help/: new URL("./", import.meta.url). */
  base?: string | URL;
  /** The language of the texts: one of the 29 codes; "en" by default. */
  lang?: string;
  /** The app's state, for undo and redo, the project file and the autosave. */
  state?: { get(): unknown; set(state: any): unknown };
  /** The project file: its name, and optionally the app's own form of it. */
  project?: { name?: string | (() => string); parse?(data: any): any; build?(): any };
  features?: Features;
  /** The texts changed (another language): the app redraws its own texts. */
  onText?: () => void;
  /** Called before an undo or a redo: a change still waiting to become an undo step is finished. */
  beforeUndo?: () => void;
  /** The app's own text keys for App-Kit's journal lines. */
  keys?: Partial<Record<"undo" | "redo" | "nothingUndo" | "nothingRedo" | "exported" | "imported" | "importError", string>>;
  /** What the autosave keeps besides the state (uploaded files ...). */
  work?: { get(): unknown; restore(saved: any): unknown };
  /** Shortcut keys the app handles itself ("KeyO" ...). */
  ownKeys?: string[];
  journal?: { max?: number; copyExtra?: () => string } | null;
  /** The name in the Instructions window. */
  helpName?: string;
  /** The app's template (x_tpl.html): its blocks go into App-Kit's frame. */
  template?: string | URL;
  /** Where the app goes: an element or a CSS selector; by default the element with data-ol-mount, else the end of <body>. */
  mount?: Element | string;
  /** More {{values}} for the templates. */
  values?: Record<string, unknown>;
  [option: string]: unknown;
}

/** Builds an app: puts App-Kit's frame with the app's blocks into the page (unless the page already holds the app), then its texts, toolbar, undo and redo, journal, help, project file, autosave and the files between apps. */
export declare function createApp(options: AppOptions): Promise<App>;
/** Only the frame: App-Kit's template with the app's blocks, put into the page once; resolves with the app's root element. */
export declare function mountApp(options: { slug: string; name?: string; version?: string; template?: string | URL; mount?: Element | string; values?: Record<string, unknown> }): Promise<Element>;
/** The Journal window of an app (App-Kit makes one for every app: app.journal). */
export declare function createJournal(options?: { name?: string; version?: string; max?: number; copyExtra?: () => string }): any;
/** The journal as data: createLog({ max }), the levels, filters and the log as text, JSON, CSV, Markdown or HTML. */
export declare const Journal: Record<string, any>;
/** App-Kit's own version. */
export declare const VERSION: string;

declare const AppKit: { createApp: typeof createApp; mountApp: typeof mountApp; createJournal: typeof createJournal; Journal: typeof Journal; VERSION: string };
export default AppKit;
