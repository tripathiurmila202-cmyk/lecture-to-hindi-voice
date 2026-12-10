import { describe, expect, it } from "vitest";
import { extractPage, publicHttpsUrl } from "@/lib/page-extract";

describe("links the server may open", () => {
  it("accepts a public https link", () => {
    expect(publicHttpsUrl("https://example.com/a/lesson.mp4")?.href).toBe("https://example.com/a/lesson.mp4");
  });

  it.each([
    "http://example.com/video.mp4",
    "https://localhost/x",
    "https://127.0.0.1/x",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/x",
    "https://intranet/x",
    "https://printer.local/x",
    "https://user:pass@example.com/x",
    "https://example.com:8443/x",
    "ftp://example.com/x",
    "not a link",
  ])("refuses %s", (link) => {
    expect(publicHttpsUrl(link)).toBeNull();
  });
});

describe("reading a public page", () => {
  it("finds the page's public video stream, title and picture", () => {
    const page = extractPage(
      `<html><head><title>Ignored</title>
        <meta property="og:title" content="Newton&#39;s laws">
        <meta property="og:image" content="/thumb.jpg">
        <meta property="og:video" content="https://cdn.example.com/v/1.mp4?a=1&amp;b=2">
        <meta property="og:video:type" content="video/mp4"></head><body></body></html>`,
      "https://example.com/post/1",
    );
    expect(page.video).toBe("https://cdn.example.com/v/1.mp4?a=1&b=2");
    expect(page.title).toBe("Newton's laws");
    expect(page.image).toBe("https://example.com/thumb.jpg");
  });

  it("does not take an embedded player page for a video stream", () => {
    const page = extractPage(
      `<meta property="og:video:url" content="https://www.youtube.com/embed/abc"><meta property="og:video:type" content="text/html">`,
      "https://example.com/",
    );
    expect(page.video).toBeNull();
  });

  it("uses a video tag on the page and never a stream on a private address", () => {
    const page = extractPage(
      `<body><video src="https://10.0.0.5/secret.mp4"></video><video><source src="clips/talk.webm" type="video/webm"></video></body>`,
      "https://school.example.org/lessons/",
    );
    expect(page.video).toBe("https://school.example.org/lessons/clips/talk.webm");
  });

  it("keeps the article's words and drops menus and scripts", () => {
    const words = "Gravity pulls every object towards the centre of the Earth. ".repeat(6);
    const page = extractPage(
      `<body><nav>Home About Login</nav><script>var secret = 1;</script><article><h1>Gravity</h1><p>${words}</p></article><footer>Copyright</footer></body>`,
      "https://example.com/",
    );
    expect(page.text).toContain("Gravity pulls every object");
    expect(page.text).not.toMatch(/Login|secret|Copyright/);
  });
});
