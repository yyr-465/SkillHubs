import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { preview } from "vite";

export async function until(check, label, timeout = 7_000) {
  const stop = performance.now() + timeout;
  while (performance.now() < stop) {
    const result = await check();
    if (result) return result;
    await delay(30);
  }
  throw new Error(`Timed out while checking ${label}`);
}

async function connect(port) {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(3_000) })
    .catch((error) => { throw error.cause ?? error; });
  const targets = await response.json();
  const endpoint = new URL(targets.find(({ type }) => type === "page").webSocketDebuggerUrl);
  assert.equal(endpoint.hostname, "127.0.0.1");
  assert.equal(endpoint.port, String(port));
  const socket = new WebSocket(endpoint);
  try {
    await until(() => {
      if (socket.readyState === WebSocket.CLOSED) throw new Error("Edge closed the DevTools connection");
      return socket.readyState === WebSocket.OPEN;
    }, "local DevTools connection");
  } catch (error) {
    socket.close();
    throw error;
  }

  const events = [];
  const pending = new Map();
  let id = 0;
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      pending.get(message.id)?.(message);
      pending.delete(message.id);
    } else {
      events.push(message);
    }
  });
  function send(method, params = {}) {
    const request = ++id;
    return new Promise((done, fail) => {
      const deadline = setTimeout(() => {
        pending.delete(request);
        fail(new Error(`No Edge response for ${method}`));
      }, 7_000);
      pending.set(request, ({ error, result }) => {
        clearTimeout(deadline);
        if (error) fail(new Error(`${method}: ${error.message}`));
        else done(result);
      });
      socket.send(JSON.stringify({ id: request, method, params }));
    });
  }
  async function inspect(fn, ...args) {
    const evaluation = await send("Runtime.evaluate", {
      expression: `(${fn})(...${JSON.stringify(args)})`,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (evaluation.exceptionDetails) {
      throw new Error(evaluation.exceptionDetails.exception?.description ?? evaluation.exceptionDetails.text);
    }
    return evaluation.result.value;
  }
  return { events, send, inspect, close: () => socket.close() };
}

export async function withEdge({ repo, build, profile, base }, run) {
  let server;
  let edge;
  let client;
  let edgeError;
  let browserLog = "";
  try {
    server = await preview({
      configFile: false, base, root: repo, build: { outDir: build },
      preview: { host: "127.0.0.1", port: 0, strictPort: true },
    });
    const binary = process.env.SKILLHUB_M2_EDGE ?? process.env.SKILLHUB_M1_EDGE ?? join(
      process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)", "Microsoft", "Edge", "Application", "msedge.exe",
    );
    edge = spawn(binary, [
      "--headless=new", "--no-first-run", "--disable-extensions", "--disable-gpu",
      "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank",
    ], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    edge.on("error", (error) => { edgeError = error; });
    edge.stderr.on("data", (data) => { browserLog += data.toString(); });
    const port = await until(() => {
      if (edgeError) throw edgeError;
      if (edge.exitCode !== null) throw new Error(`Edge exited with ${edge.exitCode}`);
      try {
        return Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split(/\r?\n/u)[0]);
      } catch (error) {
        if (error.code !== "ENOENT" && error.code !== "EBUSY") throw error;
      }
    }, "Edge DevTools port");
    client = await connect(port);
    const url = `http://127.0.0.1:${server.httpServer.address().port}${base}`;
    return await run(client, url);
  } catch (error) {
    if (browserLog) console.error(browserLog.split(/\r?\n/u).filter(Boolean).slice(0, 5).join("\n"));
    throw error;
  } finally {
    if (client) {
      await client.send("Browser.close").catch(() => undefined);
      client.close();
    }
    if (edge && edge.exitCode === null && edge.signalCode === null && !edgeError) {
      const exited = () => edge.exitCode !== null || edge.signalCode !== null;
      if (!await until(exited, "Edge shutdown", 2_500).catch(() => false)) edge.kill();
      await until(exited, "Edge shutdown", 2_500).catch(() => undefined);
    }
    await server?.close();
  }
}

export function instrumentPage() {
  // Observe storage APIs while forwarding all operations to the browser.
  const qa = window.m2QA = { storage: [], observe: false, pageShows: [], blockedReads: [], releasedReads: 0, cancelEvents: 0 };
  const record = (name) => { if (qa.observe) qa.storage.push(name); };
  const watchMethods = (target, names) => {
    for (const name of names) {
      if (typeof target?.[name] !== "function") continue;
      const original = target[name];
      target[name] = function (...args) {
        record(name);
        return original.apply(this, args);
      };
    }
  };
  const watchAccessor = (target, name) => {
    for (let owner = target; owner; owner = Object.getPrototypeOf(owner)) {
      const descriptor = Object.getOwnPropertyDescriptor(owner, name);
      if (!descriptor) continue;
      if (!descriptor.configurable || !descriptor.get) throw new Error(`Cannot observe ${name}`);
      const { get, set } = descriptor;
      Object.defineProperty(owner, name, {
        ...descriptor,
        get() { record(name); return get.call(this); },
        ...(set && { set(value) { record(name); return set.call(this, value); } }),
      });
      return;
    }
  };
  for (const name of ["localStorage", "sessionStorage", "indexedDB", "caches", "cookieStore"]) {
    if (name in window) watchAccessor(window, name);
  }
  watchAccessor(document, "cookie");
  watchAccessor(navigator, "storage");
  watchMethods(Storage.prototype, ["getItem", "setItem", "removeItem", "clear", "key"]);
  watchMethods(IDBFactory.prototype, ["open", "deleteDatabase", "databases"]);
  watchMethods(CacheStorage.prototype, ["match", "has", "open", "keys", "delete"]);
  watchMethods(Cache.prototype, ["match", "matchAll", "put", "add", "addAll", "keys", "delete"]);
  watchMethods(window.CookieStore?.prototype, ["get", "getAll", "set", "delete"]);
  watchMethods(window.StorageManager?.prototype, ["persist", "persisted", "estimate", "getDirectory"]);
  document.addEventListener("cancel", (event) => {
    if (event.target.matches("input[type=file]")) qa.cancelEvents++;
  }, true);
  addEventListener("pageshow", (event) => { qa.pageShows.push(event.persisted); });

  const read = Blob.prototype.arrayBuffer;
  Blob.prototype.arrayBuffer = function (...args) {
    if (!(this instanceof File) || this.name !== qa.delayFile) return read.apply(this, args);
    return new Promise((resolve) => qa.blockedReads.push(resolve)).then(async () => {
      const buffer = await read.apply(this, args);
      qa.releasedReads++;
      return buffer;
    });
  };
}
