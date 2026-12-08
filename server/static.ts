import express, { type Express } from "express";
import fs from "fs";
import path from "path";

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  app.use(express.static(distPath, {
    setHeaders(res, file) {
      if (file.endsWith(".html") || file.endsWith("/service-worker.js")) {
        res.setHeader("Cache-Control", "no-cache");
      }
    },
  }));

  app.use("/assets", (_req, res) => {
    res.set("Cache-Control", "no-store").sendStatus(404);
  });

  app.use("*", (_req, res) => {
    res.set("Cache-Control", "no-cache").sendFile(path.resolve(distPath, "index.html"));
  });
}
