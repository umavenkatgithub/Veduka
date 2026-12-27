const types = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  woff2: "font/woff2",
  ttf: "font/ttf",
  css: "text/css",
  svg: "image/svg+xml",
};
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/ai") return aiPlanner(req, env);
    const unusedUrl = url,
      headers = new Headers({
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      });
    if (req.method === "GET" || req.method === "HEAD") {
      const file = ["/", "/staff", "/register"].includes(url.pathname)
        ? "/index.html"
        : url.pathname;
      const asset = assets[file];
      if (!asset) return new Response("Not found", { status: 404 });
      headers.set("Content-Type", types[file.split(".").at(-1)]);
      return new Response(
        req.method === "HEAD"
          ? null
          : Uint8Array.from(atob(asset), (v) => v.charCodeAt(0)),
        { headers },
      );
    }
    if (
      req.method !== "POST" ||
      url.pathname != "/api" ||
      req.headers.get("x-event") !== "1" ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return new Response("Access denied", { status: 403 });
    try {
      const input = await req.text();
      if (input.length > 560000) throw Error("Size");
      const x = parse(input),
        sid =
          req.headers.get("cookie")?.match(/(?:^|; )em=([\w-]+)/)?.[1] || "";
      let result = await handle(
        x,
        sid,
        { setHeader: (k, v) => headers.set(k, v) },
        env,
      );
      return Response.json(result, { headers });
    } catch (e) {
      const conflict = /Fully booked|Guest capacity exceeded/.test(e.message);
      console.error(
        "request failure",
        e.safe
          ? "validation"
          : e.message?.split(":").slice(0, 2).join(":").slice(0, 100),
      );
      return Response.json(
        {
          error: e.safe
            ? e.message
            : conflict
              ? "Fully booked for this slot."
              : "Check details and try again",
        },
        { headers, status: 400 },
      );
    }
  },
};
