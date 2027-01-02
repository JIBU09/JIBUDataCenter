"use strict";

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createApp } = require("../server");

let server;
let baseUrl;
let searches;

before(async () => {
  const store = {
    search(query) {
      searches.push(query);
      return [
        {
          id: "abc/123",
          filename: "clip.mp4",
          message_content: "Baller of the year",
        },
        {
          id: "def456",
          filename: "cover.png",
          message_content: "Baller of the year",
        },
      ];
    },
  };
  searches = [];
  server = createApp({
    store,
    localBaseUrl: "http://localhost:3000/",
    publicBaseUrl: "https://files.example.test",
  }).listen(0);

  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("search returns one result per attachment with permanent links", async () => {
  const response = await fetch(`${baseUrl}/api/search?q=baller`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(searches, ["baller"]);
  assert.equal(body.count, 2);
  assert.deepEqual(body.results[0], {
    filename: "clip.mp4",
    message: "Baller of the year",
    permanentId: "abc/123",
    links: {
      local: "http://localhost:3000/file/abc%2F123",
      public: "https://files.example.test/file/abc%2F123",
    },
  });
});

test("the web search page is served by the API host", async () => {
  const response = await fetch(`${baseUrl}/`);
  const page = await response.text();

  assert.equal(response.status, 200);
  assert.match(page, /id="file-search"/);
});

test("search requires a non-empty q parameter", async () => {
  const response = await fetch(`${baseUrl}/api/search?q=%20`);
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(body.error, "Please provide a search term in the q parameter.");
});

test("downloads proxy the file as an attachment", async () => {
  const fileServer = require("node:http").createServer((req, res) => {
    assert.equal(req.url, "/file/abc%2F123");
    res.writeHead(200, { "Content-Type": "image/png" });
    res.end("image-data");
  }).listen(0);
  await new Promise((resolve) => fileServer.once("listening", resolve));

  const downloadApp = createApp({
    store: { search: () => [] },
    localBaseUrl: `http://127.0.0.1:${fileServer.address().port}`,
  }).listen(0);
  await new Promise((resolve) => downloadApp.once("listening", resolve));

  try {
    const response = await fetch(
      `http://127.0.0.1:${downloadApp.address().port}/api/download/abc%2F123?filename=cover.png`,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.match(response.headers.get("content-disposition"), /attachment; filename="cover\.png"/);
    assert.equal(await response.text(), "image-data");
  } finally {
    await Promise.all([
      new Promise((resolve, reject) => {
        downloadApp.close((error) => (error ? reject(error) : resolve()));
      }),
      new Promise((resolve, reject) => {
        fileServer.close((error) => (error ? reject(error) : resolve()));
      }),
    ]);
  }
});

test("unconfigured base URLs are omitted from result links", async () => {
  const app = createApp({
    store: { search: () => [{ id: "abc", filename: "clip.mp4", message_content: "note" }] },
    localBaseUrl: "",
    publicBaseUrl: "",
  });
  const temporaryServer = app.listen(0);
  await new Promise((resolve) => temporaryServer.once("listening", resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${temporaryServer.address().port}/api/search?q=clip`);
    const body = await response.json();
    assert.deepEqual(body.results[0].links, {});
  } finally {
    await new Promise((resolve, reject) => {
      temporaryServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
