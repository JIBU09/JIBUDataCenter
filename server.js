"use strict";

require("dotenv").config();

const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const express = require("express");

function createApp({
  store,
  localBaseUrl = process.env.LOCAL_BASE_URL,
  publicBaseUrl = process.env.PUBLIC_BASE_URL,
} = {}) {
  if (!store || typeof store.search !== "function") {
    throw new TypeError("An attachment store with a search(query) method is required.");
  }

  const app = express();

  app.get("/api/download/:id", async (req, res, next) => {
    const fileBaseUrl = localBaseUrl || publicBaseUrl;
    if (!fileBaseUrl) {
      return res.status(503).json({ error: "File downloads are not configured." });
    }

    const filename = typeof req.query.filename === "string"
      ? req.query.filename
      : "download";
    const safeFilename = filename
      .replace(/[\\/]/g, "_")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim() || "download";
    const fileUrl = `${fileBaseUrl.replace(/\/+$/, "")}/file/${encodeURIComponent(req.params.id)}`;

    try {
      const response = await fetch(fileUrl);
      if (!response.ok || !response.body) {
        return res.status(response.ok ? 502 : response.status)
          .json({ error: "The file could not be downloaded." });
      }

      res.set("Content-Type", response.headers.get("content-type") || "application/octet-stream");
      const contentLength = response.headers.get("content-length");
      if (contentLength) {
        res.set("Content-Length", contentLength);
      }
      res.attachment(safeFilename);
      await pipeline(Readable.fromWeb(response.body), res);
    } catch (error) {
      return next(error);
    }
  });

  app.get("/api/search", (req, res, next) => {
    const query = req.query.q;

    if (typeof query !== "string" || !query.trim()) {
      return res.status(400).json({
        error: "Please provide a search term in the q parameter.",
      });
    }

    try {
      const results = store.search(query);
      return res.json({
        query,
        count: results.length,
        results: results.map((item) => {
          const links = {};

          if (localBaseUrl) {
            links.local = `${localBaseUrl.replace(/\/+$/, "")}/file/${encodeURIComponent(item.id)}`;
          }
          if (publicBaseUrl) {
            links.public = `${publicBaseUrl.replace(/\/+$/, "")}/file/${encodeURIComponent(item.id)}`;
          }

          return {
            filename: item.filename,
            message: item.message_content,
            permanentId: item.id,
            links,
          };
        }),
      });
    } catch (error) {
      return next(error);
    }
  });

  app.use(express.static(path.join(__dirname, "website")));

  app.use((error, req, res, next) => {
    console.error("Permanent attachment search failed:", error);
    if (res.headersSent) {
      return next(error);
    }
    return res.status(500).json({ error: "The search failed." });
  });

  return app;
}

function createAttachmentStore() {
  const fetcherPath = process.env.DISCORD_FETCHER_PATH;
  if (!fetcherPath) {
    throw new Error("DISCORD_FETCHER_PATH must point to the folder containing permanentAttachments.js.");
  }

  const { createAttachmentStore: createStore } = require(
    path.join(fetcherPath, "permanentAttachments.js"),
  );
  return createStore(process.env.ATTACHMENT_DB_PATH);
}

if (require.main === module) {
  const app = createApp({ store: createAttachmentStore() });
  const port = Number(process.env.PORT || 3001);
  app.listen(port, () => {
    console.log(`JIBU Data Center API listening on port ${port}`);
  });
}

module.exports = { createApp, createAttachmentStore };
