// Type definitions for XON 2.1.2
// Project: https://github.com/oncebuilder/xon
// (c) 2026 Adam Wysocki - MIT License
//
// The core (dist/xon.min.js) puts one object on window: `xon`. Optional parts register under
// `xon.parts.<name>` the first time a page uses them (`xon.part(name)` resolves when it is there).

declare namespace Xon {
  type Store = Record<string, any> | any[];
  type Target = string | Element | ArrayLike<Element> | null | undefined;
  type Swap = 'inner' | 'replace' | 'append' | 'prepend' | 'before' | 'after' | 'morph';

  interface ErrorInfo {
    phase: 'parse' | 'bind' | 'run' | 'request' | 'security';
    message: string;
    error: Error | null;
    token: string | null;
    element: Element | null;
    url: string | null;
    status: number | null;
  }

  interface RequestOptions {
    url: string;
    method?: string;
    body?: BodyInit | null;
    headers?: Record<string, string>;
    target?: Element | null;
    source?: Element | null;
    /** send a FormData body as multipart/form-data (default: urlencoded unless it holds a file) */
    multipart?: boolean;
  }
  interface RequestResult {
    ok: boolean;
    status: number;
    text: string;
    url: string;
    response?: Response;
    aborted: boolean;
    cancelled: boolean;
    shared?: boolean;
    error?: unknown;
  }

  interface Effect { run(): any; stop(): void; }
  interface Computed<T = any> { readonly value: T; stop(): void; }

  interface Config {
    debug?: boolean;
    path?: string;
    api?: string | ((file: string, info: any) => string);
    parts?: string;
    allow?: string | string[];
    trust?: string | string[];
    allowOrigins?: string | string[];
    autoInit?: boolean;
    /** where the plain words work: true (default; not inside data-xon-words="off"), 'scoped' (only inside data-xon-words="on"), false (nowhere) */
    words?: boolean | 'scoped';
    assetVersion?: string | number;
    /** settings of the part "offline" (the worker address never comes from markup) */
    offline?: { worker?: string; scope?: string; [key: string]: any };
  }

  interface NavigateDetail {
    path: string; from: string; trigger: string; element: Element | null;
    target?: string; push: boolean; restore?: any; title?: string;
  }

  interface Native {
    dialog: boolean; popover: boolean; viewTransitions: boolean; navigation: boolean;
    schedulerYield: boolean; postTask: boolean; idleCallback: boolean; intersectionObserver: boolean;
    trustedTypes: boolean; eventSource: boolean; webSocket: boolean; broadcastChannel: boolean;
    serviceWorker: boolean; has: boolean; readonly reducedMotion: boolean;
    /** fn inside a View Transition when the browser has one and motion is welcome, else at once */
    transition(fn: () => void): unknown;
    /** resolves after the browser had a turn (scheduler.yield, else a task) */
    yield(): Promise<void>;
  }

  interface MorphPart {
    /** make the content of `element` equal to `content`, keeping every node that can stay; returns the added elements */
    morph(element: Element, content: DocumentFragment | Node | string, options?: { level?: 'template' | 'strict' }): Element[];
  }
  interface VirtualHandle {
    update(rows: any[]): void;
    scrollTo(index: number): void;
    range(): [number, number, number];
    destroy(): void;
  }
  interface VirtualPart {
    mount(host: Element, markup: string, rows: any[] | (() => any[]), options?: { key?: string; height?: number; overscan?: number }): VirtualHandle;
  }
  /** the note a server writes: <script type="application/json" data-xon-resume> (docs/resume.md) */
  interface ResumeNote {
    v: 1;
    wire?: string[];
    events?: string[];
    data?: Record<string, Store>;
    parts?: string[];
    when?: 'interaction' | 'idle' | 'now';
  }

  interface Api {
    readonly version: string;
    readonly initialized: boolean;
    /** fn(xon) once XON runs: in the boot build after the engine has arrived and run what was queued; in the core at once. */
    ready(fn?: (xon: Api) => void): Promise<unknown>;
    path: string;

    /** "the page may call these": xon.use(showMenu, search), xon.use({ name: fn }), xon.use('name', fn) */
    use: ((...fns: Array<Function | Record<string, Function>>) => Api) & ((name: string, fn: Function) => boolean) & {
      /** functions that may also run by themselves (when the page opens, on a timer) - only for reads */
      auto(...fns: Array<Function | Record<string, Function>>): Api;
    };
    data<T extends Store = any>(name: string): T | undefined;
    data<T extends Store>(name: string, init: T, options?: { save?: 'local'; sync?: boolean }): T;
    calc<T = any>(name: string, fn: (store: any) => T): Computed<T>;
    watch<T = any>(source: string | (() => T), callback: (value: T, previous: T | undefined) => void, options?: { immediate?: boolean }): Effect;
    store: Api['data'];
    flush(): void;
    register(name: string, fn: Function, owner?: any): boolean;
    allow(namespace: string, object?: any, options?: { only?: string[]; except?: string[]; auto?: string[] }): boolean;
    html(markup: string, profile?: 'strict' | 'template'): object;
    onError(fn: (info: ErrorInfo) => void): () => void;
    report(phase: ErrorInfo['phase'], error: unknown, detail?: Partial<ErrorInfo>): ErrorInfo;
    validate(markup: string | Element): Promise<Array<{ message: string; fix?: string }>>;
    config(options: Config): Api;
    init(options?: Config): Api;
    render(target?: Target): number;
    mount(target?: Target): number;
    destroy(target: Target): number;

    /** load an optional part (parts/xon.<name>.js, dist/parts/xon.<name>.min.js); a part registers with xon.part(name, install) */
    part<P = any>(name: string, install?: (xon: Api) => P): Promise<P>;
    parts: {
      morph?: MorphPart;
      virtual?: VirtualPart;
      resume?: { start(note: Element): any; wire(): void; state: any };
      [name: string]: any;
    };
    /** attribute -> part name: the attributes that load a part on first use */
    triggers: Record<string, string>;
    native: Native;

    http: {
      allowWrites(...paths: string[]): number;
      writeAllowed(url: string | URL): boolean;
      request(options: RequestOptions): Promise<RequestResult>;
      /** HTML + header X-Xon-Fragment: 1 (or a matching X-Xon-Layout); never a marker in the body (part "request") */
      isFragment(result: RequestResult | Response): boolean;
      /** isFragment, or from a location the script trusted (part "request": present once it is loaded) */
      accepts?(result: RequestResult | Response, url: string | URL): boolean;
      /** this page's layout name (<html data-xon-layout> / <meta name="xon-layout">) (part "request") */
      layout?(): string;
      formData(form: HTMLFormElement, submitter?: Element | null): FormData;
      query(data: FormData): string;
      multipart(form: HTMLFormElement): boolean;
      /** aria-disabled on the submit buttons + a guard against a second submit; returns the unlock function */
      lock(form: HTMLFormElement): () => void;
      pending(form: HTMLFormElement): boolean;
      mark(el: Element, status: number | null): void;
      abort(target: Element): boolean;
    };
    include: {
      extensions: string[];
      /** trust a location: its HTML is accepted without the fragment header; its scripts run unless { scripts: false } */
      trust(prefix: string, options?: { scripts?: boolean }): boolean;
      trusted: string[];
      isTrusted(url: string | URL): boolean;
      isAccepted(url: string | URL): boolean;
      resolve(file: string, info: any): string;
      fetch(url: string, info: any, options?: any): Promise<RequestResult | string>;
      load(file: string, target?: Target, options?: { swap?: Swap; method?: string; body?: BodyInit; handler?: string; element?: Element }): Promise<any>;
      errorContent: null | ((info: any) => any);
    };
    router: {
      target: string | null;
      on(type: 'navigate' | 'change', fn: (nav: NavigateDetail) => boolean | void): () => void;
      off(type: 'navigate' | 'change', fn: Function): void;
      go(url: string, options?: { target?: string; push?: boolean; method?: string; body?: BodyInit }): Promise<boolean>;
      push(path: string, detail?: { title?: string }): boolean | Promise<boolean>;
      normalize(path: string): string | null | Promise<string | null>;
      init(): void | Promise<void>;
      markActive(): void | Promise<void>;
      getCurrent(): string | Promise<string>;
      enable(on?: boolean): void | Promise<void>;
      setBase(path: string): void | Promise<void>;
      routeTo(path: string, title?: string, detail?: any): boolean | Promise<boolean>;
    };
    dom: {
      setContent(target: Target, content: any, swap?: Swap): number;
      setHTML(target: Target, html: string, options?: { level?: 'strict' | 'template' | 'trusted'; render?: boolean; scripts?: boolean; swap?: Swap }): Element[];
      addClass(className: string, target: Target): number;
      removeClass(className: string, target: Target): number;
      toggleClass(className: string, target: Target): number;
      show(target: Target): number;
      hide(target: Target): number;
      toggle(target: Target): number;
      remove(target: Target): number;
      hasClass(className: string, target: Target): boolean;
      all(selector: string): NodeListOf<Element>;
      resolve(target: Target): Element[];
    };
    ui: {
      toggle(id: string): boolean; show(id: string): boolean; hide(id: string): boolean;
      open(id: string): void; close(from: string | Element): void; tab(id: string, from?: Element): void;
      /** arrow keys, Home and End between the tabs of a group */
      tabKey(event: KeyboardEvent, from: Element): void;
    };
    security: {
      esc(value: unknown): string;
      sanitize(html: string, profile?: 'strict' | 'template'): DocumentFragment;
      sanitizeHTML(html: string, profile?: 'strict' | 'template'): string;
      isAllowedURL(url: string, media?: boolean): boolean;
      resolveURL(url: string, options?: { base?: string }): URL | null;
      parseJSON(text: string): any;
      csrfToken(): string;
      setCsrfToken(token: string): string;
      readonly trustedTypes: boolean;
    };
    template: {
      compile(markup: string, keys?: string[] | null): any;
      fill(compiled: any, values: Record<string, any>, options?: any): string;
      interpolate(code: string, values: Record<string, any>, keys?: string[] | null, options?: any): string;
      each(host: Target, markup: string, list: any[], options?: { key?: string }): boolean;
      readJSON(ref: string | Element): any;
      itemsOf(value: any): { items: any[]; key?: string };
    };
    reactivity: {
      store: Api['data'];
      effect(fn: () => void): Effect;
      computed<T = any>(name: string | (() => T), fn?: () => T): Computed<T>;
      watch: Api['watch'];
      batch<T>(fn: () => T): T;
      flush(): void;
      toRaw<T>(value: T): T;
      names(): string[];
      getComputed(name: string): Computed | undefined;
      isReactive(value: any): boolean;
    };
    loadScript(url: string, fn?: (e: Event) => void, async?: boolean, onerror?: (e: Event) => void): HTMLScriptElement;
    loadStyle(url: string, fn?: (e: Event) => void): HTMLLinkElement;
    requireScript(src: string, fn?: Function, context?: any, async?: boolean): Promise<any>;
    debug: { enabled: boolean; log(...a: any[]): void; warn(...a: any[]): void; error(...a: any[]): void; toggle(on: boolean): boolean };
    /** the dashboard layer (full build) and the components an application adds (xon.modals ...) - not typed here */
    [extra: string]: unknown;
  }
}

declare const xon: Xon.Api;
declare global {
  interface Window { xon: Xon.Api; xonConfig?: Xon.Config; }
}
export = xon;
export as namespace xon;
