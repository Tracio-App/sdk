import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TracioInstance } from "../src/instance.js";

const DENY = () =>
  new Response(JSON.stringify({ error: "verification_required", retry: true }), {
    status: 403,
    headers: { "content-type": "application/json" },
  });

function installRuntime(get: () => Promise<unknown>): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (window as any).Tracio = { load: () => Promise.resolve({ get }) };
}

describe("TracioInstance.fetch (D10)", () => {
  const nativeFetch = globalThis.fetch;
  beforeEach(() => {
    document.head.innerHTML = "";
    installRuntime(() => Promise.resolve({ visitorId: "vid-1", bot: { result: "human" } }));
  });
  afterEach(() => {
    globalThis.fetch = nativeFetch;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (window as any).Tracio;
    document.head.innerHTML = "";
  });

  it("403 verification_required → одна полная волна и один повтор", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(DENY())
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch1", timeoutMs: 500 });
    await inst.getResult();
    const reload = vi
      .spyOn(inst as unknown as { reloadRuntime: () => Promise<void> }, "reloadRuntime")
      .mockResolvedValue(undefined);
    const res = await inst.fetch("/api/x", { method: "POST", body: "a=1" });
    expect(res.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(2);
    expect(f.mock.calls[1][1]).toEqual({ method: "POST", body: "a=1" });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(globalThis.fetch).toBe(f);
  });

  it("403 → настоящая волна: тег вставлен заново, повтор уходит после неё", async () => {
    const f = vi
      .fn()
      .mockImplementationOnce(() => {
        setTimeout(
          () =>
            installRuntime(() =>
              Promise.resolve({ visitorId: "vid-12", bot: { result: "human" } }),
            ),
          10,
        );
        return Promise.resolve(DENY());
      })
      .mockImplementationOnce(() => Promise.resolve(new Response("ok", { status: 200 })));
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch12", timeoutMs: 500 });
    await inst.getResult();
    const before = document.querySelector('script[data-tracio-key="tracio_pk_fetch12"]');
    const res = await inst.fetch("/api/x");
    expect(res.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(2);
    const after = document.querySelector('script[data-tracio-key="tracio_pk_fetch12"]');
    expect(after).not.toBeNull();
    expect(after).not.toBe(before);
    expect(await inst.getVisitorId()).toBe("vid-12");
  });

  it("второй 403 возвращается как есть, без третьей попытки", async () => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(DENY()));
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch2", timeoutMs: 500 });
    await inst.getResult();
    const reload = vi
      .spyOn(inst as unknown as { reloadRuntime: () => Promise<void> }, "reloadRuntime")
      .mockResolvedValue(undefined);
    const res = await inst.fetch("/api/x");
    expect(res.status).toBe(403);
    expect(f).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("403 с другим телом и 401 — без повтора", async () => {
    const other = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: "forbidden" }), { status: 403 }));
    globalThis.fetch = other;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch3", timeoutMs: 500 });
    await inst.getResult();
    const reload = vi
      .spyOn(inst as unknown as { reloadRuntime: () => Promise<void> }, "reloadRuntime")
      .mockResolvedValue(undefined);
    expect((await inst.fetch("/api/x")).status).toBe(403);
    expect(other).toHaveBeenCalledTimes(1);
    const unauth = vi.fn().mockResolvedValue(new Response("", { status: 401 }));
    globalThis.fetch = unauth;
    expect((await inst.fetch("/api/x")).status).toBe(401);
    expect(unauth).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("рукописный тег — 403 без полной волны и повтора", async () => {
    const tag = document.createElement("script");
    tag.dataset["tracioKey"] = "tracio_pk_fetch4";
    document.head.appendChild(tag);
    const f = vi.fn().mockImplementation(() => Promise.resolve(DENY()));
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch4", timeoutMs: 500 });
    const reload = vi
      .spyOn(inst as unknown as { reloadRuntime: () => Promise<void> }, "reloadRuntime")
      .mockResolvedValue(undefined);
    const res = await inst.fetch("/api/x");
    expect(res.status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    expect(document.head.contains(tag)).toBe(true);
  });

  it("тело-поток повтором не отправляется", async () => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(DENY()));
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch5", timeoutMs: 500 });
    await inst.getResult();
    const reload = vi
      .spyOn(inst as unknown as { reloadRuntime: () => Promise<void> }, "reloadRuntime")
      .mockResolvedValue(undefined);
    const body = new ReadableStream({ start: (c) => c.close() });
    const res = await inst.fetch("/api/x", { method: "POST", body, duplex: "half" } as RequestInit);
    expect(res.status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("полная волна снимает свой тег и глобал и вставляет тег заново", async () => {
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch6", timeoutMs: 500 });
    await inst.getResult();
    const before = document.querySelector('script[data-tracio-key="tracio_pk_fetch6"]');
    expect(before?.getAttribute("data-tracio-owned")).toBe("1");
    const p = (inst as unknown as { reloadRuntime: () => Promise<void> }).reloadRuntime();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((window as any).Tracio).toBeUndefined();
    installRuntime(() => Promise.resolve({ visitorId: "vid-3", bot: { result: "human" } }));
    await p;
    const after = document.querySelector('script[data-tracio-key="tracio_pk_fetch6"]');
    expect(after).not.toBeNull();
    expect(after).not.toBe(before);
    expect(await inst.getVisitorId()).toBe("vid-3");
  });

  it("полная волна не поднялась — возвращается исходный 403, повтора нет", async () => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(DENY()));
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch11", timeoutMs: 500 });
    await inst.getResult();
    const reload = vi
      .spyOn(inst as unknown as { reloadRuntime: () => Promise<void> }, "reloadRuntime")
      .mockRejectedValue(new Error("wave failed"));
    const res = await inst.fetch("/api/x");
    expect(res.status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("destroyed-экземпляр не трогает тег и глобал живого экземпляра с тем же ключом", async () => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(DENY()));
    globalThis.fetch = f;
    const a = new TracioInstance({ publicKey: "tracio_pk_fetch13", timeoutMs: 500 });
    await a.getResult();
    a.destroy();
    installRuntime(() => Promise.resolve({ visitorId: "vid-13", bot: { result: "human" } }));
    const b = new TracioInstance({ publicKey: "tracio_pk_fetch13", timeoutMs: 500 });
    await b.getResult();
    const tagB = document.querySelector('script[data-tracio-key="tracio_pk_fetch13"]');
    expect(tagB).not.toBeNull();
    const res = await a.fetch("/api/x");
    expect(res.status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
    expect(document.querySelector('script[data-tracio-key="tracio_pk_fetch13"]')).toBe(tagB);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((window as any).Tracio).toBeDefined();
  });

  it("403 с телом не JSON — без повтора", async () => {
    const f = vi.fn().mockResolvedValue(new Response("<html>denied</html>", { status: 403 }));
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch7", timeoutMs: 500 });
    await inst.getResult();
    const reload = vi
      .spyOn(inst as unknown as { reloadRuntime: () => Promise<void> }, "reloadRuntime")
      .mockResolvedValue(undefined);
    const res = await inst.fetch("/api/x");
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("<html>denied</html>");
    expect(f).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("Request с телом, прочитанным первой попыткой, повтором не отправляется", async () => {
    const f = vi.fn().mockImplementation(async (req: Request) => {
      await req.text();
      return DENY();
    });
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch8", timeoutMs: 500 });
    await inst.getResult();
    const reload = vi
      .spyOn(inst as unknown as { reloadRuntime: () => Promise<void> }, "reloadRuntime")
      .mockResolvedValue(undefined);
    const res = await inst.fetch(
      new Request("http://localhost/api/x", { method: "POST", body: "a=1" }),
    );
    expect(res.status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("вне браузера 403 возвращается как есть", async () => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(DENY()));
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch9", timeoutMs: 500 });
    await inst.getResult();
    const reload = vi
      .spyOn(inst as unknown as { reloadRuntime: () => Promise<void> }, "reloadRuntime")
      .mockResolvedValue(undefined);
    const originalWindow = globalThis.window;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).window = undefined;
    try {
      const res = await inst.fetch("/api/x");
      expect(res.status).toBe(403);
      expect(f).toHaveBeenCalledTimes(1);
      expect(reload).not.toHaveBeenCalled();
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).window = originalWindow;
    }
  });

  it("403, пока первый сбор ещё идёт: ждёт его и повторяет, второго тега нет", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (window as any).Tracio;
    const f = vi
      .fn()
      .mockResolvedValueOnce(DENY())
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    globalThis.fetch = f;
    const inst = new TracioInstance({ publicKey: "tracio_pk_fetch10", timeoutMs: 2000 });
    const pending = inst.getResult();
    const tag = document.querySelector('script[data-tracio-key="tracio_pk_fetch10"]');
    expect(tag).not.toBeNull();
    const res = inst.fetch("/api/x");
    await new Promise((r) => setTimeout(r, 10));
    expect(f).toHaveBeenCalledTimes(1);
    installRuntime(() => Promise.resolve({ visitorId: "vid-10", bot: { result: "human" } }));
    expect((await res).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(2);
    expect(await pending).toMatchObject({ visitorId: "vid-10" });
    expect(document.querySelectorAll('script[data-tracio-key="tracio_pk_fetch10"]')).toHaveLength(
      1,
    );
    expect(document.querySelector('script[data-tracio-key="tracio_pk_fetch10"]')).toBe(tag);
  });
});
